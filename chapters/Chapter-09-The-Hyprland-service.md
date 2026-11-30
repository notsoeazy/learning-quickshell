## Chapter 9 — The Hyprland service

### Goals

By the end of this chapter you will:

- understand what `Quickshell.Hyprland` gives you and where its data comes from (Hyprland's two IPC sockets);
- read monitors, workspaces and windows through the `Hyprland` singleton and its `ObjectModel`s;
- tell `Hyprland.focusedWorkspace` apart from `monitor.activeWorkspace`, and know why special/named workspaces have odd ids;
- switch workspaces with `activate()` and `Hyprland.dispatch()`, including scroll-to-switch on a bar;
- use `rawEvent` safely, know which events Quickshell already handles, and call `refresh*()` only when you need to;
- fall back to `hyprctl -j` through a `Process` for data the module doesn't expose;
- dismiss popups with `HyprlandFocusGrab`;
- write a `HyprlandService` singleton and use it for a **per-monitor workspace strip** and an **active window title**.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc). You need `Variants` + `PanelWindow` per screen ([ch. 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland)), singletons with `pragma Singleton` and the `*Service` naming rule ([ch. 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)), and `Process` + `StdioCollector`, `Timer` and `GlobalShortcut` ([ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)).
- A running Hyprland session, and `hyprctl` on your `PATH`.
- `qs -c learn` running in a terminal so every save hot-reloads.

Everything in this chapter was checked against the Quickshell **0.3.2** headers in
`src/wayland/hyprland/` (`ipc/qml.hpp`, `ipc/monitor.hpp`, `ipc/workspace.hpp`,
`ipc/hyprland_toplevel.hpp`, `ipc/connection.hpp`, `focus_grab/qml.hpp`, `global_shortcuts/qml.hpp`).

---

### 9.1 Where the data comes from

Hyprland exposes two UNIX sockets in `$XDG_RUNTIME_DIR/hypr/$HYPRLAND_INSTANCE_SIGNATURE/`:

| Socket | Direction | What flows through it |
|---|---|---|
| `.socket.sock` (request socket) | you → Hyprland → you | commands (`dispatch workspace 3`) and queries (`j/workspaces`). This is what `hyprctl` uses. |
| `.socket2.sock` (event socket) | Hyprland → you | a never-ending stream of lines like `workspacev2>>3,3` or `activewindowv2>>55d0a1b2c3d0` |

You can watch the event socket yourself. It is the best way to learn what Hyprland tells the world:

```bash
# print every Hyprland event as it happens (Ctrl+C to stop)
socat -U - UNIX-CONNECT:"$XDG_RUNTIME_DIR/hypr/$HYPRLAND_INSTANCE_SIGNATURE/.socket2.sock"
```

Switch workspaces, open a terminal, change focus between monitors, and watch the lines scroll by.

`Quickshell.Hyprland` does the same thing in C++. On start it asks the request socket for
monitors, workspaces and clients (the equivalent of `hyprctl monitors/workspaces/clients -j`),
then it keeps those objects up to date by reading the event socket. You get **live QML objects
with notifying properties**, so you write bindings instead of parsers.

The module is Hyprland-only. On another compositor the import still works, but the models stay
empty and `focusedMonitor` stays `null`.

```qml
// shell.qml — the smallest possible test
import QtQuick
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  Component.onCompleted: console.log("Hyprland request socket:", Hyprland.requestSocketPath)

  Connections {
    target: Hyprland
    function onFocusedWorkspaceChanged() {
      console.log("focused workspace →", Hyprland.focusedWorkspace?.name)
    }
  }
}
```

Save, then switch workspaces. You should see a log line each time.

---

### 9.2 The `Hyprland` singleton

Here is the whole public surface of the singleton (from `ipc/qml.hpp`):

| Member | Type | Notes |
|---|---|---|
| `monitors` | `ObjectModel<HyprlandMonitor>` | all monitors |
| `workspaces` | `ObjectModel<HyprlandWorkspace>` | **sorted by id**; named workspaces have negative ids and come first |
| `toplevels` | `ObjectModel<HyprlandToplevel>` | all windows |
| `focusedMonitor` | `HyprlandMonitor` | may be `null` |
| `focusedWorkspace` | `HyprlandWorkspace` | may be `null` |
| `activeToplevel` | `HyprlandToplevel` | may be `null` (see 9.5 for a trap) |
| `usingLua` | `bool` | true if Hyprland runs a Lua config (dispatcher syntax differs) |
| `requestSocketPath`, `eventSocketPath` | `string` | constant |
| `dispatch(request)` | function | runs a Hyprland dispatcher |
| `monitorFor(screen)` | function | `ShellScreen` → `HyprlandMonitor` |
| `refreshMonitors()`, `refreshWorkspaces()`, `refreshToplevels()` | functions | re-query Hyprland |
| `rawEvent(event)` | signal | every event from the event socket |

