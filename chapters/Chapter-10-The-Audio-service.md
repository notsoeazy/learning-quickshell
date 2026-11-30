## Chapter 10 — The Audio service

### Goals

By the end of this chapter you will:

- have a working mental model of PipeWire: **nodes**, **links**, sinks, sources and streams, and
  what WirePlumber does;
- use `Quickshell.Services.Pipewire`: the `Pipewire` singleton, `PwNode`, `PwNodeAudio`,
  `PwObjectTracker`, `PwNodeLinkTracker`;
- understand **binding**, and why volume reads as 0 without a `PwObjectTracker`;
- read and set volume and mute, allow overamplification above 100%, and keep it consistent with `wpctl`;
- switch the default output with `Pipewire.preferredDefaultAudioSink`;
- list per-application streams;
- write an `AudioService` singleton, and build a volume slider, a mute button, an output picker and
  a **volume OSD** that ignores startup noise and device switches.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service), especially singletons ([ch. 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state)), `Timer` and `IpcHandler` ([ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)), and the Hyprland
  `bindel`/`bindl` syntax ([ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)).
- PipeWire with WirePlumber (the Arch default: `pipewire`, `pipewire-pulse`, `wireplumber`).
- `wpctl` (ships with WirePlumber), plus `pw-cli`/`pw-dump` (ship with PipeWire) for inspecting.

All API names below were checked against Quickshell **0.3.2**
`src/services/pipewire/qml.hpp`, `node.hpp` and `peak.hpp`.

---

### 10.1 PipeWire in five minutes

PipeWire is a **graph**:

- A **node** is anything that produces or consumes media: your sound card's output, your
  microphone, Firefox playing a video, OBS recording.
- Nodes have **ports** (one per channel), and **links** connect an output port of one node to an
  input port of another.
- **WirePlumber**, the *session manager*, decides which links to create. It also remembers
  volumes, and stores the **default** sink and source in a PipeWire *metadata* object.

The vocabulary, as `media.class` values:

| `media.class` | Plain words | Example |
|---|---|---|
| `Audio/Sink` | a device you play **to** | speakers, HDMI, Bluetooth headphones |
| `Audio/Source` | a device you record **from** | microphone |
| `Audio/Duplex` | both | some USB interfaces |
| `Stream/Output/Audio` | an **app** playing sound | Firefox, Spotify |
| `Stream/Input/Audio` | an **app** recording | Discord mic, OBS |

```text
 Firefox (Stream/Output/Audio) ──link──▶ Speakers (Audio/Sink)  ← default sink
 Mic (Audio/Source) ──link──▶ Discord (Stream/Input/Audio)
```

Look at your own graph:

```bash
wpctl status                       # tree of devices, sinks, sources, streams; * marks defaults
wpctl inspect @DEFAULT_AUDIO_SINK@ # all properties of the default sink
wpctl get-volume @DEFAULT_AUDIO_SINK@   # e.g. "Volume: 0.45" or "Volume: 0.45 [MUTED]"
pw-cli info <id>                   # raw node info, using the id from wpctl status
```

Keep `wpctl status` open in a terminal for this chapter. Every number you see in QML should match it.

---

### 10.2 The `Pipewire` singleton

```qml
import Quickshell.Services.Pipewire
```

| Member | Type | Notes |
|---|---|---|
| `nodes` | `ObjectModel<PwNode>` | **every** node: devices, apps, video. Use `.values` in JS |
| `links` | `ObjectModel<PwLink>` | one per *channel* of a connection |
| `linkGroups` | `ObjectModel<PwLinkGroup>` | deduplicated: one per source→target pair |
| `defaultAudioSink` | `PwNode` (read-only) | the output apps are using now. **May briefly be `null`** while it changes |
| `defaultAudioSource` | `PwNode` (read-only) | the default input. Same caveat |
| `preferredDefaultAudioSink` | `PwNode` (**writable**) | a *hint* to WirePlumber: "make this the default if possible" |
| `preferredDefaultAudioSource` | `PwNode` (writable) | same for input |
| `ready` | bool | true after the initial sync. Before that, nodes and preferences may be missing |

Notice the split: you **read** `defaultAudioSink` and **write** `preferredDefaultAudioSink`. The
"default" is what PipeWire actually uses. The "preferred" one is your wish, which may not be
possible right now (for example, the headphones are disconnected).

