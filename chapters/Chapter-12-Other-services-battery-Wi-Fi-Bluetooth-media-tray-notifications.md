## Chapter 12 — Other services: battery, Wi-Fi, Bluetooth, media, tray, notifications

### Goals

By the end of this chapter you can:

- read battery state from **UPower** and turn it into an icon and a "2 h 10 min left" label;
- list Wi-Fi networks with **Quickshell.Networking**, connect to known networks, connect to new
  WPA networks with `connectWithPsk()`, and show an error when `connectionFailed` fires;
- turn Bluetooth on and off, list devices and connect to them with **Quickshell.Bluetooth**;
- show the current song with **Mpris** and make a progress bar that actually moves;
- show tray icons with **SystemTray** and open their menus with `QsMenuAnchor`;
- run a basic notification daemon with **NotificationServer**;
- scan for Wi-Fi and Bluetooth devices only while a page that needs the results is open;
- wrap each module in a small `*Service` singleton and put the status icons in the bar.

Mini-result: a row of status icons (net · bt · battery) for the bar, plus the
`NetworkService`, `BluetoothService` and `BatteryService` singletons that the control panel will
use in [Chapter 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc).

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[11](Chapter-11-The-Brightness-service.md#chapter-11--the-brightness-service). You need singletons and the `qs.services` import ([Ch 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)), `Process` and `Timer`
  ([Ch 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)), and the `AudioService` pattern ([Ch 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service)).
- Daemons running: `upower`, `NetworkManager`, `bluetooth` (BlueZ). Check with
  `systemctl status upower NetworkManager bluetooth`.
- Quickshell **0.3.x**. `Quickshell.Networking` only exists from 0.3.0 onwards (`qs --version`).
- The `MaterialIcon` component from the project (`components/MaterialIcon.qml`, task T2.1). If you
  don't have it yet, a `Text { font.family: "Material Symbols Rounded"; text: icon }` works too.

---

### 12.1 One pattern for every service

Each service in this chapter works the same way:

```
Quickshell module (C++ singleton, talks D-Bus)  →  qs.services.FooService (your QML singleton)  →  views
        UPower / Networking / Bluetooth              small, readonly properties + functions         icons, pages
```

The module does the hard part. It listens on D-Bus and turns the daemon's data into QML
properties that update by themselves, so you never need to poll. Your `*Service` singleton
adds three things:

1. **Null safety.** Devices appear late, adapters can be missing, and laptops have batteries
   while desktops don't. The service hides all of that behind `?.` and `??`.
2. **Decisions.** "Which icon?", "which player counts as *the* player?" Views shouldn't
   repeat this logic.
3. **One place for writes.** Views call `NetworkService.setWifiEnabled(false)`. They never
   assign `Networking.wifiEnabled` themselves (the one-direction data flow from [Ch 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)).

**Why the `Service` suffix?** Quickshell already exports singletons called `Bluetooth`,
`Networking`, `UPower` and `Mpris`. If your own file were called `Bluetooth.qml` and you imported
both `qs.services` and `Quickshell.Bluetooth`, the name `Bluetooth` would be ambiguous.
`BluetoothService` can't clash with anything.

**Object models and `.values`.** Lists such as `Networking.devices`, `Bluetooth.devices`,
`Mpris.players`, `SystemTray.items` and `UPower.devices` are **ObjectModels**, not JS arrays.
You can pass them straight to a `Repeater`/`ListView` as a `model`. To use `.find()`,
`.filter()` or `.sort()`, read `.values` first. That gives you a real array, and bindings
re-run when it changes.

```qml
// ❌ an ObjectModel has no .find()
readonly property var wifi: Networking.devices.find(d => d.type === DeviceType.Wifi)
// ✅
readonly property var wifi: Networking.devices.values.find(d => d.type === DeviceType.Wifi) ?? null
```

All the services go in `~/.config/quickshell/island/services/` and are imported with
`import qs.services`.

---

### 12.2 Battery: `Quickshell.Services.UPower`

UPower gives you one **display device**. It is an aggregate of all batteries, the same thing
desktop environments show in their panels. It is always non-null, but it may not be filled in
yet, so check `ready`. Its main properties (verified in `src/services/upower/device.hpp`):

| Property | Meaning |
|---|---|
| `ready` | statistics have been read at least once |
| `isLaptopBattery` | `type == Battery && powerSupply`. Use it to tell whether a battery exists |
| `percentage` | **0.0 – 1.0** (the source multiplies the D-Bus value by 0.01) |
| `state` | `UPowerDeviceState.Charging`, `Discharging`, `FullyCharged`, `PendingCharge`, … |
| `timeToEmpty` / `timeToFull` | seconds; 0 when not applicable |
| `changeRate` | watts, positive while charging |
| `healthPercentage` / `healthSupported` | battery wear |

`UPower.onBattery` tells you whether the machine is running on battery right now.

```qml
// services/BatteryService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Services.UPower

Singleton {
  id: root
  readonly property var dev: UPower.displayDevice
  readonly property bool present: (dev?.ready ?? false) && (dev?.isLaptopBattery ?? false)
  readonly property real pct: dev?.percentage ?? 0                 // 0–1, NOT 0–100
  readonly property bool charging: dev?.state === UPowerDeviceState.Charging
                                || dev?.state === UPowerDeviceState.PendingCharge
  readonly property bool full: dev?.state === UPowerDeviceState.FullyCharged
  readonly property bool low: present && !charging && pct < 0.15

  // Material Symbols: battery_0_bar … battery_6_bar, battery_full, battery_charging_full, battery_alert
  readonly property string icon: !present ? ""
        : charging ? "battery_charging_full"
        : full || pct > 0.95 ? "battery_full"
        : low ? "battery_alert"
        : `battery_${Math.min(6, Math.floor(pct * 7))}_bar`

  readonly property string percentText: `${Math.round(pct * 100)}%`

  // "2 h 10 min" or "" if UPower doesn't know yet
  readonly property string timeText: {
    const s = charging ? (dev?.timeToFull ?? 0) : (dev?.timeToEmpty ?? 0)
    if (s <= 0) return ""
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60)
    return h > 0 ? `${h} h ${m} min` : `${m} min`
  }
}
```

Notes:

- On a desktop with no battery, `present` is false and the bar simply hides the icon.
- A Bluetooth mouse or headset may also show up in `UPower.devices`. Those don't affect the
  display device, so the laptop battery isn't confused with your mouse.
- Power profiles live in the same import: the `PowerProfiles` singleton has a writable
  `profile` (`PowerProfile.PowerSaver | Balanced | Performance`) and `hasPerformanceProfile`.
  It needs `power-profiles-daemon` running.

```qml
// a tiny power-profile toggle, e.g. on the control panel HomePage
import QtQuick
import Quickshell.Services.UPower

Text {
  text: PowerProfile.toString(PowerProfiles.profile)
  MouseArea {
    anchors.fill: parent
    onClicked: PowerProfiles.profile = PowerProfiles.profile === PowerProfile.PowerSaver
                 ? PowerProfile.Balanced : PowerProfile.PowerSaver
  }
}
```

(Strictly, by our own rule this write belongs in a `BatteryService.setProfile()` function. It is
inline here only to keep the snippet short.)

---

### 12.3 Wi-Fi: `Quickshell.Networking`

`Quickshell.Networking` (0.3.0+) talks to **NetworkManager**. The object tree looks like this:

```
Networking (singleton)
├─ wifiEnabled (rw)  wifiHardwareEnabled  connectivity  backend
└─ devices : ObjectModel<NetworkDevice>
     ├─ WiredDevice   (type: DeviceType.Wired)   connected, state …
     └─ WifiDevice    (type: DeviceType.Wifi)    scannerEnabled (rw), mode
          └─ networks : ObjectModel<WifiNetwork>
                name (SSID), connected, known, state, stateChanging,
                signalStrength (0–1), security
                connect(), connectWithPsk(psk), disconnect(), forget()
                signal connectionFailed(reason)
```

Verified against `src/network/{qml,device,wifi,network}.hpp` in v0.3.2:

- `connect()`, `disconnect()`, `forget()` and the `connectionFailed(ConnectionFailReason reason)`
  signal are declared on **`Network`**, the base class. `WifiNetwork` inherits them.
- `connectWithPsk(psk)` is declared on `WifiNetwork`. The header comment says: if the key is
  wrong, `connectionFailed` fires with `NoSecrets`, and NetworkManager may store the key so that a
  later plain `connect()` works. It also says to call `connect()` first, so the user only gets a
  prompt when one is really needed.
- PSKs only make sense when `security` is `WpaPsk`, `Wpa2Psk` or `Sae`. Enterprise networks
  (`WpaEap`, `Wpa2Eap`) need other tools (`nmcli`, `nm-connection-editor`).
- `ConnectionFailReason`: `Unknown`, `NoSecrets`, `WifiClientDisconnected`,
  `WifiClientFailed`, `WifiAuthTimeout`, `WifiNetworkLost`. Every enum has a static
  `toString()`, for example `ConnectionFailReason.toString(reason)`.

Here is the full `NetworkService`. It matches plan 03, plus wired support and failure handling
inside the service:

```qml
// services/NetworkService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Networking

Singleton {
  id: root

  // ── devices ──
  readonly property var wifi:  Networking.devices.values.find(d => d.type === DeviceType.Wifi)  ?? null
  readonly property var wired: Networking.devices.values.find(d => d.type === DeviceType.Wired) ?? null
  readonly property bool wiredUp: wired?.connected ?? false

  // ── wifi state ──
  readonly property bool wifiEnabled: Networking.wifiEnabled
  readonly property var networkList: wifi?.networks?.values ?? []
  readonly property var active: networkList.find(n => n.connected) ?? null
  readonly property string ssid: active?.name ?? ""
  readonly property real strength: active?.signalStrength ?? 0
  readonly property bool captivePortal: Networking.connectivity === NetworkConnectivity.Portal

  readonly property string icon: wiredUp ? "lan"
        : !wifiEnabled ? "wifi_off"
        : !active ? "wifi_find"
        : strength > 0.66 ? "wifi" : strength > 0.33 ? "wifi_2_bar" : "wifi_1_bar"

  // ── commands (the only writes) ──
  function setWifiEnabled(on) { Networking.wifiEnabled = on }

  property string lastError: ""
  property var pending: null              // the network we are trying to join

  function connect(net, password) {
    lastError = ""
    pending = net
    if (net.known || !password) net.connect()       // saved profile, or open network
    else net.connectWithPsk(password)               // new WPA/SAE network
  }
  function disconnect(net) { net.disconnect() }
  function forget(net)     { net.forget() }
  function needsPassword(net) {
    return !net.known && [WifiSecurityType.WpaPsk, WifiSecurityType.Wpa2Psk, WifiSecurityType.Sae]
                           .includes(net.security)
  }

  // Failures arrive as a signal on the network object itself
  Connections {
    target: root.pending
    function onConnectionFailed(reason) {
      root.lastError = reason === ConnectionFailReason.NoSecrets
          ? "Wrong or missing password"
          : `Couldn't connect: ${ConnectionFailReason.toString(reason)}`
      root.pending = null
    }
    function onConnectedChanged() { if (root.pending?.connected) root.pending = null }
  }

  // ── scanning: see 12.4 ──
  property int _scanRefs: 0
  function requestScan() { _scanRefs++ }
  function releaseScan() { _scanRefs = Math.max(0, _scanRefs - 1) }
  Binding { target: root.wifi; property: "scannerEnabled"; value: root._scanRefs > 0; when: !!root.wifi }
}
```

Why keep `pending` in the service? `connectionFailed` is a signal, not a property, so you
can't bind to it. Something has to *listen*. If the listener lives in a list delegate, it dies
when the delegate scrolls away or the page closes. A `Connections` inside the singleton
survives all of that. (Plan 03 puts a `Connections` in each delegate instead. Both work. The
service version also keeps the error after you leave the page.)

A minimal network list to test with (the real page with `ScriptModel` comes in [Ch 14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc)):

```qml
// views/test/WifiTest.qml (scratch)
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import qs.services

