## Chapter 6 — Windows on Wayland

### Goals

By the end of this chapter you will be able to:

- explain what a **layer-shell surface** is and how it differs from a normal app window;
- use `ShellRoot`, `Scope` and `PanelWindow` to put a window on a screen edge;
- control size, margins and **exclusive zones** (the space a bar reserves from tiled windows);
- make a window **transparent** and **click-through** with `mask` + `Region`;
- choose the layer, namespace and keyboard focus with the `WlrLayershell` attached object;
- create one window **per monitor** with `Variants`;
- open popups (`PopupWindow`), normal windows (`FloatingWindow`) and load windows on demand
  (`LazyLoader`);
- inspect your windows with `hyprctl layers` and blur them with a Hyprland `layerrule`.

**Mini-result:** a transparent top bar on every monitor, where only the pill in the middle
takes clicks and everything else passes through to the apps below.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders): you can write items, layouts, bindings, `Behavior`s, components and `Loader`s.
- A running Hyprland session and `qs -c learn` in a terminal ([Chapter 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)).
- All Quickshell names here were checked against the v0.3.2 headers in
  `src/window/*.hpp`, `src/wayland/wlr_layershell/wlr_layershell.hpp` and `src/core/*.hpp`.

---

### 6.1 Layer shell in one minute

On Wayland a normal app gets an **xdg-toplevel** window. The compositor decides where it goes:
Hyprland tiles it, gives it a border and lets you move it between workspaces.

Bars, docks, wallpapers and lock screens need something else. They want to say "stick me to the
top edge of monitor DP-1, above all windows, and don't let tiled windows cover me". The
**wlr-layer-shell** protocol provides this. A layer surface has:

| Concept | Meaning |
|---|---|
| **layer** | `Background` < `Bottom` < (normal windows) < `Top` < `Overlay` |
| **anchors** | which screen edges it is glued to |
| **margins** | gap between the surface and the anchored edges |
| **exclusive zone** | how many pixels tiled windows must keep clear of that edge |
| **keyboard interactivity** | whether it may take keyboard focus |
| **namespace** | a name the compositor shows in `hyprctl layers` and matches in rules |

Quickshell wraps all of this in one type, `PanelWindow`. You almost never touch the protocol
directly.

```text
┌──────────────────── Overlay   (screenshot selector, OSD over fullscreen)
├──────────────────── Top       (bars, the island)               ← default
├──────────────────── normal app windows
├──────────────────── Bottom    (desktop widgets)
└──────────────────── Background (wallpaper)
```

---

### 6.2 `ShellRoot` and `Scope`

Your `shell.qml` needs one root object. Quickshell gives you two non-visual choices.

```qml
// shell.qml
import QtQuick
import Quickshell

ShellRoot {
  // settings is a grouped property (QuickshellSettings)
  settings.watchFiles: true          // hot reload on save (default true)

  PanelWindow { /* … */ }
  PanelWindow { /* … */ }
}
```

- **`ShellRoot`** is the optional root. Its only own property is `settings`
  (`watchFiles`, `workingDirectory`). It also acts as a reload scope.
- **`Scope`** is a non-visual container that groups objects. It propagates hot reload to its
  children, "equivalent to setting `reloadableId` for all children" (from the header). The header
  also warns that it **does not work for visible Items**. Use it to group windows and other
  non-visual objects, not rectangles.

```qml
// A file that groups the bar's windows: Bar.qml
import QtQuick
import Quickshell

Scope {
  PanelWindow { /* top bar */ }
  PanelWindow { /* bottom dock */ }
}
```

Why not a `Rectangle` or `Item` as the root? Items must live inside a window. At the root
there is no window yet; windows *are* the things you create.

---

### 6.3 `PanelWindow`: anchors and size

```qml
// shell.qml — a 40-px bar across the top
import QtQuick
import Quickshell

ShellRoot {
  PanelWindow {
    anchors { top: true; left: true; right: true }
    implicitHeight: 40

    Text { anchors.centerIn: parent; text: "Hello, layer shell" }
  }
}
```

Rules from the header `///` comments:

- **All anchors default to false**, "to avoid blocking the entire screen due to a
  misconfiguration". With no anchors the compositor centres the surface.
