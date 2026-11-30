## Chapter 2 — The QML language

### Goals

By the end of this chapter you will:

- read a QML file as a **tree of objects** and know what `parent`, children and `id` mean;
- declare properties with the right **type** (`int`, `real`, `string`, `bool`, `color`, `var`, `list`, `url`, `date`);
- understand **bindings**, the core idea of QML, and how an assignment from JavaScript **breaks** one;
- write JavaScript expressions, functions with **type annotations**, and signal handlers;
- react to **property change signals** and to signals of other objects with `Connections`;
- use `console.log`, `?.` and `??` to debug code that runs into `null`;
- build a **clock label that updates itself**.

### Prerequisites

- [Chapter 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell): `qs -c learn` running, and the hello bar working.
- Basic programming in any language. If you know some JavaScript, even better, but it isn't required.

All snippets in this chapter go into `~/.config/quickshell/learn/shell.qml`. They use a
`PanelWindow` as a "canvas" at the top of the screen and print to the terminal.

---

### 2.1 Why "declarative"?

In an imperative toolkit you write *steps*: create a label, set its text, and every minute
update the text. In QML you write *what things are*, and the engine keeps it true:

```qml
Text { text: "Volume: " + audio.volume }   // "the text IS this", forever
```

You don't write code that updates the label when the volume changes. The engine knows the
text depends on `audio.volume` and re-evaluates it whenever that changes. This is called a
**binding**, and it's the most important idea in this chapter. Most of the Island Shell is
bindings: the bar shows `AudioService.volume`, the island's width follows the current view's
width, and so on.

### 2.2 The object tree

A QML file describes **one root object** with nested **child objects**:

```qml
import QtQuick
import Quickshell

PanelWindow {                              // root object
    anchors { top: true; left: true; right: true }
    implicitHeight: 40
    color: "#1e1e2e"

    Rectangle {                            // child of the window's content
        id: box
        x: 10; y: 5
        width: 120; height: 30
        color: "#3a3a4a"

        Text {                             // child of the Rectangle
            anchors.centerIn: parent       // 'parent' is the Rectangle
            text: "child of box"
            color: "white"
        }
    }
}
```

Each `TypeName { … }` block creates **one object**. Inside the braces you write:

- **property assignments**: `name: value` (`x: 10`);
- **child objects**: another `TypeName { … }`;
- **declarations**: new properties, signals and functions (sections 2.3, 2.6 and 2.7);
- **signal handlers**: `onSomething: …` (section 2.6).

Several assignments can go on one line separated by `;`.

The nesting is a real tree that you can access at runtime. A visual item has a `parent` and
`children`. Children are drawn **on top of** their parent, and their `x`/`y` are **relative to
the parent** (more in [Chapter 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout)). When a parent is destroyed, its children go with it.

Child blocks end up in a **default property**. For items that's `data`, which sorts them into
`children` (visual items) and `resources` (everything else, such as a `Timer`). That's why you
can put a `Timer { }` inside a `Rectangle` even though a timer isn't visual.

### 2.3 Properties and their types

Every type has built-in properties (`Rectangle` has `color`, `radius`, …). You can **declare
your own** with `property <type> <name>: <initial value>`:

```qml
import QtQuick
import Quickshell

PanelWindow {
    id: bar
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    property int    count: 3                    // whole numbers
    property real   ratio: 0.75                 // floating point (also: double)
    property string title: "Wi-Fi"              // text
    property bool   enabled2: true              // true / false
    property color  accent: "#0a84ff"           // a color; strings are converted
    property url    iconFile: "icons/wifi.svg"  // resolved RELATIVE TO THIS FILE
    property date   started: new Date()         // a date + time
    property var    anything: ({ name: "eth0", up: true })   // any JS value
    property list<string> names: ["a", "b"]     // typed list   // VERIFY needs Qt ≥ 6.4 for value-type lists
    property list<Item> extraItems              // list of objects

    Component.onCompleted: {
        console.log(count, ratio, title, accent, iconFile)
        console.log(anything.name, names.length, started.getFullYear())
    }
}
```

What each type is for:

| Type | Use it for | Notes |
|---|---|---|
| `int` | counts, pixel sizes, ids | assigning `2.7` stores `2` |
| `real` / `double` | ratios, volume (0–1), animation progress | |
| `string` | labels, names, paths | |
| `bool` | flags: `open`, `muted`, `active` | |
| `color` | colors | `"#RRGGBB"` or **`"#AARRGGBB"`** (alpha *first*), `"transparent"`, `Qt.rgba(r,g,b,a)` |
| `url` | files and images | a relative string is resolved against the `.qml` file's folder |
| `date` | timestamps | it's a JS `Date` |
| `var` | objects, arrays, anything | flexible but **not observed inside** (see below) |
| `list<T>` | lists of objects or values | |
| `font`, `point`, `size`, `rect` | grouped values | `Qt.font({...})`, `Qt.size(w, h)` |

Two rules worth knowing early:

1. **Typed beats `var`.** Use `int`/`bool`/`string` when you can. The engine checks the values,
   qmlls can autocomplete, and bindings are faster.
2. **A `var` holding an array or object only notifies when you replace it**, not when you
   mutate it. `list.push(x)` changes the array, but nobody hears about it.

```qml
property var items: []

function addBad(x)  { items.push(x) }                 // ❌ UI never updates
function addGood(x) { items = items.concat([x]) }     // ✅ new array → change signal
```

#### Readonly and required (preview)

```qml
readonly property bool isEmpty: title === ""    // derived value; can't be assigned from outside
required property var modelData                 // the creator MUST supply it (Chapter 5)
```

The Island Shell uses `readonly property` a lot: services expose state that views may *read*
but never *write*.

### 2.4 `id`: naming an object

An `id` gives an object a name **you can use anywhere in the same file**:

```qml
import QtQuick
import Quickshell

PanelWindow {
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    Text {
        id: label
        text: "hello"
        color: "white"
    }
    Text {
        x: label.width + 10                 // refers to the first Text by its id
        text: "length = " + label.text.length
        color: "#8e8e93"
    }
}
```

Rules:

- An `id` starts with a lowercase letter or `_`, and isn't in quotes.
- It's **not a property**. You can't change it at runtime, and other files can't see it.
- It's scoped to **one file** (one *component*). Inside `Pill.qml`, `root` means Pill's root,
  even if the file that uses Pill also has a `root`.
- Convention: call the root object of every file `root`. The project does this everywhere.

### 2.5 Bindings vs assignments

This is the section to read twice.

#### A binding is an expression after a `:`

```qml
width: label.implicitWidth + 20
```

That isn't "set width to 70". It means **"width is always label's implicitWidth plus 20."** The
engine records which properties the expression **read** (`label.implicitWidth`), and when any of
them changes, it re-runs the expression. Any JS expression works:

```qml
color: muted ? "#8e8e93" : "#f2f2f7"
text: count === 1 ? "1 network" : count + " networks"
visible: title.length > 0 && !hidden
opacity: Math.min(1, volume * 2)
```

For longer logic, use a **block** with a `return`:

```qml
text: {
    if (battery < 0) return "no battery"
    const pct = Math.round(battery * 100)
    return pct + "%" + (charging ? " ⚡" : "")
}
```

#### An assignment in JavaScript is a one-off

Inside a function or a signal handler, `=` is normal JavaScript. It sets the value **once**, and
**it destroys any binding that was on that property**:

```qml
import QtQuick
import Quickshell

PanelWindow {
    id: root
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    property int volume: 40

    Text {
        id: label
        text: "volume " + root.volume       // binding
        color: "white"
    }

    Timer {
        interval: 1000; running: true; repeat: true
        onTriggered: {
            root.volume += 5                 // fine: volume had no binding
            if (root.volume === 60)
                label.text = "frozen!"       // ← breaks label's binding for good
        }
    }
}
```

Watch the bar. It counts 45, 50, 55, then shows `frozen!` and **stays frozen** although
`volume` keeps rising. The binding on `label.text` is gone. QML doesn't warn you about this.

This is the bug behind most "my UI stopped updating" reports. The project rule (PRACTICES §4):

