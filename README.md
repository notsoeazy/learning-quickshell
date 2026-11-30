# Learning Quickshell

Start with the [lesson plan and chapter links](LESSON-PLAN.md), or read the [complete course](QUICKSHELL-COURSE.md).

## Chapter progress

Track your progress by editing the checkboxes below (`[ ]` to `[x]`). The website is read-only and does not save progress.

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

The site is plain HTML, CSS, and JavaScript. There is no Python application, build step, CDN, or production package installation.
It fetches the actual Markdown files, rather than storing chapter content in JavaScript or generated HTML.

Open this folder with VS Code Live Server, or use a basic static HTTP server:

```sh
npx --yes http-server . -a 127.0.0.1 -p 8000 -c-1
```

Open **http://127.0.0.1:8000**. Stop the server with `Ctrl+C`.
The command uses Node.js/npm to run a preview server; neither is required by GitHub Pages or the hosted reader.
Use an HTTP server rather than double-clicking `index.html`, because browsers restrict fetching Markdown through `file://`.
All rendering libraries are bundled under `web/vendor/`, so the running reader makes no CDN requests.

## Publish on GitHub Pages

This checkout already has `main` and the remote `git@github.com:notsoeazy/learning-quickshell.git` configured.
To publish these files to that repository:

```sh
git status
git add .
git commit -m "Create static Markdown course reader"
git push origin main
```

Then, on GitHub:

1. Open **notsoeazy/learning-quickshell → Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main**, folder **/ (root)**, and click **Save**.
4. Wait for the Pages deployment to succeed. Check the **Actions** tab for its status.
5. Open **https://notsoeazy.github.io/learning-quickshell/**.

Keep `index.html`, `.nojekyll`, `web/`, `chapters/`, `LESSON-PLAN.md`, `QUICKSHELL-COURSE.md`, and `README.md` in the repository root layout shown here.
The `.nojekyll` file tells Pages to serve these files without Jekyll processing. The reader works under a repository subpath without configuration.
There is no custom GitHub Actions workflow to maintain.

For a different GitHub repository, push the same files there and enable Pages from its publishing branch and root folder.
Its URL will be `https://USERNAME.github.io/REPOSITORY/`.
