## Chapter 15 — Capture, wallpaper, debugging & performance

### Goals

By the end of this chapter you can:

- open full-screen **Overlay** windows on every monitor only while you need them, and make sure
  they're destroyed afterwards;
- freeze the screen with `ScreencopyView { live: false }` and draw a region selection on top;
- convert a selection from window coordinates to **global compositor coordinates**;
- take pixel-exact screenshots with **grim** and copy them with **wl-copy**;
- record the screen with a **detached** recorder that survives hot reload (`setsid` + pid +
  `kill -INT`);
- annotate a screenshot with `Shape`/`ShapePath` and export it at **native resolution** with
  `grabToImage`;
- draw a wallpaper on the **Background** layer and cross-fade between two `Image`s at low
  memory cost;
- debug a misbehaving shell (logs, `hyprctl layers`, IPC) and check that memory goes back down.

Mini-result: `Print` → frozen dimmed screen → drag → annotate → Ctrl+C. `Super+Shift+R`
records. `qs -c island ipc call wallpaper next` cross-fades the wallpaper.

### Prerequisites

- [Chapters 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) (layers, `LazyLoader`, `Variants`), [7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) (singletons, `PersistentProperties`),
  [8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc) (`Process`, `FileView`/`JsonAdapter`, `IpcHandler`) and [13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) (the island, which this chapter
  stays **independent** of).
- Packages: `grim`, `wl-clipboard`, and `gpu-screen-recorder` (or `wf-recorder`). See
  `island-shell/docs/DEV-SETUP.md §1`.
- Reference: `island-shell/docs/plan/04-capture.md` and `plan/05-wallpaper.md`.

---

### 15.1 Overlay windows that exist only while used

Capture and wallpaper are **separate subsystems** (DECISIONS D6). They have their own
singletons (`Capture`, `Wallpaper`), their own windows and their own IPC targets, and they never
import `qs.island`. If you break the island while editing, screenshots still work.

Recap of the four layer-shell layers, bottom to top:

| Layer | Used here for |
|---|---|
| `WlrLayer.Background` | the wallpaper |
| `WlrLayer.Bottom` | (desktop widgets) |
| `WlrLayer.Top` | the island |
| `WlrLayer.Overlay` | region selector, annotator: above everything, even fullscreen apps |

An overlay that covers the screen needs four settings. They are the same every time, so learn
them as a set:

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland

PanelWindow {
  anchors { top: true; bottom: true; left: true; right: true }   // full screen
  exclusionMode: ExclusionMode.Ignore                            // don't push or get pushed by bars
  color: "transparent"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.namespace: "capture-select"                      // shows in `hyprctl layers`
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive        // Esc works immediately
}
```

**Lifetime.** Don't create these windows at startup and toggle `visible`. A hidden
`PanelWindow` still exists, and hiding it destroys and recreates its Wayland surface each time.
Instead, wrap them in a `LazyLoader` driven by state:

```qml
// capture/CaptureWindows.qml (skeleton)
import QtQuick
import Quickshell

Scope {
  LazyLoader {
    active: Capture.phase === "selecting"          // windows exist only in this phase
    component: Variants {
      model: Quickshell.screens                    // one overlay per monitor
      delegate: RegionSelector {}
    }
  }
}
```

Use `active`, not `activeAsync`. A `LazyLoader` that wraps a `Variants` loads synchronously
anyway (verified in the source), so the async flag would only mislead you.

Optional Hyprland polish: layer surfaces can get open/close animations, and a fading overlay
might still be on screen when you take the screenshot. Turn animations off for your
namespaces:

```ini
# hyprland.conf
layerrule = noanim, capture-select      # VERIFY: layerrule syntax differs between Hyprland versions
layerrule = noanim, capture-annotate
```

---

### 15.2 The `Capture` singleton: a small state machine

Every capture feature is a phase:

```
idle ──screenshot(region)/record(region)──▶ selecting ──selected──▶ capturing ──▶ annotating ──▶ idle
  │                                            │ Esc                     └─quick (copied)──────────▶ idle
  ├──screenshot(screen|window)──▶ capturing    └──────────────────────────────────────────────────▶ idle
  └──record(screen)──▶ recording ──stop (SIGINT) / process gone──▶ idle
```

One string property, `phase`, decides which windows exist (through `LazyLoader.active`) and
whether a new request is allowed:

```qml
// capture/Capture.qml (state + entry points; full file in plan/04)
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland

Singleton {
  id: root
  property string phase: "idle"      // idle | selecting | capturing | annotating | recording
  property string action: ""         // screenshot | record
  property bool   annotate: true
  property string lastFile: ""
  readonly property bool recording: phase === "recording"
  readonly property string shotDir: `${Quickshell.env("HOME")}/Pictures/Screenshots`
  readonly property string vidDir:  `${Quickshell.env("HOME")}/Videos/Recordings`
  function stamp() { return Qt.formatDateTime(new Date(), "yyyy-MM-dd_HH-mm-ss") }

  function screenshot(mode, withAnnotate) {
    if (phase !== "idle") return `busy: ${phase}`          // one thing at a time
    action = "screenshot"; annotate = withAnnotate
    if (mode === "region") { phase = "selecting"; return "ok" }
    if (mode === "screen") return grab(["-o", Hyprland.focusedMonitor?.name ?? ""])
    if (mode === "window") { activeWin.running = true; return "ok" }
    return `unknown mode: ${mode}`
  }
  function cancel() { if (phase === "selecting") phase = "idle"; return "ok" }
  function finish() { phase = "idle"; return "ok" }
  // grab(), selected(), record(), stop() follow in 15.4–15.6
}
```

The `busy` guard turns many possible bugs into one clear answer. Pressing `Print` while
recording, or `Super+Shift+R` while selecting, simply returns `busy: …` over IPC.

The IPC target is a thin wrapper (every argument and return type annotated, [Ch 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)):

```qml
// in Ipc.qml
IpcHandler {
  target: "capture"
  function screenshot(mode: string): string      { return Capture.screenshot(mode, true) }
  function screenshotQuick(mode: string): string { return Capture.screenshot(mode, false) }
  function record(mode: string): string          { return Capture.record(mode) }
  function stop(): string                        { return Capture.stop() }
  function cancel(): string                      { return Capture.cancel() }
  function status(): string {
    return JSON.stringify({ phase: Capture.phase, recording: Capture.recording, elapsed: Capture.elapsed })
  }
}
```

```ini
# hyprland.conf
bind = , Print,        exec, qs -c island ipc call capture screenshot region
bind = SHIFT, Print,   exec, qs -c island ipc call capture screenshotQuick screen
bind = ALT, Print,     exec, qs -c island ipc call capture screenshot window
bind = SUPER SHIFT, R, exec, qs -c island ipc call capture record region
```

---

### 15.3 Freezing the screen: `ScreencopyView { live: false }`

A region selector feels right when the screen **stops moving** while you drag. Video keeps
playing underneath, but you see a still frame. `ScreencopyView` (in `Quickshell.Wayland`)
shows a capture of a `ShellScreen` or a toplevel. Verified properties
(`src/wayland/screencopy/view.hpp`):

| Property | Meaning |
|---|---|
| `captureSource` | a `ShellScreen`, a `Toplevel`, or `null` (clears) |
| `live` | `false` (default) = one still frame; `true` = live video |
| `hasContent` (ro) | the frame has arrived; use it to avoid a black flash |
| `sourceSize` (ro) | the size of the captured image in pixels |
| `paintCursor` | include the cursor (default false) |
| `captureFrame()` | take another still (only when `live` is false) |
| signal `stopped()` | the compositor ended the stream |

```qml
// the inline RegionSelector component in capture/CaptureWindows.qml
component RegionSelector: PanelWindow {
  id: w
  required property ShellScreen modelData
  screen: modelData
  anchors { top: true; bottom: true; left: true; right: true }
  exclusionMode: ExclusionMode.Ignore
  color: "transparent"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.namespace: "capture-select"
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive

  ScreencopyView { id: frozen; anchors.fill: parent; captureSource: w.modelData; live: false }

  Item {
    anchors.fill: parent
    visible: frozen.hasContent                 // nothing until the frame is there

    // Dim everything EXCEPT the selection: four rectangles around `sel`
    Rectangle { x: 0; y: 0; width: parent.width; height: sel.y; color: "#77000000" }
    Rectangle { x: 0; y: sel.y + sel.height; width: parent.width; height: parent.height - y; color: "#77000000" }
    Rectangle { x: 0; y: sel.y; width: sel.x; height: sel.height; color: "#77000000" }
    Rectangle { x: sel.x + sel.width; y: sel.y; width: parent.width - x; height: sel.height; color: "#77000000" }
    Rectangle { id: sel; color: "transparent"; border.color: "white"; border.width: 1
                property real ox; property real oy }
    // MouseArea: 15.4
  }
  Shortcut { sequence: "Escape"; onActivated: Capture.cancel() }
}
```

Why four rectangles and not one dark layer with a "hole"? QML has no cheap way to cut a hole
out of a rectangle. Four rectangles bound to `sel` are trivial and cost nothing. Before the first
press, `sel` is 0×0 at (0,0), so the whole screen is dimmed.

> The frozen frame is **only a backdrop**. We don't save it. The file comes from grim, which
> captures at the output's native scale (DECISIONS D9).

---

### 15.4 From a drag to global coordinates

A `MouseArea` gives positions **relative to this window**. With two monitors, the right-hand
window also starts at (0,0). grim and gpu-screen-recorder expect **global, logical
compositor coordinates**, the same layout `hyprctl monitors` shows. A `ShellScreen` has `x`
and `y` (its position in that layout), so the conversion is one addition:

```
global = screen.(x, y) + selection.(x, y)          // logical pixels on both sides
```

```qml
MouseArea {
  anchors.fill: parent
  cursorShape: Qt.CrossCursor
  onPressed: e => { sel.ox = e.x; sel.oy = e.y; sel.x = e.x; sel.y = e.y; sel.width = 0; sel.height = 0 }
  onPositionChanged: e => {
    sel.x = Math.min(sel.ox, e.x); sel.y = Math.min(sel.oy, e.y)        // drag in any direction
    sel.width = Math.abs(e.x - sel.ox); sel.height = Math.abs(e.y - sel.oy)
  }
  onReleased: {
    if (sel.width < 4 || sel.height < 4) return Capture.cancel()          // a click, not a drag
    const gx = Math.round(w.modelData.x + sel.x), gy = Math.round(w.modelData.y + sel.y)
    Capture.selected(`${gx},${gy} ${Math.round(sel.width)}x${Math.round(sel.height)}`)
  }
}
```

The string `"X,Y WxH"` is grim's `-g` format (the same format `slurp` prints). For the
recorder, `selected()` converts it to gpu-screen-recorder's `WxH+X+Y`:

```qml
function selected(geom) {                        // "x,y wxh" in global logical coords
  if (action === "record") {
    const [xy, wh] = geom.split(" "); const [x, y] = xy.split(",")
    return startRecording(["-w", "region", "-region", `${wh}+${x}+${y}`])
  }
  return grab(["-g", geom])
}
```

**Mixed scales.** On a 1.5× laptop panel next to a 1× monitor, everything above stays in
*logical* pixels and stays correct. grim converts to physical pixels itself. By default it
renders at the largest output scale (`grim -s` changes that), so a region on the 1.5× panel
gives a PNG 1.5× the selection size. That is the "pixel-exact" behaviour you want. Test it
anyway (task T4.5).

---

### 15.5 Taking the shot: grim, after the overlay is gone

If grim runs while the overlay is still on screen, the dim rectangles end up in your PNG. So
the order is:

1. `phase = "capturing"`: the `LazyLoader` becomes inactive and destroys the overlay windows.
2. Wait ~150 ms so the compositor has really dropped the surfaces. `Qt.callLater` is too
   early: the windows are gone in QML, but the next frame hasn't been composited yet.
3. Run grim.

```qml
property var _grimArgs: []
function grab(args) {
  phase = "capturing"
  lastFile = `${shotDir}/${stamp()}.png`
  _grimArgs = args
  afterOverlayGone.restart()
  return "ok"
}
Timer {
  id: afterOverlayGone; interval: 150
  onTriggered: {
    // paths go in as positional args ("$1", "$@"), never spliced into the script text
    grim.command = ["sh", "-c", 'mkdir -p "$1" && shift && grim "$@"', "sh",
                    root.shotDir, ...root._grimArgs, root.lastFile]
    grim.running = true
  }
}
Process {
  id: grim
  onExited: code => {
    if (code !== 0) { root.phase = "idle"; return }
    if (root.annotate) root.phase = "annotating"        // LazyLoader opens the Annotator
    else { root.copyFile(root.lastFile); root.phase = "idle" }
  }
}

