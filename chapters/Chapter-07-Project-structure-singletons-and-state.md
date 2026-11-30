## Chapter 7 — Project structure, singletons & state

### Goals

By the end of this chapter you will be able to:

- split a shell into folders and import them as `qs.<dir>` modules;
- explain what Quickshell's **automatic `qmldir`** does, and the naming rules it imposes;
- write a **singleton** (`pragma Singleton` + `Singleton {}`) and know *when* it is created;
- write a **service**: read-only state plus functions, named `*Service`;
- keep design tokens in one `Config` singleton (and know about `.qml.json` singletons);
- keep state across hot reloads with `PersistentProperties` and `reloadableId`;
- find the right directory for data with `Quickshell.statePath()` & co;
- follow the **one-direction data flow** used by the Island Shell.

**Mini-result:** a `Config` singleton (design tokens) and a `State` singleton (bar visibility
that survives hot reload), used by the bar from [Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland).

### Prerequisites

- [Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders) (custom components in their own files, `property`, `readonly property`, `required`).
- [Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) (the per-monitor bar). We'll split it into files here.
- Verified against Quickshell v0.3.2: `src/core/scan.cpp` (module scanning), `singleton.hpp`,
  `persistentprops.hpp`, `reload.hpp`, `qmlglobal.hpp`.

---

### 7.1 Why structure matters

After [Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) everything lives in `shell.qml`. That's fine for 60 lines. The Island Shell has
about 25 files: a bar, an island with several views, a control panel, services for audio and
network, a capture tool and a wallpaper. In one file you couldn't find anything, and every
window would read system state its own way.

Three ideas fix this:

1. **One component per file**, grouped in folders by purpose.
2. **Singletons** for things that exist exactly once (design tokens, state, system services).
3. **One direction of data**: system → services → views; views call functions to change things.

---

### 7.2 The folder layout

This is the layout we'll grow into (a trimmed version of `island-shell/docs/ARCHITECTURE.md`):

```text
~/.config/quickshell/learn/          → qs -c learn
├── shell.qml                root: creates windows, touches singletons
├── Config.qml               singleton: design tokens            (import qs)
├── State.qml                singleton: UI state                 (import qs)
├── bar/
│   └── Bar.qml              per-screen bar window               (import qs.bar)
├── components/
│   ├── IconButton.qml       reusable widgets                    (import qs.components)
│   └── Pill.qml
└── services/
    └── ClockService.qml     shared system state, no UI          (import qs.services)
```

Rules from the project:

- A **service** exists only if two or more views share the data or it has real logic.
- A **component** file exists only if two or more files use it. Otherwise use an inline
  `component Foo: …` ([Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)).
- No hand-written `qmldir`, no `"root:/"` imports.

---

### 7.3 `qs.*` imports and the automatic `qmldir`

In plain Qt, a folder of QML files becomes an importable module only if it has a `qmldir` file
listing its types. Quickshell **writes that file for you**, in memory, for every folder in your
shell. From `scan.cpp`, for `services/` it synthesizes something like:

```text
module qs.services
singleton ClockService 1.0 ClockService.qml
AudioService 1.0 AudioService.qml
```

So any file can write:

```qml
import QtQuick
import qs                 // the shell's root folder: Config, State
import qs.services        // services/
import qs.components      // components/
import qs.bar             // bar/

Item {
  implicitWidth: Config.space.l
}
```

The rules that fall out of the scanner code:

| Rule | Consequence |
|---|---|
| Only files whose name **starts with an uppercase letter** and ends in `.qml` are registered | `pill.qml` is silently not a type. Name it `Pill.qml` |
| A file whose first lines include `pragma Singleton` is registered as `singleton` | that's how `Config` becomes usable without creating it |
| The folder path becomes the module name, `/` → `.` | `views/pages/` → `import qs.views.pages` |
| Folder names may only use `a-z A-Z 0-9 _` | `my-widgets/` gets a warning and **no module line**, so `import qs.my-widgets` can't work. Use `my_widgets/` or `widgets/` |
| If a folder contains its own `qmldir`, synthesis is **disabled** for that folder | don't write one |
| `//@ pragma Internal` in a file marks it `internal` | the type is visible only inside its own folder |
| The root folder is module `qs` | `import qs` gives you `Config` and `State` |