---

### 10.3 `PwNode`

| Property | Bound only? | Notes |
|---|---|---|
| `id` | | PipeWire object id, the same number `wpctl status` shows |
| `name` | | `node.name`, technical: `alsa_output.pci-0000_00_1f.3.analog-stereo` |
| `description` | | `node.description`, human: "Built-in Audio Analog Stereo". May be empty |
| `nickname` | | `node.nickname`, often shorter. May be empty |
| `isSink` | | true if the node **receives** audio (see the quirk below) |
| `isStream` | | true if it's probably an **application**, false for hardware |
| `type` | | `PwNodeType` flags (`Audio`, `Video`, `Stream`, `Source`, `Sink`…) |
| `audio` | | `PwNodeAudio`, or `null` if it's not an audio node |
| `ready` | | fully bound and populated |
| `properties` | ✅ | all PipeWire props: `application.name`, `application.icon-name`, `media.name`… |

#### The `isSink` quirk for app streams

Quickshell maps media classes to flags like this (`node.cpp`, `PwNode::initProps`):

| media.class | Flags | `isSink` | `isStream` |
|---|---|---|---|
| `Audio/Sink` | Audio + Sink | true | false |
| `Audio/Source` | Audio + Source | false | false |
| `Stream/Output/Audio` | Audio + **Sink** + Stream | **true** | true |
| `Stream/Input/Audio` | Audio + Source + Stream | false | true |

So an app **playing** audio has `isSink === true`. It's a "sink-side" stream. That's what you
want for filters:

```js
const outputDevices = nodes.filter(n => n.audio &&  n.isSink && !n.isStream) // speakers, HDMI…
const inputDevices  = nodes.filter(n => n.audio && !n.isSink && !n.isStream) // microphones
const playbackApps  = nodes.filter(n => n.audio &&  n.isSink &&  n.isStream) // Firefox, mpv…
const recordingApps = nodes.filter(n => n.audio && !n.isSink &&  n.isStream) // Discord mic…
```

end4 uses exactly this split in `end4/dots/.config/quickshell/ii/services/Audio.qml`
(`correctType(node, isSink)` + `node.isStream`).

#### A good display name

Names are inconsistent across drivers. Fall back in this order:

```js
function displayName(n) {
  return n?.nickname || n?.description || n?.name || "Unknown"
}
// for app streams, the application's own name is better:
function appName(n) {
  return n?.properties["application.name"] || n?.description || n?.name || "Unknown app"
}
```

---

### 10.4 Binding and `PwObjectTracker` (why volume reads 0)

Here is the most common Quickshell audio bug:

```qml
// ❌ shows 0 % forever, and setting it logs "Tried to change … which is not bound."
import QtQuick
import Quickshell
import Quickshell.Services.Pipewire

PanelWindow {
  anchors.top: true
  implicitWidth: 200; implicitHeight: 30
  Text { text: Math.round((Pipewire.defaultAudioSink?.audio?.volume ?? 0) * 100) + "%" }
}
```

PipeWire has many nodes, and most shells only care about a few. So Quickshell keeps nodes
**unbound** by default. An unbound node carries only cheap info (name, description, type). To get
the live parameters (volume, mute, channels, properties), Quickshell must **bind** the node:
subscribe to its parameter updates through the PipeWire protocol.

The documentation marks every property that needs this: *"This property is invalid unless the
node is bound using PwObjectTracker."* That covers `audio.volume`, `audio.muted`, `audio.volumes`,
`audio.channels` and `properties`.

`PwObjectTracker` binds everything in its `objects` list for as long as the tracker exists and
the object is in the list. Nulls are allowed, so you can pass nullable properties directly.

```qml
// ✅
import QtQuick
import Quickshell
import Quickshell.Services.Pipewire

PanelWindow {
  anchors.top: true
  implicitWidth: 200; implicitHeight: 30

  PwObjectTracker { objects: [Pipewire.defaultAudioSink] }

  Text { text: Math.round((Pipewire.defaultAudioSink?.audio?.volume ?? 0) * 100) + "%" }
}
```

Because `objects` is a binding, when the default sink changes the tracker unbinds the old node and
binds the new one. You don't have to do anything.

Where should trackers live?

