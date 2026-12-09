# Photo Booth — notes for Claude

iPad photo booth web app. Plain HTML/CSS/JS, no build step, no dependencies.
Hosted on GitHub Pages; every push to `main` deploys automatically.

## Files
- `index.html` — screens (start, countdown, review, error) and operator dialogs
- `app.js` — camera, capture, composition (canvas), IndexedDB photo storage, settings
- `styles.css` — UI; sized for iPad touch (big buttons)
- `sw.js` — network-first service worker for offline use. Bump `CACHE` when the file list changes.
- `manifest.webmanifest`, `icons/` — Add-to-Home-Screen support

## Rules
- Target: iPad Safari, including Home Screen (standalone) mode. Camera needs HTTPS.
- Bump `APP_VERSION` in `app.js` on every change (shown in Settings so the operator can confirm the update landed).
- Keep it dependency-free unless there's a strong reason.
- Release flow (the owner tests on the iPad, not by reading code):
  1. Commit changes to the `preview` branch and push. It publishes to https://ermoore32.github.io/photobooth/preview/
     (a separate test copy with its own settings and photos).
  2. Tell the owner what changed in plain English and what to try on the iPad.
  3. Only when the owner approves, fast-forward `main` to `preview` and push; that updates the live booth.
- Test with Playwright + Chromium fake camera (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`)
  against `python3 -m http.server`.