ColumnLayout {
  id: page
  Component.onCompleted:   NetworkService.requestScan()
  Component.onDestruction: NetworkService.releaseScan()

  property string expandedSsid: ""

  Repeater {
    model: NetworkService.networkList
    delegate: ColumnLayout {
      required property var modelData
      RowLayout {
        Text { text: (modelData.connected ? "● " : "") + modelData.name; Layout.fillWidth: true }
        Text { text: Math.round(modelData.signalStrength * 100) + "%" }
        Button {
          text: modelData.connected ? "Disconnect" : "Connect"
          onClicked: {
            if (modelData.connected) return NetworkService.disconnect(modelData)
            if (NetworkService.needsPassword(modelData)) page.expandedSsid = modelData.name
            else NetworkService.connect(modelData, "")
          }
        }
      }
      TextField {
        visible: page.expandedSsid === modelData.name
        echoMode: TextInput.Password
        placeholderText: "Password"
        onAccepted: NetworkService.connect(modelData, text)
      }
    }
  }
  Text { visible: NetworkService.lastError !== ""; text: NetworkService.lastError; color: "tomato" }
}
```

> 🔐 With `connectWithPsk` the password goes over D-Bus to NetworkManager. It never appears
> on a command line, so other users can't read it from `ps`. That is why the project does **not**
> shell out to `nmcli dev wifi connect … password …` (DECISIONS D11).

The password field needs keyboard focus. In the island, the control panel's registry entry
uses `keyboard: "exclusive"` ([Ch 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)–[14](Chapter-14-Control-panel-routing-and-IPC.md#chapter-14--control-panel-routing--ipc)).

---

### 12.4 Gating scans: only scan while someone is looking

A Wi-Fi scan wakes the radio and costs power. Bluetooth discovery is worse, because it slows
down audio on devices that are already connected. Most of the time nobody is looking at the
network list, so **scanning must be off by default** and switched on only while a page that
shows the results exists.

The pattern is a **reference count** in the service, plus a `Binding` that writes the boolean
to the module:

```qml
property int _scanRefs: 0
function requestScan() { _scanRefs++ }
function releaseScan() { _scanRefs = Math.max(0, _scanRefs - 1) }
Binding { target: root.wifi; property: "scannerEnabled"; value: root._scanRefs > 0; when: !!root.wifi }
```

The page that needs results pairs the two calls with its own lifetime:

```qml
Component.onCompleted:   NetworkService.requestScan()
Component.onDestruction: NetworkService.releaseScan()
```

Why this is better than a boolean `scanning: true/false`:

- **Two users don't fight.** If the Wi-Fi page and a hypothetical "network picker" OSD are
  both open, closing one doesn't stop the scan for the other.
- **The Loader enforces it.** In the island, a page exists only while it is shown (`Loader`
  with `active`, [Ch 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)). Destroying the page runs `onDestruction`, so the scan stops by itself.
  You can't forget to turn it off.
- **`when: !!root.wifi`.** A `Binding` with a null target warns. `when` keeps it inactive
  until the device appears, and it re-applies after NetworkManager restarts and the device
  object comes back.

Check that it works with the daemons' own tools:

```bash
journalctl -u NetworkManager -f          # Wi-Fi: scan requests should stop when the page closes  # VERIFY log wording
bluetoothctl show | grep Discovering     # Bluetooth: should say "no" when the page is closed
```

---

### 12.5 Bluetooth: `Quickshell.Bluetooth`

The `Bluetooth` singleton (BlueZ backend) has `defaultAdapter`, `adapters` and `devices`.
Verified against `src/bluetooth/{bluez,adapter,device}.hpp`:

| `BluetoothAdapter` | |
|---|---|
| `enabled` (rw) | power on/off |
| `discovering` (rw) | scanning; set it with the ref-count Binding |
| `discoverable`, `pairable` (rw) | whether *other* devices can see/pair with this machine |
| `devices` | ObjectModel of `BluetoothDevice` |

| `BluetoothDevice` | |
|---|---|
| `name` (rw alias), `deviceName`, `address`, `icon` | identity (`icon` is a freedesktop name like `audio-headset`) |
| `connected` (rw), `paired`, `bonded`, `pairing`, `trusted` (rw), `blocked` (rw) | state |
| `batteryAvailable`, `battery` (0–1) | headset/mouse battery, if the device reports one |
| `connect()`, `disconnect()`, `pair()`, `cancelPair()`, `forget()` | actions |

```qml
// services/BluetoothService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Bluetooth

