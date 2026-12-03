# Daily Prophet — Spec (contract between backend and apps)

One personal app replacing OneNote / Keep / Mac Notes / ad-hoc trackers:
daily todos, reminders, chores, nested project lists, shopping lists, goals with
rollover, recipes, journal, daily habit tracker, period tracker, Google Calendar
(read + write).

```
DailyProphet/
  docs/SPEC.md            ← this file (source of truth)
  docs/GOOGLE_SETUP.md    ← OAuth / Cloud Run setup
  backend/                ← Elixir 1.20 / Phoenix / Ash 3 (JSON API), deploys to Cloud Run
  app/                    ← Skip project: SwiftUI → iOS, macOS, Android
```

## 1. Architecture

```
iOS / macOS / Android app (SwiftUI, @Observable, async/await, NO Combine)
        │  HTTPS JSON, Authorization: Bearer <session token>
        ▼
Phoenix + Ash backend (Cloud Run, stateless, max-instances=1)
        │  Google OAuth (Web client) refresh token, encrypted inside the session token
        ├──► Google Drive v3  — My Drive/DailyProphet/** (markdown + csv)
        └──► Google Calendar v3
```

* **Storage of record is Google Drive** — plain Markdown and CSV files the user can
  read/edit by hand. The backend keeps only a short-lived in-memory cache (ETS).
* **Ash** models every domain resource. Persistence goes through manual actions
  into a `DailyProphet.Storage` behaviour with two adapters:
  `Storage.Drive` (prod) and `Storage.Local` (dev/test, writes to `backend/priv/dev_drive/`
  with the identical folder layout).
* **Reminders are on-device local notifications** (no push server). See §6.
* **Rollover is lazy**: `GET /api/today` (and `POST /api/rollover`) roll overdue
  unfinished items forward before answering. No cron needed.

## 2. Auth

Uses one Google OAuth **Web application** client (client id + secret live only in the backend).

1. App opens system browser / ASWebAuthenticationSession at
   `GET {BASE}/auth/google?redirect_uri=dailyprophet://auth`
   (`redirect_uri` must start with `dailyprophet://`; anything else → 400).
2. Backend redirects to Google with scopes
   `openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar`,
   `access_type=offline`, `prompt=consent`, signed `state` carrying the redirect_uri.
3. `GET {BASE}/auth/google/callback` exchanges code → refresh token, then redirects to
   `dailyprophet://auth?token=<session>&email=<email>`.
   `session` = `Plug.Crypto.encrypt(secret_key_base, "dp-session", %{rt: refresh_token, email: email})`.
4. App stores the token in Keychain (Apple) / encrypted prefs (Android) and sends
   `Authorization: Bearer <session>` on every `/api` call.
5. Backend decrypts, exchanges refresh token for an access token (cached in ETS until expiry).
   Invalid/revoked → `401 {"error":"unauthorized"}`; app returns to sign-in.

**Dev mode:** when `STORAGE=local` the token `dev` is accepted (email `dev@local`), Storage.Local is
used and calendar endpoints return a fake in-memory calendar. This lets the apps run end-to-end
with no Google credentials (`BASE=http://localhost:4000`).

## 3. Drive layout (`My Drive/DailyProphet/`)

```
DailyProphet/
  settings.csv
  lists/<slug>.md                 one file per list (todo, shopping, project, goal…)
  recipes/baby/<slug>.md
  recipes/adult/<slug>.md
  journal/2026/2026-12-02.md
  habits/habits.csv               habit definitions
  habits/tracker.csv              wide: one row per date, one column per habit
  health/periods.csv
  logs/rollover.csv               audit of every automatic/manual push
```
Slugs: lowercase, `[a-z0-9-]`, from title; collisions get `-2`, `-3`. Renaming a title does
**not** rename the file (id is the identity). All dates `YYYY-MM-DD`, times `HH:MM` 24h, in
the user's timezone from settings (default `America/Los_Angeles`). CSV is RFC 4180, UTF-8,
header row, `\n` line endings. Unknown columns / frontmatter keys must be preserved on rewrite.

### 3.1 List file `lists/<slug>.md`

```markdown
---
id: l_7f3a9c
title: Shopping – Baby
kind: shopping
icon: cart
color: pink
sort: 6
archived: false
---
# Shopping – Baby

- [ ] Diapers size 3 <!-- dp id=i_a1b2 qty=2 packs start=2026-11-28 -->
- [x] Wipes <!-- dp id=i_c3d4 done_at=2026-12-01T18:02 start=2026-11-20 -->
- [ ] Launch v2 <!-- dp id=i_e5 due=2026-12-05 start=2026-11-01 ostart=2026-11-01 odue=2026-11-20 rolled=3 prio=high -->
  > Notes are indented blockquote lines directly under the item.
  - [ ] Design <!-- dp id=i_e6 due=2026-12-03 -->
    - [ ] Wireframes <!-- dp id=i_e7 -->
      - [ ] Sub-sub-sub… (unlimited depth, 2 spaces per level)
```

