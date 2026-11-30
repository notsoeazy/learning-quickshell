## Chapter 11 — The Brightness service

### Goals

By the end of this chapter you will:

- know that **Quickshell has no brightness module**, and what that means for the design;
- understand laptop backlights in `/sys/class/backlight`, and the three ways to get write
  permission (udev/`video` group, logind, setuid);
- use `brightnessctl` (`-m`, `-d`, `-c`, `set 5%+`) and logind's `SetBrightness` from QML;
- choose a strategy for **noticing changes** made outside the shell: `FileView.watchChanges`,
  `udevadm monitor`, or polling, and know their limits;
- control **external monitors** over DDC/CI with `ddcutil`, and handle how slow it is;
- write a `BrightnessService` that maps each Quickshell screen to its backlight or DDC bus, with
  **write coalescing**, a slider, IPC for keys, and an **OSD** that follows the hardware keys;
- know where keyboard backlights and night light (`hyprsunset`) fit in.

### Prerequisites

- [Chapters 1](Chapter-01-Setup-and-your-first-shell.md#chapter-1--setup--your-first-shell)–[10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service). You'll reuse `Process`/`StdioCollector`/`SplitParser`, `FileView`, `Timer`,
  `IpcHandler` ([ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc)), `HyprlandService` ([ch. 9](Chapter-09-The-Hyprland-service.md#chapter-9--the-hyprland-service)) and the `OsdService` ([ch. 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service)).
- A laptop for the backlight half, and an external monitor with DDC/CI enabled in its on-screen menu for the DDC half.
- Packages: `brightnessctl`, and optionally `ddcutil`.

```bash
sudo pacman -S brightnessctl ddcutil
```

---

### 11.1 There is no `Quickshell.Services.Brightness`

Quickshell 0.3.2 has modules for PipeWire, UPower, NetworkManager, BlueZ, MPRIS and more, but
**nothing for brightness**. A search of the whole source tree (`src/`) for `backlight`,
`brightness` or `gamma` finds no match. So brightness is the first service you build entirely
yourself from the [ch. 8](Chapter-08-Processes-files-time-and-IPC.md#chapter-8--processes-files-time--ipc) building blocks:

| Need | Tool |
|---|---|
| read the current level | `brightnessctl -m`, `FileView` on sysfs, `ddcutil getvcp` |
| write a new level | `brightnessctl set`, logind `SetBrightness`, `ddcutil setvcp` |
| notice outside changes | `udevadm monitor` (backlight), polling (DDC), IPC from your keybinds |

That's also why every real shell's brightness service looks different (11.11). caelestia and end4
shell out to `brightnessctl`/`ddcutil`, and DMS ships a whole Go backend for it.

---

### 11.2 Laptop backlight in sysfs

The kernel exposes each backlight controller as a directory:

```bash
ls /sys/class/backlight/
# intel_backlight          (Intel)    amdgpu_bl1 (AMD)    nvidia_0 / acpi_video0 (others)

cd /sys/class/backlight/intel_backlight
cat max_brightness      # 96000        the hardware maximum (raw units, NOT percent)
cat brightness          # 48000        the level that was last requested (read/write)
cat actual_brightness   # 48000        what the driver reports the hardware is at (read-only)
cat type                # raw | platform | firmware
```

- Values are **raw integers** from 0 to `max_brightness`, and the max varies wildly
  (7, 255, 1023, 96000…). Always convert: `fraction = brightness / max_brightness`.
- `brightness` is the value you write. `actual_brightness` can differ briefly, or permanently on
  some firmware. For display, read `brightness`. For debugging, compare both.
- `0` may turn the panel fully off on some laptops. Keep a minimum of 1 raw step or 1%.
- Some laptops expose **two** devices (e.g. `acpi_video0` + `intel_backlight`), and only one
  works. Test each with `brightnessctl -d <name> set 50%`. Our service lets you override the choice.

#### Permissions

By default these files are writable by root only:

```bash
echo 30000 > /sys/class/backlight/intel_backlight/brightness
# bash: …/brightness: Permission denied
```

You have three ways in. Each one works without `sudo`:

**1. udev rule + `video` group.** brightnessctl's README says it installs udev rules that give
`backlight` devices to the `video` group and LEDs to the `input` group. Add yourself to those
groups and log in again:

```bash
sudo usermod -aG video,input "$USER"
# then log out and back in; check with:  id | tr ',' '\n' | grep -E 'video|input'
```

The rule looks like this. Write it yourself only if your distro's package doesn't ship one (// VERIFY
the file name in `pacman -Ql brightnessctl | grep rules`):

```ini
# /etc/udev/rules.d/90-backlight.rules
ACTION=="add", SUBSYSTEM=="backlight", RUN+="/bin/chgrp video $sys$devpath/brightness", RUN+="/bin/chmod g+w $sys$devpath/brightness"
ACTION=="add", SUBSYSTEM=="leds", RUN+="/bin/chgrp input $sys$devpath/brightness", RUN+="/bin/chmod g+w $sys$devpath/brightness"
```

**2. systemd-logind `SetBrightness`.** logind lets the user of the **active local session** set the
brightness of a `backlight` or `leds` device over D-Bus, with no groups and no polkit:

```bash
#                destination              object path                           interface                      method        sig  class     device           RAW value
busctl call org.freedesktop.login1 /org/freedesktop/login1/session/auto org.freedesktop.login1.Session SetBrightness ssu backlight intel_backlight 30000
```

brightnessctl's source (`brightnessctl.c`, `logind_set_brightness()`) makes exactly this call
when it was built with logind support and the sysfs file isn't writable. That's why
`brightnessctl set 50%` often "just works" with no group setup (// VERIFY that your distro's
package enables logind). DMS's Go backend uses the same D-Bus method
(`dms/core/internal/server/brightness/logind.go`).

**3. setuid brightnessctl.** The README lists it as an option. It's the least attractive of the three.

> **Reading** never needs permissions: `brightness`, `max_brightness` and `actual_brightness` are
> world-readable. Only writing does.

---

### 11.3 `brightnessctl` in five commands

```bash
brightnessctl -l                       # list all devices (backlight AND leds)
brightnessctl -m                       # machine-readable info for the default device
# intel_backlight,backlight,48000,50%,96000
#   device         class     cur   pct  max
brightnessctl -d intel_backlight set 40%     # absolute percent
brightnessctl set 5%+                        # relative (+5%); 5%- lowers; +5% also accepted
brightnessctl -q -n2 -e4 set 5%-             # quiet, never below raw 2, exponential curve (k=4)
```

Facts checked in `brightnessctl.c`:

- `-m` prints `device,class,current,percent%,max`, from the format string `"%s,%s,%d,%d%%,%d\n"`.
- Without `-d`/`-c`, it uses the **first `backlight` device**, then falls back to `leds`.
  With several backlights, pass `-d` explicitly.
- Both `5%+` and `+5%` are relative. The sign can come before or after.
- `-n` sets the minimum value (default 1), so `set 0%` doesn't black out the panel.
- `-e[=K]` switches percentages to an exponential curve, which feels more even at the dark end. If
  your keybinds use `-e4`, the "percent" they set is **not** `raw/max`. Either use the same curve
  everywhere, or don't use it at all. Mixing gives a slider that jumps after each key press.
- `-c '*'` includes all classes, and `-d '*::kbd_backlight'` accepts wildcards (11.9).

From QML:

```qml
import QtQuick
import Quickshell
import Quickshell.Io

Scope {
  id: root
  property real brightness: 0       // 0..1

  Process {
    id: read
    running: true
    command: ["brightnessctl", "-m"]
    stdout: StdioCollector {
      onStreamFinished: {
        const f = text.trim().split(",")          // [dev, class, cur, pct, max]
        const cur = parseInt(f[2]), max = parseInt(f[4])
        if (max > 0) root.brightness = cur / max
      }
    }
  }

  function set(fraction) {
    const pct = Math.round(Math.max(0.01, Math.min(1, fraction)) * 100)
    Quickshell.execDetached(["brightnessctl", "-q", "set", pct + "%"])
    brightness = pct / 100
  }
}
```

That's essentially what caelestia does (`caelestia/services/Brightness.qml`). It reads with
`sh -c "echo a b c $(brightnessctl g) $(brightnessctl m)"` and writes with
`Quickshell.execDetached(["brightnessctl", "s", `${rounded}%`])`. It works, but it starts a new
process on every slider tick (11.6 fixes that), and it never notices changes made outside the shell.

---

### 11.4 Reading sysfs directly with `FileView`

`brightnessctl` costs a process spawn per read. sysfs files are tiny and world-readable, so
`FileView` can read them without spawning anything:

```qml
import QtQuick
import Quickshell
import Quickshell.Io

Scope {
  id: root
  property string device: "intel_backlight"
  readonly property string base: `/sys/class/backlight/${device}`

  readonly property int max: parseInt(maxFile.text()) || 1
  readonly property int raw: parseInt(curFile.text()) || 0
  readonly property real brightness: raw / max

  FileView { id: maxFile; path: root.base + "/max_brightness" }
  FileView {
    id: curFile
    path: root.base + "/brightness"
    watchChanges: true                 // inotify; see 11.5 for why this is not enough
    onFileChanged: reload()
  }

  onBrightnessChanged: console.log("brightness:", Math.round(brightness * 100) + "%")
}
```

`text()` re-evaluates when the file is (re)loaded, so `brightness` is a normal binding. Writing
still goes through `brightnessctl` or logind (11.2), because `FileView.setText()` on sysfs needs
write permission and writes the raw number. It also wouldn't work via logind.

---

### 11.5 Noticing changes made outside the shell

Brightness changes from places the shell doesn't control:

- your Hyprland keybind runs `brightnessctl` directly;
- the laptop **firmware** handles the Fn keys by itself (common on ThinkPads and some ASUS models);
- power-profiles or a dim-on-idle daemon dims the screen;
- you ran `brightnessctl` in a terminal.

Without watching, your slider shows a stale value and the OSD never appears. There are three
strategies, roughly from weakest to strongest:

#### A. `FileView.watchChanges` (inotify): may not fire

`watchChanges` uses a `QFileSystemWatcher` (`io/fileview.hpp`), which is inotify on Linux.
**sysfs is not a normal file system.** A value that changes inside the kernel (the firmware
handled the key, the driver updated it) produces **no inotify event**. A write from another process
through the VFS (`brightnessctl` writing the file) may produce one. So it fires for some sources
and silently misses others (// VERIFY on your laptop: press the Fn key, then run `brightnessctl set
10%+` in a terminal, and see which one logs). Don't build on it alone.

#### B. `udevadm monitor`: the event-driven way ✅

When brightness changes through the kernel's backlight class (from sysfs writes, logind, or
hotkeys the driver handles), the kernel emits a **`change` uevent** on the `backlight` subsystem.
udev forwards it to listeners. You can watch it from a terminal:

```bash
udevadm monitor --udev --subsystem-match=backlight
# UDEV  [12345.678901] change   /devices/pci0000:00/0000:00:02.0/drm/card1/card1-eDP-1/intel_backlight (backlight)
```

In QML, run it as a long-lived `Process` and re-read on every `change` line:

```qml
import QtQuick
import Quickshell
import Quickshell.Io

Scope {
  signal backlightChanged()

  Process {
    running: true
    command: ["udevadm", "monitor", "--udev", "--subsystem-match=backlight"]
    stdout: SplitParser {                         // one callback per line
      onRead: line => { if (line.includes(" change ")) debounce.restart() }
    }
  }

  // a key held down produces a burst of events → one re-read at the end
  Timer { id: debounce; interval: 30; onTriggered: backlightChanged() }
}
```

Notes:

- `--udev` prints only events after udev processed them. Without it you get both `KERNEL` and
  `UDEV` lines, which means two re-reads per change.
- If lines arrive in bursts instead of live, `udevadm` is block-buffering into the pipe. Wrap it:
  `["stdbuf", "-oL", "udevadm", "monitor", …]` (// VERIFY whether your udevadm flushes per event).
- The `Process` is killed on hot reload and restarted with the new config. That's fine here.
- This is the approach DMS takes in Go: `dms/core/internal/server/brightness/udev_linux.go`
  subscribes to `SUBSYSTEM=backlight` (plus `drm` and `i2c` for hotplug) and re-reads the
  `brightness` file on `change`.
- Firmware that changes the panel **without** going through the kernel's backlight device produces
  no event. That's rare on modern hardware, but polling (C) is the last resort.

#### C. Polling: only while visible

```qml
Timer {
  interval: 2000
  repeat: true
  running: panelIsOpen            // never poll while nothing shows brightness
  triggeredOnStart: true
  onTriggered: BrightnessService.refreshAll()
}
```

For DDC monitors (11.7), polling is the **only** option. A monitor doesn't tell the PC when you
press its own buttons. Poll every few seconds, only while a brightness UI is visible, and gate it
like any other background work (PRACTICES §6: start in `onCompleted`, stop in `onDestruction`).

#### D. Not needing to notice: route keys through the shell

If your keybinds call **the shell** instead of `brightnessctl`, the shell *makes* the change, so it
knows about it without watching anything:

```ini
# ~/.config/hypr/hyprland.conf
bindel = , XF86MonBrightnessUp,   exec, qs -c island ipc call brightness up   || brightnessctl -q -n2 set 5%+
bindel = , XF86MonBrightnessDown, exec, qs -c island ipc call brightness down || brightnessctl -q -n2 set 5%-
```

The `|| brightnessctl …` fallback keeps the keys working if the shell isn't running (// VERIFY
that `qs ipc call` exits non-zero when no instance is found). end4 does exactly this, in Hyprland's
Lua syntax (`end4/dots/.config/hypr/hyprland/keybinds.lua`):
`qsIpcCall .. " brightness increment || brightnessctl s 5%+"`.

**Recommended:** D for your own keys, plus B for everything else. That's what we build.

---

### 11.6 Writing without flooding: coalescing

A slider drag emits `moved` ~60 times a second. Spawning `brightnessctl` 60 times a second is
wasteful, and for DDC (next section) it's harmful. We want **"latest value wins"**:

1. Store the requested value in `_pending` and update the UI immediately (optimistic).
2. Start a short timer. When it fires, if no write is running, write `_pending` and clear it.
3. When the write process exits, if a newer `_pending` arrived meanwhile, start the timer again.

```qml
// the core of the pattern (full version in 11.8)
property real brightness: 0
property real _pending: NaN

function setBrightness(v) {
  brightness = v                       // UI follows the finger instantly
  _pending = v
  if (!writer.running) flush.restart()
}

Timer {
  id: flush
  interval: 16                         // ~1 frame for sysfs; 250+ ms for DDC
  onTriggered: {
    if (isNaN(_pending) || writer.running) return
    writer.command = ["brightnessctl", "-q", "set", Math.round(_pending * 100) + "%"]
    _pending = NaN
    writer.running = true
  }
}

Process {
  id: writer
  onExited: if (!isNaN(_pending)) flush.restart()    // a newer value arrived: send it
}
```

Why not `writer.exec([...])` every time? `Process.exec()` is documented as "launch a process …
**stopping any currently running process**". For `brightnessctl` that's merely wasteful, but
killing `ddcutil` in the middle of an I²C transaction can leave the monitor confused. end4's
`services/Brightness.qml` calls `setProc.exec(["ddcutil", …])` from a 300 ms timer, so a slow
`setvcp` can be interrupted by the next one. Our queue never overlaps writes.

caelestia's variant (`services/Brightness.qml`, `component Monitor`): for DDC monitors, while a
500 ms timer runs, new values go into `queuedBrightness`, and the timer applies the last one when it
fires. Same idea.

---

### 11.7 External monitors: DDC/CI with `ddcutil`

External monitors have no `/sys/class/backlight` entry. Their brightness lives *in the monitor* and
is set over **DDC/CI**, a tiny I²C protocol on the video cable. VCP feature code **`0x10`** is brightness.

#### Setup (once)

```bash
# 1. the kernel module that creates /dev/i2c-* (not always loaded by default)
echo i2c-dev | sudo tee /etc/modules-load.d/i2c-dev.conf
sudo modprobe i2c-dev

# 2. permissions: ddcutil ships /usr/lib/udev/rules.d/60-ddcutil-i2c.rules, which uses the
#    "uaccess" tag so the logged-in user gets access. Older setups use an "i2c" group instead:
#    sudo groupadd --system i2c; sudo usermod -aG i2c "$USER"   (then re-login)

# 3. enable DDC/CI in the monitor's own on-screen menu (often off by default)

ddcutil detect --brief
```

```text
Display 1
   I2C bus:          /dev/i2c-4
   DRM connector:    card1-DP-1
   Monitor:          DEL:DELL U2720Q:ABC1234
```

```bash
ddcutil --bus 4 getvcp 10 --brief     # → VCP 10 C 50 100     (feature, type C=continuous, current, max)
ddcutil --bus 4 setvcp 10 70          # set to 70 (of max)
ddcutil --bus 4 setvcp 10 + 10        # relative; the sign must be separated by spaces
```

The man page (`man ddcutil`) confirms `--bus`/`-b`, `--display`/`-d`, `--brief` (machine-readable
`getvcp` output), the relative `+`/`-` syntax, and that `--noverify` is the default for `setvcp`.

#### Why DDC is different

- **Slow.** The DDC/CI spec requires waits between messages, so each call takes tens to hundreds of
  milliseconds, and `detect` can take seconds. ddcutil's `--enable-dynamic-sleep` (on by default
  in 2.x) and `--sleep-multiplier` tune this.
- **Fragile.** Overlapping commands on the same bus, or very frequent writes, can make some monitors
  ignore commands or glitch. **Never overlap, and coalesce at 250–500 ms.**
- **Use `--bus`, not `--display`.** Display numbers can change between detections. The bus is tied
  to the connector. Passing `--bus` also skips a detection step, which makes it faster.
- **Map bus → screen by connector.** `DRM connector: card1-DP-1` minus the `card1-` prefix is
  `DP-1`, which is exactly `ShellScreen.name`. caelestia and end4 both do this. caelestia's regexes are
  `/I2C bus:[ ]*\/dev\/i2c-([0-9]+)/` and `/DRM connector:\s+(.*)/` with
  `.replace(/^card\d+-/, "")`.
- **No change notifications.** Poll while visible (11.5 C).

> **Alternative:** the out-of-tree `ddcci-driver-linux` kernel module (AUR
> `ddcci-driver-linux-dkms`) exposes DDC monitors as `/sys/class/backlight/ddcci*`. Then
> `brightnessctl -d ddcci4 set 50%` works, and your backlight code path covers external monitors too.
> It's handy, but it's another DKMS module to maintain.

---

### 11.8 The `BrightnessService` singleton

Design:

- One **`Display`** object per Quickshell screen (`Variants { model: Quickshell.screens }`), each
  with a `kind`: `"backlight"` (internal panel), `"ddc"` (external with DDC), or `"none"`.
- Internal panels are recognised by connector name (`eDP-*`, `LVDS-*`, `DSI-*`). This avoids
  caelestia's behaviour where any non-DDC screen drives the laptop backlight.
- Reads with `brightnessctl -m` or `ddcutil getvcp --brief`. Writes are coalesced and never overlap.
- Backlight changes are watched with `udevadm monitor`. DDC is polled only while someone asks
  (`acquirePolling()`/`releasePolling()`).
- Keys reach it through `IpcHandler` and act on the **focused** monitor (`HyprlandService`).
- `osdRequested(display)` fires for key presses and for outside changes, but not for slider drags.

```qml
// services/BrightnessService.qml
pragma Singleton
pragma ComponentBehavior: Bound

import QtQuick
import Quickshell
import Quickshell.Io
import qs.services

Singleton {
  id: root

  // ── settings (move to Config later) ─────────────────────────────
  readonly property real step: 0.05
  readonly property real minimum: 0.01            // never fully black from the shell
  property string preferredBacklight: ""         // override, e.g. "intel_backlight"

  // ── discovery results ───────────────────────────────────────────
  property string backlightDevice: ""
  property var ddcBuses: ({})                     // { "DP-1": "4", … }

  readonly property list<Display> displays: variants.instances   // like caelestia's list<Monitor>
  signal osdRequested(var display)

  // ── queries ─────────────────────────────────────────────────────
  function forScreen(screen) {
    return displays.find(d => d.screen === screen) ?? null
  }
  function focusedDisplay() {
    const name = HyprlandService.focusedMonitor?.name ?? ""
    return displays.find(d => d.name === name && d.available)
        ?? displays.find(d => d.kind === "backlight" && d.available)   // fallback: laptop panel
        ?? null
  }

  // ── actions ─────────────────────────────────────────────────────
  function stepFocused(direction) {
    const d = focusedDisplay()
    if (!d) return
    d.setBrightness(d.brightness + direction * step)
    osdRequested(d)
  }
  function refreshAll() { displays.forEach(d => d.refresh()) }

  // DDC polling is reference-counted: UIs that show brightness acquire it while visible.
  property int _pollers: 0
  function acquirePolling() { _pollers++ }
  function releasePolling() { _pollers = Math.max(0, _pollers - 1) }

  Timer {
    interval: 3000
    repeat: true
    running: root._pollers > 0
    triggeredOnStart: true
    onTriggered: root.displays.filter(d => d.kind === "ddc").forEach(d => d.refresh())
  }

  // ── per-screen objects ──────────────────────────────────────────
  Variants {
    id: variants
    model: Quickshell.screens
    Display {}
  }

  component Display: Scope {
    id: disp
    required property ShellScreen modelData
    readonly property ShellScreen screen: modelData
    readonly property string name: modelData?.name ?? ""
    readonly property bool internal: /^(eDP|LVDS|DSI)-/.test(name)
    readonly property string bus: root.ddcBuses[name] ?? ""
    readonly property string kind: internal && root.backlightDevice !== "" ? "backlight"
                                 : bus !== ""                               ? "ddc"
                                 :                                            "none"
    property bool ready: false
    readonly property bool available: kind !== "none" && ready

    property real brightness: 0          // 0..1, what the UI shows
    property int maxRaw: 100
    property real _pending: NaN
    property double _lastWrite: 0

    function setBrightness(v) {
      if (kind === "none") return
      const clamped = Math.max(root.minimum, Math.min(1, v))
      brightness = clamped               // optimistic
      _pending = clamped
      if (!writer.running) flush.restart()
    }

    function refresh() {
      if (kind === "none") return
      if (writer.running || !isNaN(_pending)) return      // we are mid-write
      if (Date.now() - _lastWrite < 600) return           // our own write echoing back
      reader.exec(kind === "backlight"
        ? ["brightnessctl", "-m", "-d", root.backlightDevice]
        : ["ddcutil", "--bus", bus, "getvcp", "10", "--brief"])
    }

    onKindChanged: { ready = false; refresh() }
    Component.onCompleted: refresh()

    Process {
      id: reader
      stdout: StdioCollector {
        onStreamFinished: {
          let cur = NaN, max = NaN
          if (disp.kind === "backlight") {
            const f = text.trim().split(",")              // dev,class,cur,pct%,max
            cur = parseInt(f[2]); max = parseInt(f[4])
          } else {
            const f = text.trim().split(/\s+/)            // VCP 10 C cur max
            if (f[0] === "VCP" && f[2] === "C") { cur = parseInt(f[3]); max = parseInt(f[4]) }
          }
          if (!(max > 0) || isNaN(cur)) {
            console.warn(`BrightnessService: can't parse ${disp.name}:`, text.trim())
            return
          }
          const v = cur / max
          const external = disp.ready && Math.abs(v - disp.brightness) > 0.005
          disp.maxRaw = max
          disp.brightness = v
          disp.ready = true
          if (external) root.osdRequested(disp)        // keys/firmware/other tools changed it
        }
      }
    }

    Timer {
      id: flush
      interval: disp.kind === "ddc" ? 300 : 16
      onTriggered: {
        if (isNaN(disp._pending) || writer.running) return
        const v = disp._pending
        disp._pending = NaN
        disp._lastWrite = Date.now()
        writer.command = disp.kind === "backlight"
          ? ["brightnessctl", "-q", "-d", root.backlightDevice, "set", Math.round(v * 100) + "%"]
          : ["ddcutil", "--bus", disp.bus, "setvcp", "10", String(Math.round(v * disp.maxRaw))]
        writer.running = true
      }
    }

    Process {
      id: writer
      onExited: (exitCode, exitStatus) => {
        disp._lastWrite = Date.now()
        if (exitCode !== 0) console.warn(`BrightnessService: write failed on ${disp.name} (${exitCode})`)
        if (!isNaN(disp._pending)) flush.restart()       // newer value arrived meanwhile
      }
    }
  }

  // ── discovery: backlight device ─────────────────────────────────
  Process {
    running: true
    command: ["sh", "-c", 'for d in /sys/class/backlight/*; do [ -e "$d" ] && echo "${d##*/} $(cat "$d/type")"; done']
    stdout: StdioCollector {
      onStreamFinished: {
        const devs = text.trim().split("\n").filter(l => l).map(l => l.split(" ")[0])
        if (devs.length > 1) console.log("BrightnessService: several backlights:", devs.join(", "))
        root.backlightDevice = devs.includes(root.preferredBacklight) ? root.preferredBacklight
                                                                       : (devs[0] ?? "")
      }
    }
  }

  // ── discovery: DDC buses (slow, so run once and on screen hotplug) ──
  Process {
    id: ddcDetect
    running: true
    command: ["sh", "-c", "command -v ddcutil >/dev/null && ddcutil detect --brief"]
    stdout: StdioCollector {
      onStreamFinished: {
        const map = {}
        for (const block of text.split("\n\n")) {
          if (!block.startsWith("Display ")) continue        // skips "Invalid display" blocks
          const bus  = block.match(/I2C bus:\s*\/dev\/i2c-(\d+)/)?.[1]
          const conn = block.match(/DRM connector:\s*(\S+)/)?.[1]?.replace(/^card\d+-/, "")
          if (bus && conn) map[conn] = bus
        }
        root.ddcBuses = map                                  // reassign, never mutate (PRACTICES §5)
      }
    }
  }
  Timer { id: ddcRescan; interval: 2000; onTriggered: ddcDetect.running = true }
  Connections {
    target: Quickshell
    function onScreensChanged() { ddcRescan.restart() }     // monitors need time to wake up
  }

  // ── watching the backlight (11.5 B) ─────────────────────────────
  Process {
    running: root.backlightDevice !== ""
    command: ["udevadm", "monitor", "--udev", "--subsystem-match=backlight"]
    stdout: SplitParser {
      onRead: line => { if (line.includes(" change ")) udevDebounce.restart() }
    }
  }
  Timer {
    id: udevDebounce
    interval: 30
    onTriggered: root.displays.filter(d => d.kind === "backlight").forEach(d => d.refresh())
  }

  // ── keys (11.5 D) ───────────────────────────────────────────────
  IpcHandler {
    target: "brightness"
    function up(): void   { root.stepFocused(1) }
    function down(): void { root.stepFocused(-1) }
    function set(percent: int): void {
      const d = root.focusedDisplay()
      if (!d) return
      d.setBrightness(percent / 100)
      root.osdRequested(d)
    }
    function get(): int {
      const d = root.focusedDisplay()
      return d ? Math.round(d.brightness * 100) : -1
    }
  }
}
```

Walking through the tricky parts:

- **`Scope` as the `Variants` delegate.** `Scope` is non-visual and accepts children (its default
  property is `children`), so `Process` and `Timer` can sit inside each `Display`. caelestia uses
  `QtObject` with `readonly property Process initProc: Process {…}` for the same purpose.
- **`displays: variants.instances`.** `Variants.instances` is the live list of created objects. It
  updates when you plug in a monitor.
- **Echo suppression.** Our own write causes a udev `change` event, which calls `refresh()`. Without
  the `_lastWrite` guard, the read could land mid-drag and make the slider jump back. With it, our
  own writes are ignored for 600 ms, and external changes still get through.
- **`external` flag.** The first read after startup or a hotplug sets `ready` without requesting
  an OSD. Later reads that differ from what we believed mean someone else changed it, so we show
  the OSD.
- **The OSD fires once per key press.** `stepFocused` emits it directly. The udev echo is suppressed.

---

### 11.9 Slider and OSD

#### Slider (one per display)

```qml
// components/BrightnessRow.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Quickshell
import qs.services

RowLayout {
  id: row
  required property ShellScreen screen
  readonly property var display: BrightnessService.forScreen(screen)

  visible: display?.available ?? false
  spacing: 8

  Component.onCompleted: BrightnessService.acquirePolling()   // DDC polling only while visible
  Component.onDestruction: BrightnessService.releasePolling()

  Text {
    font.family: "Material Symbols Rounded"; font.pixelSize: 20
    color: "white"
    text: row.display?.kind === "ddc" ? "desktop_windows" : "light_mode"
  }
  Slider {
    Layout.fillWidth: true
    from: 0; to: 1
    value: row.display?.brightness ?? 0
    onMoved: row.display?.setBrightness(value)        // coalesced inside the service
  }
  Text {
    color: "white"
    Layout.preferredWidth: 36
    text: Math.round((row.display?.brightness ?? 0) * 100) + "%"
  }
}
```

There's no debounce in the view. The service coalesces writes, so the view stays simple, and every
caller (slider, keys, IPC) gets the same protection.

#### OSD on hardware keys

Extend the `OsdService` from [ch. 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service):

```qml
// services/OsdService.qml (additions)
property var brightnessDisplay: null

Connections {
  target: BrightnessService
  function onOsdRequested(display) {
    root.brightnessDisplay = display
    root.show("brightness")            // same startup guard and hide timer as volume
  }
}
```

```qml
// components/BrightnessOsd.qml
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Quickshell
import Quickshell.Wayland
import qs.services

LazyLoader {
  active: OsdService.shown && OsdService.kind === "brightness"

  PanelWindow {
    // show it on the monitor whose brightness changed
    screen: OsdService.brightnessDisplay?.screen ?? null
    anchors.bottom: true
    margins.bottom: 80
    implicitWidth: 260; implicitHeight: 48
    color: "transparent"
    exclusionMode: ExclusionMode.Ignore
    WlrLayershell.layer: WlrLayer.Overlay
    WlrLayershell.namespace: "learn-osd"
    mask: Region {}

    Rectangle {
      anchors.fill: parent
      radius: height / 2
      color: "#dd1c1c1e"
      RowLayout {
        anchors.fill: parent
        anchors.leftMargin: 16; anchors.rightMargin: 16
        spacing: 10
        Text { font.family: "Material Symbols Rounded"; font.pixelSize: 22; color: "white"; text: "light_mode" }
        ProgressBar { Layout.fillWidth: true; from: 0; to: 1; value: OsdService.brightnessDisplay?.brightness ?? 0 }
      }
    }
  }
}
```

And the binds (11.5 D), with the laptop's dedicated keys:

```ini
# ~/.config/hypr/hyprland.conf
bindel = , XF86MonBrightnessUp,   exec, qs -c learn ipc call brightness up   || brightnessctl -q -n2 set 5%+
bindel = , XF86MonBrightnessDown, exec, qs -c learn ipc call brightness down || brightnessctl -q -n2 set 5%-
```

Test the OSD path for outside changes too: run `brightnessctl set 30%` in a terminal. udev
reports it, `refresh()` reads 30%, `external` is true, and the OSD appears.

---

### 11.10 Keyboard backlight and night light

#### Keyboard backlight: `/sys/class/leds`

Keyboard backlights are **LEDs**, not backlights:

```bash
ls /sys/class/leds/
# input3::capslock  input3::numlock  tpacpi::kbd_backlight  phy0-led  …
cat /sys/class/leds/tpacpi::kbd_backlight/max_brightness     # often just 2 or 3
brightnessctl -d '*::kbd_backlight' set 1                    # wildcard device name
```

- The max is tiny (2–3 levels), so step by **1 raw unit**, not 5%.
- Filter out indicator LEDs (`::capslock`, `::numlock`, `::scrolllock`, `::lan`, Wi-Fi). DMS
  suppresses exactly these suffixes (`shouldSuppressDevice` in
  `dms/core/internal/server/brightness/sysfs.go`) and also skips LEDs driven by a kernel trigger.
- logind's `SetBrightness` accepts the `leds` class too.

```qml
// services/KbdBacklightService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io

Singleton {
  id: root
  property int level: 0
  property int max: 0
  readonly property bool available: max > 0

  function cycle() {
    if (!available) return
    const next = (level + 1) % (max + 1)
    Quickshell.execDetached(["brightnessctl", "-q", "-d", "*::kbd_backlight", "set", String(next)])
    level = next
  }

  Process {
    running: true
    command: ["brightnessctl", "-m", "-d", "*::kbd_backlight"]
    stdout: StdioCollector {
      onStreamFinished: {
        const f = text.trim().split(",")
        root.level = parseInt(f[2]) || 0
        root.max = parseInt(f[4]) || 0
      }
    }
  }
}
```

#### Night light is *not* brightness

Backlight changes how much light the panel emits. Night light changes the **colour** (and,
optionally, gamma) of what's rendered. On Hyprland, use **hyprsunset**. Quickshell has no gamma API
(no `gamma` anywhere in its source):

```bash
hyprctl hyprsunset temperature 4500    # warmer
hyprctl hyprsunset identity            # off   (// VERIFY subcommand on your hyprsunset version)
hyprctl hyprsunset gamma 80            # software dimming below the backlight minimum
```

end4 wraps this in `services/Hyprsunset.qml` (`hyprctl hyprsunset temperature …`,
`hyprctl hyprsunset gamma …`). Its `Brightness.qml` has a neat trick: pressing "down" at 0%
backlight lowers *gamma* instead, and "up" restores gamma to 100 before raising the backlight
again. That's useful for very dark rooms. Treat gamma as a separate control in your UI, though, because it
also dims screenshots and colour-sensitive work.

---

### 11.11 How the real configs do it

| | caelestia | end4 | DMS |
|---|---|---|---|
| File | `services/Brightness.qml` | `services/Brightness.qml` (comment: "From caelestia … with modifications") | `quickshell/Services/BrightnessService.qml` + Go backend `core/internal/server/brightness/` |
| Laptop write | `execDetached(["brightnessctl","s","N%"])` | `setProc.exec(["brightnessctl","--class","backlight","s","N%","--quiet"])` | Go: sysfs write, or logind `SetBrightness` |
| External | `ddcutil -b BUS setvcp 10 N` | `ddcutil -b BUS setvcp 10 N` | Go: native I²C DDC (`ddc.go`, `VCP_BRIGHTNESS = 0x10`) |
| Mapping | `ddcutil detect --brief` → connector → `ShellScreen.name` | same | DRM sysfs + EDID |
| Watching | none (initial read only) | none, plus anti-flashbang screenshots | udev netlink: backlight/drm/i2c |
| Throttling | 500 ms queue for DDC | 300 ms timer for DDC, but `exec()` can interrupt | backend-side |
| Keys | `CustomShortcut` (global shortcut) + `IpcHandler` | `GlobalShortcut` + `IpcHandler` + bind fallback `\|\| brightnessctl` | IPC → backend |
| Curve | linear % | linear % | optional exponential (exponent 1.2) |

Takeaways for our island:

- The caelestia/end4 *shape* (one object per screen via `Variants`, `ddcutil detect` mapping by
  connector) is a good fit for Quickshell. We kept it.
- DMS's **watching** (udev) is what makes the OSD follow keys handled by firmware and other tools.
  We do the same with `udevadm monitor`, without writing a daemon.
- Never interrupt a DDC write, and never assume every non-DDC screen is the laptop panel.

---

### Try it

1. **Inspect.** Run `brightnessctl -l` and `ls /sys/class/backlight`. Which device does
   `BrightnessService` pick? Set `preferredBacklight` and check that it takes effect.
2. **Watch test.** Add `console.log` to the udev `onRead`. Press your Fn keys with Hyprland
   bindings *disabled* (comment them out). Do you get events? That tells you whether your firmware
   handles the keys itself.
3. **FileView vs udev.** Add the `FileView` watcher from 11.4 next to the service and compare which
   changes each one catches: terminal `brightnessctl`, Fn keys, `busctl … SetBrightness`.
4. **DDC.** If you have an external monitor: run `ddcutil detect --brief`, time
   `ddcutil --bus N getvcp 10 --brief` with `time`, then drag its slider quickly and watch the
   log. Writes should never overlap.
5. **Curve.** Make the slider perceptual: store `brightness` linearly, but write `Math.pow(v, 2)`
   as the hardware value and read with `Math.sqrt`. Then update your keybind fallback to `-e`
   (or drop it) so the two paths agree.
6. **Keyboard.** Bind `XF86KbdBrightnessUp` to `qs -c learn ipc call kbd cycle` by adding an
   `IpcHandler { target: "kbd" … }` to `KbdBacklightService`.

---

### Common mistakes

❌ Looking for a Quickshell brightness import
```qml
import Quickshell.Services.Brightness      // module "…" is not installed
```
✅ Build the service yourself from `Process`, `FileView`, `Timer` and `IpcHandler`.

❌ Treating raw values as percent
```js
brightness = parseInt(curFile.text()) / 100     // 48000 / 100 = 480 "%"
```
✅ Divide by `max_brightness`
```js
brightness = cur / max
```

❌ Spawning a process per slider tick, or interrupting the previous one
```qml
Slider { onMoved: writer.exec(["ddcutil", "--bus", bus, "setvcp", "10", value * 100]) }
```
✅ Coalesce: store `_pending`, write when the previous write exits (11.6).

❌ `FileView { watchChanges: true }` on sysfs as the only watcher: it misses firmware/kernel-side changes.
✅ `udevadm monitor --udev --subsystem-match=backlight` (+ polling for DDC, only while visible).

❌ Setting brightness to 0: some panels turn off completely, and the user can't see to fix it.
✅ Clamp to a minimum (`minimum: 0.01`, `brightnessctl -n2`).

❌ Using `ddcutil --display 1`: display numbers can change after hotplug.
✅ `--bus N`, mapped to `ShellScreen.name` through `DRM connector:`.

❌ Applying the laptop backlight to every non-DDC monitor.
✅ Only `eDP-*`/`LVDS-*`/`DSI-*` get `kind: "backlight"`. Others are `"none"` and the slider is hidden.

❌ Keybinds using `brightnessctl -e4` while the service writes linear percentages: the slider jumps
after each key press.
✅ One curve everywhere, or route keys through IPC.

❌ `sudo` in a keybind or `Process` to get write access.
✅ The `video` group + udev rule, or logind `SetBrightness` (brightnessctl does this automatically).

---

### Check yourself

1. Why does Quickshell need a custom `BrightnessService` when it has one for audio?

   <details><summary>Answer</summary>
   Quickshell 0.3.2 has no brightness module. There's no `backlight`/`brightness` code in its
   source. Audio has PipeWire to talk to, but brightness is spread across sysfs, logind and DDC/CI,
   so we combine `Process`, `FileView`, `Timer` and `IpcHandler` ourselves.
   </details>

2. `max_brightness` is 96000 and `brightness` is 24000. What should the slider show, and what do
   you write to set 60%?

   <details><summary>Answer</summary>
   0.25 (25%). To set 60%, write raw `57600` to sysfs or logind, or just `brightnessctl set 60%`
   and let it convert.
   </details>

3. Name the three ways an unprivileged user can change the laptop backlight.

   <details><summary>Answer</summary>
   (1) A udev rule that makes `brightness` group-writable for `video`, with the user in that group;
   (2) systemd-logind's `org.freedesktop.login1.Session.SetBrightness` for the active session
   (brightnessctl uses it automatically when built with logind); (3) a setuid `brightnessctl`.
   </details>

4. Why can `FileView.watchChanges` on `/sys/class/backlight/*/brightness` miss changes, and what's the better tool?

   <details><summary>Answer</summary>
   It relies on inotify, and sysfs values that change inside the kernel (firmware hotkeys,
   driver updates) don't generate inotify events. The kernel does emit a udev `change` uevent for
   backlight changes, so `udevadm monitor --udev --subsystem-match=backlight` (or a netlink
   listener, as in DMS) is reliable.
   </details>

5. Why do we wait for the previous `ddcutil setvcp` to exit instead of calling `writer.exec()` again?

   <details><summary>Answer</summary>
   `Process.exec()` stops the running process first. Killing `ddcutil` mid-transaction on a slow
   I²C bus can confuse the monitor, and overlapping commands are unreliable anyway. We queue only the
   latest value and send it when the bus is free, which coalesces many slider ticks into a few writes.
   </details>

6. How does `BrightnessService` decide which screen is driven by `ddcutil`, and with which bus?

   <details><summary>Answer</summary>
   It parses `ddcutil detect --brief`. For each valid `Display` block it reads `I2C bus: /dev/i2c-N`
   and `DRM connector: cardX-NAME`, strips `cardX-`, and stores `{ NAME: N }`. A screen whose
   `ShellScreen.name` is in that map gets `kind: "ddc"` and uses `--bus N`.
   </details>

7. The user drags the slider and the OSD pops up. Which part of the design was skipped?

   <details><summary>Answer</summary>
   The slider must call `display.setBrightness()` directly, which never emits `osdRequested`. Only
   `stepFocused()` (keys/IPC) and *external* changes detected in `refresh()` do. If the OSD appears, either
   the slider calls `stepFocused`/IPC, or the `_lastWrite` echo guard is missing, so the udev echo of your
   own write looks like an external change.
   </details>

8. Night light makes the screen look dimmer. Why isn't it part of `BrightnessService`?

   <details><summary>Answer</summary>
   It's a colour/gamma transform done by the compositor (hyprsunset), not the panel's backlight.
   It doesn't save power, and it affects screenshots and colours. Keep it as a separate control. You
   can chain it, like end4 lowering gamma once the backlight is at its minimum.
   </details>

---

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Previous: Chapter 10](Chapter-10-The-Audio-service.md#chapter-10--the-audio-service) · [Next: Chapter 12](Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications)