- **Two opposite anchors force the size.** `left` + `right` means width = screen width, so you
  only set `implicitHeight`. All four anchors means full screen.
- Set **`implicitWidth` / `implicitHeight`**, not `width`/`height`. Setting `width`/`height` on a
  window is deprecated; they now report the *actual* size.

```qml
// A small box glued to the top-right corner, 8 px from both edges
PanelWindow {
  anchors { top: true; right: true }
  margins { top: 8; right: 8 }        // only applies to anchored edges
  implicitWidth: 220
  implicitHeight: 60
}
```

`margins.left` on that window would do nothing, because `left` isn't anchored.

Size flows from content exactly like in [Chapter 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout):

```qml
PanelWindow {
  anchors.top: true
  implicitWidth: row.implicitWidth + 24
  implicitHeight: row.implicitHeight + 12

  Row { id: row; anchors.centerIn: parent; spacing: 8
        Text { text: "A" } Text { text: "B" } }
}
```

> Resizing an existing surface costs a configure round-trip and a new buffer, so don't animate
> the **window** size every frame. The Island Shell keeps the window fixed and animates a
> rectangle inside it ([Chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)).

---

### 6.4 Exclusive zones and `exclusionMode`

The exclusive zone is how many pixels tiled windows must leave free along your anchored edge.

| `exclusionMode` | Meaning |
|---|---|
| `ExclusionMode.Auto` (default) | Quickshell computes the zone from the window size and margins |
| `ExclusionMode.Normal` | use the number in `exclusiveZone`; respect other panels' zones |
| `ExclusionMode.Ignore` | ignore other panels' zones and reserve nothing |

```qml
// ✅ a normal bar: Auto reserves height + top margin
PanelWindow {
  anchors { top: true; left: true; right: true }
  margins.top: 6
  implicitHeight: 36
  // exclusionMode: ExclusionMode.Auto (implicit)
}

// ✅ reserve less than the window is tall (room for a shadow that may overlap apps)
PanelWindow {
  anchors { top: true; left: true; right: true }
  implicitHeight: 60
  exclusiveZone: 40                    // setting this switches the mode to Normal
}

// ✅ an overlay that must not push windows around, and sits flush at the edge
PanelWindow {
  anchors { top: true; left: true; right: true; bottom: true }
  exclusionMode: ExclusionMode.Ignore
  color: "#66000000"
}
```

From the header: *"Setting this property sets `exclusionMode` to `ExclusionMode.Normal`"* and
*"Either 1 or 3 anchors are required for the zone to take effect."* An edge needs to be
unambiguous: top+left+right says "top edge"; four anchors say nothing about an edge.

`Ignore` matters for a second reason: in `Normal`/`Auto` your window itself is pushed away from
**other** panels' zones. A full-screen overlay with `Auto` would start *below* your bar.

---

### 6.5 Transparency: the white-window gotcha

A window's `color` defaults to **white**. For a floating pill you want the window to be
invisible and only your rectangle to show.

```qml
// ✅ transparent from the start
PanelWindow {
  anchors { top: true; left: true; right: true }
  implicitHeight: 48
  color: "transparent"

  Rectangle {
    anchors.centerIn: parent
    width: 200; height: 32; radius: 16
    color: "#e6141416"
  }
}
```

The header warns: *"If the window color is opaque before it is made visible, it will not be able
to become transparent later unless `surfaceFormat.opaque` is false."* When the color is opaque at
creation, Quickshell asks for an opaque surface (cheaper: the compositor skips blending), and
the surface format can't change after creation.

```qml
// ❌ starts white; binding later to transparent won't work
PanelWindow { color: ready ? "transparent" : "white" }

// ✅ if you really need to start opaque and fade later, request alpha up front
PanelWindow {
  surfaceFormat.opaque: false
  color: ready ? "transparent" : "black"
}
```

Rule of thumb: put `color: "transparent"` on every shell window unless it really is a solid
rectangle.

---

### 6.6 `WlrLayershell`: layer, namespace, keyboard focus

`PanelWindow` is platform-neutral. The layer-shell-specific knobs live on an **attached object**
from `Quickshell.Wayland`:

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland

PanelWindow {
  anchors { top: true; left: true; right: true }
  implicitHeight: 40
  color: "transparent"

  WlrLayershell.layer: WlrLayer.Top                    // Background | Bottom | Top | Overlay
  WlrLayershell.namespace: "learn-bar"                 // fixed once the window is connected
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.None   // None | Exclusive | OnDemand
}
```

| Property | Default | Notes |
|---|---|---|
| `layer` | `WlrLayer.Top` | `Top` is under fullscreen apps; `Overlay` is above them |
| `namespace` | (Quickshell's default) | **can't be set after the window is connected**; make it a constant |
| `keyboardFocus` | `WlrKeyboardFocus.None` | see below |

Keyboard focus modes, from the header:

- **`None`**: no keyboard input. Right for bars and anything you only click.
- **`Exclusive`**: takes the whole keyboard and locks other windows out. Right for a launcher or
  a panel where `Escape` must work the instant it opens. The header shouts: you **cannot** use
  this to build a secure lock screen; use `WlSessionLock`.
- **`OnDemand`**: focus when the user clicks it, like a normal window. The header warns that on
  some systems it "may cause the shell window to retain focus over another window unexpectedly".

```qml
// A launcher that grabs the keyboard only while open
PanelWindow {
  id: launcher
  property bool open: false
  WlrLayershell.keyboardFocus: open ? WlrKeyboardFocus.Exclusive : WlrKeyboardFocus.None

  TextInput { id: search; focus: true; Keys.onEscapePressed: launcher.open = false }
}
```

`PanelWindow` also has two portable shortcuts that map onto these: `aboveWindows` (default true,
maps to the layer) and `focusable` (default false, maps to `keyboardFocus`). Use the attached
object when you need a specific value; don't set both.

---

### 6.7 Click-through with `mask` and `Region`

A transparent window still **eats every click** inside its rectangle. If your bar is a 48-px strip
across the top, you can't click the browser tab bar underneath the empty parts. The fix is the
window's **input mask**: only the region in `mask` receives input; everything else passes through.

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors { top: true; left: true; right: true }
  implicitHeight: 48
  color: "transparent"

  mask: Region { item: pill }          // only the pill is clickable

  Rectangle {
    id: pill
    anchors.horizontalCenter: parent.horizontalCenter
    y: 6
    width: 220; height: 32; radius: 16
    color: "#e6141416"
    TapHandler { onTapped: console.log("pill clicked") }
  }
}
```

`Region` (from `src/core/region.hpp`):

| Property | Meaning |
|---|---|
| `item` | follow this Item's geometry; **overrides** `x`/`y`/`width`/`height` |
| `x`, `y`, `width`, `height` | a fixed rectangle (window coordinates) |
| `shape` | `RegionShape.Rect` (default) or `RegionShape.Ellipse` |
| `radius` + `topLeftRadius`… | rounded corners (Rect only; new in 0.3) |
| `intersection` | how it combines with its parent: `Combine` (default), `Subtract`, `Intersect`, `Xor` |
| `regions` (default children) | nested regions applied on top |
| signal `changed()` | emit it yourself if the region doesn't update automatically |

Combining regions:

```qml
// Two clickable areas: the pill and a corner button
mask: Region {
  item: pill
  Region { item: cornerButton }                  // Combine = union
}

// Invert: everything clickable EXCEPT the hole
mask: Region { item: hole; intersection: Intersection.Xor }

// A square with a cut-out (example from the header)
mask: Region {
  width: 100; height: 100
  Region { x: 50; y: 50; width: 50; height: 50; intersection: Intersection.Subtract }
}
```

#### The empty-mask trap

Look at what Quickshell does in `proxywindow.cpp`:

```cpp
this->window->setFlag(Qt::WindowTransparentForInput, this->mMask != nullptr && mask.isEmpty());
```

So: **no mask** (`null`) = the whole window takes input. **A mask whose area is empty** (for
example `item` is 0×0, or invisible while it has no size yet) = the window takes **no input at
all**. Every click goes through. This is the classic "my island isn't clickable" bug: the mask item
starts at width 0 before its content loads.

```qml
// ❌ hitBox is 0×0 until the Loader finishes → window is fully click-through
Item { id: hitBox; width: loader.item?.width ?? 0; height: loader.item?.height ?? 0 }

// ✅ never let the mask collapse
Item { id: hitBox; width: Math.max(1, loader.item?.width ?? 200); height: Math.max(1, loader.item?.height ?? 36) }
```