Process { id: copy }
function copyFile(f) {
  copy.command = ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", f]
  copy.running = true
}
```

Look closely at the `sh -c` line. After the script string, the next argument (`"sh"`) becomes
`$0`, `shotDir` becomes `$1`, and the rest become `$2…`. The script runs `shift` after
`mkdir`, so `"$@"` is exactly the grim arguments plus the output file. Spaces or quotes in a
path can't break anything. (Plan 04 writes this without the `shift`, so double-check your
version: without the `shift`, grim also receives the directory as an argument.) This is
PRACTICES §9 in action. Use `sh -c` only for the redirect and the `&&`.

`wl-copy` needs the redirect (`< file`) because it reads the image from stdin. `Quickshell`'s
own clipboard API is text-only.

**Window mode.** `HyprlandToplevel` has no geometry (verified), so ask Hyprland:

```qml
Process {
  id: activeWin
  command: ["hyprctl", "-j", "activewindow"]
  stdout: StdioCollector { onStreamFinished: {
    const win = JSON.parse(text)
    root.grab(["-g", `${win.at[0]},${win.at[1]} ${win.size[0]}x${win.size[1]}`])
  } }
}
```

**Screen mode** is `grim -o <output>` with `Hyprland.focusedMonitor.name`.

---

### 15.6 Recording that survives hot reload

This is the trickiest part of the chapter. The obvious version looks fine:

```qml
// ❌ looks fine, corrupts files
Process { id: rec; command: ["gpu-screen-recorder", "-w", "screen", "-o", file] }
function stop() { rec.signal(2) }        // SIGINT lets the recorder finalise the mp4
```

…until you **save a QML file while recording**. Hot reload destroys every `Process`, and the
`Process` destructor kills its child (`src/io/process.cpp`: `~Process()` calls
`this->process->kill()`, which is SIGKILL). A SIGKILLed recorder never writes the mp4 index,
so the file won't play.

The fix (DECISIONS D10):

1. Start the recorder **detached** with `setsid … &`, so it isn't our child any more.
2. Print its pid with `echo $!` and keep the pid in **`PersistentProperties`**, which survives
   reloads.
3. Stop with **`kill -INT <pid>`**. SIGINT makes gpu-screen-recorder (and wf-recorder) finish
   and write the file.
4. Check once per second that the pid is still alive (`kill -0`), so a crash or an external
   `pkill` resets the state.
5. After a reload, `Component.onCompleted` sees a pid and restores `phase = "recording"`.

```qml
PersistentProperties {
  id: rec
  reloadableId: "capture.recorder"
  property int pid: 0
  property string file: ""
}

function record(mode) {                                     // the same key toggles
  if (phase === "recording") return stop()
  if (phase !== "idle") return `busy: ${phase}`
  action = "record"
  if (mode === "region") { phase = "selecting"; return "ok" }
  if (mode === "screen") return startRecording(["-w", Hyprland.focusedMonitor?.name ?? "screen"])
  return `unknown mode: ${mode}`
}

