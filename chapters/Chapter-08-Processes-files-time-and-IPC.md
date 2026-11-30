## Chapter 8 — Processes, files, time & IPC

### Goals

By the end of this chapter you will be able to:

- run commands with `Process`, read their output with `StdioCollector`, and stream it line by line
  with `SplitParser`;
- pass user data to `sh -c` safely, stop processes with signals, and launch apps **detached**;
- read and write files with `FileView`, and map a JSON file to properties with `JsonAdapter`;
- schedule work with `Timer` and show time with `SystemClock`;
- control your shell from a terminal or keybind with `IpcHandler` and `qs ipc`;
- bind keys with Hyprland `exec` binds or with `GlobalShortcut`.

**Mini-result:** settings saved to `settings.json` (24-hour clock on/off), and a `bar toggle`
command bound to `SUPER + B`.

### Prerequisites

- [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state): `Config` and `State` singletons, the `bar/Bar.qml` window, `qs.*` imports.
- Comfort with a shell: argv, exit codes, signals, stdout/stderr.
- Verified against Quickshell v0.3.2: `src/io/process.hpp`, `datastream.hpp`, `fileview.hpp`,
  `FileView.qml`, `jsonadapter.hpp`, `ipchandler.hpp`, `src/core/clock.hpp`,
  `src/wayland/hyprland/global_shortcuts/qml.hpp`, `src/launch/parsecommand.cpp`.

All the types in 8.1–8.4 come from `import Quickshell.Io`.

---

### 8.1 `Process`: running a command

```qml
import QtQuick
import Quickshell
import Quickshell.Io

Scope {
  Process {
    id: kernel
    command: ["uname", "-r"]              // argv: one string per argument
    running: true                         // start it (once the config has loaded)

    stdout: StdioCollector {
      id: out
      onStreamFinished: console.log("kernel:", out.text.trim())
    }
    onExited: (exitCode, exitStatus) => console.log("uname exited with", exitCode)
  }
}
```

What each piece does (from `process.hpp`):

| Member | Meaning |
|---|---|
| `command` | a **list**, not a shell line. `["echo", "hello"]`, never `["echo hello"]` |
| `running` | `true` starts it (if `command` is non-empty); `false` sends **SIGTERM** |
| `processId` | pid while running, otherwise `null` |
| `workingDirectory` | defaults to Quickshell's working directory |
| `environment` | JS object of changes: `({ LANG: "C", DEBUG: null })` (`null` removes). Note the `( )` |
| `clearEnvironment` | start from an empty environment |
| `stdout` / `stderr` | a parser (`StdioCollector` or `SplitParser`) |
| `stdinEnabled` + `write(str)` | feed the process's stdin |
| signals `started()`, `exited(exitCode, exitStatus)` | lifecycle |

A `running: true` process is started only after the whole config has loaded (it's a post-reload
hook), so it can safely refer to other objects.

#### Running it again

`running` is a state, not a button. Setting it to `true` while it's already running does nothing.
To run a one-shot command again, or with new arguments, use **`exec()`**:

```qml
Process { id: notify }

// later, e.g. in a TapHandler:
notify.exec(["notify-send", "Quickshell", "Hello from the bar"])
// exec() = stop the old run, set command (and optional environment/workingDirectory), start
notify.exec({ command: ["date"], environment: ({ LC_TIME: "C" }) })
```

Restart-forever, for a watcher that should never die (from the header):

```qml
Process {
  command: ["some-watcher"]
  running: true
  onRunningChanged: if (!running) running = true
}
```

#### Polling with a `Timer`

```qml
import QtQuick
import Quickshell.Io

Item {
  property string uptime: ""

  Process {
    id: uptimeProc
    command: ["uptime", "-p"]
    stdout: StdioCollector { onStreamFinished: uptime = text.trim() }   // `text` = the collector's
  }
  Timer {
    interval: 60 * 1000
    running: true
    repeat: true
    triggeredOnStart: true                // run once immediately
    onTriggered: uptimeProc.running = true
  }
}
```