Singleton {
  id: root
  readonly property var adapter: Bluetooth.defaultAdapter ?? null
  readonly property bool available: adapter !== null
  readonly property bool enabled: adapter?.enabled ?? false
  readonly property var deviceList: adapter?.devices?.values ?? []
  readonly property var connected: deviceList.filter(d => d.connected)
  readonly property string summary: connected.length ? connected[0].name : (enabled ? "On" : "Off")
  readonly property string icon: !enabled ? "bluetooth_disabled"
        : connected.length ? "bluetooth_connected" : "bluetooth"

  // Battery of the first connected device that reports one (e.g. headphones)
  readonly property var batteryDevice: connected.find(d => d.batteryAvailable) ?? null

  function setEnabled(on) { if (adapter) adapter.enabled = on }
  function toggle(dev) {
    if (dev.connected) dev.disconnect()
    else if (dev.paired) dev.connect()
    else dev.pair()                      // connect after pairing finishes (see below)
  }

  property int _scanRefs: 0
  function requestScan() { _scanRefs++ }
  function releaseScan() { _scanRefs = Math.max(0, _scanRefs - 1) }
  Binding { target: root.adapter; property: "discovering"; value: root._scanRefs > 0; when: !!root.adapter }
}
```

**The pairing-agent limitation.** BlueZ needs an *agent* to confirm PINs and passkeys.
Quickshell 0.3.2 doesn't provide one, so devices that ask for a code (keyboards, some phones)
won't pair from your shell unless an agent is running elsewhere: `bluetoothctl` in a terminal,
or `blueman-applet`. Headphones and most mice use "just works" pairing and are fine. In the UI,
if `dev.pairing` stays true for more than ~10 s, show a hint row: *"This device needs a PIN —
pair it with bluetoothctl."*

```qml
// inside a device row: hint after a stalled pairing
Timer { id: stall; interval: 10000; running: modelData.pairing }
Text  { visible: !stall.running && modelData.pairing; text: "Needs a PIN: use bluetoothctl"; color: "orange" }
```

Then connect once pairing succeeds:

```qml
Connections {
  target: modelData
  function onPairedChanged() { if (modelData.paired && !modelData.connected) modelData.connect() }
}
```

---

### 12.6 Media: `Quickshell.Services.Mpris`

Every MPRIS player (Spotify, mpv, browsers, …) appears in `Mpris.players`. An `MprisPlayer`
has `trackTitle`, `trackArtist`, `trackAlbum`, `trackArtUrl`, `playbackState`
(`MprisPlaybackState.Stopped | Playing | Paused`), `isPlaying` (rw), `position` and `length`
(both in **seconds**), the `can*` flags (`canTogglePlaying`, `canGoNext`, `canGoPrevious`,
`canSeek`), and the functions `togglePlaying()`, `next()`, `previous()`, `seek(offset)`,
`play()`, `pause()`, `stop()` and `raise()`.

Two traps:

1. **Which player?** Several may exist. A good rule is "the one that's playing, otherwise the
   one the user touched last, otherwise the first".
2. **`position` doesn't update by itself.** The header warns that, to save CPU, `position` is
   only re-emitted on jumps. Reading it always gives the right value, but bindings don't re-run.
   While something is playing, call `player.positionChanged()` yourself from a `Timer` (or from a
   `FrameAnimation` for a smooth slider). That is exactly what the header comment suggests.

```qml
// services/MediaService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Services.Mpris