function startRecording(targetArgs) {
  rec.file = `${vidDir}/${stamp()}.mp4`
  launcher.command = ["sh", "-c",
    'mkdir -p "$1" && shift && { setsid gpu-screen-recorder "$@" >/dev/null 2>&1 & echo $!; }', "sh",
    vidDir, ...targetArgs, "-f", "60", "-a", "default_output", "-o", rec.file]
  launcher.running = true
  phase = "recording"
  return "ok"
}
Process {
  id: launcher                                   // exits immediately; only prints the pid
  stdout: StdioCollector { onStreamFinished: rec.pid = parseInt(text) }
}

function stop() {
  if (rec.pid <= 0) { phase = "idle"; return "not recording" }
  killer.command = ["kill", "-INT", String(rec.pid)]
  killer.running = true
  return "ok"                                    // the liveness check flips phase to idle
}
Process { id: killer }

property int elapsed: 0
Timer {
  interval: 1000; repeat: true; running: rec.pid > 0
  onTriggered: { root.elapsed++; alive.running = true }
}
Process {
  id: alive
  command: ["kill", "-0", String(rec.pid)]       // exit 0 = still running
  onExited: code => { if (code !== 0) { rec.pid = 0; root.elapsed = 0; root.phase = "idle" } }
}

Component.onCompleted: if (rec.pid > 0) phase = "recording"
```

Why is `$!` the recorder's own pid? A background job in a non-interactive `sh` isn't a
process-group leader, so `setsid` calls `setsid()` and then *execs* the recorder in the same
process instead of forking. // VERIFY on your system: compare `echo $!` with
`pgrep gpu-screen-recorder`.

Notes:

- `gpu-screen-recorder` monitor capture on AMD/Intel uses a small root helper
  (`gsr-kms-server`) and asks for permission once. `-w portal` avoids that but shows a picker.
- The CPU fallback is `wf-recorder -g "X,Y WxH" -f out.mp4`, which also stops cleanly on SIGINT.
- The bar's red dot reads `Capture.recording` and nothing else (read-only, [Ch 12 §12.9](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#129-status-icons-for-the-bar)).

**The test that proves it works (T4.8):** start a recording, change any QML file and save,
wait, stop, then `mpv` the file. It must play from start to end.

---

### 15.7 Annotation: `Shape` strokes, exported at native resolution

After grim writes the PNG, `phase = "annotating"` loads the `Annotator` window (another
Overlay, through a second `LazyLoader`). Three ideas make it simple:

1. **Strokes are data.** Store a plain JS array of
   `{ tool, color, width, points: [{x,y}] }`. Undo and redo are just array operations. Always
   **reassign** the array (`strokes = strokes.concat([s])`), because mutating it in place doesn't
   notify bindings.
2. **One `Shape` per stroke.** A `Repeater` over `strokes` creates a `Shape` with a `ShapePath`
   for each one. Shapes are GPU-rendered and only new strokes are added. A `Canvas` would repaint
   everything on each change and is software-rendered by default.
3. **`doc` has exactly the image's aspect ratio.** The image and the strokes live in one item,
   `doc`. Export with `doc.grabToImage(callback, probe.sourceSize)`. The second argument is the
   **target size**, so the item is re-rendered at the PNG's native pixel size, not at its
   smaller on-screen size. Because `doc` has the same aspect as the image, the strokes stay where
   you drew them.

```qml
// capture/Annotator.qml
import QtQuick
import QtQuick.Shapes
import Quickshell
import Quickshell.Wayland

