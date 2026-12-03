# Daily Prophet — Specs & Requirements

The specs and requirements Daily Prophet was built to. The app replaces a mix of OneNote, Google
Keep, Google Calendar and Mac Notes with one place for daily tasks, reminders, chores, lists,
goals, habits, journaling, recipes, reading and cycle tracking.

| | |
|---|---|
| Website | `web/`: plain HTML, CSS and JavaScript. No build step, no dependencies. |
| Live site | https://ankita89s.github.io/dailyprophet/ (GitHub Pages, published from `web/` by `.github/workflows/pages.yml`) |
| Local | `serve.command` → http://localhost:4317 |
| Android | `android/`: Kotlin shell around the same web app (see §15) |
| Storage | Browser `localStorage`, synced to **Google Drive** (§13). The Google email is the profile key. |
| Older plan | `docs/SPEC.md` is the original SwiftUI + Phoenix/Ash backend design. It is only partly current. Where it disagrees with this file, this file wins. |

---

## 1. Product requirements (as requested)

1. One place to manage, day to day: today's tasks, appointments, reminders, chores, shopping lists
   (home, relatives, baby, from India, groceries), project to-do lists with **unlimited nested
   sub-lists**, personal learning goals and health goals.
2. **Google Calendar**: read events and add items to it. Google Calendar is the only calendar
   needed.
3. **Recipes** for babies and adults, written as links, tables or simple lists.
4. **Daily journaling**, with an optional **4-digit passcode lock** that can be changed in Settings.
5. **Goal tracking**: progress, tasks and reminders. Unfinished tasks move to the future and
   timelines update, but the **original start date (and original due date) is always kept**.
6. **Daily habit tracking** for this list, with reminders at chosen times, a checkmark per day,
   and completion stats over any date range:
   bathe · work · exercise 60 min · prebiotics · soaked nuts · prenatals · yogurt · creatine ·
   collagen · omega-3 · Fe/Ca · water (8 cups) · protein (90 g) · calories (1500) · exercise (what).
7. Reminders must be hassle-free: tell it what to remind and when, **remind once**, and
   **never re-remind unless asked to snooze**.
8. **Period tracking.**
9. Data kept in **simple Markdown or tabular CSV** form, on **Google Drive**, in the user's personal
   Google Cloud project `lyrical-amulet-516518-n8`.
10. **Light and dark themes**, automatic, with an override (a global requirement for every HTML page).
11. Later iterations added:
    - Journal shown on Today only as a button, never the entry itself.
    - **List categories** (Shopping, Tasks, Work projects, Growth projects, Chores, Fitness &
      health), collapsible and each with its own colour.
    - A **Chores** category whose lists are frequencies (daily, weekly, biweekly, monthly,
      quarterly, 6-monthly, annually), with **anchor days**.
    - **Quotes and books** (a Library): a quote of the day and a passage of the day on Today.
    - **Idiom of the day** with an example sentence.
    - **Habit groups** by tag. On Today they are colour bands, not collapsible.
    - Bulk paste for quotes, with **fuzzy de-duplication**.
    - **Goodreads** import.
    - **Google Keep** import.
    - **Bulk add** into any list from plain text, Markdown or rich text, keeping nesting.
    - **Sync across devices** through Google Drive, keyed by email.
    - An **Android app**.
12. Native iOS and macOS apps were skipped: without a paid developer account, installed iOS apps
    expire after 7 days. The website and the Android app cover these devices instead.

---

## 2. Architecture

- **Single-page app**: `web/index.html`, `web/styles.css`, `web/app.js`, `web/config.js`.
  - Hash routes: `#/today`, `#/lists`, `#/list/<id>`, `#/goals`, `#/habits`, `#/journal[/<date>]`,
    `#/library[/quotes|idioms|books]`, `#/book/<id>`, `#/recipes`, `#/recipe/<id>`, `#/periods`,
    `#/settings`.
  - Rendering re-renders the current view from state with template strings. One set of delegated
    listeners handles `click`, `submit`, `change`, `input` and `paste`, keyed by `data-act`,
    `data-form` and `data-input`.
  - Assets use cache-busting query strings (`?v=N`), and the number is bumped on every change.
    Settings → Sync details shows the version.