Sometimes you *want* a fully click-through window (a "recording" border, a visual-only OSD).
Then an empty mask is exactly right: `mask: Region {}`.

---

### 6.8 One window per monitor: `Variants`

`PanelWindow` has a `screen` property. Leave it unset and you get one window on one monitor
(whichever the compositor picks). To get one per monitor, create copies with **`Variants`**:

```qml
// shell.qml
import QtQuick
import Quickshell

ShellRoot {
  Variants {
    model: Quickshell.screens            // updates when monitors are plugged in or out

    PanelWindow {
      required property var modelData   // Variants fills this with one ShellScreen
      screen: modelData

      anchors { top: true; left: true; right: true }
      implicitHeight: 32
      Text { anchors.centerIn: parent; text: modelData.name }   // "DP-1", "eDP-1", …
    }
  }
}
```

How it works:

- `Variants` is like `Repeater` ([Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)), but for **non-Item** objects such as windows. Its
  default property is `delegate`, so the `PanelWindow` inside *is* the delegate.
- For each value in `model`, it creates one delegate and sets its **`modelData`**. When a value
  disappears (you unplug a monitor), that instance is destroyed. `instances` lists the live ones.
- It is also a reload scope: each copy matches up with its old self after hot reload.
- `ShellScreen` has `name`, `model`, `serialNumber`, `x`, `y`, `width`, `height`,
  `devicePixelRatio` and more.

Two gotchas:

```qml
// ❌ the docs' code samples still say `variants:` — that property doesn't exist anymore
Variants { variants: Quickshell.screens; … }

// ✅ the real property is `model`
Variants { model: Quickshell.screens; … }
```

```qml
// ❌ no modelData declared → nothing to receive the screen; every window lands on one monitor
Variants { model: Quickshell.screens; PanelWindow { screen: modelData } }

// ✅ declare it (required is best: a typo becomes a loud error)
Variants { model: Quickshell.screens; PanelWindow { required property var modelData; screen: modelData } }
```

If your delegate has several windows, wrap them in a `Scope`:

```qml
Variants {
  model: Quickshell.screens
  Scope {
    id: perScreen
    required property var modelData
    PanelWindow { screen: perScreen.modelData; anchors.top: true;    implicitHeight: 32 }
    PanelWindow { screen: perScreen.modelData; anchors.bottom: true; implicitHeight: 48 }
  }
}
```

Only show the bar on some monitors with a filtered model:

```qml
Variants {
  model: Quickshell.screens.filter(s => s.name !== "HDMI-A-1")
  PanelWindow { required property var modelData; screen: modelData /* … */ }
}
```

---

### 6.9 Showing and hiding: `visible` is expensive

Every window has `visible` (default true). It is tempting to toggle a bar with
`visible: State.barVisible`. Read what the source does: `PanelWindow` and `PopupWindow` override
`deleteOnInvisible()` to return true. **Setting `visible: false` destroys the Wayland surface and
its `QQuickWindow`**, and showing it again creates a new one. The QML objects stay in memory,
so you pay the surface cost without saving the memory.

| You want | Do this |
|---|---|
| hide something briefly (a pill fading out) | animate `opacity` of an item inside a window that stays mapped |
| make the hidden area not catch clicks | shrink or remove it from the `mask` |
| free the memory of a rarely-used window | wrap it in a `LazyLoader` and toggle `active` (6.12) |
| really hide a bar for a while | `visible: false` is fine for something toggled rarely; never per-frame or per-hover |

```qml
// ✅ the window stays; the content fades and stops catching clicks
PanelWindow {
  color: "transparent"
  mask: Region { item: State.barVisible ? pill : null }   // null item → empty → click-through
  Rectangle {
    id: pill
    opacity: State.barVisible ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: 150 } }
  }
}
```

---

### 6.10 `PopupWindow`

A popup is a window **positioned relative to another window or item**, like a tooltip or a
calendar dropping out of the clock. It is the xdg-popup protocol underneath, so the compositor
keeps it attached and on screen.