PanelWindow {
  id: ed
  property string file
  anchors { top: true; bottom: true; left: true; right: true }
  exclusionMode: ExclusionMode.Ignore
  color: "#cc000000"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.namespace: "capture-annotate"
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive

  // ── document model ──
  property string tool: "pen"           // pen | rect
  property color ink: "#ff3b30"
  property var strokes: []
  property var redoStack: []
  property var live: null               // stroke being drawn
  function push(s) { strokes = strokes.concat([s]); redoStack = [] }
  function undo()  { if (strokes.length)   { redoStack = redoStack.concat([strokes.at(-1)]); strokes = strokes.slice(0, -1) } }
  function redo()  { if (redoStack.length) { strokes = strokes.concat([redoStack.at(-1)]); redoStack = redoStack.slice(0, -1) } }

  // Points to draw for a stroke: a pen is its points, a rect is 5 corners
  function outline(s) {
    if (s.tool !== "rect") return s.points.map(p => Qt.point(p.x, p.y))
    const a = s.points[0], b = s.points.at(-1)
    return [Qt.point(a.x, a.y), Qt.point(b.x, a.y), Qt.point(b.x, b.y), Qt.point(a.x, b.y), Qt.point(a.x, a.y)]
  }

  Image { id: probe; source: "file://" + ed.file; cache: false; visible: false }   // native size

  Item {
    id: doc
    readonly property real k: Math.min(ed.width  * 0.85 / Math.max(1, probe.sourceSize.width),
                                       ed.height * 0.80 / Math.max(1, probe.sourceSize.height))
    width:  probe.sourceSize.width  * k
    height: probe.sourceSize.height * k
    anchors.centerIn: parent

    Image { anchors.fill: parent; source: probe.source; cache: false; fillMode: Image.Stretch }

    Repeater {                                          // committed strokes
      model: ed.strokes
      delegate: Shape {
        required property var modelData
        anchors.fill: parent
        ShapePath {
          strokeColor: modelData.color; strokeWidth: modelData.width
          fillColor: "transparent"
          capStyle: ShapePath.RoundCap; joinStyle: ShapePath.RoundJoin
          PathPolyline { path: ed.outline(modelData) }
        }
      }
    }
    Shape {                                             // the live stroke under the cursor
      anchors.fill: parent
      visible: ed.live !== null
      ShapePath {
        strokeColor: ed.ink; strokeWidth: 4; fillColor: "transparent"
        capStyle: ShapePath.RoundCap; joinStyle: ShapePath.RoundJoin
        PathPolyline { path: ed.live ? ed.outline(ed.live) : [] }
      }
    }

    MouseArea {
      anchors.fill: parent
      cursorShape: Qt.CrossCursor
      onPressed: e => ed.live = { tool: ed.tool, color: ed.ink.toString(), width: 4, points: [{ x: e.x, y: e.y }] }
      onPositionChanged: e => {
        if (!ed.live) return
        // reassign a NEW object so the binding on `path` re-runs
        const pts = ed.live.tool === "rect" ? [ed.live.points[0], { x: e.x, y: e.y }]
                                            : ed.live.points.concat([{ x: e.x, y: e.y }])
        ed.live = Object.assign({}, ed.live, { points: pts })
      }
      onReleased: { if (ed.live && ed.live.points.length > 1) ed.push(ed.live); ed.live = null }
    }
  }

  function save(copy) {
    doc.grabToImage(r => {
      r.saveToFile(ed.file)                       // overwrite grim's PNG with the annotated one
      if (copy) Capture.copyFile(ed.file)
      Capture.finish()                            // phase → idle → LazyLoader destroys this window
    }, probe.sourceSize)                          // ← native resolution
  }

  Shortcut { sequence: "P";            onActivated: ed.tool = "pen" }
  Shortcut { sequence: "R";            onActivated: ed.tool = "rect" }
  Shortcut { sequence: "Ctrl+Z";       onActivated: ed.undo() }
  Shortcut { sequence: "Ctrl+Shift+Z"; onActivated: ed.redo() }
  Shortcut { sequence: "Ctrl+C";       onActivated: ed.save(true) }
  Shortcut { sequence: "Ctrl+S";       onActivated: ed.save(false) }
  Shortcut { sequence: "Escape";       onActivated: Capture.finish() }
}
```

And the loader for it, in `CaptureWindows.qml`:

```qml
LazyLoader {
  active: Capture.phase === "annotating"
  component: Annotator { file: Capture.lastFile }
}
```

Details worth knowing:

- `cache: false` on both images. The file is overwritten on save, and a cached copy would show
  the old one next time.
- The stroke width is stored in `doc` pixels. On export, everything is scaled by `1/k`, so a
  4 px line on screen becomes about `4/k` px in the PNG, the same thickness *relative to the
  image*. Usually that's what you want.
- `PathPolyline.path` takes an array of points. Feeding it a fresh array re-renders only that
  one Shape. For very long strokes, thin out the points (skip moves under 2 px).
- Arrows: draw a line plus two short lines at the end, all in one `PathPolyline`. Text: a
  `TextInput` placed at the click position, saved in the strokes array as `{ tool: "text", … }`.
- Blur/pixelate would need `MultiEffect` or a `ShaderEffect` over part of the image. Leave it for
  later.

---

### 15.8 Wallpaper on the Background layer

The wallpaper is one `PanelWindow` per screen on `WlrLayer.Background`. It has its own
singleton for the persisted state:

```qml
// wallpaper/Wallpaper.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io

Singleton {
  id: root
  readonly property string current: store.path
  property string previous: ""

  FileView {
    path: Quickshell.statePath("wallpaper.json")
    watchChanges: true
    onFileChanged: reload()
    onAdapterUpdated: writeAdapter()
    onLoadFailed: err => { if (err === FileViewError.FileNotFound) writeAdapter() }
    JsonAdapter {
      id: store
      property string path: ""
      property string dir: `${Quickshell.env("HOME")}/Pictures/Wallpapers`
    }
  }

  function set(p) {
    if (p === store.path) return "ok"
    previous = store.path
    store.path = p                              // adapterUpdated → writeAdapter → persisted
    return "ok"
  }

  Process {
    id: ls
    command: ["find", store.dir, "-maxdepth", "1", "-type", "f",
              "(", "-iname", "*.jpg", "-o", "-iname", "*.png", "-o", "-iname", "*.webp", ")"]
    stdout: StdioCollector { onStreamFinished: {
      const list = text.trim().split("\n").filter(f => f.length > 0).sort()
      if (!list.length) return
      root.set(list[(list.indexOf(store.path) + 1) % list.length])
    } }
  }
  function next() { ls.running = true; return "ok" }
}
```

(The `find` call is a plain argv list, so no shell and no quoting is involved. The parentheses
are separate arguments.)

**The cross-fade.** Two `Image` slots, `a` and `b`. The new picture goes into the slot that
isn't showing. When it has **finished decoding** (`status === Image.Ready`), we flip which one is
on top. Both opacities have a `Behavior`, so they cross-fade. After the fade, the old slot's
`source` is cleared so its pixels are freed.

```qml
// wallpaper/WallpaperLayer.qml
import QtQuick
import Quickshell
import Quickshell.Wayland

