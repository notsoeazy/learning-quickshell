## Chapter 13 — The morphing island

### Goals

By the end of this chapter you will have built, by hand and one layer at a time, the visual core
of the Island Shell:

- `island/Island.qml`: one per screen, with a 1-px **exclusion strip**, a **fixed, transparent,
  input-masked window**, a **hitBox**, a **morphing surface** driven by a `Behavior`, and a
  **Repeater of Loaders** that cross-fades between views and frees the ones you are not looking at.
- `island/IslandController.qml`: the singleton with the **view registry**, the routing state
  (`view`, `page`, `screen`) stored in `PersistentProperties`, and the commands
  `open / openPage / toggle / close / back / navigate`.
- `Ipc.qml`: the `island` IPC target, plus click-outside-to-close and Escape.

More important than the code: for every step you will see **what breaks without it**. The final
`Island.qml` looks dense, but every line in it is a fix for a bug you will see on screen in this
chapter.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications). In particular: implicit vs explicit size ([ch. 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout)), `Behavior` and
  `SpringAnimation` ([ch. 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation)), `Repeater`/`Loader` ([ch. 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)), `PanelWindow`, `mask`, `exclusiveZone`,
  `Variants` ([ch. 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland)), singletons, `PersistentProperties` and `Config` ([ch. 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)), `IpcHandler` ([ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)),
  `HyprlandFocusGrab` and `Hyprland.focusedMonitor` ([ch. 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service)).
- A working `~/.config/quickshell/island/` with `Config.qml` holding the tokens from
  `PRACTICES.md` §3 (`Config.island.*`, `Config.motion.*`, `Config.radius.sheet`, `Config.color.*`)
  and the `Config.debug` setting from [chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc).
- `qs -c island` running in a terminal. Every save hot-reloads.

---

### 13.1 The shape of the problem

We want a pill at the top center of every monitor. When something happens (a click, a key, a
volume change) the pill **grows into a panel**, its content cross-fades, and later it **shrinks
back**. The naive way to build that is "a `PanelWindow` whose `implicitWidth`/`implicitHeight`
animate". The design rejects that on purpose (decision **D1**):

- Resizing a layer-shell surface every animation frame makes Hyprland show blank or stretched
  frames, because each resize is a round-trip with the compositor.
- Hiding a `PanelWindow` (`visible: false`) destroys its Wayland surface, and showing it creates a
  new one. That is slow and flickers.

So the design flips it around: **the window never changes. Only an `Item` inside it animates.**
The rest of the chapter is the consequences of that one decision:

```text
Island.qml (Scope, one per screen)
├── PanelWindow "island-exclusion"   1 px tall, reserves the collapsed height     (step 2)
└── PanelWindow "island"             FIXED size, transparent, anchors.top only    (step 1)
    ├── hitBox  → mask: Region       the only clickable area                      (step 3)
    └── surface                      width/height = target, with Behavior         (step 4)
        ├── Rectangle bg             radius = min(h/2, sheet)
        └── clip Item
            └── Repeater → Loader per registry entry, cross-faded                 (steps 5–7)
```

We will build `Island.qml` in place, step by step. Each step shows only the **delta**.

---

### 13.2 Step 1 — a fixed, transparent window

