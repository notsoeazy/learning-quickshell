## Chapter 14 — Control panel, routing & IPC

### Goals

In [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) the island learned to morph between whole **views**. Now we give one view, the
control panel, **pages**, and wire up everything that makes it feel finished:

- `views/ControlPanel.qml`: a page host with **one** `Loader`, a **frozen page** `Binding`, and a
  size hold so page changes never shrink-then-grow.
- The routing model: `IslandController.navigate(page)` and `back()` (page → home → closed), plus
  deep links over IPC (`openPage controlPanel wifi`) that still go **back to home**.
- Shared components: `IconButton`, `PageHeader` (back arrow), `Tile`, `ListRow`.
- `HomePage` with quick-toggle tiles and a volume slider.
- `WifiPage` and `BluetoothPage` with `ListView` + `ScriptModel`, and scanning that runs **only
  while the page exists** (`requestScan`/`releaseScan`).
- Keyboard focus modes and their trade-offs.
- The transient **OSD** that returns to whatever was open before.
- Recipes for adding a view or a page, and a testing checklist.

### Prerequisites

- [Chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) finished: `Island.qml`, `IslandController` (registry + `PersistentProperties`),
  `Ipc.qml` with the `island` target, focus grab and Escape.
- [Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders) (`ListView`, `ScriptModel`, inline `component`), [chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) (`Binding`), [chapter 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service)
  (`AudioService`, `OsdView`), [chapter 12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications) (`Quickshell.Networking`, `Quickshell.Bluetooth`).
- `components/MaterialIcon.qml` from Part III (an `icon` string property, Material Symbols font).

---

### 14.1 The routing model

The whole route is two strings in the controller:

```text
IslandController.view === "controlPanel"      which view
IslandController.page === "home" | "wifi" | "bluetooth"     which page of it
```

There are exactly two ways to move (decision **D5**, one level only):

| Command | From | To |
|---|---|---|
| `navigate(page)` | home | `page` |
| `back()` | a sub-page | home |
| `back()` | home | closed (`view = "bar"`) |

`back()` doesn't remember history. It always goes to `homePage(view)`, the **first** entry in the
view's `pages` list. That is what makes deep links trivial: if IPC opens the panel straight on
`wifi`, back still lands on `home`, exactly as if you'd come from there.

```text
home ──navigate('wifi')──▶ wifi ──back()──▶ home ──back()/Esc──▶ collapsed
ipc: openPage controlPanel wifi ──────────▶ wifi
```

Register the pages in the controller. The control panel becomes a real registry entry (and the
[chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) `test` entry can go):

```qml
// island/IslandController.qml — inside `views`
    controlPanel: { source: Qt.resolvedUrl("../views/ControlPanel.qml"),
                    keyboard: "exclusive", pages: ["home", "wifi", "bluetooth"], keepAliveMs: 10000 },
```

You already wrote `navigate`, `back`, `homePage` and `hasPage` in [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island). Look at them again:

```qml
  function back() {                           // one level: page → home → closed
    const home = homePage(s.view)
    if (s.page && s.page !== home) { s.page = home; return "ok" }
    return close()
  }
  function navigate(page) {
    if (!hasPage(s.view, page)) return `unknown page: ${page}`
    s.page = page; return "ok"
  }
```

And `openPage(view, page)` sets view **and** page in one step. `open(view)` is just
`openPage(view, homePage(view))`. Finally, change the bar's background click from `test` to the
panel:

```qml
// views/BarView.qml
  MouseArea { anchors.fill: row; onClicked: IslandController.open("controlPanel") }
```

If you ever need deeper nesting, `REFERENCE.md` §2 describes the upgrade (`stack: list<string>`,
`navigate` pushes, `back` pops). Don't build it until a real page needs it.

---

### 14.2 Shared components

These four live in `components/` because two or more files use each of them. (A component used
in one file is an inline `component` instead.)

```qml
// components/IconButton.qml
import QtQuick
import qs

Rectangle {
  id: btn
  property string icon: ""
  signal clicked()
  implicitWidth: 32
  implicitHeight: 32                                  // ≥ 28 px hit target (TASKS T6.4)
  radius: Config.radius.control
  color: hover.hovered ? Qt.rgba(1, 1, 1, 0.10) : "transparent"
  Behavior on color { ColorAnimation { duration: Config.motion.short } }

  MaterialIcon { anchors.centerIn: parent; icon: btn.icon }
  HoverHandler { id: hover }
  TapHandler   { onTapped: btn.clicked() }
}
```

`PageHeader` is the back arrow + title that every sub-page starts with. A **default property
alias** lets a page drop extra controls (a switch) into the trailing slot:

```qml
// components/PageHeader.qml
import QtQuick
import QtQuick.Layouts
import qs
import qs.island

RowLayout {
  required property string title
  default property alias trailing: trailingSlot.data
  Layout.fillWidth: true
  spacing: Config.space.s

  IconButton { icon: "arrow_back"; onClicked: IslandController.back() }
  Text { text: title; font: Config.type.headline; color: Config.color.onSurface }
  Item { Layout.fillWidth: true }                   // spacer
  RowLayout { id: trailingSlot }                    // e.g. a Switch for Wi-Fi on/off
}
```

Notice the back button calls `IslandController.back()`, the same function as Escape and IPC
`back`. There is one way to go back, so they can never disagree.

`Tile` is a split quick-toggle: tap the icon to toggle, tap the label to open the page.