PanelWindow {
  id: w
  required property ShellScreen modelData
  screen: modelData
  anchors { top: true; bottom: true; left: true; right: true }
  exclusionMode: ExclusionMode.Ignore
  color: "black"
  WlrLayershell.layer: WlrLayer.Background
  WlrLayershell.namespace: "wallpaper"

  property bool aOnTop: true
  property Image pending: null
  // decode at SCREEN size, not file size
  readonly property size decodeSize: Qt.size(w.width * w.devicePixelRatio, w.height * w.devicePixelRatio)

  Image {
    id: a
    anchors.fill: parent
    asynchronous: true                           // decode off the GUI thread
    cache: false                                 // don't keep old wallpapers in Qt's cache
    fillMode: Image.PreserveAspectCrop
    sourceSize: w.decodeSize
    opacity: w.aOnTop ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.InOutQuad } }
    onStatusChanged: if (status === Image.Ready && w.pending === a) w.flip()
  }
  Image {
    id: b
    anchors.fill: parent
    asynchronous: true; cache: false
    fillMode: Image.PreserveAspectCrop
    sourceSize: w.decodeSize
    opacity: w.aOnTop ? 0 : 1
    Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.InOutQuad } }
    onStatusChanged: if (status === Image.Ready && w.pending === b) w.flip()
  }

  function swap(path) {
    const next = aOnTop ? b : a
    pending = next
    next.source = path ? "file://" + path : ""
    if (next.status === Image.Ready) flip()      // already decoded (rare)
  }
  function flip() { pending = null; aOnTop = !aOnTop; clearOld.restart() }
  Timer { id: clearOld; interval: 700; onTriggered: (w.aOnTop ? b : a).source = "" }

  Connections { target: Wallpaper; function onCurrentChanged() { w.swap(Wallpaper.current) } }
  Component.onCompleted: if (Wallpaper.current) a.source = "file://" + Wallpaper.current
}
```

```qml
// shell.qml (excerpt)
Variants { model: Quickshell.screens; delegate: WallpaperLayer {} }
```

```qml
// Ipc.qml
IpcHandler {
  target: "wallpaper"
  function set(path: string): string { return Wallpaper.set(path) }
  function next(): string            { return Wallpaper.next() }
  function get(): string             { return Wallpaper.current }
}
```

**Why `sourceSize` matters so much.** A decoded image takes width × height × 4 bytes. A
6000×4000 photo is **≈ 96 MB** at full size. Decoded at 2560×1440 it's **≈ 15 MB**. With two
slots on two monitors that's the difference between ~400 MB and ~60 MB. Without `sourceSize`,
Qt decodes the whole file and the GPU scales it down every frame.

Why not a tidy inline `component Slot: Image { … }` for the two near-identical images? An
inline component can't see the ids of the file around it (`w`, `a`, `b`), so it would need extra
properties passed in. For two items, repeating a few lines is simpler.

If you'd rather not own this, `hyprpaper` or `awww` (the renamed swww) can replace the whole
subsystem. The island doesn't care.

---

### 15.9 Debugging toolbox

**Logs first.** Everything starts with the log:

```bash
qs -c island                         # foreground: errors print here, every save reloads
qs log -c island -f                  # follow the log of a running (daemonized) instance
qs list                              # which instances are running
QT_LOGGING_RULES="quickshell.*=true" qs -c island     # very verbose Quickshell internals
```

QML warnings include `file:line`. The first warning after a save is usually the real one, and
the rest follow from it.

**Look at the compositor's view of your windows:**

```bash
hyprctl layers                      # every layer surface: namespace, layer, geometry
qs -c island ipc show               # every IPC target and function that got registered
qs -c island ipc call capture status
```

After a screenshot, `hyprctl layers` must **not** list `capture-select` any more. If it does,
your `LazyLoader.active` never became false.

**Prove that things unload:**

```qml
Component.onCompleted:   console.log("RegionSelector up on", modelData.name)
Component.onDestruction: console.log("RegionSelector gone")
```

**The symptom → cause table** (combines DEV-SETUP §4 with this chapter):

| Symptom | Likely cause / fix |
|---|---|
| `TypeError: Cannot read property … of null` at startup | service object not ready: use `?.` / `??` |
| Function missing from `qs ipc show` | missing type annotation on an argument or the return |
| Dim overlay appears in the screenshot | grim ran before the overlay was gone: keep the 150 ms Timer; `layerrule noanim` |
| Black flash when the selector opens | missing `visible: frozen.hasContent` |
| Region is offset on the second monitor | forgot `screen.x/y`: you sent window coordinates |
| Screenshot wrong size on a scaled monitor | you used `grabToImage` of the view; use grim |
| Esc does nothing in the selector | `keyboardFocus` isn't `Exclusive` |
| Recording mp4 won't play after editing QML | recorder was a child `Process`: detach it (15.6) |
| Bar says "recording" but nothing is | stale pid: the `kill -0` liveness Timer isn't running |
| Annotation strokes shifted in the export | `doc` aspect ≠ image aspect, or wrong `grabToImage` size |
| Annotated image shows the old picture | `cache: false` missing on the Image |
| Wallpaper fades to black first | flipped before `Image.Ready` |
| Memory grows with each wallpaper change | old slot never cleared, `cache: true`, or no `sourceSize` |
| Wi-Fi list empty | no `requestScan()`, or NetworkManager not running ([Ch 12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications)) |
| Volume always 0 | `PwObjectTracker` missing ([Ch 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service)) |
| Clicks don't reach apps beside the island | `mask` missing or hitBox stuck large ([Ch 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)) |
| Island not clickable at all | mask item is 0×0 |
| Binding loop on width | a view binds to `parent.width`: use implicit sizes |

**Live debug overlay.** Keep a `Config.debug` flag ([Ch 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)) and draw outlines while building:

```qml
Rectangle { visible: Config.debug; anchors.fill: parent; color: "transparent"; border.color: "red" }
```

Toggle it by editing `~/.local/state/quickshell/by-shell/<id>/settings.json`. `FileView`
watches the file, so the change applies without a reload.

---

### 15.10 Performance & memory checks

Quickshell is light when you let things unload. The rules from this course, in one place:

| Rule | Where you used it |
|---|---|
| Unload, don't hide: `Loader.active` / `LazyLoader.active` | island views ([Ch 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)), overlays ([15.1](#151-overlay-windows-that-exist-only-while-used)) |
| Decode images at display size: `sourceSize` | wallpaper, album art, thumbnails |
| `cache: false` for images you show once | wallpaper slots, the annotator |
| Background work only while someone looks | ref-counted scans ([Ch 12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications)), `Timer { running: … }` |
| Event-driven modules over polling `Process`es | Networking, Bluetooth, UPower, Pipewire |
| Timers that only run when needed | Mpris position, recorder liveness |
| Detached long-lived processes | recorder |

**Measure.** The question is always "does memory go back to where it started?":

```bash
# baseline
ps -o rss=,cmd= -C quickshell