- **The default sink and source**: in the service, always on (they're needed for the bar icon and keys).
- **Lists** (every output device, every app stream): bind them **only while the list is on screen**.
  The cleanest way is one tracker per delegate (10.8), so binding follows the delegate's lifetime.
  The Loader gating from PRACTICES §6 then stops the work when the panel closes.

What real configs do:

- caelestia (`caelestia/services/Audio.qml`) tracks
  `[sink, source, ...sinks, ...sources, ...streams].filter(n => n)`, which binds everything, always.
- DMS (`dms/quickshell/Services/PipewireAudioBackend.qml`) tracks
  `Pipewire.nodes.values.filter(node => node.audio || !node.isStream)`, which is also broad.
- end4 (`end4/.../services/Audio.qml`) tracks just `[sink, source]` and binds lists elsewhere.

Binding is not free, but a few dozen nodes is fine. Start narrow, and widen only if you need to.

---

### 10.5 `PwNodeAudio`: volume, mute, channels

| Property | Type | Notes |
|---|---|---|
| `volume` | real, writable | **average** of all channels. Writing scales all channels proportionally |
| `muted` | bool, writable | |
| `volumes` | list<real>, writable | per channel, same order as `channels` |
| `channels` | list<`PwAudioChannel`> | e.g. FrontLeft, FrontRight. `PwAudioChannel.toString(c)` gives a name |

Signals: `mutedChanged`, `channelsChanged`, and **`volumesChanged`**. Both `volume` and `volumes`
notify through `volumesChanged`. There is no separate `volumeChanged` signal on `PwNodeAudio`
itself. For OSD logic, the simplest approach is to connect to **your service's** own
`readonly property real volume`, which has a normal `volumeChanged` (10.10).

#### The scale: same as `wpctl`

PipeWire stores linear amplitude per channel. Quickshell converts it with a **cube root** before
giving it to you (`PwVolumeProps::parseSpaPod` in `node.cpp`: "Cubing behavior found in MPD
source"). That's the same perceptual scale `wpctl` and pavucontrol show. So:

- `audio.volume === 0.5` ⇔ `wpctl get-volume` prints `0.50` ⇔ pavucontrol shows 50%.
- A linear slider from 0 to 1 already *feels* right. Don't add your own curve.

#### Overamplification: values above 1.0

Nothing in Quickshell clamps `volume` to 1.0. You can set `1.3` and you'll get 130%, which is
louder than the hardware maximum, using software gain and with possible clipping. That's the same as
`wpctl set-volume … 130%`. Clamp in **one** place, your service, and make the limit a setting:

```js
function setVolume(v) {
  sink.audio.volume = Math.max(0, Math.min(maxVolume, v))   // maxVolume: 1.0 or 1.5
}
```

The Hyprland binds in `REFERENCE.md` use `wpctl set-volume -l 1.5`. `-l` is the limit, so key
presses stop at 150%. Use the same 1.5 in the service, or the slider and the keys will disagree.

#### Per-channel (balance) example

```qml
// balance: -1 (left) … +1 (right), for a stereo sink; keeps the loudest channel at `base`
function setBalance(node, balance) {
  const a = node?.audio
  if (!a || a.channels.length !== 2) return
  const base = a.volume
  a.volumes = [base * Math.min(1, 1 - balance), base * Math.min(1, 1 + balance)]
}
```

DMS has a real balance feature (`dms/quickshell/Services/AudioService.qml`, `getDeviceBalance`).

---

### 10.6 The `AudioService` singleton

This extends the version in `plan/02-views.md`: same names, plus sources, device lists,
switching and an OSD timestamp.

```qml
// services/AudioService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Services.Pipewire

Singleton {
  id: root

  // ── settings ────────────────────────────────────────────────────
  readonly property real maxVolume: 1.5          // keep in sync with `wpctl -l 1.5` binds
  readonly property real step: 0.05

  // ── default devices (nullable!) ─────────────────────────────────
  readonly property PwNode sink: Pipewire.defaultAudioSink
  readonly property PwNode source: Pipewire.defaultAudioSource

  PwObjectTracker { objects: [root.sink, root.source] }   // REQUIRED, or volume reads as 0

  readonly property bool ready: !!sink?.audio && (sink?.ready ?? false)
  readonly property real volume: sink?.audio?.volume ?? 0
  readonly property bool muted: sink?.audio?.muted ?? false
  readonly property real micVolume: source?.audio?.volume ?? 0
  readonly property bool micMuted: source?.audio?.muted ?? false

  readonly property string icon:
      muted || volume <= 0 ? "volume_off"
    : volume < 0.33        ? "volume_mute"
    : volume < 0.66        ? "volume_down"
    :                        "volume_up"

  // When the UI (a slider) last changed the volume. The OSD skips changes the user made by
  // dragging (10.10).
  property double lastUiChange: 0

  // ── device lists (no binding needed for name/description) ───────
  readonly property list<PwNode> sinks:
    Pipewire.nodes.values.filter(n => n.audio && n.isSink && !n.isStream)
  readonly property list<PwNode> sources:
    Pipewire.nodes.values.filter(n => n.audio && !n.isSink && !n.isStream)

  // ── names ───────────────────────────────────────────────────────
  function displayName(n) { return n?.nickname || n?.description || n?.name || "Unknown" }
  function appName(n) {
    return n?.properties?.["application.name"] || n?.description || n?.name || "Unknown app"
  }

  // ── actions (the only place that writes to PipeWire) ────────────
  function setVolume(v, fromUi) {
    if (!ready) return
    if (fromUi) lastUiChange = Date.now()
    const clamped = Math.max(0, Math.min(maxVolume, v))
    if (clamped > 0 && sink.audio.muted) sink.audio.muted = false   // raising volume unmutes
    sink.audio.volume = clamped
  }
  function changeVolume(delta) { setVolume(volume + delta, false) }
  function toggleMute() { if (ready) sink.audio.muted = !sink.audio.muted }

  function setMicVolume(v) {
    if (source?.audio) source.audio.volume = Math.max(0, Math.min(1, v))
  }
  function toggleMicMute() { if (source?.audio) source.audio.muted = !source.audio.muted }

  function setDefaultSink(node)   { Pipewire.preferredDefaultAudioSink = node }
  function setDefaultSource(node) { Pipewire.preferredDefaultAudioSource = node }

  function cycleSink() {
    if (sinks.length < 2) return
    const i = sinks.indexOf(sink)
    setDefaultSink(sinks[(i + 1) % sinks.length])
  }

  // ── per-app volume (node must be bound by the caller's tracker) ─
  function setNodeVolume(node, v) {
    if (node?.audio) node.audio.volume = Math.max(0, Math.min(maxVolume, v))
  }
  function toggleNodeMute(node) { if (node?.audio) node.audio.muted = !node.audio.muted }
}
```

Design notes:

- **Every write goes through a function.** Views never write `sink.audio.volume` themselves, so
  clamping, unmuting and the `lastUiChange` stamp can't be forgotten.
- `sinks`/`sources` read only `audio`, `isSink`, `isStream`, which are constant and available on
  unbound nodes. The list doesn't need a tracker. Only the *volumes shown in it* do.
- `readonly property list<PwNode>`: typed lists work because `PwNode` is a registered QML type
  (caelestia's `Audio.qml` uses `property list<PwNode>` too).
- caelestia's `setVolume` also unmutes, and checks `sink?.ready && sink?.audio` before writing.
  It's the same idea.

---

### 10.7 Volume slider and mute button

```qml
// components/VolumeRow.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import qs.services

RowLayout {
  spacing: 8

  // mute button
  Text {
    font.family: "Material Symbols Rounded"
    font.pixelSize: 20
    color: "white"
    text: AudioService.icon
    MouseArea {
      anchors.fill: parent
      anchors.margins: -6
      onClicked: AudioService.toggleMute()
    }
  }

  Slider {
    id: slider
    Layout.fillWidth: true
    from: 0
    to: 1                                   // the slider shows 0–100 %…
    enabled: AudioService.ready
    opacity: AudioService.muted ? 0.4 : 1
    value: AudioService.volume              // binding: follows keys, other apps, wpctl
    onMoved: AudioService.setVolume(value, true)   // only fires for USER drags
  }

  Text {
    color: "white"
    text: Math.round(AudioService.volume * 100) + "%"   // …but shows 130 % if overamplified
    Layout.preferredWidth: 40
  }

  // scroll anywhere on the row to change volume
  WheelHandler {
    onWheel: event => AudioService.changeVolume(event.angleDelta.y > 0 ? AudioService.step
                                                                       : -AudioService.step)
  }
}
```

Two important choices:

1. **`value:` is a binding, writes go in `onMoved`.** `onMoved` fires only when the user drags or
   uses keys on the slider. If you write in `onValueChanged`, a volume change *from outside*
   (a key press) updates `value`, which writes back, which emits again: a feedback loop, and
   your OSD guard can't tell user changes from external ones. Also, never write
   `slider.value = x` from JS. An imperative assignment removes the `value:` binding, and the
   slider stops following external changes. (Whether a *user drag* keeps the binding alive has
   varied between Qt versions // VERIFY on yours: drag, then press a volume key, and check that
   the slider moves.)
2. **`to: 1` while `maxVolume` is 1.5.** That's a UX choice: most of the time 100% is the top, and
   overamplification stays keyboard-only. If you want the slider to reach 150%, set
   `to: AudioService.maxVolume` and draw a tick at 1.0.

---

### 10.8 Output device picker

```qml
// components/OutputPicker.qml
import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Services.Pipewire
import qs.services

ColumnLayout {
  spacing: 2

  Repeater {
    model: ScriptModel {                   // diffs the list instead of resetting delegates
      values: AudioService.sinks
    }

    delegate: Rectangle {
      id: row
      required property PwNode modelData
      readonly property bool isDefault: modelData === AudioService.sink

      Layout.fillWidth: true
      implicitHeight: 36
      radius: 8
      color: hover.hovered ? Qt.rgba(1, 1, 1, 0.08) : "transparent"

      HoverHandler { id: hover }
      TapHandler { onTapped: AudioService.setDefaultSink(row.modelData) }

      RowLayout {
        anchors.fill: parent
        anchors.leftMargin: 10; anchors.rightMargin: 10
        Text {
          font.family: "Material Symbols Rounded"
          color: "white"
          text: row.isDefault ? "radio_button_checked" : "radio_button_unchecked"
        }
        Text {
          Layout.fillWidth: true
          color: "white"
          elide: Text.ElideRight
          text: AudioService.displayName(row.modelData)
        }
      }
    }
  }
}
```

What happens when you click:

1. `Pipewire.preferredDefaultAudioSink = node` writes WirePlumber's *configured default* metadata.
2. WirePlumber re-routes streams and updates the *actual* default.
3. `Pipewire.defaultAudioSink` changes. On some hardware it is **briefly `null`** in between
   (documented on the property). Every `?.` in the service exists for this moment.
4. `AudioService.sink` changes, the `PwObjectTracker` re-binds, and `volume` jumps to the new
   device's level. Remember this for the OSD.

The same from a terminal, which is useful for checking your work:

```bash
wpctl status                     # find the sink id
wpctl set-default 47             # make node 47 the default
```

---

### 10.9 Per-application streams with `PwNodeLinkTracker`

To show "what's playing to my speakers right now", you could filter `Pipewire.nodes` for playback
streams. But an app can be connected to a *different* sink, and some streams exist without playing.
`PwNodeLinkTracker` answers the precise question "what is linked to **this** node":

| Member | Notes |
|---|---|
| `node: PwNode` | the node to watch |
| `linkGroups: list<PwLinkGroup>` | non-monitor connections. If `node` is a sink: links **into** it. If a source: links **out of** it |

Each `PwLinkGroup` has `source` (the sender) and `target` (the receiver). For the default sink, the
app streams are the `source`s.

```qml
// components/AppVolumes.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Quickshell
import Quickshell.Services.Pipewire
import qs.services

ColumnLayout {
  id: root
  spacing: 6

  PwNodeLinkTracker {
    id: links
    node: AudioService.sink
  }

  Repeater {
    model: links.linkGroups

    delegate: RowLayout {
      id: appRow
      required property PwLinkGroup modelData
      readonly property PwNode stream: modelData.source

      // bind THIS stream only while its row exists → properties and volume become valid
      PwObjectTracker { objects: [appRow.stream] }

      Layout.fillWidth: true
      spacing: 8

      Image {
        Layout.preferredWidth: 20; Layout.preferredHeight: 20
        sourceSize: Qt.size(20, 20)
        source: Quickshell.iconPath(appRow.stream?.properties?.["application.icon-name"] ?? "",
                                    "audio-x-generic")
      }
      Text {
        Layout.preferredWidth: 110
        color: "white"
        elide: Text.ElideRight
        text: AudioService.appName(appRow.stream)
      }
      Slider {
        Layout.fillWidth: true
        from: 0; to: 1
        value: appRow.stream?.audio?.volume ?? 0
        onMoved: AudioService.setNodeVolume(appRow.stream, value)
      }
    }
  }
}
```

Notes:

- The per-delegate `PwObjectTracker` is the pattern from 10.4: the binding lives exactly as long
  as the row is on screen.
- `properties` is only valid while bound, which is why the name and icon are read *after* the
  tracker exists. On the first frame they may be empty, so the fallbacks matter.
- Monitor links (like a visualizer tapping the sink's monitor ports) are excluded by the tracker.
- 0.3.0 also added `PwNodePeakMonitor { node: …; enabled: …; peak }` for VU meters
  (`peak.hpp`). Peaks are 0–1 and, like volume, cube-rooted. Enable it only while visible: it
  captures audio.

---

### 10.10 Keys and the OSD

#### Keybinds: `wpctl` or IPC?

From `REFERENCE.md`:

```ini
# ~/.config/hypr/hyprland.conf
bindel = , XF86AudioRaiseVolume, exec, wpctl set-volume -l 1.5 @DEFAULT_AUDIO_SINK@ 5%+
bindel = , XF86AudioLowerVolume, exec, wpctl set-volume @DEFAULT_AUDIO_SINK@ 5%-
bindl  = , XF86AudioMute,        exec, wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle
bindl  = , XF86AudioMicMute,     exec, wpctl set-mute @DEFAULT_AUDIO_SOURCE@ toggle
```

- `bindl`: **l**ocked, works on the lock screen. `bindel`: also r**e**peats while held.
- `wpctl` writes to PipeWire directly, so **it works even if the shell is dead**, which is a big
  reason to prefer it for volume.
- The shell learns about the change the normal way: PipeWire tells Quickshell, `audio.volume`
  updates, and `AudioService.volume` changes. That's the trigger for the OSD.

Alternative: route keys through the shell (`qs -c island ipc call audio up`) with an
`IpcHandler`. You get exact control (custom steps, sounds), but no volume control if the shell
crashed. You'll see this pattern for brightness in [ch. 11](Chapter-11-The-Brightness-service.md#chapter-11--the-brightness-service), where there is no daemon to tell us
about changes.

```qml
// optional: inside AudioService
IpcHandler {
  target: "audio"
  function up(): void   { root.changeVolume(root.step) }
  function down(): void { root.changeVolume(-root.step) }
  function mute(): void { root.toggleMute() }
  function get(): real  { return root.volume }
}
```

#### The OSD trigger: three guards

"Show the OSD when the volume changes" sounds trivial. In practice, `AudioService.volume` changes
in four situations, and only one of them should show the OSD:

| Situation | Show OSD? | Guard |
|---|---|---|
| Startup: sink goes from null → bound → real volume | ❌ | **startup guard**: arm only 500 ms after `ready` |
| Default device switched (new device, new volume) | ❌ | **switch guard**: ignore for 500 ms after `sink` changes |
| User drags the slider in a panel | ❌ | **UI guard**: ignore if `lastUiChange` was < 400 ms ago |
| Keys / `wpctl` / another app | ✅ | show, and restart the hide timer on every change (**debounce**) |

In the island, this logic belongs to `IslandController` (plan 02 §4). In the learn config we
put it in a small singleton, `OsdService`, so you can see it in isolation:

```qml
// services/OsdService.qml
pragma Singleton
import QtQuick
import Quickshell
import qs.services

Singleton {
  id: root

  property string kind: ""          // "volume" | "brightness" (ch. 11)
  property bool shown: false

  property bool _armed: false
  property var _lastSink: null

  function show(k) {
    if (!_armed) return
    kind = k
    shown = true
    hideTimer.restart()             // debounce: holding the key keeps it open
  }

  // 1. startup guard: arm 500 ms after PipeWire reports a usable sink
  Timer {
    running: AudioService.ready && !root._armed
    interval: 500
    onTriggered: { root._lastSink = AudioService.sink; root._armed = true }
  }

  Timer { id: hideTimer; interval: 1500; onTriggered: root.shown = false }
  Timer { id: switchGuard; interval: 500 }

  Connections {
    target: AudioService
    function onVolumeChanged() { Qt.callLater(root._evaluateAudio) }
    function onMutedChanged()  { Qt.callLater(root._evaluateAudio) }
  }

  function _evaluateAudio() {
    // 2. switch guard: compare identities AFTER all bindings settled (hence callLater)
    if (AudioService.sink !== _lastSink) {
      _lastSink = AudioService.sink
      switchGuard.restart()
      return
    }
    if (switchGuard.running || !AudioService.ready) return
    // 3. UI guard
    if (Date.now() - AudioService.lastUiChange < 400) return
    show("volume")
  }
}
```

Why `Qt.callLater`? When the default sink changes, several bindings update in one go: `sink`,
`volume`, `muted`. Signal order between them isn't something to rely on. `Qt.callLater` runs
`_evaluateAudio` once, after the current batch of updates. Calling it twice in the same turn only
queues it once. By then `AudioService.sink` is the *new* node, so the identity check is reliable.

DMS solves the same problem with `SessionData.suppressOSD` (true at startup and after
resume, cleared by a timer) plus `suppressOSDTemporarily()` before device switches
(`dms/quickshell/Common/SessionData.qml`, `AudioService.qml`). caelestia's `modules/osd/Wrapper.qml`
shows the OSD on every `Audio.volumeChanged`, and copies initial values in `Component.onCompleted`
so the first values don't count.

#### The OSD window

```qml
// components/VolumeOsd.qml — a simple OSD for the learn config.
// In Part IV this becomes OsdView inside the island.
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Quickshell
import Quickshell.Wayland
import qs.services

LazyLoader {
  active: OsdService.shown && OsdService.kind === "volume"

  PanelWindow {
    anchors.bottom: true
    margins.bottom: 80
    implicitWidth: 260
    implicitHeight: 48
    color: "transparent"
    exclusionMode: ExclusionMode.Ignore
    WlrLayershell.layer: WlrLayer.Overlay
    WlrLayershell.namespace: "learn-osd"
    mask: Region {}                       // empty mask: click-through

    Rectangle {
      anchors.fill: parent
      radius: height / 2
      color: "#dd1c1c1e"

      RowLayout {
        anchors.fill: parent
        anchors.leftMargin: 16; anchors.rightMargin: 16
        spacing: 10
        Text {
          font.family: "Material Symbols Rounded"; font.pixelSize: 22
          color: "white"
          text: AudioService.icon
        }
        ProgressBar {
          Layout.fillWidth: true
          from: 0; to: 1
          value: Math.min(1, AudioService.volume)
        }
        Text {
          color: AudioService.volume > 1 ? "#ffb74d" : "white"   // overamplified = orange
          text: Math.round(AudioService.volume * 100)
        }
      }
    }
  }
}
```

Add `VolumeOsd {}` to `shell.qml`, and touch the services from `shell.qml` so they start
(singletons are lazy, PRACTICES §8):

```qml
// shell.qml (excerpt)
import Quickshell
import qs.services
import qs.components

ShellRoot {
  Component.onCompleted: { AudioService.ready; OsdService.shown }   // force creation
  VolumeOsd {}
}
```

> **Why the empty `Region {}` here is OK.** PRACTICES §11 warns that an empty mask means "no input
> at all". For a non-interactive OSD that's exactly the goal.

---

### Try it

1. **Mic row.** Add a second `VolumeRow`-like row for the microphone, using `micVolume`,
   `micMuted`, `setMicVolume`, `toggleMicMute`. Then bind `XF86AudioMicMute` and check that the
   icon follows.
2. **Picker for inputs.** Copy `OutputPicker` into `InputPicker` using `AudioService.sources` and
   `setDefaultSource`. Plug in a USB headset and watch both lists update.
3. **Channels.** For the default sink, list each channel with `PwAudioChannel.toString(ch)` and its
   value from `volumes`. Change the balance with `pavucontrol` and watch.
4. **Guard test.** Temporarily remove each OSD guard in turn and note what goes wrong: restart the
   shell (startup), switch outputs (switch), drag the slider (UI).
5. **Level meter.** In the OSD, add a thin bar driven by
   `PwNodePeakMonitor { node: AudioService.sink; enabled: OsdService.shown }`.

---

### Common mistakes

❌ No tracker, so volume reads 0 and writes log "not bound"
```qml
Text { text: Pipewire.defaultAudioSink.audio.volume }
```
✅ Bind it, and null-guard it
```qml
PwObjectTracker { objects: [Pipewire.defaultAudioSink] }
Text { text: Pipewire.defaultAudioSink?.audio?.volume ?? 0 }
```

❌ Writing in `onValueChanged`, which creates a feedback loop and makes UI and key changes indistinguishable
```qml
Slider { value: AudioService.volume; onValueChanged: AudioService.setVolume(value) }
```
✅ Write in `onMoved`
```qml
Slider { value: AudioService.volume; onMoved: AudioService.setVolume(value, true) }
```

❌ Setting the read-only default
```qml
Pipewire.defaultAudioSink = node          // error: read-only property
```
✅ Set the preference
```qml
Pipewire.preferredDefaultAudioSink = node
```

❌ Filtering app streams with `!n.isSink`, which gives you *recording* apps, not playback
```js
nodes.filter(n => n.isStream && !n.isSink)
```
✅ Playback streams are sink-side
```js
nodes.filter(n => n.audio && n.isStream && n.isSink)
```

❌ Converting volume with your own curve (`Math.pow(v, 3)`): Quickshell already gives the
cube-rooted perceptual value, so you'd apply it twice.
✅ Use `audio.volume` as-is. 0.5 equals `wpctl`'s 0.50.

❌ Different limits in different places (`wpctl -l 1.0` in binds, 1.5 in the service): the slider
shows 130%, then the next key press snaps it to 100%.
✅ One limit, the same in `hyprland.conf` and `AudioService.maxVolume`.

❌ OSD on every `volumeChanged`: it flashes at startup and on every device switch.
✅ Startup, switch and UI guards (10.10).

❌ Tracking every node forever "just in case".
✅ Track the defaults in the service. Track list rows per delegate, only while they're visible.

---

### Check yourself

1. What does "binding" a PipeWire node mean, and which properties need it?

   <details><summary>Answer</summary>
   Quickshell subscribes to the node's parameters (volume, mute, channel map, property dict) over
   the PipeWire protocol. Unbound nodes only carry cheap static info. `audio.volume`, `audio.muted`,
   `audio.volumes`, `audio.channels` and `properties` (also `PwLink.state`) are only valid while
   bound by a `PwObjectTracker`.
   </details>

2. Firefox is playing music. What are its `isSink` and `isStream` values, and why might that surprise you?

   <details><summary>Answer</summary>
   `isSink: true`, `isStream: true`. Its media class `Stream/Output/Audio` maps to Audio + Sink +
   Stream in Quickshell. You might expect "an app that outputs audio" to be a source, but the
   flags describe it as the sink-side stream that feeds into a sink.
   </details>

3. You set `Pipewire.preferredDefaultAudioSink = hdmi` but `defaultAudioSink` stays on the speakers. Is that a bug?

   <details><summary>Answer</summary>
   Not necessarily. The preferred default is a hint. If WirePlumber can't use that node right now
   (no active profile, monitor asleep, unplugged), the actual default differs. Check
   `wpctl status` and the card's profile.
   </details>

4. `AudioService.volume` is `1.3`. What does the user hear, and what does `wpctl get-volume` print?

   <details><summary>Answer</summary>
   130%, software-amplified above the hardware maximum (possible clipping). `wpctl` prints
   `Volume: 1.30`. Both use the same cube-root perceptual scale.
   </details>

5. Why does the OSD controller use `Qt.callLater` before comparing `AudioService.sink` with the last sink?

   <details><summary>Answer</summary>
   A device switch updates several bindings (`sink`, `volume`, `muted`) in one batch, and their
   signal order isn't guaranteed. Deferring the check to after the batch means the identity
   comparison sees the new sink, so the volume jump is recognised as a switch and not shown.
   </details>

6. Where should the `PwObjectTracker` for each app stream live, and why?

   <details><summary>Answer</summary>
   Inside each row's delegate (`objects: [modelData.source]`). Binding then lasts exactly as long
   as the row exists: when the panel's Loader unloads, the rows and their trackers are destroyed,
   and the nodes are unbound.
   </details>

7. Name one advantage of `wpctl` keybinds over IPC keybinds for volume.

   <details><summary>Answer</summary>
   They work without the shell (if Quickshell crashed or is reloading), and the shell still gets
   change notifications from PipeWire, so the OSD works too.
   </details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service) · [Next: Chapter 11](Chapter-11-The-Brightness-service.md#chapter-11--the-brightness-service)
