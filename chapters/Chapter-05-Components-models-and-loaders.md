## Chapter 5 — Components, models & loaders

### Goals

By the end of this chapter you can:

- split UI into **component files** (`IconButton.qml`), name them correctly and use them from
  `shell.qml`;
- design a component's API with `property`, `required property`, `readonly property`,
  `default property alias` and custom `signal`s;
- write small **inline components** with `component Foo: …`;
- show lists with `Repeater` and `ListView`, feed them any kind of model (number, JS array,
  `ListModel`, Quickshell `ObjectModel`) and write delegates with `required property modelData`
  and `index`;
- use Quickshell's **`ScriptModel`** so changing data doesn't destroy every delegate;
- size a `ListView` from its content, with a cap;
- create and destroy UI on demand with **`Loader`** (`active`, `asynchronous`, `status`, `item`),
  and hook into the lifecycle with `Component.onCompleted` / `Component.onDestruction`;
- build file-relative URLs with `Qt.resolvedUrl`.

Mini result: a reusable `IconButton`, a list of items built from a model, and a button that
loads and unloads a panel with a `Loader`.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation). You'll reuse `HoverHandler`, `TapHandler`, `Behavior` and the
  "opacity → visible → enabled" pattern from [chapter 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation).
- Icons use the **Material Symbols** font (Arch: `ttf-material-symbols-variable-git` from the
  AUR; the family is `"Material Symbols Rounded"`). Without it you'll see the icon *names* as
  text. That's fine for learning.

The working directory is `~/.config/quickshell/learn/`. By the end it looks like this:

```
learn/
├── shell.qml
├── IconButton.qml
└── Panel.qml
```

---

### 5.1 Component files and naming

Any `.qml` file whose name starts with an **uppercase letter** is a new type. Its name is the file
name. The file's root object is what you get when you write the type name elsewhere.

```qml
// ~/.config/quickshell/learn/Chip.qml
import QtQuick

Rectangle {
  implicitWidth: label.implicitWidth + 20
  implicitHeight: 28
  radius: 14
  color: "#2c2c2e"
  Text { id: label; anchors.centerIn: parent; text: "chip"; color: "#f2f2f7" }
}
```

```qml
// ~/.config/quickshell/learn/shell.qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 80
  color: "transparent"; exclusiveZone: 0

  Row {
    anchors.centerIn: parent
    spacing: 8
    Chip {}            // no import needed: files in the same directory are visible automatically
    Chip {}
  }
}
```

Rules:

- **PascalCase** file names: `IconButton.qml`, `NetworkRow.qml`. A file called `iconButton.qml`
  is not registered as a type, and `iconButton {}` is a syntax error (lowercase names are
  properties).
- **One component per file.** The file's root is the component.
- Same directory: just use it. Other directories: in Quickshell you import them as `qs.<dir>`
  (e.g. `import qs.components`), which [chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) covers. Don't write your own `qmldir` and
  don't use `"root:/"` imports. Those are older styles.
- Inside the file, give the root `id: root`. Outside users can't see that id; it's purely
  internal, and it makes `root.someProperty` unambiguous in nested children.

---

### 5.2 Designing a component's API

A component is useful when its **outside** is small and clear. QML gives you five tools.

```qml
// Badge.qml
import QtQuick

Rectangle {
  id: root

  // 1) required: the user MUST pass it, or creation fails with a clear error
  required property string text

  // 2) normal property with a default: optional, settable from outside
  property color tint: "#0a84ff"

  // 3) readonly: derived, can be read from outside but never assigned
  readonly property bool isEmpty: text.length === 0

  // 4) custom signal: the component tells the outside that something happened
  signal activated(string text)

  implicitWidth: isEmpty ? 8 : label.implicitWidth + 12
  implicitHeight: 18
  radius: height / 2
  color: tint

  Text { id: label; anchors.centerIn: parent; text: root.text; color: "white"; font.pixelSize: 11 }

  TapHandler { gesturePolicy: TapHandler.ReleaseWithinBounds; onTapped: root.activated(root.text) }
}
```

Using it:

```qml
Badge {
  text: "3"
  tint: "#ff453a"
  onActivated: t => console.log("badge says", t)     // name the signal parameter in an arrow function
}

Badge {}   // ❌ error: Required property text was not initialized
```

Some details that matter:

- **Signals get an `on<Name>` handler automatically.** `signal activated(string text)` →
  `onActivated`. Write the handler as a function with named parameters (`t => …` or
  `function(t) { … }`). Relying on the "magic" parameter name `text` inside a plain
  `onActivated: console.log(text)` is deprecated and produces warnings.
- **Emit a signal by calling it**: `root.activated(root.text)`.
- **`readonly` protects derived state.** Nobody can write `badge.isEmpty = true` and break it.
  The shell's services expose state the same way: `readonly` properties plus functions to change
  things.
- **Prefer signals over reaching out.** A button shouldn't know about `IslandController`; it emits
  `clicked()` and the parent decides what that means.

#### `default property alias`: letting users put children inside

What if users should be able to *nest content* in your component, like a card with arbitrary
children? By default, children go to the root. A **default property** redirects them:

```qml
// Card.qml
import QtQuick

Rectangle {
  id: root
  default property alias content: inner.data     // children written inside Card {} go here
  property string title: ""

  implicitWidth: Math.max(header.implicitWidth, inner.implicitWidth) + 24
  implicitHeight: header.implicitHeight + inner.implicitHeight + 32
  radius: 14
  color: "#1c1c1e"

  Text { id: header; x: 12; y: 10; text: root.title; color: "#8e8e93"; font.pixelSize: 11 }
  Column { id: inner; x: 12; y: header.y + header.height + 8; spacing: 6 }
}
```

```qml
Card {
  title: "NETWORK"
  Text { text: "Wi-Fi: home"; color: "white" }       // lands inside `inner`, not on top of the header
  Text { text: "VPN: off";    color: "white" }
}
```

`alias` makes `content` *the same property* as `inner.data`, not a copy. Aliases are also how
you expose a child's property without wrapping it: `property alias label: labelText.text`.

#### Recommended order inside a file

The project uses one order everywhere (PRACTICES.md §5), so files are easy to scan:

```
id → required properties → properties → readonly properties → signals → functions
   → child items → Behaviors / Connections / Timers / handlers
```

---

### 5.3 Inline components

Sometimes a small component is only used inside one file. A separate file would be noise. Declare
it inline:

```qml
import QtQuick
import Quickshell

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 80
  color: "transparent"; exclusiveZone: 0

  component Dot: Rectangle {
    property bool active: false
    implicitWidth: active ? 18 : 6
    implicitHeight: 6
    radius: 3
    color: active ? "#f2f2f7" : "#8e8e93"
    Behavior on implicitWidth { NumberAnimation { duration: 150; easing.type: Easing.OutCubic } }
  }

  Row {
    anchors.centerIn: parent
    spacing: 6
    Dot {}
    Dot { active: true }
    Dot {}
  }
}
```

`component Name: BaseType { … }` defines a type visible in this file. Other files can use it as
`FileName.Name` (e.g. `Bar.Dot`), but if you find yourself doing that, promote it to its own file.
The shell uses inline components for per-page rows:
`component NetworkRow: ListRow { required property var net; title: net.name }`.

---

### 5.4 Repeater, ListView, and Column + Repeater

Three ways to show "one item per entry":

| | Creates | Scrolls | Lays out | Use for |
|---|---|---|---|---|
| `Repeater` | **all** delegates, up front | no | no; puts them in its parent | short, fixed lists: workspace dots, three buttons |
| `Column`/`Row`/`RowLayout` + `Repeater` | all | no | yes, via the positioner | the same, laid out |
| `ListView` | only the **visible** ones (+ a cache) | yes | yes, vertical or horizontal | long or unbounded lists: Wi-Fi networks, notifications |

A `Repeater` is invisible and does no layout. Its delegates become children of the Repeater's
**parent**. That's why it's almost always placed inside a `Row`, `Column` or Layout:

```qml
Row {
  spacing: 6
  Repeater {
    model: 5                                   // a number → 5 delegates, modelData = 0..4
    delegate: Rectangle {
      required property int index
      width: 20; height: 20; radius: 10
      color: index === 2 ? "#0a84ff" : "#3a3a3c"
    }
  }
}
```

A `ListView` is a scrollable `Flickable` that lays out its own delegates:

```qml
ListView {
  width: 240
  implicitHeight: Math.min(contentHeight, 200)   // see 5.6
  clip: true                                     // otherwise delegates draw outside while scrolling
  spacing: 4
  model: 50
  delegate: Text {
    required property int index
    text: "Row " + index
    color: "white"
  }
}
```

---

