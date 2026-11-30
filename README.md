# Learning Quickshell

[Open the course website](https://notsoeazy.github.io/learning-quickshell/)

Start with the [lesson plan and chapter links](LESSON-PLAN.md), or read the [complete course](QUICKSHELL-COURSE.md).

## Chapter progress

Track your progress by editing the checkboxes below (`[ ]` to `[x]`).  
  
> The website is read-only and does not save progress.

- [ ] [Chapter 1 — Setup & your first shell](chapters/Chapter-01-Setup-and-your-first-shell.md)
- [ ] [Chapter 2 — The QML language](chapters/Chapter-02-The-QML-language.md)
- [ ] [Chapter 3 — Visual items & layout](chapters/Chapter-03-Visual-items-and-layout.md)
- [ ] [Chapter 4 — Interaction & animation](chapters/Chapter-04-Interaction-and-animation.md)
- [ ] [Chapter 5 — Components, models & loaders](chapters/Chapter-05-Components-models-and-loaders.md)
- [ ] [Chapter 6 — Windows on Wayland](chapters/Chapter-06-Windows-on-Wayland.md)
- [ ] [Chapter 7 — Project structure, singletons & state](chapters/Chapter-07-Project-structure-singletons-and-state.md)
- [ ] [Chapter 8 — Processes, files, time & IPC](chapters/Chapter-08-Processes-files-time-and-IPC.md)
- [ ] [Chapter 9 — The Hyprland service](chapters/Chapter-09-The-Hyprland-service.md)
- [ ] [Chapter 10 — The Audio service](chapters/Chapter-10-The-Audio-service.md)
- [ ] [Chapter 11 — The Brightness service](chapters/Chapter-11-The-Brightness-service.md)
- [ ] [Chapter 12 — Other services: battery, Wi-Fi, Bluetooth, media, tray, notifications](chapters/Chapter-12-Other-services-battery-Wi-Fi-Bluetooth-media-tray-notifications.md)
- [ ] [Chapter 13 — The morphing island](chapters/Chapter-13-The-morphing-island.md)
- [ ] [Chapter 14 — Control panel, routing & IPC](chapters/Chapter-14-Control-panel-routing-and-IPC.md)
- [ ] [Chapter 15 — Capture, wallpaper, debugging & performance](chapters/Chapter-15-Capture-wallpaper-debugging-and-performance.md)

## Study log

Use the checklist above for chapter completion. Add a row here for each study session;
record what you covered, any questions or blockers, and what to try next. A dash means no notes were recorded.

| Date | Chapter | Notes / questions | Next session |
| --- | --- | --- | --- |
| 2026-11-26 | [Chapter 1 — Setup & your first shell](chapters/Chapter-01-Setup-and-your-first-shell.md) | — | — |

## Run the static wiki locally

The site is plain HTML, CSS, and JavaScript. It just fetches the actual Markdown files so changes are reflected.

> Use an HTTP server rather than double-clicking `index.html`

Open this folder with VS Code Live Server, or use a basic static HTTP server:

```sh
npx --yes http-server . -a 127.0.0.1 -p 8000 -c-1
```

Open **http://127.0.0.1:8000**. Stop the server with `Ctrl+C`.

## Make it your own

1. [Fork this repository](https://github.com/notsoeazy/learning-quickshell/fork) into your GitHub account.
2. Clone your fork, replacing `YOUR_USERNAME` with your GitHub username:

   ```sh
   git clone https://github.com/YOUR_USERNAME/learning-quickshell.git
   cd learning-quickshell
   ```

3. Reset the chapter checkboxes and study log in this README, then use them to track your learning.
4. Edit the Markdown in `chapters/` with your notes, examples, and exercises. Update `LESSON-PLAN.md` when adding or renaming chapters; it supplies the website's chapter list.

Your fork is your own learning notebook. You can edit files directly on GitHub or locally using the preview instructions above.
If you host your fork on GitHub Pages, replace the website link at the top of this README with your own URL.

## Additional resources

- [Quickshell documentation](https://quickshell.org/docs/) — guides and API reference.
- [Qt 6 QML reference](https://doc.qt.io/qt-6/qmlreference.html) — QML syntax and language concepts.
- [Qt Quick reference](https://doc.qt.io/qt-6/qtquick-qmlmodule.html) — visual types, layouts, input, and animation.

Use the documentation matching your installed Quickshell and Qt versions.