#### ObjectModels and `.values`

`monitors`, `workspaces` and `toplevels` are not JavaScript arrays. They are Quickshell
`ObjectModel`s, which you can use directly as a `Repeater`/`ListView` model. For JavaScript,
read their **`values`** property. It is a real list, and it notifies (`valuesChanged`) whenever
an object is added or removed, so bindings that read it update on their own.

```qml
import QtQuick
import QtQml.Models
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  // ✅ a binding over .values re-evaluates when workspaces appear or disappear
  readonly property int workspaceCount: Hyprland.workspaces.values.length
  onWorkspaceCountChanged: console.log("workspaces:", workspaceCount)

  // ✅ ObjectModel as a model, no .values needed.
  // (Repeater only creates Items inside an Item; for non-visual objects use Instantiator.)
  Instantiator {
    model: Hyprland.monitors
    delegate: QtObject {
      required property var modelData
      Component.onCompleted: console.log("monitor", modelData.name, modelData.width + "x" + modelData.height)
    }
  }
}
```

> **Note:** `valuesChanged` fires when the *list* changes, not when a property of an object
> inside it changes. That's fine: you bind to the object's own properties (`ws.active`,
> `mon.activeWorkspace`), and those notify by themselves.

#### `HyprlandMonitor`

| Property | Type | Notes |
|---|---|---|
| `id`, `name`, `description` | int, string, string | `name` is the connector, e.g. `DP-1`, `eDP-1` |
| `x`, `y`, `width`, `height`, `scale` | numbers | from Hyprland |
| `activeWorkspace` | `HyprlandWorkspace` | the workspace **shown on this monitor**. May be null |
| `focused` | bool | true if this monitor has focus |
| `lastIpcObject` | object | raw JSON from the last query. **Stale** until `refreshMonitors()` |

#### `HyprlandWorkspace`

| Property | Type | Notes |
|---|---|---|
| `id` | int | numbered workspaces: 1, 2, 3… Special/named: negative (see below) |
| `name` | string | `"3"`, `"special:magic"`, `"name:web"`-style names show as `"web"` |
| `active` | bool | shown on its monitor (each monitor has one active workspace) |
| `focused` | bool | active **and** its monitor is focused (only one at a time) |
| `urgent` | bool | a window on it requested attention; cleared once it's focused |
| `hasFullscreen` | bool | it has a fullscreen window |
| `monitor` | `HyprlandMonitor` | where it lives |
| `toplevels` | `ObjectModel<HyprlandToplevel>` | windows on it |
| `lastIpcObject` | object | raw JSON, stale until `refreshWorkspaces()` |
| `activate()` | function | switch to it |

The source documents `activate()` as equivalent to ``Hyprland.dispatch(`workspace ${name}`)``.

0.3.2 also added an `address` string property, for Hyprland's newer workspace address format.
On Hyprland 0.57 and later, `id` is derived from `address`, and the source comment says `id` is
`-1` for non-numbered workspaces on those versions. On older Hyprland, special workspaces have
ids like `-98` and named ones count down from `-1337`. **Both cases agree on one thing: a regular
numbered workspace has `id > 0`.** Filter with `w.id > 0` and you're safe on either version. Don't
hard-code particular negative numbers. Use `name.startsWith("special:")` to detect special
workspaces.

#### `HyprlandToplevel` (a window)

| Property | Type | Notes |
|---|---|---|
| `title` | string | ✅ live, updated from `windowtitlev2` events |
| `activated` | bool | is it the active window |
| `urgent` | bool | |
| `workspace`, `monitor` | objects | may be null |
| `address` | string | hex window address (empty until known) |
| `wayland` | `Toplevel` | the `Quickshell.Wayland` handle, which has `appId` and `title`. Null until matched |
| `lastIpcObject` | object | full `hyprctl clients -j` entry (`class`, `size`, `floating`…). **Stale** until `refreshToplevels()` |

There is **no `class` / `appId` property directly on `HyprlandToplevel`**. Use
`toplevel.wayland?.appId` (live), or `toplevel.lastIpcObject.class` after a refresh.

---

### 9.3 Focused vs active: the two-monitor trap

With one monitor, "the current workspace" is obvious. With two, there are two different questions:

- **"Which workspace is the user typing into?"** → `Hyprland.focusedWorkspace` (global, only one).
- **"Which workspace is visible on *this* monitor?"** → `monitor.activeWorkspace` (one per monitor).

A per-monitor bar must use the second. Otherwise, when you focus monitor B, the dot on monitor A
jumps to B's workspace number.

```qml
// ❌ every bar highlights the globally focused workspace
readonly property bool isCurrent: modelData.id === Hyprland.focusedWorkspace?.id

// ✅ each bar highlights what its own monitor shows
readonly property bool isCurrent: modelData.id === root.monitor?.activeWorkspace?.id
// …or simply the workspace's own flag:
readonly property bool isCurrent2: modelData.active
```

To find "this monitor", map the window's `ShellScreen` to a `HyprlandMonitor`:

```qml
// inside a PanelWindow created by Variants { model: Quickshell.screens }
readonly property HyprlandMonitor monitor: Hyprland.monitorFor(screen)
```

`monitorFor()` matches by connector name (`screen.name === monitor.name`). The island plan
(`plan/02-views.md`) does the same thing by hand:
`Hyprland.monitors.values.find(m => m.name === screenName) ?? null`. Both work. The
hand-written form re-evaluates whenever `monitors.values` changes (for example on hotplug).
`monitorFor()` is a C++ call, so a binding that uses it likely has no dependency on the monitor
list // VERIFY. If you hotplug monitors a lot, prefer the `find` form. Note the `?? null`: `Array.find` returns `undefined`.

---

### 9.4 Doing things: `activate()` and `dispatch()`

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  function demo() {
    Hyprland.workspaces.values.find(w => w.id === 2)?.activate()   // switch to workspace 2
    Hyprland.dispatch("workspace 3")                               // same, by dispatcher
    Hyprland.dispatch("togglespecialworkspace magic")              // scratchpad
    Hyprland.dispatch("exec kitty")                                // launch, owned by Hyprland
    Hyprland.dispatch("movetoworkspacesilent 4")                   // move active window
  }
}
```

`dispatch(x)` sends `dispatch x` over the request socket, exactly like `hyprctl dispatch x`. It
is **fire-and-forget**: there is no return value. If Hyprland answers anything other than `ok`,
Quickshell logs a warning like `Dispatch request … failed with error …`. So keep the log open
while you experiment.

Useful workspace selectors for the dispatcher (from the Hyprland wiki, "Dispatchers → Workspaces"; // VERIFY against your Hyprland version):

| Selector | Meaning |
|---|---|
| `3` | workspace with id 3 |
| `+1` / `-1` | relative by id |
| `m+1` / `m-1` | next/previous **open** workspace on the focused monitor |
| `r+1` / `r-1` | relative on the monitor, **including empty** ones |
| `e+1` / `e-1` | next/previous open workspace on any monitor |
| `name:web` | named workspace |
| `previous` | the one you came from |
| `empty` | first empty workspace |
| `special` / `special:name` | special workspace |

> **Lua configs.** If `Hyprland.usingLua` is true, dispatcher strings use a different syntax.
> caelestia (`caelestia/services/Hypr.qml`) branches on it:
> ``dispatch(usingLua ? `hl.dsp.focus({ workspace = "${ws}" })` : `workspace ${ws}`)``,
> and end4 (`end4/dots/.config/quickshell/ii/modules/ii/bar/Workspaces.qml`) dispatches
> ``hl.dsp.focus({workspace = "r+1"})`` on scroll. This course assumes the classic
> `hyprland.conf`. If you use Lua, wrap every dispatch in one helper (we do that in 9.7).

---

### 9.5 Windows and the active title

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

PanelWindow {
  anchors { top: true; left: true; right: true }
  implicitHeight: 28
  color: "transparent"

  Text {
    anchors.centerIn: parent
    color: "white"
    text: Hyprland.activeToplevel?.title ?? ""
    elide: Text.ElideRight
    width: Math.min(implicitWidth, 400)
  }
}
```

That works, but with a trap. Look at how the source handles `activewindowv2`
(`ipc/connection.cpp`): it parses the window address and returns early if parsing fails. When you
switch to an **empty** workspace, Hyprland reports "no active window" with an empty address, so
`activeToplevel` **keeps pointing at the last window** (it is only reset when that window
*closes*). Your bar would show "Firefox" over an empty desktop.

The fix is to only trust `activeToplevel` while it is on the focused workspace (or on a special
workspace that is open on top of it):