- **State**: one JSON object `S`, saved to `localStorage` after every mutation.
  - The key is `dp.v1`, or `dp.v1:<email>` once signed in to Google.
  - `migrate()` upgrades older data in place and never drops items.
  - Data is at `version: 2`: v1→v2 split the single Chores list into frequency lists and stripped
    the "Shopping –" prefixes.
- **Device-local keys** (not synced):
  - `dp.theme`, `dp.themeDark`, `dp.themeLight`
  - `dp.profile` (signed-in email)
  - `dp.gtoken` (access token, scope and expiry)
  - `dp.gclient` (OAuth client ID override)
  - `dp.base:<email>` (last synced copy)
  - `dp.mirror:<email>` (time of the last readable-copy write)
  - `dp.last.quote`, `dp.last.idiom` (last picks)
- **Multi-tab**: the `storage` event reloads state in other tabs.
- **No server.** Google APIs are called from the browser with the user's own access token.

---

## 3. Data model (`S`)

```text
version, lists[], categories[], habits[], tracker{}, journal{}, recipes[], periods[],
quotes[], idioms[], books[], rolloverLog[], choreLog[], reminders{fired{}, snoozes[]}, settings{}
```

**List** `{ id, title, kind, category, freq?, icon, sort, archived, created, keepId?, keepNotes?, items[] }`
- `kind`: `today | appointments | chores | grocery | shopping | project | learning_goal | health_goal | custom`
- `freq` is set on chore-frequency lists. Every item added to such a list repeats on that schedule.

**Item** (nests to any depth through `children`)
`{ id, title, done, done_at, notes, due, time, start, ostart, odue, rolled, remind, repeat, anchor, anchorDay, prio, qty, tags[], cal, keepId?, collapsed, children[] }`
- `start` / `ostart`: start date and *original* start date. `ostart` is set once and never changed.
- `due` / `odue`: due date and *original* due date. `odue` is set on the first push and never changed.
- `rolled`: how many times the item was pushed forward.
- `repeat`: `daily | weekdays | weekly | every-14-days | monthly | every-3-months | every-6-months | yearly | every-N-days|weeks|months`
- `anchor`: the date the repeat series is aligned to.
- `anchorDay`: day of month, 1–31, where 31 means the last day. Used for month-based repeats.
- `remind`: a one-off reminder, `YYYY-MM-DDTHH:MM`.
- `cal`: id of a linked calendar event (from `.ics` import).

**Category** `{ id, name, icon, color (1–6), chores?, sort, collapsed }`
- Defaults: Tasks, Shopping, Work projects, Growth projects, Chores (`chores: true`), Fitness & health.

**Habit** `{ id, name, tag, kind, target, unit, remind_at, days, enabled, sort, created }`
- `kind`: `check | count_min | count_max | text`
- `days`: `daily`, or something like `mon,wed,fri`
- Done rules:
  - check: value `1`
  - count_min: value ≥ target
  - count_max: 0 < value ≤ target
  - text: non-empty
- Starter set and groups:

| id | name | kind | target | group |
|---|---|---|---|---|
| bathe | Bathe | check | | Self-care |
| work | Work | check | | Work |
| exercise_60 | Exercise 60 min | check | | Exercise |
| exercise | Exercise (what) | text | | Exercise |
| prebiotics, soaked_nuts, yogurt | … | check | | Nutrition |
| water | Water | count_min | 8 cups | Nutrition |
| protein | Protein | count_min | 90 g | Nutrition |
| calories | Calories | count_max | 1500 kcal | Nutrition |
| prenatals, creatine, collagen, omega3, fe_ca | … | check | | Supplements |

**Tracker** `{ "YYYY-MM-DD": { habitId: value } }`. Exported in the same wide layout as the
original sheet: one row per date, one column per habit.

**Journal** `{ "YYYY-MM-DD": { mood (1–5), tags[], body, locked?, enc?{iv,ct} } }`

**Recipe** `{ id, title, audience (baby|adult), age, servings, prep_minutes, tags[], links[], body (Markdown), updated_at }`

**Period** `{ id, start_date, end_date, flow, symptoms[], notes }`

**Quote** `{ id, text, author, source, fav, added }` · **Idiom** `{ id, idiom, meaning, example, added }`

