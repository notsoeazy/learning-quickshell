## Chapter 4 — Interaction & animation

### Goals

By the end of this chapter you can:

- react to clicks, hover and the scroll wheel with both `MouseArea` and the newer pointer
  handlers (`TapHandler`, `HoverHandler`, `WheelHandler`), and pick the right one;
- avoid the classic "two things fire on one click" and "my button never gets clicked" bugs
  that come from nested handlers;
- handle keys with `Keys`, `focus` and `Shortcut`, and know why a layer-shell window often gets
  no keys at all;
- animate anything with `Behavior`, `NumberAnimation`, `ColorAnimation` and `SpringAnimation`,
  choose easing curves (including custom `BezierSpline` curves), and keep durations in tokens;
- use `states`/`transitions`, `SequentialAnimation` and `ParallelAnimation` when one `Behavior`
  isn't enough;
- follow the three rules the Island Shell depends on: **fade with opacity then disable**,
  **animate the shape, not the content**, and **watch the cost of `layer.enabled`**.

Mini result: a pill that grows when you hover it and smoothly morphs its width whenever its
text changes. It's the seed of the island.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout): `qs -c learn` running, bindings, `Rectangle`/`Text`, anchors, layouts and
  **implicit size** (`implicitWidth` is what an item *wants*, `width` is what it *gets*).
- Every snippet below is a complete `~/.config/quickshell/learn/shell.qml`. Paste it, save, and
  Quickshell hot-reloads.

All snippets use the same small, transparent window at the top of the screen:

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true          // only top anchored → centered horizontally
  implicitWidth: 500
  implicitHeight: 120
  color: "transparent"
  exclusiveZone: 0           // don't push tiled windows down while we experiment

  // … content goes here …
}
```

---

### 4.1 Pointer input: `MouseArea` vs pointer handlers

QML has two generations of pointer input.

**`MouseArea`** is an *Item*. It has a size (usually `anchors.fill: parent`), sits in the z-order
like any other item, and **accepts** the events it handles. Whatever is under it gets nothing.

**Pointer handlers** (`TapHandler`, `HoverHandler`, `WheelHandler`, `DragHandler`, …) are *not*
items. You put them inside an item, and they handle events for their `parent` item's area. They
don't add an item to the scene, several of them can share an item, and many of them only
*watch* events instead of swallowing them.

Here's the same button written both ways:

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 120
  color: "transparent"; exclusiveZone: 0

  Row {
    anchors.centerIn: parent
    spacing: 12

    // 1) MouseArea version
    Rectangle {
      width: 120; height: 40; radius: 20
      color: ma.pressed ? "#3a3a3c" : ma.containsMouse ? "#2c2c2e" : "#1c1c1e"
      Text { anchors.centerIn: parent; text: "MouseArea"; color: "white" }

      MouseArea {
        id: ma
        anchors.fill: parent
        hoverEnabled: true                     // without this, containsMouse only works while pressed
        cursorShape: Qt.PointingHandCursor
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        onClicked: mouse => console.log("clicked with", mouse.button === Qt.RightButton ? "right" : "left")
      }
    }

    // 2) Pointer handler version
    Rectangle {
      width: 120; height: 40; radius: 20
      color: tap.pressed ? "#3a3a3c" : hover.hovered ? "#2c2c2e" : "#1c1c1e"
      Text { anchors.centerIn: parent; text: "Handlers"; color: "white" }

      HoverHandler { id: hover; cursorShape: Qt.PointingHandCursor }
      TapHandler {
        id: tap
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        onTapped: (eventPoint, button) => console.log("tapped with", button === Qt.RightButton ? "right" : "left")
      }
    }
  }
}
```

Both work. So which should you use?

| You want | Use | Why |
|---|---|---|
| hover state for styling (highlight, grow) | `HoverHandler` | doesn't block anything, doesn't need `hoverEnabled`, has `cursorShape` |
| a click/tap | `TapHandler` | also gives `doubleTapped`, `longPressed`, `tapCount`, `pressed` |
| scroll to change a value (volume, brightness) | `WheelHandler` | gives `angleDelta`, can filter devices and orientation |
| a full-window "click outside to close" catcher | `MouseArea` | you *want* it to be an item that swallows everything under it |
| pressed position, `pressAndHold`, dragging with `drag.target` | either | `MouseArea` is fine for these classic cases |