# stress a subsystem, then compare
for i in $(seq 20); do qs -c island ipc call wallpaper next; sleep 1.5; done
ps -o rss=,cmd= -C quickshell

# or watch it live while toggling views
watch -n1 'ps -o rss,cmd -C quickshell'
```

Expect RSS to rise a little at first (Qt warms up caches and allocators) and then settle.
**Steady growth** over 20 cycles is a leak. Usual suspects: something kept alive by a
reference (an object stored in a singleton property), `visible: false` instead of unloading,
or images without `sourceSize`. To confirm, add `Component.onDestruction` logs to the suspect
and see whether they print.

For rendering cost, `QSG_INFO=1 qs -c island` prints which scenegraph backend is in use.
Animations that never stop (a `running: true` animation in a hidden item) keep the render loop
busy. Check that your CPU usage is ~0 % when the island is idle (`top -p $(pgrep -x quickshell)`).
// VERIFY: the process name can differ if you launch through a wrapper.

---

### 15.11 Capstone checklist

You now have every piece. The real build order, with acceptance checks, is in
**`island-shell/docs/TASKS.md`**. Work through it top to bottom and commit once per task
(`T4.8: detached recorder`). Here is where each chapter lands:

- [ ] **Phase 0 — Setup** ([Ch 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell), [7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)): deps, scaffold, qmlls, `Config` tokens, hot reload works.
- [ ] **Phase 1 — Island core** ([Ch 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland), [13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)): fixed transparent window, exclusion strip, mask +
      hitBox, morph, controller + registry, Loader repeater, IPC, focus grab, multi-monitor.
- [ ] **Phase 2 — Bar + services** ([Ch 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service)–[12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications)): `MaterialIcon`, workspace dots, clock,
      `AudioService`, `BatteryService`, status icons, OSD, optional tray.
- [ ] **Phase 3 — Control panel** ([Ch 12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications), [14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc)): pages, `NetworkService` with ref-counted scans
      and `connectWithPsk`, `BluetoothService`, routing + deep links.
- [ ] **Phase 4 — Capture** (this chapter): `Capture` state + IPC, frozen per-screen overlays,
      global coordinates, grim after the overlay is gone, mixed-scale check, `Annotator` with
      native-resolution export, detached recorder with **the mid-recording save test**, red dot.
- [ ] **Phase 5 — Wallpaper** (this chapter): `Wallpaper` persistence, `WallpaperLayer` with
      `sourceSize` + cross-fade + clearing the old slot, IPC + keybind, **RSS flat after 20 `next`**.
- [ ] **Phase 6 — Polish** (this chapter): hot reload with every view open and no warnings,
      monitor hot-plug, idle RSS vs after opening each view 20×, hit targets ≥ 28 px, DECISIONS
      updated.

When something in TASKS.md doesn't behave, use the table in [15.9](#159-debugging-toolbox) first, then read the C++
header for the type involved. In Quickshell, the `///` comments in the headers *are* the docs.

---

### Try it

1. Write `Capture.qml` with only `phase`, `screenshot()`, `cancel()` and the IPC `status`. Call
   `qs -c island ipc call capture screenshot region` and check `status` says `selecting`.
2. Add `CaptureWindows.qml` with the frozen `RegionSelector`. Press Esc, then run
   `hyprctl layers | grep capture`. It should print nothing.
3. Finish `selected()` + `grab()`. Take a region shot that crosses into your second monitor (if
   you have one) and open the PNG. Is it the right area, and does it contain no dimming?
4. Add the `Annotator`. Draw a pen stroke and a rectangle, undo once, redo, Ctrl+S. Open the
   file at 100 % zoom. Do the strokes sit exactly where you drew them?
5. Add recording. Start it, **edit and save `Capture.qml` itself**, wait 5 s, stop. Play the mp4.
6. Add the wallpaper. Put 5 images in `~/Pictures/Wallpapers`, bind `next` to a key, and press
   it 20 times while watching `ps -o rss= -C quickshell`.