**Book** `{ id, title, author, status (reading|read|want), started, finished, rating, notes, passages[{id,text,page}], goodreadsId?, isbn?, pages?, year?, tags[] }`

**Settings**
`{ rollover, lastRollover, calendarId, starterQuotes, starterIdioms, habitCollapsed{}, lockNewEntries, journalPin{salt,check}, goodreadsImported }`

---

## 4. Today (landing page)

- Header: the date, a count of things to do and of habits done, and a **📓 Write/Edit today's
  journal** button. The journal text itself is never shown on Today.
- **Quick add** in plain English (⌘K focuses it):
  - `remind me daily to take prenatals at 9am` sets or creates a habit reminder.
  - `remind me every weekday at 7:30 to bathe` and `every mon and wed` set the habit's days.
  - `diapers to baby`, `milk to groceries`, `X #listname` add to the list matched by name.
  - `dentist tomorrow at 3pm`, `on friday`, `on 2026-12-20` add a dated item to the Today list.
  - `call mom in 30 min` adds a one-off reminder.
- **Schedule**: due items that have a time. **To do**: due or overdue items from every list, plus
  undated items in Today lists. **Done today**. **Next 7 days**: upcoming timed items and appointments.
- **⏭ Push all to tomorrow.** Each item has actions: push ⏭, set repeat day 🔁, add to Google
  Calendar 📆, edit ✎, delete 🗑.
- Each item shows the list it came from as a chip, tinted in that list's category colour.
- **💬 Quote of the day**, **🗣️ Idiom of the day** (idiom, meaning, example) and
  **📖 From your books** (a saved passage). Each has ↻ to show another.
- **✅ Habits**: grouped by tag in **colour-banded groups with small titles**, not collapsible,
  each with a done count.
- **🌸 Cycle** summary when periods have been logged.

### Rotation rules
- **Quote and idiom**: picked with a seed from the date plus the time to the minute (FNV-1a hash
  with extra mixing). A new one each time you land on Today, stable within a minute, and never the
  same one twice in a row (the last pick is remembered).
- **Passage**: seeded by the date, so one per day. ↻ cycles through.
- **Content**: 14 starter quotes and 60 built-in idioms, each with a meaning and an example. Both
  can be switched off in Library, so only your own are used.

---

## 5. Lists

- **Categories** are collapsible sections, each with its own colour, and can be reordered (↑↓),
  renamed, re-iconed, recoloured, deleted (their lists move to another category) or added.
  **Collapse all / Expand all.**
- **Category colours**: six fixed hues with separate light and dark values. The colour is stored on
  the category, so it stays when the category is reordered. It shows on the category name, as a
  stripe on list cards, as a tint on list chips and on the back button of list pages.
- **List cards** show open and done counts and a progress bar. Chore lists show how many chores
  are due today, or the next date.
- **List page**:
  - Add item, with a quantity field on shopping lists and a due-date field elsewhere.
  - **📋 Bulk add** (§6) and **✎ Edit**: name, category, type, repeat-every-item, icon, archive.
  - **↺ Reuse** unchecks everything on a shopping list. **Clear done.**
  - Items nest without limit. Each can be collapsed, has a sub-item progress chip, and has inline
    add-sub-item.
- **Item editing**:
  - Title, due date and time, start date (the original is shown), repeat, and when it repeats
    (anchor picker, §7).
  - "Also apply to sub-items", reminder, priority, quantity, tags, notes, and move to another list.
  - Read-only history: original start, original due, times pushed, done time.
- **Archive and restore**; deleting forever asks first.

---

## 6. Bulk add (any list) and the text converter

Paste or type anything list-like. A **live preview** shows the converted tree before anything is added.

- **Bullets**: `- * + • ▪ ◦ – —`, `1.` `1)` `a)` `(1)`.
- **Tick-boxes**: `[ ]` `[x]` `☐` `☑` `✓` `✔`. `~~struck~~` lines come in as done.
- **Nesting**: indentation (spaces or tabs) makes sub-items, to any depth.
- **Headings**:
  - Markdown `#`…`######` nest by level, so `## Kitchen` under `# Home` becomes Home → Kitchen → items.
  - `Section:` and `**Section**` lines group the lines under them, until a blank line or the next heading.