The Island Shell's own controls use handlers for hover and taps, and a `MouseArea` only where
something really should block input.

#### TapHandler essentials

`TapHandler` emits `tapped(eventPoint, button)` on release, as long as the pointer didn't move
past the drag threshold or stay down past the long-press threshold. It also has `singleTapped`,
`doubleTapped`, `longPressed` and a read-only `pressed`. By default it accepts only the left
button.

Its most important property is **`gesturePolicy`**:

| `gesturePolicy` | Grab | Behaviour |
|---|---|---|
| `TapHandler.DragThreshold` (default) | passive | cancelled if you drag; **does not stop other handlers/items** from also getting the event |
| `TapHandler.WithinBounds` | exclusive | cancelled if the pointer leaves the item |
| `TapHandler.ReleaseWithinBounds` | exclusive | tap counts only if released inside, like a real button |
| `TapHandler.DragWithinBounds` | exclusive | for press-drag-release menus |

The default "passive grab" means a `TapHandler` only *watches*. That's great for coexisting with
other handlers. It's also the source of the nesting bug in the next section.

#### WheelHandler essentials

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 120
  color: "transparent"; exclusiveZone: 0

  property real volume: 0.5

  Rectangle {
    anchors.centerIn: parent
    width: 220; height: 36; radius: 18
    color: "#1c1c1e"

    Rectangle {                                   // fill bar
      width: parent.width * volume; height: parent.height
      radius: parent.radius; color: "#0a84ff"
    }
    Text { anchors.centerIn: parent; color: "white"; text: Math.round(volume * 100) + " %" }

    WheelHandler {
      // default is PointerDevice.Mouse only → touchpad scrolling would be ignored!
      acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
      onWheel: event => {
        // a normal wheel "notch" is 15°, reported as angleDelta.y = 120 (1/8 degree units)
        const steps = event.angleDelta.y / 120
        volume = Math.max(0, Math.min(1, volume + steps * 0.05))
      }
    }
  }
}
```

Two things to remember. First, by default a `WheelHandler` reacts **only to a real mouse wheel**;
add `PointerDevice.TouchPad` or laptop users will scroll and nothing happens. Second, touchpads
send many small deltas instead of 120-unit notches, which is why the code divides instead of
counting events.

If you don't set `property` (and `target`), the handler doesn't change anything by itself. You
handle `onWheel` yourself, as above.

---

### 4.2 Nested handlers: the two classic bugs

#### Bug 1: the MouseArea on top eats the button

Children are drawn (and hit-tested) **in declaration order**: later siblings sit on top. A
full-size `MouseArea` declared *after* your buttons covers them.

```qml
// ❌ the card's MouseArea is declared last → it is on top → the button never gets the click
Rectangle {
  id: card
  width: 300; height: 80; color: "#1c1c1e"
  Rectangle { id: button; x: 220; y: 20; width: 60; height: 40; color: "#0a84ff"
    MouseArea { anchors.fill: parent; onClicked: console.log("button") } }
  MouseArea { anchors.fill: parent; onClicked: console.log("card") }
}
```

```qml
// ✅ declare the background catcher first (or give it z: -1); buttons come after
Rectangle {
  id: card
  width: 300; height: 80; color: "#1c1c1e"
  MouseArea { anchors.fill: parent; onClicked: console.log("card") }
  Rectangle { id: button; x: 220; y: 20; width: 60; height: 40; color: "#0a84ff"
    MouseArea { anchors.fill: parent; onClicked: console.log("button") } }
}
```

#### Bug 2: one click fires *both* the child and the parent

Now mix generations. The button uses a `TapHandler` (passive grab by default), the card uses a
`MouseArea`:

```qml
// ❌ clicking the button logs "button" AND "card"
Rectangle {
  width: 300; height: 80; color: "#1c1c1e"
  MouseArea { anchors.fill: parent; onClicked: console.log("card") }
  Rectangle { x: 220; y: 20; width: 60; height: 40; color: "#0a84ff"
    TapHandler { onTapped: console.log("button") } }
}
```

The `TapHandler` only takes a *passive* grab, so it doesn't accept the press. The press keeps
travelling to the item behind it, the card's `MouseArea` accepts it, and on release both of them
react. // VERIFY exact delivery order in Qt 6.6+; the double fire itself is the documented
consequence of the passive grab ("multiple instances can react at once").

Fixes, in order of preference:

```qml
// ✅ 1: make the button take an exclusive grab — it now behaves like a real button
TapHandler { gesturePolicy: TapHandler.ReleaseWithinBounds; onTapped: console.log("button") }