Polling is the last resort. Prefer a Quickshell module (Hyprland, Pipewire, UPower, Networking,
Mpris; Part III) or a long-running process that **pushes** events (8.2).

---

### 8.2 Reading output: `StdioCollector` vs `SplitParser`

**`StdioCollector`** collects everything and gives it to you at the end:

| Member | Meaning |
|---|---|
| `text` | output as a string |
| `data` | output as an `ArrayBuffer` |
| `waitForEnd` | default `true`: `text`/`data` don't change until the stream ends |
| signal `streamFinished()` | the process closed the stream |

```qml
Process {
  command: ["hyprctl", "-j", "monitors"]
  running: true
  stdout: StdioCollector {
    onStreamFinished: {
      const monitors = JSON.parse(text);
      console.log(monitors.map(m => m.name).join(", "));
    }
  }
  stderr: StdioCollector {
    onStreamFinished: if (text) console.warn("hyprctl:", text)
  }
}
```

**`SplitParser`** emits `read(data)` once per chunk, split by `splitMarker` (default `"\n"`).
Use it for processes that keep running and print events:

```qml
Process {
  id: pulseEvents
  command: ["pactl", "subscribe"]            // prints a line per audio event
  running: true
  stdout: SplitParser {
    onRead: line => {
      if (line.includes("sink")) console.log("audio changed:", line);
    }
  }
  onExited: running = true                   // restart if it dies (pipewire restart, …)
}
```

(For audio you'll use the Pipewire module in [Chapter 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service). The pattern is what matters: one
long-running process, many events, no polling.)

A parser set to `null` **closes that channel permanently**, even if you attach one later. If you
don't care about output, just don't set `stdout`.

---

### 8.3 Using a real shell safely

`command` is not run by a shell, so pipes, redirects, `~` and `$VAR` don't work. When you need
them, run `sh -c` explicitly, and **pass data as positional arguments**, never by pasting it into
the script string:

```qml
// ❌ splicing: breaks on spaces and quotes, and runs whatever is in `file`
Process { command: ["sh", "-c", `wl-copy --type image/png < ${file}`] }

// ✅ the script is constant; the data arrives as "$1"
Process { command: ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", file] }
//                                                               ^ $0  ^ $1
```

After the script, the next argv entry becomes `$0` (conventionally `"sh"`), then `$1`, `$2`, ….
The file name can contain spaces, quotes or `; rm -rf ~`, and it's still just a file name.

The same goes for scripts: `["sh", Quickshell.shellPath("scripts/foo.sh"), arg]` unless the
script has a shebang and the executable bit.

---

### 8.4 Stopping, signals, detaching and hot reload

```qml
Process {
  id: recorder
  command: ["wf-recorder", "-f", Quickshell.cachePath("rec.mp4")]
}

// stop politely (SIGTERM):
recorder.running = false
// send a specific signal, e.g. SIGINT so the recorder finalizes the file:
recorder.signal(2)
```

`signal(n)` does nothing if the process isn't running.

#### Hot reload kills children

Remember [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state): a hot reload builds a new object tree. The old `Process` is destroyed, and
its destructor calls `kill()` on the child (**SIGKILL**, no chance to clean up). That is fine for
`uname`, and a disaster for a screen recording: save a QML file mid-recording and the video is
corrupt.

Anything that must outlive a reload, or the shell itself, should be **detached**:

```qml
import Quickshell
import Quickshell.Io

// launch an app: not tracked, not killed by Quickshell
Quickshell.execDetached(["firefox"])
Quickshell.execDetached({ command: ["foot"], workingDirectory: Quickshell.env("HOME") })

// or from a Process object (uses its command/env/cwd; `running` stays false)
Process { id: term; command: ["kitty"] }
// term.startDetached()
```