```qml
// components/Tile.qml
import QtQuick
import QtQuick.Layouts
import qs

Rectangle {
  id: tile
  property string icon: ""
  property string label: ""
  property bool checked: false
  signal toggled()                                  // icon half
  signal open()                                     // label half

  implicitWidth: 168
  implicitHeight: 56
  Layout.fillWidth: true
  radius: Config.radius.tile
  color: checked ? Config.color.accent : Qt.rgba(1, 1, 1, 0.08)
  Behavior on color { ColorAnimation { duration: Config.motion.short } }

  RowLayout {
    anchors.fill: parent                            // fine: this is inside a component, not a view root
    anchors.margins: Config.space.s
    spacing: Config.space.s
    Item {
      implicitWidth: 40; Layout.fillHeight: true
      MaterialIcon { anchors.centerIn: parent; icon: tile.icon }
      TapHandler { onTapped: tile.toggled() }
    }
    Item {
      Layout.fillWidth: true; Layout.fillHeight: true
      Text { anchors.verticalCenter: parent.verticalCenter; width: parent.width
             text: tile.label; elide: Text.ElideRight
             font: Config.type.body; color: Config.color.onSurface }
      TapHandler { onTapped: tile.open() }
    }
  }
}
```

`ListRow` is the generic list row (icon, title, subtitle) with a slot underneath for extra content,
such as a password field:

```qml
// components/ListRow.qml
import QtQuick
import QtQuick.Layouts
import qs

Item {
  id: row
  property string icon: ""
  property string title: ""
  property string subtitle: ""
  property bool highlighted: false
  default property alias extra: extraSlot.data
  signal clicked()

  implicitWidth: col.implicitWidth
  implicitHeight: col.implicitHeight

  ColumnLayout {
    id: col
    anchors { left: parent.left; right: parent.right }
    spacing: Config.space.xs
    RowLayout {
      Layout.fillWidth: true
      Layout.minimumHeight: 36
      spacing: Config.space.s
      MaterialIcon { icon: row.icon; visible: row.icon !== "" }
      ColumnLayout {
        Layout.fillWidth: true; spacing: 0
        Text { Layout.fillWidth: true; text: row.title; elide: Text.ElideRight; font: Config.type.body
               color: row.highlighted ? Config.color.accent : Config.color.onSurface }
        Text { visible: text !== ""; text: row.subtitle; font: Config.type.caption; color: Config.color.onSurfaceDim }
      }
      TapHandler { onTapped: row.clicked() }        // only the header row is tappable
    }
    ColumnLayout { id: extraSlot; Layout.fillWidth: true }
  }
}
```

The `TapHandler` sits on the header row, not on the whole item. Otherwise a tap inside the
password field would also toggle the row.

---

### 14.3 `ControlPanel.qml`: the page host

Start with the simplest version that works, then fix what breaks.

```qml
// views/ControlPanel.qml (version 1)
import QtQuick
import qs
import qs.island

Item {
  id: root
  // Page registry local to this view: id → file. Keep ids in sync with IslandController pages.
  readonly property var pages: ({
    home:      Qt.resolvedUrl("pages/HomePage.qml"),
    wifi:      Qt.resolvedUrl("pages/WifiPage.qml"),
    bluetooth: Qt.resolvedUrl("pages/BluetoothPage.qml"),
  })

  implicitWidth:  Math.max(Config.cp.width, pageLoader.item?.implicitWidth ?? 0)
  implicitHeight: Math.max(Config.cp.minHeight, pageLoader.item?.implicitHeight ?? 0)

  Loader {
    id: pageLoader
    width: root.implicitWidth
    asynchronous: false            // pages are small; sync avoids an empty frame between pages
    source: root.pages[IslandController.page] ?? root.pages.home
  }
}
```

Why **one** Loader for pages, when the island uses a Repeater of Loaders for views? Because the
point of pages is memory: when you're on `home`, the Wi-Fi page (and its scanning) must not exist.
A single Loader guarantees "only the current page exists": changing `source` destroys the old
page before creating the new one. You lose a cross-fade between pages, which is an acceptable
price. (If you want one later, copy the island's Repeater-of-Loaders pattern with
`active: isCurrent || opacity > 0`.)

`asynchronous: false` is deliberate. Pages are small, and a synchronous load means there's never
a frame where the panel is empty.

Note the view contract still holds: `ControlPanel`'s root reports its size from its content
(`implicitWidth/Height`) and never reads `parent`. The `Loader` gets an explicit `width` so the
page fills the panel's width, but its height flows **up** from the page.

Add a placeholder `views/pages/HomePage.qml` (any `ColumnLayout` with a `Text`) and the same for
wifi and bluetooth, then click the clock. The panel opens on home. So far, so good. Now two bugs.

---

### 14.4 Freezing the page while the panel closes

Open the panel, `navigate("wifi")` (via IPC: there are no tiles yet), then click outside.
Watch closely, in slow motion if you need to (multiply `Config.motion` by 5): as the panel fades
out, it **flashes the home page**.

Why: `close()` sets `s.view = "bar"` and `s.page = ""`. The control panel's Loader is still
active, because it's fading out (`opacity > 0`), and then kept warm by `keepAliveMs`. Its `source`
reads `pages[""] ?? pages.home`, so it loads HomePage **during the fade-out**. That's a wasted
load and a visible glitch.

The fix is to only follow the controller **while this view is the current one**, and keep the last
page otherwise. That's the same "hold the last value" trick as the island size in [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island):