// ✅ 2: be consistent — use TapHandlers on both levels with an exclusive policy on the inner one
```

Hover is different: hover is meant to be shared. Several `HoverHandler`s on parent and child can
all report `hovered: true` at once (that's what you want for "card highlighted *and* button
highlighted"). If a handler should stop items behind it from being hovered, set
`blocking: true` (Qt 6.3+). A parent `MouseArea` with `hoverEnabled` is less predictable when a
child also has a hover-enabled `MouseArea`. // VERIFY whether the parent's `containsMouse`
stays true in Qt 6. Use `HoverHandler` for hover styling and the question goes away.

`MouseArea.propagateComposedEvents` is often suggested online for these situations. It only
affects `clicked`, `doubleClicked` and `pressAndHold`, and you must also set
`mouse.accepted = false` in the handler. It's a workaround, not a design.

---

### 4.3 Keyboard: `focus`, `Keys` and `Shortcut`

#### First: does the window get keys at all?

A `PanelWindow` is a layer-shell surface, and by default it **does not accept keyboard focus**.
No focus, no key events, no matter what your QML says. For experiments, opt in:

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 120
  color: "transparent"; exclusiveZone: 0
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.OnDemand   // or the simpler `focusable: true`

  Rectangle {
    id: box
    anchors.centerIn: parent
    width: 260; height: 44; radius: 22
    color: activeFocus ? "#0a84ff" : "#1c1c1e"
    focus: true                                    // "I want focus inside my focus scope"

    Text { anchors.centerIn: parent; color: "white"; text: box.activeFocus ? "type something" : "click me" }

    TapHandler { onTapped: box.forceActiveFocus() }

    Keys.onEscapePressed: box.focus = false
    Keys.onPressed: event => {
      if (event.key === Qt.Key_Space) {
        console.log("space!")
        event.accepted = true                      // stop it here; otherwise it bubbles to the parent
      }
    }
  }
}
```

The rules:

- `focus: true` says "I want focus". `activeFocus` (read-only) says "I actually have it right
  now". Only the item with `activeFocus` gets key events.
- Unhandled keys **bubble up** the parent chain. Set `event.accepted = true` when you've handled
  one.
- `Keys.onEscapePressed`, `Keys.onReturnPressed`, `Keys.onUpPressed` and so on are shortcuts for
  checking `event.key` yourself.
- `forceActiveFocus()` is the "give me focus now, whatever the scope" call. Use it on click or
  when a panel opens.
- Inside reusable components, wrap things in a `FocusScope` so the component's internal
  `focus: true` doesn't steal focus from the rest of the window.

The Island Shell keeps `keyboardFocus: None` almost always and switches to `OnDemand` only
while a page with a text field or Escape handling is open ([chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) and [14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc)). `OnDemand` can
keep focus away from your normal windows. That's why it isn't left on.

#### Shortcut

`Shortcut` triggers on a key sequence anywhere in the window, not only on the focused item:

```qml
Shortcut {
  sequence: "Ctrl+R"
  context: Qt.WindowShortcut          // default: fires while this window is active
  onActivated: console.log("reload-ish")
}
Shortcut { sequences: [StandardKey.Cancel]; onActivated: console.log("escape via Shortcut") }
```

It still needs the window to have keyboard focus. For truly **global** keys (pressed while
another app is focused) you use Hyprland binds or Quickshell's `GlobalShortcut` ([chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)).

