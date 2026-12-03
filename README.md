# Daily Prophet

One place for daily todos, reminders, chores, shopping lists, nested projects, goals,
recipes, journal, habit tracking and cycle tracking.

## Phase 1 — website (now): `web/`

Plain HTML/CSS/JS, no build step, no dependencies. All data is stored in the browser's
`localStorage` (key `dp.v1`).

Double-click **`serve.command`** (it opens http://localhost:4317), or run:
```sh
cd /Volumes/Work/apps/DailyProphet/web && python3 -m http.server 4317 --bind 127.0.0.1
# then open http://localhost:4317
```
Use **http://localhost:4317**. Google sign-in only works from that address (or https), not from
`index.html` opened as a file. Each address keeps its own browser data.

### Google Drive sync
Settings › **Google Drive sync** › paste your OAuth **Web application** client ID (or set it in
`web/config.js`) › **Sign in with Google**. Your Google email is the profile key: each account has its own
data in the browser (`dp.v1:<email>`) and on Drive.

- Drive: `My Drive/DailyProphet/dailyprophet-sync.json`, plus a readable Markdown/CSV copy that is
  refreshed every 6 hours or with *Write readable copy now*. The app uses the `drive.file` scope, so it
  can only see files it created itself.
- Syncs about 2 seconds after each change, when you return to the tab, and every 45 seconds.
- Merging is three-way: the last synced copy, this device, and Drive, compared item by item. Edits from
  different devices are kept, deletions carry over, and if two devices change the same field the device
  that is syncing wins.
- Locked journal entries stay encrypted on Drive. The passcode syncs, so it's the same on every device.
- One-time Google Cloud setup: enable the Drive API. On the OAuth consent screen, add the `drive.file`
  scope and add yourself as a test user. On the Web client, add `http://localhost:4317` under
  **Authorized JavaScript origins**.
- Browser sign-in lasts about an hour. After that the ☁︎ badge shows **Reconnect**, and one click
  reconnects without asking again.

**What's in it**
- **Today**: what's due across all lists, the day's schedule, your habits grouped by tag, a
  quote of the day, a passage from your books, a button to write today's journal, and
  quick-add in plain English: `remind me daily to take prenatals at 9am`,
  `remind me every weekday at 7:30 to bathe`, `diapers to baby`, `dentist tomorrow at 3pm`,
  `call mom in 30 min`. ⌘K jumps to quick-add.
- **Lists** are grouped into categories you can collapse, reorder, rename or add to: Tasks,
  Shopping (Groceries, Home, Relatives, Baby, From India), Work projects, Growth projects,
  Chores and Fitness & health. In **Chores**, each list is a frequency (Daily, Weekly, Biweekly,
  Monthly, Quarterly, 6-monthly, Annually). Its items repeat on that schedule and come back
  after you tick them off. Projects nest to any depth. Each item can have a due date and time,
  a reminder, a repeat, a priority, a quantity, tags and notes.
- **Rollover**: unfinished tasks move to today each morning. The original start and due dates
  and a push count are kept, and every push is logged. Use ⏭ to push something to a later date.
  Parent and goal target dates stretch to cover their tasks, and the original target is kept.
- **Goals**: progress, start date, target date (with the original), push count and next tasks.
- **Habits**: your 15 habits from the sheet, grouped by a tag you set (Nutrition,
  Supplements, Exercise and so on; each group collapses), as checkmarks, number targets (water ≥ 8,
  protein ≥ 90, calories ≤ 1500) or a text note (exercise). Completion stats for 7d, 30d,
  this month or a custom range, with streaks, perfect days and a tracker grid laid out like
  `tracker.csv`.
- **Reminders**: each habit reminds you once, at its time. Ticking it off cancels that day's
  reminder. It only reminds you again if you press Snooze (15 min, 1 h or 3 h). Reminders only
  arrive while a tab is open, so keep one pinned.
- **Journal** (mood, tags, Markdown). You can lock entries with a 4-digit passcode, set or
  changed in Settings. Locked entries are encrypted (AES-GCM) in storage and in exports. The
  journal locks again after 5 minutes idle. If you forget the passcode, locked entries can't
  be recovered.
- **Library**: quotes, plus the books you've read, are reading or want to read, with ratings,
  notes and saved passages. Today shows a quote and a passage each day (↻ for another).
- **Recipes** (for baby or adults, with links, lists or
  tables, and 🛒 to send the ingredients to Groceries), **Cycle** (period log, averages, next
  period and fertile-window estimate).
- **Google Calendar** (no sign-in yet): 📆 on any dated item opens Google Calendar with the
  event pre-filled. Import an `.ics` export to bring events into Appointments.
- **Export**: Settings → *Export DailyProphet folder (.zip)* gives the exact Markdown/CSV
  layout in `docs/SPEC.md`, ready to drop into Google Drive. There's also a JSON backup and restore.
- **Theme**: *System* (default) follows your device's light/dark setting. *By time* goes dark
  in the evening (default 7 pm to 7 am, adjustable in Settings). *Light* and *Dark* are fixed.
  The ◐ button cycles through them.

## Android app: `android/`
A native shell around the same web app, with native Google sign-in for Drive, real notifications
with Done/Snooze, and file import/export. See `android/README.md` for building it in Android Studio.

## Phase 2 — planned
Native SwiftUI apps (iOS/macOS, and Android via Skip) plus a Phoenix/Ash backend on Cloud Run
that stores the same files in Google Drive and syncs Google Calendar both ways.
See `docs/SPEC.md`.