7. *Stretch:* show the selection size (`1280×720`) in a small label that follows `sel`.

### Common mistakes

❌ Toggling overlay visibility:
```qml
PanelWindow { visible: Capture.phase === "selecting"; WlrLayershell.layer: WlrLayer.Overlay }
```
✅ Create and destroy it:
```qml
LazyLoader { active: Capture.phase === "selecting"; component: Variants { model: Quickshell.screens; delegate: RegionSelector {} } }
```

❌ Sending window-local coordinates to grim:
```qml
Capture.selected(`${sel.x},${sel.y} ${sel.width}x${sel.height}`)
```
✅ Add the screen's position:
```qml
Capture.selected(`${Math.round(w.modelData.x + sel.x)},${Math.round(w.modelData.y + sel.y)} ${Math.round(sel.width)}x${Math.round(sel.height)}`)
```

❌ Running grim right away (`Qt.callLater(runGrim)`): the dim overlay ends up in the PNG.
✅ Destroy the overlay, wait ~150 ms with a `Timer`, then run grim.

❌ Splicing paths into a shell string:
```qml
command: ["sh", "-c", `wl-copy --type image/png < ${file}`]
```
✅ Positional arguments:
```qml
command: ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", file]
```

❌ Recording with a child `Process` and stopping with `running = false` (SIGTERM, and SIGKILL on
reload): corrupt mp4.
✅ `setsid … & echo $!`, pid in `PersistentProperties`, `kill -INT pid`.

❌ Exporting the annotation at screen size:
```qml
doc.grabToImage(r => r.saveToFile(file))                 // PNG shrinks to the on-screen size
```
✅
```qml
doc.grabToImage(r => r.saveToFile(file), probe.sourceSize)
```

❌ Mutating the strokes array in place: `strokes.push(s)` (the Repeater never updates).
✅ `strokes = strokes.concat([s])`.

❌ Wallpaper `Image` without `sourceSize` and with the default `cache: true`. Memory climbs
by tens of MB with each change.
✅ `sourceSize: Qt.size(w.width * w.devicePixelRatio, w.height * w.devicePixelRatio)`,
`cache: false`, and clear the old slot after the fade.

### Check yourself

1. Which layer does the region selector use, and which does the wallpaper use? Why
   `exclusionMode: ExclusionMode.Ignore` on both?
2. Why `LazyLoader { active: … }` rather than `visible:` for the capture overlays?
3. What does `live: false` do on a `ScreencopyView`, and why gate the UI on `hasContent`?
4. A selection starts at (100, 50) in the window on a monitor positioned at x = 1920. What
   string do you send to grim for a 300×200 selection?
5. Why does grim run 150 ms after the overlay is destroyed and not immediately?
6. What exactly goes wrong if the recorder is a normal child `Process` and you save a QML file?
7. Why is the recorder's pid stored in `PersistentProperties`, and what restores
   `phase = "recording"` after a reload?
8. Why does `doc` need the same aspect ratio as the image, and what does the second argument of
   `grabToImage` do?
9. In the wallpaper cross-fade, why wait for `Image.Ready` before flipping, and why clear the
   old slot afterwards?
10. RSS climbs ~15 MB with every `wallpaper next` and never comes down. Name three things to check.

<details>
<summary>Answers</summary>

1. Selector (and annotator): `WlrLayer.Overlay`, above everything including fullscreen apps.
   Wallpaper: `WlrLayer.Background`, below everything. `Ignore` means they neither reserve
   space nor get pushed aside by other windows' exclusive zones, so they cover the whole output.
2. A hidden `PanelWindow` still exists (and toggling visibility destroys and recreates its
   surface). `LazyLoader.active: false` really destroys the windows, so nothing is left in
   `hyprctl layers` and no memory is held.
3. It captures one still frame instead of a live stream, so the screen looks frozen.
   `hasContent` becomes true when that frame has arrived. Before that the view is empty and you'd
   see a black flash.
4. `"2020,50 300x200"`: x = 1920 + 100, y = 0 + 50 (assuming that monitor's y is 0).
5. Destroying the windows in QML doesn't mean the compositor has already presented a frame
   without them. A short delay makes sure the overlay is really gone from the screen, so it isn't
   captured.
6. Hot reload destroys the `Process`, and its destructor kills the child with SIGKILL. The
   recorder can't finalise the mp4 (no index/moov), so the file doesn't play.
7. Normal properties reset on reload, but `PersistentProperties` (with a `reloadableId`) keep
   their values. `Component.onCompleted: if (rec.pid > 0) phase = "recording"` restores the
   phase, and the `kill -0` timer keeps checking.
8. The strokes are stored in `doc` coordinates. If `doc` had a different aspect, the image would
   be stretched or letter-boxed relative to the strokes, and they'd shift in the export. The
   second argument is the target size: the item is rendered at that pixel size (the image's
   native size) instead of its on-screen size.
9. Flipping before it's decoded fades to an empty slot (black flash). Clearing the old slot's
   `source` releases its decoded pixels. Otherwise two full wallpapers stay in memory per screen.
10. `sourceSize` set to screen size? `cache: false` on the slots? Is the old slot cleared after
    the fade (`clearOld` Timer)? Also: is anything storing references to old `Image`s?

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc)