---

### 4.4 `Behavior`: animate whatever the binding produces

The most useful animation tool is `Behavior on <property>`. It intercepts **every** change to
that property and animates from the current value to the new one. You keep writing ordinary
bindings and stop thinking about animation.

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 120
  color: "transparent"; exclusiveZone: 0

  Rectangle {
    id: dot
    property bool active: false
    anchors.centerIn: parent
    implicitWidth: active ? 48 : 12
    implicitHeight: 12
    radius: 6
    color: active ? "#f2f2f7" : "#8e8e93"

    Behavior on implicitWidth { NumberAnimation { duration: 150; easing.type: Easing.OutCubic } }
    Behavior on color         { ColorAnimation  { duration: 150 } }

    TapHandler { onTapped: dot.active = !dot.active }
  }
}
```

Click the dot: width and colour animate. Note there's no `from` and no `to`. Inside a `Behavior`
the animation starts from the property's current value and runs to the new value. If you click
again mid-animation, it simply retargets from wherever it is.

Compare the imperative style you'd write in other toolkits:

```qml
// ❌ imperative: every place that changes `active` must remember to start the animation
NumberAnimation { id: anim; target: dot; property: "implicitWidth"; duration: 150 }
onActiveChanged: { anim.to = active ? 48 : 12; anim.start() }

