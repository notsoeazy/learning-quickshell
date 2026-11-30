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
- No QML knowledge yet. [Chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language) explains the syntax properly. In this chapter, copy the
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
[Chapter 5](Chapter-05-Components-models-and-loaders.md#chapter-5--components-models--loaders) and [7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state).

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

Here's what each part does. [Chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language) covers the syntax in depth.

- `import QtQuick` brings in the basic visual types (`Text`, `Rectangle`, …).
  `import Quickshell` brings in Quickshell's types (`PanelWindow`, …).
- `PanelWindow { … }` creates **one object** of type `PanelWindow`. Everything between the
  braces is either a *property* (`color: …`) or a *child object* (`Text { … }`).
- `anchors { top: true; … }` is **PanelWindow's own anchors**, which attach the *window* to
  *screen edges*. They are booleans. (Items have a different `anchors`, which attaches an item to
  other items. You see it on the `Text`: `anchors.centerIn: parent`. Same word, two different
  things. [Chapter 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout) covers item anchors and [Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) covers window anchors.)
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
  flicker. Internal state (a counter you incremented, say) is reset, though. [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state) shows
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
| `Binding loop detected for property "width"` | a size that depends on itself ([Chapter 3](Chapter-03-Visual-items-and-layout.md#chapter-3--visual-items--layout)) |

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
QML. You'll use it in [Chapter 7](Chapter-07-Project-structure-singletons-and-state.md#chapter-7--project-structure-singletons--state).

---

### Try it

1. Make the hello bar 40 px tall and give it the island's surface color, `"#e6141416"`. The
   first two hex digits (`e6`) are **alpha**: QML colors are `#AARRGGBB`, not `#RRGGBBAA`.
   Save while `qs -c learn` is running. The bar may stay fully opaque. Hot reload *reused*
   the window, and a window that was created with an opaque color can't become translucent
   later. Restart `qs -c learn` and the translucency appears. The robust pattern, which the island
   uses, is `color: "transparent"` on the window plus a
   `Rectangle { anchors.fill: parent; color: "#e6141416" }` inside. [Chapter 6](Chapter-06-Windows-on-Wayland.md#chapter-6--windows-on-wayland) explains why.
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

[Lesson plan](../LESSON-PLAN.md) · [Full course](../QUICKSHELL-COURSE.md) · [Appendix A](../QUICKSHELL-COURSE.md#appendix-a--things-to-verify-on-your-machine) · [Appendix B](../QUICKSHELL-COURSE.md#appendix-b--where-to-go-next) · [Next: Chapter 2](Chapter-02-The-QML-language.md#chapter-2--the-qml-language)