Files in the **same folder** see each other without an import (normal QML behaviour), so
`bar/Bar.qml` can use `bar/BarClock.qml` directly. Anything in another folder needs `import qs.<dir>`.

The old style is gone since Quickshell 0.2:

```qml
// ❌ pre-0.2 style
import "root:/services"

// ✅
import qs.services
```

**Editor support.** On the first run Quickshell writes the import paths into `.qmlls.ini` in
your shell folder, so `qmlls` can resolve `qs.*`. Add `.qmlls.ini` to `.gitignore`, and restart
the language server after the first `qs -c learn` if completion is missing.

**JavaScript helpers** (`utils.js`) aren't QML types and aren't in the `qmldir`. Import them by
relative path: `import "../utils.js" as Utils`. Most shells need very little JS; prefer functions
on a singleton.

---

### 7.4 Singletons

A singleton is a QML object that exists **once per shell** and can be used by name from any file
that imports its module. In Quickshell a singleton file has two required parts:

```qml
// State.qml  (in the shell root)
pragma Singleton                 // 1. the pragma, before the imports

import QtQuick
import Quickshell

Singleton {                      // 2. the root type is Quickshell's Singleton
  id: root
  property bool barVisible: true
}
```

- The `pragma Singleton` line is what the scanner looks for. It compares the trimmed line
  **exactly** and only in the header (before the first `{`), so write it on its own line with no
  trailing semicolon or comment.