```qml
readonly property HyprlandToplevel activeWindow: {
  const t = Hyprland.activeToplevel
  if (!t) return null
  const ws = t.workspace
  if (ws?.name.startsWith("special:")) return t          // scratchpad shown over the workspace
  return ws === Hyprland.focusedWorkspace ? t : null
}
```

caelestia does something similar in `caelestia/services/Hypr.qml`: it returns the toplevel only if
it's on a special workspace or if `Hyprland.focusedWorkspace?.toplevels.values.length > 0`.

For the app id (to choose an icon), use the live Wayland handle:

```qml
readonly property string activeAppId: activeWindow?.wayland?.appId ?? ""
```

---

### 9.6 `rawEvent`, what's already handled, and `refresh*()`

Every line from the event socket is also emitted as `Hyprland.rawEvent(event)`. The event object
(`HyprlandEvent`) has:

- `name`: e.g. `"workspacev2"`
- `data`: the raw string after `>>`, e.g. `"3,3"`
- `parse(n)`: split `data` into exactly `n` fields. The last field keeps any commas, which matters for
  window titles.

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  property string kbLayout: ""

  Connections {
    target: Hyprland
    function onRawEvent(event) {
      // activelayout>>KEYBOARDNAME,LAYOUTNAME  (layout names can contain commas → parse(2))
      if (event.name === "activelayout") {
        const [keyboard, layout] = event.parse(2)
        kbLayout = layout                 // ✅ copy the string out
      }
    }
  }
}
```

> **Never store the event object.** The header says it plainly: holding it after the handler
> returns is undefined, because the instance is reused for the next event. Copy `name`, `data` or
> `parse()` results into your own properties.

```qml
// ❌ lastEvent will silently change under you, or point at garbage
property var lastEvent
function onRawEvent(event) { lastEvent = event }

// ✅
property string lastEventName
function onRawEvent(event) { lastEventName = event.name }
```

#### What Quickshell already tracks

Before you add refreshes "just in case", know what the module handles internally (see
`HyprlandIpc::onEvent` in `ipc/connection.cpp`):

| Event | Effect inside Quickshell |
|---|---|
| `configreloaded` | refreshes monitors, workspaces **and** toplevels |
| `monitoraddedv2`, `monitorremoved` | monitor list updated |
| `createworkspacev2`, `destroyworkspacev2` | workspace list updated |
| `workspacev2`, `focusedmon` | `monitor.activeWorkspace`, `focusedMonitor`, `focusedWorkspace` |
| `moveworkspacev2` | `workspace.monitor` |
| `renameworkspace` | `workspace.name` |
| `fullscreen` | calls `refreshWorkspaces()` (for `hasFullscreen`) |
| `openwindow`, `closewindow`, `movewindowv2` | toplevel list and `toplevel.workspace` |
| `windowtitlev2` | `toplevel.title` |
| `activewindowv2` | `activeToplevel` |
| `urgent` | `toplevel.urgent` → `workspace.urgent` |

So for **ids, names, active/focused, monitor, title and window lists, you need no refresh at all.**
You only need `refresh*()` when you read **`lastIpcObject`** fields (window counts, `class`,
`floating`, a monitor's `specialWorkspace`…) or react to events that aren't in the table
(`activespecial`, `changefloatingmode`, `pin`, `minimized`…).

> The island plan's `BarView` refreshes workspaces on `createworkspacev2`/`destroyworkspacev2`/
> `moveworkspacev2`. That's harmless but redundant in 0.3.2. Keep it only if you read
> `lastIpcObject` in the bar.

Two details about `refresh*()`:

1. Each refresh is a full `hyprctl … -j` style query. Event bursts (opening a window can emit 5–6
   events) would fire a query per event, so **coalesce** them.
2. While a refresh is in flight, another call to the same refresh is **ignored** (the source
   guards with a `requesting…` flag, as in `refreshToplevels()`). A refresh requested during a burst
   can therefore be dropped. A short timer that fires *after* the burst avoids that.

```qml
// coalesce refreshes: many events → one query, 50 ms after the last one
Timer {
  id: toplevelRefresh
  interval: 50
  onTriggered: Hyprland.refreshToplevels()
}
Connections {
  target: Hyprland
  function onRawEvent(event) {
    if (["openwindow", "changefloatingmode", "pin", "minimized"].includes(event.name))
      toplevelRefresh.restart()
  }
}
```

caelestia's `services/Hypr.qml` takes the opposite approach and refreshes generously on almost
every event family (`n.includes("workspace")`, `n.includes("window")`…). It uses `lastIpcObject` a
lot (`w.lastIpcObject.windows`, `focusedMonitor.lastIpcObject.specialWorkspace.name`), so that's
the price.

---

### 9.7 The `HyprlandService` singleton

Quickshell already gives you a singleton, so why wrap it? Three reasons:

1. **Derived state lives in one place**: the "real" active window (9.5), workspaces per monitor,
   the special workspace.
2. **One place to change dispatch syntax** (Lua vs classic) and to add guards.
3. **Name clash safety**: views import `qs.services` and use `HyprlandService.*`. `Hyprland` stays
   the Quickshell module's name (PRACTICES §8).

```qml
// services/HyprlandService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Hyprland

