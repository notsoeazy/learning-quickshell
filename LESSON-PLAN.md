# Lesson Plan — Quickshell & QML, from zero to the Island Shell

**Audience:** someone comfortable with Linux, Hyprland and basic programming (any language), but
new to QML and Quickshell.
**Goal:** by the end you can build the planned Island Shell (see `island-shell/docs`) by hand.
**Target:** Quickshell 0.3.2, Qt 6.6+, Hyprland, Arch Linux.
**Format:** 4 parts, 15 chapters. Each chapter has goals, concept explanations, runnable code
snippets, a "Try it" exercise, common mistakes and a short self-check. Each part ends with a
mini project that becomes a piece of the final shell.

---

## Part I: QML foundations (you can't skip this)

| # | Chapter | You will learn | Mini-result |
|---|---|---|---|
| 1 | **Setup & your first shell** | install, `qs -c`, config dirs, `shell.qml`, hot reload, logs, qmlls/LSP, reading errors | a "hello" bar at the top of the screen |
| 2 | **The QML language** | object tree, properties & types, `id`, bindings vs assignments, JS expressions, signals & handlers, functions, `Connections`, `console.log` | a clock label that updates itself |
| 3 | **Visual items & layout** | `Item`, `Rectangle`, `Text`, `Image`, coordinates, anchors, `Row`/`Column`, `RowLayout`/`ColumnLayout`, `Layout.*`, **implicit vs explicit size**, `clip`, z-order | a pill that sizes itself to its content |
| 4 | **Interaction & animation** | `MouseArea`, `TapHandler`, `HoverHandler`, keys & `Shortcut`, `Behavior`, `NumberAnimation`/`ColorAnimation`/`SpringAnimation`, easing curves, `states`/`transitions`, opacity fades | a pill that grows on hover with smooth motion |
| 5 | **Components, models & loaders** | custom components (files), `property`/`required property`/`readonly`, `signal`, inline `component`, `Repeater`, `ListView`, models & delegates (`modelData`), `ScriptModel`, `Loader`, lifecycle (`onCompleted`/`onDestruction`) | reusable `IconButton` + a list of items |

**Part I project:** a standalone pill with a clock and three buttons, which animates its width
when the text changes.

## Part II: Quickshell core

| # | Chapter | You will learn | Mini-result |
|---|---|---|---|
| 6 | **Windows on Wayland** | `ShellRoot`, `Scope`, `PanelWindow`, layer-shell layers, anchors & margins, `exclusiveZone`/`exclusionMode`, transparency, `mask` + `Region`, `keyboardFocus`, `Variants` per screen, `PopupWindow`, `FloatingWindow`, `LazyLoader` | a transparent, click-through top bar on every monitor |
| 7 | **Project structure, singletons & state** | `qs.*` imports, auto `qmldir`, `pragma Singleton`, services pattern, `PersistentProperties`, hot reload, `Config` tokens, the one-direction data flow | a `Config` singleton + a `State` singleton |
| 8 | **Processes, files, time & IPC** | `Process`, `StdioCollector`, `SplitParser`, `exec`/detached, `FileView` + `JsonAdapter`, `Timer`, `SystemClock`, `IpcHandler` + `qs ipc`, `GlobalShortcut`, Hyprland binds | settings persisted to JSON + a toggle bound to a key |

**Part II project:** the bar from Part I, on every monitor, with persisted settings and an IPC `toggle`.

## Part III: System services

| # | Chapter | You will learn | Mini-result |
|---|---|---|---|
| 9 | **Hyprland service** | `Quickshell.Hyprland`: `Hyprland.workspaces/monitors/toplevels`, `focusedMonitor`, `activeWorkspace`, `dispatch`, `rawEvent` + `refresh*`, `HyprlandFocusGrab`, `hyprctl -j` fallbacks; writing a `HyprlandService` | per-monitor workspace dots + active window title |
| 10 | **Audio service** | `Quickshell.Services.Pipewire`: nodes, `defaultAudioSink/Source`, `PwObjectTracker`, volume & mute, per-app streams, `wpctl` keybinds, writing an `AudioService`, building a slider + OSD | volume icon, slider and OSD |
| 11 | **Brightness service** | backlight on Linux (`/sys/class/backlight`), `brightnessctl`, watching changes with `FileView`, external monitors with `ddcutil` (DDC/CI), debouncing, permissions (udev/video group), writing a `BrightnessService` | brightness slider + OSD that follows the hardware keys |
| 12 | **Other services** | Battery (`UPower`), Wi-Fi (`Quickshell.Networking`, `connectWithPsk`), Bluetooth (`Quickshell.Bluetooth`), media (`Mpris`), tray (`SystemTray`), notifications (`NotificationServer`), gating scans by visibility | status icons for the bar |

**Part III project:** a complete collapsed bar: workspaces · clock · net · bt · volume · brightness · battery.

## Part IV: Building the Island Shell

| # | Chapter | You will learn | Mini-result |
|---|---|---|---|
| 13 | **The morphing island** | fixed window + mask, morphing surface, `Binding` + `RestoreNone`, the Loader-per-view repeater, cross-fade, a hitBox union, the controller + view registry | an island that morphs between two views |
| 14 | **Control panel, routing & IPC** | pages with one Loader, `navigate`/`back`, deep-links over IPC, focus grab + Escape, keyboard focus modes, Wi-Fi and Bluetooth pages with `ScriptModel` | a working control panel |
| 15 | **Capture, wallpaper, debugging & performance** | Overlay windows, `ScreencopyView`, grim, detached recorder, annotation with `Shape`, Background-layer wallpaper with cross-fade, debugging table, memory checks, capstone checklist | screenshots, recording and a wallpaper |

**Final project:** the Island Shell from `island-shell/docs/TASKS.md`.

---

## How to study

- Do the chapters in order. Type every snippet yourself rather than pasting it.
- Keep `qs -c learn` running in a terminal. Every save hot-reloads.
- Use a separate config, `~/.config/quickshell/learn/`, for experiments. Build the real shell in `~/.config/quickshell/island/`.
- Spend about 1–2 evenings per chapter. Parts I–II take about a week, III about a week, IV about two weeks.

## Writing standards for the course (for the chapter authors)

- Each chapter starts with **Goals** and **Prerequisites** and ends with **Try it**, **Common mistakes** and **Check yourself**.
- Snippets are complete enough to paste into `shell.qml` or a named file, with imports shown.
- Explain *why* before *how*. Compare ❌ vs ✅ where a mistake is common.
- Use the shell's own names (`Config`, `IslandController`, `*Service`) so the lessons flow straight into the project.
- Mark anything not verified in the docs or source as `// VERIFY`.