### 5.5 Models and delegates

The **model** is the data; the **delegate** is a template instantiated once per entry. How the
delegate reads its entry depends on the kind of model.

#### Required properties in delegates

The modern, checked way is to declare **`required property`** in the delegate with the names of
the roles you want:

| Model | Roles you can require |
|---|---|
| a number `n` | `index`, `modelData` (= the index) |
| a JS array | `index`, `modelData` (= the element) |
| `ListModel` | `index`, and one property per role (`name`, `strength`, …) |
| Quickshell `ObjectModel` / `ScriptModel` | `index`, `modelData` (= the object/value) |

One rule trips everyone up:

> **As soon as a delegate declares *any* `required property`, the implicit `index`, `model` and
> `modelData` names disappear**, unless you also declare them as required.

```qml
// ❌ mixes styles: `required name` turns off the implicit `index`, so `index` is undefined here
delegate: Text { required property string name; text: index + ": " + name }

// ✅ require everything you use
delegate: Text {
  required property int index
  required property string name
  text: index + ": " + name
}
```

#### JS arrays

```qml
Column {
  spacing: 4
  Repeater {
    model: ["Wi-Fi", "Bluetooth", "Do not disturb"]
    delegate: Text {
      required property string modelData
      required property int index
      text: (index + 1) + ". " + modelData
      color: "white"
    }
  }
}
```

Arrays of objects work too: `required property var modelData` and then `modelData.name`.

#### ListModel

A `ListModel` is a mutable list of records you build in QML. Use it for *local, editable* lists.

```qml
ListModel {
  id: todo
  ListElement { title: "Write chapter 5"; done: false }
  ListElement { title: "Coffee";          done: true  }
}

ListView {
  width: 240; implicitHeight: contentHeight
  model: todo
  delegate: Text {
    required property int index
    required property string title
    required property bool done
    text: (done ? "✓ " : "○ ") + title
    color: done ? "#8e8e93" : "white"
    TapHandler { onTapped: todo.setProperty(index, "done", !done) }
  }
}
// elsewhere: todo.append({ title: "New", done: false }); todo.remove(0)
```

A `ListModel`'s roles are fixed by the **first** element inserted. Adding a new key later is
ignored by views, so give every element the same keys from the start. In the shell, data mostly
comes from services, not `ListModel`s, which is where the next two kinds come in.

#### Quickshell `ObjectModel`

Quickshell exposes lists of live objects (`Hyprland.workspaces`, `Pipewire.nodes`,
`SystemTray.items`, …) as an **`ObjectModel`**. It works directly as a model with one role,
`modelData`, and also has a `values` property that gives the same data as a plain JS list:

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