// ✅ declarative: the binding says *what*, the Behavior says *how*
implicitWidth: active ? 48 : 12
Behavior on implicitWidth { NumberAnimation { duration: 150 } }
```

#### Which animation type?

| Property type | Animation |
|---|---|
| numbers: `width`, `x`, `opacity`, `radius`, `scale` | `NumberAnimation` |
| `color` | `ColorAnimation` |
| rotation (shortest way round) | `RotationAnimation { direction: RotationAnimation.Shortest }` |
| interruptible, physical feel (the island morph) | `SpringAnimation` |
| "anything" (rarely needed) | `PropertyAnimation` |

`NumberAnimation` and `ColorAnimation` are just `PropertyAnimation`s specialised for one value
type. Use the specialised one: it documents intent and avoids interpolating the wrong type.

#### `SpringAnimation`: physics instead of a timeline

A `SpringAnimation` has **no duration**. It behaves like a spring pulling the value towards its
target. That makes it excellent for things that get retargeted while moving (hover in, hover
out, hover in again): it keeps its velocity instead of restarting a curve.

```qml
Behavior on implicitWidth {
  SpringAnimation {
    spring: 4        // stiffness: how hard it pulls (0 = disabled, the default!)
    damping: 0.3     // how quickly it settles: 0 = bounces forever, ~1 = no bounce
    epsilon: 0.25    // "close enough" threshold; default 0.01
    mass: 1.0        // heavier = slower and bouncier (default 1.0)
  }
}
```

Tuning tips:

- Start with `spring: 3–5`, `damping: 0.25–0.4` and adjust by eye.
- **`epsilon` matters for pixels.** The default `0.01` means the animation keeps running (and
  the scene keeps repainting) until it's within a hundredth of a pixel. For sizes and positions
  in pixels, `0.25` or `0.5` is invisible and stops the animation much sooner.
- `velocity` caps the maximum speed (`0` = no cap). `modulus` wraps values, e.g. `360` for angles.
- A spring overshoots. If the value is a size that drives a window mask or a layout, the overshoot
  is real. Leave room for it.

#### Easing curves

For duration-based animations, `easing.type` controls the *shape* of the motion.

| Situation | Curve |
|---|---|
| something appears, grows or moves into place | decelerate: `Easing.OutCubic`, `Easing.OutQuint`, `Easing.OutExpo` |
| something leaves or shrinks away | accelerate: `Easing.InCubic`, and make it **shorter** |
| something moves from A to B on screen | `Easing.InOutCubic` |
| playful overshoot | `Easing.OutBack` (`easing.overshoot` tunes it) |
| avoid for UI | `Easing.Linear` (looks mechanical), `OutBounce` and `OutElastic` (gimmicky) |

When the built-in curves don't feel right, write your own cubic Bézier, like a CSS
`cubic-bezier()`:

```qml
NumberAnimation {
  duration: 420
  easing.type: Easing.BezierSpline
  // [c1x, c1y, c2x, c2y, endX, endY] — groups of three points; the last point must be 1,1
  easing.bezierCurve: [0.2, 0, 0, 1, 1, 1]       // Material 3 "emphasized"-style decelerate
}
```

The list is groups of *(control1, control2, end point)*. The curve runs from `0,0` to `1,1`, so
the shortest valid list has six numbers ending in `1, 1`. CSS's `cubic-bezier(0.2, 0, 0, 1)`
becomes `[0.2, 0, 0, 1, 1, 1]`.

#### Duration tokens

Don't scatter `150`, `220` and `420` across files. Put them in one place and name them. In
[chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) they move into the `Config` singleton as `Config.motion.*`. For now, a local object
does the same job:

```qml
QtObject {
  id: motion
  readonly property int short:   150   // hovers, colour changes
  readonly property int fadeIn:  220
  readonly property int fadeOut: 120   // leaving is faster than arriving
  readonly property int morph:   420   // the island changing shape
  readonly property var emphasized: [0.2, 0, 0, 1, 1, 1]
}
// …
Behavior on opacity { NumberAnimation { duration: motion.fadeIn; easing.type: Easing.OutCubic } }
```

Now "everything feels slow" is a one-line fix.

#### The `Behavior.enabled` trick

A `Behavior` animates **every** change, including the very first one at startup and changes you
want to be instant (a monitor being plugged in, a hot reload). Turn it off with `enabled`:

```qml
Rectangle {
  id: pill
  property bool ready: false
  implicitWidth: label.implicitWidth + 28

  // skip the animation while the item is being created and laid out
  Behavior on implicitWidth { enabled: pill.ready; NumberAnimation { duration: 420 } }

  Component.onCompleted: Qt.callLater(() => pill.ready = true)   // enable after the first layout
  Text { id: label; anchors.centerIn: parent; text: "12:30" }
}
```

Without the trick, your bar would visibly "grow in" from width 0 every time Quickshell reloads.
The same `enabled:` switch can be bound to a "reduce motion" setting.

---

### 4.5 Standalone animations, groups and `states`

#### `PropertyAnimation` vs `Behavior`

A `Behavior` reacts to *changes*. A standalone animation runs when *you* tell it to, and it
sets the property directly (which **breaks any binding** on that property, [chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language)):

```qml
Rectangle {
  id: bell
  width: 32; height: 32; radius: 16; color: "#ff9f0a"
  anchors.centerIn: parent

  // a one-shot "wiggle" — something a binding can't express
  SequentialAnimation {
    id: wiggle
    RotationAnimation { target: bell; property: "rotation"; to: 15;  duration: 60 }
    RotationAnimation { target: bell; property: "rotation"; to: -15; duration: 120 }
    RotationAnimation { target: bell; property: "rotation"; to: 0;   duration: 60 }
  }
  TapHandler { onTapped: wiggle.restart() }
}
```

Use standalone animations for **events** (a wiggle, a pulse, a flash). Use `Behavior` for
**state** (hovered, active, current width).

#### Sequential and parallel

`SequentialAnimation` runs children one after another; `ParallelAnimation` runs them at the same
time. They nest. `PauseAnimation` waits, `ScriptAction` runs code, and `PropertyAction` sets a
property instantly at that point in the sequence.

```qml
SequentialAnimation {
  id: notifyPulse
  ParallelAnimation {
    NumberAnimation { target: pill; property: "scale";   to: 1.08; duration: 120; easing.type: Easing.OutCubic }
    ColorAnimation  { target: pill; property: "color";   to: "#0a84ff"; duration: 120 }
  }
  PauseAnimation { duration: 600 }
  ParallelAnimation {
    NumberAnimation { target: pill; property: "scale";   to: 1.0; duration: 220; easing.type: Easing.InOutCubic }
    ColorAnimation  { target: pill; property: "color";   to: "#1c1c1e"; duration: 220 }
  }
}
```

#### `states` and `transitions`

When **several properties change together** between named modes, `states` keep the
"what does mode X look like" in one place, and `transitions` say how to move between them:

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 160
  color: "transparent"; exclusiveZone: 0

  Rectangle {
    id: card
    property bool expanded: false
    anchors.horizontalCenter: parent.horizontalCenter
    y: 8
    width: 160; height: 36; radius: 18
    color: "#1c1c1e"
    clip: true

    Text { id: title; x: 16; anchors.verticalCenter: parent.verticalCenter; color: "white"; text: "Now playing" }
    Text { id: detail; x: 16; y: 44; opacity: 0; color: "#8e8e93"; text: "Some artist — Some song" }

    states: State {
      name: "expanded"; when: card.expanded
      PropertyChanges { card.width: 320; card.height: 96; card.radius: 26 }
      PropertyChanges { detail.opacity: 1 }
    }

    transitions: [
      Transition {
        to: "expanded"
        NumberAnimation { properties: "width,height,radius"; duration: 420
                          easing.type: Easing.BezierSpline; easing.bezierCurve: [0.2, 0, 0, 1, 1, 1] }
        SequentialAnimation {                // let the shape open first, then show the text
          PauseAnimation  { duration: 120 }
          NumberAnimation { property: "opacity"; duration: 220 }
        }
      },
      Transition {
        to: ""                               // back to the default state: hide text quickly first
        SequentialAnimation {
          NumberAnimation { property: "opacity"; duration: 120 }
          NumberAnimation { properties: "width,height,radius"; duration: 300; easing.type: Easing.InOutCubic }
        }
      }
    ]

    TapHandler { onTapped: card.expanded = !card.expanded }
  }
}
```