```qml
import QtQuick
import Quickshell

PanelWindow {
  id: bar
  anchors { top: true; left: true; right: true }
  implicitHeight: 40
  color: "transparent"

  Rectangle {
    id: clock
    anchors.centerIn: parent
    width: 120; height: 32; radius: 16; color: "#222"
    Text { anchors.centerIn: parent; text: "12:30"; color: "white" }
    TapHandler { onTapped: calendar.visible = !calendar.visible }
  }

  PopupWindow {
    id: calendar
    anchor.item: clock                   // attach to the clock pill
    anchor.edges: Edges.Bottom           // anchor point: bottom centre of the pill
    anchor.gravity: Edges.Bottom         // grow downwards from there
    anchor.margins.top: 8
    anchor.adjustment: PopupAdjustment.Slide | PopupAdjustment.Flip
    grabFocus: true                      // dismiss on outside click (0.3+)

    implicitWidth: 260
    implicitHeight: 200
    color: "transparent"
    Rectangle { anchors.fill: parent; radius: 14; color: "#e6141416" }
  }
}
```

Key facts (from `popupwindow.hpp` and `popupanchor.hpp`):

- `visible` **defaults to false** for popups, and the popup isn't shown until its anchor is
  valid.
- `anchor.window` *or* `anchor.item` (setting one unsets the other). With `item`, the anchor
  rect defaults to the item's geometry, computed **when the popup opens**; call
  `anchor.updateAnchor()` if the item moved.
- `anchor.rect.{x,y,width,height}` picks a rectangle in window coordinates instead.
- `anchor.edges` (default `Top | Left`) and `anchor.gravity` (default `Bottom | Right`) can't
  contain opposing edges.
- `anchor.adjustment` decides what happens near the screen edge: `Flip`, `Slide`, `Resize`
  (applied in that order), or `All`.
- `grabFocus: true` closes the popup (sets `visible` false) on an outside click. Changes only
  apply the next time it opens. On Hyprland, `HyprlandFocusGrab` ([Chapter 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service)) can detect outside
  clicks *without* closing.
- `parentWindow`, `relativeX` and `relativeY` are **deprecated**. The `LazyLoader` example in the
  docs still uses them; use `anchor.*`.

---

### 6.11 `FloatingWindow`

A `FloatingWindow` is an ordinary app window (xdg-toplevel): Hyprland tiles or floats it,
draws borders, and puts it on a workspace. Handy for a settings app or a debug viewer.

```qml
import QtQuick
import Quickshell

FloatingWindow {
  title: "Learn — debug"                // window title (match it in windowrules)
  implicitWidth: 400
  implicitHeight: 300
  minimumSize: Qt.size(300, 200)
  color: "#1c1c1e"

  Text { anchors.centerIn: parent; color: "white"; text: "I'm a normal window" }
}
```

It also has `maximumSize`, `minimized`, `maximized`, `fullscreen`, `parentWindow` (fixed once
visible), and `startSystemMove()` / `startSystemResize(edges)` for custom title bars (call them
during a press). Unlike panels, a `FloatingWindow` really just **hides** when `visible` is false.

---

### 6.12 `LazyLoader`: windows only when needed

`Loader` ([Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)) only loads **Items**. Windows aren't Items, so Quickshell provides
`LazyLoader`. Its default property is `component`, so you nest the window inside.

```qml
import QtQuick
import Quickshell

ShellRoot {
  LazyLoader {
    id: settingsLoader
    active: false                        // nothing exists yet

    FloatingWindow {
      title: "Settings"
      implicitWidth: 400; implicitHeight: 300
      onClosed: settingsLoader.active = false     // free it when the user closes it
    }
  }
}
```

Three switches, from `lazyloader.hpp`:

| Property | Set to `true` | Set to `false` |
|---|---|---|
| `active` | load **now**, blocking the UI until done | destroy the item |
| `activeAsync` | start loading in the gaps between frames | same as `active = false` |
| `loading` | start loading in the background (no effect if loaded) | — |

And `item` is the loaded object (or `null`). The header warns: *reading `item` while it is
still loading blocks, exactly like setting `active: true`.* Wait for `activeChanged` instead.

```qml
LazyLoader {
  id: heavy
  activeAsync: State.panelOpen           // load without a frame drop
  onActiveChanged: if (active) console.log("ready:", item)
  PanelWindow { /* big, rarely used */ }
}
```