PanelWindow {
  anchors.top: true
  implicitWidth: 500; implicitHeight: 40
  color: "transparent"; exclusiveZone: 0

  Row {
    anchors.centerIn: parent
    spacing: 6
    Repeater {
      model: Hyprland.workspaces                       // an ObjectModel: use directly
      delegate: Text {
        required property var modelData                // a HyprlandWorkspace
        text: modelData.id
        color: modelData.focused ? "white" : "#8e8e93"
      }
    }
  }
}
```

Use `model.values` when you need array operations (`filter`, `sort`, `length`). Note that
`Hyprland.workspaces[3]` in a binding won't update reactively, while
`Hyprland.workspaces.values[3]` will. (Don't confuse this with Qt's own `ObjectModel` type from
`QtQml.Models`, which is a different thing: a model that *contains items*.)

#### Why plain arrays reset delegates, and `ScriptModel`

This is the classic trap. The moment you filter or sort, the model becomes a **new JS array**:

```qml
// ❌ every time networkList changes (e.g. a signal strength update), ALL delegates are destroyed
//    and recreated: expanded rows collapse, text fields lose what you typed, focus is lost,
//    and ListView add/remove animations never play
ListView {
  model: NetworkService.networkList.filter(n => n.known).sort((a, b) => b.strength - a.strength)
  delegate: NetworkRow {}
}
```

A view can't tell that the new array has "the same items, one moved". All it sees is "the model
was replaced", so it resets. Quickshell's **`ScriptModel`** fixes this: you give it the array in
`values`, and it **diffs** the new array against the old one, emitting proper insert, remove and
move operations. Only delegates for new entries are created; the others survive.

```qml
// ✅ same expression, wrapped
ListView {
  model: ScriptModel {
    values: [...NetworkService.networkList].sort((a, b) => b.strength - a.strength)
    objectProp: "name"            // compare JS objects by this key (identity)
  }
  delegate: NetworkRow {
    required property var modelData
    net: modelData
  }
}
```

What the properties do (from the Quickshell 0.3.2 source):

- `values`: the list to reflect. **Must not contain duplicates**, or behaviour is undefined.
- `objectProp`: for plain JS objects, the key that identifies "the same entry". Without it,
  `{name: "home", strength: 40}` and `{name: "home", strength: 60}` are different entries, so the
  row would be destroyed and recreated. With `objectProp: "name"` they count as the same entry.
- `comparisonMode`: `ObjectComparison.Structure` (default, compares records/arrays by content) or
  `ObjectComparison.Identity` (strict `===`, faster; fine for lists of QObjects from Quickshell).
- The delegate gets one role: `modelData`.

Two practical notes from the docs:

- Quickshell's lists are **read-only**, and `sort()` sorts in place. Copy first:
  `[...list].sort(…)` or `list.slice().sort(…)`.
- Wrap `someObjectModel.values.filter(…)`, not `someObjectModel.filter(…)`. Reading `.values`
  is what makes the binding update.

Finally, **don't keep per-row UI state inside the delegate** if you can avoid it. Which row is
expanded, or a half-typed password, belongs on the page, keyed by the entry's id
(`property string expandedName`). Then even a full reset can't lose it.

---

### 5.6 Sizing a ListView

A `ListView` has **no useful implicit size**: it's a viewport and doesn't know how big you want
it. In the Island Shell, where everything sizes from content upwards, that's a problem. Derive it
from `contentHeight` and **cap** it:

```qml
ListView {
  id: list
  implicitWidth: 300
  implicitHeight: Math.min(contentHeight, 320)    // grows with content, scrolls beyond 320 px
  clip: true
  boundsBehavior: Flickable.StopAtBounds          // no rubber-band overscroll in a shell panel
  model: 30
  delegate: Text { required property int index; text: "Item " + index; color: "white"; height: 24 }
}
```

- `contentHeight` is the total height of all delegates plus spacing. For delegates that aren't
  created yet, the ListView **estimates** it from the ones it has seen, so give delegates a
  consistent height for stable sizing. // VERIFY estimation details for variable-height delegates
- Inside a `ColumnLayout`, use `Layout.preferredHeight: Math.min(list.contentHeight, 320)`
  instead of `implicitHeight`.
- The project keeps the cap as a token: `Math.min(contentHeight, Config.cp.maxListHeight)`.

---

### 5.7 Loader: create UI only when needed

Everything you declare in QML exists from startup to shutdown, even if it's hidden.
`visible: false` stops painting, but the objects, their bindings, timers and processes are still
there. A **`Loader`** creates its content only while it's `active`, and **destroys it** when it
isn't.

```qml
Loader {
  id: panelLoader
  active: root.panelOpen               // false → the item is destroyed and memory freed
  sourceComponent: panelComponent      // an inline Component (no file I/O)
}