Singleton {
  id: root

  // ── plain pass-throughs (nullable!) ─────────────────────────────
  readonly property HyprlandMonitor focusedMonitor: Hyprland.focusedMonitor
  readonly property HyprlandWorkspace focusedWorkspace: Hyprland.focusedWorkspace

  // ── derived state ───────────────────────────────────────────────
  // activeToplevel is not cleared on empty workspaces, see 9.5
  readonly property HyprlandToplevel activeWindow: {
    const t = Hyprland.activeToplevel
    if (!t) return null
    if (t.workspace?.name.startsWith("special:")) return t
    return t.workspace === Hyprland.focusedWorkspace ? t : null
  }
  readonly property string activeTitle: activeWindow?.title ?? ""
  readonly property string activeAppId: activeWindow?.wayland?.appId ?? ""

  // special workspace currently open on the focused monitor (needs a fresh lastIpcObject)
  readonly property string openSpecial:
    focusedMonitor?.lastIpcObject?.specialWorkspace?.name ?? ""

  // ── queries ─────────────────────────────────────────────────────
  function monitorByName(name) {
    return Hyprland.monitors.values.find(m => m.name === name) ?? null
  }

  // Regular (numbered) workspaces that live on a monitor, sorted by id.
  // Called from a binding, it re-evaluates when the list or any ws.monitor changes.
  function workspacesOn(monitorName) {
    return Hyprland.workspaces.values.filter(w => w.id > 0 && w.monitor?.name === monitorName)
  }

  // ── actions ─────────────────────────────────────────────────────
  function dispatch(classic, lua) {
    Hyprland.dispatch(Hyprland.usingLua && lua ? lua : classic)
  }

  function goToWorkspace(id) {
    dispatch(`workspace ${id}`, `hl.dsp.focus({ workspace = "${id}" })`)   // lua form: VERIFY
  }

  function toggleSpecial(name) {
    dispatch(`togglespecialworkspace ${name}`, `hl.dsp.workspace.toggle_special("${name}")`)
  }

  // Step through the workspaces that exist on ONE monitor, without depending on which
  // monitor currently has focus (see 9.8 for why m+1 is not enough).
  function cycleOn(monitorName, direction) {
    const list = workspacesOn(monitorName)
    if (list.length === 0) return
    const current = monitorByName(monitorName)?.activeWorkspace
    let i = list.findIndex(w => w === current)
    if (i < 0) i = 0
    const next = list[(i + direction + list.length) % list.length]   // wraps around
    if (next !== current) next.activate()
  }

  // ── keep lastIpcObject-based state fresh ────────────────────────
  Timer { id: monitorRefresh; interval: 50; onTriggered: Hyprland.refreshMonitors() }

  Connections {
    target: Hyprland
    function onRawEvent(event) {
      // activespecial isn't handled by Quickshell; openSpecial reads lastIpcObject
      if (event.name === "activespecial" || event.name === "focusedmon")
        monitorRefresh.restart()
    }
  }
}
```

Points to notice:

- Every property is `readonly`. Views call **functions**; they never assign (PRACTICES §8).
- `workspacesOn()` is a function, but because it's *called from a binding*, QML records every
  property it reads (`workspaces.values`, each `w.monitor`, `monitor.name`). The binding updates when
  any of them changes.
- `cycleOn()` calls `activate()`, which dispatches `workspace <name>`. Switching to a workspace on
  another monitor also moves focus there, which is what you'd expect from a bar on that monitor.

---

### 9.8 Per-monitor workspace strip with scroll-to-switch

```qml
// components/WorkspaceStrip.qml
import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Hyprland
import qs.services

