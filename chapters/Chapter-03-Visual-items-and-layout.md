## Chapter 3 — Visual items & layout

### Goals

By the end of this chapter you will:

- use the four basic visual types: `Item`, `Rectangle`, `Text` and `Image`;
- understand QML's coordinate system (`x`, `y`, relative to the parent);
- place items with **anchors**, **positioners** (`Row`, `Column`) and **Layouts** (`RowLayout`, `ColumnLayout`, `GridLayout`), and know which to choose;
- understand **implicit size vs explicit size** in depth. This is *the* key idea of the Island Shell;
- control drawing with `clip`, `z`, `opacity` and `visible`;
- build a **pill that sizes itself to its content**.

### Prerequisites

- [Chapter 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell) (running `qs -c learn`) and [Chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language) (properties, bindings, `id`).
- The Inter and Material Symbols Rounded fonts installed ([Chapter 1.2](Chapter-01-Setup-and-your-first-shell.md#12-installing-on-arch)).

#### A canvas to play on

Most snippets in this chapter are about items, not windows. To get a free-floating area to draw
in, use a `FloatingWindow`, a normal application window:

```qml
// ~/.config/quickshell/learn/shell.qml
import QtQuick
import Quickshell

FloatingWindow {
    implicitWidth: 480
    implicitHeight: 320
    color: "#202024"

    // ← paste the chapter's snippets here
}
```

Hyprland may tile it. That's fine, it just gets a different size. Its app id is `org.quickshell`,
if you want a window rule that floats it.

---

### 3.1 The four building blocks

| Type | What it is | Implicit size (by default) |
|---|---|---|
| `Item` | an invisible box. Groups, positions and sizes other items | 0 × 0 |
| `Rectangle` | an `Item` that paints a fill, `border` and `radius` | 0 × 0 |
| `Text` | a run of text | the size of the text as rendered |
| `Image` | a picture from a file/URL | the picture's size (or `sourceSize`) |

Everything you see in the island is built from these, plus a few more you'll meet later.

```qml
import QtQuick
import Quickshell

FloatingWindow {
    implicitWidth: 480; implicitHeight: 320
    color: "#202024"

    Rectangle {
        x: 20; y: 20
        width: 200; height: 80
        color: "#2c2c34"
        radius: 14                         // rounded corners
        border.color: "#3a3a46"            // grouped property: border.color / border.width
        border.width: 1

        Text {
            x: 16; y: 16
            text: "Wi-Fi"
            color: "#f2f2f7"
            font.family: "Inter"
            font.pixelSize: 15
            font.weight: Font.DemiBold
        }
    }

    // An icon: Material Symbols turns the word "wifi" into a glyph (ligature)
    Text {
        x: 250; y: 30
        text: "wifi"
        font.family: "Material Symbols Rounded"
        font.pixelSize: 32
        color: "#0a84ff"
    }

    Image {
        x: 320; y: 20
        source: "file:///usr/share/icons/hicolor/48x48/apps/firefox.png"   // any image you have
        sourceSize: Qt.size(48, 48)        // decode at the size you display (memory!)
        fillMode: Image.PreserveAspectFit
    }
}
```

Some details worth knowing now:

- **`Text`**: `font.pixelSize` (prefer it over `pointSize` for UI), `font.weight`,
  `elide: Text.ElideRight` (needs a width to elide *to*), `wrapMode: Text.Wrap`
  (needs a width to wrap *at*), `horizontalAlignment`, and `color`.
- **`Image`**: `source` is a `url`, so a relative path is resolved against the `.qml` file.
  `sourceSize` controls how big the image is **decoded**. Without it, a 4K wallpaper used as a
  thumbnail costs 4K worth of memory. `fillMode` decides how it fits the item's box.
- **`Rectangle`** with `color: "transparent"` and a border is a handy debug outline.

### 3.2 The coordinate system

Every item has a position (`x`, `y`) and a size (`width`, `height`):

- `(0, 0)` is the **top-left** of the **parent**. **y grows downwards.**
- Positions are **relative to the parent**, so moving a parent moves all its children.
- Units are logical pixels. Quickshell handles scaling. Use `Math.round` for computed positions
  to avoid blurry half-pixels.
- Children can be **outside** the parent's box (negative `x`, or wider than the parent). They
  still draw unless the parent has `clip: true`.

To convert between two items' coordinate systems, use `mapToItem` / `mapFromItem`:

```qml
// where is 'dot' inside the window's content, regardless of nesting?
const p = dot.mapToItem(null, 0, 0)     // null = the window's root
console.log(p.x, p.y)
```

These are **not** bindings. They compute once. You'll need them in Part IV for the island's
hit area.

### 3.3 Anchors: pinning an item to another

Setting `x`/`y` by hand gets painful fast. **Anchors** describe relationships instead: "my
left edge is my parent's left edge plus 12 px".

Every item has invisible **anchor lines**: `left`, `right`, `top`, `bottom`, `horizontalCenter`,
`verticalCenter` and `baseline` (text). You attach yours to another item's lines:

```qml
import QtQuick
import Quickshell

FloatingWindow {
    implicitWidth: 480; implicitHeight: 320
    color: "#202024"

    Rectangle {
        id: card
        anchors.fill: parent              // same size and position as parent
        anchors.margins: 16               // …minus 16 px on every side
        color: "#2c2c34"; radius: 14

        Text {
            id: title
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.margins: 16
            text: "Bluetooth"; color: "#f2f2f7"; font.pixelSize: 17
        }

        Text {                            // anchored to a SIBLING
            anchors.top: title.bottom
            anchors.topMargin: 4
            anchors.left: title.left
            text: "2 devices connected"; color: "#8e8e93"; font.pixelSize: 13
        }

        Rectangle {                       // centered dot
            anchors.centerIn: parent
            width: 12; height: 12; radius: 6
            color: "#0a84ff"
        }

        Rectangle {                       // a bar that stretches left↔right
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.bottom: parent.bottom
            anchors.margins: 16
            height: 6; radius: 3
            color: "#3a3a46"
        }
    }
}
```

Rules:

- You can anchor only to your **parent** or a **sibling**, never to a cousin or a grandchild.
- Anchoring **both** `left` and `right` *sets your width* (and `top` + `bottom` sets your
  height). Don't also set `width`.
- Anchoring `left` means you can't also set `x`. The anchor wins.
- `anchors.margins` sets all four. `leftMargin` etc. override one side.
- Resizing the parent re-runs everything. Anchors are bindings.

**Use anchors to pin one item to its parent** (center it, fill it, stick it to an edge). For a
*row* or *column* of siblings, there are better tools.

### 3.4 Positioners: `Row` and `Column`

A `Row` puts its children side by side, a `Column` stacks them, and both add `spacing`:

```qml
import QtQuick
import Quickshell

FloatingWindow {
    implicitWidth: 480; implicitHeight: 320
    color: "#202024"

    Row {
        anchors.centerIn: parent
        spacing: 8

        Repeater {                         // (Chapter 5) creates 5 dots
            model: 5
            Rectangle {
                required property int index
                width: index === 2 ? 18 : 6     // the "active" workspace is wider
                height: 6; radius: 3
                color: index === 2 ? "#f2f2f7" : "#8e8e93"
            }
        }
    }
}
```

Positioners are simple and cheap. They only **position**. They never resize children. A `Row`
also **reports its own implicit size**: the sum of the children's widths plus spacing, so you
can center it or measure it. Also:

- Children **must not** use horizontal anchors in a `Row` (or vertical anchors in a `Column`).
  The positioner owns that axis.
- Invisible or zero-size children are skipped, which is handy for conditional icons.
- `Grid` and `Flow` exist too. `Flow` wraps onto new lines, like text.

Positioners are perfect for "a bunch of fixed-size things in a line" (the workspace dots).
When children need to **share** space ("the label takes what's left"), you need Layouts.

### 3.5 Layouts: `RowLayout`, `ColumnLayout`, `GridLayout`

Layouts (`import QtQuick.Layouts`) position **and size** their children. Each child talks to
the layout through **attached properties** called `Layout.*`:

| Attached property | Meaning |
|---|---|
| `Layout.fillWidth: true` | take a share of the leftover width |
| `Layout.preferredWidth: 44` | "I'd like 44". Default `-1` means "use my implicitWidth" |
| `Layout.minimumWidth` / `maximumWidth` | limits when the layout grows or shrinks |
| `Layout.alignment: Qt.AlignRight \| Qt.AlignVCenter` | where to sit inside the cell |
| `Layout.margins`, `Layout.leftMargin`, … | extra space around this child |
| `Layout.row/column/rowSpan/columnSpan` | cell placement in `GridLayout` |

(`…Height` versions exist for each.)

A typical list row: icon, a label that takes the remaining space, and a fixed-width control:

```qml
import QtQuick
import QtQuick.Layouts
import Quickshell

FloatingWindow {
    implicitWidth: 480; implicitHeight: 320
    color: "#202024"

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 16
        spacing: 8

        RowLayout {
            Layout.fillWidth: true
            spacing: 12

            Text {                                   // icon: natural size
                text: "wifi"; font.family: "Material Symbols Rounded"
                font.pixelSize: 20; color: "#f2f2f7"
            }
            Text {                                   // label: takes the rest, elides if too long
                Layout.fillWidth: true
                text: "HomeNetwork-5G-with-a-very-long-name"
                elide: Text.ElideRight
                color: "#f2f2f7"; font.pixelSize: 13
            }
            Rectangle {                              // "switch": a fixed 44×24 hint
                Layout.preferredWidth: 44
                Layout.preferredHeight: 24
                radius: 12; color: "#0a84ff"
            }
        }

        Item { Layout.fillHeight: true }             // spacer: pushes the next row to the bottom

        GridLayout {
            columns: 2
            rowSpacing: 8; columnSpacing: 8
            Layout.fillWidth: true
            Repeater {
                model: ["Wi-Fi", "Bluetooth", "Do not disturb", "Night light"]
                Rectangle {
                    required property string modelData
                    Layout.fillWidth: true          // both columns share the width equally
                    Layout.preferredHeight: 48
                    radius: 14; color: "#2c2c34"
                    Text { anchors.centerIn: parent; text: parent.modelData; color: "#f2f2f7" }
                }
            }
        }
    }
}
```

Resize the window and watch: the label shrinks and elides, the switch keeps its 44 px, and the
grid tiles share the width.

Important rules for Layouts:

- **Never set `width`/`height`/`x`/`y` on a Layout's direct child.** The layout writes those
  itself, so yours get overwritten or cause binding loops. Use `Layout.preferredWidth`, or
  give the child a sensible `implicitWidth`.
- `RowLayout`/`ColumnLayout` default to `spacing: 5`, but `Row`/`Column` default to `0`. Set
  it explicitly, from `Config.space.*`.
- A child **without** `fillWidth` gets its preferred width, which is its implicitWidth unless
  you set `Layout.preferredWidth`. That's why reporting a correct implicit size matters (next
  section).
- Layouts nested in Layouts fill by default. Plain items don't.
- An invisible child (`visible: false`) takes no space.
- Anchoring a child *inside* a Layout is wrong for the same reason as setting `width`. But
  anchoring the **Layout itself** to its parent (`anchors.fill: parent`, `anchors.centerIn:
  parent`) is normal.

#### Choosing a tool

| Situation | Tool |
|---|---|
| center / fill / pin one item in its parent | anchors |
| fixed-size things in a line (dots, icons) | `Row` / `Column` |
| siblings that share or stretch space, alignment, rows of a list | `RowLayout` / `ColumnLayout` |
| tiles in a grid (the control panel's toggles) | `GridLayout` |

### 3.6 Implicit size vs explicit size

This is the section the whole Island Shell rests on. The island is a single rounded shape. When
you switch from the compact bar to the control panel to the volume OSD, it **morphs to the size of
whatever view it's showing**. For that to work, **every view must be able to say how big it
wants to be**, without anyone telling it.

#### Two sizes on every item

Every item has two pairs of size properties:

- **`implicitWidth` / `implicitHeight`**: the size it **wants**, its natural size.
- **`width` / `height`**: the size it **gets**, the real size on screen.

If nobody sets `width`, it **follows `implicitWidth`**. When you set `width` (or anchors set
it, or a Layout sets it), that **explicit** value wins. The implicit value is still there and
still reported to anyone who asks.

```qml
import QtQuick
import Quickshell

FloatingWindow {
    implicitWidth: 480; implicitHeight: 320
    color: "#202024"

    Column {
        anchors.centerIn: parent
        spacing: 12

        Text {
            id: natural
            text: "Natural size"
            color: "white"; font.pixelSize: 16
            // width not set → width == implicitWidth
        }
        Text {
            id: forced
            text: "Forced to 60 px wide"
            width: 60                       // explicit
            elide: Text.ElideRight
            color: "white"; font.pixelSize: 16
        }
    }

    Component.onCompleted: {
        console.log("natural:", natural.implicitWidth, natural.width)   // e.g. 98 98
        console.log("forced: ", forced.implicitWidth, forced.width)     // e.g. 150 60
    }
}
```

The forced `Text` still *knows* it wants about 150 px (`implicitWidth`). It just didn't get it.

#### Which items have an implicit size?

| Item | implicit size comes from |
|---|---|
| `Text` | the rendered text (unwrapped width; height of all lines) |
| `Image` | the image (or `sourceSize`) |
| `Row` / `Column` / `Grid` | children + spacing + padding |
| `RowLayout` / `ColumnLayout` / `GridLayout` | children's *preferred* sizes + spacing + margins |
| `Item`, `Rectangle` | **nothing: 0 × 0**, unless *you* set it |
| your own component (`Pill.qml`) | **whatever you write** on its root |

That last row is the important one. When you write a component whose root is an `Item` or
`Rectangle`, **it reports 0 × 0 unless you forward its content's implicit size**.

#### Size flows up, not down

There are two directions a size can flow:

```text
  DOWN (explicit)                      UP (implicit)
  parent decides                       content decides
  ┌──────────────┐                     ┌──────────────┐
  │ parent 300px │                     │ pill = text  │
  │  ↓ width:    │                     │  + padding ↑ │
  │  parent.width│                     │ text = 72px ↑│
  └──────────────┘                     └──────────────┘
  good for: fill a known space         good for: "be as big as you need"
```

The island needs **up**. Each view computes its implicit size from its content, the island
reads that and animates its shape to it. If a view instead takes its size *from* the island
(`width: parent.width`), you get a circle: the island sizes to the view, which sizes to the island,
which sizes to the view…

```qml
// ❌ size flows DOWN inside something that sizes from its content
Rectangle {
    id: box
    implicitWidth: inner.implicitWidth + 20     // box wants inner + 20
    Item {
        id: inner
        implicitWidth: box.width - 20            // inner wants box − 20 → circular
    }
}
// → "QML Item: Binding loop detected for property "implicitWidth""
```

```qml
// ✅ size flows UP: forward the content's implicit size, add padding
Rectangle {
    implicitWidth:  row.implicitWidth  + 2 * 14
    implicitHeight: row.implicitHeight + 2 * 9
    RowLayout {
        id: row
        anchors.centerIn: parent
        Text { text: "12:30" }
    }
}
```

The pattern for **every** view and component in the project (PRACTICES §1):

1. Lay out the content with a Layout or positioner (`row`, `col`). They compute their own
   implicit size.
2. On the **root**, set `implicitWidth`/`implicitHeight` from it, plus padding.
3. Never set `width`/`height` on your own root, and never bind to `parent.width` from inside
   a view.
4. Use fixed numbers only for things that really are fixed (`implicitWidth: 8` for a dot).

#### Implicit size and Layouts work together

Because a Layout child's default preferred size *is* its implicit size, a component that
reports a correct implicit size **just works** in any Layout. You don't need
`Layout.preferredWidth` at all:

```qml
RowLayout {
    Pill { label: "12:30" }          // Layout reads Pill's implicitWidth → correct size
    Pill { label: "Wi-Fi" }
}
```

If `Pill` forgot to forward its implicit size, both would collapse to 0 × 0 and vanish.
"My component is invisible inside a RowLayout" almost always means this.

#### Windows too

Quickshell windows follow the same idea. You set the window's `implicitWidth`/`implicitHeight`,
and you can bind those to content:

```qml
PanelWindow {
    implicitWidth:  content.implicitWidth
    implicitHeight: content.implicitHeight
    Pill { id: content }
}
```

That's fine for a mini project. The real island does it differently ([Chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)): the
**window** stays one fixed size and only the drawn **surface** inside it changes, because resizing
a Wayland surface every animation frame causes flicker.

### 3.7 `clip`, `z`, `opacity`, `visible`

```qml
import QtQuick
import Quickshell

FloatingWindow {
    implicitWidth: 480; implicitHeight: 320
    color: "#202024"

    Rectangle {
        id: frame
        anchors.centerIn: parent
        width: 200; height: 80; radius: 20
        color: "#2c2c34"
        clip: true                              // children cut at the frame's BOX

        Text {
            x: 10; y: 20
            text: "This text is wider than its frame and gets cut off"
            color: "white"; font.pixelSize: 16
        }
    }

    Rectangle {                                  // overlapping squares: z decides
        x: 30; y: 30; width: 60; height: 60
        color: "#ff453a"; z: 1                   // drawn ABOVE the blue one…
    }
    Rectangle {
        x: 60; y: 60; width: 60; height: 60
        color: "#0a84ff"                          // …although it comes later in the file
        opacity: 0.6                              // also fades its children
    }

    Text {
        anchors.bottom: parent.bottom; anchors.horizontalCenter: parent.horizontalCenter
        text: "you can't see me"
        visible: false                            // not drawn, no input, takes no space in Layouts
    }
}
```

- **`clip: true`** cuts children at the item's **rectangular** bounds. It ignores `radius`, so
  content in a rounded rectangle can still poke out of the corners (the island will handle that
  with padding ≥ 0.3 × radius, and later with masks). Clipping has a rendering cost. Use it
  where content really can overflow: scrolling lists, the morphing island surface.
- **`z`** orders **siblings** only. Higher is drawn on top. Without `z`, later siblings
  draw over earlier ones. A child always draws over its parent (unless you give the child a
  negative `z`). // VERIFY negative-z-below-parent behavior
- **`opacity`** (0–1) multiplies down the tree: a child at 0.5 inside a parent at 0.5 shows at
  0.25. An item with `opacity: 0` **still receives mouse input**, so fades in the project pair
  it with `enabled`/`visible`: `visible: opacity > 0`.
- **`visible: false`** hides the item **and its children**, stops input, and frees its space in
  Layouts and positioners. It does **not** destroy the item or free memory. That's `Loader`'s
  job ([Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)).

### 3.8 Mini project: a self-sizing pill

We'll build `Pill.qml`: an icon and a label in a rounded capsule that is **always exactly
as wide as its content**, plus a window that follows it.

Create `~/.config/quickshell/learn/Pill.qml`. A capitalized file name in the config folder
becomes a type named after the file, usable from `shell.qml` in the same folder:

```qml
// ~/.config/quickshell/learn/Pill.qml
import QtQuick
import QtQuick.Layouts

Rectangle {
    id: root

    // public API
    property string icon: "schedule"
    property string label: "12:30"
    property int padH: 14                    // later: Config.island.padH
    property int padV: 9                     // later: Config.island.padV

    // SIZE FLOWS UP: content + padding
    implicitWidth:  row.implicitWidth  + 2 * padH
    implicitHeight: row.implicitHeight + 2 * padV

    radius: height / 2                       // a capsule at any height
    color: "#e6141416"                       // later: Config.color.surface

    RowLayout {
        id: row
        anchors.centerIn: parent             // anchoring the LAYOUT to its parent: fine
        spacing: 6

        Text {
            visible: root.icon !== ""        // no icon → takes no space
            text: root.icon
            font.family: "Material Symbols Rounded"
            font.pixelSize: 16
            color: "#f2f2f7"
            Layout.alignment: Qt.AlignVCenter
        }
        Text {
            text: root.label
            font.family: "Inter"
            font.pixelSize: 13
            color: "#f2f2f7"
            Layout.alignment: Qt.AlignVCenter
        }
    }
}
```

Now `shell.qml`. The window is anchored only to the top, so it's centered horizontally and its
size comes entirely from the pill:

```qml
// ~/.config/quickshell/learn/shell.qml
import QtQuick
import Quickshell

PanelWindow {
    id: win
    anchors.top: true                         // one anchor → centered horizontally
    margins.top: 6
    exclusionMode: ExclusionMode.Ignore       // float over windows, don't push them down
    color: "transparent"                      // only the pill should be visible

    implicitWidth:  pill.implicitWidth        // window follows the pill…
    implicitHeight: pill.implicitHeight       // …which follows its text

    Pill {
        id: pill
        anchors.fill: parent
        icon: "schedule"
        label: Qt.formatDateTime(clock.date, "HH:mm")
    }

    SystemClock { id: clock; precision: SystemClock.Minutes }

    // Demo: every 2 s, swap between a short and a long label.
    property bool expanded: false
    Timer {
        interval: 2000; running: true; repeat: true
        onTriggered: {
            win.expanded = !win.expanded
            // a NEW binding, not a fixed string, so the clock keeps ticking
            pill.label = Qt.binding(() => win.expanded
                ? Qt.formatDateTime(clock.date, "dddd d MMMM · HH:mm")
                : Qt.formatDateTime(clock.date, "HH:mm"))
            pill.icon  = win.expanded ? "calendar_month" : "schedule"
        }
    }
}
```

Run it. Every two seconds the pill grows to fit the long date and shrinks back, with no
size written anywhere except padding. The change goes `Text.implicitWidth → row.implicitWidth →
pill.implicitWidth → window.implicitWidth`.

Notice the `anchors.fill: parent` on the pill. It doesn't contradict "size flows up": the
window's size already came *from* the pill's implicit size, so filling the window gives the
pill exactly the size it asked for. No loop, because `implicitWidth` and `width` are different
properties.

The resize snaps for now. In [Chapter 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation) you'll add a `Behavior` so it glides. The
assignment from JS in the Timer is only for the demo. In [Chapter 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation) you'll drive this from hover
state with a pure binding instead.

---

### Try it

1. Remove the two `implicitWidth`/`implicitHeight` lines from `Pill.qml`. What happens to the
   window, and what does the terminal say? Put them back.
2. Put three `Pill`s in a `RowLayout { spacing: 8 }` inside the window, and make the window's
   implicit size follow the `RowLayout`. Change one label and watch the others shift.
3. Make the pill's label elide at 200 px: give the label `Layout.maximumWidth: 200` and
   `elide: Text.ElideRight`. Does the pill's implicit width still grow beyond that? Why not?
4. In the `FloatingWindow` canvas, recreate a control-panel tile: a `Rectangle` (radius 14)
   with an icon top-left, a title under it and a subtitle under that. Use only a `ColumnLayout`
   and padding, with no fixed size on the tile. Log its `implicitWidth`/`implicitHeight` in
   `Component.onCompleted`.
5. Add a debug outline to the pill: `Rectangle { anchors.fill: parent; color: "transparent";
   border.color: "red"; z: 10 }`. Then try `clip: true` on the pill with a very long label and a
   `Layout.maximumWidth`. Watch what clip does and doesn't do at the rounded corners.

### Common mistakes

❌ A component that forgets its implicit size (collapses to 0 × 0 in Layouts):
```qml
// Badge.qml
Rectangle { color: "red"; radius: 8; Text { anchors.centerIn: parent; text: "3" } }
```
✅
```qml
Rectangle {
    implicitWidth: Math.max(16, t.implicitWidth + 8); implicitHeight: 16
    color: "red"; radius: 8
    Text { id: t; anchors.centerIn: parent; text: "3" }
}
```

---

❌ A view taking its size from its parent (binding loop with a content-sized container):
```qml
Item { width: parent.width; height: 200 }
```
✅
```qml
Item { implicitWidth: col.implicitWidth; implicitHeight: col.implicitHeight; ColumnLayout { id: col } }
```

---

❌ `width` or anchors on a Layout child:
```qml
RowLayout { Text { width: 120; anchors.right: parent.right } }
```
✅
```qml
RowLayout { Text { Layout.preferredWidth: 120; Layout.alignment: Qt.AlignRight } }
```

---

❌ Mixing anchors and positioning on the same axis:
```qml
Rectangle { anchors.left: parent.left; x: 20 }               // x is ignored
Rectangle { anchors.left: parent.left; anchors.right: parent.right; width: 100 }  // width ignored
```
✅
```qml
Rectangle { anchors.left: parent.left; anchors.leftMargin: 20 }
```

---

❌ Hiding something to save memory:
```qml
ControlPanel { visible: false }         // still fully alive, still bound, still costs RAM
```
✅ `visible` is for "not now". `Loader { active: false }` is for "not at all" ([Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders)).

---

❌ Decoding images at full resolution:
```qml
Image { source: wallpaperPath; width: 160; height: 90 }      // decodes the full 4K image
```
✅
```qml
Image { source: wallpaperPath; width: 160; height: 90; sourceSize: Qt.size(160, 90) }
```

### Check yourself

1. What's the difference between `implicitWidth` and `width`? When does `width` follow `implicitWidth`?
2. What implicit size does a `Rectangle` have, and what does that mean for your own components?
3. Why does the island require views to size "upwards", and what warning do you get if size flows both ways?
4. When would you pick a `Row` over a `RowLayout`, and vice versa?
5. You want a label to take all remaining space in a row and elide. Which two properties do you set?
6. Name two differences between `opacity: 0` and `visible: false`.

<details>
<summary>Answers</summary>

1. `implicitWidth` is what the item **wants** (its natural size); `width` is what it **gets**. `width` follows `implicitWidth` as long as nobody sets `width` explicitly, through an assignment, a binding, anchors or a parent Layout.
2. 0 × 0. A component whose root is a `Rectangle` or `Item` must forward its content's implicit size (plus padding) on its root, or it collapses in Layouts and can't drive the island's size.
3. The island morphs to the current view's implicit size. If the view also took its size from the island (`width: parent.width`), the sizes would depend on each other in a circle. QML reports `Binding loop detected for property "implicitWidth"` (or `width`).
4. `Row` for fixed-size items that only need placing in a line (cheap, never resizes children). `RowLayout` when children must share or stretch space, need alignment, or need min/max/preferred sizes.
5. `Layout.fillWidth: true` and `elide: Text.ElideRight` (on a `Text` in a `RowLayout`).
6. `opacity: 0` still receives input and still takes space in Layouts. `visible: false` blocks input and takes no space. Both keep the object alive in memory.

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language) · [Next: Chapter 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation)