Component {
  id: panelComponent
  Rectangle { implicitWidth: 260; implicitHeight: 160; radius: 20; color: "#1c1c1e" }
}
```

#### `source` vs `sourceComponent`

```qml
Loader { source: "Panel.qml" }                        // a file, resolved relative to THIS file
Loader { sourceComponent: panelComponent }            // a Component declared somewhere in QML
Loader { sourceComponent: Panel {} }                  // ❌ that's an instance, not a Component
Loader { sourceComponent: Component { Panel {} } }    // ✅ wrap it
```

Changing `source`/`sourceComponent` destroys the previous item and creates the new one.
`sourceComponent` is preferred for things defined in the same file. `source` is handy for one
file per view, with `setSource(url, { prop: value })` when the loaded root has **required
properties** (a plain `source:` can't fill them, and creation fails).

#### Sizing

If you don't size the Loader, it takes the size of its item. If you *do* size it (width, height,
anchors), the item is resized to the Loader. For implicit-size-driven UI, leave the Loader
unsized and read its `implicitWidth`/`implicitHeight` (or `item.implicitWidth`).

#### `item`, `status` and `asynchronous`

```qml
Loader {
  id: heavy
  active: root.showHeavy
  asynchronous: true                   // build it in the gaps between frames: no UI freeze
  source: Qt.resolvedUrl("HeavyView.qml")

  onStatusChanged: {
    if (status === Loader.Ready) console.log("ready, size", item.implicitWidth, item.implicitHeight)
    if (status === Loader.Error) console.warn("failed to load", source)
  }
}
```

- `status` is `Loader.Null` (inactive or empty), `Loader.Loading`, `Loader.Ready` or `Loader.Error`.
- `item` is the created object, or `null`. **Always guard**: `heavy.item?.someProperty ?? 0`.
- With `asynchronous: true`, `item` is `null` until `Ready`. The island waits for `Ready` before
  morphing, so it never morphs to the size of nothing ([chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)).
- Use async for heavy views (a big list, a wallpaper grid). Keep it synchronous for small things
  whose first frame must be right.
- Quickshell 0.3.0/0.3.1 fixed async loaders after reload and a crash when reloading during an
  async load. Use 0.3.2.

#### Fade out, *then* unload

Combine [chapter 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation)'s fade with the Loader. Keep it active **while it's fading out**:

```qml
Loader {
  id: panel
  property bool shown: root.panelOpen
  active: shown || opacity > 0           // stays alive until the fade-out finishes
  opacity: shown ? 1 : 0
  visible: opacity > 0
  enabled: shown
  Behavior on opacity { NumberAnimation { duration: panel.shown ? 220 : 120 } }
  sourceComponent: panelComponent
}
```

The island's view loaders use exactly this rule: *active = current ‖ fading*.

#### `Loader` vs Quickshell's `LazyLoader`

`Loader` is a QtQuick **Item**, so it can only load Items inside a window. To create and destroy
*windows* (`PanelWindow`, `PopupWindow`) on demand, Quickshell has `LazyLoader`. That's [chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland).
The rule of thumb is: Loader for items, LazyLoader for windows, and never toggle a `PanelWindow`'s
`visible` to show or hide UI.

---

### 5.8 Lifecycle: `Component.onCompleted` and `Component.onDestruction`

Every QML object has an attached `Component` with two signals:

```qml
Item {
  Component.onCompleted:   console.log("created; bindings are set up")
  Component.onDestruction: console.log("about to be destroyed")
}
```

- `onCompleted` runs after the object and its properties are set up. Use it for "start
  something": request a scan, focus a field, enable a `Behavior` after the first layout.
- `onDestruction` runs before the object is destroyed. Use it to **stop what you started**.
- The order in which different objects' `onCompleted` handlers run is **undefined**. Don't rely on
  a sibling having completed first.

Combined with a `Loader`, this gives the shell's "work only while visible" pattern:

```qml
// inside a page that is loaded only while shown
Component.onCompleted:   NetworkService.requestScan()   // page opened → start scanning
Component.onDestruction: NetworkService.releaseScan()   // page unloaded → stop
```

No booleans to keep in sync. The page's existence *is* the state.

---

### 5.9 `Qt.resolvedUrl`: file-relative paths

Relative URLs in a `url`-typed property (`Image.source`, `Loader.source`) resolve relative to
**the file where the binding is written**. That breaks when a path travels through a
`string`/`var` property into another file:

```qml
// shell.qml
MyIcon { path: "icons/wifi.svg" }   // a `string` property on your component…

// MyIcon.qml (in a subdirectory, components/)
Image { source: root.path }            // …resolved relative to components/ → wrong file
```

`Qt.resolvedUrl()` turns a relative path into an absolute URL **at the place you call it**:

```qml
MyIcon    { path: Qt.resolvedUrl("icons/wifi.svg") }   // ✅ absolute file:///…/learn/icons/wifi.svg
Loader    { source: Qt.resolvedUrl("Panel.qml") }       // explicit, same result as "Panel.qml" here
```

For paths relative to the config root rather than the current file, Quickshell also offers
`Quickshell.shellPath("icons/wifi.svg")` ([chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)).

---

### 5.10 Mini result: IconButton, a list and a loaded panel

**`IconButton.qml`**

```qml
// ~/.config/quickshell/learn/IconButton.qml
import QtQuick