```qml
// ❌ The UI writes its own displayed value → binding gone after the first click
Switch { checked: NetworkService.wifiEnabled; onClicked: checked = !checked }

// ✅ The UI asks the service to change; the binding re-reads the new state
Switch { checked: NetworkService.wifiEnabled; onToggled: NetworkService.setWifiEnabled(checked) }
```

**Data flows one way:** service → binding → UI. User actions call **functions** on the
service. You'll build this structure in [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state).

#### Restoring a binding on purpose: `Qt.binding`

If you really need to set a *new* binding from JavaScript, wrap the expression in a function:

```qml
onTriggered: label.text = Qt.binding(() => "volume " + root.volume)   // a binding again
```

You'll rarely need this. Usually the better fix is to not assign in the first place.
([Chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) shows the `Binding` element, the declarative tool for "bind only when X".)

### 2.6 Signals and handlers

A **signal** is an event an object announces: "I was clicked", "the timer fired", "my width
changed". A **handler** is code that runs when it happens. For a signal `foo`, the handler is
called `onFoo` (capital first letter):

```qml
Timer {
    interval: 1000; running: true; repeat: true
    onTriggered: console.log("tick")          // handler for the 'triggered' signal
}
```

#### Signals with arguments

When a signal carries values, take them as **function parameters**. Use an arrow function or
`function(…)`, never "magic" names:

```qml
// a MouseArea's 'clicked' signal passes a mouse event (Chapter 4 covers MouseArea)
MouseArea {
    anchors.fill: parent
    onClicked: mouse => console.log("clicked at", mouse.x, mouse.y)
}
```

Older code writes `onClicked: console.log(mouse.x)` and relies on an *injected* `mouse`
variable. That's deprecated in Qt 6 and prints a warning. Always name the parameter.

#### Your own signals

```qml
import QtQuick
import Quickshell

PanelWindow {
    id: root
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    signal pageRequested(string page)                       // declare
    onPageRequested: page => console.log("navigate to", page)   // handle

    Timer {
        interval: 2000; running: true
        onTriggered: root.pageRequested("wifi")              // emit = call it like a function
    }
}
```

#### Property change signals: free for every property

**Every property automatically has a `<name>Changed` signal.** So you can write
`on<Name>Changed` for any property, built-in or your own:

```qml
property int volume: 40
onVolumeChanged: console.log("volume is now", volume)

Text {
    id: label
    text: "hi"
    onWidthChanged: console.log("label width:", width)       // built-in property
    onTextChanged:  console.log("label text:", text)
}
```

These handlers are good for **side effects**: logging, starting a timer, calling a service.
They're bad for computing **other properties**. If you write `onVolumeChanged: label.text = …`,
you've rebuilt a binding by hand, badly. Prefer the binding.

#### `Component.onCompleted` and `onDestruction`

`Component` is an **attached object** that every object has. Its two signals mark the
lifecycle:

```qml
Component.onCompleted:   console.log("created; all properties are set")
Component.onDestruction: console.log("about to be destroyed")
```

The project uses them to start and stop background work (e.g. a Wi-Fi scan) when a view
appears and disappears.

### 2.7 Functions, with type annotations

Declare functions inside any object. They can see that object's properties and every `id` in
the file:

```qml
import QtQuick
import Quickshell

PanelWindow {
    id: root
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    property real volume: 0.42

    function percent(v: real): string {
        return Math.round(v * 100) + "%"
    }

    function clamp(v: real, lo: real, hi: real): real {
        return Math.max(lo, Math.min(hi, v))
    }

    Text {
        text: "Vol " + root.percent(root.volume)     // calling a function in a binding is fine
        color: "white"
    }

    Component.onCompleted: console.log(clamp(1.7, 0, 1))   // 1
}
```

Why annotate (`v: real`, `: string`)?

- **qmlls and the compiler understand them**, so you get better warnings and faster code.
- **Since Qt 6.7 they are enforced**: arguments are coerced to the declared type when the
  function is called.
- **Quickshell's `IpcHandler` requires them.** A function with an unannotated argument or return
  type is simply *not registered* for `qs ipc call` ([Chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)). Get into the habit now.

Usable annotation types: `int`, `real`, `string`, `bool`, `color`, `var`, `void` (return
only), and object type names such as `Item`.

Note that bindings that call a function **still track dependencies**. `root.volume` is read
during the call, so the text updates when the volume changes.