```qml
// views/ControlPanel.qml (version 2) — add to root, and point the Loader at root.page
  property string page: "home"
  Binding on page {
    when: IslandController.view === "controlPanel"
    value: IslandController.page || "home"
    restoreMode: Binding.RestoreNone
  }
```

```qml
    source: root.pages[root.page] ?? root.pages.home
```

When the view changes away, `when` goes false and `RestoreNone` leaves `page` at `"wifi"`. The
fading panel keeps showing Wi-Fi until it disappears. When you reopen it, `when` is true again and
`page` follows the controller (home, for a plain `open`).

A trade-off worth knowing: the control panel entry has `keepAliveMs: 10000`. If you close the panel
**from the Wi-Fi page**, the frozen WifiPage stays loaded for those 10 s, so Wi-Fi scanning keeps
running that long. Leaving the page with `back()` unloads it immediately. If that bothers you,
lower `keepAliveMs`, or freeze to `"home"` when the view isn't current. The design keeps the
simpler version.

---

### 14.5 Holding the page size between pages

Now navigate home → wifi. When `source` changes, the Loader destroys the old page **before** it
creates the new one, so for a moment `pageLoader.item` is `null` and its status isn't `Ready`. The
`?? 0` fallback drops the panel's implicit size to `cp.width × cp.minHeight` in that moment, and
since the island's surface binds to it, a morph toward the small size **starts**, then reverses
when the new page arrives. Even if the gap is short, you can see the hitch, and it gets worse if
you ever make pages asynchronous. Same bug as [chapter 13 §13.8](Chapter-13-The-morphing-island.md#138-step-7--holding-the-size-with-binding--restorenone), same fix:

```qml
// views/ControlPanel.qml (final) — replaces the implicit size lines
  // Keep the last page size until the new page is ready, so navigation never shrinks then grows
  property real lastW: Config.cp.width
  property real lastH: Config.cp.minHeight
  Binding on lastW { when: pageLoader.status === Loader.Ready; value: pageLoader.item?.implicitWidth ?? 0;  restoreMode: Binding.RestoreNone }
  Binding on lastH { when: pageLoader.status === Loader.Ready; value: pageLoader.item?.implicitHeight ?? 0; restoreMode: Binding.RestoreNone }

  implicitWidth:  Math.max(Config.cp.width, lastW)
  implicitHeight: Math.max(Config.cp.minHeight, lastH)
```

And give the page a quick fade-in, so a page change reads as "content swapped", while the island
morphs the outline:

```qml
  Loader {
    id: pageLoader
    width: root.implicitWidth
    asynchronous: false
    source: root.pages[root.page] ?? root.pages.home
    opacity: status === Loader.Ready ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: Config.motion.fadeIn } }
  }
```

The chain of size is now: **page** `implicitHeight` → `ControlPanel.lastH` → `ControlPanel`
`implicitHeight` → island `surface.contentH` ([chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) `Binding`) → `targetHeight` → `Behavior`.
A Wi-Fi list growing by one row animates the whole island taller, and nothing in that chain
knows about animation except the last link.

That's the complete `ControlPanel.qml`, which should match `plan/03-control-panel.md` §2.

---

### 14.6 `HomePage`: tiles and a slider

```qml
// views/pages/HomePage.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import qs
import qs.island
import qs.services
import qs.components

ColumnLayout {
  spacing: Config.space.m

  // used only on this page → inline component, not a file
  component SliderRow: RowLayout {
    id: sr
    property string icon: ""
    property real value: 0
    signal moved(real v)
    spacing: Config.space.s
    MaterialIcon { icon: sr.icon }
    Slider { Layout.fillWidth: true; from: 0; to: 1; value: sr.value; onMoved: sr.moved(value) }
  }

  GridLayout {
    columns: 2
    columnSpacing: Config.space.s
    rowSpacing: Config.space.s
    Layout.fillWidth: true

    Tile { icon: NetworkService.icon; label: NetworkService.ssid || "Wi-Fi"
           checked: NetworkService.wifiEnabled
           onToggled: NetworkService.setWifiEnabled(!NetworkService.wifiEnabled)
           onOpen: IslandController.navigate("wifi") }
    Tile { icon: BluetoothService.icon; label: BluetoothService.summary
           checked: BluetoothService.enabled
           onToggled: BluetoothService.setEnabled(!BluetoothService.enabled)
           onOpen: IslandController.navigate("bluetooth") }
  }

  SliderRow { Layout.fillWidth: true
              icon: AudioService.muted ? "volume_off" : "volume_up"
              value: AudioService.volume
              onMoved: v => AudioService.setVolume(v) }
  // later: brightness (chapter 11), media mini-player, power buttons…
}
```

Look at the data flow (REFERENCE §2):

- Tiles **read** service properties (`checked: NetworkService.wifiEnabled`) and **call** service
  functions (`setWifiEnabled`). They never write `checked` themselves, so the binding stays intact
  and the tile follows the system even when something else (nmcli, a hardware switch) changes it.
- Tiles route through `IslandController.navigate(...)`, never `IslandController.page = ...`.
- The page has no `implicitWidth/Height` lines because a `ColumnLayout` root already computes them.

Dragging the volume slider changes the volume, which would normally pop up the OSD and **replace
the panel**. [§14.11](Chapter-14-Control-panel-routing-and-IPC.md#1411-the-transient-osd-returning-to-the-previous-view) shows how the controller ignores volume changes while a panel is open.

---

### 14.7 Wi-Fi: `NetworkService` and `WifiPage`

#### The service

```qml
// services/NetworkService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Networking            // v0.3.0+, NetworkManager backend

Singleton {
  id: root
  readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
  readonly property bool wifiEnabled: Networking.wifiEnabled
  readonly property var networkList: wifi?.networks?.values ?? []
  readonly property var active: networkList.find(n => n.connected) ?? null
  readonly property string ssid: active?.name ?? ""
  readonly property string icon: !wifiEnabled ? "wifi_off"
        : !active ? "wifi_find"
        : active.signalStrength > 0.66 ? "wifi" : active.signalStrength > 0.33 ? "wifi_2_bar" : "wifi_1_bar"

  // ── Scanning is gated by the pages that need it (ref-counted) ──
  property int _scanRefs: 0
  function requestScan() { _scanRefs++ }
  function releaseScan() { _scanRefs = Math.max(0, _scanRefs - 1) }
  Binding { target: root.wifi; property: "scannerEnabled"; value: root._scanRefs > 0; when: !!root.wifi }

  function setWifiEnabled(on) { Networking.wifiEnabled = on }

  property string lastError: ""
  function connect(net, password) {
    lastError = ""
    if (net.known || !password) net.connect()
    else net.connectWithPsk(password)
  }
}
```

The interesting part is **scanning**. Scanning costs power and radio time, so it should run only
while someone is looking at the list. Instead of a boolean, the service keeps a **reference
count**: each consumer calls `requestScan()` when it appears and `releaseScan()` when it goes
away. Scanning is on while the count is above zero. Two consumers (say, the page and a future
launcher) can't switch it off for each other.

The `Binding` element pushes the result into `wifi.scannerEnabled`, a property of an object we
don't own. `when: !!root.wifi` means nothing happens until the device exists (it can be `null` at
startup).

#### Gating by the page's lifetime

```qml
// views/pages/WifiPage.qml — top of the root
  Component.onCompleted:   NetworkService.requestScan()
  Component.onDestruction: NetworkService.releaseScan()      // page unload stops scanning
```

This is where the single page Loader pays off. The page **exists** exactly while it's shown (plus
the keep-alive tail from [§14.4](Chapter-14-Control-panel-routing-and-IPC.md#144-freezing-the-page-while-the-panel-closes)), so its lifecycle handlers are the on/off switch. There's no
`visible` flag to keep in sync.

#### The list: `ListView` + `ScriptModel`

The network list re-sorts constantly as signal strengths change. If you used a plain JS array as
the model, every re-sort would **destroy and recreate every delegate**, and the password you're
typing would vanish mid-word. `ScriptModel` diffs the new array against the old one using
`objectProp` as the identity, and only moves, inserts or removes what changed (decision **D13**).

The second half of the fix: **row UI state lives on the page, keyed by id**, not in the delegate.
Even if a delegate is recreated (scrolled out and back in), the page still knows which row is
expanded and what's been typed.

```qml
// views/pages/WifiPage.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Quickshell
import Quickshell.Networking
import qs
import qs.services
import qs.components

ColumnLayout {
  id: page
  spacing: Config.space.m
  Component.onCompleted:   NetworkService.requestScan()
  Component.onDestruction: NetworkService.releaseScan()

  // Row UI state lives on the PAGE, keyed by SSID, so it survives list re-sorts
  property string expandedSsid: ""
  property string passwordDraft: ""

  component NetworkRow: ListRow {
    id: nrow
    required property var net
    property bool expanded: false
    signal submit(string password)

    icon: net.signalStrength > 0.66 ? "wifi" : net.signalStrength > 0.33 ? "wifi_2_bar" : "wifi_1_bar"
    title: net.name
    subtitle: net.connected ? "Connected" : net.known ? "Saved" : ""
    highlighted: net.connected

    TextField {                                 // goes into ListRow's `extra` slot
      Layout.fillWidth: true
      visible: nrow.expanded && !nrow.net.known && !nrow.net.connected
      echoMode: TextInput.Password
      placeholderText: "Password"
      Component.onCompleted: text = page.passwordDraft          // restore after re-creation
      onTextEdited: page.passwordDraft = text
      onAccepted: { nrow.submit(text); page.passwordDraft = "" }
      onVisibleChanged: if (visible) forceActiveFocus()
    }
  }

  PageHeader {
    title: "Wi-Fi"
    Switch { checked: NetworkService.wifiEnabled; onToggled: NetworkService.setWifiEnabled(checked) }
  }

  ListView {
    Layout.fillWidth: true
    implicitHeight: Math.min(contentHeight, Config.cp.maxListHeight)   // page grows → island grows
    clip: true
    spacing: Config.space.xs
    model: ScriptModel {
      values: NetworkService.networkList.slice()
                .sort((a, b) => b.connected - a.connected || b.signalStrength - a.signalStrength)
      objectProp: "name"
    }
    delegate: NetworkRow {
      required property var modelData
      width: ListView.view.width
      net: modelData
      expanded: page.expandedSsid === modelData.name
      onClicked: {
        if (modelData.known && !modelData.connected) NetworkService.connect(modelData, "")
        else page.expandedSsid = expanded ? "" : modelData.name
      }
      onSubmit: pw => NetworkService.connect(modelData, pw)
      Connections {
        target: modelData
        function onConnectionFailed(reason) {
          NetworkService.lastError = `${modelData.name}: ${ConnectionFailReason.toString(reason)}`
        }
      }
    }
  }

  Text {
    visible: NetworkService.lastError !== ""
    text: NetworkService.lastError
    color: "tomato"
    font: Config.type.caption
  }
}
```

Points to check in your own version:

- **`.slice()` before `.sort()`.** `sort` mutates in place. Sorting the service's array would
  modify shared data, and mutating a `var` array doesn't even notify. Always copy first.
- **`implicitHeight: Math.min(contentHeight, Config.cp.maxListHeight)`.** A `ListView` has no
  implicit height of its own. This derives it from the content and caps it. Below the cap the list
  grows and the island animates taller. Above the cap it scrolls.
- **`connectWithPsk`** sends the password straight to NetworkManager (decision **D11**). It never
  appears on a command line or in `ps`.
- **`connectionFailed(reason)`** is declared on `Network`, the base type of `WifiNetwork`
  (verified in `src/network/network.hpp`), so a `Connections` on the network object receives it.
  `NoSecrets` means a wrong or missing key. `ConnectionFailReason.toString()` turns the enum
  into readable text.
- **`lastError` is assigned from the page.** It's the one exception to "views never assign
  service properties" in the plan. If you prefer to be strict, add a `reportError(msg)` function
  to the service and call that.
- **Typing a password** needs keyboard focus. The control panel's registry entry is
  `keyboard: "exclusive"`, so it works immediately ([§14.10](Chapter-14-Control-panel-routing-and-IPC.md#1410-keyboard-focus-modes-the-trade-off)).

---

### 14.8 Bluetooth: `BluetoothService` and `BluetoothPage`

Same shape, different module. Note the **service name**: Quickshell already exports a singleton
called `Bluetooth`, so ours is `BluetoothService` to avoid an ambiguous name.

```qml
// services/BluetoothService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Bluetooth

Singleton {
  id: root
  readonly property var adapter: Bluetooth.defaultAdapter ?? null
  readonly property bool enabled: adapter?.enabled ?? false
  readonly property var deviceList: adapter?.devices?.values ?? []
  readonly property var connected: deviceList.filter(d => d.connected)
  readonly property string summary: connected.length ? connected[0].name : (enabled ? "On" : "Off")
  readonly property string icon: !enabled ? "bluetooth_disabled" : connected.length ? "bluetooth_connected" : "bluetooth"

  property int _scanRefs: 0
  function requestScan() { _scanRefs++ }
  function releaseScan() { _scanRefs = Math.max(0, _scanRefs - 1) }
  Binding { target: root.adapter; property: "discovering"; value: root._scanRefs > 0; when: !!root.adapter }

  function setEnabled(on) { if (adapter) adapter.enabled = on }
  function toggle(dev) { dev.connected ? dev.disconnect() : (dev.paired ? dev.connect() : dev.pair()) }
}
```

```qml
// views/pages/BluetoothPage.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Quickshell
import qs
import qs.services
import qs.components

ColumnLayout {
  id: page
  spacing: Config.space.m
  Component.onCompleted:   BluetoothService.requestScan()
  Component.onDestruction: BluetoothService.releaseScan()

  component DeviceRow: ListRow {
    required property var dev
    icon: dev.connected ? "bluetooth_connected" : "bluetooth"
    title: dev.name
    subtitle: dev.connected ? "Connected" : dev.pairing ? "Pairing…" : dev.paired ? "Paired" : ""
    highlighted: dev.connected
  }

  PageHeader {
    title: "Bluetooth"
    Switch { checked: BluetoothService.enabled; onToggled: BluetoothService.setEnabled(checked) }
  }

  ListView {
    Layout.fillWidth: true
    implicitHeight: Math.min(contentHeight, Config.cp.maxListHeight)
    clip: true
    model: ScriptModel {
      values: BluetoothService.deviceList.slice().sort((a, b) => b.connected - a.connected || b.paired - a.paired)
      objectProp: "address"                 // MAC address: stable, unlike the name
    }
    delegate: DeviceRow {
      required property var modelData
      width: ListView.view.width
      dev: modelData
      onClicked: BluetoothService.toggle(dev)
    }
  }

  // v0.3.2 has no built-in pairing agent (decision D12)
  Text {
    visible: BluetoothService.deviceList.some(d => d.pairing)
    text: "Needs a PIN? Run an agent: bluetoothctl or blueman-applet."
    font: Config.type.caption
    color: Config.color.onSurfaceDim
  }
}
```

Check it: open the page and run `bluetoothctl show`. It says `Discovering: yes`. Press back and run
it again: `Discovering: no`. That's the ref-count reaching zero when the page is destroyed.

---

### 14.9 Deep links over IPC, and back to home

You already have everything. `openPage` validates and sets view, page and screen in one go:

```sh
qs -c island ipc call island openPage controlPanel bluetooth    # → ok, opens on Bluetooth
qs -c island ipc call island back                               # → ok, now on home
qs -c island ipc call island back                               # → ok, collapsed
qs -c island ipc call island openPage controlPanel foo          # → unknown page: controlPanel/foo
qs -c island ipc call island list
# {"bar":{"kind":"bar","pages":[]},"controlPanel":{"kind":"panel","pages":["home","wifi","bluetooth"]},…}
```

Bind them in `hyprland.conf`:

```ini
bind = SUPER, A,       exec, qs -c island ipc call island toggle controlPanel
bind = SUPER SHIFT, W, exec, qs -c island ipc call island openPage controlPanel wifi
bind = SUPER SHIFT, B, exec, qs -c island ipc call island openPage controlPanel bluetooth
```

Things that make deep links "just work":

- **`openPage` with the panel already open** simply changes `s.page`. The frozen-page `Binding`
  is active, so the page Loader swaps and the island morphs to the new page's size.
- **`back()` after a deep link** goes to `homePage("controlPanel")`, i.e. `home`. The user can
  always reach the rest of the panel, even though they never "came from" home.
- **`list` uses `Object.fromEntries`**, not `JSON.stringify(obj, ["kind", "pages"])`. A replacer
  *array* filters keys at **every** level, so it would drop the view ids themselves and return `{}`.
- Always pass `-c island`, so the call reaches this shell and not another Quickshell config.

---

### 14.10 Keyboard focus modes: the trade-off

Layer-shell surfaces don't get the keyboard unless they ask. The registry's `keyboard` field picks
one of three modes for the island window ([chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island), [step 9](Chapter-13-The-morphing-island.md#1310-step-9--ipc-click-outside-and-escape)):

| `keyboard` | `WlrKeyboardFocus` | Escape after an IPC open | Typing | Cost |
|---|---|---|---|---|
| `none` | `None` | ❌ | ❌ | none; apps keep focus (bar, OSD) |
| `ondemand` | `OnDemand` | only after you **click** the island | after a click | the user must click first |
| `exclusive` | `Exclusive` | ✅ immediately | ✅ immediately | locks keys out of every other window while open |

The control panel is `exclusive` because it is **keybind-first**: you press `SUPER+A`, and you
expect Escape and typing (a Wi-Fi password) to work without touching the mouse. The cost is
acceptable because the panel is short-lived, and it closes on Escape, on click-outside (the focus
grab) and on `back()` at home. Exclusive focus is never left on by accident.

Why not `ondemand` everywhere? Open the panel with a keybind under `ondemand`, press Escape:
nothing happens, because the compositor never gave the island focus. That's the trap the plan
warns about. `ondemand` is right for a view you mostly use with the mouse and where stealing
focus would be rude (say, a media view you glance at while typing).

The bar and the OSD stay `none`. A transient that grabbed the keyboard would swallow your typing
every time you pressed a volume key.

Hyprland's own keybinds are handled by the compositor, so `SUPER+A` still toggles the panel
while it holds exclusive focus. // VERIFY on your Hyprland version

---

### 14.11 The transient OSD, returning to the previous view

In [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) `showTransient` was a stub. Here is the real version, plus the OSD trigger. Both
live in the controller because the OSD view isn't loaded when the volume changes (it can't watch
the volume itself), and because only the controller knows what to return to.

Register the view:

```qml
// island/IslandController.qml — inside `views`
    osd: { source: Qt.resolvedUrl("../views/OsdView.qml"), kind: "transient", async: false },
```

`async: false` because the OSD is tiny and must appear instantly. `kind: "transient"` means: no
focus grab, keyboard `none` (the default), and an automatic timeout.

Replace the stub:

```qml
// island/IslandController.qml — needs `import qs.services`
  function showTransient(view) {
    if (entry.kind !== "transient") { s.returnView = s.view; s.returnPage = s.page }
    s.screen = focusedScreen(); s.view = view; s.page = ""
    transientTimer.interval = get(view).timeoutMs
    transientTimer.restart()
    return "ok"
  }
  Timer {
    id: transientTimer
    onTriggered: {
      s.view = s.returnView || root.defaultView; s.page = s.returnPage
      s.returnView = ""; s.returnPage = ""
    }
  }

  // ════════ OSD trigger ════════
  property bool _ready: false
  Timer { interval: 500; running: true; onTriggered: root._ready = true }   // ignore startup values
  function _maybeOsd() {
    if (!_ready) return
    if (expanded && entry.kind === "panel") return      // the control-panel slider changes volume too
    showTransient("osd")
  }
  Connections {
    target: AudioService
    function onVolumeChanged() { root._maybeOsd() }
    function onMutedChanged()  { root._maybeOsd() }
  }
```

Each line handles a specific case:

- **`if (entry.kind !== "transient")`**: save the return target only when we are *not already*
  showing a transient. Hold the volume key and you get many changes in a row. Without the guard,
  the second one would save `osd` as the place to return to, and the island would return to the
  OSD forever.
- **`transientTimer.restart()`**: each key press extends the OSD's life, so it stays up while you
  hold the key and disappears 1.5 s after the last change.
- **`onTriggered`**: go back to `returnView` (or `bar`), restoring the page too.
- **`_ready`**: PipeWire reports the initial volume right after startup, and a hot reload
  re-creates the service. Without the 500 ms grace period, the OSD pops up every time you save a
  file.
- **`expanded && entry.kind === "panel"`**: while a panel is open, volume changes don't show the
  OSD. Otherwise dragging the HomePage slider would replace the panel with the OSD under your
  cursor.
- **`close()` and `openPage()` call `transientTimer.stop()`**, which you wrote in [chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island). If you
  open the panel while the OSD is up, the timer must not fire later and "return" you somewhere.

And this is why `IslandController.init()` exists in `shell.qml`: a singleton is created on first
reference. If no view referenced the controller before the first volume key, the `Connections`
wouldn't exist yet and the first OSD would be missed.

Because `returnView` can be any view, the state machine covers both timeouts in ARCHITECTURE §6:
collapsed → OSD → collapsed (volume keys), and expanded → OSD → back to that view **and page**.
Volume keys can't cause the second case (they are ignored while a panel is open), but an explicit
`qs -c island ipc call island open osd` can, because `openPage` sends any `transient` view
through `showTransient`. Try it on the Wi-Fi page: the OSD shows, and 1.5 s later you're back on
Wi-Fi.

One detail makes that safe: when the view switches to `osd`, the focus grab's `active` binding
turns false. In Quickshell's source, setting `active: false` simply deletes the grab **without**
emitting `cleared`, so `onCleared: IslandController.close()` doesn't run and wipe `returnView`.
`cleared` fires only when the compositor ends the grab (a click outside).

---

### 14.12 Recipes

#### Add a new island view (example: media)

1. Create `views/MediaView.qml`. Follow the view contract: `implicitWidth/Height` from content,
   no `parent` reads, `Config` tokens, expensive work started in `onCompleted` and stopped in
   `onDestruction`.

   ```qml
   // views/MediaView.qml
   import QtQuick
   import QtQuick.Layouts
   import Quickshell.Services.Mpris
   import qs
   import qs.components

   Item {
     id: root
     readonly property var player: Mpris.players.values[0] ?? null
     implicitWidth:  col.implicitWidth
     implicitHeight: col.implicitHeight
     ColumnLayout {
       id: col
       spacing: Config.space.m
       Text { text: root.player?.trackTitle ?? "Nothing playing"; font: Config.type.title; color: Config.color.onSurface }
       RowLayout {
         IconButton { icon: "skip_previous"; onClicked: root.player?.previous() }
         IconButton { icon: root.player?.isPlaying ? "pause" : "play_arrow"; onClicked: root.player?.togglePlaying() }
         IconButton { icon: "skip_next"; onClicked: root.player?.next() }
       }
     }
   }
   ```

2. Add **one** entry to `IslandController.views`:

   ```qml
       media: { source: Qt.resolvedUrl("../views/MediaView.qml"), keyboard: "exclusive" },
   ```

3. Optionally bind a key: `bind = SUPER, M, exec, qs -c island ipc call island toggle media`.

The Repeater picks up the new id, so you get a Loader, the morph, the cross-fade, IPC,
click-outside and Escape without touching `Island.qml` or `Ipc.qml`.

#### Add a control-panel page (example: power)

1. Create `views/pages/PowerPage.qml`, starting with `PageHeader { title: "Power" }`.
2. Add `"power"` to `controlPanel.pages` in `IslandController.views`.
3. Add `power: Qt.resolvedUrl("pages/PowerPage.qml")` to `ControlPanel.pages`.
4. Add a tile on `HomePage` with `onOpen: IslandController.navigate("power")`.
5. It's now reachable with `qs -c island ipc call island openPage controlPanel power`.

Forget step 2 and `navigate("power")` returns `unknown page: power`. Forget step 3 and the
Loader falls back to `pages.home`. Both are easy to spot. (To make steps 2 and 3 one edit, you
could store the URLs in the registry, `pages: { home: url, … }`. The design notes that option but
keeps the list.)

---

### 14.13 Testing checklist

Run this after every change to routing or views. It merges the acceptance lists of plans 01–03.

**Routing**
- [ ] Clock click → home. Tile label → Wi-Fi. Back arrow → home. Escape → collapsed.
- [ ] `openPage controlPanel bluetooth` opens straight on Bluetooth; `back` → home; `back` → collapsed.
- [ ] Unknown view/page over IPC returns an error string; `status` reflects every move.
- [ ] `toggle controlPanel` twice on the same monitor opens then closes; on another monitor it moves.

**Visuals**
- [ ] No shrink-then-grow between pages or between views.
- [ ] No flash of home while the panel fades out from a sub-page.
- [ ] A growing Wi-Fi list animates the island height and scrolls past `maxListHeight`.

**Input**
- [ ] Escape works right after a keybind open (exclusive). Typing a password works without clicking.
- [ ] Click outside closes the panel; the OSD never grabs clicks or keys.
- [ ] Typing a password isn't interrupted when the list re-sorts.

**OSD**
- [ ] Volume keys show the OSD; it disappears 1.5 s after the last press and returns to the previous view.
- [ ] Dragging the panel's volume slider doesn't show the OSD.
- [ ] Saving a file doesn't pop the OSD.

**Lifetime & memory**
- [ ] `bluetoothctl show` → `Discovering: yes` only on the Bluetooth page.
- [ ] Add `Component.onDestruction: console.log(...)` to each page: leaving a page logs it.
- [ ] Hot reload with each page open keeps the page; no warnings in the log.
- [ ] RSS after opening every page 20× returns to baseline ± a few MB (TASKS T6.3).

---

### Try it

1. **Build the power page** with the recipe in [§14.12](Chapter-14-Control-panel-routing-and-IPC.md#1412-recipes): lock, suspend, reboot, power off, each an
   `IconButton` that runs a `Process` ([chapter 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)). Bind `SUPER+Escape` to `openPage controlPanel power`.
2. **Break the freeze.** Comment out the `Binding on page` and use `IslandController.page` directly.
   Close from the Wi-Fi page in slow motion and watch home flash. Restore it.
3. **Break ScriptModel.** Replace the `ScriptModel` with the plain sorted array, start typing a
   password near a busy access point, and see what happens when the list re-sorts.
4. **Count refs.** Add a `console.log` to `requestScan`/`releaseScan`. Navigate home → wifi →
   home → wifi → close. Does the count end at 0? When exactly (think about `keepAliveMs`)?
5. **A second transient.** Add a brightness OSD ([chapter 11](Chapter-11-The-Brightness-service.md#chapter-11--the-brightness-service)) as a second transient view and trigger
   it from the controller the same way. Press volume, then brightness, quickly: does the island
   return to the right place?
6. **(Stretch) Page cross-fade.** Replace the single page Loader with a Repeater of Loaders keyed
   by page id, using the island's `active: isCurrent || opacity > 0` pattern. What does it cost in
   memory and in scanning time?

---

### Common mistakes

❌ Views assigning routing: `onOpen: IslandController.page = "wifi"`.
✅ `onOpen: IslandController.navigate("wifi")`. The state is `readonly`; commands validate and write it.

❌ Reading `IslandController.page` directly in the page Loader's `source`.
✅ A local `page` with `Binding { when: view === "controlPanel"; restoreMode: Binding.RestoreNone }`,
so the page is frozen while the panel fades out.

❌ `implicitHeight: pageLoader.item?.implicitHeight ?? 0` on ControlPanel.
✅ `lastW/lastH` held by `Binding … RestoreNone`, gated on `status === Loader.Ready`.

❌ `model: NetworkService.networkList.sort(...)` (plain array, sorted in place).
✅ `model: ScriptModel { values: ….slice().sort(...); objectProp: "name" }`.

❌ Keeping `expanded` or the password text as a property of the delegate.
✅ Keep it on the page, keyed by SSID (`expandedSsid`, `passwordDraft`).

❌ `Timer { running: page.visible; onTriggered: wifi.scannerEnabled = true }` and friends.
✅ `requestScan()` in `onCompleted`, `releaseScan()` in `onDestruction`, and a `Binding` in the
service driving `scannerEnabled` from the ref count.

❌ A `ListView` with no height in a `ColumnLayout` (shows nothing), or `Layout.fillHeight: true`
(size flows down).
✅ `implicitHeight: Math.min(contentHeight, Config.cp.maxListHeight)`.

❌ `keyboard: "ondemand"` on a keybind-opened panel, then "Escape doesn't work".
✅ `keyboard: "exclusive"` for keybind-first panels; `none` for the bar and OSD.

❌ Saving the return target on every `showTransient`.
✅ Only when the current view isn't already a transient, or holding a key traps you in the OSD.

❌ A service named `Bluetooth.qml` in `services/`.
✅ `BluetoothService.qml`. `Bluetooth` is Quickshell's own singleton.

---

### Check yourself

1. Why does `back()` after `openPage controlPanel wifi` land on home and not close the panel?
2. Why does ControlPanel use one page Loader when the island uses a Repeater of Loaders?
3. What exactly goes wrong without the `Binding on page` freeze?
4. What is the subtle side effect of `keepAliveMs: 10000` combined with the frozen page?
5. Why are Wi-Fi and Bluetooth scanning reference-counted instead of a simple boolean?
6. What two things together keep a half-typed password alive while the network list re-sorts?
7. Why is `.slice()` called before `.sort()`?
8. A user opens the panel with `SUPER+A` and presses Escape. Nothing happens. What's the likely
   registry mistake?
9. Why does the OSD trigger live in `IslandController` and not in `OsdView`?
10. The control panel is open on Wi-Fi. A script runs `ipc call island open osd` three times,
    0.5 s apart. Walk through `s.view`, `s.page` and `s.returnView` until the island settles.
    Then: what happens if you press volume-up instead?

<details>
<summary>Answers</summary>

1. `back()` has no history. It compares `page` with `homePage(view)`, the first entry of `pages`.
   `wifi` isn't home, so it sets `page = home`. Only `back()` on home closes.
2. Pages are about memory and side effects: only the current page should exist (and scan). One
   Loader guarantees the old page is destroyed when `source` changes. Views need a cross-fade and
   a size hold during async loads, which needs two Loaders alive at once.
3. On close, the controller sets `page = ""`. The panel's Loader is still active while it fades out
   (and kept warm), so its `source` falls back to `pages.home` and HomePage loads during the
   fade-out: a wasted load and a visible flash.
4. Closing from a sub-page leaves that page frozen and loaded for up to 10 s, so its
   `onDestruction` (and `releaseScan()`) runs only when the warm timer ends. Scanning continues
   that long.
5. More than one consumer may want scanning at once. With a boolean, the first one to leave turns
   it off for everyone. A count turns it off only when the last consumer releases.
6. `ScriptModel` with `objectProp: "name"` moves existing delegates instead of recreating them, and
   the draft/expanded state lives on the page keyed by SSID, so even a recreated delegate restores
   it.
7. `sort()` sorts in place. Without a copy, it would mutate the service's shared array (which
   doesn't notify anyone) and could cause binding churn elsewhere.
8. The entry has `keyboard: "ondemand"` or `"none"` (or no `keyboard` field, which defaults to
   `none`). The island never received keyboard focus. Use `"exclusive"`.
9. Views are loaded on demand. The OSD view doesn't exist until it's shown, so it can't watch the
   volume. The controller is always alive (`init()` in `shell.qml`) and owns `returnView`.
10. First call: the current entry is a panel, not a transient, so `returnView = "controlPanel"`,
    `returnPage = "wifi"`, then `view = "osd"`, `page = ""`, and the timer starts. Second and
    third calls: `entry.kind` is now `transient`, so the return target is kept and the timer just
    restarts. 1.5 s after the last call the timer fires: `view = "controlPanel"`, `page = "wifi"`,
    and the return fields are cleared. Volume-up instead: `_maybeOsd` sees an expanded `panel`
    and returns early, so nothing changes (the panel's own slider shows the volume).

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) · [Next: Chapter 15](Chapter-15-Capture-wallpaper-debugging-and-performance.md#chapter-15--capture-wallpaper-debugging--performance)
