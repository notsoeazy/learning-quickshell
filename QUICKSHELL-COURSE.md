# Quickshell & QML — From Zero to the Island Shell

A long, hands-on course for building a Hyprland desktop shell with **Quickshell 0.3.2** and **QML (Qt 6)**.
It starts from "what is a property binding" and ends with the morphing island, control panel,
capture tools and wallpaper described in your `island-shell/docs`.

**How to use this course**

- Work in order. Each chapter has *Goals → concepts with code → Try it → Common mistakes → Check yourself*.
- Experiment in `~/.config/quickshell/learn/` (`qs -c learn`); build the real shell in `~/.config/quickshell/island/`.
- Type the snippets in yourself rather than pasting them. Keep the terminal running `qs` open, because every save hot-reloads.
- `// VERIFY` marks the few claims the authors could not confirm in the Quickshell source or the Qt docs.
  They're collected in the appendix. Check them on your machine.
- Code was checked against the Quickshell **v0.3.2** source but has **not** been run on a live system.
  Expect small fixes when you type it in.

Pace: about 1–2 evenings per chapter. Parts I–II take about a week, Part III about a week, and Part IV about two weeks.

## Table of contents

**Part I — QML foundations**

1. [Setup & your first shell](#chapter-1--setup--your-first-shell)
2. [The QML language](#chapter-2--the-qml-language)
3. [Visual items & layout](#chapter-3--visual-items--layout)
4. [Interaction & animation](#chapter-4--interaction--animation)
5. [Components, models & loaders](#chapter-5--components-models--loaders)

**Part II — Quickshell core**

6. [Windows on Wayland](#chapter-6--windows-on-wayland)
7. [Project structure, singletons & state](#chapter-7--project-structure-singletons--state)
8. [Processes, files, time & IPC](#chapter-8--processes-files-time--ipc)

**Part III — System services**

9. [The Hyprland service](#chapter-9--the-hyprland-service)
10. [The Audio service](#chapter-10--the-audio-service)
11. [The Brightness service](#chapter-11--the-brightness-service)
12. [Other services: battery, Wi-Fi, Bluetooth, media, tray, notifications](#chapter-12--other-services-battery-wi-fi-bluetooth-media-tray-notifications)

**Part IV — Building the Island Shell**

13. [The morphing island](#chapter-13--the-morphing-island)
14. [Control panel, routing & IPC](#chapter-14--control-panel-routing--ipc)
15. [Capture, wallpaper, debugging & performance](#chapter-15--capture-wallpaper-debugging--performance)

Appendix A — [Things to verify](#appendix-a--things-to-verify-on-your-machine) · Appendix B — [Where to go next](#appendix-b--where-to-go-next)

---

# Part I — QML foundations


---

## Chapter 1 — Setup & your first shell

### Goals

By the end of this chapter you will:

- have Quickshell 0.3.2, the fonts and a QML language server installed on Arch;
- know where Quickshell looks for configs and how `qs -c` and `qs -p` pick one;
- run a config in the foreground, read its logs, and use hot reload;
- be able to read a QML error message and jump to the broken line;
- have put a "hello" bar at the top of your screen with `PanelWindow`;
- know what the `//@ pragma` lines at the top of real configs do.

### Prerequisites

- Arch Linux (or an Arch derivative) running Hyprland.
- Basic terminal skills, and a text editor you like (VS Code or Neovim are covered below).
- No QML knowledge yet. Chapter 2 explains the syntax properly. In this chapter, copy the
  snippets, look at what they do, and don't worry about every detail.

---

### 1.1 What Quickshell actually is

Waybar, eww and AGS each give you a toolkit for bars. **Quickshell** gives you a **QML runtime** for
desktop shells. QML is Qt's declarative UI language, the same one KDE Plasma uses. Quickshell
adds the parts a shell needs on top of it:

- **Wayland layer-shell windows** (`PanelWindow`) that can stick to a screen edge, reserve space
  and sit above or below normal windows;
- **system services** (Hyprland, PipeWire, UPower, NetworkManager, Bluetooth, MPRIS,
  notifications, tray) exposed as QML objects you can bind to;
- **IO helpers** (`Process`, `FileView`, `IpcHandler`) and **hot reload**: save a file and the
  shell rebuilds itself in place.

So you'll learn two things side by side: QML itself (Part I) and Quickshell's types (Parts II–III).
The Island Shell from `island-shell/docs` uses both.

### 1.2 Installing on Arch

Quickshell is in Arch's `extra` repository, so you don't need the AUR for it.

```bash
# Quickshell and the Qt modules it uses
sudo pacman -S quickshell qt6-declarative qt6-svg qt6-5compat

# Check the version. This course targets 0.3.x (0.3.2 is current).
qs --version
```

`qs` is the short name of the `quickshell` binary. The two are interchangeable.

> If `pacman` still offers 0.3.1, that's fine for Part I. Everything in these chapters
> works the same. // VERIFY the exact version in `extra` on the day you install.

#### Fonts

The Island Shell uses **Inter** for text and **Material Symbols Rounded** for icons. The icon
font works through *ligatures*: you write the text `wifi` and the font draws a Wi-Fi glyph.
Install both now, because a missing font is a silent failure. Qt falls back to another font
and your icons show up as words.

```bash
sudo pacman -S inter-font
yay -S ttf-material-symbols-variable-git      # AUR

# Check that fontconfig can see them (each should print at least one line)
fc-list | grep -i "Inter"
fc-list | grep -i "Material Symbols Rounded"
```

#### The language server (qmlls)

`qmlls` is Qt's QML language server. It gives you completion, go-to-definition and live
warnings in your editor. It ships with Qt's declarative tools:

```bash
sudo pacman -S qt6-declarative          # already installed above
ls /usr/lib/qt6/bin/qmlls               # the binary usually lives here, not in $PATH   // VERIFY
```

We'll hook it into your editor in section 1.7.

### 1.3 Where configs live

Quickshell looks for configs under `~/.config/quickshell/`. Each **named config** is a folder
with a `shell.qml` inside:

```text
~/.config/quickshell/
├── learn/                 ← this course's playground:  qs -c learn
│   └── shell.qml
└── island/                ← the real shell (Part IV):    qs -c island
    └── shell.qml
```

`shell.qml` is the **entry file**. Quickshell loads it, and everything else is reached from it.
Other `.qml` files in the same folder (and in sub-folders) become reusable types. That's
Chapter 5 and 7.

There's one trap, taken straight from `qs --help`:

> If `~/.config/quickshell/shell.qml` exists, it is registered as the *default* configuration,
> and **no subdirectories will be considered**.

So **never** put a `shell.qml` directly in `~/.config/quickshell/` if you want named configs.
If `qs -c learn` says it can't find the config, check for a stray file there first.

Create the playground:

```bash
mkdir -p ~/.config/quickshell/learn
cd ~/.config/quickshell/learn
touch shell.qml .qmlls.ini          # .qmlls.ini is explained in 1.7
```

### 1.4 Running a config: `qs -c` and `qs -p`

There are two ways to tell Quickshell what to run:

| Command | What it runs |
|---|---|
| `qs` | the default config (`~/.config/quickshell/shell.qml`) |
| `qs -c learn` | the named config `~/.config/quickshell/learn/shell.qml` |
| `qs -p ~/scratch` | `~/scratch/shell.qml`, a config **by path** |
| `qs -p ~/scratch/test.qml` | a single QML file by path |

`-p` is handy for throwaway experiments in any folder. For this course, use `-c learn`. Named
configs get their own state folder and their own instance name, which matters for IPC later.

Useful management commands:

```bash
qs -c learn              # run in the foreground; logs print to this terminal (use this while learning)
qs -c learn -d           # daemonize: run in the background (what Hyprland's exec-once will use)
qs -c learn -n           # --no-duplicate: don't start if an instance of this config is already running
qs list --all            # list running instances
qs kill -c learn         # stop it
```

**Keep a terminal with `qs -c learn` open the whole time you study.** It's your console, your
error panel and your reload indicator all in one.

### 1.5 Your first window: a hello bar

Put this in `~/.config/quickshell/learn/shell.qml`:

```qml
import QtQuick
import Quickshell

PanelWindow {
    // Stick to the top, left and right edges → a full-width bar at the top.
    anchors {
        top: true
        left: true
        right: true
    }
    implicitHeight: 32          // the bar's height in pixels
    color: "#1e1e2e"            // window background

    Text {
        anchors.centerIn: parent
        text: "Hello, Quickshell!"
        color: "#f2f2f7"
        font.family: "Inter"
        font.pixelSize: 14
    }
}
```

Run `qs -c learn`. A dark bar with centered text should appear at the top of your
monitor, and your tiled windows should move down to make room for it.

Here's what each part does. Chapter 2 covers the syntax in depth.

- `import QtQuick` brings in the basic visual types (`Text`, `Rectangle`, …).
  `import Quickshell` brings in Quickshell's types (`PanelWindow`, …).
- `PanelWindow { … }` creates **one object** of type `PanelWindow`. Everything between the
  braces is either a *property* (`color: …`) or a *child object* (`Text { … }`).
- `anchors { top: true; … }` is **PanelWindow's own anchors**, which attach the *window* to
  *screen edges*. They are booleans. (Items have a different `anchors`, which attaches an item to
  other items. You see it on the `Text`: `anchors.centerIn: parent`. Same word, two different
  things. Chapter 3 covers item anchors and Chapter 6 covers window anchors.)
- When two **opposite** edges are anchored (left + right), the window is stretched to the full
  screen width. That's why we only set the height.
- `implicitHeight` is the size the window *asks for*. On Quickshell windows, setting
  `width`/`height` directly is deprecated; use `implicitWidth`/`implicitHeight`. You'll meet the
  word "implicit" a lot in this course, because it's the core idea behind the island.
- By default `PanelWindow` **reserves space** (an *exclusive zone*) when anchored to three edges.
  That's why other windows moved down. The island won't do that, but a classic bar should.

#### Several windows at once

`shell.qml` has one root object. To create several windows, wrap them in a non-visual container.
`ShellRoot` (or the more general `Scope`) is the usual choice:

```qml
import QtQuick
import Quickshell

ShellRoot {
    PanelWindow {
        anchors { top: true; left: true; right: true }
        implicitHeight: 32
        color: "#1e1e2e"
        Text { anchors.centerIn: parent; text: "top"; color: "white" }
    }

    PanelWindow {
        anchors { bottom: true; left: true; right: true }
        implicitHeight: 24
        color: "#2a2a35"
        Text { anchors.centerIn: parent; text: "bottom"; color: "white" }
    }
}
```

The real shell's `shell.qml` will look like this: a root that creates the island, capture and
wallpaper subsystems.

### 1.6 Hot reload and logs

Leave `qs -c learn` running and change `"Hello, Quickshell!"` to something else. Save.
The bar updates within a moment, and the terminal prints `Configuration Loaded`. A small
popup in the corner also confirms the reload.

Things to know about hot reload:

- Quickshell **watches every file it loaded**. Saving any of them reloads the whole config.
- Since 0.3.0, saving a file **without changing its content** does not trigger a reload.
- Windows are **reused** across reloads when Quickshell can match them up, so the bar doesn't
  flicker. Internal state (a counter you incremented, say) is reset, though. Chapter 7 shows
  `PersistentProperties` for state that should survive.
- If the new version has an **error**, Quickshell **keeps the old version running** and shows
  the error in the popup and the terminal. Fix the file and save again.
- You can hide the reload popup with the environment variable `QS_NO_RELOAD_POPUP=1`. Keep it
  while learning, because it's useful.

#### Reading logs from somewhere else

If you started the shell with `-d` (or from Hyprland's `exec-once`), there's no terminal to
look at. Use `qs log`:

```bash
qs log -c learn           # print the log of the running 'learn' instance
qs log -c learn -f        # follow it, like tail -f
qs log -c learn -t 50     # only the last 50 lines
```

To see more of Quickshell's own internals, raise the verbosity or turn on logging categories:

```bash
qs -c learn -v                                  # more verbose (-vv for even more)
QT_LOGGING_RULES="quickshell.*=true" qs -c learn
```

#### Printing your own messages

`console.log` in QML prints to the same log. Try it:

```qml
import QtQuick
import Quickshell

PanelWindow {
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    color: "#1e1e2e"

    Text {
        anchors.centerIn: parent
        text: "check the terminal"
        color: "white"
    }

    // Runs once, when this object has been fully created
    Component.onCompleted: console.log("bar created, height =", implicitHeight)
}
```

### 1.7 Editor setup: qmlls and `.qmlls.ini`

Without a language server, QML in an editor is just colored text. With **qmlls** you get
completion for `PanelWindow`'s properties, red squiggles on typos and go-to-definition.

The catch is that qmlls has to know **where the Quickshell module and your `qs.*` imports live**.
Quickshell solves that for you:

1. Create an **empty** `.qmlls.ini` in the config folder (we did this with `touch` in 1.3).
2. Run the config once (`qs -c learn`).
3. Quickshell replaces your empty file with a **symlink** to a generated file that lists the
   import paths and a build directory for qmlls.
4. **Restart the language server** in your editor (or reopen the editor).

```bash
ls -l ~/.config/quickshell/learn/.qmlls.ini
# .qmlls.ini -> /run/user/1000/quickshell/vfs/…/.qmlls.ini     (path varies)   // VERIFY
```

If the file doesn't exist, Quickshell **turns tooling support off** for that config. That's
why you create it yourself. The generated file is machine-specific, so if you keep the config in
git, add it to `.gitignore`:

```bash
echo ".qmlls.ini" >> ~/.config/quickshell/learn/.gitignore
```

#### VS Code

Install the **"Qt Qml"** extension (publisher: The Qt Company). In settings, point it at the
qmlls binary if it doesn't find it on its own:

```jsonc
// settings.json
{
  "qt-qml.qmlls.customExePath": "/usr/lib/qt6/bin/qmlls"   // VERIFY setting name in your extension version
}
```

Open the **config folder** (`~/.config/quickshell/learn`) as the workspace, not your home
directory, so qmlls finds `.qmlls.ini`.

#### Neovim (nvim-lspconfig)

```lua
-- init.lua
vim.lsp.config("qmlls", {
  cmd = { "/usr/lib/qt6/bin/qmlls" },   -- or just "qmlls" if it's on your PATH
})
vim.lsp.enable("qmlls")
-- Older lspconfig: require("lspconfig").qmlls.setup({ cmd = { "/usr/lib/qt6/bin/qmlls" } })
```

`// VERIFY` the API matches your Neovim version (0.11+ uses `vim.lsp.config`).

If completion for Quickshell types is missing, it's almost always one of three things: the
`.qmlls.ini` isn't a symlink yet (run `qs -c learn` once), the LSP wasn't restarted, or the
editor's project root isn't the config folder.

### 1.8 Reading error messages

You'll make lots of mistakes, and that's fine. What matters is reading the message quickly.
Break the file on purpose by misspelling a property:

```qml
import QtQuick
import Quickshell

PanelWindow {
    anchors { top: true; left: true; right: true }
    implicitHeight: 32
    colour: "#1e1e2e"        // ← British spelling: not a property
}
```

On save, the terminal shows something like:

```text
ERROR: Failed to load configuration
ERROR:   caused by @shell.qml[6:5]: Cannot assign to non-existent property "colour"
```

Read it right to left:

- **`@shell.qml`** is the file. `@` means "relative to your config folder", so
  `@components/Pill.qml` would be `~/.config/quickshell/learn/components/Pill.qml`.
- **`[6:5]`** is line 6, column 5.
- **The message** says what the engine couldn't do.

Errors come in two kinds:

| Kind | When | Effect | Example |
|---|---|---|---|
| **Load error** | the file is parsed/created | config doesn't load; old version keeps running | unknown property, unknown type, syntax error, missing import |
| **Runtime warning** | while running JS/bindings | config runs; the broken binding gives `undefined` | `TypeError: Cannot read property 'name' of null`, binding loops |

Runtime warnings are easy to miss because nothing visibly breaks. **Keep an eye on the
terminal**, and treat a warning as a bug.

The most common messages you'll meet early on:

| Message | Usual cause |
|---|---|
| `X is not a type` | missing `import` (e.g. forgot `import Quickshell` for `PanelWindow`), or a typo in the type name |
| `Cannot assign to non-existent property` | typo, or the property belongs to a different type |
| `Expected token ...` | a syntax slip: missing `}` or `:` |
| `ReferenceError: foo is not defined` | an `id` that doesn't exist in this file |
| `Binding loop detected for property "width"` | a size that depends on itself (Chapter 3) |

### 1.9 `//@ pragma` lines

Open the `shell.qml` of any big config and the first lines look like this:

```qml
//@ pragma UseQApplication
//@ pragma Env QT_QUICK_CONTROLS_STYLE=Material
//@ pragma DefaultEnv QS_NO_RELOAD_POPUP=1

import QtQuick
import Quickshell
```

These are **Quickshell pragmas**. To QML they're just comments. Quickshell reads them
*before* starting the QML engine, to set things that can't change later. Rules:

- They go in the **entry file** (`shell.qml`), **before the first `import`**. Quickshell stops
  looking at the first line that starts with `import`.
- The format is `//@ pragma Name [value]`.
- Unknown pragmas are a warning, not an error (since 0.3.0).

The ones worth knowing now:

| Pragma | What it does |
|---|---|
| `UseQApplication` | uses a full `QApplication`; some features (e.g. native tray menus) need it |
| `Env VAR = VALUE` | sets an environment variable for the shell process |
| `DefaultEnv VAR = VALUE` | sets it only if it isn't already set |
| `IconTheme <name>` | the icon theme used for app/tray icons |
| `AppId <id>` | the application ID (defaults to `org.quickshell`) |
| `ShellId <id>` | the shell's ID, which decides its state/data folder |
| `DropExpensiveFonts` | skips loading fonts that cost lots of memory |
| `NativeTextRendering` | uses native text rendering instead of Qt's default |
| `IgnoreSystemSettings` | ignores desktop settings (e.g. system fonts/palette) |
| `RespectSystemStyle` | honors `QT_QUICK_CONTROLS_STYLE` (ignored otherwise since 0.2.0) |

There's also a tiny **preprocessor** for version gating, which helps if you share a config
across machines:

```qml
//@ if hasVersion(0, 3)
// …code that needs Quickshell 0.3+…
//@ endif
```

Don't confuse these with QML's own `pragma` keyword. `pragma Singleton` (no `//@`) is real
QML. You'll use it in Chapter 7.

---

### Try it

1. Make the hello bar 40 px tall and give it the island's surface color, `"#e6141416"`. The
   first two hex digits (`e6`) are **alpha**: QML colors are `#AARRGGBB`, not `#RRGGBBAA`.
   Save while `qs -c learn` is running. The bar may stay fully opaque. Hot reload *reused*
   the window, and a window that was created with an opaque color can't become translucent
   later. Restart `qs -c learn` and the translucency appears. The robust pattern, which the island
   uses, is `color: "transparent"` on the window plus a
   `Rectangle { anchors.fill: parent; color: "#e6141416" }` inside. Chapter 6 explains why.
2. Move the bar to the bottom of the screen by changing only the window's `anchors`.
3. Break the file three different ways (unknown property, missing `}`, unknown type `Txet`).
   For each one, read the terminal message and find the line and column it points to.
4. Run `qs -c learn -d`, then follow its log with `qs log -c learn -f` in another terminal.
   Save a change and watch `Configuration Loaded` appear. Stop it with `qs kill -c learn`.
5. Confirm `.qmlls.ini` is now a symlink, restart your LSP and check that typing `Panel` inside
   `shell.qml` offers `PanelWindow`.

### Common mistakes

❌ A `shell.qml` sitting directly in `~/.config/quickshell/`:
```text
~/.config/quickshell/shell.qml        ← makes 'default' the only config
~/.config/quickshell/learn/shell.qml  ← now ignored by qs -c learn
```
✅ Keep only named folders there, and run each with `qs -c <name>`.

---

❌ Forgetting the Quickshell import:
```qml
import QtQuick
PanelWindow { }                 // "PanelWindow is not a type"
```
✅
```qml
import QtQuick
import Quickshell
PanelWindow { }
```

---

❌ Setting the window's size with `height`:
```qml
PanelWindow { anchors { top: true; left: true; right: true }; height: 32 }   // deprecated
```
✅
```qml
PanelWindow { anchors { top: true; left: true; right: true }; implicitHeight: 32 }
```

---

❌ A pragma after the imports. It's silently treated as a normal comment:
```qml
import QtQuick
//@ pragma UseQApplication
```
✅
```qml
//@ pragma UseQApplication
import QtQuick
```

---

❌ Expecting qmlls to "just work" without `.qmlls.ini`:
```bash
cd ~/.config/quickshell/learn && nvim shell.qml   # no completion for PanelWindow
```
✅ `touch .qmlls.ini`, run `qs -c learn` once, then restart the LSP.

---

❌ Ignoring warnings because "it still works":
```text
WARN: @shell.qml[12:9]: TypeError: Cannot read property 'name' of null
```
✅ Every warning is a bug report. Fix it now, because it gets harder to find later.

### Check yourself

1. What's the difference between `qs -c island` and `qs -p ~/code/island`?
2. You run `qs -c learn` and get "config not found", although `~/.config/quickshell/learn/shell.qml` exists. What's the most likely cause?
3. You saved a file with an error. What happens to the shell that's currently on screen?
4. Why do you have to create `.qmlls.ini` yourself, and what does Quickshell do with it?
5. In `PanelWindow { anchors.top: true; Text { anchors.centerIn: parent } }`, the word `anchors` appears twice. What does each one attach to what?
6. Where must `//@ pragma` lines go, and why can't they just be set later from QML?

<details>
<summary>Answers</summary>

1. `-c island` runs the named config `~/.config/quickshell/island/shell.qml`. `-p` runs a config (or a single `.qml` file) at any path you give it.
2. A `shell.qml` directly in `~/.config/quickshell/`. It becomes the "default" config and subfolders are no longer considered.
3. Nothing changes on screen. Quickshell keeps the last working version running and reports the error in the terminal (and in the reload popup).
4. Quickshell only enables tooling support if the file exists. It then replaces the file with a symlink to a generated file that tells qmlls the import paths (Quickshell's modules and your `qs.*` modules).
5. The window's `anchors` (booleans) attach the window to screen edges. The item's `anchors` attach the `Text` to another item, here its parent, the window's content.
6. In the entry file, before the first `import`. Quickshell reads them before the QML engine starts, because they configure things the engine and process need at startup (environment variables, QApplication vs QGuiApplication, app id, directories).

</details>


---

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

- Chapter 1: `qs -c learn` running, and the hello bar working.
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
the parent** (more in Chapter 3). When a parent is destroyed, its children go with it.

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
service. You'll build this structure in Chapter 7.

#### Restoring a binding on purpose: `Qt.binding`

If you really need to set a *new* binding from JavaScript, wrap the expression in a function:

```qml
onTriggered: label.text = Qt.binding(() => "volume " + root.volume)   // a binding again
```

You'll rarely need this. Usually the better fix is to not assign in the first place.
(Chapter 13 shows the `Binding` element, the declarative tool for "bind only when X".)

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
  type is simply *not registered* for `qs ipc call` (Chapter 8). Get into the habit now.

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

- Chapter 1 (running `qs -c learn`) and Chapter 2 (properties, bindings, `id`).
- The Inter and Material Symbols Rounded fonts installed (Chapter 1.2).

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

That's fine for a mini project. The real island does it differently (Chapter 13): the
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
  job (Chapter 5).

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

The resize snaps for now. In Chapter 4 you'll add a `Behavior` so it glides. The
assignment from JS in the Timer is only for the demo. In Chapter 4 you'll drive this from hover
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
✅ `visible` is for "not now". `Loader { active: false }` is for "not at all" (Chapter 5).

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

- Chapters 1–3: `qs -c learn` running, bindings, `Rectangle`/`Text`, anchors, layouts and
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
while a page with a text field or Escape handling is open (chapter 6 and 14). `OnDemand` can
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
another app is focused) you use Hyprland binds or Quickshell's `GlobalShortcut` (chapter 8).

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
chapter 7 they move into the `Config` singleton as `Config.motion.*`. For now, a local object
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
sets the property directly (which **breaks any binding** on that property, chapter 2):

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
chapter 5 you'll add the third step: unload it with a `Loader` to free memory too.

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

This is the core of the morphing island in chapter 13. Views report their implicit size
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
trade-off of Rule 2, and in chapter 13 a cross-fade hides it.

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

- Chapters 1–4. You'll reuse `HoverHandler`, `TapHandler`, `Behavior` and the
  "opacity → visible → enabled" pattern from chapter 4.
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
  (e.g. `import qs.components`), which chapter 7 covers. Don't write your own `qmldir` and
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
  morphing, so it never morphs to the size of nothing (chapter 13).
- Use async for heavy views (a big list, a wallpaper grid). Keep it synchronous for small things
  whose first frame must be right.
- Quickshell 0.3.0/0.3.1 fixed async loaders after reload and a crash when reloading during an
  async load. Use 0.3.2.

#### Fade out, *then* unload

Combine chapter 4's fade with the Loader. Keep it active **while it's fading out**:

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
*windows* (`PanelWindow`, `PopupWindow`) on demand, Quickshell has `LazyLoader`. That's chapter 6.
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
`Quickshell.shellPath("icons/wifi.svg")` (chapter 7).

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

# Part II — Quickshell core


---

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

- Chapters 1–5: you can write items, layouts, bindings, `Behavior`s, components and `Loader`s.
- A running Hyprland session and `qs -c learn` in a terminal (Chapter 1).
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

Size flows from content exactly like in Chapter 3:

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
> rectangle inside it (Chapter 13).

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

- `Variants` is like `Repeater` (Chapter 5), but for **non-Item** objects such as windows. Its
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
  apply the next time it opens. On Hyprland, `HyprlandFocusGrab` (Chapter 9) can detect outside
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

`Loader` (Chapter 5) only loads **Items**. Windows aren't Items, so Quickshell provides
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

The capture overlay in Chapter 15 uses exactly this: one overlay per monitor, created when you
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

## Chapter 7 — Project structure, singletons & state

### Goals

By the end of this chapter you will be able to:

- split a shell into folders and import them as `qs.<dir>` modules;
- explain what Quickshell's **automatic `qmldir`** does, and the naming rules it imposes;
- write a **singleton** (`pragma Singleton` + `Singleton {}`) and know *when* it is created;
- write a **service**: read-only state plus functions, named `*Service`;
- keep design tokens in one `Config` singleton (and know about `.qml.json` singletons);
- keep state across hot reloads with `PersistentProperties` and `reloadableId`;
- find the right directory for data with `Quickshell.statePath()` & co;
- follow the **one-direction data flow** used by the Island Shell.

**Mini-result:** a `Config` singleton (design tokens) and a `State` singleton (bar visibility
that survives hot reload), used by the bar from Chapter 6.

### Prerequisites

- Chapter 5 (custom components in their own files, `property`, `readonly property`, `required`).
- Chapter 6 (the per-monitor bar). We'll split it into files here.
- Verified against Quickshell v0.3.2: `src/core/scan.cpp` (module scanning), `singleton.hpp`,
  `persistentprops.hpp`, `reload.hpp`, `qmlglobal.hpp`.

---

### 7.1 Why structure matters

After Chapter 6 everything lives in `shell.qml`. That's fine for 60 lines. The Island Shell has
about 25 files: a bar, an island with several views, a control panel, services for audio and
network, a capture tool and a wallpaper. In one file you couldn't find anything, and every
window would read system state its own way.

Three ideas fix this:

1. **One component per file**, grouped in folders by purpose.
2. **Singletons** for things that exist exactly once (design tokens, state, system services).
3. **One direction of data**: system → services → views; views call functions to change things.

---

### 7.2 The folder layout

This is the layout we'll grow into (a trimmed version of `island-shell/docs/ARCHITECTURE.md`):

```text
~/.config/quickshell/learn/          → qs -c learn
├── shell.qml                root: creates windows, touches singletons
├── Config.qml               singleton: design tokens            (import qs)
├── State.qml                singleton: UI state                 (import qs)
├── bar/
│   └── Bar.qml              per-screen bar window               (import qs.bar)
├── components/
│   ├── IconButton.qml       reusable widgets                    (import qs.components)
│   └── Pill.qml
└── services/
    └── ClockService.qml     shared system state, no UI          (import qs.services)
```

Rules from the project:

- A **service** exists only if two or more views share the data or it has real logic.
- A **component** file exists only if two or more files use it. Otherwise use an inline
  `component Foo: …` (Chapter 5).
- No hand-written `qmldir`, no `"root:/"` imports.

---

### 7.3 `qs.*` imports and the automatic `qmldir`

In plain Qt, a folder of QML files becomes an importable module only if it has a `qmldir` file
listing its types. Quickshell **writes that file for you**, in memory, for every folder in your
shell. From `scan.cpp`, for `services/` it synthesizes something like:

```text
module qs.services
singleton ClockService 1.0 ClockService.qml
AudioService 1.0 AudioService.qml
```

So any file can write:

```qml
import QtQuick
import qs                 // the shell's root folder: Config, State
import qs.services        // services/
import qs.components      // components/
import qs.bar             // bar/

Item {
  implicitWidth: Config.space.l
}
```

The rules that fall out of the scanner code:

| Rule | Consequence |
|---|---|
| Only files whose name **starts with an uppercase letter** and ends in `.qml` are registered | `pill.qml` is silently not a type. Name it `Pill.qml` |
| A file whose first lines include `pragma Singleton` is registered as `singleton` | that's how `Config` becomes usable without creating it |
| The folder path becomes the module name, `/` → `.` | `views/pages/` → `import qs.views.pages` |
| Folder names may only use `a-z A-Z 0-9 _` | `my-widgets/` gets a warning and **no module line**, so `import qs.my-widgets` can't work. Use `my_widgets/` or `widgets/` |
| If a folder contains its own `qmldir`, synthesis is **disabled** for that folder | don't write one |
| `//@ pragma Internal` in a file marks it `internal` | the type is visible only inside its own folder |
| The root folder is module `qs` | `import qs` gives you `Config` and `State` |

Files in the **same folder** see each other without an import (normal QML behaviour), so
`bar/Bar.qml` can use `bar/BarClock.qml` directly. Anything in another folder needs `import qs.<dir>`.

The old style is gone since Quickshell 0.2:

```qml
// ❌ pre-0.2 style
import "root:/services"

// ✅
import qs.services
```

**Editor support.** On the first run Quickshell writes the import paths into `.qmlls.ini` in
your shell folder, so `qmlls` can resolve `qs.*`. Add `.qmlls.ini` to `.gitignore`, and restart
the language server after the first `qs -c learn` if completion is missing.

**JavaScript helpers** (`utils.js`) aren't QML types and aren't in the `qmldir`. Import them by
relative path: `import "../utils.js" as Utils`. Most shells need very little JS; prefer functions
on a singleton.

---

### 7.4 Singletons

A singleton is a QML object that exists **once per shell** and can be used by name from any file
that imports its module. In Quickshell a singleton file has two required parts:

```qml
// State.qml  (in the shell root)
pragma Singleton                 // 1. the pragma, before the imports

import QtQuick
import Quickshell

Singleton {                      // 2. the root type is Quickshell's Singleton
  id: root
  property bool barVisible: true
}
```

- The `pragma Singleton` line is what the scanner looks for. It compares the trimmed line
  **exactly** and only in the header (before the first `{`), so write it on its own line with no
  trailing semicolon or comment.
- The root **must be `Singleton`** (a reloadable scope; the header says *"All singletons should
  inherit from this type"*). A `QtObject` root isn't hooked into Quickshell's reload system.
- The file name must be capitalized: `State.qml` → `State`.

Use it anywhere:

```qml
import QtQuick
import qs

Text { text: State.barVisible ? "shown" : "hidden" }
```

#### Singletons are created lazily

QML creates a singleton **the first time something references it**. That's usually what you
want (an unused service costs nothing), but it bites with services that must run in the
background: an `IpcHandler` inside a singleton (Chapter 8) or a notification server that nobody
has looked at yet simply doesn't exist.

The fix is to **touch** the singleton from `shell.qml`. The real caelestia shell does exactly
this:

```qml
// shell.qml
import QtQuick
import Quickshell
import qs
import qs.services

ShellRoot {
  Component.onCompleted: {
    // force these to be created at startup instead of on first use
    State;
    NotificationService;
  }
}
```

Calling an `init()` function reads better and gives you a hook:

```qml
// services/NotificationService.qml
pragma Singleton
import QtQuick
import Quickshell

Singleton {
  function init(): void {}     // empty on purpose: calling it creates the singleton
}
```

```qml
// shell.qml
Component.onCompleted: NotificationService.init()
```

---

### 7.5 JSON singletons: `Name.qml.json`

The scanner has a shortcut: a file named `Something.qml.json` becomes a **singleton built from
JSON**. Quickshell generates QML in memory, turning each key into a `readonly property`:

```json
// Palette.qml.json
{
  "accent": "#0a84ff",
  "surface": "#e6141416",
  "radius": 14,
  "opacity": 0.85,
  "dark": true,
  "font": { "family": "Inter", "size": 13 }
}
```

```qml
import QtQuick
import qs

Rectangle {
  color: Palette.surface               // a real color: "#rgb", "#rrggbb", "#aarrggbb" strings become color
  radius: Palette.radius               // whole numbers become int, others real
  Text { font.family: Palette.font.family; font.pixelSize: Palette.font.size }  // objects nest
}
```

From `scan.cpp`: strings that look like hex colours become `color`; whole numbers `int`, other
numbers `real`; booleans `bool`; arrays `var`; nested objects nested `QtObject`s; `null` → `var`.
All properties are **read-only**, and the generated root is a plain `QtObject`. It's a neat way
to keep a theme editable by non-QML tools (a colour generator script, for example). Editing the
file should trigger a hot reload like any other scanned config file (`// VERIFY`: it is added to
the scanner's file list, which is what gets watched).

For this course we keep tokens in `Config.qml`, because some tokens are computed (fonts made
with `Qt.font`, bezier curves) and we'll add persisted settings in Chapter 8.

---

### 7.6 The services pattern

A **service** is a singleton that owns one kind of system state and offers functions to change
it. It has **no UI**. The rules:

1. State is exposed as **`readonly property`**. Views can read and bind, never assign.
2. Changes go through **functions**. Every write is in one place, easy to `console.log`.
3. Name it **`*Service`**. Quickshell modules already define `Bluetooth`, `Pipewire`,
   `Mpris`, `Hyprland`… A singleton called `Bluetooth` would clash with
   `Quickshell.Bluetooth`'s own type.

```qml
// services/ClockService.qml
pragma Singleton

import QtQuick
import Quickshell

Singleton {
  id: root

  // ── public, read-only state ─────────────────────────────
  readonly property bool use24h: _use24h
  readonly property string time: Qt.formatDateTime(clock.date, use24h ? "HH:mm" : "h:mm AP")
  readonly property string date: Qt.formatDateTime(clock.date, "ddd d MMM")

  // ── public functions (the only way to change things) ────
  function setUse24h(value: bool): void {
    console.log("ClockService: 24h =", value);
    _use24h = value;
  }
  function toggleFormat(): void { setUse24h(!_use24h); }

  // ── private ─────────────────────────────────────────────
  property bool _use24h: true
  SystemClock { id: clock; precision: SystemClock.Minutes }   // Chapter 8
}
```

Using it:

```qml
import QtQuick
import qs.services

Text {
  text: ClockService.time
  TapHandler { onTapped: ClockService.toggleFormat() }
}
```

```qml
// ❌ the view writes service state directly → error (readonly) or, worse,
//    with a plain property it silently diverges from the system
TapHandler { onTapped: ClockService.use24h = !ClockService.use24h }

// ✅ the view asks the service
TapHandler { onTapped: ClockService.toggleFormat() }
```

The underscore on `_use24h` is just a convention for "private"; QML has no real privacy. The
`readonly` alias in front is what protects it.

> Why not let every view create its own `SystemClock`? For a clock it'd be fine. For audio,
> network or Bluetooth, one copy per view means duplicate D-Bus traffic and states that
> disagree. One service, many readers.

---

### 7.7 The `Config` singleton: design tokens

**No magic numbers in views.** Spacing, radii, durations, colours and fonts all live in one file,
so a design change is one edit.

```qml
// Config.qml  (shell root → import qs)
pragma Singleton

import QtQuick
import Quickshell

Singleton {
  readonly property QtObject space: QtObject {        // 4-pt grid (Apple HIG)
    readonly property int xs: 4
    readonly property int s: 8
    readonly property int m: 12
    readonly property int l: 16
    readonly property int xl: 20
  }
  readonly property QtObject radius: QtObject {
    readonly property int control: 8
    readonly property int tile: 14
    readonly property int sheet: 26
  }
  readonly property QtObject bar: QtObject {
    readonly property int height: 32
    readonly property int topMargin: 6
    readonly property int windowHeight: 48            // pill + room for a shadow
  }
  readonly property QtObject motion: QtObject {
    readonly property int short: 150
    readonly property int morph: 420
  }
  readonly property QtObject type: QtObject {
    readonly property font body:  Qt.font({ family: "Inter", pixelSize: 13 })
    readonly property font title: Qt.font({ family: "Inter", pixelSize: 15, weight: Font.DemiBold })
  }
  readonly property QtObject color: QtObject {
    readonly property color surface:      "#e6141416"
    readonly property color onSurface:    "#f2f2f7"
    readonly property color onSurfaceDim: "#8e8e93"
    readonly property color accent:       "#0a84ff"
  }
}
```

Why nested `QtObject`s? They give you namespaces (`Config.space.m`, `Config.color.accent`) and
autocompletion, and `readonly` stops a view from "just tweaking" a token at runtime.

```qml
// ❌ magic numbers scattered across views
Rectangle { radius: 14; color: "#e6141416"; Behavior on width { NumberAnimation { duration: 150 } } }

// ✅ tokens
Rectangle {
  radius: Config.radius.tile
  color: Config.color.surface
  Behavior on width { NumberAnimation { duration: Config.motion.short } }
}
```

---

### 7.8 Hot reload and `PersistentProperties`

Every time you save a file, Quickshell reloads the **whole** config: it builds a new object tree,
then tries to carry state over from the old one. What survives:

| Thing | After a hot reload |
|---|---|
| Windows (`PanelWindow`, …) | **reused** when they can be matched to the old tree (by structure, or by `reloadableId`), so no flicker |
| `PersistentProperties` | **values restored** |
| Ordinary `property` values (also in singletons) | reset to their initial values |
| `Process` children | **killed** and started again if `running: true` (Chapter 8) |
| Files on disk | untouched, of course |

Since 0.3 the reload is skipped if no file *content* changed. `qs kill -c learn` and starting
again is a **restart**: only disk state survives.

#### `PersistentProperties`

The routing state of the island ("the control panel is open on the Wi-Fi page") should survive a
save, or every edit would close the panel you're designing. `PersistentProperties` holds its
declared properties across reloads:

```qml
// State.qml
pragma Singleton

import QtQuick
import Quickshell

Singleton {
  id: root

  readonly property bool barVisible: persist.barVisible
  readonly property string page: persist.page

  function setBarVisible(v: bool): void { persist.barVisible = v; }
  function toggleBar(): void            { persist.barVisible = !persist.barVisible; }
  function navigate(p: string): void    { persist.page = p; }

  PersistentProperties {
    id: persist
    reloadableId: "state"                // the key used to find the old values

    property bool barVisible: true
    property string page: ""

    onReloaded: console.log("State restored: page =", page)
  }
}
```

- **`reloadableId`** is an identifier that helps the reloader match this object to its old
  self. Give each `PersistentProperties` a stable, unique one. Identifiers are scoped: inside a
  `Variants`, each variant gets its own scope, so the same id is fine there.
- Signals: `loaded()` fires after **every** reload stage (including the first start);
  `reloaded()` fires **only** when old values were actually restored.
- It survives **reloads, not restarts**. Use a file (Chapter 8) for things like "24-hour clock".
- `reloadableId` exists on every reloadable type, so you can also put it on a window to help
  Quickshell reuse it when you restructure the file.

#### Controlling reload from code

```qml
import QtQuick
import Quickshell

Scope {
  Connections {
    target: Quickshell
    function onReloadCompleted() { Quickshell.inhibitReloadPopup(); }   // hide the green popup
    function onReloadFailed(error) { console.warn("reload failed:", error); }
  }
}
```

- `Quickshell.reload(false)` reloads and reuses windows; `Quickshell.reload(true)` is a **hard**
  reload that recreates them. The argument is required.
- `QS_NO_RELOAD_POPUP=1` in the environment also hides the popup.
- `ShellRoot { settings.watchFiles: false }` turns off reload-on-save (useful for a "release"
  setup). `QS_DISABLE_FILE_WATCHER` does the same from the environment.

---

### 7.9 Paths and the environment

Never hard-code `/home/you/...`. Quickshell gives per-shell directories, keyed by the **shell
id** (derived from the config path, or set with `//@ pragma ShellId learn`):

| API | Usually | Use for |
|---|---|---|
| `Quickshell.shellDir` | `~/.config/quickshell/learn` | files shipped with the shell (icons, scripts) |
| `Quickshell.shellPath("assets/x.svg")` | `shellDir + "/assets/x.svg"` | same, as a path |
| `Quickshell.statePath("settings.json")` | `~/.local/state/quickshell/by-shell/<id>/settings.json` | settings, last wallpaper |
| `Quickshell.dataPath("…")` | `~/.local/share/quickshell/by-shell/<id>/…` | user data you'd back up |
| `Quickshell.cachePath("…")` | `~/.cache/quickshell/by-shell/<id>/…` | thumbnails, anything re-creatable |
| `Quickshell.env("HOME")` | a string, or `null` if unset | reading environment variables |

```qml
import QtQuick
import Quickshell

Image {
  source: Quickshell.shellPath("assets/logo.svg")
  Component.onCompleted: {
    console.log("state file:", Quickshell.statePath("settings.json"));
    console.log("editor:", Quickshell.env("EDITOR") ?? "nano");
  }
}
```

Overrides go at the very top of `shell.qml`, before the imports:

```qml
//@ pragma ShellId learn
//@ pragma StateDir $BASE/learn-shell      // $BASE = $XDG_STATE_HOME (usually ~/.local/state)
import QtQuick
import Quickshell
```

`Quickshell.shellRoot`, `configDir` and `configPath()` are deprecated names for `shellDir` and
`shellPath()`.

---

### 7.10 Data flow: one direction

The Island Shell follows one rule for every piece of state:

```text
System (Hyprland, PipeWire, NM, …)
      │ signals
      ▼
services/*        readonly properties
      │ bindings
      ▼
views             ──── function calls ───▶ services / State
                                            (never assignments)
IPC (Chapter 8)  ──── function calls ───▶ State
```

1. **Views never assign** service or state properties. They call functions.
2. **State lives as high as needed, never higher.** "Which list row is expanded" is a property of
   the page and dies with it. "Which page is open" is in `State`. "Volume" is in `AudioService`.
3. **Bindings flow down, calls flow up.** A view binds `checked: AudioService.muted` and calls
   `AudioService.setMuted(x)` on toggle. The binding is never broken, so when the volume changes
   from the keyboard the switch follows (Chapter 2: assigning from JS destroys a binding).
4. **Push into objects you don't own with `Binding`**, not assignment.

```qml
// ❌ assigning breaks the binding and duplicates state
Switch { checked: State.barVisible; onClicked: checked = !checked }

// ✅ bind down, call up
Switch { checked: State.barVisible; onToggled: State.setBarVisible(checked) }
```

---

### Try it — `Config` + `State` for the bar

Split Chapter 6's bar into files.

**`~/.config/quickshell/learn/Config.qml`**: the file from 7.7.

**`~/.config/quickshell/learn/State.qml`**: the file from 7.8.

**`~/.config/quickshell/learn/bar/Bar.qml`**

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland
import qs

PanelWindow {
  id: bar
  required property var modelData
  screen: modelData

  anchors { top: true; left: true; right: true }
  implicitHeight: Config.bar.windowHeight
  color: "transparent"
  exclusiveZone: State.barVisible ? Config.bar.height + Config.bar.topMargin : 0
  WlrLayershell.namespace: "learn-bar"

  // hidden → empty mask → fully click-through (Chapter 6.7)
  mask: Region { item: State.barVisible ? pill : null }

  Rectangle {
    id: pill
    anchors.horizontalCenter: parent.horizontalCenter
    y: State.barVisible ? Config.bar.topMargin : -height
    implicitWidth: label.implicitWidth + 2 * Config.space.l
    implicitHeight: Config.bar.height
    radius: height / 2
    color: Config.color.surface
    opacity: State.barVisible ? 1 : 0

    Behavior on y       { NumberAnimation { duration: Config.motion.short; easing.type: Easing.OutCubic } }
    Behavior on opacity { NumberAnimation { duration: Config.motion.short } }

    Text {
      id: label
      anchors.centerIn: parent
      font: Config.type.body
      color: Config.color.onSurface
      text: bar.modelData.name + (State.page ? " · " + State.page : "")
    }
    TapHandler { onTapped: State.navigate(State.page === "" ? "home" : "") }
  }
}
```

**`~/.config/quickshell/learn/shell.qml`**

```qml
import QtQuick
import Quickshell
import qs
import qs.bar

ShellRoot {
  Component.onCompleted: State;          // create State at startup

  Variants {
    model: Quickshell.screens
    Bar {}                               // Bar declares required property modelData
  }

  // temporary: a toggle until Chapter 8 gives us IPC
  FloatingWindow {
    title: "learn controls"
    implicitWidth: 200; implicitHeight: 60
    Text {
      anchors.centerIn: parent
      text: State.barVisible ? "Hide bar" : "Show bar"
      TapHandler { onTapped: State.toggleBar() }
    }
  }
}
```

Check:

1. Click the pill: its label gains " · home". Now save any file (add a blank line). After the
   reload the label still says " · home" → `PersistentProperties` works.
2. Remove `reloadableId: "state"` and repeat: the page resets on every save.
3. Click "Hide bar": the pill slides up, tiled windows reclaim the space, and the top strip is
   fully click-through.
4. Change `Config.radius`/`Config.color.surface` and watch every bar update on save.
5. Rename `bar/` to `my-bar/` and read the warning in the log. Rename it back.

---

### Common mistakes

| ❌ | ✅ |
|---|---|
| `pill.qml` (lowercase) and wondering why `Pill {}` is unknown | `Pill.qml` |
| A folder called `my-widgets/` | `widgets/` or `my_widgets/` |
| Writing a `qmldir` by hand | let Quickshell synthesize it |
| `import "root:/services"` | `import qs.services` |
| Singleton without `pragma Singleton`, or with a `QtObject`/`Item` root | `pragma Singleton` + `Singleton { … }` |
| `pragma Singleton;` or `pragma Singleton // tokens` (scanner misses it) | `pragma Singleton` alone on its line |
| A background singleton (IPC, notifications) never referenced → never created | touch it in `shell.qml` (`Foo.init()` or `Foo;`) |
| Naming a singleton `Bluetooth` or `Network` | `BluetoothService`, `NetworkService` |
| Views assigning `Service.prop = x` | `readonly` state + `Service.setProp(x)` |
| Hard-coded `/home/me/.local/state/…` | `Quickshell.statePath("…")` |
| Expecting `PersistentProperties` to survive `qs kill` | they survive reloads only; use a file (Ch. 8) |
| Two `PersistentProperties` with the same `reloadableId` in one scope | unique ids |
| `Quickshell.reload()` with no argument | `Quickshell.reload(false)` or `reload(true)` |
| Magic numbers in views | `Config.*` tokens |

---

### Check yourself

1. You create `services/audio_service.qml` with `pragma Singleton`. Why can't other files use `audio_service`?
   <details><summary>Answer</summary>Only files starting with an uppercase letter are registered as types. Name it <code>AudioService.qml</code>.</details>

2. What does `import qs` give you, and what does `import qs.views.pages` correspond to?
   <details><summary>Answer</summary><code>import qs</code> is the shell's root folder (e.g. <code>Config</code>, <code>State</code>). <code>qs.views.pages</code> is the folder <code>views/pages/</code>.</details>

3. Your `IpcService` singleton contains an `IpcHandler`, but `qs ipc show` doesn't list it. Most likely cause?
   <details><summary>Answer</summary>Singletons are created lazily on first reference. Nothing referenced it, so it was never created. Touch it from <code>shell.qml</code>'s <code>Component.onCompleted</code>.</details>

4. Why are services exposed as `readonly property` + functions rather than writable properties?
   <details><summary>Answer</summary>All changes go through one place (easy to log, validate and forward to the system), views can't break bindings or let the UI drift from the real system state, and the data flow stays one-directional.</details>

5. After a hot reload, which of these keep their value: a normal `property int count` in a singleton, a `PersistentProperties` property with a `reloadableId`, a file written with `statePath`?
   <details><summary>Answer</summary>The <code>PersistentProperties</code> property and the file. The plain property resets to its initial value. After a full restart only the file survives.</details>

6. What is the difference between the `loaded` and `reloaded` signals of `PersistentProperties`?
   <details><summary>Answer</summary><code>loaded</code> fires after every reload stage, including the very first start. <code>reloaded</code> fires only when old values were restored from a previous instance.</details>

7. What types do these `Theme.qml.json` values become: `"#1e1e2e"`, `12`, `0.5`, `"Inter"`, `[1,2]`?
   <details><summary>Answer</summary><code>color</code>, <code>int</code>, <code>real</code>, <code>string</code>, <code>var</code>. All read-only.</details>

8. Rewrite this so the binding survives: `Switch { checked: State.barVisible; onClicked: State.barVisible = checked }`.
   <details><summary>Answer</summary><pre>Switch { checked: State.barVisible; onToggled: State.setBarVisible(checked) }</pre> State stays <code>readonly</code> to the outside and changes only through its function.</details>


---

## Chapter 8 — Processes, files, time & IPC

### Goals

By the end of this chapter you will be able to:

- run commands with `Process`, read their output with `StdioCollector`, and stream it line by line
  with `SplitParser`;
- pass user data to `sh -c` safely, stop processes with signals, and launch apps **detached**;
- read and write files with `FileView`, and map a JSON file to properties with `JsonAdapter`;
- schedule work with `Timer` and show time with `SystemClock`;
- control your shell from a terminal or keybind with `IpcHandler` and `qs ipc`;
- bind keys with Hyprland `exec` binds or with `GlobalShortcut`.

**Mini-result:** settings saved to `settings.json` (24-hour clock on/off), and a `bar toggle`
command bound to `SUPER + B`.

### Prerequisites

- Chapter 7: `Config` and `State` singletons, the `bar/Bar.qml` window, `qs.*` imports.
- Comfort with a shell: argv, exit codes, signals, stdout/stderr.
- Verified against Quickshell v0.3.2: `src/io/process.hpp`, `datastream.hpp`, `fileview.hpp`,
  `FileView.qml`, `jsonadapter.hpp`, `ipchandler.hpp`, `src/core/clock.hpp`,
  `src/wayland/hyprland/global_shortcuts/qml.hpp`, `src/launch/parsecommand.cpp`.

All the types in 8.1–8.4 come from `import Quickshell.Io`.

---

### 8.1 `Process`: running a command

```qml
import QtQuick
import Quickshell
import Quickshell.Io

Scope {
  Process {
    id: kernel
    command: ["uname", "-r"]              // argv: one string per argument
    running: true                         // start it (once the config has loaded)

    stdout: StdioCollector {
      id: out
      onStreamFinished: console.log("kernel:", out.text.trim())
    }
    onExited: (exitCode, exitStatus) => console.log("uname exited with", exitCode)
  }
}
```

What each piece does (from `process.hpp`):

| Member | Meaning |
|---|---|
| `command` | a **list**, not a shell line. `["echo", "hello"]`, never `["echo hello"]` |
| `running` | `true` starts it (if `command` is non-empty); `false` sends **SIGTERM** |
| `processId` | pid while running, otherwise `null` |
| `workingDirectory` | defaults to Quickshell's working directory |
| `environment` | JS object of changes: `({ LANG: "C", DEBUG: null })` (`null` removes). Note the `( )` |
| `clearEnvironment` | start from an empty environment |
| `stdout` / `stderr` | a parser (`StdioCollector` or `SplitParser`) |
| `stdinEnabled` + `write(str)` | feed the process's stdin |
| signals `started()`, `exited(exitCode, exitStatus)` | lifecycle |

A `running: true` process is started only after the whole config has loaded (it's a post-reload
hook), so it can safely refer to other objects.

#### Running it again

`running` is a state, not a button. Setting it to `true` while it's already running does nothing.
To run a one-shot command again, or with new arguments, use **`exec()`**:

```qml
Process { id: notify }

// later, e.g. in a TapHandler:
notify.exec(["notify-send", "Quickshell", "Hello from the bar"])
// exec() = stop the old run, set command (and optional environment/workingDirectory), start
notify.exec({ command: ["date"], environment: ({ LC_TIME: "C" }) })
```

Restart-forever, for a watcher that should never die (from the header):

```qml
Process {
  command: ["some-watcher"]
  running: true
  onRunningChanged: if (!running) running = true
}
```

#### Polling with a `Timer`

```qml
import QtQuick
import Quickshell.Io

Item {
  property string uptime: ""

  Process {
    id: uptimeProc
    command: ["uptime", "-p"]
    stdout: StdioCollector { onStreamFinished: uptime = text.trim() }   // `text` = the collector's
  }
  Timer {
    interval: 60 * 1000
    running: true
    repeat: true
    triggeredOnStart: true                // run once immediately
    onTriggered: uptimeProc.running = true
  }
}
```

Polling is the last resort. Prefer a Quickshell module (Hyprland, Pipewire, UPower, Networking,
Mpris; Part III) or a long-running process that **pushes** events (8.2).

---

### 8.2 Reading output: `StdioCollector` vs `SplitParser`

**`StdioCollector`** collects everything and gives it to you at the end:

| Member | Meaning |
|---|---|
| `text` | output as a string |
| `data` | output as an `ArrayBuffer` |
| `waitForEnd` | default `true`: `text`/`data` don't change until the stream ends |
| signal `streamFinished()` | the process closed the stream |

```qml
Process {
  command: ["hyprctl", "-j", "monitors"]
  running: true
  stdout: StdioCollector {
    onStreamFinished: {
      const monitors = JSON.parse(text);
      console.log(monitors.map(m => m.name).join(", "));
    }
  }
  stderr: StdioCollector {
    onStreamFinished: if (text) console.warn("hyprctl:", text)
  }
}
```

**`SplitParser`** emits `read(data)` once per chunk, split by `splitMarker` (default `"\n"`).
Use it for processes that keep running and print events:

```qml
Process {
  id: pulseEvents
  command: ["pactl", "subscribe"]            // prints a line per audio event
  running: true
  stdout: SplitParser {
    onRead: line => {
      if (line.includes("sink")) console.log("audio changed:", line);
    }
  }
  onExited: running = true                   // restart if it dies (pipewire restart, …)
}
```

(For audio you'll use the Pipewire module in Chapter 10. The pattern is what matters: one
long-running process, many events, no polling.)

A parser set to `null` **closes that channel permanently**, even if you attach one later. If you
don't care about output, just don't set `stdout`.

---

### 8.3 Using a real shell safely

`command` is not run by a shell, so pipes, redirects, `~` and `$VAR` don't work. When you need
them, run `sh -c` explicitly, and **pass data as positional arguments**, never by pasting it into
the script string:

```qml
// ❌ splicing: breaks on spaces and quotes, and runs whatever is in `file`
Process { command: ["sh", "-c", `wl-copy --type image/png < ${file}`] }

// ✅ the script is constant; the data arrives as "$1"
Process { command: ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", file] }
//                                                               ^ $0  ^ $1
```

After the script, the next argv entry becomes `$0` (conventionally `"sh"`), then `$1`, `$2`, ….
The file name can contain spaces, quotes or `; rm -rf ~`, and it's still just a file name.

The same goes for scripts: `["sh", Quickshell.shellPath("scripts/foo.sh"), arg]` unless the
script has a shebang and the executable bit.

---

### 8.4 Stopping, signals, detaching and hot reload

```qml
Process {
  id: recorder
  command: ["wf-recorder", "-f", Quickshell.cachePath("rec.mp4")]
}

// stop politely (SIGTERM):
recorder.running = false
// send a specific signal, e.g. SIGINT so the recorder finalizes the file:
recorder.signal(2)
```

`signal(n)` does nothing if the process isn't running.

#### Hot reload kills children

Remember Chapter 7: a hot reload builds a new object tree. The old `Process` is destroyed, and
its destructor calls `kill()` on the child (**SIGKILL**, no chance to clean up). That is fine for
`uname`, and a disaster for a screen recording: save a QML file mid-recording and the video is
corrupt.

Anything that must outlive a reload, or the shell itself, should be **detached**:

```qml
import Quickshell
import Quickshell.Io

// launch an app: not tracked, not killed by Quickshell
Quickshell.execDetached(["firefox"])
Quickshell.execDetached({ command: ["foot"], workingDirectory: Quickshell.env("HOME") })

// or from a Process object (uses its command/env/cwd; `running` stays false)
Process { id: term; command: ["kitty"] }
// term.startDetached()
```

| You want | Use |
|---|---|
| output, exit code, a pid to signal later | `Process` (dies on reload) |
| launch an app the user keeps | `Quickshell.execDetached([...])` |
| a long job you must stop later (recorder) | detach with `setsid` and store the pid in `PersistentProperties`; Chapter 15 builds this |

---

### 8.5 Files: `FileView`

`FileView` is a reader/writer for small and medium text files.

```qml
import QtQuick
import Quickshell.Io

Text {
  FileView { id: hostname; path: "/etc/hostname" }
  text: hostname.text().trim()             // a function, but reactive like a property
}
```

`text()` and `data()` are functions only for technical reasons; the header says to treat them
like properties: bindings update when the file loads. Before the load finishes they return an
empty string, which bindings handle gracefully.

Main members (from `fileview.hpp` and `FileView.qml`):

| Member | Default | Meaning |
|---|---|---|
| `path` | — | file to read; `""` unloads |
| `preload` | `true` | start reading in the background as soon as `path` is set |
| `blockLoading` | `false` | `text()` blocks until the **first** load is done |
| `blockAllReads` | `false` | also block on every path change ("we cannot think of a valid use case") |
| `watchChanges` | `false` | emit `fileChanged()` when the file changes on disk |
| `atomicWrites` | `true` | write to a temp file, then rename over the original |
| `blockWrites` | `false` | block the UI until a write completes |
| `printErrors` | `true` | log read/write errors |
| `loaded` | — | a file is loaded |
| `reload()`, `setText(s)`, `setData(buf)`, `writeAdapter()`, `waitForJob()` | | methods |
| `loaded()`, `loadFailed(err)`, `saved()`, `saveFailed(err)`, `fileChanged()`, `adapterUpdated()` | | signals |

Watching a file you edit by hand:

```qml
FileView {
  id: notes
  path: Quickshell.statePath("notes.txt")
  watchChanges: true
  onFileChanged: reload()                  // watchChanges only notifies; you choose to reload
  onLoadFailed: err => console.warn("notes:", FileViewError.toString(err))
}
// writing:  notes.setText("buy milk\n")   → saved() or saveFailed(err)
```

`FileViewError` values: `Success`, `Unknown`, `FileNotFound`, `PermissionDenied`, `NotAFile`.

**Blocking**: the header recommends `blockLoading` **only** for files that must be there before
your windows appear, such as configuration, read during startup. Everywhere else, let it load
asynchronously and let bindings catch up.

---

### 8.6 `JsonAdapter`: a JSON file as properties

Parsing and stringifying JSON by hand gets old fast. A `JsonAdapter` inside a `FileView` (it's
the default property, `adapter`) turns each declared property into a key of the file:

```qml
import QtQuick
import Quickshell
import Quickshell.Io

FileView {
  path: Quickshell.statePath("settings.json")
  blockLoading: true                       // settings must exist before windows read them
  watchChanges: true
  onFileChanged: reload()                  // edits on disk → properties
  onAdapterUpdated: writeAdapter()         // property changes in QML → disk
  onLoadFailed: err => {
    if (err === FileViewError.FileNotFound) writeAdapter();   // first run: create with defaults
  }

  JsonAdapter {
    id: settings
    property bool clock24h: true
    property string barPosition: "top"
    property list<string> pinnedApps: ["firefox", "kitty"]
    property JsonObject bar: JsonObject {
      property int height: 32
    }
    property var extra: ({})               // free-form JSON object
  }
}
```

which produces:

```json
{
  "clock24h": true,
  "barPosition": "top",
  "pinnedApps": ["firefox", "kitty"],
  "bar": { "height": 32 },
  "extra": {}
}
```

- Supported types: `int`, `bool`, `string`, `real`; `JsonObject` sub-objects; `var` for arbitrary
  JSON; and `list<…>` of those.
- When the file loads, only properties whose value **changed** are updated, so bindings don't
  thrash.
- Changing a property from QML emits the FileView's `adapterUpdated()`. Nothing is written until
  you call `writeAdapter()`; the `onAdapterUpdated: writeAdapter()` line makes it automatic.
- The `onLoadFailed → writeAdapter()` line is a community pattern (the docs only list the
  signal): on the first run the file doesn't exist, so we create it with the defaults.
- Keys missing from the file keep their QML default, so adding a new setting is just adding a
  property.

Like `var` properties in general (Chapter 5), mutating a `var` or list in place doesn't notify:
`settings.pinnedApps = settings.pinnedApps.concat(["foot"])`, not `.push("foot")`.

---

### 8.7 Time: `Timer` and `SystemClock`

`Timer` is plain QtQml (available with `import QtQuick`):

```qml
Timer {
  id: hideTimer
  interval: 1500          // ms
  repeat: false           // one-shot
  onTriggered: State.setBarVisible(false)
}
// hideTimer.restart() — start, or reset the countdown if already running
```

Typical uses: auto-hide an OSD (`restart()` on each change), debounce rapid events, polling
(8.1). A `Timer` inside a `Loader`ed view stops when the view unloads, which is exactly what you
want.

For **showing** the time, don't run a 1-second `Timer` with `new Date()`. Use `SystemClock`
(from `import Quickshell`):

```qml
import QtQuick
import Quickshell

Text {
  SystemClock { id: clock; precision: SystemClock.Minutes }
  text: Qt.formatDateTime(clock.date, "HH:mm")
}
```

| Member | Meaning |
|---|---|
| `precision` | `SystemClock.Hours`, `Minutes` or `Seconds` (default `Seconds`) |
| `date` | current date-time, updated at each precision boundary |
| `hours`, `minutes`, `seconds` | numbers (lower units are 0 at coarser precision) |
| `enabled` | default `true`; `false` pauses updates |

Updates are aligned to the real boundary (within ±50 ms), so the minute flips when the system
minute flips, not "some time in the next 60 s". `precision: Minutes` means one wake-up per
minute instead of 60. The header's advice: use `clock.date` rather than `new Date()`, because the
update may fire up to 50 ms *before* the boundary.

Common formats: `"HH:mm"` (24 h), `"h:mm AP"` (12 h), `"ddd d MMM"` (Tue 3 Mar).

---

### 8.8 IPC: `IpcHandler` and `qs ipc`

You want `SUPER + B` to toggle the bar. Hyprland can run commands on a key; the shell needs a way
to accept commands from outside. That's `IpcHandler`:

```qml
// Ipc.qml  (shell root; created from shell.qml)
import QtQuick
import Quickshell
import Quickshell.Io
import qs

Scope {
  IpcHandler {
    target: "bar"                                   // required, unique per instance

    function toggle(): void { State.toggleBar(); toggled(State.barVisible); }
    function show(): void   { State.setBarVisible(true); }
    function hide(): void   { State.setBarVisible(false); }
    function isVisible(): bool { return State.barVisible; }
    function setClock24h(on: bool): void { Config.setClock24h(on); }

    readonly property bool barVisible: State.barVisible   // readable with `qs ipc prop get`
    signal toggled(visible: bool)                          // observable with `qs ipc listen`
  }
}
```

**Every argument and the return type must be annotated, or the function is not registered.**
Allowed types (from `ipchandler.hpp`):

| Type | As argument | As return value |
|---|---|---|
| `string` | passed as-is | printed as-is |
| `int` | must parse as an integer | printed |
| `bool` | `"true"`, `"false"`, or an integer (0 = false) | `true`/`false` |
| `real` | any number | printed |
| `color` | named colour or hex (`RGB`, `RRGGBB`, `AARRGGBB`, optional `#`) | `#AARRGGBB` |
| `void` | — | nothing |

At most 10 arguments, no overloading. Signals may have 0 or 1 argument of these types.

```qml
// ❌ not registered: missing annotations (an error is logged, it's absent from `ipc show`)
function toggle() { State.toggleBar() }
function setVolume(v): void { … }

// ✅
function toggle(): void { State.toggleBar() }
function setVolume(v: real): void { … }
```

#### The command line

```bash
qs -c learn ipc show                             # list targets, functions, signals, props
qs -c learn ipc call bar toggle
qs -c learn ipc call bar setClock24h false
qs -c learn ipc call bar isVisible               # prints: true
qs -c learn ipc prop get bar barVisible          # prints: true
qs -c learn ipc listen bar toggled               # prints each emission; `wait` = just one
```

- `-c learn` picks the config (instance) to talk to. Without it you reach the default config,
  which may be a different shell. `-p <path>`, `-i <instance id>`, `--pid` and `-n/--newest` also
  work. The option is accepted before or after `ipc` (`qs ipc -c learn call …`).
- Since 0.3, IPC only reaches instances on the **same display** (Wayland/X connection) as the
  caller. From a TTY or over SSH, add `--any-display`: `qs ipc --any-display -c learn call bar toggle`.
- `qs msg` is the deprecated old name for `ipc call`.

#### Where to put handlers

Put all handlers in one `Ipc.qml` that `shell.qml` instantiates directly. If you put an
`IpcHandler` inside a **singleton**, remember Chapter 7: nobody references the singleton, so it is
never created, so the handler never registers. And don't put it inside a `Variants` delegate:
`target` must be unique, and you'd get one per monitor.

---

### 8.9 Keybinds: Hyprland `exec` vs `GlobalShortcut`

**Option 1: `exec` binds** call the IPC from Hyprland:

```ini
# ~/.config/hypr/hyprland.conf
exec-once = qs -c learn -d                          # start the shell daemonized at login

bind = SUPER, B, exec, qs -c learn ipc call bar toggle
bind = SUPER SHIFT, B, exec, qs -c learn ipc call bar setClock24h true
```

Simple and debuggable: run the same line in a terminal. Each press starts a short-lived `qs`
process, which adds a little latency (`// VERIFY`: typically tens of milliseconds; fine for
toggles).

**Option 2: `GlobalShortcut`** (Hyprland only, `import Quickshell.Hyprland`) registers a shortcut
over Hyprland's global-shortcuts protocol. No process is spawned:

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland
import qs

Scope {
  GlobalShortcut {
    appid: "learn"                       // default "quickshell"
    name: "toggleBar"
    description: "Toggle the learn bar"  // shown by `hyprctl globalshortcuts`
    onPressed: State.toggleBar()
    // onReleased, and the `pressed` property, give you hold-to-show behaviour
  }
}
```

```ini
bind = SUPER, B, global, learn:toggleBar          # <appid>:<name>
```

Rules from the header:

- `appid`, `name` and `description` **can't change at runtime**.
- The protocol forbids duplicate `appid:name` pairs. Within one Quickshell instance this is
  handled (all users are notified), but **two instances** (say `qs -c learn` and `qs -c island`
  both with `quickshell:toggleBar`) or a clash with XDPH make the later registrant **crash**. Use
  a distinct `appid` per shell.
- "Notified" means: put a `GlobalShortcut` inside a per-monitor `Variants` and one key press
  calls `onPressed` once per monitor, so a toggle flips N times. Keep shortcuts in one place.

| | `exec` + IPC | `GlobalShortcut` |
|---|---|---|
| latency | a process spawn per press | direct |
| key release / hold | no | `onReleased`, `pressed` |
| testable from a terminal | yes, same command | no (`hyprctl dispatch global learn:toggleBar` `// VERIFY`) |
| works without Hyprland | yes (any compositor's bind) | no |

The Island Shell uses `exec` + IPC for most binds, because the same commands double as a
scripting API.

---

### Try it — persisted settings + an IPC toggle

Continue from Chapter 7.

**1. Add settings to `Config.qml`** (keep the tokens from Chapter 7; add this inside `Singleton { }`
and add `import Quickshell.Io` at the top):

```qml
  // ── user settings, persisted to ~/.local/state/quickshell/by-shell/<id>/settings.json
  readonly property bool clock24h: settings.clock24h

  function setClock24h(on: bool): void { settings.clock24h = on; }   // → adapterUpdated → write

  FileView {
    path: Quickshell.statePath("settings.json")
    blockLoading: true
    watchChanges: true
    onFileChanged: reload()
    onAdapterUpdated: writeAdapter()
    onLoadFailed: err => { if (err === FileViewError.FileNotFound) writeAdapter(); }

    JsonAdapter {
      id: settings
      property bool clock24h: true
    }
  }
```

**2. Show a clock in `bar/Bar.qml`**: replace the label's `text`:

```qml
    SystemClock { id: clock; precision: SystemClock.Minutes }

    Text {
      id: label
      anchors.centerIn: parent
      font: Config.type.body
      color: Config.color.onSurface
      text: Qt.formatDateTime(clock.date, Config.clock24h ? "HH:mm" : "h:mm AP")
    }
```

and make a tap flip the setting:

```qml
    TapHandler { onTapped: Config.setClock24h(!Config.clock24h) }
```

**3. Create `Ipc.qml`** with the handler from 8.8.

**4. Update `shell.qml`**: remove the temporary `FloatingWindow` from Chapter 7 and add `Ipc {}`:

```qml
import QtQuick
import Quickshell
import qs
import qs.bar

ShellRoot {
  Component.onCompleted: { State; Config; }    // create both at startup

  Variants {
    model: Quickshell.screens
    Bar {}
  }

  Ipc {}
}
```

**5. Bind the key** in `hyprland.conf` and reload Hyprland (`hyprctl reload`):

```ini
bind = SUPER, B, exec, qs -c learn ipc call bar toggle
```

Check:

1. `qs -c learn ipc show` lists `target bar` with all five functions, the signal and the property.
2. `SUPER + B` hides and shows the bar on every monitor.
3. Tap the clock: it switches to 12-hour format. `cat ~/.local/state/quickshell/by-shell/*/settings.json`
   shows `"clock24h": false`.
4. Restart the shell (`qs kill -c learn; qs -c learn`): the 12-hour format is still there (disk),
   but the bar is visible again (`PersistentProperties` only survives reloads).
5. Edit `settings.json` by hand, set `true`, save: the bar updates without a reload (`watchChanges`).
6. In a second terminal: `qs -c learn ipc listen bar toggled`, then press `SUPER + B` a few times.

**Stretch:** replace the `exec` bind with a `GlobalShortcut { appid: "learn"; name: "toggleBar" }`
in `Ipc.qml`, and make holding `SUPER + B` show the bar only while held (`onPressed` /
`onReleased`).

---

### Common mistakes

| ❌ | ✅ |
|---|---|
| `command: ["ls -la /tmp"]` | `command: ["ls", "-la", "/tmp"]` |
| `command: ["sh", "-c", "notify-send " + title]` | `["sh", "-c", 'notify-send "$1"', "sh", title]` |
| `proc.running = true` to re-run with new args while it runs | `proc.exec([...])` |
| `stdout: null` "to ignore output", then attaching a parser later | omit `stdout`; `null` closes it forever |
| Recorder as a child `Process` (killed by SIGKILL on every save) | detach it; keep the pid in `PersistentProperties` |
| Launching apps with `Process` (they die with the shell) | `Quickshell.execDetached([...])` |
| `JSON.parse(file.text())` with no fallback while it's still loading (`""` → throws) | `blockLoading` for startup config, or guard empty text, or use `JsonAdapter` |
| `watchChanges: true` without `onFileChanged: reload()` | add the reload |
| JsonAdapter edits but nothing saved | `onAdapterUpdated: writeAdapter()` |
| `settings.list.push(x)` | `settings.list = settings.list.concat([x])` |
| 1-second `Timer` + `new Date()` for a clock | `SystemClock { precision: SystemClock.Minutes }` |
| `function toggle() { … }` in an `IpcHandler` | `function toggle(): void { … }` |
| `IpcHandler` in an unreferenced singleton or in `Variants` | one `Ipc.qml` instantiated from `shell.qml` |
| `qs ipc call bar toggle` reaches another shell | `qs -c learn ipc call …` |
| IPC from a TTY/SSH finds no instance | `--any-display` |
| Same `GlobalShortcut` appid:name in two shells | a unique `appid` per shell |

---

### Check yourself

1. Why does `command: ["echo $HOME"]` fail, and how do you fix it two ways?
   <details><summary>Answer</summary><code>command</code> is argv, not a shell line, so it tries to run a program literally named <code>echo $HOME</code>. Fix: <code>["sh", "-c", "echo $HOME"]</code>, or better, no shell: <code>["echo", Quickshell.env("HOME")]</code>.</details>

2. When do you use `StdioCollector`, and when `SplitParser`?
   <details><summary>Answer</summary><code>StdioCollector</code> for commands that finish and print one result (read <code>text</code> in <code>onStreamFinished</code>). <code>SplitParser</code> for long-running commands that print events line by line (<code>onRead</code>).</details>

3. What happens to a running child `Process` when you save a QML file, and why does it matter for recordings?
   <details><summary>Answer</summary>The hot reload destroys the old <code>Process</code>, whose destructor kills the child with SIGKILL. A recorder gets no chance to finalize its file. Detach long-lived jobs.</details>

4. In `["sh", "-c", 'cp "$1" "$2"', "sh", src, dst]`, what are `$0`, `$1` and `$2`?
   <details><summary>Answer</summary><code>$0</code> = <code>"sh"</code>, <code>$1</code> = <code>src</code>, <code>$2</code> = <code>dst</code>. The data is never parsed as shell code.</details>

5. Which three FileView handlers make the JSON settings pattern work, and what does each do?
   <details><summary>Answer</summary><code>onFileChanged: reload()</code> (disk → properties, with <code>watchChanges</code>), <code>onAdapterUpdated: writeAdapter()</code> (properties → disk), <code>onLoadFailed: … writeAdapter()</code> on <code>FileNotFound</code> (create the file with defaults on first run).</details>

6. Why prefer `SystemClock` with `precision: SystemClock.Minutes` over a `Timer` for an HH:mm clock?
   <details><summary>Answer</summary>It wakes once per minute, aligned to the real minute boundary (±50 ms), and gives a correct <code>date</code>. A 1-second timer wakes 60× as often and still flips up to a second late.</details>

7. This handler isn't listed by `qs ipc show`. Why? `function setVolume(v): void { … }`
   <details><summary>Answer</summary>The argument <code>v</code> has no type annotation. Every argument and the return type must be annotated (<code>v: real</code>), otherwise the function isn't registered.</details>

8. You put `GlobalShortcut { name: "toggleBar"; onPressed: State.toggleBar() }` inside the per-monitor `Bar.qml`. With two monitors, pressing the key seems to do nothing. Why?
   <details><summary>Answer</summary>There are two registrations of the same appid:name in one instance; both are notified, so the bar toggles twice and ends where it started. Keep one <code>GlobalShortcut</code> outside <code>Variants</code>.</details>

9. Give the command that reads the `barVisible` property of target `bar` in the `learn` shell from an SSH session.
   <details><summary>Answer</summary><code>qs ipc --any-display -c learn prop get bar barVisible</code></details>


---

# Part III — System services


---

## Chapter 9 — The Hyprland service

### Goals

By the end of this chapter you will:

- understand what `Quickshell.Hyprland` gives you and where its data comes from (Hyprland's two IPC sockets);
- read monitors, workspaces and windows through the `Hyprland` singleton and its `ObjectModel`s;
- tell `Hyprland.focusedWorkspace` apart from `monitor.activeWorkspace`, and know why special/named workspaces have odd ids;
- switch workspaces with `activate()` and `Hyprland.dispatch()`, including scroll-to-switch on a bar;
- use `rawEvent` safely, know which events Quickshell already handles, and call `refresh*()` only when you need to;
- fall back to `hyprctl -j` through a `Process` for data the module doesn't expose;
- dismiss popups with `HyprlandFocusGrab`;
- write a `HyprlandService` singleton and use it for a **per-monitor workspace strip** and an **active window title**.

### Prerequisites

- Chapters 1–8. You need `Variants` + `PanelWindow` per screen (ch. 6), singletons with `pragma Singleton` and the `*Service` naming rule (ch. 7), and `Process` + `StdioCollector`, `Timer` and `GlobalShortcut` (ch. 8).
- A running Hyprland session, and `hyprctl` on your `PATH`.
- `qs -c learn` running in a terminal so every save hot-reloads.

Everything in this chapter was checked against the Quickshell **0.3.2** headers in
`src/wayland/hyprland/` (`ipc/qml.hpp`, `ipc/monitor.hpp`, `ipc/workspace.hpp`,
`ipc/hyprland_toplevel.hpp`, `ipc/connection.hpp`, `focus_grab/qml.hpp`, `global_shortcuts/qml.hpp`).

---

### 9.1 Where the data comes from

Hyprland exposes two UNIX sockets in `$XDG_RUNTIME_DIR/hypr/$HYPRLAND_INSTANCE_SIGNATURE/`:

| Socket | Direction | What flows through it |
|---|---|---|
| `.socket.sock` (request socket) | you → Hyprland → you | commands (`dispatch workspace 3`) and queries (`j/workspaces`). This is what `hyprctl` uses. |
| `.socket2.sock` (event socket) | Hyprland → you | a never-ending stream of lines like `workspacev2>>3,3` or `activewindowv2>>55d0a1b2c3d0` |

You can watch the event socket yourself. It is the best way to learn what Hyprland tells the world:

```bash
# print every Hyprland event as it happens (Ctrl+C to stop)
socat -U - UNIX-CONNECT:"$XDG_RUNTIME_DIR/hypr/$HYPRLAND_INSTANCE_SIGNATURE/.socket2.sock"
```

Switch workspaces, open a terminal, change focus between monitors, and watch the lines scroll by.

`Quickshell.Hyprland` does the same thing in C++. On start it asks the request socket for
monitors, workspaces and clients (the equivalent of `hyprctl monitors/workspaces/clients -j`),
then it keeps those objects up to date by reading the event socket. You get **live QML objects
with notifying properties**, so you write bindings instead of parsers.

The module is Hyprland-only. On another compositor the import still works, but the models stay
empty and `focusedMonitor` stays `null`.

```qml
// shell.qml — the smallest possible test
import QtQuick
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  Component.onCompleted: console.log("Hyprland request socket:", Hyprland.requestSocketPath)

  Connections {
    target: Hyprland
    function onFocusedWorkspaceChanged() {
      console.log("focused workspace →", Hyprland.focusedWorkspace?.name)
    }
  }
}
```

Save, then switch workspaces. You should see a log line each time.

---

### 9.2 The `Hyprland` singleton

Here is the whole public surface of the singleton (from `ipc/qml.hpp`):

| Member | Type | Notes |
|---|---|---|
| `monitors` | `ObjectModel<HyprlandMonitor>` | all monitors |
| `workspaces` | `ObjectModel<HyprlandWorkspace>` | **sorted by id**; named workspaces have negative ids and come first |
| `toplevels` | `ObjectModel<HyprlandToplevel>` | all windows |
| `focusedMonitor` | `HyprlandMonitor` | may be `null` |
| `focusedWorkspace` | `HyprlandWorkspace` | may be `null` |
| `activeToplevel` | `HyprlandToplevel` | may be `null` (see 9.5 for a trap) |
| `usingLua` | `bool` | true if Hyprland runs a Lua config (dispatcher syntax differs) |
| `requestSocketPath`, `eventSocketPath` | `string` | constant |
| `dispatch(request)` | function | runs a Hyprland dispatcher |
| `monitorFor(screen)` | function | `ShellScreen` → `HyprlandMonitor` |
| `refreshMonitors()`, `refreshWorkspaces()`, `refreshToplevels()` | functions | re-query Hyprland |
| `rawEvent(event)` | signal | every event from the event socket |

#### ObjectModels and `.values`

`monitors`, `workspaces` and `toplevels` are not JavaScript arrays. They are Quickshell
`ObjectModel`s, which you can use directly as a `Repeater`/`ListView` model. For JavaScript,
read their **`values`** property. It is a real list, and it notifies (`valuesChanged`) whenever
an object is added or removed, so bindings that read it update on their own.

```qml
import QtQuick
import QtQml.Models
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  // ✅ a binding over .values re-evaluates when workspaces appear or disappear
  readonly property int workspaceCount: Hyprland.workspaces.values.length
  onWorkspaceCountChanged: console.log("workspaces:", workspaceCount)

  // ✅ ObjectModel as a model, no .values needed.
  // (Repeater only creates Items inside an Item; for non-visual objects use Instantiator.)
  Instantiator {
    model: Hyprland.monitors
    delegate: QtObject {
      required property var modelData
      Component.onCompleted: console.log("monitor", modelData.name, modelData.width + "x" + modelData.height)
    }
  }
}
```

> **Note:** `valuesChanged` fires when the *list* changes, not when a property of an object
> inside it changes. That's fine: you bind to the object's own properties (`ws.active`,
> `mon.activeWorkspace`), and those notify by themselves.

#### `HyprlandMonitor`

| Property | Type | Notes |
|---|---|---|
| `id`, `name`, `description` | int, string, string | `name` is the connector, e.g. `DP-1`, `eDP-1` |
| `x`, `y`, `width`, `height`, `scale` | numbers | from Hyprland |
| `activeWorkspace` | `HyprlandWorkspace` | the workspace **shown on this monitor**. May be null |
| `focused` | bool | true if this monitor has focus |
| `lastIpcObject` | object | raw JSON from the last query. **Stale** until `refreshMonitors()` |

#### `HyprlandWorkspace`

| Property | Type | Notes |
|---|---|---|
| `id` | int | numbered workspaces: 1, 2, 3… Special/named: negative (see below) |
| `name` | string | `"3"`, `"special:magic"`, `"name:web"`-style names show as `"web"` |
| `active` | bool | shown on its monitor (each monitor has one active workspace) |
| `focused` | bool | active **and** its monitor is focused (only one at a time) |
| `urgent` | bool | a window on it requested attention; cleared once it's focused |
| `hasFullscreen` | bool | it has a fullscreen window |
| `monitor` | `HyprlandMonitor` | where it lives |
| `toplevels` | `ObjectModel<HyprlandToplevel>` | windows on it |
| `lastIpcObject` | object | raw JSON, stale until `refreshWorkspaces()` |
| `activate()` | function | switch to it |

The source documents `activate()` as equivalent to ``Hyprland.dispatch(`workspace ${name}`)``.

0.3.2 also added an `address` string property, for Hyprland's newer workspace address format.
On Hyprland 0.57 and later, `id` is derived from `address`, and the source comment says `id` is
`-1` for non-numbered workspaces on those versions. On older Hyprland, special workspaces have
ids like `-98` and named ones count down from `-1337`. **Both cases agree on one thing: a regular
numbered workspace has `id > 0`.** Filter with `w.id > 0` and you're safe on either version. Don't
hard-code particular negative numbers. Use `name.startsWith("special:")` to detect special
workspaces.

#### `HyprlandToplevel` (a window)

| Property | Type | Notes |
|---|---|---|
| `title` | string | ✅ live, updated from `windowtitlev2` events |
| `activated` | bool | is it the active window |
| `urgent` | bool | |
| `workspace`, `monitor` | objects | may be null |
| `address` | string | hex window address (empty until known) |
| `wayland` | `Toplevel` | the `Quickshell.Wayland` handle, which has `appId` and `title`. Null until matched |
| `lastIpcObject` | object | full `hyprctl clients -j` entry (`class`, `size`, `floating`…). **Stale** until `refreshToplevels()` |

There is **no `class` / `appId` property directly on `HyprlandToplevel`**. Use
`toplevel.wayland?.appId` (live), or `toplevel.lastIpcObject.class` after a refresh.

---

### 9.3 Focused vs active: the two-monitor trap

With one monitor, "the current workspace" is obvious. With two, there are two different questions:

- **"Which workspace is the user typing into?"** → `Hyprland.focusedWorkspace` (global, only one).
- **"Which workspace is visible on *this* monitor?"** → `monitor.activeWorkspace` (one per monitor).

A per-monitor bar must use the second. Otherwise, when you focus monitor B, the dot on monitor A
jumps to B's workspace number.

```qml
// ❌ every bar highlights the globally focused workspace
readonly property bool isCurrent: modelData.id === Hyprland.focusedWorkspace?.id

// ✅ each bar highlights what its own monitor shows
readonly property bool isCurrent: modelData.id === root.monitor?.activeWorkspace?.id
// …or simply the workspace's own flag:
readonly property bool isCurrent2: modelData.active
```

To find "this monitor", map the window's `ShellScreen` to a `HyprlandMonitor`:

```qml
// inside a PanelWindow created by Variants { model: Quickshell.screens }
readonly property HyprlandMonitor monitor: Hyprland.monitorFor(screen)
```

`monitorFor()` matches by connector name (`screen.name === monitor.name`). The island plan
(`plan/02-views.md`) does the same thing by hand:
`Hyprland.monitors.values.find(m => m.name === screenName) ?? null`. Both work. The
hand-written form re-evaluates whenever `monitors.values` changes (for example on hotplug).
`monitorFor()` is a C++ call, so a binding that uses it likely has no dependency on the monitor
list // VERIFY. If you hotplug monitors a lot, prefer the `find` form. Note the `?? null`: `Array.find` returns `undefined`.

---

### 9.4 Doing things: `activate()` and `dispatch()`

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  function demo() {
    Hyprland.workspaces.values.find(w => w.id === 2)?.activate()   // switch to workspace 2
    Hyprland.dispatch("workspace 3")                               // same, by dispatcher
    Hyprland.dispatch("togglespecialworkspace magic")              // scratchpad
    Hyprland.dispatch("exec kitty")                                // launch, owned by Hyprland
    Hyprland.dispatch("movetoworkspacesilent 4")                   // move active window
  }
}
```

`dispatch(x)` sends `dispatch x` over the request socket, exactly like `hyprctl dispatch x`. It
is **fire-and-forget**: there is no return value. If Hyprland answers anything other than `ok`,
Quickshell logs a warning like `Dispatch request … failed with error …`. So keep the log open
while you experiment.

Useful workspace selectors for the dispatcher (from the Hyprland wiki, "Dispatchers → Workspaces"; // VERIFY against your Hyprland version):

| Selector | Meaning |
|---|---|
| `3` | workspace with id 3 |
| `+1` / `-1` | relative by id |
| `m+1` / `m-1` | next/previous **open** workspace on the focused monitor |
| `r+1` / `r-1` | relative on the monitor, **including empty** ones |
| `e+1` / `e-1` | next/previous open workspace on any monitor |
| `name:web` | named workspace |
| `previous` | the one you came from |
| `empty` | first empty workspace |
| `special` / `special:name` | special workspace |

> **Lua configs.** If `Hyprland.usingLua` is true, dispatcher strings use a different syntax.
> caelestia (`caelestia/services/Hypr.qml`) branches on it:
> ``dispatch(usingLua ? `hl.dsp.focus({ workspace = "${ws}" })` : `workspace ${ws}`)``,
> and end4 (`end4/dots/.config/quickshell/ii/modules/ii/bar/Workspaces.qml`) dispatches
> ``hl.dsp.focus({workspace = "r+1"})`` on scroll. This course assumes the classic
> `hyprland.conf`. If you use Lua, wrap every dispatch in one helper (we do that in 9.7).

---

### 9.5 Windows and the active title

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

PanelWindow {
  anchors { top: true; left: true; right: true }
  implicitHeight: 28
  color: "transparent"

  Text {
    anchors.centerIn: parent
    color: "white"
    text: Hyprland.activeToplevel?.title ?? ""
    elide: Text.ElideRight
    width: Math.min(implicitWidth, 400)
  }
}
```

That works, but with a trap. Look at how the source handles `activewindowv2`
(`ipc/connection.cpp`): it parses the window address and returns early if parsing fails. When you
switch to an **empty** workspace, Hyprland reports "no active window" with an empty address, so
`activeToplevel` **keeps pointing at the last window** (it is only reset when that window
*closes*). Your bar would show "Firefox" over an empty desktop.

The fix is to only trust `activeToplevel` while it is on the focused workspace (or on a special
workspace that is open on top of it):

```qml
readonly property HyprlandToplevel activeWindow: {
  const t = Hyprland.activeToplevel
  if (!t) return null
  const ws = t.workspace
  if (ws?.name.startsWith("special:")) return t          // scratchpad shown over the workspace
  return ws === Hyprland.focusedWorkspace ? t : null
}
```

caelestia does something similar in `caelestia/services/Hypr.qml`: it returns the toplevel only if
it's on a special workspace or if `Hyprland.focusedWorkspace?.toplevels.values.length > 0`.

For the app id (to choose an icon), use the live Wayland handle:

```qml
readonly property string activeAppId: activeWindow?.wayland?.appId ?? ""
```

---

### 9.6 `rawEvent`, what's already handled, and `refresh*()`

Every line from the event socket is also emitted as `Hyprland.rawEvent(event)`. The event object
(`HyprlandEvent`) has:

- `name`: e.g. `"workspacev2"`
- `data`: the raw string after `>>`, e.g. `"3,3"`
- `parse(n)`: split `data` into exactly `n` fields. The last field keeps any commas, which matters for
  window titles.

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  property string kbLayout: ""

  Connections {
    target: Hyprland
    function onRawEvent(event) {
      // activelayout>>KEYBOARDNAME,LAYOUTNAME  (layout names can contain commas → parse(2))
      if (event.name === "activelayout") {
        const [keyboard, layout] = event.parse(2)
        kbLayout = layout                 // ✅ copy the string out
      }
    }
  }
}
```

> **Never store the event object.** The header says it plainly: holding it after the handler
> returns is undefined, because the instance is reused for the next event. Copy `name`, `data` or
> `parse()` results into your own properties.

```qml
// ❌ lastEvent will silently change under you, or point at garbage
property var lastEvent
function onRawEvent(event) { lastEvent = event }

// ✅
property string lastEventName
function onRawEvent(event) { lastEventName = event.name }
```

#### What Quickshell already tracks

Before you add refreshes "just in case", know what the module handles internally (see
`HyprlandIpc::onEvent` in `ipc/connection.cpp`):

| Event | Effect inside Quickshell |
|---|---|
| `configreloaded` | refreshes monitors, workspaces **and** toplevels |
| `monitoraddedv2`, `monitorremoved` | monitor list updated |
| `createworkspacev2`, `destroyworkspacev2` | workspace list updated |
| `workspacev2`, `focusedmon` | `monitor.activeWorkspace`, `focusedMonitor`, `focusedWorkspace` |
| `moveworkspacev2` | `workspace.monitor` |
| `renameworkspace` | `workspace.name` |
| `fullscreen` | calls `refreshWorkspaces()` (for `hasFullscreen`) |
| `openwindow`, `closewindow`, `movewindowv2` | toplevel list and `toplevel.workspace` |
| `windowtitlev2` | `toplevel.title` |
| `activewindowv2` | `activeToplevel` |
| `urgent` | `toplevel.urgent` → `workspace.urgent` |

So for **ids, names, active/focused, monitor, title and window lists, you need no refresh at all.**
You only need `refresh*()` when you read **`lastIpcObject`** fields (window counts, `class`,
`floating`, a monitor's `specialWorkspace`…) or react to events that aren't in the table
(`activespecial`, `changefloatingmode`, `pin`, `minimized`…).

> The island plan's `BarView` refreshes workspaces on `createworkspacev2`/`destroyworkspacev2`/
> `moveworkspacev2`. That's harmless but redundant in 0.3.2. Keep it only if you read
> `lastIpcObject` in the bar.

Two details about `refresh*()`:

1. Each refresh is a full `hyprctl … -j` style query. Event bursts (opening a window can emit 5–6
   events) would fire a query per event, so **coalesce** them.
2. While a refresh is in flight, another call to the same refresh is **ignored** (the source
   guards with a `requesting…` flag, as in `refreshToplevels()`). A refresh requested during a burst
   can therefore be dropped. A short timer that fires *after* the burst avoids that.

```qml
// coalesce refreshes: many events → one query, 50 ms after the last one
Timer {
  id: toplevelRefresh
  interval: 50
  onTriggered: Hyprland.refreshToplevels()
}
Connections {
  target: Hyprland
  function onRawEvent(event) {
    if (["openwindow", "changefloatingmode", "pin", "minimized"].includes(event.name))
      toplevelRefresh.restart()
  }
}
```

caelestia's `services/Hypr.qml` takes the opposite approach and refreshes generously on almost
every event family (`n.includes("workspace")`, `n.includes("window")`…). It uses `lastIpcObject` a
lot (`w.lastIpcObject.windows`, `focusedMonitor.lastIpcObject.specialWorkspace.name`), so that's
the price.

---

### 9.7 The `HyprlandService` singleton

Quickshell already gives you a singleton, so why wrap it? Three reasons:

1. **Derived state lives in one place**: the "real" active window (9.5), workspaces per monitor,
   the special workspace.
2. **One place to change dispatch syntax** (Lua vs classic) and to add guards.
3. **Name clash safety**: views import `qs.services` and use `HyprlandService.*`. `Hyprland` stays
   the Quickshell module's name (PRACTICES §8).

```qml
// services/HyprlandService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Hyprland

Singleton {
  id: root

  // ── plain pass-throughs (nullable!) ─────────────────────────────
  readonly property HyprlandMonitor focusedMonitor: Hyprland.focusedMonitor
  readonly property HyprlandWorkspace focusedWorkspace: Hyprland.focusedWorkspace

  // ── derived state ───────────────────────────────────────────────
  // activeToplevel is not cleared on empty workspaces, see 9.5
  readonly property HyprlandToplevel activeWindow: {
    const t = Hyprland.activeToplevel
    if (!t) return null
    if (t.workspace?.name.startsWith("special:")) return t
    return t.workspace === Hyprland.focusedWorkspace ? t : null
  }
  readonly property string activeTitle: activeWindow?.title ?? ""
  readonly property string activeAppId: activeWindow?.wayland?.appId ?? ""

  // special workspace currently open on the focused monitor (needs a fresh lastIpcObject)
  readonly property string openSpecial:
    focusedMonitor?.lastIpcObject?.specialWorkspace?.name ?? ""

  // ── queries ─────────────────────────────────────────────────────
  function monitorByName(name) {
    return Hyprland.monitors.values.find(m => m.name === name) ?? null
  }

  // Regular (numbered) workspaces that live on a monitor, sorted by id.
  // Called from a binding, it re-evaluates when the list or any ws.monitor changes.
  function workspacesOn(monitorName) {
    return Hyprland.workspaces.values.filter(w => w.id > 0 && w.monitor?.name === monitorName)
  }

  // ── actions ─────────────────────────────────────────────────────
  function dispatch(classic, lua) {
    Hyprland.dispatch(Hyprland.usingLua && lua ? lua : classic)
  }

  function goToWorkspace(id) {
    dispatch(`workspace ${id}`, `hl.dsp.focus({ workspace = "${id}" })`)   // lua form: VERIFY
  }

  function toggleSpecial(name) {
    dispatch(`togglespecialworkspace ${name}`, `hl.dsp.workspace.toggle_special("${name}")`)
  }

  // Step through the workspaces that exist on ONE monitor, without depending on which
  // monitor currently has focus (see 9.8 for why m+1 is not enough).
  function cycleOn(monitorName, direction) {
    const list = workspacesOn(monitorName)
    if (list.length === 0) return
    const current = monitorByName(monitorName)?.activeWorkspace
    let i = list.findIndex(w => w === current)
    if (i < 0) i = 0
    const next = list[(i + direction + list.length) % list.length]   // wraps around
    if (next !== current) next.activate()
  }

  // ── keep lastIpcObject-based state fresh ────────────────────────
  Timer { id: monitorRefresh; interval: 50; onTriggered: Hyprland.refreshMonitors() }

  Connections {
    target: Hyprland
    function onRawEvent(event) {
      // activespecial isn't handled by Quickshell; openSpecial reads lastIpcObject
      if (event.name === "activespecial" || event.name === "focusedmon")
        monitorRefresh.restart()
    }
  }
}
```

Points to notice:

- Every property is `readonly`. Views call **functions**; they never assign (PRACTICES §8).
- `workspacesOn()` is a function, but because it's *called from a binding*, QML records every
  property it reads (`workspaces.values`, each `w.monitor`, `monitor.name`). The binding updates when
  any of them changes.
- `cycleOn()` calls `activate()`, which dispatches `workspace <name>`. Switching to a workspace on
  another monitor also moves focus there, which is what you'd expect from a bar on that monitor.

---

### 9.8 Per-monitor workspace strip with scroll-to-switch

```qml
// components/WorkspaceStrip.qml
import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Hyprland
import qs.services

Item {
  id: root
  required property ShellScreen screen

  readonly property string monitorName: screen?.name ?? ""
  readonly property HyprlandMonitor monitor: HyprlandService.monitorByName(monitorName)
  readonly property var workspaces: HyprlandService.workspacesOn(monitorName)

  implicitWidth: row.implicitWidth
  implicitHeight: 20

  // ── scroll to switch (behind the dots) ────────────────────────
  MouseArea {
    anchors.fill: parent
    acceptedButtons: Qt.NoButton          // wheel only, clicks go to the dots
    property real accumulated: 0          // touchpads send many small deltas

    onWheel: wheel => {
      accumulated += wheel.angleDelta.y
      if (Math.abs(accumulated) < 120) return     // one mouse notch = 120
      HyprlandService.cycleOn(root.monitorName, accumulated > 0 ? -1 : 1)
      accumulated = 0
    }
  }

  RowLayout {
    id: row
    anchors.centerIn: parent
    spacing: 6

    Repeater {
      model: root.workspaces
      delegate: Rectangle {
        id: dot
        required property HyprlandWorkspace modelData
        readonly property bool current: modelData.active      // active on ITS monitor

        implicitWidth: current ? 20 : 8
        implicitHeight: 8
        radius: 4
        color: modelData.urgent ? "#ff6b6b"
             : current          ? "white"
             :                    Qt.rgba(1, 1, 1, 0.4)

        Behavior on implicitWidth { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } }
        Behavior on color { ColorAnimation { duration: 180 } }

        MouseArea {
          anchors.fill: parent
          anchors.margins: -4                 // bigger hit target than the dot
          onClicked: dot.modelData.activate()
        }
      }
    }
  }
}
```

Why not just `Hyprland.dispatch("workspace m+1")` on scroll? Because `m+1` means "on the
**focused** monitor". If the mouse is over the bar of monitor B while focus is on A, scrolling would
switch A's workspaces. Our `cycleOn(monitorName, …)` computes the target from *this* monitor's own
list, so it always acts on the bar you're scrolling.

> **Mouse vs touchpad:** a mouse wheel notch is `angleDelta.y === ±120`, but a touchpad sends a
> stream of small deltas. Without the accumulator, a two-finger swipe flips through ten workspaces.

#### Which workspaces show up?

Hyprland only keeps a workspace alive while it has windows or is active. So the strip above
shows "existing" workspaces, which grows and shrinks (and the island animates its width, which is
what we want). If you prefer fixed slots, pin workspaces to monitors in `hyprland.conf`:

```ini
# ~/.config/hypr/hyprland.conf
workspace = 1, monitor:DP-1, persistent:true
workspace = 2, monitor:DP-1, persistent:true
workspace = 3, monitor:DP-1, persistent:true
workspace = 6, monitor:eDP-1, persistent:true
```

`persistent:true` keeps them alive when empty, so they appear in `Hyprland.workspaces` with no
QML change. An "occupied" style is then just `modelData.toplevels.values.length > 0`.

#### The bar on every monitor

```qml
// shell.qml (learn config)
import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Wayland
import qs.services
import qs.components

ShellRoot {
  Variants {
    model: Quickshell.screens

    PanelWindow {
      id: bar
      required property ShellScreen modelData
      screen: modelData
      anchors { top: true; left: true; right: true }
      implicitHeight: 32
      color: "transparent"
      WlrLayershell.namespace: "learn-bar"

      Rectangle {
        anchors.centerIn: parent
        width: content.implicitWidth + 24
        height: 28
        radius: 14
        color: "#cc000000"

        RowLayout {
          id: content
          anchors.centerIn: parent
          spacing: 12

          WorkspaceStrip { screen: bar.modelData }

          Text {
            Layout.maximumWidth: 360
            text: HyprlandService.activeTitle
            visible: text !== ""
            elide: Text.ElideRight
            color: "white"
            // dim the title on monitors that don't have focus
            opacity: HyprlandService.focusedMonitor?.name === bar.modelData.name ? 1 : 0.5
          }
        }
      }
    }
  }
}
```

---

### 9.9 `hyprctl -j` fallbacks

Some things have no property: keyboard layouts, `hyprctl getoption`, layers, cursor position,
the `class` of every client at startup… For those, run `hyprctl` with `-j` (JSON) in a `Process`
and parse the output. This is the ch. 8 pattern, now triggered by Hyprland events.

```qml
// services/KeyboardLayoutService.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland

Singleton {
  id: root
  property string layout: ""         // e.g. "English (US)"

  // initial value: ask hyprctl once
  Process {
    id: query
    running: true
    command: ["hyprctl", "devices", "-j"]
    stdout: StdioCollector {
      onStreamFinished: {
        try {
          const kbs = JSON.parse(text).keyboards ?? []
          const main = kbs.find(k => k.main) ?? kbs[0]
          root.layout = main?.active_keymap ?? ""
        } catch (e) {
          console.warn("KeyboardLayoutService: bad JSON", e)
        }
      }
    }
  }

  // live updates: from the event itself, no query needed
  Connections {
    target: Hyprland
    function onRawEvent(event) {
      if (event.name === "activelayout") root.layout = event.parse(2)[1]
    }
  }
}
```

Rules of thumb:

- **Event first, query second.** Many events carry the new value (`activelayout`, `activespecial`).
  Use a query only for the initial state, or when the event lacks data.
- Always wrap `JSON.parse` in `try`. `hyprctl` prints plain text errors when something's wrong.
- **Never poll `hyprctl` on a fast `Timer`.** Each call spawns a process. end4's
  `services/HyprlandData.qml` re-runs four `hyprctl … -j` queries on *every* raw event (except
  layer/screencast events). That's acceptable for a big overview feature, but it's the
  expensive end of the spectrum.
- If you need the same information `Quickshell.Hyprland` already has, prefer
  `Hyprland.refreshToplevels()` + `lastIpcObject`. It talks to the socket directly, with no process
  spawn.

---

### 9.10 `HyprlandFocusGrab`: click outside to close

A popup should close when you click anywhere else. Wayland gives a layer-shell client no way to
know about clicks outside its surfaces. Hyprland adds a protocol for it (`hyprland_focus_grab_v1`),
and Quickshell wraps it:

| Member | Notes |
|---|---|
| `windows: list<QtObject>` | windows that keep receiving input normally during the grab |
| `active: bool` | set true to start the grab. It becomes true only once a listed window is **visible**, and turns **false by itself** when the grab is cleared |
| `cleared()` | signal: the user clicked outside, or all windows were hidden/removed |

```qml
import QtQuick
import Quickshell
import Quickshell.Hyprland

PanelWindow {
  id: bar
  anchors { top: true; left: true; right: true }
  implicitHeight: 32
  color: "#cc000000"

  MouseArea {
    anchors.fill: parent
    onClicked: popup.visible = !popup.visible
  }

  PopupWindow {
    id: popup
    anchor.window: bar
    anchor.rect.x: bar.width / 2 - width / 2
    anchor.rect.y: bar.height + 6
    implicitWidth: 300
    implicitHeight: 200
    color: "#ee202020"
    visible: false

    HyprlandFocusGrab {
      // include the bar, or clicking the bar to toggle would first clear the grab
      windows: [popup, bar]
      active: popup.visible
      onCleared: popup.visible = false
    }
  }
}
```

Two behaviours to expect (PRACTICES §10):

- The first click outside **only ends the grab**. It is not passed through to the window under the
  cursor. Users have to click twice to focus another app. This is by design.
- Any window in `windows` counts as "inside". DMS's island keeps a separate fullscreen
  "dismiss" layer and adds it to the grab for exactly this reason (see
  `docs/research/02-patterns.md`, DMS `DIslandHostWindow.qml`).

---

### 9.11 Global shortcuts from the same module

`GlobalShortcut` (ch. 8) also lives in `Quickshell.Hyprland`. It uses Hyprland's own
`hyprland_global_shortcuts_v1` protocol, not the xdg-desktop-portal one:

```qml
import Quickshell
import Quickshell.Hyprland

ShellRoot {
  GlobalShortcut {
    appid: "learn"            // default "quickshell". Fixed at runtime
    name: "overview"          // fixed at runtime
    description: "Toggle the workspace overview"
    onPressed: console.log("overview!")
  }
}
```

```ini
# hyprland.conf
bind = SUPER, Tab, global, learn:overview
```

The header warns that duplicate `appid:name` pairs across Quickshell instances (or XDPH) make the
*later* registrant crash. Use a unique `appid` per config.

---

### Try it

1. **Dot labels.** Show the workspace number inside the active dot, and only an 8 px dot for
   the others. Make sure the width still animates.
2. **Occupied vs empty.** Add `persistent:true` workspace rules for 1–5 on your main monitor and
   style empty workspaces (`toplevels.values.length === 0`) as hollow rings.
3. **Special indicator.** Show a small star in the strip while `HyprlandService.openSpecial !== ""`.
   Toggle your scratchpad with `togglespecialworkspace` and confirm the star follows. Then remove
   `monitorRefresh.restart()` from the service and see it break.
4. **App icon.** Next to the title, show `Quickshell.iconPath(HyprlandService.activeAppId, true)`
   in an `Image` (hide it when the path is empty).
5. **Event log.** Temporarily add `console.log(event.name, event.data)` to a `rawEvent` handler
   and do a few things: open a window, move it to another workspace, toggle fullscreen. Compare
   with the "already handled" table in 9.6.

---

### Common mistakes

❌ Highlighting with the global focus on every monitor
```qml
color: modelData.id === Hyprland.focusedWorkspace?.id ? "white" : "gray"
```
✅ Use the per-monitor state
```qml
color: modelData.active ? "white" : "gray"
```

❌ Treating the model as an array
```qml
model: Hyprland.workspaces.filter(w => w.id > 0)          // TypeError: not a function
```
✅ Use `.values` for JavaScript
```qml
model: Hyprland.workspaces.values.filter(w => w.id > 0)
```

❌ Storing the raw event
```qml
function onRawEvent(e) { root.last = e }                   // reused object, undefined later
```
✅ Copy what you need
```qml
function onRawEvent(e) { root.lastName = e.name; root.lastData = e.data }
```

❌ Splitting event data yourself
```qml
const [addr, title] = e.data.split(",")                    // titles contain commas!
```
✅ Let `parse(n)` keep the last field whole
```qml
const [addr, title] = e.parse(2)
```

❌ Refreshing everything on every event (one `hyprctl`-style query per event, many per second)
```qml
function onRawEvent(e) { Hyprland.refreshWorkspaces(); Hyprland.refreshToplevels() }
```
✅ Refresh only for `lastIpcObject` data, and coalesce with a short `Timer`.

❌ Trusting `activeToplevel` blindly: the title stays visible on an empty workspace.
✅ Use the derived `activeWindow` from 9.5 / `HyprlandService`.

❌ `Hyprland.dispatch("workspace m+1")` from a bar on a monitor that isn't focused: it switches
the *other* monitor.
✅ `HyprlandService.cycleOn(screen.name, ±1)`.

❌ Hard-coding special workspace ids like `-98`. They change with Hyprland versions (0.57+ reports `-1`).
✅ `w.id > 0` for regular workspaces, `w.name.startsWith("special:")` for specials.

---

### Check yourself

1. What is the difference between `Hyprland.focusedWorkspace` and `monitor.activeWorkspace`?
   Which one should a per-monitor bar use?

   <details><summary>Answer</summary>
   `focusedWorkspace` is global: the active workspace of the focused monitor, so there's only one.
   `monitor.activeWorkspace` is the workspace shown on that specific monitor. A per-monitor bar
   uses `monitor.activeWorkspace` (or `workspace.active`) so its highlight doesn't jump when
   focus moves to another monitor.
   </details>

2. Why does `Hyprland.workspaces.values.filter(…)` inside a binding update automatically, but a
   `var` array you `push()` into doesn't?

   <details><summary>Answer</summary>
   `values` is a notifying property: the `ObjectModel` emits `valuesChanged` when objects are added
   or removed, and the binding re-runs. Mutating a JS array in place emits nothing. You must
   reassign it (PRACTICES §5).
   </details>

3. You read `toplevel.lastIpcObject.floating` and it never changes when you toggle floating. Why,
   and what's the fix?

   <details><summary>Answer</summary>
   `lastIpcObject` is a snapshot from the last query. Quickshell doesn't handle
   `changefloatingmode`. Listen for that event in `rawEvent` and call `Hyprland.refreshToplevels()`
   (coalesced with a short timer).
   </details>

4. Why must you not keep a reference to the `event` passed to `rawEvent`?

   <details><summary>Answer</summary>
   The C++ side reuses a single `HyprlandIpcEvent` instance for every event. After your handler
   returns, the object holds the next event's data (or is reset), so a stored reference is
   undefined behaviour.
   </details>

5. A popup uses `HyprlandFocusGrab { windows: [popup]; active: popup.visible }`. Clicking the bar
   button that opens the popup now closes and immediately re-opens it. Why?

   <details><summary>Answer</summary>
   The bar isn't in `windows`, so clicking it counts as an outside click: the grab clears
   (`onCleared` hides the popup), then the button's `onClicked` toggles it visible again. Add the
   bar: `windows: [popup, bar]`.
   </details>

6. Which `HyprlandToplevel` property gives you the application id for an icon?

   <details><summary>Answer</summary>
   None directly. Use `toplevel.wayland?.appId` (the live `Quickshell.Wayland` toplevel handle), or
   `toplevel.lastIpcObject.class` after `Hyprland.refreshToplevels()`.
   </details>

7. How do you filter out special and named workspaces in a way that works on both older Hyprland
   and 0.57+?

   <details><summary>Answer</summary>
   `w.id > 0`. Older versions use negative ids (-98, -1337…) and 0.57+ uses -1 for non-numbered
   workspaces. Only regular workspaces are positive.
   </details>


---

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

- Chapters 1–9, especially singletons (ch. 7), `Timer` and `IpcHandler` (ch. 8), and the Hyprland
  `bindel`/`bindl` syntax (ch. 8).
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
crashed. You'll see this pattern for brightness in ch. 11, where there is no daemon to tell us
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

- Chapters 1–10. You'll reuse `Process`/`StdioCollector`/`SplitParser`, `FileView`, `Timer`,
  `IpcHandler` (ch. 8), `HyprlandService` (ch. 9) and the `OsdService` (ch. 10).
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
yourself from the ch. 8 building blocks:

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

Extend the `OsdService` from ch. 10:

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
use in Chapter 14.

### Prerequisites

- Chapters 1–11. You need singletons and the `qs.services` import (Ch 7), `Process` and `Timer`
  (Ch 8), and the `AudioService` pattern (Ch 10).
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
   assign `Networking.wifiEnabled` themselves (the one-direction data flow from Ch 7).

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

A minimal network list to test with (the real page with `ScriptModel` comes in Ch 14):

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
uses `keyboard: "exclusive"` (Ch 13–14).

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
  with `active`, Ch 13). Destroying the page runs `onDestruction`, so the scan stops by itself.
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
display it (more on this in Ch 15).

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

Make sure the singleton is created at startup. Singletons are created **on first use** (Ch 7),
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

How the popup shows up in the island (a view with a timeout) is a Ch 13 topic. For now, log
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
  `RowLayout` skips invisible children, so the bar shrinks and the island morphs (Ch 13).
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
   from Ch 8). Open it and confirm that networks appear. Close it and confirm that scanning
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

# Part IV — Building the Island Shell


---

## Chapter 13 — The morphing island

### Goals

By the end of this chapter you will have built, by hand and one layer at a time, the visual core
of the Island Shell:

- `island/Island.qml`: one per screen, with a 1-px **exclusion strip**, a **fixed, transparent,
  input-masked window**, a **hitBox**, a **morphing surface** driven by a `Behavior`, and a
  **Repeater of Loaders** that cross-fades between views and frees the ones you are not looking at.
- `island/IslandController.qml`: the singleton with the **view registry**, the routing state
  (`view`, `page`, `screen`) stored in `PersistentProperties`, and the commands
  `open / openPage / toggle / close / back / navigate`.
- `Ipc.qml`: the `island` IPC target, plus click-outside-to-close and Escape.

More important than the code: for every step you will see **what breaks without it**. The final
`Island.qml` looks dense, but every line in it is a fix for a bug you will see on screen in this
chapter.

### Prerequisites

- Chapters 1–12. In particular: implicit vs explicit size (ch. 3), `Behavior` and
  `SpringAnimation` (ch. 4), `Repeater`/`Loader` (ch. 5), `PanelWindow`, `mask`, `exclusiveZone`,
  `Variants` (ch. 6), singletons, `PersistentProperties` and `Config` (ch. 7), `IpcHandler` (ch. 8),
  `HyprlandFocusGrab` and `Hyprland.focusedMonitor` (ch. 9).
- A working `~/.config/quickshell/island/` with `Config.qml` holding the tokens from
  `PRACTICES.md` §3 (`Config.island.*`, `Config.motion.*`, `Config.radius.sheet`, `Config.color.*`)
  and the `Config.debug` setting from chapter 8.
- `qs -c island` running in a terminal. Every save hot-reloads.

---

### 13.1 The shape of the problem

We want a pill at the top center of every monitor. When something happens (a click, a key, a
volume change) the pill **grows into a panel**, its content cross-fades, and later it **shrinks
back**. The naive way to build that is "a `PanelWindow` whose `implicitWidth`/`implicitHeight`
animate". The design rejects that on purpose (decision **D1**):

- Resizing a layer-shell surface every animation frame makes Hyprland show blank or stretched
  frames, because each resize is a round-trip with the compositor.
- Hiding a `PanelWindow` (`visible: false`) destroys its Wayland surface, and showing it creates a
  new one. That is slow and flickers.

So the design flips it around: **the window never changes. Only an `Item` inside it animates.**
The rest of the chapter is the consequences of that one decision:

```text
Island.qml (Scope, one per screen)
├── PanelWindow "island-exclusion"   1 px tall, reserves the collapsed height     (step 2)
└── PanelWindow "island"             FIXED size, transparent, anchors.top only    (step 1)
    ├── hitBox  → mask: Region       the only clickable area                      (step 3)
    └── surface                      width/height = target, with Behavior         (step 4)
        ├── Rectangle bg             radius = min(h/2, sheet)
        └── clip Item
            └── Repeater → Loader per registry entry, cross-faded                 (steps 5–7)
```

We will build `Island.qml` in place, step by step. Each step shows only the **delta**.

---

### 13.2 Step 1 — a fixed, transparent window

Start with `shell.qml`. One `Island` per screen (we add wallpaper and capture in chapter 15):

```qml
// shell.qml (step 1)
//@ pragma ShellId island
import Quickshell
import qs.island

ShellRoot {
  Variants { model: Quickshell.screens; delegate: Island {} }
}
```

The delegate is a `Scope`, not a `PanelWindow`, because each screen will own **two** windows
(strip and island). `Variants` passes the screen as `modelData`, which we declare as a required
property.

```qml
// island/Island.qml (step 1)
import QtQuick
import Quickshell
import Quickshell.Wayland
import qs

Scope {
  id: island
  required property ShellScreen modelData

  PanelWindow {
    id: win
    screen: island.modelData
    anchors.top: true                       // ONLY top → layer-shell centers us horizontally
    margins.top: Config.island.topMargin
    implicitWidth:  Config.island.maxW + 2 * Config.island.shadowPad
    implicitHeight: Config.island.maxH + Config.island.shadowPad
    exclusionMode: ExclusionMode.Ignore     // the strip (step 2) reserves space, not us
    color: "transparent"                    // must be transparent from the very first frame

    WlrLayershell.layer: WlrLayer.Top
    WlrLayershell.namespace: "island"       // shows in `hyprctl layers`; can't change later

    // temporary pill so we can see something
    Rectangle {
      id: pill
      anchors.top: parent.top
      anchors.horizontalCenter: parent.horizontalCenter
      width: Config.island.minW
      height: Config.island.collapsedH
      radius: height / 2
      color: Config.color.surface
    }
  }
}
```

Why each line exists:

- **`implicitWidth/Height` = the largest view + shadow padding.** The window is as big as the
  island can *ever* get, so we never have to resize it. With the tokens from `PRACTICES.md` that
  is 608 × 544 px.
- **Only `anchors.top`.** Layer-shell centers a surface on any axis that isn't anchored on both
  sides. No `x` math, and it stays centered on every monitor size.
- **`color: "transparent"`.** The window is mostly empty space. If you start opaque and switch
  later, you may get one ugly frame.
- **`namespace`** lets you find it in `hyprctl layers` and write Hyprland `layerrule`s for it.

Save and run `hyprctl layers`. You should see a surface named `island` on the top layer, 608 px wide.

**What is broken now:** try clicking a browser tab that sits under the area right below the pill.
Nothing happens. The invisible 608 × 544 window eats every click in its rectangle. Also, tiled
windows start at the very top of the screen, under the pill. Steps 2 and 3 fix those two bugs.

---

### 13.3 Step 2 — the exclusion strip

We want tiled windows to start *below the collapsed pill*, but we **don't** want them to re-tile
every time the island expands (decision **D2**). An expanded panel should float over the apps.

`exclusiveZone` on the island window can't do that. It would either reserve the whole 544-px
window, or nothing at all. So we add a second, almost invisible window whose only job is to
reserve space:

```qml
// island/Island.qml (step 2) — add inside the Scope, before `win`
  PanelWindow {
    screen: island.modelData
    anchors { top: true; left: true; right: true }
    implicitHeight: 1
    color: "transparent"
    mask: Region {}                          // empty mask → ignores ALL input
    exclusiveZone: Config.island.collapsedH + Config.island.topMargin
    WlrLayershell.namespace: "island-exclusion"
  }
```

- It is 1 px tall but reserves `collapsedH + topMargin` px. `exclusiveZone` can be larger than
  the surface.
- `mask: Region {}` is a **non-null, empty** region, and the Quickshell source treats that as
  "accept input nowhere". The strip can never steal a click.
- The island window keeps `exclusionMode: ExclusionMode.Ignore`, so it isn't pushed down by the
  strip's reservation. The two windows don't fight.

The Caelestia config (`modules/drawers/Exclusions.qml`) uses the same trick: 1-px windows with
`mask: Region {}` whose only job is `exclusiveZone`. It's a well-known pattern.

Check: open a few tiled terminals. They now start just below the pill. Later, when the island
expands, they must **not** move.

---

### 13.4 Step 3 — the input mask, the hitBox and a debug overlay

Now the click-eating bug. A window's `mask` decides which pixels accept input. Everything outside
the mask goes to whatever is underneath, so we want the mask to be exactly the pill.

Two facts from the Quickshell source shape how we write this:

1. `Region { item: x }` tracks **only that item's own** `x/y/width/height`. It doesn't notice if a
   *parent* of `x` moves. So the mask item must be a **direct child of the window**, positioned in
   window coordinates.
2. A non-null mask with zero size means **no input at all**. The mask item must never be 0 × 0,
   or the pill is dead (this is the classic "my bar isn't clickable at startup" bug).

So we add a dedicated, invisible `hitBox` item:

```qml
// island/Island.qml (step 3) — inside `win`
    mask: Region { item: hitBox }

    Item {
      id: hitBox
      readonly property int pad: Config.island.hitPad
      width:  pill.width + 2 * pad             // a few px of slack for sloppy clicks
      height: pill.height + pad
      x: (win.width - width) / 2               // window coordinates, centered
      // y: 0 (top of the window)

      Rectangle {                              // DEBUG overlay: see the clickable area
        anchors.fill: parent
        visible: Config.debug
        color: "#33ff0000"
        border.color: "red"
      }
    }
```

Flip `"debug": true` in `~/.local/state/quickshell/by-shell/island/settings.json` (Config watches
that file) and you'll see a red box around the pill. Click beside it: the app underneath gets the
click. Click the pill: the island gets it. Keep the debug overlay; you'll need it in step 4.

Why not just `mask: Region { item: pill }`? Because in step 4 the visible shape **animates**, and
we will want the clickable area to be something *other* than the visible shape during that
animation. Keeping the hitBox separate gives us that control.

---

### 13.5 Step 4 — the surface and the morph

Replace the temporary `pill` with the real **surface**. Its size comes from a *target*, and a
`Behavior` animates every change to it. For now we drive the target with two test numbers and a
click.

```qml
// island/Island.qml (step 4) — replaces `pill`
    Item {
      id: surface
      anchors.top: parent.top
      anchors.horizontalCenter: parent.horizontalCenter

      // ── test driver (removed in step 5) ──
      property bool testBig: false
      property real contentW: testBig ? 372 : 152
      property real contentH: testBig ? 282 : 18
      TapHandler { onTapped: surface.testBig = !surface.testBig }

      // ── target = content + padding, clamped ──
      function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }
      readonly property real targetWidth:
          clamp(contentW + 2 * Config.island.padH, Config.island.minW, Config.island.maxW)
      readonly property real targetHeight:
          clamp(contentH + 2 * Config.island.padV, Config.island.collapsedH, Config.island.maxH)

      // ── the morph ──
      width:  targetWidth
      height: targetHeight
      Behavior on width  { NumberAnimation { duration: Config.motion.morph
                           easing.type: Easing.BezierSpline; easing.bezierCurve: Config.motion.emphasized } }
      Behavior on height { NumberAnimation { duration: Config.motion.morph
                           easing.type: Easing.BezierSpline; easing.bezierCurve: Config.motion.emphasized } }

      Rectangle {
        anchors.fill: parent
        radius: Math.min(height / 2, Config.radius.sheet)    // pill when short, sheet when tall
        color: Config.color.surface
      }
    }
```

And point the hitBox at the surface's target instead of the pill:

```qml
      width:  surface.targetWidth  + 2 * pad
      height: surface.targetHeight + pad
```

Click the pill. It should grow smoothly into a 400 × 300 sheet and shrink back on the next click.

Things to notice:

- **We bind to the target and let `Behavior` do the rest.** Nothing calls `anim.start()`. When,
  later, the clock goes from `9:59` to `10:00` and the bar gets 7 px wider, that change animates
  through the same `Behavior` for free (rule 4 of the 7 rules in `PLAN.md`).
- **`radius: Math.min(height / 2, sheet)`** is continuous. At 36 px tall the radius is 18 (a
  perfect pill). Once the height passes `2 × sheet` the radius stops at 26 (a sheet). There is
  no jump at any point in the animation.
- **The window didn't change size.** Run `hyprctl layers` again while it animates. Still 608 px.

#### 4b — the hitBox union

Turn on the debug overlay and shrink the island. The red box snaps to the small target
**immediately**, while the visible surface is still big and shrinking. For about 400 ms, clicks on
the visible bottom part of the sheet fall **through** to the app underneath. Growing has the
opposite problem: the box is already big while the surface is still small.

The fix (rule 7): while morphing, the hitBox is the **union** of the old and new shapes; when the
animation settles, it becomes the new shape.

```qml
// island/Island.qml (step 4b) — hitBox becomes:
    Item {
      id: hitBox
      property real fromW: surface.targetWidth
      property real fromH: surface.targetHeight
      property bool morphing: false
      readonly property int pad: Config.island.hitPad
      width:  (morphing ? Math.max(fromW, surface.targetWidth)  : surface.targetWidth)  + 2 * pad
      height: (morphing ? Math.max(fromH, surface.targetHeight) : surface.targetHeight) + pad
      x: (win.width - width) / 2
      // … debug Rectangle unchanged …
    }
    Timer { id: settle; interval: Config.motion.morph + 40; onTriggered: hitBox.morphing = false }
    function beginMorph() {
      if (!hitBox.morphing) { hitBox.fromW = surface.width; hitBox.fromH = surface.height }
      hitBox.morphing = true
      settle.restart()
    }
```

```qml
// inside `surface`
      onTargetWidthChanged:  win.beginMorph()
      onTargetHeightChanged: win.beginMorph()
```

`fromW/fromH` record the **current animated size** when a morph starts. If a second morph starts
before the first has settled, we keep the original `from` (the `if (!hitBox.morphing)` guard) and
just restart the timer, so the union still covers everything that was visible.

#### Tuning: bezier vs spring

Tune the motion **now**, before there is any content to distract you (TASKS T1.4). Temporarily
add a timer that toggles the island so you can watch it loop:

```qml
      Timer { interval: 1400; repeat: true; running: true; onTriggered: surface.testBig = !surface.testBig }
```

Try `Config.motion.morph` at 300, 420 and 600 ms and a couple of curves. The emphasized bezier
`[0.2, 0, 0, 1, 1, 1]` starts fast and lands softly, which suits something that "pops out".

Then try the alternative from the plan:

```qml
      Behavior on width  { SpringAnimation { spring: 3.5; damping: 0.32; epsilon: 0.25 } }
      Behavior on height { SpringAnimation { spring: 3.5; damping: 0.32; epsilon: 0.25 } }
```

| | `NumberAnimation` + bezier | `SpringAnimation` |
|---|---|---|
| Duration | known (`Config.motion.morph`) | depends on distance and settings |
| Interrupted mid-way | restarts from the current value | keeps its velocity, feels physical |
| `settle` timer | exact | a guess (make it generous) |
| Syncing with fades | easy | harder |

The design starts with the bezier (decision **D14**) because the settle timer and the cross-fade
durations can be matched exactly. Switch to a spring later if you like the feel, and raise
`settle.interval` when you do. Remove the looping timer when you're done.

---

### 13.6 Step 5 — views that declare their own size

Now replace the test numbers with real content. The **view contract** (plan 02 §1) says a view's
root item declares `implicitWidth/implicitHeight` from its own content and **never** reads its
parent's size. Size flows **up**: view → surface → hitBox.

```qml
// views/TestView.qml — a dummy 400×300 view for this chapter
import QtQuick
import qs

Item {
  implicitWidth: 400 - 2 * Config.island.padH
  implicitHeight: 300 - 2 * Config.island.padV
  Text {
    anchors.centerIn: parent
    text: "test view"
    font: Config.type.headline
    color: Config.color.onSurface
  }
  Component.onCompleted:   console.log("TestView created")
  Component.onDestruction: console.log("TestView destroyed")     // proves the Loader frees it
}
```

```qml
// views/BarView.qml — placeholder until chapter 12's pieces are assembled
import QtQuick
import QtQuick.Layouts
import Quickshell
import qs

Item {
  implicitWidth:  row.implicitWidth
  implicitHeight: Config.island.collapsedH - 2 * Config.island.padV
  SystemClock { id: clock; precision: SystemClock.Minutes }
  RowLayout {
    id: row
    anchors.centerIn: parent
    Text { text: Qt.formatDateTime(clock.date, "HH:mm"); font: Config.type.title; color: Config.color.onSurface }
  }
}
```

Inside the surface, add a clipped content area and place one view directly (no Loader yet):

```qml
// island/Island.qml (step 5) — inside `surface`, after the background Rectangle
      // delete: testBig, the TapHandler, and the two test contentW/contentH lines
      property real contentW: view.implicitWidth
      property real contentH: view.implicitHeight

      Item {
        anchors.fill: parent
        clip: true          // rectangular clip; padV ≥ 0.3 × radius keeps content out of the corners

        TestView {
          id: view
          anchors.top: parent.top
          anchors.topMargin: Config.island.padV
          anchors.horizontalCenter: parent.horizontalCenter
        }
      }
```

The view is **pinned at its final size, top-center**, and clipped by the surface (rule 6). While
the surface grows from 180 px to 400 px, the view doesn't change width. More of it is revealed
instead. Text never reflows mid-animation, which is what makes a morph look "solid" instead of
wobbly.

Swap `TestView` for `BarView` and save: the island shrinks to fit the clock. Change the clock
format to `"dddd HH:mm"`: the island animates wider. You never wrote animation code for that.

**What breaks if a view reads its parent:**

```qml
// ❌ views/BadView.qml
Item {
  anchors.fill: parent           // size comes DOWN from the surface…
  implicitWidth: width           // …and goes back UP to the surface → loop
}
```

The surface's width depends on the view's implicit width, which depends on the surface's width.
QML reports `Binding loop detected for property "width"` and the island jitters or sticks at the
clamp. The rule is strict: **size flows up only.**

---

### 13.7 Step 6 — a Repeater of Loaders and the cross-fade

One hard-coded view isn't an island. We need several views, only one visible at a time, and the
others **freed from memory**. For now keep a small local list in `Island.qml`; in step 8 it moves
into the controller.

```qml
// island/Island.qml (step 6) — new properties on the Scope
  property string shownView: "bar"
  readonly property var localViews: ({
    bar:  Qt.resolvedUrl("../views/BarView.qml"),
    test: Qt.resolvedUrl("../views/TestView.qml"),
  })
```

The surface now remembers **which item is current** and takes its size from it:

```qml
// inside `surface` — replaces the two contentW/contentH lines
      property Item currentItem: null
      property real contentW: currentItem?.implicitWidth  ?? 0      // fixed in step 7
      property real contentH: currentItem?.implicitHeight ?? 0
      TapHandler { onTapped: island.shownView = island.shownView === "bar" ? "test" : "bar" }  // test only
```

And the clipped area gets one `Loader` per view:

```qml
      Item {
        anchors.fill: parent
        clip: true

        Repeater {
          model: Object.keys(island.localViews)
          delegate: Loader {
            id: slot
            required property string modelData
            readonly property bool isCurrent: modelData === island.shownView

            active: isCurrent || opacity > 0          // alive while shown OR fading out
            asynchronous: true
            source: island.localViews[modelData]

            anchors.top: parent.top
            anchors.topMargin: Config.island.padV
            anchors.horizontalCenter: parent.horizontalCenter

            opacity: isCurrent && status === Loader.Ready ? 1 : 0
            visible: opacity > 0
            enabled: isCurrent
            Behavior on opacity { NumberAnimation {
              duration: slot.isCurrent ? Config.motion.fadeIn : Config.motion.fadeOut } }

            function publish() { if (isCurrent && status === Loader.Ready) surface.currentItem = item }
            onStatusChanged: publish()
            onIsCurrentChanged: publish()
          }
        }
      }
```

This small delegate does a lot. Read it line by line:

- **`active: isCurrent || opacity > 0`.** When you switch away, `isCurrent` goes false, but the
  opacity `Behavior` is still fading out, so the Loader stays active. When opacity reaches 0,
  `active` becomes false and the view's objects are **destroyed**. Watch the log:
  `TestView destroyed` appears right after the fade. `visible: false` alone would keep everything
  in memory forever.
- **`opacity: isCurrent && status === Loader.Ready ? 1 : 0`.** The incoming view only fades in
  once it actually exists. With `asynchronous: true` that can take a frame or two.
- **Two durations.** Fade in slower (`fadeIn`, 220 ms) than out (`fadeOut`, 120 ms). The outgoing
  view is mostly gone before the incoming one is readable, so you never see two views fighting.
- **`visible: opacity > 0` + `enabled: isCurrent`.** Invisible slots cost nothing to paint, and
  the fading-out view can't be clicked.
- **`publish()` only when Ready.** If we pointed `currentItem` at the Loader's item before it was
  ready, it would be `null`, the target would collapse to the minimum, and then grow again a frame
  later. Publishing on `Ready` means the morph starts toward the **real** size.

Why one Loader per view instead of one Loader whose `source` changes? With a single Loader, the
old view is destroyed the instant `source` changes, so you can't fade it out. With a Loader per
view, the old and new views coexist for the length of the fade. Inactive Loaders hold no item and
cost almost nothing (decision **D4**).

---

### 13.8 Step 7 — holding the size with `Binding … RestoreNone`

There is still a bug. To see it clearly, make TestView slow to build, temporarily:

```qml
// views/TestView.qml — TEMPORARY, to simulate a heavy view
  Repeater { model: 3000; Item {} }
```

Now add a second slow view, `TestView2.qml` (a copy, 300 × 200), to `localViews`, and switch test
→ test2. Watch carefully: the island **collapses to the minimum pill, then grows** to test2.

Why: test fades out in 120 ms and its Loader deactivates, so `TestView` is destroyed. A QML
`Item` property that points to a destroyed object becomes `null`. `surface.currentItem` is now
`null`, `contentW` falls back to `0`, the target clamps to `minW`, and the island starts shrinking.
Only when test2 is `Ready` does `publish()` set a new item and the island grows again.

What we want: **keep the last real size, as plain numbers, until the next view is ready.** That
is exactly what `Binding` with `restoreMode: Binding.RestoreNone` does:

```qml
// inside `surface` — replaces the contentW/contentH lines from step 6
      property Item currentItem: null
      property real contentW: Config.island.minW - 2 * Config.island.padH         // initial value
      property real contentH: Config.island.collapsedH - 2 * Config.island.padV

      Binding on contentW {
        when: surface.currentItem !== null
        value: surface.currentItem?.implicitWidth ?? 0
        restoreMode: Binding.RestoreNone
      }
      Binding on contentH {
        when: surface.currentItem !== null
        value: surface.currentItem?.implicitHeight ?? 0
        restoreMode: Binding.RestoreNone
      }
```

- While `currentItem` is alive, the `Binding` is active and `contentW` tracks the view's implicit
  width live (so a growing Wi-Fi list still animates the island).
- When `currentItem` becomes `null`, `when` goes false. A `Binding`'s default restore mode
  (`RestoreBindingOrValue`) would put back the **initial** value, the min pill, which is exactly
  the collapse we're trying to avoid. `RestoreNone` means "leave the property alone": it keeps
  the last number.
- When the new view is Ready, `publish()` sets `currentItem`, `when` goes true again, and the
  island morphs straight from the old size to the new one.

Switch test → test2 again. One smooth morph. Remove the 3000-item Repeater and `TestView2`.

You will use the same "hold the last value" trick again in chapter 14, twice.

---

### 13.9 Step 8 — `IslandController`: registry, state, `PersistentProperties`

So far the state (`shownView`) lives in `Island.qml`, one copy per screen, and it resets on every
hot reload. We want:

- **One** global source of truth that IPC, views and every screen can see (decision **D3**).
- A **registry** so that adding a view means one file + one entry (decision **D4**).
- State that survives **hot reload**, so the island stays open on the view you're editing.

Create the singleton. This is the file you will edit every time you add a view:

```qml
// island/IslandController.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Hyprland

Singleton {
  id: root
  function init() {}                      // called from shell.qml so the singleton exists early

  // ════════ VIEW REGISTRY: add a view = add one entry ════════
  readonly property string defaultView: "bar"
  readonly property var views: ({
    bar:  { source: Qt.resolvedUrl("../views/BarView.qml"),
            kind: "bar", async: false, resident: true },
    test: { source: Qt.resolvedUrl("../views/TestView.qml"), keyboard: "exclusive" },
  })
  readonly property var defaults: ({ kind: "panel", keyboard: "none", async: true,
                                     keepAliveMs: 0, resident: false, timeoutMs: 1500 })
  readonly property var ids: Object.keys(views)
  function has(id)           { return views[id] !== undefined }
  function get(id)           { return Object.assign({}, defaults, views[id] ?? views[defaultView]) }
  function homePage(id)      { return get(id).pages?.[0] ?? "" }
  function hasPage(id, page) { return (get(id).pages ?? []).includes(page) }

  // ════════ STATE (survives hot reload, not restart) ════════
  PersistentProperties {
    id: s
    reloadableId: "islandController"
    property string view: "bar"
    property string page: ""
    property string screen: ""
    property string returnView: ""
    property string returnPage: ""
  }
  readonly property string view:   s.view
  readonly property string page:   s.page
  readonly property string screen: s.screen
  readonly property bool   expanded: s.view !== defaultView
  readonly property var    entry:  get(s.view)

  function focusedScreen() { return Hyprland.focusedMonitor?.name ?? Quickshell.screens[0]?.name ?? "" }

  // ════════ COMMANDS: return "ok" or an error string (for IPC) ════════
  function open(view) { return openPage(view, homePage(view)) }
  function openPage(view, page) {
    if (!has(view)) return `unknown view: ${view}`
    if (page && !hasPage(view, page)) return `unknown page: ${view}/${page}`
    if (get(view).kind === "transient") return showTransient(view)
    transientTimer.stop()
    s.screen = focusedScreen(); s.view = view; s.page = page || homePage(view)
    return "ok"
  }
  function toggle(view) { return (s.view === view && s.screen === focusedScreen()) ? close() : open(view) }
  function close() {
    transientTimer.stop()
    s.view = defaultView; s.page = ""; s.returnView = ""; s.returnPage = ""
    return "ok"
  }
  function back() {
    const home = homePage(s.view)
    if (s.page && s.page !== home) { s.page = home; return "ok" }
    return close()
  }
  function navigate(page) {
    if (!hasPage(s.view, page)) return `unknown page: ${page}`
    s.page = page; return "ok"
  }
  // showTransient + transientTimer + the OSD trigger: chapter 14, §14.11
  function showTransient(view) { return "ok" }      // stub for now
  Timer { id: transientTimer }
  function status() { return JSON.stringify({ view: s.view, page: s.page, screen: s.screen }) }
}
```

Design points to notice:

- **The registry is plain data.** Each entry lists only what differs from `defaults`, and `get()`
  merges them with `Object.assign`, so callers can always read `entry.keepAliveMs` without
  `?? 0` everywhere. `get()` also falls back to the default view for unknown ids, so `Island.qml`
  never sees `undefined`.
- **`PersistentProperties` holds the raw state**, and the singleton re-exposes it as `readonly`
  properties. Views read `IslandController.view` but can't assign it. Every write goes through
  a command function, so there is one place to `console.log` when routing misbehaves.
- **Commands return strings.** That's for IPC (step 9): `qs ipc call` prints what you return, so
  `unknown view: foo` shows up in your terminal.
- `Qt.resolvedUrl` resolves **relative to this file** (`island/`), hence `../views/…`.

Make sure the singleton exists at startup (singletons are created on first reference):

```qml
// shell.qml (step 8)
import Quickshell
import qs.island

ShellRoot {
  Variants { model: Quickshell.screens; delegate: Island {} }
  Component.onCompleted: IslandController.init()
}
```

Now rewire `Island.qml`. Delete `shownView` and `localViews` and the test `TapHandler`, and derive
everything from the controller:

```qml
// island/Island.qml (step 8) — Scope properties
  readonly property bool   ownsExpanded: IslandController.screen === modelData.name
  readonly property string shownView:    ownsExpanded ? IslandController.view : IslandController.defaultView
  readonly property var    entry:        IslandController.get(shownView)
  readonly property bool   expanded:     shownView !== IslandController.defaultView
```

The Repeater now iterates the registry, and each slot reads its own entry:

```qml
        Repeater {
          model: IslandController.ids
          delegate: Loader {
            id: slot
            required property string modelData
            readonly property var  entry: IslandController.get(modelData)
            readonly property bool isCurrent: modelData === island.shownView

            active: isCurrent || opacity > 0 || warm.running || entry.resident
            asynchronous: entry.async
            source: entry.source
            // … anchors, opacity, visible, enabled, Behavior: unchanged …

            function publish() { if (isCurrent && status === Loader.Ready) surface.currentItem = item }
            onStatusChanged: publish()
            onIsCurrentChanged: { publish(); if (!isCurrent && entry.keepAliveMs > 0) warm.restart() }
            Timer { id: warm; interval: slot.entry.keepAliveMs }
          }
        }
```

Three new memory knobs, all read from the registry:

| Field | Effect in the Loader |
|---|---|
| `resident: true` | never unloaded (only `bar`, which is on screen most of the time) |
| `keepAliveMs` | stays loaded that long after closing, so a quick reopen is instant |
| `async: false` | loads synchronously: no one-frame delay for tiny views like the bar and OSD |

Clicking the pill to toggle is gone. Drive it from a `MouseArea` in `BarView` (this one stays; in
chapter 14 it opens the control panel instead):

```qml
// views/BarView.qml — add inside the root Item, BEHIND the row
  MouseArea { anchors.fill: row; onClicked: IslandController.open("test") }
```

(`import qs.island` at the top.) Click the clock: the island morphs to the test view. Now save any
file. The island **stays open** after the hot reload, because `PersistentProperties` handed the
state to the new generation. A full restart (`qs kill -c island`) starts collapsed again.

---

### 13.10 Step 9 — IPC, click-outside and Escape

#### The `island` IPC target

One target with generic functions (decision **D7**), so adding views never touches IPC:

```qml
// Ipc.qml
import Quickshell
import Quickshell.Io
import qs.island

Scope {
  IpcHandler {
    target: "island"
    function open(view: string): string                   { return IslandController.open(view) }
    function openPage(view: string, page: string): string  { return IslandController.openPage(view, page) }
    function toggle(view: string): string                  { return IslandController.toggle(view) }
    function close(): string                               { return IslandController.close() }
    function back(): string                                { return IslandController.back() }
    function status(): string                              { return IslandController.status() }
    function list(): string {
      return JSON.stringify(Object.fromEntries(IslandController.ids.map(id =>
        [id, { kind: IslandController.get(id).kind, pages: IslandController.get(id).pages ?? [] }])))
    }
  }
}
```

Add `Ipc {}` to `shell.qml`. Every argument and return value **must** be typed. An untyped
function is not registered (Quickshell logs an error). Try it:

```sh
qs -c island ipc show
qs -c island ipc call island open test       # → ok
qs -c island ipc call island open nope       # → unknown view: nope
qs -c island ipc call island status          # → {"view":"test","page":"","screen":"DP-1"}
qs -c island ipc call island close
```

#### Click outside to close

```qml
// island/Island.qml (step 9) — inside `win`; add `import Quickshell.Hyprland`
    HyprlandFocusGrab {
      windows: [win]
      active: island.expanded && island.entry.kind === "panel"
      onCleared: IslandController.close()
    }
```

While active, Hyprland sends any click **outside** the listed windows to the grab, which ends
it and emits `cleared`. Notes:

- Only `panel` views grab. The bar never does, and a transient OSD must not steal clicks.
- The first outside click only clears the grab. It is **not** passed to the app. That's
  standard behaviour for popups.
- Clicks in the masked-out, transparent part of the window go to the app below, so they count as
  "outside" and close the panel, which is what you want. // VERIFY on your setup
- Setting `active: false` yourself (for example when the view switches to a transient OSD) just
  drops the grab. In the v0.3.2 source it does **not** emit `cleared`, so `close()` isn't called
  by accident. Only the compositor ending the grab emits it.

#### Keyboard focus and Escape

A layer surface only gets keys if it asks for them. Take the focus mode from the registry:

```qml
    WlrLayershell.keyboardFocus: !island.expanded ? WlrKeyboardFocus.None
        : island.entry.keyboard === "exclusive" ? WlrKeyboardFocus.Exclusive
        : island.entry.keyboard === "ondemand"  ? WlrKeyboardFocus.OnDemand
        : WlrKeyboardFocus.None

    Shortcut { sequence: "Escape"; enabled: island.expanded; onActivated: IslandController.back() }
```

The collapsed bar never takes focus (you'd lose typing in your editor). The test view is
`exclusive`, so Escape works right after an IPC open. Chapter 14 §14.10 covers the trade-offs
between the three modes.

Escape calls `back()`, not `close()`. With no pages, `back()` closes. With pages, it first goes
home. That's chapter 14.

---

### 13.11 Step 10 — multiple monitors

Most of the work is already done:

- `Variants { model: Quickshell.screens }` creates one `Island` per monitor and destroys it when
  a monitor is unplugged.
- Every Island reads the **same** controller. Only the one whose `modelData.name` equals
  `IslandController.screen` shows the expanded view (`ownsExpanded`). Every other screen shows
  `bar`.
- `openPage` stores `focusedScreen()`, the Hyprland-focused monitor, so a keybind opens the panel
  **where you are**.

Test it with two monitors:

1. Focus monitor A, run `qs -c island ipc call island open test`. Only A expands.
2. Focus monitor B, run the same `toggle test`. `toggle` compares `s.screen` with the focused
   screen, so B **opens** (moving the view to B) instead of closing A.
3. `close` collapses whichever one is open.

Two subtleties:

- `BarView` is loaded once per screen. Anything per-monitor in it (workspace dots, chapter 9)
  must find its own screen, e.g. `QsWindow.window?.screen?.name`, never `Hyprland.focusedMonitor`.
- The exclusion strip and the window both set `screen: island.modelData`. If you forget it on
  one of them, both windows of every Island land on the same monitor.

If you later want each monitor to have its own independent state, `REFERENCE.md` §2 describes the
`perScreen` upgrade. Don't build it until you need it.

---

### 13.12 Mapping to the task list

| Task | Step |
|---|---|
| T1.1 fixed window, namespace | 1 |
| T1.2 exclusion strip | 2 |
| T1.3 mask + hitBox + debug | 3 |
| T1.4 surface morph, tuning | 4 |
| T1.5 hitBox union + settle | 4b |
| T1.6 controller + registry | 8 |
| T1.7 Loader repeater, Ready-gated size, RestoreNone | 5–7 |
| T1.8 IPC | 9 |
| T1.9 focus grab, keyboard, Esc | 9 |
| T1.10 two monitors | 10 |
| T1.11 test view destroyed after close | 6 (watch the log) |

Compare your file with `plan/01-island-core.md` §3. It should match block for block.

---

### Try it

1. **Slow motion.** Multiply every `Config.motion` duration by 5 and watch one open/close with
   `debug` on. Point out, out loud, the moment the hitBox stops being the union. Then restore the
   durations.
2. **Prove the memory rule.** Open and close the test view 10 times. Count `TestView created` and
   `TestView destroyed` in the log. They must match. Then set `keepAliveMs: 3000` on the test
   entry, close, and reopen within 3 s: no new `created` line.
3. **Live size.** Give TestView a `TapHandler` that adds 40 to its `implicitHeight`. Each tap
   should animate the island taller until it hits `Config.island.maxH`, then content gets clipped.
4. **Spring version.** Swap to `SpringAnimation`, measure how long it takes to settle (log
   timestamps in `onWidthChanged` until it stops), and set `settle.interval` from what you measured.
5. **Hot reload test.** Open `test` with IPC, edit `TestView.qml`'s text, save. The island should
   stay open and show the new text.
6. **(Stretch) Unplug fallback.** If the monitor named in `IslandController.screen` disappears,
   nothing shows the expanded view. Make the controller `close()` when `s.screen` isn't in
   `Quickshell.screens` anymore (TASKS T6.2). // VERIFY: test with `hyprctl keyword monitor <name>,disable`

---

### Common mistakes

❌ Animating the window: `implicitWidth: surface.width` on the `PanelWindow`.
✅ The window is fixed at max size. Only the `surface` `Item` animates.

❌ `visible: island.expanded` on the window to hide it.
✅ Never toggle a `PanelWindow`'s `visible`. Hiding destroys its Wayland surface. Collapse by
switching the view to `bar`.

❌ `mask: Region { item: surface }` with `surface` nested inside other items, or a hitBox that can
be 0 × 0 at startup.
✅ A dedicated `hitBox` that is a **direct child of the window**, always sized from
`surface.targetWidth/Height + pad`.

❌ `exclusiveZone: Config.island.collapsedH` on the island window.
✅ `exclusionMode: ExclusionMode.Ignore` on the island, and a separate 1-px strip with
`mask: Region {}` that reserves the space.

❌ A view root with `anchors.fill: parent` or `width: parent.width`.
✅ The view root sets `implicitWidth/implicitHeight` from its own layout. Size flows up only.

❌ `active: isCurrent` on the view Loaders.
✅ `active: isCurrent || opacity > 0 || …`. Otherwise the outgoing view vanishes instantly
instead of fading.

❌ `visible: isCurrent` alone, to "save memory".
✅ `active` frees memory, `visible` only skips painting.

❌ `contentW: currentItem?.implicitWidth ?? 0` (plain binding).
✅ `Binding on contentW { when: currentItem !== null; …; restoreMode: Binding.RestoreNone }`, so
the size holds while the next view loads.

❌ Views assigning `IslandController.view = "test"`.
✅ Views call `IslandController.open("test")`. State is `readonly`; commands write it.

❌ `function open(view) { … }` in an `IpcHandler`.
✅ `function open(view: string): string { … }`. Untyped functions are not registered.

---

### Check yourself

1. Why is the island window always 608 × 544 px, even when it shows a 180 × 36 pill?
2. What two problems would `exclusiveZone` on the island window cause, and how does the strip
   avoid both?
3. Why must `hitBox` be a direct child of the window?
4. What happens to clicks during a **shrink** animation if the hitBox simply equals the target?
5. Why is the content pinned top-center at its final size and clipped, instead of filling the
   surface?
6. A view's Loader has `active: isCurrent`. What do you see when you switch away from it?
7. Explain, step by step, why the island collapsed to a pill between two slow views before step 7.
8. What would `restoreMode: Binding.RestoreBindingOrValue` do in the size `Binding`?
9. Why do the controller's commands return strings?
10. Two monitors: the panel is open on A, and you run `toggle controlPanel` while focused on B.
    What happens, and which line of code decides it?

<details>
<summary>Answers</summary>

1. Resizing a layer surface every frame blank-frames on Hyprland, and hiding it destroys the
   surface (D1). The window is as big as the largest view plus shadow padding. The pill is just
   an animated `Item` inside it, and the rest of the window is transparent and masked out.
2. It would reserve either the whole 544-px window or (with the expanded size) re-tile the apps
   every time the island opens. The strip is a separate 1-px window that reserves exactly
   `collapsedH + topMargin`, and the island uses `ExclusionMode.Ignore` so expansion overlays apps.
3. `Region { item }` only tracks the item's own geometry, not its parents' movement. As a direct
   child of the window, its `x/y` are window coordinates and every change is noticed.
4. The hitBox snaps to the small target immediately, so clicks on the still-visible, shrinking
   part of the surface fall through to the app below. The union (old ∪ new until `settle` fires)
   fixes that.
5. So text never reflows mid-morph. The shape animates and reveals more or less of a view that
   already has its final layout (rule 6).
6. The old view disappears instantly (its Loader deactivates at once, destroying the item), so
   there is no fade-out. Only the incoming view fades in.
7. The outgoing view faded out (120 ms) and its Loader deactivated, destroying the item. The
   `currentItem` property became `null`, the plain `contentW` binding fell back to 0, and the
   target clamped to the minimum. When the async incoming view became Ready, `publish()` set a
   new `currentItem` and the island grew again.
8. When `currentItem` became `null`, it would restore the initial value of `contentW` (the min pill
   size), giving the same collapse-then-grow bug. `RestoreNone` keeps the last value.
9. IPC prints the return value, so `qs ipc call` can report `ok` or a useful error such as
   `unknown page: controlPanel/foo`. It also makes them easy to test.
10. B opens the panel and A collapses. `toggle` only closes when `s.view === view &&
    s.screen === focusedScreen()`. The screen differs, so it calls `open()`, which sets
    `s.screen` to B, and A's `ownsExpanded` becomes false.

</details>


---

## Chapter 14 — Control panel, routing & IPC

### Goals

In chapter 13 the island learned to morph between whole **views**. Now we give one view, the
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

- Chapter 13 finished: `Island.qml`, `IslandController` (registry + `PersistentProperties`),
  `Ipc.qml` with the `island` target, focus grab and Escape.
- Chapter 5 (`ListView`, `ScriptModel`, inline `component`), chapter 7 (`Binding`), chapter 10
  (`AudioService`, `OsdView`), chapter 12 (`Quickshell.Networking`, `Quickshell.Bluetooth`).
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
chapter 13 `test` entry can go):

```qml
// island/IslandController.qml — inside `views`
    controlPanel: { source: Qt.resolvedUrl("../views/ControlPanel.qml"),
                    keyboard: "exclusive", pages: ["home", "wifi", "bluetooth"], keepAliveMs: 10000 },
```

You already wrote `navigate`, `back`, `homePage` and `hasPage` in chapter 13. Look at them again:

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
page otherwise. That's the same "hold the last value" trick as the island size in chapter 13:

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
you ever make pages asynchronous. Same bug as chapter 13 §13.8, same fix:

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
`implicitHeight` → island `surface.contentH` (chapter 13 `Binding`) → `targetHeight` → `Behavior`.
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
the panel**. §14.11 shows how the controller ignores volume changes while a panel is open.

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
the keep-alive tail from §14.4), so its lifecycle handlers are the on/off switch. There's no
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
  `keyboard: "exclusive"`, so it works immediately (§14.10).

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
one of three modes for the island window (chapter 13, step 9):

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

In chapter 13 `showTransient` was a stub. Here is the real version, plus the OSD trigger. Both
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
- **`close()` and `openPage()` call `transientTimer.stop()`**, which you wrote in chapter 13. If you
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

1. **Build the power page** with the recipe in §14.12: lock, suspend, reboot, power off, each an
   `IconButton` that runs a `Process` (chapter 8). Bind `SUPER+Escape` to `openPage controlPanel power`.
2. **Break the freeze.** Comment out the `Binding on page` and use `IslandController.page` directly.
   Close from the Wi-Fi page in slow motion and watch home flash. Restore it.
3. **Break ScriptModel.** Replace the `ScriptModel` with the plain sorted array, start typing a
   password near a busy access point, and see what happens when the list re-sorts.
4. **Count refs.** Add a `console.log` to `requestScan`/`releaseScan`. Navigate home → wifi →
   home → wifi → close. Does the count end at 0? When exactly (think about `keepAliveMs`)?
5. **A second transient.** Add a brightness OSD (chapter 11) as a second transient view and trigger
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

## Chapter 15 — Capture, wallpaper, debugging & performance

### Goals

By the end of this chapter you can:

- open full-screen **Overlay** windows on every monitor only while you need them, and make sure
  they're destroyed afterwards;
- freeze the screen with `ScreencopyView { live: false }` and draw a region selection on top;
- convert a selection from window coordinates to **global compositor coordinates**;
- take pixel-exact screenshots with **grim** and copy them with **wl-copy**;
- record the screen with a **detached** recorder that survives hot reload (`setsid` + pid +
  `kill -INT`);
- annotate a screenshot with `Shape`/`ShapePath` and export it at **native resolution** with
  `grabToImage`;
- draw a wallpaper on the **Background** layer and cross-fade between two `Image`s at low
  memory cost;
- debug a misbehaving shell (logs, `hyprctl layers`, IPC) and check that memory goes back down.

Mini-result: `Print` → frozen dimmed screen → drag → annotate → Ctrl+C. `Super+Shift+R`
records. `qs -c island ipc call wallpaper next` cross-fades the wallpaper.

### Prerequisites

- Chapters 6 (layers, `LazyLoader`, `Variants`), 7 (singletons, `PersistentProperties`),
  8 (`Process`, `FileView`/`JsonAdapter`, `IpcHandler`) and 13 (the island, which this chapter
  stays **independent** of).
- Packages: `grim`, `wl-clipboard`, and `gpu-screen-recorder` (or `wf-recorder`). See
  `island-shell/docs/DEV-SETUP.md §1`.
- Reference: `island-shell/docs/plan/04-capture.md` and `plan/05-wallpaper.md`.

---

### 15.1 Overlay windows that exist only while used

Capture and wallpaper are **separate subsystems** (DECISIONS D6). They have their own
singletons (`Capture`, `Wallpaper`), their own windows and their own IPC targets, and they never
import `qs.island`. If you break the island while editing, screenshots still work.

Recap of the four layer-shell layers, bottom to top:

| Layer | Used here for |
|---|---|
| `WlrLayer.Background` | the wallpaper |
| `WlrLayer.Bottom` | (desktop widgets) |
| `WlrLayer.Top` | the island |
| `WlrLayer.Overlay` | region selector, annotator: above everything, even fullscreen apps |

An overlay that covers the screen needs four settings. They are the same every time, so learn
them as a set:

```qml
import QtQuick
import Quickshell
import Quickshell.Wayland

PanelWindow {
  anchors { top: true; bottom: true; left: true; right: true }   // full screen
  exclusionMode: ExclusionMode.Ignore                            // don't push or get pushed by bars
  color: "transparent"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.namespace: "capture-select"                      // shows in `hyprctl layers`
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive        // Esc works immediately
}
```

**Lifetime.** Don't create these windows at startup and toggle `visible`. A hidden
`PanelWindow` still exists, and hiding it destroys and recreates its Wayland surface each time.
Instead, wrap them in a `LazyLoader` driven by state:

```qml
// capture/CaptureWindows.qml (skeleton)
import QtQuick
import Quickshell

Scope {
  LazyLoader {
    active: Capture.phase === "selecting"          // windows exist only in this phase
    component: Variants {
      model: Quickshell.screens                    // one overlay per monitor
      delegate: RegionSelector {}
    }
  }
}
```

Use `active`, not `activeAsync`. A `LazyLoader` that wraps a `Variants` loads synchronously
anyway (verified in the source), so the async flag would only mislead you.

Optional Hyprland polish: layer surfaces can get open/close animations, and a fading overlay
might still be on screen when you take the screenshot. Turn animations off for your
namespaces:

```ini
# hyprland.conf
layerrule = noanim, capture-select      # VERIFY: layerrule syntax differs between Hyprland versions
layerrule = noanim, capture-annotate
```

---

### 15.2 The `Capture` singleton: a small state machine

Every capture feature is a phase:

```
idle ──screenshot(region)/record(region)──▶ selecting ──selected──▶ capturing ──▶ annotating ──▶ idle
  │                                            │ Esc                     └─quick (copied)──────────▶ idle
  ├──screenshot(screen|window)──▶ capturing    └──────────────────────────────────────────────────▶ idle
  └──record(screen)──▶ recording ──stop (SIGINT) / process gone──▶ idle
```

One string property, `phase`, decides which windows exist (through `LazyLoader.active`) and
whether a new request is allowed:

```qml
// capture/Capture.qml (state + entry points; full file in plan/04)
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland

Singleton {
  id: root
  property string phase: "idle"      // idle | selecting | capturing | annotating | recording
  property string action: ""         // screenshot | record
  property bool   annotate: true
  property string lastFile: ""
  readonly property bool recording: phase === "recording"
  readonly property string shotDir: `${Quickshell.env("HOME")}/Pictures/Screenshots`
  readonly property string vidDir:  `${Quickshell.env("HOME")}/Videos/Recordings`
  function stamp() { return Qt.formatDateTime(new Date(), "yyyy-MM-dd_HH-mm-ss") }

  function screenshot(mode, withAnnotate) {
    if (phase !== "idle") return `busy: ${phase}`          // one thing at a time
    action = "screenshot"; annotate = withAnnotate
    if (mode === "region") { phase = "selecting"; return "ok" }
    if (mode === "screen") return grab(["-o", Hyprland.focusedMonitor?.name ?? ""])
    if (mode === "window") { activeWin.running = true; return "ok" }
    return `unknown mode: ${mode}`
  }
  function cancel() { if (phase === "selecting") phase = "idle"; return "ok" }
  function finish() { phase = "idle"; return "ok" }
  // grab(), selected(), record(), stop() follow in 15.4–15.6
}
```

The `busy` guard turns many possible bugs into one clear answer. Pressing `Print` while
recording, or `Super+Shift+R` while selecting, simply returns `busy: …` over IPC.

The IPC target is a thin wrapper (every argument and return type annotated, Ch 8):

```qml
// in Ipc.qml
IpcHandler {
  target: "capture"
  function screenshot(mode: string): string      { return Capture.screenshot(mode, true) }
  function screenshotQuick(mode: string): string { return Capture.screenshot(mode, false) }
  function record(mode: string): string          { return Capture.record(mode) }
  function stop(): string                        { return Capture.stop() }
  function cancel(): string                      { return Capture.cancel() }
  function status(): string {
    return JSON.stringify({ phase: Capture.phase, recording: Capture.recording, elapsed: Capture.elapsed })
  }
}
```

```ini
# hyprland.conf
bind = , Print,        exec, qs -c island ipc call capture screenshot region
bind = SHIFT, Print,   exec, qs -c island ipc call capture screenshotQuick screen
bind = ALT, Print,     exec, qs -c island ipc call capture screenshot window
bind = SUPER SHIFT, R, exec, qs -c island ipc call capture record region
```

---

### 15.3 Freezing the screen: `ScreencopyView { live: false }`

A region selector feels right when the screen **stops moving** while you drag. Video keeps
playing underneath, but you see a still frame. `ScreencopyView` (in `Quickshell.Wayland`)
shows a capture of a `ShellScreen` or a toplevel. Verified properties
(`src/wayland/screencopy/view.hpp`):

| Property | Meaning |
|---|---|
| `captureSource` | a `ShellScreen`, a `Toplevel`, or `null` (clears) |
| `live` | `false` (default) = one still frame; `true` = live video |
| `hasContent` (ro) | the frame has arrived; use it to avoid a black flash |
| `sourceSize` (ro) | the size of the captured image in pixels |
| `paintCursor` | include the cursor (default false) |
| `captureFrame()` | take another still (only when `live` is false) |
| signal `stopped()` | the compositor ended the stream |

```qml
// the inline RegionSelector component in capture/CaptureWindows.qml
component RegionSelector: PanelWindow {
  id: w
  required property ShellScreen modelData
  screen: modelData
  anchors { top: true; bottom: true; left: true; right: true }
  exclusionMode: ExclusionMode.Ignore
  color: "transparent"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.namespace: "capture-select"
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive

  ScreencopyView { id: frozen; anchors.fill: parent; captureSource: w.modelData; live: false }

  Item {
    anchors.fill: parent
    visible: frozen.hasContent                 // nothing until the frame is there

    // Dim everything EXCEPT the selection: four rectangles around `sel`
    Rectangle { x: 0; y: 0; width: parent.width; height: sel.y; color: "#77000000" }
    Rectangle { x: 0; y: sel.y + sel.height; width: parent.width; height: parent.height - y; color: "#77000000" }
    Rectangle { x: 0; y: sel.y; width: sel.x; height: sel.height; color: "#77000000" }
    Rectangle { x: sel.x + sel.width; y: sel.y; width: parent.width - x; height: sel.height; color: "#77000000" }
    Rectangle { id: sel; color: "transparent"; border.color: "white"; border.width: 1
                property real ox; property real oy }
    // MouseArea: 15.4
  }
  Shortcut { sequence: "Escape"; onActivated: Capture.cancel() }
}
```

Why four rectangles and not one dark layer with a "hole"? QML has no cheap way to cut a hole
out of a rectangle. Four rectangles bound to `sel` are trivial and cost nothing. Before the first
press, `sel` is 0×0 at (0,0), so the whole screen is dimmed.

> The frozen frame is **only a backdrop**. We don't save it. The file comes from grim, which
> captures at the output's native scale (DECISIONS D9).

---

### 15.4 From a drag to global coordinates

A `MouseArea` gives positions **relative to this window**. With two monitors, the right-hand
window also starts at (0,0). grim and gpu-screen-recorder expect **global, logical
compositor coordinates**, the same layout `hyprctl monitors` shows. A `ShellScreen` has `x`
and `y` (its position in that layout), so the conversion is one addition:

```
global = screen.(x, y) + selection.(x, y)          // logical pixels on both sides
```

```qml
MouseArea {
  anchors.fill: parent
  cursorShape: Qt.CrossCursor
  onPressed: e => { sel.ox = e.x; sel.oy = e.y; sel.x = e.x; sel.y = e.y; sel.width = 0; sel.height = 0 }
  onPositionChanged: e => {
    sel.x = Math.min(sel.ox, e.x); sel.y = Math.min(sel.oy, e.y)        // drag in any direction
    sel.width = Math.abs(e.x - sel.ox); sel.height = Math.abs(e.y - sel.oy)
  }
  onReleased: {
    if (sel.width < 4 || sel.height < 4) return Capture.cancel()          // a click, not a drag
    const gx = Math.round(w.modelData.x + sel.x), gy = Math.round(w.modelData.y + sel.y)
    Capture.selected(`${gx},${gy} ${Math.round(sel.width)}x${Math.round(sel.height)}`)
  }
}
```

The string `"X,Y WxH"` is grim's `-g` format (the same format `slurp` prints). For the
recorder, `selected()` converts it to gpu-screen-recorder's `WxH+X+Y`:

```qml
function selected(geom) {                        // "x,y wxh" in global logical coords
  if (action === "record") {
    const [xy, wh] = geom.split(" "); const [x, y] = xy.split(",")
    return startRecording(["-w", "region", "-region", `${wh}+${x}+${y}`])
  }
  return grab(["-g", geom])
}
```

**Mixed scales.** On a 1.5× laptop panel next to a 1× monitor, everything above stays in
*logical* pixels and stays correct. grim converts to physical pixels itself. By default it
renders at the largest output scale (`grim -s` changes that), so a region on the 1.5× panel
gives a PNG 1.5× the selection size. That is the "pixel-exact" behaviour you want. Test it
anyway (task T4.5).

---

### 15.5 Taking the shot: grim, after the overlay is gone

If grim runs while the overlay is still on screen, the dim rectangles end up in your PNG. So
the order is:

1. `phase = "capturing"`: the `LazyLoader` becomes inactive and destroys the overlay windows.
2. Wait ~150 ms so the compositor has really dropped the surfaces. `Qt.callLater` is too
   early: the windows are gone in QML, but the next frame hasn't been composited yet.
3. Run grim.

```qml
property var _grimArgs: []
function grab(args) {
  phase = "capturing"
  lastFile = `${shotDir}/${stamp()}.png`
  _grimArgs = args
  afterOverlayGone.restart()
  return "ok"
}
Timer {
  id: afterOverlayGone; interval: 150
  onTriggered: {
    // paths go in as positional args ("$1", "$@"), never spliced into the script text
    grim.command = ["sh", "-c", 'mkdir -p "$1" && shift && grim "$@"', "sh",
                    root.shotDir, ...root._grimArgs, root.lastFile]
    grim.running = true
  }
}
Process {
  id: grim
  onExited: code => {
    if (code !== 0) { root.phase = "idle"; return }
    if (root.annotate) root.phase = "annotating"        // LazyLoader opens the Annotator
    else { root.copyFile(root.lastFile); root.phase = "idle" }
  }
}

Process { id: copy }
function copyFile(f) {
  copy.command = ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", f]
  copy.running = true
}
```

Look closely at the `sh -c` line. After the script string, the next argument (`"sh"`) becomes
`$0`, `shotDir` becomes `$1`, and the rest become `$2…`. The script runs `shift` after
`mkdir`, so `"$@"` is exactly the grim arguments plus the output file. Spaces or quotes in a
path can't break anything. (Plan 04 writes this without the `shift`, so double-check your
version: without the `shift`, grim also receives the directory as an argument.) This is
PRACTICES §9 in action. Use `sh -c` only for the redirect and the `&&`.

`wl-copy` needs the redirect (`< file`) because it reads the image from stdin. `Quickshell`'s
own clipboard API is text-only.

**Window mode.** `HyprlandToplevel` has no geometry (verified), so ask Hyprland:

```qml
Process {
  id: activeWin
  command: ["hyprctl", "-j", "activewindow"]
  stdout: StdioCollector { onStreamFinished: {
    const win = JSON.parse(text)
    root.grab(["-g", `${win.at[0]},${win.at[1]} ${win.size[0]}x${win.size[1]}`])
  } }
}
```

**Screen mode** is `grim -o <output>` with `Hyprland.focusedMonitor.name`.

---

### 15.6 Recording that survives hot reload

This is the trickiest part of the chapter. The obvious version looks fine:

```qml
// ❌ looks fine, corrupts files
Process { id: rec; command: ["gpu-screen-recorder", "-w", "screen", "-o", file] }
function stop() { rec.signal(2) }        // SIGINT lets the recorder finalise the mp4
```

…until you **save a QML file while recording**. Hot reload destroys every `Process`, and the
`Process` destructor kills its child (`src/io/process.cpp`: `~Process()` calls
`this->process->kill()`, which is SIGKILL). A SIGKILLed recorder never writes the mp4 index,
so the file won't play.

The fix (DECISIONS D10):

1. Start the recorder **detached** with `setsid … &`, so it isn't our child any more.
2. Print its pid with `echo $!` and keep the pid in **`PersistentProperties`**, which survives
   reloads.
3. Stop with **`kill -INT <pid>`**. SIGINT makes gpu-screen-recorder (and wf-recorder) finish
   and write the file.
4. Check once per second that the pid is still alive (`kill -0`), so a crash or an external
   `pkill` resets the state.
5. After a reload, `Component.onCompleted` sees a pid and restores `phase = "recording"`.

```qml
PersistentProperties {
  id: rec
  reloadableId: "capture.recorder"
  property int pid: 0
  property string file: ""
}

function record(mode) {                                     // the same key toggles
  if (phase === "recording") return stop()
  if (phase !== "idle") return `busy: ${phase}`
  action = "record"
  if (mode === "region") { phase = "selecting"; return "ok" }
  if (mode === "screen") return startRecording(["-w", Hyprland.focusedMonitor?.name ?? "screen"])
  return `unknown mode: ${mode}`
}

function startRecording(targetArgs) {
  rec.file = `${vidDir}/${stamp()}.mp4`
  launcher.command = ["sh", "-c",
    'mkdir -p "$1" && shift && { setsid gpu-screen-recorder "$@" >/dev/null 2>&1 & echo $!; }', "sh",
    vidDir, ...targetArgs, "-f", "60", "-a", "default_output", "-o", rec.file]
  launcher.running = true
  phase = "recording"
  return "ok"
}
Process {
  id: launcher                                   // exits immediately; only prints the pid
  stdout: StdioCollector { onStreamFinished: rec.pid = parseInt(text) }
}

function stop() {
  if (rec.pid <= 0) { phase = "idle"; return "not recording" }
  killer.command = ["kill", "-INT", String(rec.pid)]
  killer.running = true
  return "ok"                                    // the liveness check flips phase to idle
}
Process { id: killer }

property int elapsed: 0
Timer {
  interval: 1000; repeat: true; running: rec.pid > 0
  onTriggered: { root.elapsed++; alive.running = true }
}
Process {
  id: alive
  command: ["kill", "-0", String(rec.pid)]       // exit 0 = still running
  onExited: code => { if (code !== 0) { rec.pid = 0; root.elapsed = 0; root.phase = "idle" } }
}

Component.onCompleted: if (rec.pid > 0) phase = "recording"
```

Why is `$!` the recorder's own pid? A background job in a non-interactive `sh` isn't a
process-group leader, so `setsid` calls `setsid()` and then *execs* the recorder in the same
process instead of forking. // VERIFY on your system: compare `echo $!` with
`pgrep gpu-screen-recorder`.

Notes:

- `gpu-screen-recorder` monitor capture on AMD/Intel uses a small root helper
  (`gsr-kms-server`) and asks for permission once. `-w portal` avoids that but shows a picker.
- The CPU fallback is `wf-recorder -g "X,Y WxH" -f out.mp4`, which also stops cleanly on SIGINT.
- The bar's red dot reads `Capture.recording` and nothing else (read-only, Ch 12 §12.9).

**The test that proves it works (T4.8):** start a recording, change any QML file and save,
wait, stop, then `mpv` the file. It must play from start to end.

---

### 15.7 Annotation: `Shape` strokes, exported at native resolution

After grim writes the PNG, `phase = "annotating"` loads the `Annotator` window (another
Overlay, through a second `LazyLoader`). Three ideas make it simple:

1. **Strokes are data.** Store a plain JS array of
   `{ tool, color, width, points: [{x,y}] }`. Undo and redo are just array operations. Always
   **reassign** the array (`strokes = strokes.concat([s])`), because mutating it in place doesn't
   notify bindings.
2. **One `Shape` per stroke.** A `Repeater` over `strokes` creates a `Shape` with a `ShapePath`
   for each one. Shapes are GPU-rendered and only new strokes are added. A `Canvas` would repaint
   everything on each change and is software-rendered by default.
3. **`doc` has exactly the image's aspect ratio.** The image and the strokes live in one item,
   `doc`. Export with `doc.grabToImage(callback, probe.sourceSize)`. The second argument is the
   **target size**, so the item is re-rendered at the PNG's native pixel size, not at its
   smaller on-screen size. Because `doc` has the same aspect as the image, the strokes stay where
   you drew them.

```qml
// capture/Annotator.qml
import QtQuick
import QtQuick.Shapes
import Quickshell
import Quickshell.Wayland

PanelWindow {
  id: ed
  property string file
  anchors { top: true; bottom: true; left: true; right: true }
  exclusionMode: ExclusionMode.Ignore
  color: "#cc000000"
  WlrLayershell.layer: WlrLayer.Overlay
  WlrLayershell.namespace: "capture-annotate"
  WlrLayershell.keyboardFocus: WlrKeyboardFocus.Exclusive

  // ── document model ──
  property string tool: "pen"           // pen | rect
  property color ink: "#ff3b30"
  property var strokes: []
  property var redoStack: []
  property var live: null               // stroke being drawn
  function push(s) { strokes = strokes.concat([s]); redoStack = [] }
  function undo()  { if (strokes.length)   { redoStack = redoStack.concat([strokes.at(-1)]); strokes = strokes.slice(0, -1) } }
  function redo()  { if (redoStack.length) { strokes = strokes.concat([redoStack.at(-1)]); redoStack = redoStack.slice(0, -1) } }

  // Points to draw for a stroke: a pen is its points, a rect is 5 corners
  function outline(s) {
    if (s.tool !== "rect") return s.points.map(p => Qt.point(p.x, p.y))
    const a = s.points[0], b = s.points.at(-1)
    return [Qt.point(a.x, a.y), Qt.point(b.x, a.y), Qt.point(b.x, b.y), Qt.point(a.x, b.y), Qt.point(a.x, a.y)]
  }

  Image { id: probe; source: "file://" + ed.file; cache: false; visible: false }   // native size

  Item {
    id: doc
    readonly property real k: Math.min(ed.width  * 0.85 / Math.max(1, probe.sourceSize.width),
                                       ed.height * 0.80 / Math.max(1, probe.sourceSize.height))
    width:  probe.sourceSize.width  * k
    height: probe.sourceSize.height * k
    anchors.centerIn: parent

    Image { anchors.fill: parent; source: probe.source; cache: false; fillMode: Image.Stretch }

    Repeater {                                          // committed strokes
      model: ed.strokes
      delegate: Shape {
        required property var modelData
        anchors.fill: parent
        ShapePath {
          strokeColor: modelData.color; strokeWidth: modelData.width
          fillColor: "transparent"
          capStyle: ShapePath.RoundCap; joinStyle: ShapePath.RoundJoin
          PathPolyline { path: ed.outline(modelData) }
        }
      }
    }
    Shape {                                             // the live stroke under the cursor
      anchors.fill: parent
      visible: ed.live !== null
      ShapePath {
        strokeColor: ed.ink; strokeWidth: 4; fillColor: "transparent"
        capStyle: ShapePath.RoundCap; joinStyle: ShapePath.RoundJoin
        PathPolyline { path: ed.live ? ed.outline(ed.live) : [] }
      }
    }

    MouseArea {
      anchors.fill: parent
      cursorShape: Qt.CrossCursor
      onPressed: e => ed.live = { tool: ed.tool, color: ed.ink.toString(), width: 4, points: [{ x: e.x, y: e.y }] }
      onPositionChanged: e => {
        if (!ed.live) return
        // reassign a NEW object so the binding on `path` re-runs
        const pts = ed.live.tool === "rect" ? [ed.live.points[0], { x: e.x, y: e.y }]
                                            : ed.live.points.concat([{ x: e.x, y: e.y }])
        ed.live = Object.assign({}, ed.live, { points: pts })
      }
      onReleased: { if (ed.live && ed.live.points.length > 1) ed.push(ed.live); ed.live = null }
    }
  }

  function save(copy) {
    doc.grabToImage(r => {
      r.saveToFile(ed.file)                       // overwrite grim's PNG with the annotated one
      if (copy) Capture.copyFile(ed.file)
      Capture.finish()                            // phase → idle → LazyLoader destroys this window
    }, probe.sourceSize)                          // ← native resolution
  }

  Shortcut { sequence: "P";            onActivated: ed.tool = "pen" }
  Shortcut { sequence: "R";            onActivated: ed.tool = "rect" }
  Shortcut { sequence: "Ctrl+Z";       onActivated: ed.undo() }
  Shortcut { sequence: "Ctrl+Shift+Z"; onActivated: ed.redo() }
  Shortcut { sequence: "Ctrl+C";       onActivated: ed.save(true) }
  Shortcut { sequence: "Ctrl+S";       onActivated: ed.save(false) }
  Shortcut { sequence: "Escape";       onActivated: Capture.finish() }
}
```

And the loader for it, in `CaptureWindows.qml`:

```qml
LazyLoader {
  active: Capture.phase === "annotating"
  component: Annotator { file: Capture.lastFile }
}
```

Details worth knowing:

- `cache: false` on both images. The file is overwritten on save, and a cached copy would show
  the old one next time.
- The stroke width is stored in `doc` pixels. On export, everything is scaled by `1/k`, so a
  4 px line on screen becomes about `4/k` px in the PNG, the same thickness *relative to the
  image*. Usually that's what you want.
- `PathPolyline.path` takes an array of points. Feeding it a fresh array re-renders only that
  one Shape. For very long strokes, thin out the points (skip moves under 2 px).
- Arrows: draw a line plus two short lines at the end, all in one `PathPolyline`. Text: a
  `TextInput` placed at the click position, saved in the strokes array as `{ tool: "text", … }`.
- Blur/pixelate would need `MultiEffect` or a `ShaderEffect` over part of the image. Leave it for
  later.

---

### 15.8 Wallpaper on the Background layer

The wallpaper is one `PanelWindow` per screen on `WlrLayer.Background`. It has its own
singleton for the persisted state:

```qml
// wallpaper/Wallpaper.qml
pragma Singleton
import QtQuick
import Quickshell
import Quickshell.Io

Singleton {
  id: root
  readonly property string current: store.path
  property string previous: ""

  FileView {
    path: Quickshell.statePath("wallpaper.json")
    watchChanges: true
    onFileChanged: reload()
    onAdapterUpdated: writeAdapter()
    onLoadFailed: err => { if (err === FileViewError.FileNotFound) writeAdapter() }
    JsonAdapter {
      id: store
      property string path: ""
      property string dir: `${Quickshell.env("HOME")}/Pictures/Wallpapers`
    }
  }

  function set(p) {
    if (p === store.path) return "ok"
    previous = store.path
    store.path = p                              // adapterUpdated → writeAdapter → persisted
    return "ok"
  }

  Process {
    id: ls
    command: ["find", store.dir, "-maxdepth", "1", "-type", "f",
              "(", "-iname", "*.jpg", "-o", "-iname", "*.png", "-o", "-iname", "*.webp", ")"]
    stdout: StdioCollector { onStreamFinished: {
      const list = text.trim().split("\n").filter(f => f.length > 0).sort()
      if (!list.length) return
      root.set(list[(list.indexOf(store.path) + 1) % list.length])
    } }
  }
  function next() { ls.running = true; return "ok" }
}
```

(The `find` call is a plain argv list, so no shell and no quoting is involved. The parentheses
are separate arguments.)

**The cross-fade.** Two `Image` slots, `a` and `b`. The new picture goes into the slot that
isn't showing. When it has **finished decoding** (`status === Image.Ready`), we flip which one is
on top. Both opacities have a `Behavior`, so they cross-fade. After the fade, the old slot's
`source` is cleared so its pixels are freed.

```qml
// wallpaper/WallpaperLayer.qml
import QtQuick
import Quickshell
import Quickshell.Wayland

PanelWindow {
  id: w
  required property ShellScreen modelData
  screen: modelData
  anchors { top: true; bottom: true; left: true; right: true }
  exclusionMode: ExclusionMode.Ignore
  color: "black"
  WlrLayershell.layer: WlrLayer.Background
  WlrLayershell.namespace: "wallpaper"

  property bool aOnTop: true
  property Image pending: null
  // decode at SCREEN size, not file size
  readonly property size decodeSize: Qt.size(w.width * w.devicePixelRatio, w.height * w.devicePixelRatio)

  Image {
    id: a
    anchors.fill: parent
    asynchronous: true                           // decode off the GUI thread
    cache: false                                 // don't keep old wallpapers in Qt's cache
    fillMode: Image.PreserveAspectCrop
    sourceSize: w.decodeSize
    opacity: w.aOnTop ? 1 : 0
    Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.InOutQuad } }
    onStatusChanged: if (status === Image.Ready && w.pending === a) w.flip()
  }
  Image {
    id: b
    anchors.fill: parent
    asynchronous: true; cache: false
    fillMode: Image.PreserveAspectCrop
    sourceSize: w.decodeSize
    opacity: w.aOnTop ? 0 : 1
    Behavior on opacity { NumberAnimation { duration: 600; easing.type: Easing.InOutQuad } }
    onStatusChanged: if (status === Image.Ready && w.pending === b) w.flip()
  }

  function swap(path) {
    const next = aOnTop ? b : a
    pending = next
    next.source = path ? "file://" + path : ""
    if (next.status === Image.Ready) flip()      // already decoded (rare)
  }
  function flip() { pending = null; aOnTop = !aOnTop; clearOld.restart() }
  Timer { id: clearOld; interval: 700; onTriggered: (w.aOnTop ? b : a).source = "" }

  Connections { target: Wallpaper; function onCurrentChanged() { w.swap(Wallpaper.current) } }
  Component.onCompleted: if (Wallpaper.current) a.source = "file://" + Wallpaper.current
}
```

```qml
// shell.qml (excerpt)
Variants { model: Quickshell.screens; delegate: WallpaperLayer {} }
```

```qml
// Ipc.qml
IpcHandler {
  target: "wallpaper"
  function set(path: string): string { return Wallpaper.set(path) }
  function next(): string            { return Wallpaper.next() }
  function get(): string             { return Wallpaper.current }
}
```

**Why `sourceSize` matters so much.** A decoded image takes width × height × 4 bytes. A
6000×4000 photo is **≈ 96 MB** at full size. Decoded at 2560×1440 it's **≈ 15 MB**. With two
slots on two monitors that's the difference between ~400 MB and ~60 MB. Without `sourceSize`,
Qt decodes the whole file and the GPU scales it down every frame.

Why not a tidy inline `component Slot: Image { … }` for the two near-identical images? An
inline component can't see the ids of the file around it (`w`, `a`, `b`), so it would need extra
properties passed in. For two items, repeating a few lines is simpler.

If you'd rather not own this, `hyprpaper` or `awww` (the renamed swww) can replace the whole
subsystem. The island doesn't care.

---

### 15.9 Debugging toolbox

**Logs first.** Everything starts with the log:

```bash
qs -c island                         # foreground: errors print here, every save reloads
qs log -c island -f                  # follow the log of a running (daemonized) instance
qs list                              # which instances are running
QT_LOGGING_RULES="quickshell.*=true" qs -c island     # very verbose Quickshell internals
```

QML warnings include `file:line`. The first warning after a save is usually the real one, and
the rest follow from it.

**Look at the compositor's view of your windows:**

```bash
hyprctl layers                      # every layer surface: namespace, layer, geometry
qs -c island ipc show               # every IPC target and function that got registered
qs -c island ipc call capture status
```

After a screenshot, `hyprctl layers` must **not** list `capture-select` any more. If it does,
your `LazyLoader.active` never became false.

**Prove that things unload:**

```qml
Component.onCompleted:   console.log("RegionSelector up on", modelData.name)
Component.onDestruction: console.log("RegionSelector gone")
```

**The symptom → cause table** (combines DEV-SETUP §4 with this chapter):

| Symptom | Likely cause / fix |
|---|---|
| `TypeError: Cannot read property … of null` at startup | service object not ready: use `?.` / `??` |
| Function missing from `qs ipc show` | missing type annotation on an argument or the return |
| Dim overlay appears in the screenshot | grim ran before the overlay was gone: keep the 150 ms Timer; `layerrule noanim` |
| Black flash when the selector opens | missing `visible: frozen.hasContent` |
| Region is offset on the second monitor | forgot `screen.x/y`: you sent window coordinates |
| Screenshot wrong size on a scaled monitor | you used `grabToImage` of the view; use grim |
| Esc does nothing in the selector | `keyboardFocus` isn't `Exclusive` |
| Recording mp4 won't play after editing QML | recorder was a child `Process`: detach it (15.6) |
| Bar says "recording" but nothing is | stale pid: the `kill -0` liveness Timer isn't running |
| Annotation strokes shifted in the export | `doc` aspect ≠ image aspect, or wrong `grabToImage` size |
| Annotated image shows the old picture | `cache: false` missing on the Image |
| Wallpaper fades to black first | flipped before `Image.Ready` |
| Memory grows with each wallpaper change | old slot never cleared, `cache: true`, or no `sourceSize` |
| Wi-Fi list empty | no `requestScan()`, or NetworkManager not running (Ch 12) |
| Volume always 0 | `PwObjectTracker` missing (Ch 10) |
| Clicks don't reach apps beside the island | `mask` missing or hitBox stuck large (Ch 13) |
| Island not clickable at all | mask item is 0×0 |
| Binding loop on width | a view binds to `parent.width`: use implicit sizes |

**Live debug overlay.** Keep a `Config.debug` flag (Ch 7) and draw outlines while building:

```qml
Rectangle { visible: Config.debug; anchors.fill: parent; color: "transparent"; border.color: "red" }
```

Toggle it by editing `~/.local/state/quickshell/by-shell/<id>/settings.json`. `FileView`
watches the file, so the change applies without a reload.

---

### 15.10 Performance & memory checks

Quickshell is light when you let things unload. The rules from this course, in one place:

| Rule | Where you used it |
|---|---|
| Unload, don't hide: `Loader.active` / `LazyLoader.active` | island views (Ch 13), overlays (15.1) |
| Decode images at display size: `sourceSize` | wallpaper, album art, thumbnails |
| `cache: false` for images you show once | wallpaper slots, the annotator |
| Background work only while someone looks | ref-counted scans (Ch 12), `Timer { running: … }` |
| Event-driven modules over polling `Process`es | Networking, Bluetooth, UPower, Pipewire |
| Timers that only run when needed | Mpris position, recorder liveness |
| Detached long-lived processes | recorder |

**Measure.** The question is always "does memory go back to where it started?":

```bash
# baseline
ps -o rss=,cmd= -C quickshell

# stress a subsystem, then compare
for i in $(seq 20); do qs -c island ipc call wallpaper next; sleep 1.5; done
ps -o rss=,cmd= -C quickshell

# or watch it live while toggling views
watch -n1 'ps -o rss,cmd -C quickshell'
```

Expect RSS to rise a little at first (Qt warms up caches and allocators) and then settle.
**Steady growth** over 20 cycles is a leak. Usual suspects: something kept alive by a
reference (an object stored in a singleton property), `visible: false` instead of unloading,
or images without `sourceSize`. To confirm, add `Component.onDestruction` logs to the suspect
and see whether they print.

For rendering cost, `QSG_INFO=1 qs -c island` prints which scenegraph backend is in use.
Animations that never stop (a `running: true` animation in a hidden item) keep the render loop
busy. Check that your CPU usage is ~0 % when the island is idle (`top -p $(pgrep -x quickshell)`).
// VERIFY: the process name can differ if you launch through a wrapper.

---

### 15.11 Capstone checklist

You now have every piece. The real build order, with acceptance checks, is in
**`island-shell/docs/TASKS.md`**. Work through it top to bottom and commit once per task
(`T4.8: detached recorder`). Here is where each chapter lands:

- [ ] **Phase 0 — Setup** (Ch 1, 7): deps, scaffold, qmlls, `Config` tokens, hot reload works.
- [ ] **Phase 1 — Island core** (Ch 6, 13): fixed transparent window, exclusion strip, mask +
      hitBox, morph, controller + registry, Loader repeater, IPC, focus grab, multi-monitor.
- [ ] **Phase 2 — Bar + services** (Ch 9–12): `MaterialIcon`, workspace dots, clock,
      `AudioService`, `BatteryService`, status icons, OSD, optional tray.
- [ ] **Phase 3 — Control panel** (Ch 12, 14): pages, `NetworkService` with ref-counted scans
      and `connectWithPsk`, `BluetoothService`, routing + deep links.
- [ ] **Phase 4 — Capture** (this chapter): `Capture` state + IPC, frozen per-screen overlays,
      global coordinates, grim after the overlay is gone, mixed-scale check, `Annotator` with
      native-resolution export, detached recorder with **the mid-recording save test**, red dot.
- [ ] **Phase 5 — Wallpaper** (this chapter): `Wallpaper` persistence, `WallpaperLayer` with
      `sourceSize` + cross-fade + clearing the old slot, IPC + keybind, **RSS flat after 20 `next`**.
- [ ] **Phase 6 — Polish** (this chapter): hot reload with every view open and no warnings,
      monitor hot-plug, idle RSS vs after opening each view 20×, hit targets ≥ 28 px, DECISIONS
      updated.

When something in TASKS.md doesn't behave, use the table in 15.9 first, then read the C++
header for the type involved. In Quickshell, the `///` comments in the headers *are* the docs.

---

### Try it

1. Write `Capture.qml` with only `phase`, `screenshot()`, `cancel()` and the IPC `status`. Call
   `qs -c island ipc call capture screenshot region` and check `status` says `selecting`.
2. Add `CaptureWindows.qml` with the frozen `RegionSelector`. Press Esc, then run
   `hyprctl layers | grep capture`. It should print nothing.
3. Finish `selected()` + `grab()`. Take a region shot that crosses into your second monitor (if
   you have one) and open the PNG. Is it the right area, and does it contain no dimming?
4. Add the `Annotator`. Draw a pen stroke and a rectangle, undo once, redo, Ctrl+S. Open the
   file at 100 % zoom. Do the strokes sit exactly where you drew them?
5. Add recording. Start it, **edit and save `Capture.qml` itself**, wait 5 s, stop. Play the mp4.
6. Add the wallpaper. Put 5 images in `~/Pictures/Wallpapers`, bind `next` to a key, and press
   it 20 times while watching `ps -o rss= -C quickshell`.
7. *Stretch:* show the selection size (`1280×720`) in a small label that follows `sel`.

### Common mistakes

❌ Toggling overlay visibility:
```qml
PanelWindow { visible: Capture.phase === "selecting"; WlrLayershell.layer: WlrLayer.Overlay }
```
✅ Create and destroy it:
```qml
LazyLoader { active: Capture.phase === "selecting"; component: Variants { model: Quickshell.screens; delegate: RegionSelector {} } }
```

❌ Sending window-local coordinates to grim:
```qml
Capture.selected(`${sel.x},${sel.y} ${sel.width}x${sel.height}`)
```
✅ Add the screen's position:
```qml
Capture.selected(`${Math.round(w.modelData.x + sel.x)},${Math.round(w.modelData.y + sel.y)} ${Math.round(sel.width)}x${Math.round(sel.height)}`)
```

❌ Running grim right away (`Qt.callLater(runGrim)`): the dim overlay ends up in the PNG.
✅ Destroy the overlay, wait ~150 ms with a `Timer`, then run grim.

❌ Splicing paths into a shell string:
```qml
command: ["sh", "-c", `wl-copy --type image/png < ${file}`]
```
✅ Positional arguments:
```qml
command: ["sh", "-c", 'wl-copy --type image/png < "$1"', "sh", file]
```

❌ Recording with a child `Process` and stopping with `running = false` (SIGTERM, and SIGKILL on
reload): corrupt mp4.
✅ `setsid … & echo $!`, pid in `PersistentProperties`, `kill -INT pid`.

❌ Exporting the annotation at screen size:
```qml
doc.grabToImage(r => r.saveToFile(file))                 // PNG shrinks to the on-screen size
```
✅
```qml
doc.grabToImage(r => r.saveToFile(file), probe.sourceSize)
```

❌ Mutating the strokes array in place: `strokes.push(s)` (the Repeater never updates).
✅ `strokes = strokes.concat([s])`.

❌ Wallpaper `Image` without `sourceSize` and with the default `cache: true`. Memory climbs
by tens of MB with each change.
✅ `sourceSize: Qt.size(w.width * w.devicePixelRatio, w.height * w.devicePixelRatio)`,
`cache: false`, and clear the old slot after the fade.

### Check yourself

1. Which layer does the region selector use, and which does the wallpaper use? Why
   `exclusionMode: ExclusionMode.Ignore` on both?
2. Why `LazyLoader { active: … }` rather than `visible:` for the capture overlays?
3. What does `live: false` do on a `ScreencopyView`, and why gate the UI on `hasContent`?
4. A selection starts at (100, 50) in the window on a monitor positioned at x = 1920. What
   string do you send to grim for a 300×200 selection?
5. Why does grim run 150 ms after the overlay is destroyed and not immediately?
6. What exactly goes wrong if the recorder is a normal child `Process` and you save a QML file?
7. Why is the recorder's pid stored in `PersistentProperties`, and what restores
   `phase = "recording"` after a reload?
8. Why does `doc` need the same aspect ratio as the image, and what does the second argument of
   `grabToImage` do?
9. In the wallpaper cross-fade, why wait for `Image.Ready` before flipping, and why clear the
   old slot afterwards?
10. RSS climbs ~15 MB with every `wallpaper next` and never comes down. Name three things to check.

<details>
<summary>Answers</summary>

1. Selector (and annotator): `WlrLayer.Overlay`, above everything including fullscreen apps.
   Wallpaper: `WlrLayer.Background`, below everything. `Ignore` means they neither reserve
   space nor get pushed aside by other windows' exclusive zones, so they cover the whole output.
2. A hidden `PanelWindow` still exists (and toggling visibility destroys and recreates its
   surface). `LazyLoader.active: false` really destroys the windows, so nothing is left in
   `hyprctl layers` and no memory is held.
3. It captures one still frame instead of a live stream, so the screen looks frozen.
   `hasContent` becomes true when that frame has arrived. Before that the view is empty and you'd
   see a black flash.
4. `"2020,50 300x200"`: x = 1920 + 100, y = 0 + 50 (assuming that monitor's y is 0).
5. Destroying the windows in QML doesn't mean the compositor has already presented a frame
   without them. A short delay makes sure the overlay is really gone from the screen, so it isn't
   captured.
6. Hot reload destroys the `Process`, and its destructor kills the child with SIGKILL. The
   recorder can't finalise the mp4 (no index/moov), so the file doesn't play.
7. Normal properties reset on reload, but `PersistentProperties` (with a `reloadableId`) keep
   their values. `Component.onCompleted: if (rec.pid > 0) phase = "recording"` restores the
   phase, and the `kill -0` timer keeps checking.
8. The strokes are stored in `doc` coordinates. If `doc` had a different aspect, the image would
   be stretched or letter-boxed relative to the strokes, and they'd shift in the export. The
   second argument is the target size: the item is rendered at that pixel size (the image's
   native size) instead of its on-screen size.
9. Flipping before it's decoded fades to an empty slot (black flash). Clearing the old slot's
   `source` releases its decoded pixels. Otherwise two full wallpapers stay in memory per screen.
10. `sourceSize` set to screen size? `cache: false` on the slots? Is the old slot cleared after
    the fade (`clearOld` Timer)? Also: is anything storing references to old `Image`s?

</details>

---

# Appendix A — Things to verify on your machine

These lines are marked `// VERIFY` in the chapters. Most are version or packaging details. Check each one when you reach it.

- **Ch 1:** `> works the same. // VERIFY the exact version in extra on the day you install.`
- **Ch 1:** `ls /usr/lib/qt6/bin/qmlls               # the binary usually lives here, not in $PATH   // VERIFY`
- **Ch 1:** `# .qmlls.ini -> /run/user/1000/quickshell/vfs/…/.qmlls.ini     (path varies)   // VERIFY`
- **Ch 1:** `"qt-qml.qmlls.customExePath": "/usr/lib/qt6/bin/qmlls"   // VERIFY setting name in your extension version`
- **Ch 1:** `// VERIFY the API matches your Neovim version (0.11+ uses vim.lsp.config).`
- **Ch 2:** `property list<string> names: ["a", "b"]     // typed list   // VERIFY needs Qt ≥ 6.4 for value-type lists`
- **Ch 2:** `function formatTime(d: date, h24: bool): string {     // VERIFY date as annotation; use var if qmlls complains`
- **Ch 3:** `negative z). // VERIFY negative-z-below-parent behavior`
- **Ch 4:** `react. // VERIFY exact delivery order in Qt 6.6+; the double fire itself is the documented`
- **Ch 4:** `child also has a hover-enabled MouseArea. // VERIFY whether the parent's containsMouse`
- **Ch 5:** `consistent height for stable sizing. // VERIFY estimation details for variable-height delegates`
- **Ch 6:** `# hyprland.conf — Hyprland 0.53+ rule syntax                         // VERIFY for your version`
- **Ch 7:** `file should trigger a hot reload like any other scanned config file (// VERIFY: it is added to`
- **Ch 8:** `process, which adds a little latency (// VERIFY: typically tens of milliseconds; fine for`
- **Ch 8:** `| testable from a terminal | yes, same command | no (hyprctl dispatch global learn:toggleBar // VERIFY) |`
- **Ch 9:** `list // VERIFY. If you hotplug monitors a lot, prefer the find form. Note the ?? null: Array.find returns undefined.`
- **Ch 9:** `Useful workspace selectors for the dispatcher (from the Hyprland wiki, "Dispatchers → Workspaces"; // VERIFY against your Hyprland version):`
- **Ch 9:** `dispatch(workspace ${id}, hl.dsp.focus({ workspace = "${id}" }))   // lua form: VERIFY`
- **Ch 10:** `varied between Qt versions // VERIFY on yours: drag, then press a volume key, and check that`
- **Ch 11:** `The rule looks like this. Write it yourself only if your distro's package doesn't ship one (// VERIFY`
- **Ch 11:** `brightnessctl set 50% often "just works" with no group setup (// VERIFY that your distro's`
- **Ch 11:** `and silently misses others (// VERIFY on your laptop: press the Fn key, then run brightnessctl set`
- **Ch 11:** `["stdbuf", "-oL", "udevadm", "monitor", …] (// VERIFY whether your udevadm flushes per event).`
- **Ch 11:** `The || brightnessctl … fallback keeps the keys working if the shell isn't running (// VERIFY`
- **Ch 11:** `hyprctl hyprsunset identity            # off   (// VERIFY subcommand on your hyprsunset version)`
- **Ch 12:** `journalctl -u NetworkManager -f          # Wi-Fi: scan requests should stop when the page closes  # VERIFY log wording`
- **Ch 12:** `onWheel: w => slot.modelData.scroll(w.angleDelta.y / 120, false)   // VERIFY delta units apps expect`
- **Ch 13:** `"outside" and close the panel, which is what you want. // VERIFY on your setup`
- **Ch 13:** `Quickshell.screens anymore (TASKS T6.2). // VERIFY: test with hyprctl keyword monitor <name>,disable`
- **Ch 14:** `while it holds exclusive focus. // VERIFY on your Hyprland version`
- **Ch 15:** `layerrule = noanim, capture-select      # VERIFY: layerrule syntax differs between Hyprland versions`
- **Ch 15:** `process instead of forking. // VERIFY on your system: compare echo $! with`
- **Ch 15:** `// VERIFY: the process name can differ if you launch through a wrapper.`


# Appendix B — Where to go next

- Your project docs: `island-shell/docs/PLAN.md` → `ARCHITECTURE.md` → `TASKS.md` (start at T1.4, the morph).
- Quickshell source (the API docs are generated from its `///` comments): https://github.com/quickshell-mirror/quickshell
- Qt 6 QML reference: https://doc.qt.io/qt-6/qmlreference.html and Qt Quick types: https://doc.qt.io/qt-6/qtquick-qmlmodule.html
- Real configs worth reading: caelestia-dots/shell (drawers, masks, services), AvengeMedia/DankMaterialShell (dynamic island, brightness backend), end-4/dots-hyprland (global states, region selector).