- **Markdown tables**: the header row is skipped and each row becomes `cell — cell`.
  Blockquotes are unwrapped and code fences skipped.
- **Comma lists** split into items: on shopping lists on any line, elsewhere only when the whole
  paste is one line with at least 3 parts.
- **Quantities** (on by default for shopping lists): `Milk x2`, `2 x bread`, `Eggs (12)`,
  `Rice 5kg`, `3 lbs apples`, `Paneer 200 g`, `Toor dal - 1 kg`. Each becomes a title plus a qty.
- **Dates and times** (on by default for task lists): `today`, `tonight`, `tomorrow`,
  `by/on/next <weekday>`, `Dec 18`, `18 Dec`, `12/15` (month first), `2026-12-20`, `at 3pm`,
  `at 15:30`, `noon`.
- **Priority**: a leading `!` or `‼`, or a trailing `!!` or `(urgent)`, sets high priority.
- **Placement and duplicates**: add at the top or under any item. Duplicates (same title at the
  same level) are skipped. On shopping lists a ticked-off duplicate is put back on the list instead.
  Chore lists apply their frequency and one anchor to every pasted item.
- **Rich paste**, on by default: pasted HTML is converted to indented Markdown first, keeping
  nesting, tick-boxes, headings, links, bold and strike-through. It handles:
  - **Google Docs**: `aria-level`, lists nested directly inside lists, `lst-kix` classes.
  - **Apple Notes**, **Notion**, and **Word/OneNote** (`mso-list levelN`).
  - Web pages and tables.

---

## 7. Repeating tasks, chores and anchors

- **Chores category**: lists named Daily, Weekly, Biweekly, Monthly, Quarterly, 6-monthly and
  Annually, sorted by frequency.
- Adding a chore asks **"When does it happen?"** with a picker shaped by the frequency. Anchors are
  chosen **within the current week, month or year**, and repeats continue from there:

| Frequency | Picker | Anchor |
|---|---|---|
| Weekly | weekday (Mon–Sun) | that weekday in **this** week (Mon–Sun) |
| Biweekly / every N weeks | weekday + "This week / Next week / In N weeks" | that weekday in the chosen week |
| Monthly | day of month 1st…30th + **Last day** | that day **this** month |
| Quarterly / 6-monthly | day + starting month from the last N months | that day in the chosen month of the current cycle |
| Annually | month + day | that date **this** year |
| Every N days | start date | the date |
| Daily / weekdays | — | none needed |

- If this period's anchor has already passed, the first due date is the next occurrence. The
  summary line says so, for example "this week's was Mon, Nov 30 · next on Mon, Dec 7".
- **Next occurrence** is always aligned to the anchor, whenever the chore is ticked off: weekdays
  stay fixed, and month days stay fixed. "Last day" means each month's last day. Feb 29 falls on
  Feb 28 in other years, and the 31st falls on Feb 28, then Mar 31.
- **Setting the day**:
  - 🔁 on any repeating item, with **Apply to all sub-items** (or to that item only).
  - **🔁 Set day for all** on a chore list.
  - Edit item → "When it repeats" (+ apply to sub-items).
  - New sub-items inherit their parent chore's repeat and anchor.
- **Ticking off a repeating item** logs it to `choreLog` and moves `due` to the next occurrence.
  The item stays unchecked.

---

## 8. Rollover, pushing and goal timelines

- **Automatic rollover**, once per day: on load or when the date changes, every undone item with
  `due < today` moves to today. If unset, `ostart` is filled in and `odue` is set to the old due
  date. `rolled++`, and a row goes into `rolloverLog` (`reason: auto`). Repeating items move to
  today without counting as pushed. Rollover can be turned off in Settings.
- **Manual push** ⏭: tomorrow, in 2 days, next Monday, in a week, in a month, or any date. It also
  moves undone sub-items due earlier. Logged with `reason: manual`. "Push all to tomorrow" works
  the same way.
- **Timelines stretch**: if a child's due date is later than its parent's, the parent's due date
  extends to match, and the original is kept in `odue`.