Notes:

- `when:` turns the state on and off from a binding. You don't set `state` by hand.
- The `PropertyChanges { card.width: 320 }` syntax (target-qualified) is the Qt 6 form. Older
  examples use `PropertyChanges { target: card; width: 320 }`, which also works.
- A transition's animations don't need `target` or `to`; they animate whatever the state change
  touched, matching by `property`/`properties`.
- Asymmetric enter/exit choreography (text out first, then shrink) is exactly what transitions are
  for. A single `Behavior` can't do it.

**When to use which:** one or two properties → `Behavior`. Several properties with distinct modes
and different choreography per direction → `states` + `transitions`.

---

### 4.6 Three rules the Island Shell depends on

#### Rule 1: fade with opacity, then disable

`opacity: 0` makes something invisible, but it is **still painted** (cheaply) and **still clickable**.
The pattern:

```qml
Item {
  id: panel
  property bool shown: false

  opacity: shown ? 1 : 0
  visible: opacity > 0          // fully faded → not rendered at all
  enabled: shown                // can't be clicked or focused while fading out

  Behavior on opacity {
    NumberAnimation { duration: panel.shown ? 220 : 120; easing.type: panel.shown ? Easing.OutCubic : Easing.InCubic }
  }
}
```

`visible: false` right away would cut the fade-out short. `visible: opacity > 0` waits until the
fade has finished. `enabled: shown` (not `opacity > 0`) stops clicks the moment hiding starts. In
[chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders) you'll add the third step: unload it with a `Loader` to free memory too.

#### Rule 2: animate the shape, not the content

When a container changes size, you have two choices:

- ❌ animate the **content's** size: every frame, layouts recompute, text re-wraps and elides,
  icons jump. It looks jittery, and when the container's size is *derived from* the content you
  can create binding loops.
- ✅ let the content **snap** to its final size, and animate only the **background shape** around
  it, with `clip: true` hiding what doesn't fit yet.

```qml
// ✅ the surface animates; the content (row) is laid out once at its final size
Rectangle {
  id: surface
  implicitWidth:  row.implicitWidth + 28          // target follows content instantly…
  implicitHeight: 36
  radius: height / 2
  clip: true
  Behavior on implicitWidth { NumberAnimation { duration: 420; easing.type: Easing.OutCubic } }  // …the shape catches up

  Row { id: row; anchors.centerIn: parent; spacing: 8 /* … */ }
}

// ❌ a Behavior on the content's own width, which the surface then follows
Row { id: row; Behavior on width { NumberAnimation {} } }
```