Frontmatter keys: `id, title, kind, icon, color, sort, archived` plus, for goal kinds:
`goal_start, goal_original_start, goal_target, goal_original_target, goal_status (active|done|paused)`.

`kind` ∈ `today | appointments | chores | grocery | shopping | project | learning_goal | health_goal | custom`.

Item metadata comment: `<!-- dp key=value key=value -->`. Values are percent-encoded for
space, `=`, `-->`, `%`. (`qty=2%20packs`.) Keys:

| key | meaning |
|---|---|
| id | `i_` + 6+ hex chars, stable |
| due | due date |
| time | due time HH:MM (makes it an appointment-ish timed item) |
| start | start date (defaults to creation date) |
| ostart | **original** start date — set once, never changed by rollover/push |
| odue | original due date — set on first rollover/push, never changed after |
| rolled | how many times pushed forward (int) |
| remind | local datetime `YYYY-MM-DDTHH:MM` for a one-off reminder |
| repeat | `daily | weekdays | weekly | monthly | every-N-days` (chores) |
| prio | `low | med | high` |
| qty | free text quantity (shopping) |
| tags | comma-separated |
| cal | Google Calendar event id linked to this item |
| done_at | completion datetime |

Lines that don't parse as items (headings, prose) are preserved verbatim in their position.
A missing `id` on a hand-written line gets one assigned on next write.

### 3.2 Seed data (created on first sign-in if `DailyProphet/` is empty)

Lists: Today (`today`), Appointments (`appointments`), Chores (`chores`), Groceries (`grocery`),
Shopping – Home, Shopping – Relatives, Shopping – Baby, Shopping – From India (`shopping`),
Projects (`project`), Learning Goals (`learning_goal`), Health Goals (`health_goal`).