- **Goals** (`learning_goal` / `health_goal` lists): each top-level item is a goal, and its
  sub-items are its tasks. The Goals page shows:
  - a progress bar (done/total, counted recursively);
  - started date (original), target (current, with the original if it changed), times pushed;
  - "Day X of Y", past-target flags, and the next 4 tasks.

---

## 9. Habits

- **Day view**:
  - Go to any past day. Check habits are tiles you tap. Number habits have −/＋ steppers and an
    input. Text habits have a field.
  - Groups by tag are collapsible on this page, each with a colour dot matching Today.
- **Completion** stats for 7, 14, 30 or 90 days, this month, last month, this year or a custom range:
  - overall completion % (over scheduled days only), perfect days, number of days;
  - per-habit horizontal bars (rate, done/scheduled, current streak 🔥), grouped by tag, with
    tooltips. A day that isn't over yet doesn't break the current streak.
- **Tracker grid**: dates down the side, habits across, cells shaded done / partial / not done /
  not scheduled. Tap a cell to open that day. Laid out like `habits/tracker.csv`.
- **Manage**: name, group (tag), type, target/unit, reminder time, days of the week,
  pause/resume, reorder, delete. **⬇ tracker.csv** export.
- Charts follow the dataviz guidelines: one blue hue, thin rounded bars, a 2 px gap, hover
  tooltips, text in text colours and never the series colour, separate dark-mode values.

---

## 10. Reminders

- **Habits**: one reminder per scheduled day at `remind_at`, firing **once**.
  - Ticking the habit off (anywhere) cancels that day's reminder.
  - It never reminds again that day **unless you snooze** (15 min, 1 h or 3 h).
  - If the page was closed at reminder time and opens more than 90 minutes late, it stays quiet;
    the habit is on Today anyway.
- **Items**: a one-off reminder at `remind`.
- **On the web**: an in-page reminder card with ✓ Done / Snooze 15m / 1h / 3h / Dismiss, plus a
  system Notification when the tab is in the background and permission was granted. This only works
  while a tab is open.
- **Android**: real notifications with the app closed (§15).

---

## 11. Journal

- **Editor**: one entry per date. Move between dates, mood (5 emoji), tags, a Markdown body with
  preview, autosave, a streak counter, search, and an entry list.
- **Lock** (Settings → Journal lock):
  - A **4-digit passcode**, changeable at any time. Set, change and remove all need the current
    code; changing it re-encrypts every locked entry.
  - Per-entry **🔓 Lock entry** / 🔒 Locked, **Lock all entries**, and **Lock new entries
    automatically**.
  - Locked entries are **encrypted** with AES-GCM, using a key derived from the passcode (PBKDF2,
    SHA-256, 250 000 iterations, random salt). A check value verifies the passcode.
  - The body and tags are encrypted; the mood stays visible. Edits stay encrypted while you type.
  - Locked entries stay encrypted in exports and on Drive.
  - The journal locks again after 5 minutes idle, on reload, or with **Lock journal**.
  - A forgotten passcode means locked entries can't be recovered; the app warns about this.
  - Needs WebCrypto, so the app must be opened from localhost or https.

---

## 12. Library, recipes, cycle, calendar

- **Quotes**:
  - Add one at a time, or **📋 Paste many quotes**: blocks separated by a blank line. Quote marks
    are stripped, and a trailing `— Author[, Source]`, `- Author` or `~ Author` is read as the
    author and source.
  - Favourites ★, edit, delete, **Clear all**, and the starter quotes on/off.
  - **🧹 Remove duplicates** opens a review dialog showing each group, with ✓ keep and ✕ remove.
    The favourite (or the oldest) copy is kept, and fills in a missing author or source from the
    copies removed.
  - **Fuzzy matching**: compares letters and digits only (spacing, punctuation, quote marks, case
    and accents are ignored).
    - Allowed typos: none under 15 characters, 1 up to 40, 2 up to 100, then 3% (at most 5),
      using a banded Levenshtein distance.
    - Numbers must match exactly.
    - Paste-many uses the same matching to skip duplicates.