Item {
  id: root
  required property ShellScreen screen

  readonly property string monitorName: screen?.name ?? ""
  readonly property HyprlandMonitor monitor: HyprlandService.monitorByName(monitorName)
  readonly property var workspaces: HyprlandService.workspacesOn(monitorName)

  implicitWidth: row.implicitWidth
  implicitHeight: 20

  // ── scroll to switch (behind the dots) ────────────────────────
  MouseArea {
    anchors.fill: parent
    acceptedButtons: Qt.NoButton          // wheel only, clicks go to the dots
    property real accumulated: 0          // touchpads send many small deltas

    onWheel: wheel => {
      accumulated += wheel.angleDelta.y
      if (Math.abs(accumulated) < 120) return     // one mouse notch = 120
      HyprlandService.cycleOn(root.monitorName, accumulated > 0 ? -1 : 1)
      accumulated = 0
    }
  }

  RowLayout {
    id: row
    anchors.centerIn: parent
    spacing: 6

    Repeater {
      model: root.workspaces
      delegate: Rectangle {
        id: dot
        required property HyprlandWorkspace modelData
        readonly property bool current: modelData.active      // active on ITS monitor

        implicitWidth: current ? 20 : 8
        implicitHeight: 8
        radius: 4
        color: modelData.urgent ? "#ff6b6b"
             : current          ? "white"
             :                    Qt.rgba(1, 1, 1, 0.4)

        Behavior on implicitWidth { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }
        Behavior on color { ColorAnimation { duration: 180 } }

        MouseArea {
          anchors.fill: parent
          anchors.margins: -4                 // bigger hit target than the dot
          onClicked: dot.modelData.activate()
        }
      }
    }
  }
}
```

Why not just `Hyprland.dispatch("workspace m+1")` on scroll? Because `m+1` means "on the
**focused** monitor". If the mouse is over the bar of monitor B while focus is on A, scrolling would
switch A's workspaces. Our `cycleOn(monitorName, …)` computes the target from *this* monitor's own
list, so it always acts on the bar you're scrolling.

> **Mouse vs touchpad:** a mouse wheel notch is `angleDelta.y === ±120`, but a touchpad sends a
> stream of small deltas. Without the accumulator, a two-finger swipe flips through ten workspaces.

#### Which workspaces show up?

Hyprland only keeps a workspace alive while it has windows or is active. So the strip above
shows "existing" workspaces, which grows and shrinks (and the island animates its width, which is
what we want). If you prefer fixed slots, pin workspaces to monitors in `hyprland.conf`:

```ini
# ~/.config/hypr/hyprland.conf
workspace = 1, monitor:DP-1, persistent:true
workspace = 2, monitor:DP-1, persistent:true
workspace = 3, monitor:DP-1, persistent:true
workspace = 6, monitor:eDP-1, persistent:true
```

`persistent:true` keeps them alive when empty, so they appear in `Hyprland.workspaces` with no
QML change. An "occupied" style is then just `modelData.toplevels.values.length > 0`.

#### The bar on every monitor

```qml
// shell.qml (learn config)
import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Wayland
import qs.services
import qs.components

ShellRoot {
  Variants {
    model: Quickshell.screens

    PanelWindow {
      id: bar
      required property ShellScreen modelData
      screen: modelData
      anchors { top: true; left: true; right: true }
      implicitHeight: 32
      color: "transparent"
      WlrLayershell.namespace: "learn-bar"

      Rectangle {
        anchors.centerIn: parent
        width: content.implicitWidth + 24
        height: 28
        radius: 14
        color: "#cc000000"

        RowLayout {
          id: content
          anchors.centerIn: parent
          spacing: 12

          WorkspaceStrip { screen: bar.modelData }

          Text {
            Layout.maximumWidth: 360
            text: HyprlandService.activeTitle
            visible: text !== ""
            elide: Text.ElideRight
            color: "white"
            // dim the title on monitors that don't have focus
            opacity: HyprlandService.focusedMonitor?.name === bar.modelData.name ? 1 : 0.5
          }
        }
      }
    }
  }
}
```

---

### 9.9 `hyprctl -j` fallbacks

Some things have no property: keyboard layouts, `hyprctl getoption`, layers, cursor position,
the `class` of every client at startup… For those, run `hyprctl` with `-j` (JSON) in a `Process`
and parse the output. This is the [ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc) pattern, now triggered by Hyprland events.

```qml
// services/KeyboardLayoutService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland

Singleton {
  id: root
  property string layout: ""         // e.g. "English (US)"

  // initial value: ask hyprctl once
  Process {
    id: query
    running: true
    command: ["hyprctl", "devices", "-j"]
    stdout: StdioCollector {
      onStreamFinished: {
        try {
          const kbs = JSON.parse(text).keyboards ?? []
          const main = kbs.find(k => k.main) ?? kbs[0]
          root.layout = main?.active_keymap ?? ""
        } catch (e) {
          console.warn("KeyboardLayoutService: bad JSON", e)
        }
      }
    }
  }

  // live updates: from the event itself, no query needed
  Connections {
    target: Hyprland
    function onRawEvent(event) {
      if (event.name === "activelayout") root.layout = event.parse(2)[1]
    }
  }
}
```

Rules of thumb:

- **Event first, query second.** Many events carry the new value (`activelayout`, `activespecial`).
  Use a query only for the initial state, or when the event lacks data.
- Always wrap `JSON.parse` in `try`. `hyprctl` prints plain text errors when something's wrong.
- **Never poll `hyprctl` on a fast `Timer`.** Each call spawns a process. end4's
  `services/HyprlandData.qml` re-runs four `hyprctl … -j` queries on *every* raw event (except
  layer/screencast events). That's acceptable for a big overview feature, but it's the
  expensive end of the spectrum.
- If you need the same information `Quickshell.Hyprland` already has, prefer
  `Hyprland.refreshToplevels()` + `lastIpcObject`. It talks to the socket directly, with no process
  spawn.

---

### 9.10 `HyprlandFocusGrab`: click outside to close

A popup should close when you click anywhere else. Wayland gives a layer-shell client no way to
know about clicks outside its surfaces. Hyprland adds a protocol for it (`hyprland_focus_grab_v1`),
and Quickshell wraps it:

| Member | Notes |
|---|---|
| `windows: list<QtObject>` | windows that keep receiving input normally during the grab |
| `active: bool` | set true to start the grab. It becomes true only once a listed window is **visible**, and turns **false by itself** when the grab is cleared |
| `cleared()` | signal: the user clicked outside, or all windows were hidden/removed |

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

PanelWindow {
  id: bar
  anchors { top: true; left: true; right: true }
  implicitHeight: 32
  color: "#cc000000"

  MouseArea {
    anchors.fill: parent
    onClicked: popup.visible = !popup.visible
  }

  PopupWindow {
    id: popup
    anchor.window: bar
    anchor.rect.x: bar.width / 2 - width / 2
    anchor.rect.y: bar.height + 6
    implicitWidth: 300
    implicitHeight: 200
    color: "#ee202020"
    visible: false

    HyprlandFocusGrab {
      // include the bar, or clicking the bar to toggle would first clear the grab
      windows: [popup, bar]
      active: popup.visible
      onCleared: popup.visible = false
    }
  }
}
```

Two behaviours to expect (PRACTICES §10):

- The first click outside **only ends the grab**. It is not passed through to the window under the
  cursor. Users have to click twice to focus another app. This is by design.
- Any window in `windows` counts as "inside". DMS's island keeps a separate fullscreen
  "dismiss" layer and adds it to the grab for exactly this reason (see
  `docs/research/02-patterns.md`, DMS `DIslandHostWindow.qml`).

---

### 9.11 Global shortcuts from the same module

`GlobalShortcut` ([ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)) also lives in `Quickshell.Hyprland`. It uses Hyprland's own
`hyprland_global_shortcuts_v1` protocol, not the xdg-desktop-portal one:

```qml
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  GlobalShortcut {
    appid: "learn"            // default "quickshell". Fixed at runtime
    name: "overview"          // fixed at runtime
    description: "Toggle the workspace overview"
    onPressed: console.log("overview!")
  }
}
```

```ini
# hyprland.conf
bind = SUPER, Tab, global, learn:overview
```

The header warns that duplicate `appid:name` pairs across Quickshell instances (or XDPH) make the
*later* registrant crash. Use a unique `appid` per config.

---

### Try it

1. **Dot labels.** Show the workspace number inside the active dot, and only an 8 px dot for
   the others. Make sure the width still animates.
2. **Occupied vs empty.** Add `persistent:true` workspace rules for 1–5 on your main monitor and
   style empty workspaces (`toplevels.values.length === 0`) as hollow rings.
3. **Special indicator.** Show a small star in the strip while `HyprlandService.openSpecial !== ""`.
   Toggle your scratchpad with `togglespecialworkspace` and confirm the star follows. Then remove
   `monitorRefresh.restart()` from the service and see it break.
4. **App icon.** Next to the title, show `Quickshell.iconPath(HyprlandService.activeAppId, true)`
   in an `Image` (hide it when the path is empty).
5. **Event log.** Temporarily add `console.log(event.name, event.data)` to a `rawEvent` handler
   and do a few things: open a window, move it to another workspace, toggle fullscreen. Compare
   with the "already handled" table in 9.6.

---

### Common mistakes