Singleton {
  id: root
  property var _manual: null             // last player the user interacted with
  readonly property var players: Mpris.players.values
  readonly property var player: players.find(p => p.isPlaying)
                             ?? (players.includes(_manual) ? _manual : null)
                             ?? players[0] ?? null

  readonly property bool hasPlayer: player !== null
  readonly property bool playing: player?.isPlaying ?? false
  readonly property string title: player?.trackTitle ?? ""
  readonly property string artist: player?.trackArtist ?? ""
  readonly property string art: player?.trackArtUrl ?? ""
  readonly property real length: player?.length ?? 0
  readonly property real progress: length > 0 ? (player?.position ?? 0) / length : 0

  function toggle()   { if (player?.canTogglePlaying) { _manual = player; player.togglePlaying() } }
  function next()     { if (player?.canGoNext)        { _manual = player; player.next() } }
  function previous() { if (player?.canGoPrevious)    { _manual = player; player.previous() } }

  // Make `position` (and so `progress`) reactive, but only while playing
  Timer {
    interval: 1000; repeat: true
    running: root.playing
    onTriggered: root.player.positionChanged()
  }
}
```

A mini player:

```qml
import QtQuick
import QtQuick.Layouts
import qs
import qs.services
import qs.components

RowLayout {
  visible: MediaService.hasPlayer
  spacing: Config.space.s
  Image {
    source: MediaService.art; visible: source != ""
    sourceSize: Qt.size(48, 48); Layout.preferredWidth: 48; Layout.preferredHeight: 48
    fillMode: Image.PreserveAspectCrop
  }
  ColumnLayout {
    Text { text: MediaService.title;  font: Config.type.title; color: Config.color.onSurface; elide: Text.ElideRight; Layout.maximumWidth: 200 }
    Text { text: MediaService.artist; font: Config.type.caption; color: Config.color.onSurfaceDim }
    Rectangle {                         // progress bar
      Layout.preferredWidth: 200; implicitHeight: 3; radius: 2; color: Config.color.onSurfaceDim
      Rectangle { width: parent.width * MediaService.progress; height: parent.height; radius: 2; color: Config.color.accent }
    }
  }
  MaterialIcon { icon: "skip_previous"; TapHandler { onTapped: MediaService.previous() } }
  MaterialIcon { icon: MediaService.playing ? "pause" : "play_arrow"; TapHandler { onTapped: MediaService.toggle() } }
  MaterialIcon { icon: "skip_next"; TapHandler { onTapped: MediaService.next() } }
}
```

Note `sourceSize: Qt.size(48, 48)`: album art can be 3000×3000. Decode it at the size you
display it (more on this in [Ch 15](Chapter-15-Capture-wallpaper-debugging-and-performance.md#chapter-15--capture-wallpaper-debugging--performance)).

Keyboard media keys don't need the shell at all: `bind = , XF86AudioPlay, exec, playerctl play-pause`.

---

### 12.7 System tray: `Quickshell.Services.SystemTray`

Apps such as Steam, Discord and nm-applet register tray items over the StatusNotifierItem
protocol. `SystemTray.items` is an ObjectModel of `SystemTrayItem`s (verified in
`src/services/status_notifier/item.hpp`):

- `id`, `title`, `icon` (an image source string), `tooltipTitle`, `tooltipDescription`
- `status`: `Status.Passive | Active | NeedsAttention`. Passive items are usually hidden.
- `hasMenu`, `onlyMenu` (the item *only* has a menu, so a left click should open it), `menu`
- `activate()` (left click), `secondaryActivate()` (middle click), `scroll(delta, horizontal)`
- `display(parentWindow, relX, relY)`: shows the menu as a platform menu at that position

To open a menu next to your icon, use `QsMenuAnchor` (in the core `Quickshell` module). Give
it the item's `menu` and an `anchor` (a `PopupAnchor`, the same thing `PopupWindow` uses), then
call `open()`:

```qml
// components/TrayIcons.qml
import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Widgets
import Quickshell.Services.SystemTray