Habits (from the user's sheet):

| id | name | kind | target | unit |
|---|---|---|---|---|
| bathe | Bathe | check | | |
| work | Work | check | | |
| exercise_60 | Exercise 60 min | check | | |
| prebiotics | Prebiotics | check | | |
| soaked_nuts | Soaked nuts | check | | |
| prenatals | Prenatals | check | | |
| yogurt | Yogurt | check | | |
| creatine | Creatine | check | | |
| collagen | Collagen | check | | |
| omega3 | Omega-3 | check | | |
| fe_ca | Fe/Ca | check | | |
| water | Water | count_min | 8 | cups |
| protein | Protein | count_min | 90 | g |
| calories | Calories | count_max | 1500 | kcal |
| exercise | Exercise (what) | text | | |

### 3.3 `habits/habits.csv`
`id,name,kind,target,unit,remind_at,days,enabled,sort,created`
* kind ∈ `check | count_min | count_max | text`
* remind_at `HH:MM` or empty; days `daily` or e.g. `mon,wed,fri`; enabled `true|false`.

### 3.4 `habits/tracker.csv` (opens nicely in Google Sheets)
`date,bathe,work,exercise_60,…` — one row per date, sorted ascending. Cell values:
check → `1` / `0` / empty; count → number; text → string. New habit ⇒ new column (old rows blank).
A habit is **done** for a day when: check `1`; count_min value ≥ target; count_max 0 < value ≤ target; text non-empty.

### 3.5 Other files
* `health/periods.csv`: `id,start_date,end_date,flow,symptoms,notes` (flow `light|medium|heavy|spotting`, symptoms `;`-separated).
* `logs/rollover.csv`: `at,list_id,item_id,title,from_due,to_due,reason` (reason `auto|manual`).
* `settings.csv`: `key,value` — `timezone`, `default_calendar_id` (default `primary`), `rollover` (`true`).
* Journal `journal/YYYY/YYYY-MM-DD.md`: frontmatter `date, mood (1-5), tags (comma)`, body markdown.
* Recipe `recipes/<baby|adult>/<slug>.md`: frontmatter `id, title, audience (baby|adult), age (e.g. 6m+), servings, prep_minutes, tags, links` (links = YAML list of URLs), body = any markdown (lists, tables, links).

## 4. Rollover & goal timelines

Run by `GET /api/today?date=D` and `POST /api/rollover {date}` when setting `rollover=true`:
* For every non-archived list, every item with `done=false`, `due < D`, and no `repeat`:
  `odue ||= due`, `due = D`, `rolled += 1`, append row to `logs/rollover.csv` (`reason=auto`).
  `ostart` is set if missing (= start or due) and never modified.
* Repeating items (chores) with `due < D`: `due` advances to the next occurrence ≥ D (no `rolled` bump).
* Toggling a repeating item done: set `done_at`, advance `due` to the next occurrence, keep
  `done=false` (it reappears when next due).
* Manual push (`POST …/push {to}`): same as auto but `reason=manual`; applies recursively to undone children.
* Goal lists: after any push, if any undone item's `due > goal_target`, set
  `goal_original_target ||= goal_target`, `goal_target = max(due)`. `goal_original_start` never changes.
* Goal progress = done / total over all descendant items (recursive).

## 5. HTTP API (JSON, snake_case, `Authorization: Bearer`)

Errors: `{"error": "<code>", "message": "…"}` with 400/401/404/409/422/502.
All list/item mutations return the **full updated list** (simple for clients).

### Types
```jsonc
Item = { "id","title","done":bool,"done_at":str?,"notes":str?,"due":date?,"time":"HH:MM"?,
         "start":date?,"ostart":date?,"odue":date?,"rolled":int,"remind":"YYYY-MM-DDTHH:MM"?,
         "repeat":str?,"prio":"low|med|high"?,"qty":str?,"tags":[str],"cal":str?,"children":[Item] }
List = { "id","title","kind","icon":str?,"color":str?,"sort":int,"archived":bool,
         "goal": {"start","original_start","target","original_target","status"}?,   // goal kinds only
         "progress": {"done":int,"total":int},
         "items":[Item] }                       // omitted in index responses
ListSummary = List without "items"
Habit = { "id","name","kind","target":num?,"unit":str?,"remind_at":"HH:MM"?,"days":"daily"|str,
          "enabled":bool,"sort":int }
HabitDay = { "date", "values": { "<habit_id>": true|false|number|string|null }, "done": ["<habit_id>"] }
Recipe = { "id","title","audience":"baby|adult","age":str?,"servings":str?,"prep_minutes":int?,
           "tags":[str],"links":[str],"body":str,"updated_at":str }
Journal = { "date","mood":int?,"tags":[str],"body":str }
Period = { "id","start_date","end_date":date?,"flow":str?,"symptoms":[str],"notes":str? }
Event = { "id","calendar_id","summary","description":str?,"location":str?,"start":str,"end":str,
          "all_day":bool,"html_link":str?,"linked_item": {"list_id","item_id"}? }
TodayItem = Item + { "list_id","list_title","list_kind","overdue_rolled": bool }  // children omitted
```

### Endpoints
| Method & path | Body / query | Returns |
|---|---|---|
| GET /healthz | | `{"ok":true}` (no auth) |
| GET /api/me | | `{"email","timezone"}` (also seeds Drive on first call) |
| GET /api/settings · PUT /api/settings | `{timezone?, default_calendar_id?, rollover?}` | settings object |
| GET /api/today | `?date=` (default today in tz) | `{date, rolled_over:int, items:[TodayItem], events:[Event], habits:[Habit], habit_day:HabitDay, journal:Journal?}` — items = undone with `due ≤ date` from all lists + undone items of `today` lists without due + items done on `date`. |
| POST /api/rollover | `{date}` | `{rolled_over:int}` |
| GET /api/lists | `?include_archived=` | `[ListSummary]` |
| POST /api/lists | `{title, kind, icon?, color?, goal?}` | List |
| GET /api/lists/:id | | List |
| PATCH /api/lists/:id | any List fields except items | List |
| DELETE /api/lists/:id | | 204 (moves file to `lists/_archive/`) |
| POST /api/lists/:id/items | `{parent_id?, index?, title, …Item fields}` | List |
| PATCH /api/lists/:id/items/:item_id | Item fields | List |
| DELETE /api/lists/:id/items/:item_id | | List (deletes subtree) |
| POST /api/lists/:id/items/:item_id/toggle | `{done?: bool}` | List |
| POST /api/lists/:id/items/:item_id/push | `{to: date}` | List |
| POST /api/lists/:id/items/:item_id/move | `{to_list_id?, parent_id?, index}` | List (destination) |
| POST /api/lists/:id/items/:item_id/calendar | `{calendar_id?, duration_minutes?: 60}` | List — creates/updates event from due+time (all-day if no time), stores `cal` |
| POST /api/lists/:id/items/:item_id/uncheck-all | | List (resets a subtree, e.g. reuse a grocery list) |
| GET /api/recipes | `?audience=&q=` | `[Recipe without body]` |
| POST /api/recipes · GET/PATCH/DELETE /api/recipes/:id | Recipe fields | Recipe / 204 |
| GET /api/journal | `?from=&to=` | `[Journal]` (body truncated to 200 chars) |
| GET /api/journal/:date · PUT /api/journal/:date | `{mood?, tags?, body}` | Journal (GET 404 if none) |
| GET /api/habits · POST /api/habits | Habit fields (`id` optional, slugified from name) | `[Habit]` / Habit |
| PATCH /api/habits/:id · DELETE /api/habits/:id | | Habit / 204 (sets enabled=false; column kept) |
| GET /api/habits/log | `?from=&to=` | `[HabitDay]` (every date in range, blanks included) |
| PUT /api/habits/log/:date/:habit_id | `{value}` | HabitDay |
| GET /api/habits/stats | `?from=&to=` | `{from,to,days:int,habits:[{habit_id,done_days,scheduled_days,rate,current_streak,longest_streak}], overall_rate}` (scheduled_days respects `days`) |
| GET /api/periods · POST /api/periods | Period fields | `[Period]` / Period |
| PATCH /api/periods/:id · DELETE /api/periods/:id | | Period / 204 |
| GET /api/periods/insights | | `{avg_cycle_days?, avg_period_days?, last_start?, predicted_next_start?, predicted_fertile_window?:{start,end}, cycles:[{start,length}]}` (needs ≥2 periods for averages; fertile window = next_start−18 … next_start−12) |
| GET /api/calendar/calendars | | `[{id, summary, primary:bool, color}]` |
| GET /api/calendar/events | `?from=&to=` (dates; default today..+7) `&calendar_ids=a,b` | `[Event]` (`linked_item` filled when an item's `cal` matches) |
| POST /api/calendar/events | `{summary, start, end, all_day, description?, location?, calendar_id?}` | Event |
| PATCH /api/calendar/events/:id · DELETE | `?calendar_id=` | Event / 204 |
| POST /api/calendar/events/:id/import | `{list_id?, calendar_id?}` (default first `appointments` list) | List — adds item with due/time from the event and `cal` set |

## 6. Reminders (client-side local notifications)

* Habit with `remind_at`: schedule **one** non-repeating notification per scheduled day for the
  next 7 days, id `habit.<habit_id>.<date>`. Re-plan on every app foreground / data refresh.
* Marking the habit done for a date (anywhere) removes pending `habit.<id>.<date>`. Never re-reminds
  the same day — **unless** the user taps **Snooze** (15 min / 1 h / 3 h) which schedules exactly
  one `snooze.habit.<id>.<date>.<n>` notification.
* Item with `remind`: one notification `item.<item_id>`; removed when item is done.
* Notification actions: **Done** (calls the API: habit log value=true / item toggle) and **Snooze…**.
* Count habits (water, protein) "Done" action opens the app to enter a value.
* Quick-add phrases parsed on device: `remind me daily to take prenatals at 9am`,
  `remind me every weekday at 7:30 to bathe`, `remind me tomorrow at 5pm to call mom`
  → create/update a habit (`remind_at`, `days`) or an item with `remind` in the Today list.

## 7. App (Skip, SwiftUI 2026 practices)

* Swift 6 strict concurrency, `@Observable` models, `@MainActor` view models, `async/await`,
  `AsyncStream` where streaming is needed. **No Combine, no ObservableObject/@Published.**
* Structure: `DailyProphetModel` module (Codable types, `APIClient` actor, `Store` (@Observable),
  `ReminderPlanner`, `QuickAddParser`, markdown block parser for rendering) + `DailyProphet` UI module.
* Tabs (iPhone/Android: TabView; Mac/iPad: NavigationSplitView sidebar):
  **Today** (events + due items + habit checklist + journal prompt + quick add) ·
  **Lists** (all lists, nested items with disclosure, swipe: done / push / delete, goal progress
  bars with original vs current dates) · **Habits** (today grid of checkmarks / steppers, range
  stats with per-habit bars & streaks, reminder times) · **Journal** · **More** (Recipes, Periods,
  Calendar, Settings, Sign out).
* Offline: last successful responses cached as JSON in Application Support and shown when offline;
  mutations require connectivity (show a clear error + retry).
* Config: `BASE_URL` from an `Info.plist`/`Config.xcconfig` value, default `http://localhost:4000`,
  overridable in Settings (so the Cloud Run URL can be pasted in).
