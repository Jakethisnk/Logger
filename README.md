# Logger

A maintenance logbook for your home and your vehicles. Add a house or a car and Logger lays out the usual upkeep, shows what's due soonest, and keeps every service, cost and receipt in one history you can print when you sell.

Logger is an installable web app (PWA). One codebase runs in any browser, installs to an Android home screen, works offline, and can be wrapped for Google Play later. iPhone users can add it from Safari today.

## What it does

- **Today screen.** Whatever's overdue or coming up, as service stickers you can mark done in one tap.
- **Home.** Pick what your home has (furnace, tank water heater, sump pump, septic and so on) and your climate. Logger adds the standard upkeep for each.
- **Garage.** Add a vehicle by VIN (decoded with NHTSA's free vPIC API) or by year, make and model. Gas, hybrid, diesel and electric schedules, with shorter intervals for hard use. Mileage is estimated between updates from your yearly miles. Open safety recalls come from NHTSA.
- **Custom intervals.** Change any item's interval, or add your own by months, miles, or both (whichever comes first).
- **Logbook.** Every service with date, odometer, shop, cost, notes, and photos or PDFs of receipts, grouped by month, filterable and searchable. Logging an item resets its next due date.
- **Summaries.** A built-in written summary for every home and vehicle. With an AI endpoint connected, an AI summary of the history and notes.
- **AI receipt reading.** Snap an invoice and Logger fills in the date, shop, mileage, cost and the schedule items it covers. The free plan allows 3 scans a month.
- **History report.** A clean, printable record of all work done.
- **Backups.** Export everything (including receipt photos) to one file, and restore it on another device.
- **Free plan with ads.** All feature checks go through `src/plan.ts`, so a paid tier can be switched on later. Ad slots appear only on the Today, Home and Garage lists, never on records. Right now each slot is a placeholder.

Your data lives on the device in IndexedDB. There's no account or server yet.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173, rebuilds on save
npm run build      # static site in dist/
```

`npm run build:single` also writes `dist-single/logger.html`, the whole app in one file.

## Put it online with GitHub Pages

1. Push this repo to GitHub.
2. In the repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` builds and deploys to `https://<your-user>.github.io/<repo>/`.

## Install it

- **Android (Chrome):** open the site, then tap **Install app** (or the menu, then **Add to home screen**). It opens full screen and works offline.
- **iPhone (Safari):** tap **Share**, then **Add to Home Screen**.
- **Google Play, later:** a PWA can be packaged as a Trusted Web Activity with tools like PWABuilder or Bubblewrap. New personal Play Console accounts must run a closed test with at least 12 testers for 14 days before going live, so line up testers early.

## Turn on AI

AI needs a small server so your API key never ships in the app. `server/worker.js` is a Cloudflare Worker that forwards requests to Claude. The deploy steps are at the top of the file. Then put its URL in `public/index.html`:

```html
<meta name="logger-ai-endpoint" content="https://logger-ai.<you>.workers.dev">
```

With no endpoint set, the AI buttons stay hidden and the built-in summaries still work.

## Project layout

```
src/
  main.tsx            entry, service worker registration
  App.tsx             shell, tabs, routing (#today, #garage-<id>, ...), sheets
  store.tsx           app state, actions, autosave
  db.ts               IndexedDB storage for state and receipt files
  schedule.ts         home + vehicle templates, due-date math
  vin.ts              VIN validation, NHTSA decode and recalls
  ai.ts               AI providers, receipt reading, summaries
  plan.ts             free / paid limits
  report.ts           printable history
  screens/            Today, Home/Garage, Logbook, Settings, Onboarding
  components/         stickers, rows, sheets, forms, icons
public/               index.html, manifest, service worker, icons
server/worker.js      optional AI endpoint
```

## Not built yet

- Sign-in and sync across devices (needs a backend, e.g. Supabase or Firebase)
- Push reminders when something comes due
- Factory (OEM) maintenance schedules by VIN from a paid data provider (e.g. Vehicle Databases or DataOne)
- Real ads (AdSense on the web, AdMob in a Play Store wrapper) and the paid plan
- Buildings and apartment units

Schedules are general guidance based on common recommendations. An owner's manual, installer instructions or local code comes first.