RowLayout {
  spacing: 6
  Repeater {
    model: ScriptModel {                                   // filter + keep delegates stable
      values: SystemTray.items.values.filter(i => i.status !== Status.Passive)
    }
    delegate: Item {
      id: slot
      required property SystemTrayItem modelData
      implicitWidth: 18; implicitHeight: 18

      IconImage { anchors.fill: parent; source: slot.modelData.icon; implicitSize: 18 }

      QsMenuAnchor {
        id: menu
        menu: slot.modelData.menu
        anchor.item: slot                                  // position relative to this icon
        anchor.edges: Edges.Bottom                         // attach to the icon's bottom edge
        anchor.gravity: Edges.Bottom                       // grow downwards
      }

      MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
        onClicked: e => {
          if (e.button === Qt.MiddleButton) return slot.modelData.secondaryActivate()
          if (e.button === Qt.RightButton || slot.modelData.onlyMenu) {
            if (slot.modelData.hasMenu) menu.open()
            return
          }
          slot.modelData.activate()
        }
        onWheel: w => slot.modelData.scroll(w.angleDelta.y / 120, false)   // VERIFY delta units apps expect
      }
    }
  }
}
```

- `anchor.edges` and `anchor.gravity` take `Edges.Top/Bottom/Left/Right`. If your island bar sits
  at the top, the menu opens downwards.
- The menu is a real Wayland popup, so it closes on outside click by itself.
- `QsMenuAnchor` also has `visible`, `close()` and the signals `opened()`/`closed()`. You
  could use those to keep the island expanded while a menu is open.
- In the project the tray is optional (task T2.7).

---

### 12.8 Notifications: `NotificationServer` basics

`NotificationServer` makes your shell **the** notification daemon on the session bus
(`org.freedesktop.Notifications`). Only one daemon can own that name, so stop mako, dunst or
swaync first (`pkill mako; systemctl --user disable --now mako` and remove them from
`exec-once`).

How it works (verified in `src/services/notifications/{qml,notification}.hpp`):

- The server emits `notification(n)` for each new notification. **If you don't set
  `n.tracked = true` inside that handler, the notification is discarded.**
- Tracked notifications live in `trackedNotifications` (an ObjectModel) until you call
  `n.dismiss()` (the user closed it) or `n.expire()` (it timed out). Setting `tracked = false`
  is the same as `dismiss()`.
- You **advertise** what your UI can show: `actionsSupported`, `imageSupported`,
  `bodyMarkupSupported`, `bodyHyperlinksSupported`, `inlineReplySupported`, … These default
  to false, except `bodySupported` (true) and `keepOnReload` (true). Apps send less when you
  advertise less.
- `keepOnReload: true` means notifications survive hot reload. They are re-emitted with
  `n.lastGeneration === true`, so you don't pop them up a second time.
- A `Notification` has `summary`, `body`, `appName`, `appIcon`, `image`, `urgency`
  (`NotificationUrgency.Low | Normal | Critical`), `expireTimeout` (seconds), `actions` (each
  has `text`, `identifier` and `invoke()`), and the signal `closed(reason)`.

```qml
// services/NotificationService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Services.Notifications