| You want | Use |
|---|---|
| output, exit code, a pid to signal later | `Process` (dies on reload) |
| launch an app the user keeps | `Quickshell.execDetached([...])` |
| a long job you must stop later (recorder) | detach with `setsid` and store the pid in `PersistentProperties`; [Chapter 15](Chapter-15-Capture-wallpaper-debugging-and-performance.md#chapter-15--capture-wallpaper-debugging--performance) builds this |

---

### 8.5 Files: `FileView`

`FileView` is a reader/writer for small and medium text files.

```qml
import QtQuick
import Quickshell.Io

Text {
  FileView { id: hostname; path: "/etc/hostname" }
  text: hostname.text().trim()             // a function, but reactive like a property
}
```

`text()` and `data()` are functions only for technical reasons; the header says to treat them
like properties: bindings update when the file loads. Before the load finishes they return an
empty string, which bindings handle gracefully.

Main members (from `fileview.hpp` and `FileView.qml`):

| Member | Default | Meaning |
|---|---|---|
| `path` | — | file to read; `""` unloads |
| `preload` | `true` | start reading in the background as soon as `path` is set |
| `blockLoading` | `false` | `text()` blocks until the **first** load is done |
| `blockAllReads` | `false` | also block on every path change ("we cannot think of a valid use case") |
| `watchChanges` | `false` | emit `fileChanged()` when the file changes on disk |
| `atomicWrites` | `true` | write to a temp file, then rename over the original |
| `blockWrites` | `false` | block the UI until a write completes |
| `printErrors` | `true` | log read/write errors |
| `loaded` | — | a file is loaded |
| `reload()`, `setText(s)`, `setData(buf)`, `writeAdapter()`, `waitForJob()` | | methods |
| `loaded()`, `loadFailed(err)`, `saved()`, `saveFailed(err)`, `fileChanged()`, `adapterUpdated()` | | signals |

Watching a file you edit by hand:

```qml
FileView {
  id: notes
  path: Quickshell.statePath("notes.txt")
  watchChanges: true
  onFileChanged: reload()                  // watchChanges only notifies; you choose to reload
  onLoadFailed: err => console.warn("notes:", FileViewError.toString(err))
}
// writing:  notes.setText("buy milk\n")   → saved() or saveFailed(err)
```

`FileViewError` values: `Success`, `Unknown`, `FileNotFound`, `PermissionDenied`, `NotAFile`.

**Blocking**: the header recommends `blockLoading` **only** for files that must be there before
your windows appear, such as configuration, read during startup. Everywhere else, let it load
asynchronously and let bindings catch up.

---

### 8.6 `JsonAdapter`: a JSON file as properties

Parsing and stringifying JSON by hand gets old fast. A `JsonAdapter` inside a `FileView` (it's
the default property, `adapter`) turns each declared property into a key of the file:

```qml
import QtQuick
import Quickshell
import Quickshell.Io

FileView {
  path: Quickshell.statePath("settings.json")
  blockLoading: true                       // settings must exist before windows read them
  watchChanges: true
  onFileChanged: reload()                  // edits on disk → properties
  onAdapterUpdated: writeAdapter()         // property changes in QML → disk
  onLoadFailed: err => {
    if (err === FileViewError.FileNotFound) writeAdapter();   // first run: create with defaults
  }

  JsonAdapter {
    id: settings
    property bool clock24h: true
    property string barPosition: "top"
    property list<string> pinnedApps: ["firefox", "kitty"]
    property JsonObject bar: JsonObject {
      property int height: 32
    }
    property var extra: ({})               // free-form JSON object
  }
}
```

which produces:

```json
{
  "clock24h": true,
  "barPosition": "top",
  "pinnedApps": ["firefox", "kitty"],
  "bar": { "height": 32 },
  "extra": {}
}
```

- Supported types: `int`, `bool`, `string`, `real`; `JsonObject` sub-objects; `var` for arbitrary
  JSON; and `list<…>` of those.
- When the file loads, only properties whose value **changed** are updated, so bindings don't
  thrash.
- Changing a property from QML emits the FileView's `adapterUpdated()`. Nothing is written until
  you call `writeAdapter()`; the `onAdapterUpdated: writeAdapter()` line makes it automatic.
- The `onLoadFailed → writeAdapter()` line is a community pattern (the docs only list the
  signal): on the first run the file doesn't exist, so we create it with the defaults.
- Keys missing from the file keep their QML default, so adding a new setting is just adding a
  property.

Like `var` properties in general ([Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)), mutating a `var` or list in place doesn't notify:
`settings.pinnedApps = settings.pinnedApps.concat(["foot"])`, not `.push("foot")`.

---

### 8.7 Time: `Timer` and `SystemClock`

`Timer` is plain QtQml (available with `import QtQuick`):

```qml
Timer {
  id: hideTimer
  interval: 1500          // ms
  repeat: false           // one-shot
  onTriggered: State.setBarVisible(false)
}
// hideTimer.restart() — start, or reset the countdown if already running
```

Typical uses: auto-hide an OSD (`restart()` on each change), debounce rapid events, polling
(8.1). A `Timer` inside a `Loader`ed view stops when the view unloads, which is exactly what you
want.

For **showing** the time, don't run a 1-second `Timer` with `new Date()`. Use `SystemClock`
(from `import Quickshell`):

```qml
import QtQuick
import Quickshell

Text {
  SystemClock { id: clock; precision: SystemClock.Minutes }
  text: Qt.formatDateTime(clock.date, "HH:mm")
}
```

| Member | Meaning |
|---|---|
| `precision` | `SystemClock.Hours`, `Minutes` or `Seconds` (default `Seconds`) |
| `date` | current date-time, updated at each precision boundary |
| `hours`, `minutes`, `seconds` | numbers (lower units are 0 at coarser precision) |
| `enabled` | default `true`; `false` pauses updates |

Updates are aligned to the real boundary (within ±50 ms), so the minute flips when the system
minute flips, not "some time in the next 60 s". `precision: Minutes` means one wake-up per
minute instead of 60. The header's advice: use `clock.date` rather than `new Date()`, because the
update may fire up to 50 ms *before* the boundary.

Common formats: `"HH:mm"` (24 h), `"h:mm AP"` (12 h), `"ddd d MMM"` (Tue 3 Mar).

---

### 8.8 IPC: `IpcHandler` and `qs ipc`

You want `SUPER + B` to toggle the bar. Hyprland can run commands on a key; the shell needs a way
to accept commands from outside. That's `IpcHandler`:

```qml
// Ipc.qml  (shell root; created from shell.qml)
import QtQuick
import Quickshell
import Quickshell.Io
import qs

Scope {
  IpcHandler {
    target: "bar"                                   // required, unique per instance

    function toggle(): void { State.toggleBar(); toggled(State.barVisible); }
    function show(): void   { State.setBarVisible(true); }
    function hide(): void   { State.setBarVisible(false); }
    function isVisible(): bool { return State.barVisible; }
    function setClock24h(on: bool): void { Config.setClock24h(on); }

    readonly property bool barVisible: State.barVisible   // readable with `qs ipc prop get`
    signal toggled(visible: bool)                          // observable with `qs ipc listen`
  }
}
```

**Every argument and the return type must be annotated, or the function is not registered.**
Allowed types (from `ipchandler.hpp`):

| Type | As argument | As return value |
|---|---|---|
| `string` | passed as-is | printed as-is |
| `int` | must parse as an integer | printed |
| `bool` | `"true"`, `"false"`, or an integer (0 = false) | `true`/`false` |
| `real` | any number | printed |
| `color` | named colour or hex (`RGB`, `RRGGBB`, `AARRGGBB`, optional `#`) | `#AARRGGBB` |
| `void` | — | nothing |

At most 10 arguments, no overloading. Signals may have 0 or 1 argument of these types.

```qml
// ❌ not registered: missing annotations (an error is logged, it's absent from `ipc show`)
function toggle() { State.toggleBar() }
function setVolume(v): void { … }

// ✅
function toggle(): void { State.toggleBar() }
function setVolume(v: real): void { … }
```

#### The command line

```bash
qs -c learn ipc show                             # list targets, functions, signals, props
qs -c learn ipc call bar toggle
qs -c learn ipc call bar setClock24h false
qs -c learn ipc call bar isVisible               # prints: true
qs -c learn ipc prop get bar barVisible          # prints: true
qs -c learn ipc listen bar toggled               # prints each emission; `wait` = just one
```

- `-c learn` picks the config (instance) to talk to. Without it you reach the default config,
  which may be a different shell. `-p <path>`, `-i <instance id>`, `--pid` and `-n/--newest` also
  work. The option is accepted before or after `ipc` (`qs ipc -c learn call …`).
- Since 0.3, IPC only reaches instances on the **same display** (Wayland/X connection) as the
  caller. From a TTY or over SSH, add `--any-display`: `qs ipc --any-display -c learn call bar toggle`.
- `qs msg` is the deprecated old name for `ipc call`.

#### Where to put handlers

Put all handlers in one `Ipc.qml` that `shell.qml` instantiates directly. If you put an
`IpcHandler` inside a **singleton**, remember [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state): nobody references the singleton, so it is
never created, so the handler never registers. And don't put it inside a `Variants` delegate:
`target` must be unique, and you'd get one per monitor.

---

### 8.9 Keybinds: Hyprland `exec` vs `GlobalShortcut`

**Option 1: `exec` binds** call the IPC from Hyprland:

```ini
# ~/.config/hypr/hyprland.conf
exec-once = qs -c learn -d                          # start the shell daemonized at login

bind = SUPER, B, exec, qs -c learn ipc call bar toggle
bind = SUPER SHIFT, B, exec, qs -c learn ipc call bar setClock24h true
```

Simple and debuggable: run the same line in a terminal. Each press starts a short-lived `qs`
process, which adds a little latency (`// VERIFY`: typically tens of milliseconds; fine for
toggles).

**Option 2: `GlobalShortcut`** (Hyprland only, `import Quickshell.Hyprland`) registers a shortcut
over Hyprland's global-shortcuts protocol. No process is spawned:

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland
import qs

Scope {
  GlobalShortcut {
    appid: "learn"                       // default "quickshell"
    name: "toggleBar"
    description: "Toggle the learn bar"  // shown by `hyprctl globalshortcuts`
    onPressed: State.toggleBar()
    // onReleased, and the `pressed` property, give you hold-to-show behaviour
  }
}
```

```ini
bind = SUPER, B, global, learn:toggleBar          # <appid>:<name>
```

Rules from the header:

- `appid`, `name` and `description` **can't change at runtime**.
- The protocol forbids duplicate `appid:name` pairs. Within one Quickshell instance this is
  handled (all users are notified), but **two instances** (say `qs -c learn` and `qs -c island`
  both with `quickshell:toggleBar`) or a clash with XDPH make the later registrant **crash**. Use
  a distinct `appid` per shell.
- "Notified" means: put a `GlobalShortcut` inside a per-monitor `Variants` and one key press
  calls `onPressed` once per monitor, so a toggle flips N times. Keep shortcuts in one place.

| | `exec` + IPC | `GlobalShortcut` |
|---|---|---|
| latency | a process spawn per press | direct |
| key release / hold | no | `onReleased`, `pressed` |
| testable from a terminal | yes, same command | no (`hyprctl dispatch global learn:toggleBar` `// VERIFY`) |
| works without Hyprland | yes (any compositor's bind) | no |

The Island Shell uses `exec` + IPC for most binds, because the same commands double as a
scripting API.

---

### Try it — persisted settings + an IPC toggle

Continue from [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state).

**1. Add settings to `Config.qml`** (keep the tokens from [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state); add this inside `Singleton { }`
and add `import Quickshell.Io` at the top):

```qml
  // ── user settings, persisted to ~/.local/state/quickshell/by-shell/<id>/settings.json
  readonly property bool clock24h: settings.clock24h

  function setClock24h(on: bool): void { settings.clock24h = on; }   // → adapterUpdated → write

  FileView {
    path: Quickshell.statePath("settings.json")
    blockLoading: true
    watchChanges: true
    onFileChanged: reload()
    onAdapterUpdated: writeAdapter()
    onLoadFailed: err => { if (err === FileViewError.FileNotFound) writeAdapter(); }

    JsonAdapter {
      id: settings
      property bool clock24h: true
    }
  }
```

**2. Show a clock in `bar/Bar.qml`**: replace the label's `text`:

```qml
    SystemClock { id: clock; precision: SystemClock.Minutes }

    Text {
      id: label
      anchors.centerIn: parent
      font: Config.type.body
      color: Config.color.onSurface
      text: Qt.formatDateTime(clock.date, Config.clock24h ? "HH:mm" : "h:mm AP")
    }
```

and make a tap flip the setting:

```qml
    TapHandler { onTapped: Config.setClock24h(!Config.clock24h) }
```

**3. Create `Ipc.qml`** with the handler from 8.8.

**4. Update `shell.qml`**: remove the temporary `FloatingWindow` from [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) and add `Ipc {}`:

```qml
import QtQuick
import Quickshell
import qs
import qs.bar

ShellRoot {
  Component.onCompleted: { State; Config; }    // create both at startup

  Variants {
    model: Quickshell.screens
    Bar {}
  }

  Ipc {}
}
```

**5. Bind the key** in `hyprland.conf` and reload Hyprland (`hyprctl reload`):

```ini
bind = SUPER, B, exec, qs -c learn ipc call bar toggle
```

Check:

1. `qs -c learn ipc show` lists `target bar` with all five functions, the signal and the property.
2. `SUPER + B` hides and shows the bar on every monitor.
3. Tap the clock: it switches to 12-hour format. `cat ~/.local/state/quickshell/by-shell/*/settings.json`
   shows `"clock24h": false`.
4. Restart the shell (`qs kill -c learn; qs -c learn`): the 12-hour format is still there (disk),
   but the bar is visible again (`PersistentProperties` only survives reloads).
5. Edit `settings.json` by hand, set `true`, save: the bar updates without a reload (`watchChanges`).
6. In a second terminal: `qs -c learn ipc listen bar toggled`, then press `SUPER + B` a few times.

**Stretch:** replace the `exec` bind with a `GlobalShortcut { appid: "learn"; name: "toggleBar" }`
in `Ipc.qml`, and make holding `SUPER + B` show the bar only while held (`onPressed` /
`onReleased`).

---

### Common mistakes

| ❌ | ✅ |
|---|---|
| `command: ["ls -la /tmp"]` | `command: ["ls", "-la", "/tmp"]` |
| `command: ["sh", "-c", "notify-send " + title]` | `["sh", "-c", 'notify-send "$1"', "sh", title]` |
| `proc.running = true` to re-run with new args while it runs | `proc.exec([...])` |
| `stdout: null` "to ignore output", then attaching a parser later | omit `stdout`; `null` closes it forever |
| Recorder as a child `Process` (killed by SIGKILL on every save) | detach it; keep the pid in `PersistentProperties` |
| Launching apps with `Process` (they die with the shell) | `Quickshell.execDetached([...])` |
| `JSON.parse(file.text())` with no fallback while it's still loading (`""` → throws) | `blockLoading` for startup config, or guard empty text, or use `JsonAdapter` |
| `watchChanges: true` without `onFileChanged: reload()` | add the reload |
| JsonAdapter edits but nothing saved | `onAdapterUpdated: writeAdapter()` |
| `settings.list.push(x)` | `settings.list = settings.list.concat([x])` |
| 1-second `Timer` + `new Date()` for a clock | `SystemClock { precision: SystemClock.Minutes }` |
| `function toggle() { … }` in an `IpcHandler` | `function toggle(): void { … }` |
| `IpcHandler` in an unreferenced singleton or in `Variants` | one `Ipc.qml` instantiated from `shell.qml` |
| `qs ipc call bar toggle` reaches another shell | `qs -c learn ipc call …` |
| IPC from a TTY/SSH finds no instance | `--any-display` |
| Same `GlobalShortcut` appid:name in two shells | a unique `appid` per shell |

---

### Check yourself

1. Why does `command: ["echo $HOME"]` fail, and how do you fix it two ways?
   <details><summary>Answer</summary><code>command</code> is argv, not a shell line, so it tries to run a program literally named <code>echo $HOME</code>. Fix: <code>["sh", "-c", "echo $HOME"]</code>, or better, no shell: <code>["echo", Quickshell.env("HOME")]</code>.</details>

2. When do you use `StdioCollector`, and when `SplitParser`?
   <details><summary>Answer</summary><code>StdioCollector</code> for commands that finish and print one result (read <code>text</code> in <code>onStreamFinished</code>). <code>SplitParser</code> for long-running commands that print events line by line (<code>onRead</code>).</details>

3. What happens to a running child `Process` when you save a QML file, and why does it matter for recordings?
   <details><summary>Answer</summary>The hot reload destroys the old <code>Process</code>, whose destructor kills the child with SIGKILL. A recorder gets no chance to finalize its file. Detach long-lived jobs.</details>

4. In `["sh", "-c", 'cp "$1" "$2"', "sh", src, dst]`, what are `$0`, `$1` and `$2`?
   <details><summary>Answer</summary><code>$0</code> = <code>"sh"</code>, <code>$1</code> = <code>src</code>, <code>$2</code> = <code>dst</code>. The data is never parsed as shell code.</details>

5. Which three FileView handlers make the JSON settings pattern work, and what does each do?
   <details><summary>Answer</summary><code>onFileChanged: reload()</code> (disk → properties, with <code>watchChanges</code>), <code>onAdapterUpdated: writeAdapter()</code> (properties → disk), <code>onLoadFailed: … writeAdapter()</code> on <code>FileNotFound</code> (create the file with defaults on first run).</details>

6. Why prefer `SystemClock` with `precision: SystemClock.Minutes` over a `Timer` for an HH:mm clock?
   <details><summary>Answer</summary>It wakes once per minute, aligned to the real minute boundary (±50 ms), and gives a correct <code>date</code>. A 1-second timer wakes 60× as often and still flips up to a second late.</details>

7. This handler isn't listed by `qs ipc show`. Why? `function setVolume(v): void { … }`
   <details><summary>Answer</summary>The argument <code>v</code> has no type annotation. Every argument and the return type must be annotated (<code>v: real</code>), otherwise the function isn't registered.</details>

8. You put `GlobalShortcut { name: "toggleBar"; onPressed: State.toggleBar() }` inside the per-monitor `Bar.qml`. With two monitors, pressing the key seems to do nothing. Why?
   <details><summary>Answer</summary>There are two registrations of the same appid:name in one instance; both are notified, so the bar toggles twice and ends where it started. Keep one <code>GlobalShortcut</code> outside <code>Variants</code>.</details>

9. Give the command that reads the `barVisible` property of target `bar` in the `learn` shell from an SSH session.
   <details><summary>Answer</summary><code>qs ipc --any-display -c learn prop get bar barVisible</code></details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) · [Next: Chapter 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service)