This is the core of the morphing island in [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island). Views report their implicit size
instantly. Only the island surface animates.

#### Rule 3: know what `layer.enabled` costs

`layer.enabled: true` renders an item and its children into an offscreen texture (needed for
`layer.effect` shaders such as shadows and blur, and sometimes for smooth opacity on complex
groups). It costs GPU memory, and **resizing a layered item reallocates its texture**. Animating
`width`/`height` of a large layered item means a new buffer every frame.

```qml
// ❌ big layered surface whose size animates
Rectangle { layer.enabled: true; Behavior on width { NumberAnimation {} } }

// ✅ layer only what needs an effect, at a fixed size, or switch it on only while needed
Item { layer.enabled: root.needsEffect /* not always-on */ }
```

Other cheap wins: prefer animating `opacity`, `scale`, `x`/`y` (no relayout) over `width`/`height`
when you can. Keep `SpringAnimation.epsilon` reasonable, and don't leave infinite animations
running on hidden items (`running: visible`).

---

### 4.7 Mini result: the hover pill

Put it together. The pill grows when hovered, squishes slightly when pressed, and morphs its width
every time the text changes. The text snaps; only the shape animates (Rule 2).

```qml
// ~/.config/quickshell/learn/shell.qml
import QtQuick
import Quickshell

PanelWindow {
  id: win
  anchors.top: true
  implicitWidth: 600
  implicitHeight: 90
  color: "transparent"
  exclusiveZone: 0

  QtObject {
    id: motion
    readonly property int short: 150
    readonly property int morph: 420
    readonly property var emphasized: [0.2, 0, 0, 1, 1, 1]
  }

  readonly property var messages: ["12:30", "Wi-Fi connected", "Volume 40 %", "Do not disturb is on", "Hi"]
  property int messageIndex: 0

  Timer {
    interval: 2500; running: true; repeat: true
    onTriggered: win.messageIndex = (win.messageIndex + 1) % win.messages.length
  }

  Rectangle {
    id: pill
    property bool ready: false
    readonly property int padH: 14

    anchors.horizontalCenter: parent.horizontalCenter
    y: 6

    // the TARGET size follows content + hover instantly…
    implicitWidth:  label.implicitWidth + 2 * padH + (hover.hovered ? 24 : 0)
    implicitHeight: hover.hovered ? 44 : 36
    radius: height / 2
    color: hover.hovered ? "#f01c1c1e" : "#e6141416"
    scale: tap.pressed ? 0.96 : 1
    clip: true

    // …and the shape catches up
    Behavior on implicitWidth {
      enabled: pill.ready
      NumberAnimation { duration: motion.morph; easing.type: Easing.BezierSpline; easing.bezierCurve: motion.emphasized }
    }
    Behavior on implicitHeight {
      enabled: pill.ready
      SpringAnimation { spring: 4; damping: 0.35; epsilon: 0.25 }
    }
    Behavior on color { ColorAnimation { duration: motion.short } }
    Behavior on scale { NumberAnimation { duration: motion.short; easing.type: Easing.OutCubic } }

    Text {
      id: label
      anchors.centerIn: parent
      text: win.messages[win.messageIndex]
      color: "#f2f2f7"
      font.pixelSize: 13
    }

    HoverHandler { id: hover; cursorShape: Qt.PointingHandCursor }
    TapHandler {
      id: tap
      gesturePolicy: TapHandler.ReleaseWithinBounds
      onTapped: win.messageIndex = (win.messageIndex + 1) % win.messages.length
    }

    Component.onCompleted: Qt.callLater(() => pill.ready = true)
  }
}
```

Watch it for a minute. Short-to-long changes open smoothly with the decelerating curve. Hovering
uses a spring, so moving the mouse in and out quickly never "restarts" the motion. Because of
`clip: true`, a longer text is briefly cut off at the edges while the pill opens. That's the
trade-off of Rule 2, and in [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) a cross-fade hides it.