#### The `Variants` gotcha

`Variants` **doesn't support asynchronous loading**. A `LazyLoader` around a `Variants` therefore
blocks the UI exactly as if the loader weren't there. Be honest about it and use `active`:

```qml
// ❌ looks async, isn't
LazyLoader { activeAsync: open; Variants { model: Quickshell.screens; PanelWindow { … } } }

// ✅ say what really happens
LazyLoader { active: open; Variants { model: Quickshell.screens; PanelWindow { … } } }
```

The capture overlay in [Chapter 15](Chapter-15-Capture-wallpaper-debugging-and-performance.md#chapter-15--capture-wallpaper-debugging--performance) uses exactly this: one overlay per monitor, created when you
press Print, destroyed after. Also note that during **hot reload** all lazy loaders load
synchronously so windows can be reused.

---

### 6.13 Inspecting and styling from Hyprland

```bash
hyprctl layers
```

prints every layer surface per monitor, grouped by layer, with its **namespace**, geometry and
pid. Use it to check that your bar exists once per monitor, sits in the expected layer, and that
destroyed overlays are really gone.

Because you set a namespace, Hyprland can apply **layer rules** to it. Blur behind a translucent
bar:

```ini
# hyprland.conf — Hyprland 0.53+ rule syntax                         // VERIFY for your version
layerrule = blur on, match:namespace learn-bar
layerrule = ignore_alpha 0.2, match:namespace learn-bar   # don't blur fully transparent pixels

# the same as a block
layerrule {
    name = learn-bar-blur
    match:namespace = learn-bar
    blur = on
    ignore_alpha = 0.2
}

# older Hyprland (before the rule rework)
# layerrule = blur, learn-bar
# layerrule = ignorealpha 0.2, learn-bar
```

`ignore_alpha` matters for our design: the window is mostly fully transparent, and without it
Hyprland would blur the whole 48-px strip, not just the pill. Other useful rules are `no_anim`
(skip the compositor's open/close animation for OSDs) and `xray`.

---

### Try it — a transparent, click-through bar on every monitor

Create `~/.config/quickshell/learn/shell.qml`:

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland

ShellRoot {
  Variants {
    model: Quickshell.screens

    PanelWindow {
      id: bar
      required property var modelData
      screen: modelData

      anchors { top: true; left: true; right: true }
      implicitHeight: 48                       // room for the pill + a shadow later
      color: "transparent"                     // from creation!
      exclusiveZone: 40                        // tiled windows start 40 px down (mode → Normal)

      WlrLayershell.namespace: "learn-bar"
      WlrLayershell.layer: WlrLayer.Top
      WlrLayershell.keyboardFocus: WlrKeyboardFocus.None

      mask: Region { item: pill }              // only the pill takes clicks

      Rectangle {
        id: pill
        anchors.horizontalCenter: parent.horizontalCenter
        y: 6
        implicitWidth: label.implicitWidth + 28
        implicitHeight: 32
        radius: height / 2
        color: hover.hovered ? "#f01c1c1e" : "#e6141416"
        Behavior on implicitWidth { NumberAnimation { duration: 150; easing.type: Easing.OutCubic } }

        Text {
          id: label
          anchors.centerIn: parent
          color: "#f2f2f7"
          text: bar.modelData.name + (tap.tapCount > 0 ? " · " + tap.tapCount : "")
        }
        HoverHandler { id: hover }
        TapHandler { id: tap }
      }
    }
  }
}
```

Check:

1. One pill per monitor, each showing its output name (`hyprctl monitors` to compare).
2. Click the empty area left of the pill on top of a browser: the browser gets the click.
3. Tiled windows start 40 px from the top. Change `exclusiveZone` to `0` and watch them move up.
4. `hyprctl layers` shows one `learn-bar` per monitor in the top layer.
5. Add the blur `layerrule` and give the pill a more transparent colour (`"#80141416"`).

**Stretch:** add a `PopupWindow` anchored under the pill that shows `bar.modelData.width` ×
`height` and closes on an outside click (`grabFocus`).

---

### Common mistakes

| ❌ | ✅ |
|---|---|
| `color` left at default → a white strip covers the screen top | `color: "transparent"` on every shell window |
| `color: cond ? "transparent" : "white"` starting opaque | start transparent, or set `surfaceFormat.opaque: false` |
| No `mask` → the empty parts of the bar swallow clicks | `mask: Region { item: pill }` |
| Mask item 0×0 while loading → window not clickable at all | keep the mask item ≥ 1×1, or make the empty state deliberate |
| `Variants { variants: … }` copied from old docs | `Variants { model: Quickshell.screens }` |
| Forgetting `required property var modelData` | declare it and bind `screen: modelData` |
| `exclusiveZone` with 4 anchors (no effect) | 1 or 3 anchors; overlays use `ExclusionMode.Ignore` |
| Full-screen overlay without `Ignore` starts below the bar | `exclusionMode: ExclusionMode.Ignore` |
| `visible: hovered` on a `PanelWindow` | keep the window, fade an item, adjust the mask |
| Changing `WlrLayershell.namespace` at runtime | constant string per window type |
| `keyboardFocus: Exclusive` on a bar permanently | `None`, switching to `Exclusive` only while typing is needed |
| `width: 300` on a window | `implicitWidth: 300` |
| `activeAsync` around `Variants` expecting no stutter | `Variants` is synchronous; use `active` |
| `PopupWindow { parentWindow: bar; relativeX: … }` | `anchor.window` / `anchor.item` + `anchor.rect` |

---

### Check yourself

1. Which layer would you use for a wallpaper, a bar and a screenshot selector?
   <details><summary>Answer</summary>Wallpaper: <code>WlrLayer.Background</code>. Bar: <code>WlrLayer.Top</code> (the default). Screenshot selector: <code>WlrLayer.Overlay</code>, so it also covers fullscreen apps.</details>

2. A window has `anchors { top: true; left: true; right: true }` and `implicitWidth: 300`. How wide is it?
   <details><summary>Answer</summary>As wide as the screen. Opposite anchors (left + right) force the width to the screen width; <code>implicitWidth</code> is ignored in that direction.</details>

3. You set `exclusiveZone: 30`. What is `exclusionMode` now, and when does the zone take effect?
   <details><summary>Answer</summary><code>ExclusionMode.Normal</code>: setting <code>exclusiveZone</code> switches it. The zone only takes effect with 1 or 3 anchors.</details>

4. Your bar starts with `color: "black"` and later binds to `"transparent"`, but stays black. Why, and what are the two fixes?
   <details><summary>Answer</summary>An opaque colour at creation requests an opaque surface, and the surface format can't change later. Fix: start with <code>"transparent"</code>, or set <code>surfaceFormat.opaque: false</code> up front.</details>

5. What's the difference between `mask: null` and `mask: Region {}`?
   <details><summary>Answer</summary><code>null</code> (the default): the whole window takes input. An empty region: the window takes no input at all; every click passes through (Quickshell sets <code>WindowTransparentForInput</code>).</details>

6. Why is toggling `visible` on a `PanelWindow` from a hover handler a bad idea?
   <details><summary>Answer</summary>For panels and popups, <code>visible: false</code> destroys the Wayland surface and its QQuickWindow; showing it creates new ones. It's slow, and the QML objects aren't freed anyway. Fade an item inside and shrink the mask instead.</details>

7. Write the minimal `Variants` that puts a `PanelWindow` on every monitor.
   <details><summary>Answer</summary><pre>Variants {
  model: Quickshell.screens
  PanelWindow { required property var modelData; screen: modelData; anchors.top: true; implicitHeight: 30 }
}</pre></details>

8. When do you pick `LazyLoader` over `Loader`, and what happens if you read `item` while it's loading?
   <details><summary>Answer</summary><code>LazyLoader</code> for non-Item objects such as windows; <code>Loader</code> for Items inside a window. Reading <code>item</code> mid-load blocks the UI until it finishes, as if you had set <code>active: true</code>.</details>

9. Which keyboard focus mode would you use for a launcher's search field, and why not for a lock screen?
   <details><summary>Answer</summary><code>WlrKeyboardFocus.Exclusive</code> while the launcher is open, so typing and Escape work immediately. It isn't secure for lock screens; use <code>WlSessionLock</code>.</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders) · [Next: Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)