- **Idioms**: add your own (idiom, meaning, example) and turn the built-in set on or off.
- **Books**: Reading / Read / Want to read, with author, started and finished dates, rating ★,
  Markdown notes, saved **passages** (text + page), and a "N read in <year>" count.
  - **📗 Import from Goodreads**: the library export CSV, read with an RFC 4180 parser.
    - Shelves map to status. Rating, date read, date added, review, private notes, ISBN, page
      count, year and custom shelves (as tags) come across.
    - Re-importing updates books matched by Goodreads id or by title and author. Passages and your
      own notes are kept.
    - Each book links to Goodreads.
- **Recipes**: for baby or adults, with age, servings, prep time, tags, links and a Markdown body
  (lists and tables, with templates). Filter and search. **🛒 To groceries** adds an
  "Ingredients" list or ingredient table to the Groceries list.
- **Cycle**: log a period (start, end, flow, symptoms, notes).
  - Shows cycle day, average cycle length and period length (last 6), and the predicted next start
    (default 28 days).
  - Estimated fertile window: 18 to 12 days before the next period.
  - Cycle-length bars. Includes a medical disclaimer.
- **Google Calendar** (no Calendar API sign-in):
  - 📆 on a dated item opens Google Calendar's event template, pre-filled.
  - **Import .ics** into Appointments: handles UTC, local and all-day times, skips past and
    already-imported events, and links each item by UID.

---

## 13. Google Drive sync

- **Profile**: sign in with Google, and your **email is the profile key**. This browser's data is
  stored under `dp.v1:<email>`. The first sign-in adopts the data already in this browser.
- **Auth on the web**:
  - Google Identity Services token client. Scopes: `openid email https://www.googleapis.com/auth/drive.file`.
  - The app checks that Drive access was granted. If not, Reconnect shows the consent screen again.
  - Tokens last about an hour. In the last 5 minutes, or after expiry, the next click or keypress
    renews it; browsers only allow the sign-in popup after a gesture, and it closes by itself after
    the first approval. While paused, a banner says **Sync paused**.
- **Drive layout**, in `My Drive/DailyProphet/`:
  - `dailyprophet-sync.json` = `{ format, version, email, rev, updatedAt, device, data: S }`.
  - A **readable copy**, written at most every 6 hours or on demand, laid out as §14.
- **When it syncs**: about 2.5 seconds after each change, when you come back to the tab, when the
  connection returns, and when a 45-second check finds Drive's file version has changed.
- **Merge** (three-way: the last synced copy · this device · Drive):
  - Values changed on only one side take that side.
  - Arrays of objects with `id` merge by id, keep order, and drop deletions (unless the item was
    also edited).
  - Plain arrays merge like sets. Objects merge key by key.
  - When both sides changed the same value, **this device wins** — except when this device has
    never synced, in which case **Drive wins**.
  - Edits made while a sync is running are merged afterwards rather than lost.
- **First sign-in on a device** when Drive already has data: **Use Drive's data** or **Merge both**.
- **Tools** in Settings: **Sync now**, **Write readable copy now**, **Replace this device with
  Drive's copy**, **Sign out** (keeps the local copy).
- **Sync details** table: account, Drive file id, Drive revision and writer, this device's last
  sync and base revision, unsynced changes, app version and origin. Use it to compare devices.
- **Badge** in the sidebar: Not syncing / Syncing… / Synced / Not synced / Reconnect / Sync error.
- **Requirements**: the app must be opened from `http://localhost:4317` or https; Google sign-in
  doesn't work from a file.
- **Google Cloud setup**:
  - Enable the Drive API.
  - Consent screen: add the `drive.file` scope and a test user.
  - Web OAuth client: add these Authorized JavaScript origins:
    - `http://localhost:4317`
    - `https://ankita89s.github.io`
  - The client ID goes in Settings or `web/config.js`.

---

## 14. Export layout (Drive-readable)

**Export DailyProphet folder (.zip)** produces the same tree the readable Drive copy uses. The zip
is built in the browser and stored uncompressed.

```text
DailyProphet/
  lists/<category>/<list>.md     # front-matter + "- [ ] title <!-- dp id=… due=… start=… ostart=… odue=… rolled=… remind=… repeat=… anchor=… aday=… prio=… qty=… tags=… cal=… done_at=… -->", notes as "> " lines, 2-space nesting
  lists/_archive/…  lists/categories.csv
  recipes/<baby|adult>/<slug>.md
  journal/<YYYY>/<YYYY-MM-DD>.md   # locked: front-matter "locked: true / encrypted: iv:ct"
  habits/habits.csv  habits/tracker.csv   # tracker is wide: date,<habit ids…>
  health/periods.csv
  library/quotes.csv  library/idioms.csv  library/books/<slug>.md
  logs/rollover.csv  logs/chores.csv
  settings.csv
```