---

### Try it

1. Replace the width `NumberAnimation` with a `SpringAnimation` and compare. Which feels better
   for text changes? Which for hover?
2. Add a cross-fade to the label: when `text` changes, quickly fade it out and back in. (Hint: a
   `SequentialAnimation` with `NumberAnimation` on `opacity`, a `PropertyAction` on `text` in the
   middle, and a separate `displayText` property instead of binding `text` directly.)
3. Add a `WheelHandler` to the pill that cycles messages forward and backward. Make it work on a
   touchpad.
4. Make the pill react to the keyboard: with `focusable: true` on the window, `Keys.onRightPressed`
   and `Keys.onLeftPressed` change the message.
5. Add a `states`-based "alert" mode (red colour, bigger height, bold text) toggled by a long press
   (`TapHandler.onLongPressed`).

---

### Common mistakes

❌ `MouseArea { anchors.fill: parent }` declared after the buttons, so the buttons never get clicks.
✅ Declare the catcher first or set `z: -1`. Use `HoverHandler` when you only need hover.

❌ A `TapHandler` button inside a `MouseArea` card, so one click fires both.
✅ `gesturePolicy: TapHandler.ReleaseWithinBounds` on the inner handler, or use handlers on both levels.

❌ `MouseArea { onEntered: … }` never fires.
✅ Set `hoverEnabled: true`, or use `HoverHandler`, which hovers without it.

❌ `WheelHandler` "doesn't work" on a laptop.
✅ `acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad`.

❌ `Keys.onPressed` never fires in a `PanelWindow`.
✅ The window needs keyboard focus (`focusable: true` / `WlrLayershell.keyboardFocus`) and the item
needs `activeFocus` (`forceActiveFocus()`).

❌ `SpringAnimation {}` with no `spring` value: nothing animates.
✅ The default `spring` is `0` (disabled). Set `spring` and `damping`, and an `epsilon` around `0.25` for pixels.

❌ Starting `NumberAnimation`s by hand in `onXChanged` to follow state.
✅ `Behavior on x { … }` and a binding.

❌ `visible: shown` with a fade-out, so the item vanishes instantly.
✅ `opacity: shown ? 1 : 0; visible: opacity > 0; enabled: shown`.

❌ The bar animates from width 0 on every reload.
✅ `Behavior on implicitWidth { enabled: ready … }` and set `ready` after the first layout.

❌ `easing.bezierCurve: [0.2, 0, 0, 1]` (CSS-style, 4 numbers).
✅ Add the end point: `[0.2, 0, 0, 1, 1, 1]`.

---

### Check yourself

1. You have a card with a `MouseArea` and a close button inside it using a default `TapHandler`.
   Clicking the close button also opens the card. Why, and what's the smallest fix?
2. What's the difference between `focus` and `activeFocus`?
3. Why does a `Behavior` not need `from` and `to`?
4. Your hover spring keeps the GPU busy long after the pill looks still. Which property do you tune?
5. When should you reach for `states`/`transitions` instead of `Behavior`?
6. Why does the island animate its surface instead of the view inside it?

<details>
<summary>Answers</summary>

1. The default `gesturePolicy` (`DragThreshold`) takes only a passive grab, so the press also
   reaches the card's `MouseArea`, and both react. Set
   `gesturePolicy: TapHandler.ReleaseWithinBounds` (exclusive grab) on the button's handler.
2. `focus` is a request ("I want focus within my focus scope"). `activeFocus` is read-only and
   true only for the item that actually receives key events right now.
3. In a `Behavior`, `from` is the property's current value when the change happens, and `to` is the
   new value. That's also why it retargets smoothly mid-animation.
4. `epsilon`. The default `0.01` keeps it running until it's within 0.01 px. Use about `0.25`–`0.5`.
5. When several properties change together between named modes, especially if entering and leaving
   need different choreography (fade text out first, then shrink).
6. Animating the content forces relayout every frame (jitter, eliding, possible binding loops).
   Content snaps to its final size, and the clipped surface animates around it.

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout) · [Next: Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)