- The root **must be `Singleton`** (a reloadable scope; the header says *"All singletons should
  inherit from this type"*). A `QtObject` root isn't hooked into Quickshell's reload system.
- The file name must be capitalized: `State.qml` → `State`.

Use it anywhere:

```qml
import QtQuick
import qs

Text { text: State.barVisible ? "shown" : "hidden" }
```

#### Singletons are created lazily

QML creates a singleton **the first time something references it**. That's usually what you
want (an unused service costs nothing), but it bites with services that must run in the
background: an `IpcHandler` inside a singleton ([Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)) or a notification server that nobody
has looked at yet simply doesn't exist.

The fix is to **touch** the singleton from `shell.qml`. The real caelestia shell does exactly
this:

```qml
// shell.qml
import QtQuick
import Quickshell
import qs
import qs.services

ShellRoot {
  Component.onCompleted: {
    // force these to be created at startup instead of on first use
    State;
    NotificationService;
  }
}
```

Calling an `init()` function reads better and gives you a hook:

```qml
// services/NotificationService.qml
pragma Singleton
import QtQuick
import Quickshell

Singleton {
  function init(): void {}     // empty on purpose: calling it creates the singleton
}
```

```qml
// shell.qml
Component.onCompleted: NotificationService.init()
```

---

### 7.5 JSON singletons: `Name.qml.json`

The scanner has a shortcut: a file named `Something.qml.json` becomes a **singleton built from
JSON**. Quickshell generates QML in memory, turning each key into a `readonly property`:

```json
// Palette.qml.json
{
  "accent": "#0a84ff",
  "surface": "#e6141416",
  "radius": 14,
  "opacity": 0.85,
  "dark": true,
  "font": { "family": "Inter", "size": 13 }
}
```

```qml
import QtQuick
import qs

Rectangle {
  color: Palette.surface               // a real color: "#rgb", "#rrggbb", "#aarrggbb" strings become color
  radius: Palette.radius               // whole numbers become int, others real
  Text { font.family: Palette.font.family; font.pixelSize: Palette.font.size }  // objects nest
}
```

From `scan.cpp`: strings that look like hex colours become `color`; whole numbers `int`, other
numbers `real`; booleans `bool`; arrays `var`; nested objects nested `QtObject`s; `null` → `var`.
All properties are **read-only**, and the generated root is a plain `QtObject`. It's a neat way
to keep a theme editable by non-QML tools (a colour generator script, for example). Editing the
file should trigger a hot reload like any other scanned config file (`// VERIFY`: it is added to
the scanner's file list, which is what gets watched).

For this course we keep tokens in `Config.qml`, because some tokens are computed (fonts made
with `Qt.font`, bezier curves) and we'll add persisted settings in [Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc).

---

### 7.6 The services pattern

A **service** is a singleton that owns one kind of system state and offers functions to change
it. It has **no UI**. The rules:

1. State is exposed as **`readonly property`**. Views can read and bind, never assign.
2. Changes go through **functions**. Every write is in one place, easy to `console.log`.
3. Name it **`*Service`**. Quickshell modules already define `Bluetooth`, `Pipewire`,
   `Mpris`, `Hyprland`… A singleton called `Bluetooth` would clash with
   `Quickshell.Bluetooth`'s own type.

```qml
// services/ClockService.qml
pragma Singleton

import QtQuick
import Quickshell

Singleton {
  id: root

  // ── public, read-only state ─────────────────────────────
  readonly property bool use24h: _use24h
  readonly property string time: Qt.formatDateTime(clock.date, use24h ? "HH:mm" : "h:mm AP")
  readonly property string date: Qt.formatDateTime(clock.date, "ddd d MMM")

  // ── public functions (the only way to change things) ────
  function setUse24h(value: bool): void {
    console.log("ClockService: 24h =", value);
    _use24h = value;
  }
  function toggleFormat(): void { setUse24h(!_use24h); }

  // ── private ─────────────────────────────────────────────
  property bool _use24h: true
  SystemClock { id: clock; precision: SystemClock.Minutes }   // Chapter 8
}
```

Using it:

```qml
import QtQuick
import qs.services

Text {
  text: ClockService.time
  TapHandler { onTapped: ClockService.toggleFormat() }
}
```

```qml
// ❌ the view writes service state directly → error (readonly) or, worse,
//    with a plain property it silently diverges from the system
TapHandler { onTapped: ClockService.use24h = !ClockService.use24h }

// ✅ the view asks the service
TapHandler { onTapped: ClockService.toggleFormat() }
```

The underscore on `_use24h` is just a convention for "private"; QML has no real privacy. The
`readonly` alias in front is what protects it.

> Why not let every view create its own `SystemClock`? For a clock it'd be fine. For audio,
> network or Bluetooth, one copy per view means duplicate D-Bus traffic and states that
> disagree. One service, many readers.

---

### 7.7 The `Config` singleton: design tokens

**No magic numbers in views.** Spacing, radii, durations, colours and fonts all live in one file,
so a design change is one edit.

```qml
// Config.qml  (shell root → import qs)
pragma Singleton

import QtQuick
import Quickshell

Singleton {
  readonly property QtObject space: QtObject {        // 4-pt grid (Apple HIG)
    readonly property int xs: 4
    readonly property int s: 8
    readonly property int m: 12
    readonly property int l: 16
    readonly property int xl: 20
  }
  readonly property QtObject radius: QtObject {
    readonly property int control: 8
    readonly property int tile: 14
    readonly property int sheet: 26
  }
  readonly property QtObject bar: QtObject {
    readonly property int height: 32
    readonly property int topMargin: 6
    readonly property int windowHeight: 48            // pill + room for a shadow
  }
  readonly property QtObject motion: QtObject {
    readonly property int short: 150
    readonly property int morph: 420
  }
  readonly property QtObject type: QtObject {
    readonly property font body:  Qt.font({ family: "Inter", pixelSize: 13 })
    readonly property font title: Qt.font({ family: "Inter", pixelSize: 15, weight: Font.DemiBold })
  }
  readonly property QtObject color: QtObject {
    readonly property color surface:      "#e6141416"
    readonly property color onSurface:    "#f2f2f7"
    readonly property color onSurfaceDim: "#8e8e93"
    readonly property color accent:       "#0a84ff"
  }
}
```

Why nested `QtObject`s? They give you namespaces (`Config.space.m`, `Config.color.accent`) and
autocompletion, and `readonly` stops a view from "just tweaking" a token at runtime.

```qml
// ❌ magic numbers scattered across views
Rectangle { radius: 14; color: "#e6141416"; Behavior on width { NumberAnimation { duration: 150 } } }

// ✅ tokens
Rectangle {
  radius: Config.radius.tile
  color: Config.color.surface
  Behavior on width { NumberAnimation { duration: Config.motion.short } }
}
```

---

### 7.8 Hot reload and `PersistentProperties`

Every time you save a file, Quickshell reloads the **whole** config: it builds a new object tree,
then tries to carry state over from the old one. What survives:

| Thing | After a hot reload |
|---|---|
| Windows (`PanelWindow`, …) | **reused** when they can be matched to the old tree (by structure, or by `reloadableId`), so no flicker |
| `PersistentProperties` | **values restored** |
| Ordinary `property` values (also in singletons) | reset to their initial values |
| `Process` children | **killed** and started again if `running: true` ([Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)) |
| Files on disk | untouched, of course |

Since 0.3 the reload is skipped if no file *content* changed. `qs kill -c learn` and starting
again is a **restart**: only disk state survives.

#### `PersistentProperties`

The routing state of the island ("the control panel is open on the Wi-Fi page") should survive a
save, or every edit would close the panel you're designing. `PersistentProperties` holds its
declared properties across reloads:

```qml
// State.qml
pragma Singleton

import QtQuick
import Quickshell

Singleton {
  id: root

  readonly property bool barVisible: persist.barVisible
  readonly property string page: persist.page

  function setBarVisible(v: bool): void { persist.barVisible = v; }
  function toggleBar(): void            { persist.barVisible = !persist.barVisible; }
  function navigate(p: string): void    { persist.page = p; }

  PersistentProperties {
    id: persist
    reloadableId: "state"                // the key used to find the old values

    property bool barVisible: true
    property string page: ""

    onReloaded: console.log("State restored: page =", page)
  }
}
```

- **`reloadableId`** is an identifier that helps the reloader match this object to its old
  self. Give each `PersistentProperties` a stable, unique one. Identifiers are scoped: inside a
  `Variants`, each variant gets its own scope, so the same id is fine there.
- Signals: `loaded()` fires after **every** reload stage (including the first start);
  `reloaded()` fires **only** when old values were actually restored.
- It survives **reloads, not restarts**. Use a file ([Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)) for things like "24-hour clock".
- `reloadableId` exists on every reloadable type, so you can also put it on a window to help
  Quickshell reuse it when you restructure the file.

#### Controlling reload from code

```qml
import QtQuick
import Quickshell

Scope {
  Connections {
    target: Quickshell
    function onReloadCompleted() { Quickshell.inhibitReloadPopup(); }   // hide the green popup
    function onReloadFailed(error) { console.warn("reload failed:", error); }
  }
}
```

- `Quickshell.reload(false)` reloads and reuses windows; `Quickshell.reload(true)` is a **hard**
  reload that recreates them. The argument is required.
- `QS_NO_RELOAD_POPUP=1` in the environment also hides the popup.
- `ShellRoot { settings.watchFiles: false }` turns off reload-on-save (useful for a "release"
  setup). `QS_DISABLE_FILE_WATCHER` does the same from the environment.

---

### 7.9 Paths and the environment

Never hard-code `/home/you/...`. Quickshell gives per-shell directories, keyed by the **shell
id** (derived from the config path, or set with `//@ pragma ShellId learn`):

| API | Usually | Use for |
|---|---|---|
| `Quickshell.shellDir` | `~/.config/quickshell/learn` | files shipped with the shell (icons, scripts) |
| `Quickshell.shellPath("assets/x.svg")` | `shellDir + "/assets/x.svg"` | same, as a path |
| `Quickshell.statePath("settings.json")` | `~/.local/state/quickshell/by-shell/<id>/settings.json` | settings, last wallpaper |
| `Quickshell.dataPath("…")` | `~/.local/share/quickshell/by-shell/<id>/…` | user data you'd back up |
| `Quickshell.cachePath("…")` | `~/.cache/quickshell/by-shell/<id>/…` | thumbnails, anything re-creatable |
| `Quickshell.env("HOME")` | a string, or `null` if unset | reading environment variables |

```qml
import QtQuick
import Quickshell

Image {
  source: Quickshell.shellPath("assets/logo.svg")
  Component.onCompleted: {
    console.log("state file:", Quickshell.statePath("settings.json"));
    console.log("editor:", Quickshell.env("EDITOR") ?? "nano");
  }
}
```

Overrides go at the very top of `shell.qml`, before the imports:

```qml
//@ pragma ShellId learn
//@ pragma StateDir $BASE/learn-shell      // $BASE = $XDG_STATE_HOME (usually ~/.local/state)
import QtQuick
import Quickshell
```

`Quickshell.shellRoot`, `configDir` and `configPath()` are deprecated names for `shellDir` and
`shellPath()`.

---

### 7.10 Data flow: one direction

The Island Shell follows one rule for every piece of state:

```text
System (Hyprland, PipeWire, NM, …)
      │ signals
      ▼
services/*        readonly properties
      │ bindings
      ▼
views             ──── function calls ───▶ services / State
                                            (never assignments)
IPC (Chapter 8)  ──── function calls ───▶ State
```

1. **Views never assign** service or state properties. They call functions.
2. **State lives as high as needed, never higher.** "Which list row is expanded" is a property of
   the page and dies with it. "Which page is open" is in `State`. "Volume" is in `AudioService`.
3. **Bindings flow down, calls flow up.** A view binds `checked: AudioService.muted` and calls
   `AudioService.setMuted(x)` on toggle. The binding is never broken, so when the volume changes
   from the keyboard the switch follows ([Chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language): assigning from JS destroys a binding).
4. **Push into objects you don't own with `Binding`**, not assignment.

```qml
// ❌ assigning breaks the binding and duplicates state
Switch { checked: State.barVisible; onClicked: checked = !checked }

// ✅ bind down, call up
Switch { checked: State.barVisible; onToggled: State.setBarVisible(checked) }
```

---

### Try it — `Config` + `State` for the bar

Split [Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland)'s bar into files.

**`~/.config/quickshell/learn/Config.qml`**: the file from 7.7.

**`~/.config/quickshell/learn/State.qml`**: the file from 7.8.

**`~/.config/quickshell/learn/bar/Bar.qml`**

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland
import qs

PanelWindow {
  id: bar
  required property var modelData
  screen: modelData

  anchors { top: true; left: true; right: true }
  implicitHeight: Config.bar.windowHeight
  color: "transparent"
  exclusiveZone: State.barVisible ? Config.bar.height + Config.bar.topMargin : 0
  WlrLayershell.namespace: "learn-bar"

  // hidden → empty mask → fully click-through (Chapter 6.7)
  mask: Region { item: State.barVisible ? pill : null }

  Rectangle {
    id: pill
    anchors.horizontalCenter: parent.horizontalCenter
    y: State.barVisible ? Config.bar.topMargin : -height
    implicitWidth: label.implicitWidth + 2 * Config.space.l
    implicitHeight: Config.bar.height
    radius: height / 2
    color: Config.color.surface
    opacity: State.barVisible ? 1 : 0

    Behavior on y       { NumberAnimation { duration: Config.motion.short; easing.type: Easing.OutCubic } }
    Behavior on opacity { NumberAnimation { duration: Config.motion.short } }

    Text {
      id: label
      anchors.centerIn: parent
      font: Config.type.body
      color: Config.color.onSurface
      text: bar.modelData.name + (State.page ? " · " + State.page : "")
    }
    TapHandler { onTapped: State.navigate(State.page === "" ? "home" : "") }
  }
}
```

**`~/.config/quickshell/learn/shell.qml`**

```qml
import QtQuick
import Quickshell
import qs
import qs.bar

ShellRoot {
  Component.onCompleted: State;          // create State at startup

  Variants {
    model: Quickshell.screens
    Bar {}                               // Bar declares required property modelData
  }

  // temporary: a toggle until Chapter 8 gives us IPC
  FloatingWindow {
    title: "learn controls"
    implicitWidth: 200; implicitHeight: 60
    Text {
      anchors.centerIn: parent
      text: State.barVisible ? "Hide bar" : "Show bar"
      TapHandler { onTapped: State.toggleBar() }
    }
  }
}
```

Check:

1. Click the pill: its label gains " · home". Now save any file (add a blank line). After the
   reload the label still says " · home" → `PersistentProperties` works.
2. Remove `reloadableId: "state"` and repeat: the page resets on every save.
3. Click "Hide bar": the pill slides up, tiled windows reclaim the space, and the top strip is
   fully click-through.
4. Change `Config.radius`/`Config.color.surface` and watch every bar update on save.
5. Rename `bar/` to `my-bar/` and read the warning in the log. Rename it back.

---

### Common mistakes

| ❌ | ✅ |
|---|---|
| `pill.qml` (lowercase) and wondering why `Pill {}` is unknown | `Pill.qml` |
| A folder called `my-widgets/` | `widgets/` or `my_widgets/` |
| Writing a `qmldir` by hand | let Quickshell synthesize it |
| `import "root:/services"` | `import qs.services` |
| Singleton without `pragma Singleton`, or with a `QtObject`/`Item` root | `pragma Singleton` + `Singleton { … }` |
| `pragma Singleton;` or `pragma Singleton // tokens` (scanner misses it) | `pragma Singleton` alone on its line |
| A background singleton (IPC, notifications) never referenced → never created | touch it in `shell.qml` (`Foo.init()` or `Foo;`) |
| Naming a singleton `Bluetooth` or `Network` | `BluetoothService`, `NetworkService` |
| Views assigning `Service.prop = x` | `readonly` state + `Service.setProp(x)` |
| Hard-coded `/home/me/.local/state/…` | `Quickshell.statePath("…")` |
| Expecting `PersistentProperties` to survive `qs kill` | they survive reloads only; use a file ([Ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)) |
| Two `PersistentProperties` with the same `reloadableId` in one scope | unique ids |
| `Quickshell.reload()` with no argument | `Quickshell.reload(false)` or `reload(true)` |
| Magic numbers in views | `Config.*` tokens |

---

### Check yourself

1. You create `services/audio_service.qml` with `pragma Singleton`. Why can't other files use `audio_service`?
   <details><summary>Answer</summary>Only files starting with an uppercase letter are registered as types. Name it <code>AudioService.qml</code>.</details>

2. What does `import qs` give you, and what does `import qs.views.pages` correspond to?
   <details><summary>Answer</summary><code>import qs</code> is the shell's root folder (e.g. <code>Config</code>, <code>State</code>). <code>qs.views.pages</code> is the folder <code>views/pages/</code>.</details>

3. Your `IpcService` singleton contains an `IpcHandler`, but `qs ipc show` doesn't list it. Most likely cause?
   <details><summary>Answer</summary>Singletons are created lazily on first reference. Nothing referenced it, so it was never created. Touch it from <code>shell.qml</code>'s <code>Component.onCompleted</code>.</details>

4. Why are services exposed as `readonly property` + functions rather than writable properties?
   <details><summary>Answer</summary>All changes go through one place (easy to log, validate and forward to the system), views can't break bindings or let the UI drift from the real system state, and the data flow stays one-directional.</details>

5. After a hot reload, which of these keep their value: a normal `property int count` in a singleton, a `PersistentProperties` property with a `reloadableId`, a file written with `statePath`?
   <details><summary>Answer</summary>The <code>PersistentProperties</code> property and the file. The plain property resets to its initial value. After a full restart only the file survives.</details>

6. What is the difference between the `loaded` and `reloaded` signals of `PersistentProperties`?
   <details><summary>Answer</summary><code>loaded</code> fires after every reload stage, including the very first start. <code>reloaded</code> fires only when old values were restored from a previous instance.</details>

7. What types do these `Theme.qml.json` values become: `"#1e1e2e"`, `12`, `0.5`, `"Inter"`, `[1,2]`?
   <details><summary>Answer</summary><code>color</code>, <code>int</code>, <code>real</code>, <code>string</code>, <code>var</code>. All read-only.</details>

8. Rewrite this so the binding survives: `Switch { checked: State.barVisible; onClicked: State.barVisible = checked }`.
   <details><summary>Answer</summary><pre>Switch { checked: State.barVisible; onToggled: State.setBarVisible(checked) }</pre> State stays <code>readonly</code> to the outside and changes only through its function.</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) · [Next: Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)