Singleton {
  id: root
  readonly property var list: server.trackedNotifications.values
  readonly property int count: list.length
  property bool dnd: false                         // do-not-disturb
  property var latest: null                        // what the island should pop up

  signal popup(var n)

  NotificationServer {
    id: server
    actionsSupported: true
    imageSupported: true
    bodyMarkupSupported: false                     // keep it simple: plain text bodies
    persistenceSupported: true                     // we keep a history list

    onNotification: n => {
      n.tracked = true                             // ← without this, it's gone
      if (n.lastGeneration) return                 // re-emitted after hot reload: no popup
      if (root.dnd && n.urgency !== NotificationUrgency.Critical) return
      root.latest = n
      root.popup(n)
    }
  }

  function dismiss(n)  { n.dismiss() }
  function clearAll()  { for (const n of list.slice()) n.dismiss() }   // copy: the list shrinks as we go
  function invoke(n, action) { action.invoke() }   // non-resident notifications close by themselves
}
```

Make sure the singleton is created at startup. Singletons are created **on first use** ([Ch 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)),
so reference it from `shell.qml`, or the daemon never registers:

```qml
// shell.qml (excerpt)
import Quickshell
import qs.services
ShellRoot {
  Component.onCompleted: NotificationService.count   // touch → creates the server
}
```

Test with `notify-send "Hello" "from the island" -u critical` and
`notify-send -A yes=Yes -A no=No "Pick one"` (actions). `appIcon` is often an icon name rather
than a path. Use `Quickshell.iconPath(n.appIcon, true)` to look it up (`true` = return `""` if
it isn't found).

How the popup shows up in the island (a view with a timeout) is a [Ch 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island) topic. For now, log
`onPopup` and watch the history count grow.

---

### 12.9 Status icons for the bar

With the services in place, the bar's status area is small and contains no logic:

```qml
// components/StatusIcons.qml
import QtQuick
import QtQuick.Layouts
import qs
import qs.services
import qs.capture
import qs.components

