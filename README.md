# Rememberly – Birthday & Event Reminder
*Never Forget a Special Moment.*

A frontend-only reminder app (HTML, CSS, vanilla JS). No backend, no accounts, no passwords.

## Run with VS Code Live Server
1. Install the **Live Server** extension (Ritwick Dey) in VS Code.
2. Open the `Rememberly` folder (File → Open Folder).
3. Right-click `index.html` → **Open with Live Server**.
4. The app opens at `http://127.0.0.1:5500`. Notifications and the service worker need `http://localhost` / `127.0.0.1` or HTTPS — opening the file directly (`file://`) will not work for them.

## Features
Dashboard · Add/Edit/Delete events · Search, filter, sort · Monthly calendar · Live countdowns · Browser reminders (same day, 1 day, 7 days, custom) · Light/dark/system theme · Date formats · JSON export/import · Clear data · Installable PWA (offline cache). Sample events load on first run.

## Privacy
Everything is stored in this browser's `localStorage` on this device. Clearing site data removes it — use **Settings → Export JSON** for backups.

## Notification limits
Reminders fire while Rememberly is open (tab or installed app) and when you reopen it. Browsers do not run a plain site in the background after it is fully closed; that requires a push service and server, which this app intentionally avoids. iOS requires adding the app to the Home Screen first.

## Test checklist
1. Add a birthday and an anniversary (Add Event). 2. Edit one (My Events → Edit). 3. Delete one. 4. Refresh — data persists. 5. Search by name. 6. Filter by category. 7. Move through months in Calendar; click a date. 8. Check Countdown against the dates. 9. Export, clear data, then import the file. 10. Toggle theme (header or Settings). 11. Resize the window below 900px for the mobile layout.
Leap-day check: "Leo's Birthday" (29 Feb 2000) shows on 28 Feb in non-leap years.

## Files
`index.html` · `style.css` · `script.js` · `manifest.json` · `service-worker.js` · `assets/`
# Rememberly
# Rememberly