Item {
  id: root

  required property string icon                  // Material Symbols name, e.g. "wifi"
  property string label: ""                      // optional tooltip-ish text, unused visually here
  property bool active: false
  property int size: 32

  readonly property bool hovered: hover.hovered

  signal clicked()

  implicitWidth: size
  implicitHeight: size

  Rectangle {
    anchors.fill: parent
    radius: height / 2
    color: root.active ? "#0a84ff" : root.hovered ? "#3a3a3c" : "#2c2c2e"
    scale: tap.pressed ? 0.92 : 1
    Behavior on color { ColorAnimation { duration: 150 } }
    Behavior on scale { NumberAnimation { duration: 150; easing.type: Easing.OutCubic } }
  }

  Text {
    anchors.centerIn: parent
    text: root.icon
    font.family: "Material Symbols Rounded"
    font.pixelSize: Math.round(root.size * 0.6)
    color: "#f2f2f7"
  }

  HoverHandler { id: hover; cursorShape: Qt.PointingHandCursor }
  TapHandler {
    id: tap
    gesturePolicy: TapHandler.ReleaseWithinBounds
    onTapped: root.clicked()
  }
}
```

**`Panel.qml`**: loaded on demand, with a list and lifecycle logging.

```qml
// ~/.config/quickshell/learn/Panel.qml
import QtQuick
import Quickshell

Rectangle {
  id: root

  property var items: []                         // passed in by whoever creates the panel

  implicitWidth: 260
  implicitHeight: list.implicitHeight + 24
  radius: 20
  color: "#1c1c1e"

  ListView {
    id: list
    x: 12; y: 12
    width: parent.width - 24
    implicitHeight: Math.min(contentHeight, 200)
    clip: true
    spacing: 4
    boundsBehavior: Flickable.StopAtBounds

    model: ScriptModel {
      values: [...root.items].sort((a, b) => a.name.localeCompare(b.name))
      objectProp: "name"
    }

    delegate: Rectangle {
      required property var modelData
      required property int index
      width: ListView.view.width
      height: 32
      radius: 8
      color: index % 2 ? "#232325" : "#2c2c2e"

      Text {
        anchors.verticalCenter: parent.verticalCenter
        x: 10
        text: modelData.name + "  ·  " + modelData.value
        color: "#f2f2f7"
      }
      Component.onCompleted: console.log("row created:", modelData.name)
    }
  }

  Component.onCompleted:   console.log("Panel created")
  Component.onDestruction: console.log("Panel destroyed")
}
```

**`shell.qml`**

```qml
// ~/.config/quickshell/learn/shell.qml
import QtQuick
import Quickshell