RowLayout {
  spacing: Config.space.s

  MaterialIcon { icon: NetworkService.icon }
  MaterialIcon { icon: BluetoothService.icon; visible: BluetoothService.available && BluetoothService.enabled }
  MaterialIcon { icon: AudioService.muted ? "volume_off" : "volume_up" }
  RowLayout {
    visible: BatteryService.present
    spacing: 2
    MaterialIcon { icon: BatteryService.icon; color: BatteryService.low ? "tomato" : Config.color.onSurface }  // assumes MaterialIcon is a Text (has `color`)
    Text { text: BatteryService.percentText; font: Config.type.caption; color: Config.color.onSurfaceDim }
  }
  Rectangle {                                     // recording dot (Capture, Ch 15), read-only
    visible: Capture.recording
    implicitWidth: 8; implicitHeight: 8; radius: 4; color: "red"
  }
}
```

(If you haven't written `Capture` yet, leave out the last item and the `qs.capture` import.)

Rules this follows:

- **Views read, services decide.** `NetworkService.icon` hides the "wired beats Wi-Fi, signal
  thresholds" logic. Change it once and every place that shows the icon follows.
- **Hidden, not absent.** Use `visible: false` for things that may come and go (battery, bt).
  `RowLayout` skips invisible children, so the bar shrinks and the island morphs ([Ch 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)).
- **No scanning here.** The bar shows only the *connected* network, which NetworkManager
  reports without any scan. Scans belong to pages.

Add a tooltip-like detail later (e.g. `NetworkService.ssid` on hover with `HoverHandler`).

---

### Try it

1. Create the five services in `services/`: `BatteryService`, `NetworkService`,
   `BluetoothService`, `MediaService` and `NotificationService`. Put `StatusIcons` in your Part III
   bar next to the volume and brightness icons.
2. Unplug the charger. The icon should switch from `battery_charging_full` to a bar icon within
   a few seconds. Log `BatteryService.timeText`.
3. Build the scratch Wi-Fi list from 12.3 inside a `Loader` with a toggle key (an `IpcHandler`
   from [Ch 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)). Open it and confirm that networks appear. Close it and confirm that scanning
   stops.
4. "Forget" a network you know the password for, then reconnect with the password field.
   Type a **wrong** password first and check that "Wrong or missing password" appears.
5. Do the same for Bluetooth: open the list, connect your headphones, close it, then run
   `bluetoothctl show | grep Discovering`.
6. Play something in mpv or a browser. Check that the progress bar moves, and that it stops
   moving (and the timer stops) when you pause.
7. Stop your old notification daemon, run `notify-send` and log `NotificationService.count`.
8. *Stretch:* add the tray row and open Steam's or nm-applet's menu with a right click.

### Common mistakes

❌ Treating the battery percentage as 0–100:
```qml
Text { text: BatteryService.dev.percentage + "%" }          // shows "0.87%"
```
✅ It's 0–1 in Quickshell:
```qml
Text { text: Math.round(BatteryService.pct * 100) + "%" }
```

❌ Calling array methods on an ObjectModel:
```qml
Mpris.players.filter(p => p.isPlaying)
```
✅ Go through `.values`:
```qml
Mpris.players.values.filter(p => p.isPlaying)
```

❌ Scanning all the time ("the list should be ready when I open it"):
```qml
Component.onCompleted: NetworkService.wifi.scannerEnabled = true    // in the service; never turned off
```
✅ Ref-count it and tie it to the page's lifetime:
```qml
Component.onCompleted:   NetworkService.requestScan()
Component.onDestruction: NetworkService.releaseScan()
```

❌ Forgetting `tracked`:
```qml
NotificationServer { onNotification: n => popup.show(n) }   // n is destroyed right after
```
✅
```qml
NotificationServer { onNotification: n => { n.tracked = true; popup.show(n) } }
```

❌ Binding a progress bar to `player.position` and wondering why it's frozen.
✅ Emit `player.positionChanged()` from a `Timer` that runs only while playing.

❌ Passing a Wi-Fi password to `nmcli` in a `Process` command line (visible in `ps`, and it
breaks on quotes).
✅ `net.connectWithPsk(password)`, and listen for `connectionFailed`.

❌ Naming your singleton `Bluetooth.qml` → "ambiguous type" errors once you also import
`Quickshell.Bluetooth`.
✅ `BluetoothService.qml`.

❌ Running mako *and* `NotificationServer`. Whichever started first owns the bus name, and the
other silently gets nothing.
✅ One daemon. Disable the others.

### Check yourself

1. Why does every service in this chapter use `?.` and `??` so often?
2. What's the difference between `UPower.displayDevice` and the entries of `UPower.devices`?
3. On which class is `connectionFailed` declared, and what does `NoSecrets` mean after
   `connectWithPsk()`?
4. Why does the project prefer `connectWithPsk()` over `nmcli … password …`?
5. Two pages call `requestScan()`. One closes. Is the radio still scanning? Why is that what
   you want?
6. Why is the `Binding` for `scannerEnabled` guarded with `when: !!root.wifi`?
7. Your Bluetooth keyboard never finishes pairing. What's going on, and what do you tell the user?
8. Why doesn't a binding to `player.position` update, and what's the cheapest fix?
9. What happens to a notification if you don't set `tracked = true`?
10. In the tray, when should a left click open the menu instead of calling `activate()`?

<details>
<summary>Answers</summary>

1. Devices, adapters and players can be missing (desktop with no battery, no BT adapter) or can
   arrive after startup. Reading a property of `null` throws and breaks the binding. `?.`/`??`
   give a safe default until the object exists.
2. `displayDevice` is an aggregate that UPower builds for display (the combined battery). It is
   never null but may not be `ready` yet, and it is **not** in `devices`. `devices` holds the
   physical devices, including mice and headsets.
3. On `Network`, the base class (`src/network/network.hpp`), so `WifiNetwork` inherits it.
   `NoSecrets` means the key was wrong or missing.
4. The password never appears on a command line (where `ps` could show it), there's no
   quoting to get wrong, and the result arrives as a typed signal instead of parsed text.
5. Yes. `_scanRefs` drops from 2 to 1, so `scannerEnabled` stays true. One consumer closing
   must not break the other.
6. Until NetworkManager reports the Wi-Fi device, `root.wifi` is null. A `Binding` with a null
   target warns. `when` keeps it off until the device exists, and it re-applies if the device
   object is replaced.
7. It needs a PIN/passkey, and Quickshell 0.3.2 has no pairing agent. Show a hint after a
   timeout ("pair it with `bluetoothctl`" or run `blueman-applet`).
8. To save CPU, `position` is only re-emitted on jumps, so the binding isn't notified as time
   passes. Call `player.positionChanged()` from a 1 s `Timer` with `running` bound to "is
   playing".
9. It's discarded right after the handler returns. It won't be in `trackedNotifications`
   and you can't show it later.
10. When `onlyMenu` is true: the item has no "activate" action, only a menu.

</details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 11](Chapter-11-The-Brightness-service.md#chapter-11--the-brightness-service) · [Next: Chapter 13](Chapter-13-The-morphing-island.md#chapter-13--the-morphing-island)