Start with `shell.qml`. One `Island` per screen (we add wallpaper and capture in [chapter 15](Chapter-15-Capture-wallpaper-debugging-and-performance.md#chapter-15--capture-wallpaper-debugging--performance)):

```qml
// shell.qml (step 1)
//@ pragma ShellId island
import Quickshell
import qs.island

ShellRoot {
  Variants { model: Quickshell.screens; delegate: Island {} }
}
```

The delegate is a `Scope`, not a `PanelWindow`, because each screen will own **two** windows
(strip and island). `Variants` passes the screen as `modelData`, which we declare as a required
property.

```qml
// island/Island.qml (step 1)
import QtQuick
import Quickshell
import Quickshell.Wayland
import qs

Scope {
  id: island
  required property ShellScreen modelData

  PanelWindow {
    id: win
    screen: island.modelData
    anchors.top: true                       // ONLY top → layer-shell centers us horizontally
    margins.top: Config.island.topMargin
    implicitWidth:  Config.island.maxW + 2 * Config.island.shadowPad
    implicitHeight: Config.island.maxH + Config.island.shadowPad
    exclusionMode: ExclusionMode.Ignore     // the strip (step 2) reserves space, not us
    color: "transparent"                    // must be transparent from the very first frame

    WlrLayershell.layer: WlrLayer.Top
    WlrLayershell.namespace: "island"       // shows in `hyprctl layers`; can't change later

    // temporary pill so we can see something
    Rectangle {
      id: pill
      anchors.top: parent.top
      anchors.horizontalCenter: parent.horizontalCenter
      width: Config.island.minW
      height: Config.island.collapsedH
      radius: height / 2
      color: Config.color.surface
    }
  }
}
```

Why each line exists:

- **`implicitWidth/Height` = the largest view + shadow padding.** The window is as big as the
  island can *ever* get, so we never have to resize it. With the tokens from `PRACTICES.md` that
  is 608 × 544 px.
- **Only `anchors.top`.** Layer-shell centers a surface on any axis that isn't anchored on both
  sides. No `x` math, and it stays centered on every monitor size.
- **`color: "transparent"`.** The window is mostly empty space. If you start opaque and switch
  later, you may get one ugly frame.
- **`namespace`** lets you find it in `hyprctl layers` and write Hyprland `layerrule`s for it.

Save and run `hyprctl layers`. You should see a surface named `island` on the top layer, 608 px wide.

**What is broken now:** try clicking a browser tab that sits under the area right below the pill.
Nothing happens. The invisible 608 × 544 window eats every click in its rectangle. Also, tiled
windows start at the very top of the screen, under the pill. Steps 2 and 3 fix those two bugs.

---

### 13.3 Step 2 — the exclusion strip

We want tiled windows to start *below the collapsed pill*, but we **don't** want them to re-tile
every time the island expands (decision **D2**). An expanded panel should float over the apps.

`exclusiveZone` on the island window can't do that. It would either reserve the whole 544-px
window, or nothing at all. So we add a second, almost invisible window whose only job is to
reserve space:

```qml
// island/Island.qml (step 2) — add inside the Scope, before `win`
  PanelWindow {
    screen: island.modelData
    anchors { top: true; left: true; right: true }
    implicitHeight: 1
    color: "transparent"
    mask: Region {}                          // empty mask → ignores ALL input
    exclusiveZone: Config.island.collapsedH + Config.island.topMargin
    WlrLayershell.namespace: "island-exclusion"
  }
```

- It is 1 px tall but reserves `collapsedH + topMargin` px. `exclusiveZone` can be larger than
  the surface.
- `mask: Region {}` is a **non-null, empty** region, and the Quickshell source treats that as
  "accept input nowhere". The strip can never steal a click.
- The island window keeps `exclusionMode: ExclusionMode.Ignore`, so it isn't pushed down by the
  strip's reservation. The two windows don't fight.

The Caelestia config (`modules/drawers/Exclusions.qml`) uses the same trick: 1-px windows with
`mask: Region {}` whose only job is `exclusiveZone`. It's a well-known pattern.

Check: open a few tiled terminals. They now start just below the pill. Later, when the island
expands, they must **not** move.

---

### 13.4 Step 3 — the input mask, the hitBox and a debug overlay

Now the click-eating bug. A window's `mask` decides which pixels accept input. Everything outside
the mask goes to whatever is underneath, so we want the mask to be exactly the pill.

Two facts from the Quickshell source shape how we write this:

1. `Region { item: x }` tracks **only that item's own** `x/y/width/height`. It doesn't notice if a
   *parent* of `x` moves. So the mask item must be a **direct child of the window**, positioned in
   window coordinates.
2. A non-null mask with zero size means **no input at all**. The mask item must never be 0 × 0,
   or the pill is dead (this is the classic "my bar isn't clickable at startup" bug).

So we add a dedicated, invisible `hitBox` item:

```qml
// island/Island.qml (step 3) — inside `win`
    mask: Region { item: hitBox }

    Item {
      id: hitBox
      readonly property int pad: Config.island.hitPad
      width:  pill.width + 2 * pad             // a few px of slack for sloppy clicks
      height: pill.height + pad
      x: (win.width - width) / 2               // window coordinates, centered
      // y: 0 (top of the window)

      Rectangle {                              // DEBUG overlay: see the clickable area
        anchors.fill: parent
        visible: Config.debug
        color: "#33ff0000"
        border.color: "red"
      }
    }
```

Flip `"debug": true` in `~/.local/state/quickshell/by-shell/island/settings.json` (Config watches
that file) and you'll see a red box around the pill. Click beside it: the app underneath gets the
click. Click the pill: the island gets it. Keep the debug overlay; you'll need it in step 4.

Why not just `mask: Region { item: pill }`? Because in step 4 the visible shape **animates**, and
we will want the clickable area to be something *other* than the visible shape during that
animation. Keeping the hitBox separate gives us that control.

---

### 13.5 Step 4 — the surface and the morph

Replace the temporary `pill` with the real **surface**. Its size comes from a *target*, and a
`Behavior` animates every change to it. For now we drive the target with two test numbers and a
click.

```qml
// island/Island.qml (step 4) — replaces `pill`
    Item {
      id: surface
      anchors.top: parent.top
      anchors.horizontalCenter: parent.horizontalCenter

      // ── test driver (removed in step 5) ──
      property bool testBig: false
      property real contentW: testBig ? 372 : 152
      property real contentH: testBig ? 282 : 18
      TapHandler { onTapped: surface.testBig = !surface.testBig }

      // ── target = content + padding, clamped ──
      function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }
      readonly property real targetWidth:
          clamp(contentW + 2 * Config.island.padH, Config.island.minW, Config.island.maxW)
      readonly property real targetHeight:
          clamp(contentH + 2 * Config.island.padV, Config.island.collapsedH, Config.island.maxH)

      // ── the morph ──
      width:  targetWidth
      height: targetHeight
      Behavior on width  { NumberAnimation { duration: Config.motion.morph
                           easing.type: Easing.BezierSpline; easing.bezierCurve: Config.motion.emphasized } }
      Behavior on height { NumberAnimation { duration: Config.motion.morph
                           easing.type: Easing.BezierSpline; easing.bezierCurve: Config.motion.emphasized } }

      Rectangle {
        anchors.fill: parent
        radius: Math.min(height / 2, Config.radius.sheet)    // pill when short, sheet when tall
        color: Config.color.surface
      }
    }
```

And point the hitBox at the surface's target instead of the pill:

```qml
      width:  surface.targetWidth  + 2 * pad
      height: surface.targetHeight + pad
```

Click the pill. It should grow smoothly into a 400 × 300 sheet and shrink back on the next click.

Things to notice:

- **We bind to the target and let `Behavior` do the rest.** Nothing calls `anim.start()`. When,
  later, the clock goes from `9:59` to `10:00` and the bar gets 7 px wider, that change animates
  through the same `Behavior` for free (rule 4 of the 7 rules in `PLAN.md`).
- **`radius: Math.min(height / 2, sheet)`** is continuous. At 36 px tall the radius is 18 (a
  perfect pill). Once the height passes `2 × sheet` the radius stops at 26 (a sheet). There is
  no jump at any point in the animation.
- **The window didn't change size.** Run `hyprctl layers` again while it animates. Still 608 px.

#### 4b — the hitBox union

Turn on the debug overlay and shrink the island. The red box snaps to the small target
**immediately**, while the visible surface is still big and shrinking. For about 400 ms, clicks on
the visible bottom part of the sheet fall **through** to the app underneath. Growing has the
opposite problem: the box is already big while the surface is still small.

The fix (rule 7): while morphing, the hitBox is the **union** of the old and new shapes; when the
animation settles, it becomes the new shape.

```qml
// island/Island.qml (step 4b) — hitBox becomes:
    Item {
      id: hitBox
      property real fromW: surface.targetWidth
      property real fromH: surface.targetHeight
      property bool morphing: false
      readonly property int pad: Config.island.hitPad
      width:  (morphing ? Math.max(fromW, surface.targetWidth)  : surface.targetWidth)  + 2 * pad
      height: (morphing ? Math.max(fromH, surface.targetHeight) : surface.targetHeight) + pad
      x: (win.width - width) / 2
      // … debug Rectangle unchanged …
    }
    Timer { id: settle; interval: Config.motion.morph + 40; onTriggered: hitBox.morphing = false }
    function beginMorph() {
      if (!hitBox.morphing) { hitBox.fromW = surface.width; hitBox.fromH = surface.height }
      hitBox.morphing = true
      settle.restart()
    }
```

```qml
// inside `surface`
      onTargetWidthChanged:  win.beginMorph()
      onTargetHeightChanged: win.beginMorph()
```

`fromW/fromH` record the **current animated size** when a morph starts. If a second morph starts
before the first has settled, we keep the original `from` (the `if (!hitBox.morphing)` guard) and
just restart the timer, so the union still covers everything that was visible.

#### Tuning: bezier vs spring

Tune the motion **now**, before there is any content to distract you (TASKS T1.4). Temporarily
add a timer that toggles the island so you can watch it loop:

```qml
      Timer { interval: 1400; repeat: true; running: true; onTriggered: surface.testBig = !surface.testBig }
```

Try `Config.motion.morph` at 300, 420 and 600 ms and a couple of curves. The emphasized bezier
`[0.2, 0, 0, 1, 1, 1]` starts fast and lands softly, which suits something that "pops out".

Then try the alternative from the plan:

```qml
      Behavior on width  { SpringAnimation { spring: 3.5; damping: 0.32; epsilon: 0.25 } }
      Behavior on height { SpringAnimation { spring: 3.5; damping: 0.32; epsilon: 0.25 } }
```

| | `NumberAnimation` + bezier | `SpringAnimation` |
|---|---|---|
| Duration | known (`Config.motion.morph`) | depends on distance and settings |
| Interrupted mid-way | restarts from the current value | keeps its velocity, feels physical |
| `settle` timer | exact | a guess (make it generous) |
| Syncing with fades | easy | harder |

The design starts with the bezier (decision **D14**) because the settle timer and the cross-fade
durations can be matched exactly. Switch to a spring later if you like the feel, and raise
`settle.interval` when you do. Remove the looping timer when you're done.

---

### 13.6 Step 5 — views that declare their own size

Now replace the test numbers with real content. The **view contract** (plan 02 §1) says a view's
root item declares `implicitWidth/implicitHeight` from its own content and **never** reads its
parent's size. Size flows **up**: view → surface → hitBox.

```qml
// views/TestView.qml — a dummy 400×300 view for this chapter
import QtQuick
import qs

Item {
  implicitWidth: 400 - 2 * Config.island.padH
  implicitHeight: 300 - 2 * Config.island.padV
  Text {
    anchors.centerIn: parent
    text: "test view"
    font: Config.type.headline
    color: Config.color.onSurface
  }
  Component.onCompleted:   console.log("TestView created")
  Component.onDestruction: console.log("TestView destroyed")     // proves the Loader frees it
}
```

```qml
// views/BarView.qml — placeholder until chapter 12's pieces are assembled
import QtQuick
import QtQuick.Layouts
import Quickshell
import qs

Item {
  implicitWidth:  row.implicitWidth
  implicitHeight: Config.island.collapsedH - 2 * Config.island.padV
  SystemClock { id: clock; precision: SystemClock.Minutes }
  RowLayout {
    id: row
    anchors.centerIn: parent
    Text { text: Qt.formatDateTime(clock.date, "HH:mm"); font: Config.type.title; color: Config.color.onSurface }
  }
}
```

Inside the surface, add a clipped content area and place one view directly (no Loader yet):

```qml
// island/Island.qml (step 5) — inside `surface`, after the background Rectangle
      // delete: testBig, the TapHandler, and the two test contentW/contentH lines
      property real contentW: view.implicitWidth
      property real contentH: view.implicitHeight

      Item {
        anchors.fill: parent
        clip: true          // rectangular clip; padV ≥ 0.3 × radius keeps content out of the corners

        TestView {
          id: view
          anchors.top: parent.top
          anchors.topMargin: Config.island.padV
          anchors.horizontalCenter: parent.horizontalCenter
        }
      }
```

The view is **pinned at its final size, top-center**, and clipped by the surface (rule 6). While
the surface grows from 180 px to 400 px, the view doesn't change width. More of it is revealed
instead. Text never reflows mid-animation, which is what makes a morph look "solid" instead of
wobbly.

Swap `TestView` for `BarView` and save: the island shrinks to fit the clock. Change the clock
format to `"dddd HH:mm"`: the island animates wider. You never wrote animation code for that.

**What breaks if a view reads its parent:**

```qml
// ❌ views/BadView.qml
Item {
  anchors.fill: parent           // size comes DOWN from the surface…
  implicitWidth: width           // …and goes back UP to the surface → loop
}
```

The surface's width depends on the view's implicit width, which depends on the surface's width.
QML reports `Binding loop detected for property "width"` and the island jitters or sticks at the
clamp. The rule is strict: **size flows up only.**

---

### 13.7 Step 6 — a Repeater of Loaders and the cross-fade

One hard-coded view isn't an island. We need several views, only one visible at a time, and the
others **freed from memory**. For now keep a small local list in `Island.qml`; in step 8 it moves
into the controller.

```qml
// island/Island.qml (step 6) — new properties on the Scope
  property string shownView: "bar"
  readonly property var localViews: ({
    bar:  Qt.resolvedUrl("../views/BarView.qml"),
    test: Qt.resolvedUrl("../views/TestView.qml"),
  })
```

The surface now remembers **which item is current** and takes its size from it:

```qml
// inside `surface` — replaces the two contentW/contentH lines
      property Item currentItem: null
      property real contentW: currentItem?.implicitWidth  ?? 0      // fixed in step 7
      property real contentH: currentItem?.implicitHeight ?? 0
      TapHandler { onTapped: island.shownView = island.shownView === "bar" ? "test" : "bar" }  // test only
```

And the clipped area gets one `Loader` per view:

```qml
      Item {
        anchors.fill: parent
        clip: true

        Repeater {
          model: Object.keys(island.localViews)
          delegate: Loader {
            id: slot
            required property string modelData
            readonly property bool isCurrent: modelData === island.shownView

            active: isCurrent || opacity > 0          // alive while shown OR fading out
            asynchronous: true
            source: island.localViews[modelData]

            anchors.top: parent.top
            anchors.topMargin: Config.island.padV
            anchors.horizontalCenter: parent.horizontalCenter

            opacity: isCurrent && status === Loader.Ready ? 1 : 0
            visible: opacity > 0
            enabled: isCurrent
            Behavior on opacity { NumberAnimation {
              duration: slot.isCurrent ? Config.motion.fadeIn : Config.motion.fadeOut } }

            function publish() { if (isCurrent && status === Loader.Ready) surface.currentItem = item }
            onStatusChanged: publish()
            onIsCurrentChanged: publish()
          }
        }
      }
```

This small delegate does a lot. Read it line by line:

- **`active: isCurrent || opacity > 0`.** When you switch away, `isCurrent` goes false, but the
  opacity `Behavior` is still fading out, so the Loader stays active. When opacity reaches 0,
  `active` becomes false and the view's objects are **destroyed**. Watch the log:
  `TestView destroyed` appears right after the fade. `visible: false` alone would keep everything
  in memory forever.
- **`opacity: isCurrent && status === Loader.Ready ? 1 : 0`.** The incoming view only fades in
  once it actually exists. With `asynchronous: true` that can take a frame or two.
- **Two durations.** Fade in slower (`fadeIn`, 220 ms) than out (`fadeOut`, 120 ms). The outgoing
  view is mostly gone before the incoming one is readable, so you never see two views fighting.
- **`visible: opacity > 0` + `enabled: isCurrent`.** Invisible slots cost nothing to paint, and
  the fading-out view can't be clicked.
- **`publish()` only when Ready.** If we pointed `currentItem` at the Loader's item before it was
  ready, it would be `null`, the target would collapse to the minimum, and then grow again a frame
  later. Publishing on `Ready` means the morph starts toward the **real** size.

Why one Loader per view instead of one Loader whose `source` changes? With a single Loader, the
old view is destroyed the instant `source` changes, so you can't fade it out. With a Loader per
view, the old and new views coexist for the length of the fade. Inactive Loaders hold no item and
cost almost nothing (decision **D4**).

---

### 13.8 Step 7 — holding the size with `Binding … RestoreNone`

There is still a bug. To see it clearly, make TestView slow to build, temporarily:

```qml
// views/TestView.qml — TEMPORARY, to simulate a heavy view
  Repeater { model: 3000; Item {} }
```

Now add a second slow view, `TestView2.qml` (a copy, 300 × 200), to `localViews`, and switch test
→ test2. Watch carefully: the island **collapses to the minimum pill, then grows** to test2.

Why: test fades out in 120 ms and its Loader deactivates, so `TestView` is destroyed. A QML
`Item` property that points to a destroyed object becomes `null`. `surface.currentItem` is now
`null`, `contentW` falls back to `0`, the target clamps to `minW`, and the island starts shrinking.
Only when test2 is `Ready` does `publish()` set a new item and the island grows again.

What we want: **keep the last real size, as plain numbers, until the next view is ready.** That
is exactly what `Binding` with `restoreMode: Binding.RestoreNone` does:

```qml
// inside `surface` — replaces the contentW/contentH lines from step 6
      property Item currentItem: null
      property real contentW: Config.island.minW - 2 * Config.island.padH         // initial value
      property real contentH: Config.island.collapsedH - 2 * Config.island.padV

      Binding on contentW {
        when: surface.currentItem !== null
        value: surface.currentItem?.implicitWidth ?? 0
        restoreMode: Binding.RestoreNone
      }
      Binding on contentH {
        when: surface.currentItem !== null
        value: surface.currentItem?.implicitHeight ?? 0
        restoreMode: Binding.RestoreNone
      }
```

- While `currentItem` is alive, the `Binding` is active and `contentW` tracks the view's implicit
  width live (so a growing Wi-Fi list still animates the island).
- When `currentItem` becomes `null`, `when` goes false. A `Binding`'s default restore mode
  (`RestoreBindingOrValue`) would put back the **initial** value, the min pill, which is exactly
  the collapse we're trying to avoid. `RestoreNone` means "leave the property alone": it keeps
  the last number.
- When the new view is Ready, `publish()` sets `currentItem`, `when` goes true again, and the
  island morphs straight from the old size to the new one.

Switch test → test2 again. One smooth morph. Remove the 3000-item Repeater and `TestView2`.

You will use the same "hold the last value" trick again in [chapter 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc), twice.

---

### 13.9 Step 8 — `IslandController`: registry, state, `PersistentProperties`

So far the state (`shownView`) lives in `Island.qml`, one copy per screen, and it resets on every
hot reload. We want:

- **One** global source of truth that IPC, views and every screen can see (decision **D3**).
- A **registry** so that adding a view means one file + one entry (decision **D4**).
- State that survives **hot reload**, so the island stays open on the view you're editing.

Create the singleton. This is the file you will edit every time you add a view:

```qml
// island/IslandController.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Hyprland

Singleton {
  id: root
  function init() {}                      // called from shell.qml so the singleton exists early

  // ════════ VIEW REGISTRY: add a view = add one entry ════════
  readonly property string defaultView: "bar"
  readonly property var views: ({
    bar:  { source: Qt.resolvedUrl("../views/BarView.qml"),
            kind: "bar", async: false, resident: true },
    test: { source: Qt.resolvedUrl("../views/TestView.qml"), keyboard: "exclusive" },
  })
  readonly property var defaults: ({ kind: "panel", keyboard: "none", async: true,
                                     keepAliveMs: 0, resident: false, timeoutMs: 1500 })
  readonly property var ids: Object.keys(views)
  function has(id)           { return views[id] !== undefined }
  function get(id)           { return Object.assign({}, defaults, views[id] ?? views[defaultView]) }
  function homePage(id)      { return get(id).pages?.[0] ?? "" }
  function hasPage(id, page) { return (get(id).pages ?? []).includes(page) }

  // ════════ STATE (survives hot reload, not restart) ════════
  PersistentProperties {
    id: s
    reloadableId: "islandController"
    property string view: "bar"
    property string page: ""
    property string screen: ""
    property string returnView: ""
    property string returnPage: ""
  }
  readonly property string view:   s.view
  readonly property string page:   s.page
  readonly property string screen: s.screen
  readonly property bool   expanded: s.view !== defaultView
  readonly property var    entry:  get(s.view)

  function focusedScreen() { return Hyprland.focusedMonitor?.name ?? Quickshell.screens[0]?.name ?? "" }

  // ════════ COMMANDS: return "ok" or an error string (for IPC) ════════
  function open(view) { return openPage(view, homePage(view)) }
  function openPage(view, page) {
    if (!has(view)) return `unknown view: ${view}`
    if (page && !hasPage(view, page)) return `unknown page: ${view}/${page}`
    if (get(view).kind === "transient") return showTransient(view)
    transientTimer.stop()
    s.screen = focusedScreen(); s.view = view; s.page = page || homePage(view)
    return "ok"
  }
  function toggle(view) { return (s.view === view && s.screen === focusedScreen()) ? close() : open(view) }
  function close() {
    transientTimer.stop()
    s.view = defaultView; s.page = ""; s.returnView = ""; s.returnPage = ""
    return "ok"
  }
  function back() {
    const home = homePage(s.view)
    if (s.page && s.page !== home) { s.page = home; return "ok" }
    return close()
  }
  function navigate(page) {
    if (!hasPage(s.view, page)) return `unknown page: ${page}`
    s.page = page; return "ok"
  }
  // showTransient + transientTimer + the OSD trigger: chapter 14, §14.11
  function showTransient(view) { return "ok" }      // stub for now
  Timer { id: transientTimer }
  function status() { return JSON.stringify({ view: s.view, page: s.page, screen: s.screen }) }
}
```

Design points to notice:

- **The registry is plain data.** Each entry lists only what differs from `defaults`, and `get()`
  merges them with `Object.assign`, so callers can always read `entry.keepAliveMs` without
  `?? 0` everywhere. `get()` also falls back to the default view for unknown ids, so `Island.qml`
  never sees `undefined`.
- **`PersistentProperties` holds the raw state**, and the singleton re-exposes it as `readonly`
  properties. Views read `IslandController.view` but can't assign it. Every write goes through
  a command function, so there is one place to `console.log` when routing misbehaves.
- **Commands return strings.** That's for IPC (step 9): `qs ipc call` prints what you return, so
  `unknown view: foo` shows up in your terminal.
- `Qt.resolvedUrl` resolves **relative to this file** (`island/`), hence `../views/…`.

Make sure the singleton exists at startup (singletons are created on first reference):

```qml
// shell.qml (step 8)
import Quickshell
import qs.island

ShellRoot {
  Variants { model: Quickshell.screens; delegate: Island {} }
  Component.onCompleted: IslandController.init()
}
```

Now rewire `Island.qml`. Delete `shownView` and `localViews` and the test `TapHandler`, and derive
everything from the controller:

```qml
// island/Island.qml (step 8) — Scope properties
  readonly property bool   ownsExpanded: IslandController.screen === modelData.name
  readonly property string shownView:    ownsExpanded ? IslandController.view : IslandController.defaultView
  readonly property var    entry:        IslandController.get(shownView)
  readonly property bool   expanded:     shownView !== IslandController.defaultView
```

The Repeater now iterates the registry, and each slot reads its own entry:

```qml
        Repeater {
          model: IslandController.ids
          delegate: Loader {
            id: slot
            required property string modelData
            readonly property var  entry: IslandController.get(modelData)
            readonly property bool isCurrent: modelData === island.shownView

            active: isCurrent || opacity > 0 || warm.running || entry.resident
            asynchronous: entry.async
            source: entry.source
            // … anchors, opacity, visible, enabled, Behavior: unchanged …

            function publish() { if (isCurrent && status === Loader.Ready) surface.currentItem = item }
            onStatusChanged: publish()
            onIsCurrentChanged: { publish(); if (!isCurrent && entry.keepAliveMs > 0) warm.restart() }
            Timer { id: warm; interval: slot.entry.keepAliveMs }
          }
        }
```

Three new memory knobs, all read from the registry:

| Field | Effect in the Loader |
|---|---|
| `resident: true` | never unloaded (only `bar`, which is on screen most of the time) |
| `keepAliveMs` | stays loaded that long after closing, so a quick reopen is instant |
| `async: false` | loads synchronously: no one-frame delay for tiny views like the bar and OSD |

Clicking the pill to toggle is gone. Drive it from a `MouseArea` in `BarView` (this one stays; in
[chapter 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc) it opens the control panel instead):

```qml
// views/BarView.qml — add inside the root Item, BEHIND the row
  MouseArea { anchors.fill: row; onClicked: IslandController.open("test") }
```

(`import qs.island` at the top.) Click the clock: the island morphs to the test view. Now save any
file. The island **stays open** after the hot reload, because `PersistentProperties` handed the
state to the new generation. A full restart (`qs kill -c island`) starts collapsed again.

---

### 13.10 Step 9 — IPC, click-outside and Escape

#### The `island` IPC target

One target with generic functions (decision **D7**), so adding views never touches IPC:

```qml
// Ipc.qml
import Quickshell
import Quickshell.Io
import qs.island

Scope {
  IpcHandler {
    target: "island"
    function open(view: string): string                   { return IslandController.open(view) }
    function openPage(view: string, page: string): string  { return IslandController.openPage(view, page) }
    function toggle(view: string): string                  { return IslandController.toggle(view) }
    function close(): string                               { return IslandController.close() }
    function back(): string                                { return IslandController.back() }
    function status(): string                              { return IslandController.status() }
    function list(): string {
      return JSON.stringify(Object.fromEntries(IslandController.ids.map(id =>
        [id, { kind: IslandController.get(id).kind, pages: IslandController.get(id).pages ?? [] }])))
    }
  }
}
```

Add `Ipc {}` to `shell.qml`. Every argument and return value **must** be typed. An untyped
function is not registered (Quickshell logs an error). Try it:

```sh
qs -c island ipc show
qs -c island ipc call island open test       # → ok
qs -c island ipc call island open nope       # → unknown view: nope
qs -c island ipc call island status          # → {"view":"test","page":"","screen":"DP-1"}
qs -c island ipc call island close
```

#### Click outside to close

```qml
// island/Island.qml (step 9) — inside `win`; add `import Quickshell.Hyprland`
    HyprlandFocusGrab {
      windows: [win]
      active: island.expanded && island.entry.kind === "panel"
      onCleared: IslandController.close()
    }
```

While active, Hyprland sends any click **outside** the listed windows to the grab, which ends
it and emits `cleared`. Notes:

- Only `panel` views grab. The bar never does, and a transient OSD must not steal clicks.
- The first outside click only clears the grab. It is **not** passed to the app. That's
  standard behaviour for popups.
- Clicks in the masked-out, transparent part of the window go to the app below, so they count as
  "outside" and close the panel, which is what you want. // VERIFY on your setup
- Setting `active: false` yourself (for example when the view switches to a transient OSD) just
  drops the grab. In the v0.3.2 source it does **not** emit `cleared`, so `close()` isn't called
  by accident. Only the compositor ending the grab emits it.

#### Keyboard focus and Escape

A layer surface only gets keys if it asks for them. Take the focus mode from the registry:

```qml
    WlrLayershell.keyboardFocus: !island.expanded ? WlrKeyboardFocus.None
        : island.entry.keyboard === "exclusive" ? WlrKeyboardFocus.Exclusive
        : island.entry.keyboard === "ondemand"  ? WlrKeyboardFocus.OnDemand
        : WlrKeyboardFocus.None

    Shortcut { sequence: "Escape"; enabled: island.expanded; onActivated: IslandController.back() }
```

The collapsed bar never takes focus (you'd lose typing in your editor). The test view is
`exclusive`, so Escape works right after an IPC open. [Chapter 14 §14.10](Chapter-14-Control-panel-routing-and-IPC.md#1410-keyboard-focus-modes-the-trade-off) covers the trade-offs
between the three modes.

Escape calls `back()`, not `close()`. With no pages, `back()` closes. With pages, it first goes
home. That's [chapter 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc).

---

### 13.11 Step 10 — multiple monitors

Most of the work is already done:

- `Variants { model: Quickshell.screens }` creates one `Island` per monitor and destroys it when
  a monitor is unplugged.
- Every Island reads the **same** controller. Only the one whose `modelData.name` equals
  `IslandController.screen` shows the expanded view (`ownsExpanded`). Every other screen shows
  `bar`.
- `openPage` stores `focusedScreen()`, the Hyprland-focused monitor, so a keybind opens the panel
  **where you are**.

Test it with two monitors:

1. Focus monitor A, run `qs -c island ipc call island open test`. Only A expands.
2. Focus monitor B, run the same `toggle test`. `toggle` compares `s.screen` with the focused
   screen, so B **opens** (moving the view to B) instead of closing A.
3. `close` collapses whichever one is open.

Two subtleties:

- `BarView` is loaded once per screen. Anything per-monitor in it (workspace dots, [chapter 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service))
  must find its own screen, e.g. `QsWindow.window?.screen?.name`, never `Hyprland.focusedMonitor`.
- The exclusion strip and the window both set `screen: island.modelData`. If you forget it on
  one of them, both windows of every Island land on the same monitor.

If you later want each monitor to have its own independent state, `REFERENCE.md` §2 describes the
`perScreen` upgrade. Don't build it until you need it.

---

### 13.12 Mapping to the task list

| Task | Step |
|---|---|
| T1.1 fixed window, namespace | 1 |
| T1.2 exclusion strip | 2 |
| T1.3 mask + hitBox + debug | 3 |
| T1.4 surface morph, tuning | 4 |
| T1.5 hitBox union + settle | 4b |
| T1.6 controller + registry | 8 |
| T1.7 Loader repeater, Ready-gated size, RestoreNone | 5–7 |
| T1.8 IPC | 9 |
| T1.9 focus grab, keyboard, Esc | 9 |
| T1.10 two monitors | 10 |
| T1.11 test view destroyed after close | 6 (watch the log) |

Compare your file with `plan/01-island-core.md` §3. It should match block for block.

---

### Try it

1. **Slow motion.** Multiply every `Config.motion` duration by 5 and watch one open/close with
   `debug` on. Point out, out loud, the moment the hitBox stops being the union. Then restore the
   durations.
2. **Prove the memory rule.** Open and close the test view 10 times. Count `TestView created` and
   `TestView destroyed` in the log. They must match. Then set `keepAliveMs: 3000` on the test
   entry, close, and reopen within 3 s: no new `created` line.
3. **Live size.** Give TestView a `TapHandler` that adds 40 to its `implicitHeight`. Each tap
   should animate the island taller until it hits `Config.island.maxH`, then content gets clipped.
4. **Spring version.** Swap to `SpringAnimation`, measure how long it takes to settle (log
   timestamps in `onWidthChanged` until it stops), and set `settle.interval` from what you measured.
5. **Hot reload test.** Open `test` with IPC, edit `TestView.qml`'s text, save. The island should
   stay open and show the new text.
6. **(Stretch) Unplug fallback.** If the monitor named in `IslandController.screen` disappears,
   nothing shows the expanded view. Make the controller `close()` when `s.screen` isn't in
   `Quickshell.screens` anymore (TASKS T6.2). // VERIFY: test with `hyprctl keyword monitor <name>,disable`

---

### Common mistakes

❌ Animating the window: `implicitWidth: surface.width` on the `PanelWindow`.
✅ The window is fixed at max size. Only the `surface` `Item` animates.

❌ `visible: island.expanded` on the window to hide it.
✅ Never toggle a `PanelWindow`'s `visible`. Hiding destroys its Wayland surface. Collapse by
switching the view to `bar`.

❌ `mask: Region { item: surface }` with `surface` nested inside other items, or a hitBox that can
be 0 × 0 at startup.
✅ A dedicated `hitBox` that is a **direct child of the window**, always sized from
`surface.targetWidth/Height + pad`.

❌ `exclusiveZone: Config.island.collapsedH` on the island window.
✅ `exclusionMode: ExclusionMode.Ignore` on the island, and a separate 1-px strip with
`mask: Region {}` that reserves the space.

❌ A view root with `anchors.fill: parent` or `width: parent.width`.
✅ The view root sets `implicitWidth/implicitHeight` from its own layout. Size flows up only.

❌ `active: isCurrent` on the view Loaders.
✅ `active: isCurrent || opacity > 0 || …`. Otherwise the outgoing view vanishes instantly
instead of fading.

❌ `visible: isCurrent` alone, to "save memory".
✅ `active` frees memory, `visible` only skips painting.

❌ `contentW: currentItem?.implicitWidth ?? 0` (plain binding).
✅ `Binding on contentW { when: currentItem !== null; …; restoreMode: Binding.RestoreNone }`, so
the size holds while the next view loads.

❌ Views assigning `IslandController.view = "test"`.
✅ Views call `IslandController.open("test")`. State is `readonly`; commands write it.

❌ `function open(view) { … }` in an `IpcHandler`.
✅ `function open(view: string): string { … }`. Untyped functions are not registered.

---

### Check yourself

1. Why is the island window always 608 × 544 px, even when it shows a 180 × 36 pill?
2. What two problems would `exclusiveZone` on the island window cause, and how does the strip
   avoid both?
3. Why must `hitBox` be a direct child of the window?
4. What happens to clicks during a **shrink** animation if the hitBox simply equals the target?
5. Why is the content pinned top-center at its final size and clipped, instead of filling the
   surface?
6. A view's Loader has `active: isCurrent`. What do you see when you switch away from it?
7. Explain, step by step, why the island collapsed to a pill between two slow views before step 7.
8. What would `restoreMode: Binding.RestoreBindingOrValue` do in the size `Binding`?
9. Why do the controller's commands return strings?
10. Two monitors: the panel is open on A, and you run `toggle controlPanel` while focused on B.
    What happens, and which line of code decides it?

<details>
<summary>Answers</summary>

1. Resizing a layer surface every frame blank-frames on Hyprland, and hiding it destroys the
   surface (D1). The window is as big as the largest view plus shadow padding. The pill is just
   an animated `Item` inside it, and the rest of the window is transparent and masked out.
2. It would reserve either the whole 544-px window or (with the expanded size) re-tile the apps
   every time the island opens. The strip is a separate 1-px window that reserves exactly
   `collapsedH + topMargin`, and the island uses `ExclusionMode.Ignore` so expansion overlays apps.
3. `Region { item }` only tracks the item's own geometry, not its parents' movement. As a direct
   child of the window, its `x/y` are window coordinates and every change is noticed.
4. The hitBox snaps to the small target immediately, so clicks on the still-visible, shrinking
   part of the surface fall through to the app below. The union (old ∪ new until `settle` fires)
   fixes that.
5. So text never reflows mid-morph. The shape animates and reveals more or less of a view that
   already has its final layout (rule 6).
6. The old view disappears instantly (its Loader deactivates at once, destroying the item), so
   there is no fade-out. Only the incoming view fades in.
7. The outgoing view faded out (120 ms) and its Loader deactivated, destroying the item. The
   `currentItem` property became `null`, the plain `contentW` binding fell back to 0, and the
   target clamped to the minimum. When the async incoming view became Ready, `publish()` set a
   new `currentItem` and the island grew again.
8. When `currentItem` became `null`, it would restore the initial value of `contentW` (the min pill
   size), giving the same collapse-then-grow bug. `RestoreNone` keeps the last value.
9. IPC prints the return value, so `qs ipc call` can report `ok` or a useful error such as
   `unknown page: controlPanel/foo`. It also makes them easy to test.
10. B opens the panel and A collapses. `toggle` only closes when `s.view === view &&
    s.screen === focusedScreen()`. The screen differs, so it calls `open()`, which sets
    `s.screen` to B, and A's `ownsExpanded` becomes false.

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications) · [Next: Chapter 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc)