### 2.8 `Connections`: listening to someone else

A handler like `onVolumeChanged` only works **inside the object that has the signal**. To react
to signals of an object declared somewhere else, a singleton service for instance, use
`Connections`:

```qml
import QtQuick
import Quickshell

PanelWindow {
    id: root
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    Timer {
        id: ticker
        interval: 1000; running: true; repeat: true
    }

    Connections {
        target: ticker                         // whose signals we listen to
        function onTriggered() {               // the function syntax, one per signal
            console.log("ticker fired")
        }
        function onRunningChanged() {
            console.log("running:", ticker.running)
        }
    }
}
```

Always use **`function onSignalName(args) { … }`** inside `Connections`. The old style
(`onTriggered: …` directly inside `Connections`) is deprecated and warns.

Later this becomes:

```qml
Connections {
    target: AudioService
    function onVolumeChanged() { IslandController.showOsd("volume") }
}
```

`target` can itself be a binding, and can be `null`. Then nothing is connected, and no error is
reported. That's handy when the target appears later (a Pipewire device, say).

### 2.9 `console.log` and null-safety

#### Logging

```qml
console.log("plain", 42, true)                       // several args, space-separated
console.info("info"); console.warn("warn"); console.error("error")
console.log(`templated: ${root.volume}`)             // JS template strings work
console.log(JSON.stringify({ a: 1, b: [2, 3] }))     // objects: stringify them
```

Logging a QML object prints something like `QQuickText(0x55…)`. Log the *properties* you care
about instead.

#### `?.` and `??`

Many system objects in Quickshell **don't exist yet** at startup: the focused Hyprland monitor,
the default audio sink, the battery. Reading a property of `null` throws a `TypeError` and the
binding gives `undefined`. Two operators fix that:

- `a?.b` (**optional chaining**): if `a` is `null`/`undefined`, the whole thing is `undefined`
  instead of an error.
- `x ?? y` (**nullish coalescing**): `x`, unless it is `null`/`undefined`, then `y`.

```qml
import QtQuick
import Quickshell

PanelWindow {
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    property var sink: null                     // pretend: not ready yet
    property int count: 0

    Text {
        // ❌ text: "Vol " + sink.volume         → TypeError: Cannot read property 'volume' of null
        text: "Vol " + Math.round((sink?.audio?.volume ?? 0) * 100) + "%"     // ✅ "Vol 0%"
        color: "white"
    }

    Component.onCompleted: {
        console.log(count || 10)    // 10 ← || treats 0 as "missing"!
        console.log(count ?? 10)    // 0  ← ?? only replaces null/undefined
    }
}
```

Prefer `??` over `||` for defaults. A volume of `0` or an empty string `""` is a real value, not
a missing one.

### 2.10 Mini result: a clock label that updates itself

Quickshell has a `SystemClock` object. It exposes the current `date` and fires a change signal
exactly when the minute (or second) changes, so you don't need a polling timer.

```qml
import QtQuick
import Quickshell

PanelWindow {
    id: root
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    property bool use24h: true

    SystemClock {
        id: clock
        precision: SystemClock.Minutes      // wake up once a minute, not once a second
    }

    function formatTime(d: date, h24: bool): string {     // VERIFY `date` as annotation; use `var` if qmlls complains
        return Qt.formatDateTime(d, h24 ? "HH:mm" : "h:mm AP")
    }

    Text {
        anchors.centerIn: parent
        text: root.formatTime(clock.date, root.use24h)    // a binding: re-runs when clock.date changes
        color: "#f2f2f7"
        font.family: "Inter"
        font.pixelSize: 14
        onTextChanged: console.log("clock now shows", text)
    }

    // flip 12h/24h every 5 s, to prove the binding follows BOTH inputs
    Timer {
        interval: 5000; running: true; repeat: true
        onTriggered: root.use24h = !root.use24h     // assigning use24h is fine: it has no binding
    }
}
```

Notice what's **not** there: no code that "updates the label". The text is a function of
`clock.date` and `use24h`, and the engine does the rest. In the real shell, `use24h` will be
`Config.clock24h`, read from a JSON settings file. Change the file and the clock re-formats
itself.