❌ Highlighting with the global focus on every monitor
```qml
color: modelData.id === Hyprland.focusedWorkspace?.id ? "white" : "gray"
```
✅ Use the per-monitor state
```qml
color: modelData.active ? "white" : "gray"
```

❌ Treating the model as an array
```qml
model: Hyprland.workspaces.filter(w => w.id > 0)          // TypeError: not a function
```
✅ Use `.values` for JavaScript
```qml
model: Hyprland.workspaces.values.filter(w => w.id > 0)
```

❌ Storing the raw event
```qml
function onRawEvent(e) { root.last = e }                   // reused object, undefined later
```
✅ Copy what you need
```qml
function onRawEvent(e) { root.lastName = e.name; root.lastData = e.data }
```

❌ Splitting event data yourself
```qml
const [addr, title] = e.data.split(",")                    // titles contain commas!
```
✅ Let `parse(n)` keep the last field whole
```qml
const [addr, title] = e.parse(2)
```

❌ Refreshing everything on every event (one `hyprctl`-style query per event, many per second)
```qml
function onRawEvent(e) { Hyprland.refreshWorkspaces(); Hyprland.refreshToplevels() }
```
✅ Refresh only for `lastIpcObject` data, and coalesce with a short `Timer`.

❌ Trusting `activeToplevel` blindly: the title stays visible on an empty workspace.
✅ Use the derived `activeWindow` from 9.5 / `HyprlandService`.

❌ `Hyprland.dispatch("workspace m+1")` from a bar on a monitor that isn't focused: it switches
the *other* monitor.
✅ `HyprlandService.cycleOn(screen.name, ±1)`.

❌ Hard-coding special workspace ids like `-98`. They change with Hyprland versions (0.57+ reports `-1`).
✅ `w.id > 0` for regular workspaces, `w.name.startsWith("special:")` for specials.

---

### Check yourself

1. What is the difference between `Hyprland.focusedWorkspace` and `monitor.activeWorkspace`?
   Which one should a per-monitor bar use?

   <details><summary>Answer</summary>
   `focusedWorkspace` is global: the active workspace of the focused monitor, so there's only one.
   `monitor.activeWorkspace` is the workspace shown on that specific monitor. A per-monitor bar
   uses `monitor.activeWorkspace` (or `workspace.active`) so its highlight doesn't jump when
   focus moves to another monitor.
   </details>

2. Why does `Hyprland.workspaces.values.filter(…)` inside a binding update automatically, but a
   `var` array you `push()` into doesn't?

   <details><summary>Answer</summary>
   `values` is a notifying property: the `ObjectModel` emits `valuesChanged` when objects are added
   or removed, and the binding re-runs. Mutating a JS array in place emits nothing. You must
   reassign it (PRACTICES §5).
   </details>

3. You read `toplevel.lastIpcObject.floating` and it never changes when you toggle floating. Why,
   and what's the fix?

   <details><summary>Answer</summary>
   `lastIpcObject` is a snapshot from the last query. Quickshell doesn't handle
   `changefloatingmode`. Listen for that event in `rawEvent` and call `Hyprland.refreshToplevels()`
   (coalesced with a short timer).
   </details>

4. Why must you not keep a reference to the `event` passed to `rawEvent`?

   <details><summary>Answer</summary>
   The C++ side reuses a single `HyprlandIpcEvent` instance for every event. After your handler
   returns, the object holds the next event's data (or is reset), so a stored reference is
   undefined behaviour.
   </details>

5. A popup uses `HyprlandFocusGrab { windows: [popup]; active: popup.visible }`. Clicking the bar
   button that opens the popup now closes and immediately re-opens it. Why?

   <details><summary>Answer</summary>
   The bar isn't in `windows`, so clicking it counts as an outside click: the grab clears
   (`onCleared` hides the popup), then the button's `onClicked` toggles it visible again. Add the
   bar: `windows: [popup, bar]`.
   </details>

6. Which `HyprlandToplevel` property gives you the application id for an icon?

   <details><summary>Answer</summary>
   None directly. Use `toplevel.wayland?.appId` (the live `Quickshell.Wayland` toplevel handle), or
   `toplevel.lastIpcObject.class` after `Hyprland.refreshToplevels()`.
   </details>

7. How do you filter out special and named workspaces in a way that works on both older Hyprland
   and 0.57+?

   <details><summary>Answer</summary>
   `w.id > 0`. Older versions use negative ids (-98, -1337…) and 0.57+ uses -1 for non-numbered
   workspaces. Only regular workspaces are positive.
   </details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc) · [Next: Chapter 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service)