Other exports: **Backup (.json)** and **Restore backup**, which runs migrations and keeps the
profile; and **tracker.csv**.

---

## 15. Android app (`android/`)

- A Kotlin shell:
  - package `com.ankita.dailyprophet`, minSdk 26, target/compileSdk 35;
  - AGP 8.7, Kotlin 2.1, AppCompat DayNight, so the web view's dark mode follows the phone.
- `web/` is bundled as assets (`sourceSets.main.assets.srcDirs("../../web")`) and served from
  `https://appassets.androidplatform.net/assets/` with `WebViewAssetLoader`, giving a stable origin
  for storage. Outside links open in the browser.
- **`DPNative` bridge** to the web app:
  - `requestToken(interactive)`: native Google sign-in. Google blocks its sign-in pages in web
    views, so Android uses the Identity `AuthorizationClient` with the `drive.file`, `email` and
    `openid` scopes, and replies through `window.__dpNativeToken`. The web app then uses this token
    for Drive sync.
  - `scheduleReminders(json)`: the web app sends the next 7 days of reminders. Android sets exact
    alarms (`setExactAndAllowWhileIdle` when allowed) and restores them after a reboot or update.
  - Notifications: **✓ Done** (Done taps are queued and applied on resume and every 20 seconds),
    **Snooze 15m / 1h** (re-posted once), and **Log it** for number habits, which opens Habits.
    Each fires once.
  - `takeActions()`, `saveFile(name, mime, base64)` (exports go to Downloads/DailyProphet, with a
    share sheet on older Android), and a file chooser for imports.
- **Setup**: an Android OAuth client with package `com.ankita.dailyprophet` and the debug SHA-1
  `EB:34:98:16:ED:C0:A5:9B:AF:10:DE:CE:81:AA:1B:5C:74:7A:A5:E0`. Build in Android Studio
  (see `android/README.md`). **Not yet compiled or tested on a device.**

---

## 16. Look and feel

- **Themes**: **System** (follows `prefers-color-scheme`, the default), **By time** (dark from
  19:00 to 07:00, adjustable), **Light** and **Dark**.
  - The ◐ sidebar button cycles through them, and the choice is saved per device.
  - An inline script applies the theme before first paint.
  - All colours are CSS custom properties on `:root` and `[data-theme]`.
- **Layout**: a sidebar on desktop and a bottom tab bar on mobile (≤ 760 px). Cards, chips, modals
  using `<dialog>`, toasts, and a custom tooltip.
- **Accessibility**: real buttons and labels, `aria-expanded` on collapsible items, a focus ring,
  and status that never relies on colour alone (icons and text accompany colour).

---

## 17. Hosting and release

- **GitHub Pages**: repo `ankita89s/dailyprophet` (public). On a push to `main` that touches
  `web/**`, the workflow uploads `web/` and deploys it. The site is
  https://ankita89s.github.io/dailyprophet/.
- **Commits** use the repo-local identity `ankita89s <ankita89s@users.noreply.github.com>`, unsigned,
  so the work email and work GPG key are never used. Push from the user's own Terminal with
  `git push github main`, because the agent sandbox blocks github.com.
- **Local**: `serve.command` runs `python3 -m http.server 4317` and opens http://localhost:4317.
  Each address (`file://`, localhost, github.io) keeps separate browser data; sync bridges them.

---

## 18. Known limits

- Web reminders only fire while a tab is open; the Android app removes this limit.
- Web sign-in renews on your next click after it expires, not silently. In the Android app the
  native sign-in is used instead.
- When two devices change the same field, this device wins (Drive wins on a device's first sync).
  There is no per-field history.
- Google Calendar is one-way plus `.ics` import. There's no live two-way Calendar API sync yet.
- No native iOS or macOS app; the website covers them.
- The Android shell is unbuilt and untested until it's built in Android Studio.