---

### Try it

1. In the clock, switch `precision` to `SystemClock.Seconds` and the format to `"HH:mm:ss"`. Add
   `onTextChanged` logging and confirm it fires once per second.
2. Add a `property int ticks: 0` and a `Timer` that increments it. Show it in a `Text` with a
   binding. Then add a line in the timer that assigns that `Text`'s `text` directly when
   `ticks === 5`. Watch the binding die. Then fix it with `Qt.binding`.
3. Declare `signal volumeStep(int delta)` on the root. Emit it from a `Timer` with `+5`, and keep a
   `property int volume` in range 0–100 using a typed `clamp` function in the handler.
4. Replace the timer's handler in exercise 3 with a separate `Connections { target: root; … }`
   using the function syntax.
5. Create `property var sink: null` and display `sink?.description ?? "No output"`. After 3
   seconds, assign `sink = { description: "Speakers" }` from a Timer and watch the text update.
   Then try mutating it instead (`sink.description = "Headphones"`) and see that nothing
   happens. Explain why.

### Common mistakes

❌ Assigning to a bound property from JS (the binding disappears silently):
```qml
Text { id: t; text: "Vol " + volume }
Timer { onTriggered: t.text = "Muted" }
```
✅ Make the binding express every case:
```qml
Text { text: muted ? "Muted" : "Vol " + volume }
```

---

❌ Recomputing a value in a change handler:
```qml
property int count
onCountChanged: label.text = count + " items"
```
✅ Bind it:
```qml
Text { id: label; text: root.count + " items" }
```

---

❌ Mutating a `var` array or object:
```qml
networks.push(net)               // no change signal → UI doesn't update
```
✅ Replace it:
```qml
networks = networks.concat([net])
```

---

❌ Injected signal parameters / old Connections syntax:
```qml
MouseArea { onClicked: console.log(mouse.x) }
Connections { target: svc; onReady: doIt() }
```
✅
```qml
MouseArea { onClicked: mouse => console.log(mouse.x) }
Connections { target: svc; function onReady() { doIt() } }
```

---

❌ `||` for defaults, and unguarded access to things that may be `null`:
```qml
text: Math.round(Pipewire.defaultAudioSink.audio.volume * 100) || "?"
```
✅
```qml
text: Math.round((Pipewire.defaultAudioSink?.audio?.volume ?? 0) * 100) + "%"
```

---

❌ `#RRGGBBAA` colors (that's CSS, not QML):
```qml
color: "#14141680"            // QML reads 14 as alpha → almost invisible
```
✅
```qml
color: "#80141416"            // #AARRGGBB
```

### Check yourself

1. What's the difference between `width: parent.width / 2` in a QML block and `width = parent.width / 2` in a function?
2. You wrote `onVolumeChanged: label.text = "Vol " + volume`. What's a better way, and why?
3. Why does `items.push(x)` on a `property var items` not update a `Repeater` that uses `items` as its model?
4. When should you use `Connections` instead of writing `onSomething:` directly?
5. Why should every function in an `IpcHandler` have type annotations?
6. `property int brightness: 0`. What do `brightness || 50` and `brightness ?? 50` evaluate to?

<details>
<summary>Answers</summary>

1. The first is a **binding**: width stays half of the parent's width, re-evaluated whenever the parent's width changes. The second is a one-time **assignment**, and it also removes any binding that was on `width`.
2. Bind the text: `Text { text: "Vol " + root.volume }`. A binding is shorter, can't get out of sync, and doesn't risk being broken by another assignment. Change handlers are for side effects, not for deriving values.
3. Mutating the array doesn't emit `itemsChanged`. Only assigning a new value does. Use `items = items.concat([x])`.
4. When the signal belongs to an object declared **elsewhere** (another file, a singleton service, a Quickshell object). Handlers written as `onX:` only work inside the object that owns the signal.
5. Quickshell only registers IPC functions whose arguments and return type are annotated with supported types. Without them, the function doesn't show up in `qs ipc show` and can't be called.
6. `brightness || 50` → `50` (0 is falsy, so it's treated as missing). `brightness ?? 50` → `0` (0 is a real value).

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell) · [Next: Chapter 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout)
