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
- The owner isn't reviewing code line by line: work on a branch, open a PR with a plain-English summary of
  what changed and how to test it on the iPad, and merge only when asked.
- Test with Playwright + Chromium fake camera (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`)
  against `python3 -m http.server`.