PanelWindow {
  id: win
  anchors.top: true
  implicitWidth: 400
  implicitHeight: 300
  color: "transparent"
  exclusiveZone: 0

  property bool panelOpen: false
  property var items: [
    { name: "Wi-Fi", value: "home" },
    { name: "Bluetooth", value: "off" },
    { name: "Battery", value: "84 %" }
  ]

  Column {
    anchors.horizontalCenter: parent.horizontalCenter
    y: 8
    spacing: 8

    Row {
      anchors.horizontalCenter: parent.horizontalCenter
      spacing: 8

      // a Repeater over a JS array, creating IconButtons
      Repeater {
        model: [
          { icon: "wifi",           action: "wifi" },
          { icon: "bluetooth",      action: "bt" },
          { icon: "dark_mode",      action: "theme" }
        ]
        delegate: IconButton {
          required property var modelData
          icon: modelData.icon
          onClicked: console.log("action:", modelData.action)
        }
      }

      IconButton {
        icon: win.panelOpen ? "close" : "menu"
        active: win.panelOpen
        onClicked: win.panelOpen = !win.panelOpen
      }

      IconButton {
        icon: "add"
        // reassign (don't push) so the binding chain notices; ScriptModel keeps old rows alive
        onClicked: win.items = win.items.concat([{ name: "Item " + win.items.length, value: "new" }])
      }
    }

    Loader {
      id: panel
      anchors.horizontalCenter: parent.horizontalCenter
      property bool shown: win.panelOpen
      active: shown || opacity > 0
      opacity: shown ? 1 : 0
      visible: opacity > 0
      enabled: shown
      Behavior on opacity { NumberAnimation { duration: panel.shown ? 220 : 120 } }

      // an inline Component wrapping the file's type, so `items` stays a live binding
      sourceComponent: Component { Panel { items: win.items } }
    }
  }
}
```

Run it and watch the log:

- Toggle the panel: "Panel created" … "Panel destroyed" appear. The panel truly unloads after
  the fade.
- Press **add** with the panel open: only **one** "row created" line appears per press. The
  existing rows survive thanks to `ScriptModel` + `objectProp`.
- Now replace the `ScriptModel` with `model: [...root.items].sort(…)` and press add again: every
  row is recreated. That's the reset you avoided.

> Why `sourceComponent: Component { Panel { … } }` instead of `source: "Panel.qml"`? With
> `source` you can only pass *initial* values (`setSource(url, { items: win.items })`), which are
> copied once. Declaring the instance inside a `Component` keeps `items: win.items` a real binding,
> so new items reach the open panel.

---

### Try it

1. Turn `IconButton` into a `FocusScope` and add `Keys.onReturnPressed: root.clicked()` so it's
   keyboard-usable.
2. Add a `default property alias` to `Panel.qml` so the caller can put extra items under the list.
3. Rewrite the three-button `Repeater` with an inline `component ActionButton: IconButton { … }`
   that has `required property string action`.
4. Give the panel a "selected row" that survives adding items. Store `selectedName` on the panel,
   not on the delegate.
5. Change `Panel` to load with `asynchronous: true` and log `status` changes. When is `item` non-null?
6. Replace the JS array with a `ListModel`, using `append()` on add. Which delegate roles do you
   need to `require` now?

---

### Common mistakes

❌ `iconButton.qml` and `iconButton {}`.
✅ `IconButton.qml` and `IconButton {}`. Types are PascalCase.

❌ A delegate with `required property string name` that still uses `index`.
✅ Once you declare any required property, also declare `required property int index` (and `modelData`).

❌ `model: list.filter(…).sort(…)` for data that updates, so every delegate is destroyed and recreated.
✅ `model: ScriptModel { values: [...list].filter(…).sort(…); objectProp: "id" }`.

❌ `Hyprland.workspaces.values.sort(…)`, which sorts a read-only list in place.
✅ `[...Hyprland.workspaces.values].sort(…)`.

❌ `items.push(x)`: the view never updates, because mutating a `var` doesn't notify.
✅ `items = items.concat([x])`.

❌ `ListView { }` inside an implicit-size layout, so it collapses to height 0.
✅ `implicitHeight: Math.min(contentHeight, max)` plus `clip: true`.

❌ `visible: false` to "close" a heavy panel, which keeps all its objects, timers and scans alive.
✅ A `Loader` with `active: shown || opacity > 0`.

❌ `sourceComponent: Panel {}`.
✅ `sourceComponent: Component { Panel {} }`, or `source: "Panel.qml"`.

❌ `loader.item.width` while loading asynchronously, which gives a TypeError on `null`.
✅ Check `status === Loader.Ready`, or write `loader.item?.width ?? 0`.

❌ `onActivated: console.log(text)` (implicit signal parameter).
✅ `onActivated: t => console.log(t)`.

---

### Check yourself

1. What's the difference between `property`, `required property` and `readonly property`, and
   when would you use each?
2. Why do delegates often stop finding `index` after you add one `required property`?
3. You show 30 Wi-Fi networks sorted by strength. Every strength update collapses the expanded row.
   What's happening, and what are the two fixes?
4. Why does `ListView { implicitHeight: Math.min(contentHeight, 320) }` need `clip: true`?
5. What's the difference between `visible: false` and `Loader.active: false`?
6. Why is `Component.onCompleted`/`onDestruction` a good place to start/stop a scan in a loaded page?

<details>
<summary>Answers</summary>

1. `property` is public and settable, with a default. `required property` must be supplied by the
   user, or creation fails; use it for delegate data and anything the component can't work
   without. `readonly property` is visible outside but can't be assigned; use it for derived
   values and service state.
2. When a delegate declares any required property, QML stops injecting the implicit context names
   (`index`, `model`, `modelData`). You have to declare them as required too.
3. The model is a new JS array every time, so the view resets and recreates every delegate,
   losing their local state. Fix 1: wrap it in `ScriptModel { values: …; objectProp: "name" }` so
   only changed entries are touched. Fix 2: keep the "expanded" state on the page, keyed by
   network name, not in the delegate.
4. Once content exceeds 320 px, the ListView scrolls. Without clipping, delegates outside the
   viewport still paint over whatever is around the list.
5. `visible: false` only stops painting. The objects, bindings, timers and processes still exist.
   `active: false` destroys the item and frees it.
6. The page exists only while it's loaded, so tying work to its creation and destruction means
   the work runs exactly while the page is shown, with no extra state to keep in sync.

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 4](Chapter-04-Interaction-and-animation.md#chapter-4--interaction--animation) · [Next: Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland)
