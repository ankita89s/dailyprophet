/* Daily Prophet — local-first web app (vanilla JS, data in localStorage).
 * Data shape mirrors docs/SPEC.md so the "Export" zip is the future Google Drive folder. */
'use strict';

/* =========================================================================
 * Utilities
 * ========================================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p) => p + '_' + Math.random().toString(16).slice(2, 8) + Date.now().toString(16).slice(-3);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const dowOf = (s) => DOW[parseYmd(s).getDay()];
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const nowLocal = () => `${today()}T${nowHM()}`;
const fmtDate = (s, opts) => (s ? parseYmd(s).toLocaleDateString(undefined, opts || { weekday: 'short', month: 'short', day: 'numeric' }) : '');
const fmtShort = (s) => fmtDate(s, { month: 'short', day: 'numeric' });
const fmtTime = (hm) => { if (!hm) return ''; const [h, m] = hm.split(':').map(Number); const d = new Date(); d.setHours(h, m); return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'untitled';
const habitIdFrom = (s) => slugify(s).replace(/-/g, '_');
const plural = (n, w) => `${n} ${n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* =========================================================================
 * Store
 * ========================================================================= */
const CHORE_FREQS = [['daily', 'Daily'], ['weekly', 'Weekly'], ['every-14-days', 'Biweekly'], ['monthly', 'Monthly'], ['every-3-months', 'Quarterly'], ['every-6-months', '6-monthly'], ['yearly', 'Annually']];
const REPEATS = [['', 'Does not repeat'], ['daily', 'Daily'], ['weekdays', 'Weekdays'], ['weekly', 'Weekly'], ['every-14-days', 'Biweekly'], ['monthly', 'Monthly'], ['every-3-months', 'Quarterly'], ['every-6-months', '6-monthly'], ['yearly', 'Annually'], ['every-2-days', 'Every 2 days'], ['every-3-days', 'Every 3 days']];
const freqRank = (f) => { const i = CHORE_FREQS.findIndex((x) => x[0] === f); return i < 0 ? 99 : i; };
let KEY = localStorage.getItem('dp.profile') ? `dp.v1:${localStorage.getItem('dp.profile')}` : 'dp.v1'; // per-Google-email profile once signed in
let S;

const KINDS = {
  today: { label: 'Today', icon: '☀️' },
  appointments: { label: 'Appointments', icon: '📅' },
  chores: { label: 'Chores', icon: '🧹' },
  grocery: { label: 'Groceries', icon: '🥦' },
  shopping: { label: 'Shopping', icon: '🛍️' },
  project: { label: 'Project', icon: '🗂️' },
  learning_goal: { label: 'Learning goals', icon: '📚' },
  health_goal: { label: 'Health goals', icon: '💪' },
  custom: { label: 'Plain list', icon: '📝' },
};
const isGoalKind = (k) => k === 'learning_goal' || k === 'health_goal';
const DEFAULT_CATEGORIES = [
  { id: 'tasks', name: 'Tasks', icon: '✅' },
  { id: 'shopping', name: 'Shopping', icon: '🛍️' },
  { id: 'work', name: 'Work projects', icon: '💼' },
  { id: 'growth', name: 'Growth projects', icon: '🌱' },
  { id: 'chores', name: 'Chores', icon: '🧹', chores: true },
  { id: 'health', name: 'Fitness & health', icon: '💪' },
];
const KIND_TO_CAT = { today: 'tasks', appointments: 'tasks', custom: 'tasks', grocery: 'shopping', shopping: 'shopping', project: 'work', learning_goal: 'growth', health_goal: 'health', chores: 'chores' };
const HABIT_TAGS = { bathe: 'Self-care', work: 'Work', exercise_60: 'Exercise', exercise: 'Exercise', prebiotics: 'Nutrition', soaked_nuts: 'Nutrition', yogurt: 'Nutrition', water: 'Nutrition', protein: 'Nutrition', calories: 'Nutrition', prenatals: 'Supplements', creatine: 'Supplements', collagen: 'Supplements', omega3: 'Supplements', fe_ca: 'Supplements' };
const STARTER_QUOTES = [
  ['Begin at once to live, and count each separate day as a separate life.', 'Seneca'],
  ['We suffer more often in imagination than in reality.', 'Seneca'],
  ['Waste no more time arguing about what a good man should be. Be one.', 'Marcus Aurelius'],
  ['The happiness of your life depends upon the quality of your thoughts.', 'Marcus Aurelius'],
  ['A journey of a thousand miles begins with a single step.', 'Lao Tzu'],
  ['Well begun is half done.', 'Aristotle'],
  ['We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Will Durant'],
  ['The best way out is always through.', 'Robert Frost'],
  ['Hope is the thing with feathers that perches in the soul.', 'Emily Dickinson'],
  ['Not all those who wander are lost.', 'J. R. R. Tolkien'],
  ['Arise, awake, and stop not till the goal is reached.', 'Swami Vivekananda'],
  ['Fall seven times, stand up eight.', 'Japanese proverb'],
  ['Be not afraid of growing slowly; be afraid only of standing still.', 'Chinese proverb'],
  ['If you want to go fast, go alone. If you want to go far, go together.', 'African proverb'],
].map(([text, author], i) => ({ id: 'q_starter' + i, text, author, source: '', starter: true }));

const STARTER_IDIOMS = [
  ['Break the ice', 'To ease tension and get people talking at the start.', 'She broke the ice at the meeting by sharing a funny story about her commute.'],
  ['Bite off more than you can chew', 'To take on more than you can handle.', 'Planning a party, a work deadline and a move in one week was biting off more than I could chew.'],
  ['The ball is in your court', 'It’s your turn to decide or act.', 'I’ve sent them my offer, so the ball is in their court now.'],
  ['Burn the midnight oil', 'To work late into the night.', 'He burned the midnight oil to finish the slides before the conference.'],
  ['Cut corners', 'To do something cheaply or carelessly to save time or money.', 'Don’t cut corners on the baby’s car seat; get one that’s properly rated.'],
  ['Hit the nail on the head', 'To describe something exactly right.', 'You hit the nail on the head: the real problem is that nobody owns the task.'],
  ['Let the cat out of the bag', 'To reveal a secret by accident.', 'Grandpa let the cat out of the bag about the surprise trip.'],
  ['Once in a blue moon', 'Very rarely.', 'We only eat out once in a blue moon since the baby arrived.'],
  ['Under the weather', 'Feeling slightly ill.', 'I’m a bit under the weather today, so I’ll work from home.'],
  ['Spill the beans', 'To reveal secret information.', 'Come on, spill the beans: who got the promotion?'],
  ['Cost an arm and a leg', 'To be very expensive.', 'Flights home in December cost an arm and a leg.'],
  ['Beat around the bush', 'To avoid getting to the point.', 'Stop beating around the bush and tell me what the doctor said.'],
  ['Get the ball rolling', 'To get something started.', 'Let’s get the ball rolling on the kitchen renovation this weekend.'],
  ['Hit the sack', 'To go to bed.', 'I’m exhausted, so I’m going to hit the sack early tonight.'],
  ['A piece of cake', 'Something very easy.', 'After all that practice, the driving test was a piece of cake.'],
  ['Pull someone’s leg', 'To tease someone by telling them something untrue.', 'Relax, I’m just pulling your leg; the meeting isn’t cancelled.'],
  ['Sit on the fence', 'To avoid choosing a side.', 'You can’t sit on the fence forever; pick a school by Friday.'],
  ['Back to the drawing board', 'To start over after a failed attempt.', 'The client hated the design, so it’s back to the drawing board.'],
  ['Barking up the wrong tree', 'Looking for something in the wrong place, or blaming the wrong person.', 'If you think I ate the last cookie, you’re barking up the wrong tree.'],
  ['Call it a day', 'To stop working for now.', 'We’ve painted two walls; let’s call it a day.'],
  ['Cross that bridge when we come to it', 'To deal with a problem only when it actually arises.', 'Daycare for next year? We’ll cross that bridge when we come to it.'],
  ['Every cloud has a silver lining', 'Something good can come out of a bad situation.', 'The flight was cancelled, but every cloud has a silver lining: we got an extra day at the beach.'],
  ['Go the extra mile', 'To do more than what is expected.', 'Her teacher always goes the extra mile to explain things clearly.'],
  ['In the same boat', 'In the same difficult situation as others.', 'Don’t worry about the deadline; we’re all in the same boat.'],
  ['Keep your chin up', 'Stay cheerful in a hard situation.', 'Keep your chin up; the first week at a new job is always the hardest.'],
  ['Miss the boat', 'To miss an opportunity.', 'Tickets sold out in an hour, and I missed the boat.'],
  ['On the same page', 'In agreement or with the same understanding.', 'Let’s make sure we’re on the same page about the budget before we shop.'],
  ['Play it by ear', 'To decide as you go rather than plan ahead.', 'We don’t have a schedule for Sunday; we’ll play it by ear.'],
  ['Rome wasn’t built in a day', 'Important things take time.', 'Your Spanish is improving; Rome wasn’t built in a day.'],
  ['Take it with a grain of salt', 'To be sceptical about something.', 'Take online reviews with a grain of salt.'],
  ['The best of both worlds', 'A situation with the advantages of two different things.', 'Working from home two days a week gives me the best of both worlds.'],
  ['Throw in the towel', 'To give up.', 'After three failed attempts at the puzzle, he threw in the towel.'],
  ['Up in the air', 'Uncertain or not yet decided.', 'Our holiday plans are still up in the air.'],
  ['When pigs fly', 'Something that will never happen.', 'He’ll clean his room without being asked when pigs fly.'],
  ['Add insult to injury', 'To make a bad situation even worse.', 'The train was late, and to add insult to injury, it started raining.'],
  ['A blessing in disguise', 'Something that seems bad at first but turns out good.', 'Losing that job was a blessing in disguise; I found one I love.'],
  ['Bite the bullet', 'To face something unpleasant that can’t be avoided.', 'I finally bit the bullet and booked the dentist appointment.'],
  ['By the skin of your teeth', 'Only just; barely.', 'We caught the flight by the skin of our teeth.'],
  ['Cry over spilt milk', 'To be upset about something that can’t be changed.', 'The cake burned, but there’s no use crying over spilt milk.'],
  ['Get out of hand', 'To become uncontrollable.', 'The birthday party got a little out of hand once the bubble machine came out.'],
  ['Give someone the benefit of the doubt', 'To believe someone even though you’re not sure.', 'He said the parcel was lost, so I’ll give him the benefit of the doubt.'],
  ['Hang in there', 'Keep going; don’t give up.', 'Hang in there; the baby will sleep through the night eventually.'],
  ['Kill two birds with one stone', 'To achieve two things with one action.', 'Walking to the store kills two birds with one stone: exercise and errands.'],
  ['Leave no stone unturned', 'To try every possible way.', 'They left no stone unturned looking for the lost ring.'],
  ['To make a long story short', 'To get to the point quickly.', 'To make a long story short, we missed the bus and walked home.'],
  ['Off the top of my head', 'Without thinking carefully or checking.', 'Off the top of my head, I’d say the trip costs about a thousand dollars.'],
  ['Pass with flying colours', 'To succeed easily and very well.', 'She passed her exam with flying colours.'],
  ['Steal someone’s thunder', 'To take attention or credit from someone.', 'He stole my thunder by announcing his news at my birthday dinner.'],
  ['The early bird catches the worm', 'Those who start early get the advantage.', 'I got to the sale at 7 am: the early bird catches the worm.'],
  ['Time flies', 'Time passes very quickly.', 'Time flies; I can’t believe she’s already walking.'],
  ['A penny for your thoughts', 'A way of asking what someone is thinking.', 'You’ve been quiet all evening; a penny for your thoughts?'],
  ['Actions speak louder than words', 'What you do matters more than what you say.', 'He promised to help more at home; actions speak louder than words.'],
  ['Jump on the bandwagon', 'To join something because it’s popular.', 'Everyone at work jumped on the bandwagon and bought air fryers.'],
  ['Learn the ropes', 'To learn how to do a job or activity.', 'It took a month to learn the ropes at the new office.'],
  ['A nest egg', 'Money saved for the future.', 'We’re building a nest egg for her college fund.'],
  ['Out of the blue', 'Unexpectedly.', 'An old school friend called me out of the blue last night.'],
  ['Ring a bell', 'To sound familiar.', 'That name rings a bell; did she work with you?'],
  ['Turn over a new leaf', 'To change your behaviour for the better.', 'This year I’m turning over a new leaf and going to bed by ten.'],
  ['Wear your heart on your sleeve', 'To show your feelings openly.', 'He wears his heart on his sleeve, so you always know how he feels.'],
  ['Keep the wolf from the door', 'To earn just enough to live on.', 'The side job keeps the wolf from the door while she studies.'],
].map(([idiom, meaning, example], i) => ({ id: 'id_starter' + i, idiom, meaning, example, starter: true }));

function choreLists(t) {
  const sample = { weekly: ['Laundry'], 'every-14-days': ['Change bed sheets'], monthly: ['Clean the fridge'], 'every-6-months': ['Replace smoke-detector batteries'] };
  return CHORE_FREQS.map(([f, label]) => ({ id: uid('l'), title: label, kind: 'chores', category: 'chores', freq: f, icon: '🧹', sort: freqRank(f), archived: false, created: t, items: (sample[f] || []).map((s) => newItem(s, { repeat: f, due: t })) }));
}
function seed() {
  const t = today();
  const L = (title, kind, icon, items = []) => ({ id: uid('l'), title, kind, category: KIND_TO_CAT[kind], icon: icon || KINDS[kind].icon, sort: 0, archived: false, created: t, items });
  const I = (title, extra = {}) => newItem(title, extra);
  const lists = [
    L('Today', 'today', '☀️', [I('Try Daily Prophet — tick me off', { due: t })]),
    L('Appointments', 'appointments'),
    L('Groceries', 'grocery'),
    L('Home', 'shopping', '🏠'),
    L('Relatives', 'shopping', '🎁'),
    L('Baby', 'shopping', '🍼'),
    L('From India', 'shopping', '🇮🇳'),
    L('Work projects', 'project', '💼', [I('Example project', { children: [I('Phase 1', { children: [I('Sub-task', { children: [I('Sub-sub-task')] })] })] })]),
    L('Learning goals', 'learning_goal'),
    L('Health goals', 'health_goal'),
  ];
  lists.forEach((l, i) => (l.sort = i));
  lists.push(...choreLists(t));
  const H = (id, name, kind = 'check', target = null, unit = '') => ({ id, name, kind, target, unit, tag: HABIT_TAGS[id] || '', remind_at: '', days: 'daily', enabled: true, sort: 0, created: t });
  const habits = [
    H('bathe', 'Bathe'), H('work', 'Work'), H('exercise_60', 'Exercise 60 min'), H('exercise', 'Exercise (what)', 'text'),
    H('prebiotics', 'Prebiotics'), H('soaked_nuts', 'Soaked nuts'), H('yogurt', 'Yogurt'),
    H('water', 'Water', 'count_min', 8, 'cups'), H('protein', 'Protein', 'count_min', 90, 'g'), H('calories', 'Calories', 'count_max', 1500, 'kcal'),
    H('prenatals', 'Prenatals'), H('creatine', 'Creatine'), H('collagen', 'Collagen'), H('omega3', 'Omega-3'), H('fe_ca', 'Fe/Ca'),
  ];
  habits.forEach((h, i) => (h.sort = i));
  return {
    version: 2, lists, habits, tracker: {}, recipes: [], journal: {}, periods: [], rolloverLog: [], choreLog: [],
    categories: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sort: i, color: (i % 6) + 1, collapsed: false })),
    quotes: [], books: [],
    settings: { rollover: true, lastRollover: null, calendarId: '', starterQuotes: true, habitCollapsed: {}, lockNewEntries: false, journalPin: null },
    reminders: { fired: {}, snoozes: [] },
  };
}
function newItem(title, extra = {}) {
  const t = today();
  return { id: uid('i'), title, done: false, done_at: null, notes: '', due: null, time: null, start: t, ostart: t, odue: null, rolled: 0, remind: null, repeat: null, prio: null, qty: '', tags: [], cal: null, children: [], collapsed: false, ...extra };
}
/* Upgrade older saved data in place (never drops items). */
function migrate() {
  S.reminders ||= { fired: {}, snoozes: [] };
  S.settings ||= { rollover: true };
  S.settings.habitCollapsed ||= {};
  if (S.settings.starterQuotes === undefined) S.settings.starterQuotes = true;
  S.choreLog ||= []; S.rolloverLog ||= []; S.periods ||= []; S.recipes ||= []; S.journal ||= {}; S.tracker ||= {};
  S.quotes ||= []; S.books ||= []; S.idioms ||= [];
  if (S.settings.starterIdioms === undefined) S.settings.starterIdioms = true;
  if (!S.categories) S.categories = DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sort: i, collapsed: false }));
  { const used = new Set(); for (const c of [...S.categories].sort((a, b) => a.sort - b.sort)) { if (!c.color) { let n = 1; while (used.has(n) && n < 6) n++; c.color = used.size >= 6 ? (used.size % 6) + 1 : n; } used.add(c.color); } }
  for (const l of S.lists) if (!l.category || !S.categories.some((c) => c.id === l.category)) l.category = KIND_TO_CAT[l.kind] || S.categories[0].id;
  if ((S.version || 1) < 2) {
    // v1 had one "Chores" list; v2 has one list per frequency.
    const old = S.lists.filter((l) => l.kind === 'chores' && !l.freq);
    const fresh = choreLists(today()).map((l) => ({ ...l, items: [] }));
    for (const ol of old) {
      for (const it of ol.items) (fresh.find((f) => f.freq === it.repeat) || fresh.find((f) => f.freq === 'weekly')).items.push(it);
      ol.items = [];
    }
    S.lists = S.lists.filter((l) => !old.includes(l)).concat(fresh);
    // v1 shopping names had a "Shopping – " prefix; the category now says that.
    for (const l of S.lists) if (l.category === 'shopping') l.title = l.title.replace(/^Shopping\s*[–-]\s*/, '');
    for (const h of S.habits) if (h.tag === undefined) h.tag = HABIT_TAGS[h.id] || '';
    S.version = 2;
  }
  for (const h of S.habits) if (h.tag === undefined) h.tag = '';
}
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || !S.lists) S = seed();
  migrate();
  save(true);
}
function save(silent) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Could not save — browser storage is full. Export a backup and clear old data.', { kind: 'error' }); }
  if (typeof SYNC !== 'undefined' && SYNC.email && !SYNC.applying) { SYNC.pending = true; scheduleSync(); }
  if (typeof pushNativeReminders !== 'undefined') pushNativeReminders();
  if (!silent) render();
}

/* =========================================================================
 * Item tree helpers
 * ========================================================================= */
function* walk(items, depth = 0, parent = null) {
  for (const it of items) { yield { it, depth, parent }; yield* walk(it.children || [], depth + 1, it); }
}
function findItem(id) {
  for (const list of S.lists) {
    const path = [];
    const rec = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (it.id === id) return { arr, index: i, it };
        path.push(it);
        const r = rec(it.children || []);
        if (r) return r;
        path.pop();
      }
      return null;
    };
    const r = rec(list.items);
    if (r) return { list, ...r, ancestors: [...path] };
  }
  return null;
}
const listById = (id) => S.lists.find((l) => l.id === id);
function progressOf(items) {
  let done = 0, total = 0;
  for (const { it } of walk(items)) { total++; if (it.done) done++; }
  return { done, total };
}
function openCount(list) { let n = 0; for (const { it } of walk(list.items)) if (!it.done) n++; return n; }

/* Repeat rules. With an anchor date the series stays on the anchor's weekday / day of month. */
function repeatStep(repeat) {
  if (repeat === 'weekly') return { days: 7 };
  if (repeat === 'monthly') return { months: 1 };
  if (repeat === 'yearly') return { months: 12 };
  const m = /^every-(\d+)-(days|weeks|months)$/.exec(repeat || '');
  if (!m) return null;
  return m[2] === 'months' ? { months: +m[1] } : { days: +m[1] * (m[2] === 'weeks' ? 7 : 1) };
}
function addMonthsClamp(iso, months, day) {
  const [y, m] = iso.split('-').map(Number);
  const t = new Date(y, m - 1 + months, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return ymd(new Date(t.getFullYear(), t.getMonth(), Math.min(day, last)));
}
/* First occurrence strictly after `from`, aligned to `anchor`. */
function anchoredNext(repeat, from, anchor, anchorDay) {
  const st = repeatStep(repeat);
  if (!st) return null;
  if (anchor > from) return anchor;
  if (st.days) { const k = Math.floor(diffDays(anchor, from) / st.days) + 1; return addDays(anchor, k * st.days); }
  const day = anchorDay || Number(anchor.slice(8, 10));
  const months = (Number(from.slice(0, 4)) - Number(anchor.slice(0, 4))) * 12 + Number(from.slice(5, 7)) - Number(anchor.slice(5, 7));
  let k = Math.max(0, Math.floor(months / st.months));
  let d = addMonthsClamp(anchor, k * st.months, day);
  while (d <= from) { k++; d = addMonthsClamp(anchor, k * st.months, day); }
  return d;
}
/* First occurrence on or after a date (used when a chore is created). */
const firstOccurrence = (repeat, anchor, onOrAfter = today(), anchorDay) => (!anchor ? onOrAfter : anchor >= onOrAfter ? anchor : nextOccurrence(repeat, addDays(onOrAfter, -1), anchor, anchorDay));
function nextOccurrence(repeat, from, anchor, anchorDay) {
  if (anchor) { const a = anchoredNext(repeat, from, anchor, anchorDay); if (a) return a; }
  const d = parseYmd(from);
  if (repeat === 'daily') d.setDate(d.getDate() + 1);
  else if (repeat === 'weekdays') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
  else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
  else if (repeat === 'monthly') d.setMonth(d.getMonth() + 1);
  else if (repeat === 'yearly') d.setFullYear(d.getFullYear() + 1);
  else {
    const m = /^every-(\d+)-(days|weeks|months)$/.exec(repeat || '');
    const n = m ? +m[1] : 1;
    if (m && m[2] === 'months') d.setMonth(d.getMonth() + n);
    else d.setDate(d.getDate() + n * (m && m[2] === 'weeks' ? 7 : 1));
  }
  return ymd(d);
}
const ordinal = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/* "Every 2 weeks on Wednesday", "Monthly on the 15th", "Every year on Dec 15"… */
function describeRepeat(repeat, anchor, anchorDay) {
  if (!repeat) return '';
  const st = repeatStep(repeat);
  if (!anchor || !st) return repeatLabel(repeat);
  const wd = WEEKDAY_NAMES[parseYmd(anchor).getDay()];
  const dom = anchorDay || Number(anchor.slice(8, 10));
  const domTxt = dom === 31 ? 'the last day' : dom >= 29 ? `the ${ordinal(dom)} (or last day)` : `the ${ordinal(dom)}`;
  if (st.days) {
    if (st.days === 7) return `Every ${wd}`;
    if (st.days % 7 === 0) return `Every ${st.days / 7} weeks on ${wd}`;
    return `Every ${st.days} days`;
  }
  if (st.months === 12) return `Every year on ${dom === 31 ? 'the last day of ' + fmtDate(anchor, { month: 'long' }) : fmtDate(anchor, { month: 'short', day: 'numeric' })}`;
  if (st.months === 1) return `Monthly on ${domTxt}`;
  return `Every ${st.months} months on ${domTxt}`;
}
const repeatLabel = (r) => (REPEATS.find((x) => x[0] === r) || [r, r.replace(/-/g, ' ')])[1];

/* Shift one item's due date forward, keeping originals. */
function shiftDue(list, it, to, reason) {
  if (it.done || (it.due && it.due >= to)) return false;
  if (!it.ostart) it.ostart = it.start || it.due || today();
  if (it.due && !it.odue) it.odue = it.due;
  const from = it.due;
  it.due = to;
  it.rolled = (it.rolled || 0) + 1;
  S.rolloverLog.push({ at: nowLocal(), list_id: list.id, item_id: it.id, title: it.title, from_due: from || '', to_due: to, reason });
  return true;
}
/* Parents' timelines stretch to cover their children (original kept in odue). */
function stretchTimelines(list) {
  const rec = (it) => {
    let max = it.due && !it.done ? it.due : null;
    for (const c of it.children || []) { const m = rec(c); if (m && (!max || m > max)) max = m; }
    if (it.due && !it.done && max && max > it.due) { it.odue ||= it.due; it.due = max; }
    return max;
  };
  list.items.forEach(rec);
}
function pushItem(id, to, reason = 'manual') {
  const f = findItem(id); if (!f) return 0;
  let n = 0;
  for (const { it } of walk([f.it])) {
    if (it.done) continue;
    if (it === f.it) { if (!it.due || it.due < to) { if (shiftDue(f.list, it, to, reason)) n++; } }
    else if (it.due && it.due < to) { if (shiftDue(f.list, it, to, reason)) n++; }
  }
  stretchTimelines(f.list);
  return n;
}
function rollover() {
  const t = today();
  if (!S.settings.rollover || S.settings.lastRollover === t) return 0;
  let n = 0;
  for (const list of S.lists) {
    if (list.archived) continue;
    for (const { it } of walk(list.items)) {
      if (it.done || !it.due || it.due >= t) continue;
      if (it.repeat) { it.due = t; continue; } // chores stay visible today, not counted as rolled
      if (shiftDue(list, it, t, 'auto')) n++;
    }
    stretchTimelines(list);
  }
  S.settings.lastRollover = t;
  if (S.rolloverLog.length > 5000) S.rolloverLog = S.rolloverLog.slice(-5000);
  save(true);
  return n;
}
function toggleItem(id, force) {
  const f = findItem(id); if (!f) return;
  const it = f.it;
  const done = force ?? !it.done;
  if (it.repeat && done) {
    it.done_at = nowLocal();
    S.choreLog.push({ at: it.done_at, list_id: f.list.id, item_id: it.id, title: it.title, due: it.due || '' });
    const base = it.due && it.due > today() ? it.due : today();
    it.due = nextOccurrence(it.repeat, base, it.anchor, it.anchorDay);
    toast(`“${it.title}” done — next on ${fmtDate(it.due)}`);
  } else {
    it.done = done;
    it.done_at = done ? nowLocal() : null;
  }
  if (done) cancelItemReminders(it);
  save();
}

/* =========================================================================
 * Habits
 * ========================================================================= */
const sortedHabits = (all) => S.habits.filter((h) => all || h.enabled).sort((a, b) => a.sort - b.sort);
const habitScheduled = (h, date) => h.days === 'daily' || !h.days || h.days.split(',').includes(dowOf(date));
function habitValue(date, id) { return S.tracker[date]?.[id]; }
function habitDone(h, v) {
  if (v === undefined || v === null || v === '') return false;
  if (h.kind === 'check') return v === true || v === 1 || v === '1';
  if (h.kind === 'count_min') return Number(v) >= Number(h.target || 0);
  if (h.kind === 'count_max') return Number(v) > 0 && Number(v) <= Number(h.target || Infinity);
  if (h.kind === 'text') return String(v).trim() !== '';
  return false;
}
function setHabit(date, id, value) {
  S.tracker[date] ||= {};
  if (value === null || value === '' || value === undefined || value === false) delete S.tracker[date][id];
  else S.tracker[date][id] = value;
  if (!Object.keys(S.tracker[date]).length) delete S.tracker[date];
  const h = S.habits.find((x) => x.id === id);
  if (h && habitDone(h, S.tracker[date]?.[id])) cancelHabitReminders(id, date);
  save();
}
function habitStats(from, to) {
  const habits = sortedHabits();
  const days = diffDays(from, to) + 1;
  const res = habits.map((h) => {
    let done = 0, sched = 0, cur = 0, longest = 0, run = 0;
    for (let i = 0; i < days; i++) {
      const d = addDays(from, i);
      if (!habitScheduled(h, d)) continue;
      sched++;
      if (habitDone(h, habitValue(d, h.id))) { done++; run++; longest = Math.max(longest, run); } else run = 0;
    }
    // current streak counts back from `to`; today not-yet-done doesn't break it
    for (let i = 0; i < 3660; i++) {
      const d = addDays(to, -i);
      if (!habitScheduled(h, d)) continue;
      if (habitDone(h, habitValue(d, h.id))) cur++;
      else if (i === 0 && d === today()) continue;
      else break;
    }
    return { h, done, sched, rate: sched ? done / sched : 0, cur, longest };
  });
  const totDone = res.reduce((a, r) => a + r.done, 0), totSched = res.reduce((a, r) => a + r.sched, 0);
  let perfect = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    const sch = habits.filter((h) => habitScheduled(h, d));
    if (sch.length && sch.every((h) => habitDone(h, habitValue(d, h.id)))) perfect++;
  }
  return { days, res, overall: totSched ? totDone / totSched : 0, perfect };
}

/* =========================================================================
 * Periods
 * ========================================================================= */
function periodInsights() {
  const ps = [...S.periods].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const cycles = [];
  for (let i = 1; i < ps.length; i++) cycles.push({ start: ps[i - 1].start_date, length: diffDays(ps[i - 1].start_date, ps[i].start_date) });
  const recent = cycles.slice(-6).filter((c) => c.length >= 15 && c.length <= 60);
  const avg = recent.length ? Math.round(recent.reduce((a, c) => a + c.length, 0) / recent.length) : null;
  const lens = ps.filter((p) => p.end_date).slice(-6).map((p) => diffDays(p.start_date, p.end_date) + 1);
  const avgLen = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : null;
  const last = ps[ps.length - 1];
  const cycleLen = avg || 28;
  let next = last ? addDays(last.start_date, cycleLen) : null;
  while (next && next < today() && last) next = addDays(next, cycleLen);
  const fertile = next ? { start: addDays(next, -18), end: addDays(next, -12) } : null;
  const onNow = last && !last.end_date && diffDays(last.start_date, today()) < 12;
  const day = last ? diffDays(last.start_date, today()) + 1 : null;
  return { ps, cycles, avg, avgLen, last, next, fertile, onNow, day, estimated: !avg };
}

/* =========================================================================
 * Reminders (in-browser while a tab is open)
 * ========================================================================= */
function notifyPermission() { return 'Notification' in window ? Notification.permission : 'unsupported'; }
async function askNotify() {
  if (!('Notification' in window)) { toast('This browser does not support notifications.'); return; }
  const p = await Notification.requestPermission();
  toast(p === 'granted' ? 'Notifications on. Keep a Daily Prophet tab open (pinned) to get reminders.' : 'Notifications blocked — reminders will only show inside the page.');
  render();
}
function cancelHabitReminders(id, date) {
  S.reminders.snoozes = S.reminders.snoozes.filter((s) => !(s.habitId === id && s.date === date));
  S.reminders.fired[`habit.${id}.${date}`] = true;
  $$(`.toast[data-key^="habit.${id}.${date}"]`).forEach((t) => t.remove());
}
function cancelItemReminders(it) {
  S.reminders.snoozes = S.reminders.snoozes.filter((s) => s.itemId !== it.id);
  $$(`.toast[data-item="${it.id}"]`).forEach((t) => t.remove());
}
function fireReminder(r) {
  // r: {key, title, body, habitId?, date?, itemId?}
  if (notifyPermission() === 'granted' && document.visibilityState !== 'visible') {
    try {
      const n = new Notification(r.title, { body: r.body || 'Open Daily Prophet to check it off or snooze.', tag: r.key, requireInteraction: true });
      n.onclick = () => { window.focus(); n.close(); };
    } catch { /* ignore */ }
  }
  const el = toast(`<div class="t-title">⏰ ${esc(r.title)}</div>${r.body ? `<div class="muted small">${esc(r.body)}</div>` : ''}
    <div class="t-actions">
      <button class="primary" data-act="rem-done">✓ Done</button>
      <button data-act="rem-snooze" data-min="15">Snooze 15m</button>
      <button data-act="rem-snooze" data-min="60">1h</button>
      <button data-act="rem-snooze" data-min="180">3h</button>
      <button class="ghost" data-act="toast-close">Dismiss</button>
    </div>`, { kind: 'reminder', html: true, sticky: true });
  el.dataset.key = r.key;
  el.dataset.payload = JSON.stringify(r);
  if (r.itemId) el.dataset.item = r.itemId;
}
/* Android app: real notifications even when the app is closed. */
function upcomingReminders() {
  const out = [], now = Date.now(), t = today();
  const at = (date, hm) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
  for (let i = 0; i < 7; i++) {
    const d = addDays(t, i);
    for (const h of sortedHabits()) {
      if (!h.remind_at || !habitScheduled(h, d) || habitDone(h, habitValue(d, h.id))) continue;
      const when = at(d, h.remind_at); if (when < now - 60000) continue;
      out.push({ id: `habit.${h.id}.${d}`, at: when, title: h.name, body: h.kind === 'check' ? 'Daily reminder' : `Log today's ${h.unit || 'value'}${h.target ? ` (target ${h.target})` : ''}`, habitId: h.id, date: d, kind: h.kind });
    }
  }
  for (const list of S.lists) { if (list.archived) continue; for (const { it } of walk(list.items)) { if (!it.remind || it.done) continue; const when = at(it.remind.slice(0, 10), it.remind.slice(11)); if (when > now - 60000 && when < now + 8 * 864e5) out.push({ id: `item.${it.id}.${it.remind}`, at: when, title: it.title, body: list.title, itemId: it.id }); } }
  for (const sn of S.reminders.snoozes) { const when = at(sn.at.slice(0, 10), sn.at.slice(11)); if (when > now - 60000) out.push({ id: sn.key + '.snz', at: when, title: sn.title, body: sn.body || 'Snoozed reminder', habitId: sn.habitId, date: sn.date, itemId: sn.itemId }); }
  return out;
}
const pushNativeReminders = debounce(() => { if (NATIVE) { try { NATIVE.scheduleReminders(JSON.stringify(upcomingReminders())); } catch (e) { console.warn(e); } } }, 800);
function takeNativeActions() {
  if (!NATIVE) return;
  let acts = [];
  try { acts = JSON.parse(NATIVE.takeActions() || '[]'); } catch { return; }
  for (const a of acts) {
    if (a.action !== 'done') continue;
    if (a.habitId) { const h = S.habits.find((x) => x.id === a.habitId); if (h && h.kind === 'check') setHabit(a.date, a.habitId, 1); else if (h) { viewState.habitDate = a.date === today() ? null : a.date; location.hash = '#/habits'; } }
    else if (a.itemId) toggleItem(a.itemId, true);
  }
  if (acts.length) render();
}
window.__dpNativeResume = () => { takeNativeActions(); if (SYNC.email) syncNow({ silentErrors: true }); render(); };
function reminderTick() {
  if (NATIVE) { // the Android side shows notifications; keep date-change rollover here
    if (S.settings.lastRollover !== today()) { const n = rollover(); if (n) toast(`Rolled ${plural(n, 'unfinished task')} forward to today.`); render(); }
    takeNativeActions(); pushNativeReminders(); return;
  }
  const t = today(), hm = nowHM(), now = nowLocal();
  // date change → rollover
  if (S.settings.lastRollover !== t) { const n = rollover(); if (n) toast(`Rolled ${plural(n, 'unfinished task')} forward to today.`); render(); }
  let changed = false;
  for (const h of sortedHabits()) {
    if (!h.remind_at || !habitScheduled(h, t)) continue;
    const key = `habit.${h.id}.${t}`;
    if (S.reminders.fired[key] || hm < h.remind_at) continue;
    S.reminders.fired[key] = true; changed = true;
    if (habitDone(h, habitValue(t, h.id))) continue;
    // Fire once. If the page was closed at reminder time and it's >90 min late, stay quiet (it's on Today anyway).
    const late = (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))) - (Number(h.remind_at.slice(0, 2)) * 60 + Number(h.remind_at.slice(3)));
    if (late <= 90) fireReminder({ key, title: h.name, body: h.kind === 'check' ? `Daily reminder · ${fmtTime(h.remind_at)}` : `Log today's ${h.unit || 'value'}${h.target ? ` (target ${h.target})` : ''}`, habitId: h.id, date: t });
  }
  for (const list of S.lists) {
    if (list.archived) continue;
    for (const { it } of walk(list.items)) {
      if (!it.remind || it.done || it.remind > now) continue;
      const key = `item.${it.id}.${it.remind}`;
      if (S.reminders.fired[key]) continue;
      S.reminders.fired[key] = true; changed = true;
      fireReminder({ key, title: it.title, body: `${list.title}${it.due ? ' · due ' + fmtDate(it.due) : ''}`, itemId: it.id });
    }
  }
  const due = S.reminders.snoozes.filter((s) => s.at <= now);
  if (due.length) {
    S.reminders.snoozes = S.reminders.snoozes.filter((s) => s.at > now);
    due.forEach((s) => fireReminder({ ...s, key: s.key + '.snz' }));
    changed = true;
  }
  // prune fired keys older than 14 days
  const cutoff = addDays(t, -14);
  for (const k of Object.keys(S.reminders.fired)) { const m = /(\d{4}-\d{2}-\d{2})/.exec(k); if (m && m[1] < cutoff) { delete S.reminders.fired[k]; changed = true; } }
  if (changed) save(true);
}
function snooze(payload, minutes) {
  const d = new Date(Date.now() + minutes * 60000);
  const at = `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  S.reminders.snoozes.push({ ...payload, key: payload.key.replace(/\.snz$/, ''), at });
  save(true);
  toast(`Snoozed until ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`);
}

/* =========================================================================
 * Quick add — natural-ish language
 * ========================================================================= */
function parseTime(str) {
  const m = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?!\w)|\bat\s+(\d{1,2})(?::(\d{2}))?\b|\b(noon|midnight)\b/i.exec(str);
  if (!m) return null;
  let h, mi;
  if (m[6]) { h = m[6].toLowerCase() === 'noon' ? 12 : 0; mi = 0; }
  else if (m[1]) { h = +m[1]; mi = +(m[2] || 0); const ap = m[3].toLowerCase()[0]; if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0; }
  else { h = +m[4]; mi = +(m[5] || 0); }
  if (h > 23 || mi > 59) return null;
  return { hm: `${pad(h)}:${pad(mi)}`, match: m[0] };
}
const DAYNAMES = { sun: 'sun', sunday: 'sun', mon: 'mon', monday: 'mon', tue: 'tue', tues: 'tue', tuesday: 'tue', wed: 'wed', wednesday: 'wed', thu: 'thu', thur: 'thu', thurs: 'thu', thursday: 'thu', fri: 'fri', friday: 'fri', sat: 'sat', saturday: 'sat' };
function quickAdd(raw) {
  let s = raw.trim();
  if (!s) return;
  const rem = /^remind me\s+/i.test(s);
  if (rem) s = s.replace(/^remind me\s+/i, '');
  const time = parseTime(s);
  if (time) s = s.replace(time.match, ' ');
  // frequency
  let days = null, date = null, inMin = null;
  const freq = [
    [/\b(daily|every\s*day|each\s*day|everyday)\b/i, () => (days = 'daily')],
    [/\b(every\s+weekday|on\s+weekdays|weekdays)\b/i, () => (days = 'mon,tue,wed,thu,fri')],
    [/\b(every\s+weekend|on\s+weekends|weekends)\b/i, () => (days = 'sat,sun')],
    [/\bevery\s+((?:(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday|rsday)?(?:\s*(?:,|and)\s*)?)+)/i, (m) => (days = [...new Set(m[1].toLowerCase().split(/\s*(?:,|and)\s*/).filter(Boolean).map((d) => DAYNAMES[d] || DAYNAMES[d.slice(0, 3)]).filter(Boolean))].join(','))],
    [/\btomorrow\b/i, () => (date = addDays(today(), 1))],
    [/\btoday\b|\btonight\b/i, () => (date = today())],
    [/\bin\s+(\d+)\s*(min|mins|minutes|h|hr|hrs|hours?)\b/i, (m) => (inMin = /^h/i.test(m[2]) ? +m[1] * 60 : +m[1])],
    [/\bon\s+(\d{4}-\d{2}-\d{2})\b/i, (m) => (date = m[1])],
    [/\bon\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i, (m) => { const target = DOW.indexOf(m[1].toLowerCase()); let d = addDays(today(), 1); while (parseYmd(d).getDay() !== target) d = addDays(d, 1); date = d; }],
  ];
  for (const [re, fn] of freq) { const m = re.exec(s); if (m) { fn(m); s = s.replace(m[0], ' '); } }
  // list target: "add X to groceries" / "X to shopping baby" / "#baby"
  let list = null;
  const toList = /^(?:add\s+)?(.+?)\s+(?:to|on|in)\s+(?:my\s+|the\s+)?(.+?)(?:\s+list)?\s*$/i.exec(s.trim());
  if (toList && !rem) { const l = matchList(toList[2]); if (l) { list = l; s = toList[1]; } }
  const tag = /#([\w-]+)/.exec(s);
  if (tag && !list) { const l = matchList(tag[1]); if (l) { list = l; s = s.replace(tag[0], ' '); } }
  let title = s.replace(/^\s*(to|that|about)\s+/i, '').replace(/^\s*add\s+/i, '').replace(/\s+/g, ' ').trim().replace(/^(to|that)\s+/i, '');
  if (!title) { toast('What should I add?'); return; }
  title = title[0].toUpperCase() + title.slice(1);

  if (rem && days) {
    // recurring → habit
    const name = title.replace(/^(take|have|do|drink|eat)\s+(my\s+)?/i, '');
    const lc = name.toLowerCase();
    let h = S.habits.find((x) => x.name.toLowerCase() === lc) || S.habits.find((x) => lc.includes(x.name.toLowerCase()) || x.name.toLowerCase().includes(lc));
    if (!h) { h = { id: uniqueHabitId(name), name: name[0].toUpperCase() + name.slice(1), kind: 'check', target: null, unit: '', remind_at: '', days: 'daily', enabled: true, sort: S.habits.length, created: today() }; S.habits.push(h); }
    h.enabled = true; h.days = days; h.remind_at = time ? time.hm : h.remind_at || '09:00';
    delete S.reminders.fired[`habit.${h.id}.${today()}`];
    save();
    toast(`Reminder set: <b>${esc(h.name)}</b> ${days === 'daily' ? 'every day' : days.replace(/,/g, ', ')} at ${esc(fmtTime(h.remind_at))}.${notifyPermission() !== 'granted' ? ' <a href="#/settings">Turn on notifications</a>' : ''}`, { html: true });
    return;
  }
  const target = list || S.lists.find((l) => l.kind === 'today' && !l.archived) || S.lists[0];
  const extra = {};
  if (inMin != null) { const d = new Date(Date.now() + inMin * 60000); extra.remind = `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; extra.due = ymd(d); }
  else {
    if (date) extra.due = date; else if (target.kind === 'today' || rem || time) extra.due = today();
    if (time) extra.time = time.hm;
    if (rem) extra.remind = `${extra.due}T${time ? time.hm : '09:00'}`;
  }
  target.items.unshift(newItem(title, extra));
  save();
  toast(`Added to <b>${esc(target.title)}</b>: ${esc(title)}${extra.remind ? ` · ⏰ ${esc(fmtDate(extra.remind.slice(0, 10)))} ${esc(fmtTime(extra.remind.slice(11)))}` : ''}`, { html: true });
}
function uniqueHabitId(name) { let id = habitIdFrom(name), n = 2; while (S.habits.some((h) => h.id === id)) id = habitIdFrom(name) + '_' + n++; return id; }
function matchList(q) {
  const norm = (x) => x.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const nq = norm(q).replace(/^shopping\s+(for\s+)?/, '');
  if (!nq) return null;
  const lists = S.lists.filter((l) => !l.archived);
  return lists.find((l) => norm(l.title) === nq)
    || lists.find((l) => norm(l.title).includes(nq))
    || lists.find((l) => nq.split(' ').every((w) => norm(l.title).includes(w.replace(/s$/, ''))))
    || (/(grocer)/.test(nq) && lists.find((l) => l.kind === 'grocery'))
    || null;
}

/* =========================================================================
 * Markdown rendering (headings, lists, tasks, tables, quotes, code, links)
 * ========================================================================= */
function mdInline(s) {
  let h = esc(s);
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  h = h.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  return h;
}
function renderMarkdown(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*$/.test(l)) { i++; continue; }
    if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    let m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { const n = Math.min(m[1].length + 1, 4); out.push(`<h${n}>${mdInline(m[2])}</h${n}>`); i++; continue; }
    if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (l.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(l); i += 2; const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push(`<table><thead><tr>${head.map((c) => `<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, j) => `<td>${mdInline(r[j] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    if (/^\s*>/.test(l)) { const buf = []; while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, '')); out.push(`<blockquote>${renderMarkdown(buf.join('\n'))}</blockquote>`); continue; }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      // nested list by indentation
      const stack = [];
      let html = '';
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        const mm = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        const ind = mm[1].replace(/\t/g, '  ').length;
        const tag = /\d/.test(mm[2]) ? 'ol' : 'ul';
        while (stack.length && ind < stack[stack.length - 1].ind) html += `</li></${stack.pop().tag}>`;
        if (!stack.length || ind > stack[stack.length - 1].ind) { html += `<${tag}>`; stack.push({ ind, tag }); }
        else html += '</li>';
        let body = mm[3];
        const task = /^\[([ xX])\]\s+(.*)$/.exec(body);
        if (task) html += `<li class="task">${task[1] === ' ' ? '☐' : '☑'} ${mdInline(task[2])}`;
        else html += `<li>${mdInline(body)}`;
        i++;
      }
      while (stack.length) html += `</li></${stack.pop().tag}>`;
      out.push(html);
      continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*>|\s*([-*+]|\d+[.)])\s)/.test(lines[i]) && !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))) buf.push(lines[i++]);
    out.push(`<p>${buf.map(mdInline).join('<br>')}</p>`);
  }
  return out.join('\n');
}

/* =========================================================================
 * Export: the Google-Drive-shaped folder (Markdown + CSV) as a .zip
 * ========================================================================= */
const csvCell = (v) => { const s = v === null || v === undefined ? '' : v === true ? '1' : v === false ? '0' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCSV = (header, rows) => [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n';
const encMeta = (v) => String(v).replace(/%/g, '%25').replace(/ /g, '%20').replace(/=/g, '%3D').replace(/-->/g, '--%3E');
function fm(obj) { return '---\n' + Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => Array.isArray(v) ? `${k}:\n${v.map((x) => `  - ${x}`).join('\n')}` : `${k}: ${v}`).join('\n') + '\n---\n'; }
function listToMarkdown(list) {
  let out = fm({ id: list.id, title: list.title, kind: list.kind, category: list.category, freq: list.freq, icon: list.icon, sort: list.sort, archived: !!list.archived }) + `# ${list.title}\n\n`;
  const rec = (items, depth) => {
    for (const it of items) {
      const meta = { id: it.id, due: it.due, time: it.time, start: it.start, ostart: it.ostart, odue: it.odue, rolled: it.rolled || null, remind: it.remind, repeat: it.repeat, anchor: it.anchor, aday: it.anchorDay, prio: it.prio, qty: it.qty, tags: (it.tags || []).join(','), cal: it.cal, done_at: it.done_at };
      const metaStr = Object.entries(meta).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}=${encMeta(v)}`).join(' ');
      const ind = '  '.repeat(depth);
      out += `${ind}- [${it.done ? 'x' : ' '}] ${it.title} <!-- dp ${metaStr} -->\n`;
      if (it.notes) it.notes.split('\n').forEach((n) => (out += `${ind}  > ${n}\n`));
      rec(it.children || [], depth + 1);
    }
  };
  rec(list.items, 0);
  return out;
}
function buildDriveFiles() {
  const files = [];
  const used = new Set();
  const uniq = (dir, base) => { let p = `${dir}/${base}.md`, n = 2; while (used.has(p)) p = `${dir}/${base}-${n++}.md`; used.add(p); return p; };
  for (const l of S.lists) files.push([uniq(l.archived ? 'DailyProphet/lists/_archive' : `DailyProphet/lists/${slugify(catById(l.category)?.name || 'other')}`, slugify(l.title)), listToMarkdown(l)]);
  for (const r of S.recipes) files.push([uniq(`DailyProphet/recipes/${r.audience || 'adult'}`, slugify(r.title)), fm({ id: r.id, title: r.title, audience: r.audience, age: r.age, servings: r.servings, prep_minutes: r.prep_minutes, tags: (r.tags || []).join(', '), links: r.links?.length ? r.links : null }) + '\n' + (r.body || '') + '\n']);
  for (const [date, j] of Object.entries(S.journal)) files.push([`DailyProphet/journal/${date.slice(0, 4)}/${date}.md`, j.locked
    ? fm({ date, mood: j.mood, locked: true, encrypted: `${j.enc.iv}:${j.enc.ct}` }) + '\n(locked — open in Daily Prophet to read)\n'
    : fm({ date, mood: j.mood, tags: (j.tags || []).join(', ') }) + '\n' + (j.body || '') + '\n']);
  files.push(['DailyProphet/library/idioms.csv', toCSV(['id', 'idiom', 'meaning', 'example', 'added'], (S.idioms || []).map((x) => [x.id, x.idiom, x.meaning, x.example, x.added || '']))]);
  files.push(['DailyProphet/library/quotes.csv', toCSV(['id', 'text', 'author', 'source', 'fav', 'added'], S.quotes.map((q) => [q.id, q.text, q.author, q.source, q.fav ? 'true' : 'false', q.added || '']))]);
  for (const b of S.books) files.push([uniq('DailyProphet/library/books', slugify(b.title)), fm({ id: b.id, title: b.title, author: b.author, status: b.status, started: b.started, finished: b.finished, rating: b.rating }) + `\n# ${b.title}\n\n${b.notes || ''}\n\n## Passages\n\n` + (b.passages || []).map((p) => p.text.split('\n').map((x) => '> ' + x).join('\n') + (p.page ? `\n> — p. ${p.page}` : '')).join('\n\n') + '\n']);
  files.push(['DailyProphet/lists/categories.csv', toCSV(['id', 'name', 'icon', 'color', 'chores', 'sort'], sortedCats().map((c) => [c.id, c.name, c.icon, c.color || '', c.chores ? 'true' : 'false', c.sort]))]);
  const hs = [...S.habits].sort((a, b) => a.sort - b.sort);
  files.push(['DailyProphet/habits/habits.csv', toCSV(['id', 'name', 'tag', 'kind', 'target', 'unit', 'remind_at', 'days', 'enabled', 'sort', 'created'], hs.map((h) => [h.id, h.name, h.tag || '', h.kind, h.target ?? '', h.unit, h.remind_at, h.days, h.enabled ? 'true' : 'false', h.sort, h.created || '']))]);
  files.push(['DailyProphet/habits/tracker.csv', trackerCSV()]);
  files.push(['DailyProphet/health/periods.csv', toCSV(['id', 'start_date', 'end_date', 'flow', 'symptoms', 'notes'], [...S.periods].sort((a, b) => a.start_date.localeCompare(b.start_date)).map((p) => [p.id, p.start_date, p.end_date || '', p.flow || '', (p.symptoms || []).join(';'), p.notes || '']))]);
  files.push(['DailyProphet/logs/rollover.csv', toCSV(['at', 'list_id', 'item_id', 'title', 'from_due', 'to_due', 'reason'], S.rolloverLog.map((r) => [r.at, r.list_id, r.item_id, r.title, r.from_due, r.to_due, r.reason]))]);
  files.push(['DailyProphet/logs/chores.csv', toCSV(['at', 'list_id', 'item_id', 'title', 'due'], S.choreLog.map((r) => [r.at, r.list_id, r.item_id, r.title, r.due]))]);
  files.push(['DailyProphet/settings.csv', toCSV(['key', 'value'], [['rollover', S.settings.rollover ? 'true' : 'false'], ['timezone', Intl.DateTimeFormat().resolvedOptions().timeZone]])]);
  return files;
}
function trackerCSV(from, to) {
  const hs = [...S.habits].sort((a, b) => a.sort - b.sort);
  let dates = Object.keys(S.tracker).sort();
  if (from) dates = dates.filter((d) => d >= from && d <= to);
  return toCSV(['date', ...hs.map((h) => h.id)], dates.map((d) => [d, ...hs.map((h) => { const v = S.tracker[d][h.id]; return v === true ? 1 : v ?? ''; })]));
}
/* Minimal ZIP writer (store, no compression) */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, content] of files) {
    const nameB = enc.encode(name), data = enc.encode(content), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nameB, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameB.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameB);
    offset += 30 + nameB.length + data.length;
  }
  const cdSize = central.reduce((a, p) => a + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
function download(name, blobOrText, type = 'text/plain') {
  const blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type });
  if (window.DPNative?.saveFile) { // Android: save into Downloads
    const fr = new FileReader();
    fr.onload = () => { try { window.DPNative.saveFile(name, blob.type || type, String(fr.result).split(',')[1] || ''); } catch (e) { toast('Could not save: ' + e.message); } };
    fr.readAsDataURL(blob);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* =========================================================================
 * Calendar: Google Calendar "add event" links + .ics import
 * ========================================================================= */
function gcalLink(it) {
  if (!it.due) return null;
  const d = it.due.replace(/-/g, '');
  let dates;
  if (it.time) {
    const start = `${d}T${it.time.replace(':', '')}00`;
    const [h, m] = it.time.split(':').map(Number); const e = parseYmd(it.due); e.setHours(h + 1, m);
    dates = `${start}/${ymd(e).replace(/-/g, '')}T${pad(e.getHours())}${pad(e.getMinutes())}00`;
  } else dates = `${d}/${addDays(it.due, 1).replace(/-/g, '')}`;
  const p = new URLSearchParams({ action: 'TEMPLATE', text: it.title, dates, details: (it.notes || '') + '\n\n— from Daily Prophet', ctz: Intl.DateTimeFormat().resolvedOptions().timeZone });
  if (S.settings.calendarId) p.set('src', S.settings.calendarId);
  return `https://calendar.google.com/calendar/render?${p}`;
}
function parseICS(text) {
  const raw = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
  const events = [];
  for (const block of raw.split('BEGIN:VEVENT').slice(1)) {
    const body = block.split('END:VEVENT')[0];
    const get = (k) => { const m = new RegExp(`^${k}(;[^:\\n]*)?:(.*)$`, 'm').exec(body); return m ? { params: m[1] || '', value: m[2].trim() } : null; };
    const unesc = (s) => (s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
    const ds = get('DTSTART'); if (!ds) continue;
    const parseDT = (v) => {
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.value);
      if (!m) return null;
      if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null };
      let d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
      return { date: ymd(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
    };
    const start = parseDT(ds); if (!start) continue;
    events.push({ uid: get('UID')?.value || uid('ev'), summary: unesc(get('SUMMARY')?.value) || '(no title)', location: unesc(get('LOCATION')?.value), description: unesc(get('DESCRIPTION')?.value), ...start, rrule: !!get('RRULE') });
  }
  return events;
}
function importICS(text) {
  const evs = parseICS(text);
  const appts = S.lists.find((l) => l.kind === 'appointments' && !l.archived) || S.lists[0];
  const existing = new Set([...walk(appts.items)].map(({ it }) => it.cal).filter(Boolean));
  const from = addDays(today(), -1);
  let added = 0, skipped = 0;
  for (const e of evs) {
    if (existing.has(e.uid)) { skipped++; continue; }
    if (e.date < from && !e.rrule) { skipped++; continue; }
    appts.items.push(newItem(e.summary, { due: e.date, time: e.time, cal: e.uid, notes: [e.location, e.description].filter(Boolean).join('\n').slice(0, 500), tags: ['calendar'] }));
    added++;
  }
  appts.items.sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || (a.time || '').localeCompare(b.time || ''));
  save();
  toast(`Imported ${plural(added, 'event')} into ${appts.title}${skipped ? ` (${skipped} skipped: past or already imported)` : ''}.`);
}

/* =========================================================================
 * UI helpers: toasts, tooltip, modal
 * ========================================================================= */
function toast(msg, { kind = '', html = false, sticky = false } = {}) {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.innerHTML = html ? msg : esc(msg);
  if (!sticky) { el.addEventListener('click', () => el.remove()); setTimeout(() => el.remove(), 5000); }
  $('#toasts').prepend(el);
  return el;
}
function showTip(e) {
  const t = e.target.closest('[data-tip]'); const tip = $('#tip');
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  const x = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8), y = e.clientY + 14 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 14;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
let modalSubmit = null;
function openModal(title, bodyHTML, onSubmit, { submitLabel = 'Save', extraFoot = '' } = {}) {
  const form = $('#modalForm');
  form.innerHTML = `<div class="m-head"><h2>${esc(title)}</h2><button type="button" class="ghost" data-act="modal-close" aria-label="Close">✕</button></div>
    ${bodyHTML}
    <div class="m-foot">${extraFoot}<span class="spacer"></span><button type="button" data-act="modal-close">Cancel</button><button type="submit" class="primary" value="ok">${esc(submitLabel)}</button></div>`;
  modalSubmit = onSubmit;
  $('#modal').showModal();
  const first = form.querySelector('input:not([type=hidden]),textarea,select'); if (first) first.focus();
}
function closeModal() { $('#modal').close(); modalSubmit = null; }
function formData() { const fd = new FormData($('#modalForm')); const o = {}; for (const [k, v] of fd.entries()) o[k] = typeof v === 'string' ? v.trim() : v; return o; }

/* =========================================================================
 * Views
 * ========================================================================= */
let route = { name: 'today', arg: null };
const viewState = { habitDate: null, statsRange: '30', statsFrom: null, statsTo: null, journalDate: null, journalPreview: false, recipeFilter: 'all', recipeQ: '', addingUnder: null, showDone: {} };

function itemMetaChips(it, { showList, showListCat } = {}) {
  const chips = [];
  const t = today();
  if (showList) chips.push(`<span class="chip cat-chip g${catColor(showListCat)}">${esc(showList)}</span>`);
  if (it.qty) chips.push(`<span class="chip">×&nbsp;${esc(it.qty)}</span>`);
  if (it.due && !it.repeat) {
    const cls = it.done ? '' : it.due < t ? 'danger' : it.due === t ? 'blue' : '';
    chips.push(`<span class="chip ${cls}">📅 ${it.due === t ? 'Today' : it.due === addDays(t, 1) ? 'Tomorrow' : esc(fmtShort(it.due))}${it.time ? ' ' + esc(fmtTime(it.time)) : ''}</span>`);
  } else if (it.time) chips.push(`<span class="chip blue">🕑 ${esc(fmtTime(it.time))}</span>`);
  if (it.repeat) chips.push(`<span class="chip blue" data-tip="Next: ${esc(fmtDate(it.due))}${it.done_at ? '\nLast done: ' + esc(it.done_at.replace('T', ' ')) : ''}">🔁 ${esc(describeRepeat(it.repeat, it.anchor, it.anchorDay))}${it.due ? ' · ' + (it.due === t ? 'today' : esc(fmtShort(it.due))) : ''}</span>`);
  if (it.rolled) chips.push(`<span class="chip warn" data-tip="Pushed forward ${it.rolled}×\nOriginal start: ${esc(fmtDate(it.ostart))}${it.odue ? '\nOriginally due: ' + esc(fmtDate(it.odue)) : ''}">↻ ${it.rolled}${it.odue ? ' · orig ' + esc(fmtShort(it.odue)) : ''}</span>`);
  if (it.remind && !it.done) chips.push(`<span class="chip" data-tip="Reminder">⏰ ${esc(it.remind.slice(0, 10) === t ? fmtTime(it.remind.slice(11)) : fmtShort(it.remind.slice(0, 10)) + ' ' + fmtTime(it.remind.slice(11)))}</span>`);
  if (it.prio === 'high') chips.push('<span class="chip danger">‼ High</span>');
  else if (it.prio === 'med') chips.push('<span class="chip warn">! Med</span>');
  (it.tags || []).forEach((tg) => chips.push(`<span class="chip">#${esc(tg)}</span>`));
  if (it.children?.length) { const p = progressOf(it.children); chips.push(`<span class="chip" data-tip="${p.done} of ${p.total} sub-items done"><span class="mini-progress"><span style="width:${p.total ? (p.done / p.total) * 100 : 0}%"></span></span> ${p.done}/${p.total}</span>`); }
  return chips.join('');
}
function itemActions(it, { noSub } = {}) {
  const cal = gcalLink(it);
  return `<div class="actions">
    ${noSub ? '' : `<button class="ghost" data-act="add-sub" data-id="${it.id}" data-tip="Add sub-item">＋</button>`}
    ${it.repeat || findItem(it.id)?.list.freq ? `<button class="ghost" data-act="anchor-item" data-id="${it.id}" data-tip="Set the repeat day${it.children?.length ? ' (for it and its sub-items)' : ''}">🔁</button>` : ''}
    ${!it.done ? `<button class="ghost" data-act="push-menu" data-id="${it.id}" data-tip="Push to later">⏭</button>` : ''}
    ${cal ? `<a class="btn ghost" href="${esc(cal)}" target="_blank" rel="noopener" data-tip="Add to Google Calendar">📆</a>` : ''}
    <button class="ghost" data-act="edit-item" data-id="${it.id}" data-tip="Edit">✎</button>
    <button class="ghost" data-act="del-item" data-id="${it.id}" data-tip="Delete">🗑</button>
  </div>`;
}
function renderTree(items, listId, opts = {}) {
  if (!items.length) return '';
  const hideDone = opts.hideDone;
  return `<ul class="items">${items.filter((it) => !(hideDone && it.done)).map((it) => `
    <li class="item ${it.done ? 'done' : ''}">
      <div class="item-row">
        <button class="twisty ${it.children?.length ? '' : 'none'}" data-act="collapse" data-id="${it.id}" aria-label="Expand">${it.collapsed ? '▶' : '▼'}</button>
        <button class="check ${it.repeat ? 'round' : ''} ${it.done ? 'on' : ''}" data-act="toggle" data-id="${it.id}" aria-label="${it.done ? 'Mark not done' : 'Mark done'}"></button>
        <div class="item-body">
          <div class="item-title">${mdInline(it.title)}</div>
          <div class="item-meta">${itemMetaChips(it)}</div>
          ${it.notes ? `<div class="item-notes">${mdInline(it.notes)}</div>` : ''}
        </div>
        ${itemActions(it)}
      </div>
      ${viewState.addingUnder === it.id ? `<form class="inline-add" data-form="add-sub" data-id="${it.id}"><input name="title" placeholder="Sub-item…" autocomplete="off" required><button class="primary">Add</button><button type="button" class="ghost" data-act="cancel-sub">✕</button></form>` : ''}
      ${it.children?.length && !it.collapsed ? renderTree(it.children, listId, opts) : ''}
    </li>`).join('')}</ul>`;
}

/* ----- Today ----- */
function viewToday() {
  const t = today();
  const dueItems = [], doneToday = [];
  for (const list of S.lists) {
    if (list.archived) continue;
    for (const { it, depth } of walk(list.items)) {
      if (it.done) { if (it.done_at?.startsWith(t)) doneToday.push({ it, list }); continue; }
      if (it.repeat && it.done_at?.startsWith(t)) doneToday.push({ it, list, chore: true });
      if ((it.due && it.due <= t) || (list.kind === 'today' && depth === 0 && !it.due)) dueItems.push({ it, list });
    }
  }
  dueItems.sort((a, b) => (a.it.time || '99').localeCompare(b.it.time || '99') || (b.it.prio === 'high') - (a.it.prio === 'high'));
  const timed = dueItems.filter((x) => x.it.time), untimed = dueItems.filter((x) => !x.it.time);
  const habits = sortedHabits().filter((h) => habitScheduled(h, t));
  const doneH = habits.filter((h) => habitDone(h, habitValue(t, h.id))).length;
  const qd = quoteOfDay(), pd = passageOfDay(), idm = idiomOfDay();
  const upcoming = [];
  for (const list of S.lists) { if (list.archived) continue; for (const { it } of walk(list.items)) if (!it.done && it.due > t && it.due <= addDays(t, 7) && (it.time || list.kind === 'appointments')) upcoming.push({ it, list }); }
  upcoming.sort((a, b) => (a.it.due + (a.it.time || '')).localeCompare(b.it.due + (b.it.time || '')));
  const row = ({ it, list }, done) => `
    <li class="item ${done ? 'done' : ''}"><div class="item-row">
      <button class="check ${it.repeat ? 'round' : ''} ${done ? 'on' : ''}" data-act="toggle" data-id="${it.id}" ${it.repeat && done ? 'disabled' : ''} aria-label="Toggle"></button>
      <div class="item-body"><div class="item-title">${mdInline(it.title)}</div><div class="item-meta">${itemMetaChips(it, { showList: list.title, showListCat: list.category })}</div></div>
      ${itemActions(it, { noSub: true })}
    </div></li>`;
  const p = periodInsights();
  return `
  <div class="page-head"><h1>${esc(fmtDate(t, { weekday: 'long', month: 'long', day: 'numeric' }))}</h1>
    <span class="sub">${dueItems.length ? plural(dueItems.length, 'thing') + ' to do' : 'All clear'} · ${doneH}/${habits.length} habits</span>
    <span class="spacer"></span><a class="btn" href="#/journal/${t}">📓 ${S.journal[t] ? 'Edit' : 'Write'} today’s journal</a></div>
  <form class="quickadd" data-form="quick"><input name="q" placeholder="Add anything…  e.g. “remind me daily to take prenatals at 9am”, “diapers to baby”, “dentist tomorrow at 3pm”" autocomplete="off"><button class="primary">Add</button></form>
  <div class="hint">Tip: “remind me every weekday at 7:30 to bathe” sets a habit reminder · “milk to groceries” adds to a list · “call mom in 30 min”</div>
  <div class="cols-2">
    <div>
      ${timed.length ? `<div class="card"><div class="card-head"><h2>📅 Schedule</h2></div><ul class="items">${timed.map((x) => row(x)).join('')}</ul></div>` : ''}
      <div class="card"><div class="card-head"><h2>To do</h2><span class="spacer"></span>${untimed.length ? `<button class="ghost small" data-act="push-all-tomorrow">⏭ Push all to tomorrow</button>` : ''}</div>
        ${untimed.length ? `<ul class="items">${untimed.map((x) => row(x)).join('')}</ul>` : '<div class="empty">Nothing due. Enjoy the day ✨</div>'}
        ${doneToday.length ? `<div class="section-label">Done today · ${doneToday.length}</div><ul class="items">${doneToday.map((x) => row(x, true)).join('')}</ul>` : ''}
      </div>
      ${upcoming.length ? `<div class="card"><div class="card-head"><h2>Next 7 days</h2></div><ul class="items">${upcoming.slice(0, 12).map((x) => row(x)).join('')}</ul></div>` : ''}
    </div>
    <div>
      ${qd ? `<div class="card quote-card"><div class="card-head"><h2>💬 Quote of the day</h2><span class="spacer"></span><button class="ghost small" data-act="shuffle" data-what="quote" data-tip="Show another">↻</button></div>
        <blockquote class="quote">${esc(qd.text)}</blockquote><div class="quote-by">— ${esc(qd.author || 'Unknown')}${qd.source ? `, <i>${esc(qd.source)}</i>` : ''}</div></div>` : ''}
      ${idm ? `<div class="card quote-card idiom-card"><div class="card-head"><h2>🗣️ Idiom of the day</h2><span class="spacer"></span><button class="ghost small" data-act="shuffle" data-what="idiom" data-tip="Show another">↻</button></div>
        <div class="idiom">${esc(idm.idiom)}</div><div class="idiom-meaning">${esc(idm.meaning)}</div>${idm.example ? `<blockquote class="quote passage idiom-example">${esc(idm.example)}</blockquote>` : ''}</div>` : ''}
      ${pd ? `<div class="card quote-card"><div class="card-head"><h2>📖 From your books</h2><span class="spacer"></span><button class="ghost small" data-act="shuffle" data-what="passage" data-tip="Show another">↻</button></div>
        <blockquote class="quote passage">${esc(pd.text)}</blockquote><div class="quote-by"><a href="#/book/${pd.book.id}">${esc(pd.book.title)}</a>${pd.book.author ? ' · ' + esc(pd.book.author) : ''}${pd.page ? ` · p. ${esc(pd.page)}` : ''}</div></div>`
        : S.books.length ? `<div class="card"><div class="faint small">📖 Save a favourite passage on one of your <a href="#/library">books</a> and one will show here each day.</div></div>` : ''}
      <div class="card"><div class="card-head"><h2>✅ Habits</h2><span class="spacer"></span><a class="btn ghost small" href="#/habits">Stats →</a></div>
        <div class="progress" style="margin-bottom:12px" data-tip="${doneH} of ${habits.length} done today"><span style="width:${habits.length ? (doneH / habits.length) * 100 : 0}%"></span></div>
        ${habitControls(habits, t, true)}
      </div>
      ${p.last ? `<div class="card"><div class="card-head"><h2>🌸 Cycle</h2><span class="spacer"></span><a class="btn ghost small" href="#/periods">Open →</a></div>
        <div class="small">${p.onNow ? `<span class="chip pink">Period · day ${p.day}</span>` : `Day ${p.day} of cycle`}${p.next ? ` · next ≈ <b>${esc(fmtShort(p.next))}</b> (${diffDays(t, p.next)}d)` : ''}</div></div>` : ''}
    </div>
  </div>`;
}
function habitGroups(habits) {
  const groups = [];
  for (const h of habits) { const tag = h.tag || 'Other'; let g = groups.find((x) => x.tag === tag); if (!g) groups.push((g = { tag, habits: [] })); g.habits.push(h); }
  return groups;
}
function habitTile(h, date) {
  const v = habitValue(date, h.id), done = habitDone(h, v);
  const sub = `${h.remind_at ? '⏰ ' + esc(fmtTime(h.remind_at)) : ''}`;
  if (h.kind === 'check') return `<button class="habit ${done ? 'done' : ''}" data-act="habit-toggle" data-id="${h.id}" data-date="${date}"><span class="check ${done ? 'on' : ''}" aria-hidden="true"></span><span class="hn">${esc(h.name)}${sub ? `<div class="hs">${sub}</div>` : ''}</span></button>`;
  if (h.kind === 'text') return `<div class="habit habit-text ${done ? 'done' : ''}"><span class="check ${done ? 'on' : ''}" aria-hidden="true"></span><span class="hn">${esc(h.name)}<input data-input="habit-text" data-id="${h.id}" data-date="${date}" value="${esc(v || '')}" placeholder="e.g. yoga, walk…"></span></div>`;
  const step = h.target >= 100 ? 50 : h.target >= 20 ? 10 : 1;
  return `<div class="habit ${done ? 'done' : ''}"><span class="check ${done ? 'on' : ''}" aria-hidden="true"></span><span class="hn">${esc(h.name)}<div class="hs">${h.kind === 'count_max' ? '≤' : '≥'} ${h.target} ${esc(h.unit || '')} ${sub}</div></span>
    <span class="habit-count"><button type="button" data-act="habit-step" data-id="${h.id}" data-date="${date}" data-step="-${step}">−</button><input inputmode="decimal" data-input="habit-num" data-id="${h.id}" data-date="${date}" value="${esc(v ?? '')}" aria-label="${esc(h.name)}"><button type="button" data-act="habit-step" data-id="${h.id}" data-date="${date}" data-step="${step}">＋</button></span></div>`;
}
/* Each group's colour is tied to the group (order of first appearance across all habits), not to what is on screen. */
const HABIT_GROUP_COLORS = 6;
function habitGroupColor(tag) {
  const tags = [];
  for (const h of [...S.habits].sort((x, y) => x.sort - y.sort)) { const t = h.tag || 'Other'; if (!tags.includes(t)) tags.push(t); }
  const i = Math.max(0, tags.indexOf(tag || 'Other'));
  return (i % HABIT_GROUP_COLORS) + 1;
}
function habitControls(habits, date, compact) {
  if (!habits.length) return '<div class="empty">No habits scheduled. <a href="#/habits">Add some</a>.</div>';
  return habitGroups(habits).map((g) => {
    const done = g.habits.filter((h) => habitDone(h, habitValue(date, h.id))).length;
    const all = done === g.habits.length;
    const c = habitGroupColor(g.tag);
    if (compact) {
      // Today: colour-banded groups with a small title, never collapsed.
      return `<div class="hband g${c}"><div class="hband-title"><span>${esc(g.tag)}</span><span class="hband-count ${all ? 'all' : ''}">${done}/${g.habits.length}${all ? ' ✓' : ''}</span></div>
        <div class="habit-grid" style="grid-template-columns:1fr">${g.habits.map((h) => habitTile(h, date)).join('')}</div></div>`;
    }
    const col = !!S.settings.habitCollapsed[g.tag];
    return `<div class="hgroup g${c}">
      <button class="hgroup-head" data-act="habit-group" data-tag="${esc(g.tag)}" aria-expanded="${!col}"><span class="tw">${col ? '▶' : '▼'}</span><span class="gdot" aria-hidden="true"></span><span class="grow">${esc(g.tag)}</span>
        <span class="mini-progress"><span style="width:${(done / g.habits.length) * 100}%"></span></span><span class="hg-count ${all ? 'all' : ''}">${done}/${g.habits.length}${all ? ' ✓' : ''}</span></button>
      ${col ? '' : `<div class="habit-grid">${g.habits.map((h) => habitTile(h, date)).join('')}</div>`}
    </div>`;
  }).join('');
}

/* ----- Lists ----- */
const catById = (id) => S.categories.find((c) => c.id === id);
const catColor = (catId) => catById(catId)?.color || 1;
const SWATCHES = [1, 2, 3, 4, 5, 6];
const sortedCats = () => [...S.categories].sort((a, b) => a.sort - b.sort);
function listCard(l) {
  const p = progressOf(l.items); const open = p.total - p.done;
  let meta = open ? plural(open, 'open item') : 'Empty';
  if (l.freq) {
    const due = [...walk(l.items)].filter(({ it }) => !it.done && it.due && it.due <= today()).length;
    const next = [...walk(l.items)].map(({ it }) => it).filter((it) => !it.done && it.due).sort((a, b) => a.due.localeCompare(b.due))[0];
    meta = `${plural(l.items.length, 'chore')}${due ? ` · <span class="chip blue">${due} due today</span>` : next ? ` · next ${esc(fmtShort(next.due))}` : ''}`;
  } else if (p.done) meta += ` · ${p.done} done`;
  return `<a class="card list-card cat-card g${catColor(l.category)}" href="#/list/${l.id}"><div class="lc-icon">${esc(l.icon || KINDS[l.kind]?.icon || '📝')}</div><div class="lc-title">${esc(l.title)}</div><div class="lc-meta">${meta}</div>${p.total && !l.freq ? `<div class="progress" style="margin-top:10px;height:5px"><span style="width:${(p.done / p.total) * 100}%"></span></div>` : ''}</a>`;
}
function viewLists() {
  const live = S.lists.filter((l) => !l.archived);
  const archived = S.lists.filter((l) => l.archived);
  const cats = sortedCats();
  const allCollapsed = cats.every((c) => c.collapsed);
  return `<div class="page-head"><h1>Lists</h1><span class="spacer"></span>
    <button class="ghost" data-act="cat-collapse-all">${allCollapsed ? '▼ Expand all' : '▶ Collapse all'}</button>
    <button data-act="keep-import" data-tip="Bring in Google Keep checklists and notes">⬇ Import from Keep</button><button data-act="new-cat">＋ Category</button><button class="primary" data-act="new-list">＋ New list</button></div>
  ${cats.map((c, i) => {
    const ls = live.filter((l) => l.category === c.id).sort(c.chores ? (a, b) => freqRank(a.freq) - freqRank(b.freq) || a.sort - b.sort : (a, b) => a.sort - b.sort);
    const open = ls.reduce((n, l) => n + openCount(l), 0);
    return `<section class="cat g${c.color || 1}">
      <div class="cat-head">
        <button class="cat-toggle" data-act="cat-collapse" data-id="${c.id}" aria-expanded="${!c.collapsed}"><span class="tw">${c.collapsed ? '▶' : '▼'}</span><span class="cat-icon">${esc(c.icon || '')}</span><span class="cat-name">${esc(c.name)}</span><span class="faint small">${plural(ls.length, 'list')}${open ? ` · ${open} open` : ''}</span></button>
        <span class="spacer"></span>
        <span class="cat-tools"><button class="ghost small" data-act="new-list" data-cat="${c.id}">＋ ${c.chores ? 'Frequency' : 'List'}</button><button class="ghost" data-act="cat-move" data-id="${c.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} data-tip="Move up">↑</button><button class="ghost" data-act="cat-move" data-id="${c.id}" data-dir="1" ${i === cats.length - 1 ? 'disabled' : ''} data-tip="Move down">↓</button><button class="ghost" data-act="edit-cat" data-id="${c.id}" data-tip="Rename / delete category">✎</button></span>
      </div>
      ${c.collapsed ? '' : ls.length ? `<div class="grid">${ls.map(listCard).join('')}</div>` : '<div class="empty small">No lists here yet.</div>'}
    </section>`;
  }).join('')}
  ${archived.length ? `<div class="section-label">Archived</div><div class="card flush">${archived.map((l) => `<div class="item-row"><span class="grow">${esc(l.icon || '')} ${esc(l.title)}</span><button class="ghost" data-act="unarchive-list" data-id="${l.id}">Restore</button><button class="ghost danger" data-act="delete-list" data-id="${l.id}">Delete forever</button></div>`).join('')}</div>` : ''}`;
}
function viewList(id) {
  const l = listById(id);
  if (!l) return `<div class="empty">List not found. <a href="#/lists">Back to lists</a></div>`;
  const p = progressOf(l.items);
  const shopping = l.kind === 'shopping' || l.kind === 'grocery';
  const cat = catById(l.category);
  return `<div class="page-head"><a class="btn ghost cat-back g${cat?.color || 1}" href="#/lists">← ${esc(cat ? cat.name : 'Lists')}</a><h1>${esc(l.icon || '')} ${esc(l.title)}</h1>
    <span class="sub">${p.total - p.done} open · ${p.done} done</span><span class="spacer"></span>
    ${shopping ? `<button data-act="uncheck-all" data-id="${l.id}" data-tip="Uncheck everything to reuse the list">↺ Reuse</button>` : ''}
    ${p.done ? `<button data-act="clear-done" data-id="${l.id}">Clear done</button>` : ''}
    ${l.freq ? `<button data-act="anchor-list" data-id="${l.id}" data-tip="Pick the weekday / date for every chore in this list">🔁 Set day for all</button>` : ''}
    <button data-act="bulk-add" data-id="${l.id}" data-tip="Paste a plain-text list; it’s converted into items">📋 Bulk add</button>
    <button data-act="edit-list" data-id="${l.id}">✎ Edit</button></div>
  ${l.freq ? `<div class="hint" style="margin-top:-8px">Every chore here repeats <b>${esc(repeatLabel(l.freq).toLowerCase())}</b>. Tick it off and it comes back on its next date (shown on Today when due).</div>` : ''}
  ${isGoalKind(l.kind) ? `<div class="hint" style="margin-top:-8px">Each top-level item is a goal; add sub-items as its tasks. Set a due date as the goal's target. See progress on <a href="#/goals">Goals</a>.</div>` : ''}
  <form class="quickadd" data-form="add-item" data-id="${l.id}"><input name="title" placeholder="${shopping ? 'Add item… (e.g. “Rice 5kg”)' : isGoalKind(l.kind) ? 'New goal…' : 'Add item…'}" autocomplete="off" required>${shopping ? '<input name="qty" placeholder="Qty" style="max-width:100px;flex:none">' : `<input name="due" type="date" style="max-width:160px;flex:none" title="${l.freq ? 'First due (default today)' : 'Due date (optional)'}">`}<button class="primary">Add</button></form>
  <div class="card flush">${l.items.length ? renderTree(shopping ? [...l.items.filter((i) => !i.done), ...l.items.filter((i) => i.done)] : l.freq ? [...l.items].sort((a, b) => (a.due || '9').localeCompare(b.due || '9')) : l.items, l.id) : '<div class="empty">Nothing here yet.</div>'}</div>`;
}

/* ----- Goals ----- */
function viewGoals() {
  const goalLists = S.lists.filter((l) => isGoalKind(l.kind) && !l.archived);
  const t = today();
  const card = (g, l) => {
    const p = progressOf(g.children || []);
    const pct = p.total ? Math.round((p.done / p.total) * 100) : g.done ? 100 : 0;
    const next = [...walk(g.children || [])].map((x) => x.it).filter((x) => !x.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 4);
    const overdue = g.due && g.due < t && !g.done;
    const span = g.due && g.ostart ? diffDays(g.ostart, g.due) : null;
    const elapsed = g.ostart ? diffDays(g.ostart, t) : null;
    return `<div class="card">
      <div class="card-head"><button class="check ${g.done ? 'on' : ''}" data-act="toggle" data-id="${g.id}"></button><h2 class="grow" style="margin:0">${esc(g.title)}</h2><span class="chip">${esc(l.icon || '')} ${esc(l.title)}</span><button class="ghost" data-act="edit-item" data-id="${g.id}">✎</button></div>
      <div class="row" style="margin-bottom:6px"><div class="progress grow" data-tip="${p.done}/${p.total} tasks done"><span style="width:${pct}%"></span></div><b>${pct}%</b></div>
      <div class="kv row wrap" style="gap:14px">
        <span>Started <b>${esc(fmtDate(g.ostart || g.start))}</b>${g.start && g.ostart && g.start !== g.ostart ? ` (restarted ${esc(fmtShort(g.start))})` : ''}</span>
        <span>Target <b>${g.due ? esc(fmtDate(g.due)) : '—'}</b>${g.odue && g.odue !== g.due ? ` <span class="chip warn" data-tip="Original target date">orig ${esc(fmtShort(g.odue))}</span>` : ''}</span>
        ${g.rolled ? `<span>Pushed <b>${g.rolled}×</b></span>` : ''}
        ${elapsed != null && span ? `<span>${elapsed >= 0 ? `Day ${elapsed + 1} of ${span + 1}` : ''}</span>` : ''}
        ${overdue ? '<span class="chip danger">Past target</span>' : ''}
      </div>
      ${next.length ? `<div class="section-label">Next up</div><ul class="items">${next.map((it) => `<li class="item"><div class="item-row"><button class="check" data-act="toggle" data-id="${it.id}"></button><div class="item-body"><div class="item-title">${mdInline(it.title)}</div><div class="item-meta">${itemMetaChips(it)}</div></div>${itemActions(it)}</div></li>`).join('')}</ul>` : ''}
      ${viewState.addingUnder === g.id ? `<form class="inline-add" data-form="add-sub" data-id="${g.id}"><input name="title" placeholder="Task…" required><button class="primary">Add</button><button type="button" class="ghost" data-act="cancel-sub">✕</button></form>` : `<button class="ghost small" data-act="add-sub" data-id="${g.id}">＋ Add task</button> <a class="btn ghost small" href="#/list/${l.id}">All tasks →</a>`}
    </div>`;
  };
  const goals = goalLists.flatMap((l) => l.items.map((g) => ({ g, l })));
  const active = goals.filter((x) => !x.g.done), done = goals.filter((x) => x.g.done);
  return `<div class="page-head"><h1>Goals</h1><span class="sub">Progress, timelines and original dates</span><span class="spacer"></span><button class="primary" data-act="new-goal">＋ New goal</button></div>
  ${active.length ? active.map((x) => card(x.g, x.l)).join('') : '<div class="card empty">No goals yet. Create a learning or health goal, then add tasks under it. Unfinished tasks roll forward automatically and the goal’s target date stretches with them — the original start and target dates are always kept.</div>'}
  ${done.length ? `<div class="section-label">Completed</div>${done.map((x) => card(x.g, x.l)).join('')}` : ''}`;
}

/* ----- Habits ----- */
function rangeDates() {
  const t = today();
  const r = viewState.statsRange;
  if (r === 'custom' && viewState.statsFrom && viewState.statsTo) return [viewState.statsFrom, viewState.statsTo];
  if (r === 'month') return [t.slice(0, 8) + '01', t];
  if (r === 'lastmonth') { const d = parseYmd(t.slice(0, 8) + '01'); d.setDate(0); return [ymd(d).slice(0, 8) + '01', ymd(d)]; }
  if (r === 'year') return [t.slice(0, 5) + '01-01', t];
  return [addDays(t, -(Number(r) - 1)), t];
}
function viewHabits() {
  const date = viewState.habitDate || today();
  const habits = sortedHabits().filter((h) => habitScheduled(h, date));
  const [from, to] = rangeDates();
  const st = habitStats(from, to);
  const days = Math.min(st.days, 120);
  const heatDates = Array.from({ length: days }, (_, i) => addDays(to, -i));
  const all = habitGroups(sortedHabits()).flatMap((g) => g.habits);
  const order = all.map((h) => h.id);
  st.res.sort((a, b) => order.indexOf(a.h.id) - order.indexOf(b.h.id));
  return `<div class="page-head"><h1>Habits</h1><span class="spacer"></span><button data-act="export-tracker">⬇ tracker.csv</button><button class="primary" data-act="new-habit">＋ Habit</button></div>
  <div class="card">
    <div class="card-head"><button class="ghost" data-act="habit-day" data-delta="-1" aria-label="Previous day">‹</button><h2 style="margin:0">${date === today() ? 'Today' : esc(fmtDate(date))}</h2><button class="ghost" data-act="habit-day" data-delta="1" aria-label="Next day" ${date >= today() ? 'disabled' : ''}>›</button>${date !== today() ? '<button class="ghost small" data-act="habit-day" data-delta="0">Today</button>' : ''}<span class="spacer"></span><span class="muted small">${habits.filter((h) => habitDone(h, habitValue(date, h.id))).length}/${habits.length} done</span></div>
    ${habitControls(habits, date)}
  </div>
  <div class="card">
    <div class="card-head row wrap"><h2 style="margin:0">Completion</h2><span class="spacer"></span>
      ${[['7', '7d'], ['14', '14d'], ['30', '30d'], ['90', '90d'], ['month', 'This month'], ['lastmonth', 'Last month'], ['year', 'This year'], ['custom', 'Custom']].map(([k, l]) => `<button class="chip ${viewState.statsRange === k ? 'on' : ''}" data-act="stats-range" data-range="${k}">${l}</button>`).join('')}
    </div>
    ${viewState.statsRange === 'custom' ? `<div class="row" style="margin-bottom:12px"><input type="date" data-input="stats-from" value="${from}"> → <input type="date" data-input="stats-to" value="${to}" max="${today()}"></div>` : ''}
    <div class="hero">
      <div class="stat"><div class="v">${Math.round(st.overall * 100)}%</div><div class="l">overall completion</div></div>
      <div class="stat"><div class="v">${st.perfect}</div><div class="l">perfect days</div></div>
      <div class="stat"><div class="v">${st.days}</div><div class="l">days · ${esc(fmtShort(from))} – ${esc(fmtShort(to))}</div></div>
    </div>
    <div class="bars" role="table" aria-label="Completion rate by habit">
      ${st.res.map((r, i) => `${i === 0 || (st.res[i - 1].h.tag || 'Other') !== (r.h.tag || 'Other') ? `<div class="bars-group">${esc(r.h.tag || 'Other')}</div>` : ''}<div role="cell">${esc(r.h.name)}</div>
        <div class="bar-track" role="cell" data-tip="${esc(r.h.name)}\n${r.done} of ${r.sched} scheduled days (${Math.round(r.rate * 100)}%)\nCurrent streak ${r.cur} · longest ${r.longest}"><div class="bar-fill" style="width:${Math.max(r.rate * 100, 0.5)}%"></div></div>
        <div class="bar-val" role="cell">${Math.round(r.rate * 100)}% · ${r.done}/${r.sched}${r.cur > 1 ? ` · 🔥${r.cur}` : ''}</div>`).join('')}
    </div>
  </div>
  <div class="card"><div class="card-head"><h2 style="margin:0">Tracker</h2><span class="muted small">${days < st.days ? `latest ${days} days` : ''} · same layout as <code>habits/tracker.csv</code></span></div>
    <div class="heat-wrap"><table class="heat"><thead><tr><th></th>${all.map((h) => `<th scope="col">${esc(h.name)}</th>`).join('')}</tr></thead><tbody>
      ${heatDates.map((d) => `<tr><th scope="row">${esc(fmtDate(d, { weekday: 'short', month: 'numeric', day: 'numeric' }))}</th>${all.map((h) => {
        const v = habitValue(d, h.id), sch = habitScheduled(h, d), dn = habitDone(h, v);
        const partial = !dn && v !== undefined && v !== '' && h.kind !== 'check';
        const label = h.kind === 'check' ? (dn ? '✓' : '') : v ?? '';
        return `<td class="${!sch ? 'na' : dn ? 'd2' : partial ? 'd1' : ''}" data-tip="${esc(h.name)} · ${esc(fmtDate(d))}\n${!sch ? 'Not scheduled' : dn ? 'Done' : partial ? 'Partial' : 'Not done'}${v !== undefined && h.kind !== 'check' ? ': ' + esc(v) + ' ' + esc(h.unit || '') : ''}" data-act="heat-cell" data-id="${h.id}" data-date="${d}" style="cursor:pointer;font-size:${String(label).length > 3 ? 9 : 11}px">${esc(String(label).slice(0, 5))}</td>`;
      }).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="row small muted" style="margin-top:8px;gap:14px"><span><span class="chip" style="background:var(--heat-2);color:var(--accent-ink)">✓</span> done</span><span><span class="chip" style="background:var(--heat-1)">&nbsp;</span> partial</span><span><span class="chip" style="background:var(--heat-0)">&nbsp;</span> not done</span><span>Click a cell to jump to that day.</span></div>
  </div>
  <div class="card"><div class="card-head"><h2 style="margin:0">Manage habits & reminders</h2></div>
    <div class="muted small" style="margin-bottom:10px">Each habit reminds you <b>once</b> at its time. Ticking it off cancels that day's reminder; it only reminds again if you press Snooze.</div>
    <table class="simple"><thead><tr><th>Habit</th><th>Group</th><th>Type</th><th>Reminder</th><th>Days</th><th></th></tr></thead><tbody>
    ${habitGroups(S.habits.slice().sort((a, b) => a.sort - b.sort)).flatMap((g) => g.habits).map((h, i, arr) => `<tr class="${h.enabled ? '' : 'faint'}"><td>${esc(h.name)}${h.enabled ? '' : ' (paused)'}</td><td class="small">${esc(h.tag || '—')}</td><td class="small">${h.kind === 'check' ? 'Checkmark' : h.kind === 'text' ? 'Note' : (h.kind === 'count_max' ? '≤ ' : '≥ ') + h.target + ' ' + esc(h.unit || '')}</td>
      <td><input type="time" value="${esc(h.remind_at || '')}" data-input="habit-remind" data-id="${h.id}" style="padding:3px 6px"></td><td class="small">${h.days === 'daily' ? 'Every day' : esc(h.days.replace(/,/g, ', '))}</td>
      <td style="white-space:nowrap"><button class="ghost" data-act="habit-move" data-id="${h.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="ghost" data-act="habit-move" data-id="${h.id}" data-dir="1" ${i === arr.length - 1 ? 'disabled' : ''}>↓</button><button class="ghost" data-act="edit-habit" data-id="${h.id}">✎</button></td></tr>`).join('')}
    </tbody></table>
    ${notifyPermission() !== 'granted' ? `<div class="row" style="margin-top:12px"><button data-act="ask-notify">🔔 Enable notifications</button><span class="faint small">Otherwise reminders only appear inside this page.</span></div>` : ''}
  </div>`;
}

/* ----- Recipes ----- */
const RECIPE_TEMPLATE = `## Ingredients
-
-

## Steps
1.
2.

## Notes
`;
const TABLE_TEMPLATE = `| Ingredient | Amount | Notes |
|---|---|---|
|  |  |  |
`;
function viewRecipes() {
  const q = viewState.recipeQ.toLowerCase(), f = viewState.recipeFilter;
  const rs = S.recipes.filter((r) => (f === 'all' || r.audience === f) && (!q || (r.title + ' ' + (r.tags || []).join(' ') + ' ' + r.body).toLowerCase().includes(q))).sort((a, b) => a.title.localeCompare(b.title));
  return `<div class="page-head"><h1>Recipes</h1><span class="spacer"></span><button class="primary" data-act="new-recipe">＋ Recipe</button></div>
  <div class="row wrap" style="margin-bottom:14px">${[['all', 'All'], ['baby', '🍼 Baby'], ['adult', '🍽️ Adult']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="recipe-filter" data-f="${k}">${l}</button>`).join('')}<span class="spacer"></span><input type="search" placeholder="Search recipes, ingredients…" data-input="recipe-q" value="${esc(viewState.recipeQ)}"></div>
  ${rs.length ? `<div class="grid">${rs.map((r) => `<a class="card list-card" href="#/recipe/${r.id}"><div class="lc-icon">${r.audience === 'baby' ? '🍼' : '🍽️'}</div><div class="lc-title">${esc(r.title)}</div><div class="lc-meta">${[r.age, r.servings && r.servings + ' servings', r.prep_minutes && r.prep_minutes + ' min'].filter(Boolean).map(esc).join(' · ')}</div><div class="item-meta" style="margin-top:6px">${(r.tags || []).map((t) => `<span class="chip">#${esc(t)}</span>`).join('')}</div></a>`).join('')}</div>` : '<div class="card empty">No recipes yet. Add one with a simple list, a table, or just links.</div>'}`;
}
function viewRecipe(id) {
  const r = S.recipes.find((x) => x.id === id);
  if (!r) return '<div class="empty">Recipe not found. <a href="#/recipes">Back</a></div>';
  return `<div class="page-head"><a class="btn ghost" href="#/recipes">← Recipes</a><h1>${esc(r.title)}</h1><span class="spacer"></span><button data-act="recipe-to-grocery" data-id="${r.id}" data-tip="Add the ingredient list to Groceries">🛒 To groceries</button><button data-act="edit-recipe" data-id="${r.id}">✎ Edit</button></div>
  <div class="card">
    <div class="row wrap" style="margin-bottom:8px"><span class="chip ${r.audience === 'baby' ? 'pink' : 'blue'}">${r.audience === 'baby' ? '🍼 Baby' : '🍽️ Adult'}</span>${r.age ? `<span class="chip">Age ${esc(r.age)}</span>` : ''}${r.servings ? `<span class="chip">${esc(r.servings)} servings</span>` : ''}${r.prep_minutes ? `<span class="chip">⏱ ${esc(r.prep_minutes)} min</span>` : ''}${(r.tags || []).map((t) => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
    ${r.links?.length ? `<div class="section-label">Links</div><ul>${r.links.map((u) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70))}</a></li>`).join('')}</ul>` : ''}
    <div class="md">${renderMarkdown(r.body)}</div>
  </div>`;
}

/* ----- Periods ----- */
const FLOWS = ['spotting', 'light', 'medium', 'heavy'];
const SYMPTOMS = ['cramps', 'headache', 'bloating', 'fatigue', 'mood', 'acne', 'back pain', 'tender breasts', 'cravings', 'nausea'];
function viewPeriods() {
  const p = periodInsights();
  const t = today();
  const maxLen = Math.max(35, ...p.cycles.map((c) => c.length));
  return `<div class="page-head"><h1>Cycle</h1><span class="spacer"></span>${p.onNow ? `<button data-act="period-end" data-id="${p.last.id}">Period ended today</button>` : ''}<button class="primary" data-act="new-period">＋ Log period</button></div>
  <div class="cols-2"><div>
    <div class="card"><div class="hero">
      <div class="stat"><div class="cycle-ring">${p.day ?? '—'}</div><div class="l">${p.onNow ? 'day of period' : 'cycle day'}</div></div>
      <div class="stat"><div class="v">${p.next ? esc(fmtShort(p.next)) : '—'}</div><div class="l">next period${p.next ? ` · in ${diffDays(t, p.next)} days` : ''}${p.estimated && p.next ? ' (est. 28d)' : ''}</div></div>
      <div class="stat"><div class="v">${p.avg ?? '—'}</div><div class="l">avg cycle (days)</div></div>
      <div class="stat"><div class="v">${p.avgLen ?? '—'}</div><div class="l">avg period (days)</div></div>
    </div>
    ${p.fertile ? `<div class="small muted">Estimated fertile window: <b>${esc(fmtShort(p.fertile.start))} – ${esc(fmtShort(p.fertile.end))}</b>. Predictions are rough averages, not medical advice.</div>` : '<div class="small muted">Log at least two periods to see cycle averages and predictions.</div>'}
    </div>
    ${p.cycles.length ? `<div class="card"><div class="card-head"><h2 style="margin:0">Cycle length</h2></div><div class="bars">${p.cycles.slice(-12).reverse().map((c) => `<div>${esc(fmtDate(c.start, { month: 'short', day: 'numeric', year: '2-digit' }))}</div><div class="bar-track" data-tip="Cycle starting ${esc(fmtDate(c.start))}: ${c.length} days"><div class="bar-fill" style="width:${(c.length / maxLen) * 100}%"></div></div><div class="bar-val">${c.length} d</div>`).join('')}</div></div>` : ''}
  </div>
  <div class="card"><div class="card-head"><h2 style="margin:0">History</h2></div>
    ${p.ps.length ? `<table class="simple"><thead><tr><th>Start</th><th>Length</th><th>Flow</th><th></th></tr></thead><tbody>${[...p.ps].reverse().map((x) => `<tr><td>${esc(fmtDate(x.start_date, { month: 'short', day: 'numeric', year: 'numeric' }))}</td><td>${x.end_date ? diffDays(x.start_date, x.end_date) + 1 + ' d' : '<span class="chip pink">ongoing</span>'}</td><td class="small">${esc(x.flow || '')}${x.symptoms?.length ? `<div class="faint">${esc(x.symptoms.join(', '))}</div>` : ''}</td><td><button class="ghost" data-act="edit-period" data-id="${x.id}">✎</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">No periods logged yet.</div>'}
  </div></div>`;
}

/* ----- Settings ----- */
function viewSettings() {
  const bytes = new Blob([localStorage.getItem(KEY) || '']).size;
  const perm = notifyPermission();
  const tm = themeMode(), tt = themeTimes(), pin = !!S.settings.journalPin;
  return `<div class="page-head"><h1>Settings</h1></div>
  ${syncSettingsCard()}
  <div class="card"><h2>Appearance</h2>
    <div class="row wrap">${THEMES.map(([m, icon, label]) => `<button class="chip ${tm === m ? 'on' : ''}" data-act="theme-mode" data-m="${m}">${icon} ${label}</button>`).join('')}</div>
    ${tm === 'time' ? `<div class="row wrap" style="margin-top:10px"><label class="field">Dark from<input type="time" data-input="theme-dark" value="${tt.dark}"></label><label class="field">Light from<input type="time" data-input="theme-light" value="${tt.light}"></label></div>` : ''}
    <p class="muted small">System follows your Mac or phone’s light/dark setting automatically. By time switches to dark in the evening.</p>
  </div>
  <div class="card"><h2>Journal lock</h2>
    ${hasCrypto() ? `<div class="row wrap">${pin ? '<span>Passcode: <b>set</b></span><button data-act="passcode">Change passcode</button><button data-act="passcode-remove">Remove</button><button data-act="lock-all">🔒 Lock all entries</button>' : '<span>No passcode yet.</span><button class="primary" data-act="passcode">Set 4-digit passcode</button>'}</div>
    ${pin ? `<label class="row" style="margin-top:10px"><input type="checkbox" data-input="lock-new" ${S.settings.lockNewEntries ? 'checked' : ''}> Lock new entries automatically</label>` : ''}
    <p class="muted small">Locked entries are encrypted in storage and in exports. The journal locks again after 5 minutes idle or when you reload. If you forget the passcode, locked entries can’t be recovered.</p>` : '<p class="muted small">Open the app from http://127.0.0.1:4317 (not as a file) to use the journal lock.</p>'}
  </div>
  <div class="card"><h2>Reminders</h2>
    <div class="row wrap"><span>Notifications: <b>${perm === 'granted' ? 'On' : perm === 'denied' ? 'Blocked in browser settings' : perm === 'unsupported' ? 'Not supported' : 'Off'}</b></span>${perm === 'default' ? '<button data-act="ask-notify">Enable</button>' : ''}<button data-act="test-reminder">Send test reminder</button></div>
    <p class="muted small">${NATIVE ? 'The Android app delivers reminders as phone notifications, even when it’s closed, with Done and Snooze buttons.' : 'Reminders work while a Daily Prophet tab is open (pin it). Each one fires once; it only comes back if you snooze it. The Android app delivers them with the app closed.'}</p>
  </div>
  <div class="card"><h2>Tasks</h2>
    <label class="row"><input type="checkbox" data-input="setting-rollover" ${S.settings.rollover ? 'checked' : ''}> Roll unfinished tasks forward to today each morning (original dates are kept)</label>
    <div class="muted small" style="margin-top:6px">${S.rolloverLog.length} pushes logged · <button class="ghost small" data-act="show-rollover-log">View log</button></div>
  </div>
  <div class="card"><h2>Google Calendar</h2>
    <p class="muted small">Without a server this page can’t sign in to Google, so it links up two ways. To <b>add</b> an item to Google Calendar, use the 📆 button on any item with a date (it opens Google Calendar pre-filled). To <b>bring events in</b>, import an .ics file: Google Calendar → Settings → Import &amp; export → Export, or open a calendar's settings and download its “Secret address in iCal format”.</p>
    <div class="row wrap"><label class="btn">📥 Import .ics<input type="file" accept=".ics,text/calendar" data-input="ics-file" hidden></label>
    <label class="field grow" style="max-width:360px">Calendar email/ID for 📆 links (optional)<input data-input="setting-calendar" value="${esc(S.settings.calendarId || '')}" placeholder="you@gmail.com"></label></div>
  </div>
  <div class="card"><h2>Data</h2>
    <p class="muted small">Everything lives in this browser’s local storage (${(bytes / 1024).toFixed(1)} KB). Back up regularly. The ZIP export is the exact Markdown/CSV folder layout planned for Google Drive.</p>
    <div class="row wrap"><button class="primary" data-act="export-zip">⬇ Export DailyProphet folder (.zip)</button><button data-act="export-json">⬇ Backup (.json)</button><label class="btn">⬆ Restore backup<input type="file" accept=".json,application/json" data-input="import-json" hidden></label><button data-act="export-tracker">⬇ tracker.csv</button><button data-act="keep-import">⬇ Import from Google Keep</button></div>
    <div class="row" style="margin-top:14px"><button class="danger" data-act="reset-all">Erase everything…</button></div>
  </div>`;
}

/* ----- Journal lock: entries encrypted with AES-GCM, key derived from a 4-digit passcode (PBKDF2) ----- */
const JL = { key: null, cache: {}, timer: null };
const LOCK_IDLE_MS = 5 * 60 * 1000;
const hasCrypto = () => !!(window.crypto && crypto.subtle);
function b64(buf) { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(pin, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encJSON(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
async function decJSON(key, enc) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(enc.iv) }, key, unb64(enc.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function keyFromPin(pin) {
  const p = S.settings.journalPin; if (!p) return null;
  try { const key = await deriveKey(pin, p.salt); return (await decJSON(key, p.check)) === 'dp-ok' ? key : null; } catch { return null; }
}
function touchJournalLock() { clearTimeout(JL.timer); if (JL.key) JL.timer = setTimeout(lockJournal, LOCK_IDLE_MS); }
function lockJournal() { JL.key = null; JL.cache = {}; clearTimeout(JL.timer); if (route.name === 'journal') render(); }
async function unlockWith(key) {
  JL.key = key; JL.cache = {};
  for (const [d, j] of Object.entries(S.journal)) if (j.locked && j.enc) {
    try { JL.cache[d] = await decJSON(key, j.enc); } catch { JL.cache[d] = { body: '⚠️ This entry could not be decrypted.', tags: [] }; }
  }
  touchJournalLock();
}
function entryView(d) {
  const j = S.journal[d]; if (!j) return null;
  if (!j.locked) return j;
  const c = JL.cache[d];
  return c ? { ...j, body: c.body || '', tags: c.tags || [] } : { ...j, body: '', tags: [], sealed: true };
}
const PIN_INPUT = (name, label) => `<label class="field">${label}<input name="${name}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" minlength="4" autocomplete="off" required class="pin-input" placeholder="••••"></label>`;
function askPin(onOK) {
  if (!hasCrypto()) { toast('Journal lock needs the page opened from http://127.0.0.1 or https.'); return; }
  openModal('Enter journal passcode', `${PIN_INPUT('pin', 'Passcode')}<div class="pin-err" id="pinErr"></div>`, (d) => {
    (async () => {
      const key = await keyFromPin(d.pin);
      if (!key) { const e = $('#pinErr'); if (e) e.textContent = 'Wrong passcode.'; const i = $('#modalForm input[name=pin]'); if (i) { i.value = ''; i.focus(); } return; }
      closeModal(); await unlockWith(key); if (onOK) await onOK(); render();
    })();
    return false;
  }, { submitLabel: 'Unlock' });
}
function passcodeModal(then) {
  if (!hasCrypto()) { toast('Journal lock needs the page opened from http://127.0.0.1 or https.'); return; }
  const has = !!S.settings.journalPin;
  openModal(has ? 'Change journal passcode' : 'Set journal passcode', `<div class="form-grid">
    ${has ? `<div class="full">${PIN_INPUT('old', 'Current passcode')}</div>` : ''}
    ${PIN_INPUT('pin', 'New 4-digit passcode')}${PIN_INPUT('pin2', 'Repeat new passcode')}
    <p class="faint small full">Locked entries are encrypted with this passcode. <b>If you forget it, locked entries can’t be recovered</b>, so keep it somewhere safe. A 4-digit code keeps entries private from people using this computer, not from a determined attacker.</p>
    <div class="pin-err full" id="pinErr"></div></div>`, (d) => {
    const err = (m) => { const e = $('#pinErr'); if (e) e.textContent = m; };
    if (!/^\d{4}$/.test(d.pin)) { err('Use exactly 4 digits.'); return false; }
    if (d.pin !== d.pin2) { err('The two new passcodes don’t match.'); return false; }
    (async () => {
      let oldKey = null;
      if (has) { oldKey = await keyFromPin(d.old); if (!oldKey) { err('Current passcode is wrong.'); return; } }
      try {
        const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
        const key = await deriveKey(d.pin, salt);
        for (const j of Object.values(S.journal)) if (j.locked && j.enc) j.enc = await encJSON(key, await decJSON(oldKey, j.enc));
        S.settings.journalPin = { salt, check: await encJSON(key, 'dp-ok') };
        closeModal(); await unlockWith(key); save();
        toast(has ? 'Passcode changed. Locked entries were re-encrypted.' : 'Passcode set. Use 🔓 Lock entry on any journal entry.');
        if (then) { await then(); render(); }
      } catch (e2) { err('Could not change passcode: ' + e2.message); }
    })();
    return false;
  }, { submitLabel: has ? 'Change passcode' : 'Set passcode' });
}
function removePasscodeModal() {
  openModal('Remove journal passcode', `${PIN_INPUT('pin', 'Current passcode')}<p class="faint small">All locked entries will be decrypted and stored as normal entries.</p><div class="pin-err" id="pinErr"></div>`, (d) => {
    (async () => {
      const key = await keyFromPin(d.pin);
      if (!key) { $('#pinErr').textContent = 'Wrong passcode.'; return; }
      for (const j of Object.values(S.journal)) if (j.locked && j.enc) { const c = await decJSON(key, j.enc); j.body = c.body || ''; j.tags = c.tags || []; delete j.enc; j.locked = false; }
      S.settings.journalPin = null; S.settings.lockNewEntries = false;
      closeModal(); lockJournal(); save(); toast('Passcode removed; entries unlocked.');
    })();
    return false;
  }, { submitLabel: 'Remove passcode' });
}
async function lockEntry(d) {
  const j = S.journal[d]; if (!j || j.locked) return;
  const c = { body: j.body || '', tags: j.tags || [] };
  j.enc = await encJSON(JL.key, c); j.locked = true; j.body = ''; j.tags = [];
  JL.cache[d] = c; touchJournalLock(); save();
  toast('Entry locked 🔒');
}
async function lockAllEntries() {
  let n = 0;
  for (const [d, j] of Object.entries(S.journal)) if (!j.locked) { const c = { body: j.body || '', tags: j.tags || [] }; j.enc = await encJSON(JL.key, c); j.locked = true; j.body = ''; j.tags = []; JL.cache[d] = c; n++; }
  save(); toast(`Locked ${plural(n, 'entry')}.`);
}
function withJournalKey(fn) {
  if (!S.settings.journalPin) return passcodeModal(fn);
  if (!JL.key) return askPin(fn);
  return fn();
}
async function writeJournal(date, patch) {
  const existing = S.journal[date];
  const j = existing || { mood: null, tags: [], body: '' };
  if ('mood' in patch) j.mood = patch.mood;
  const content = {};
  if ('body' in patch) content.body = patch.body;
  if ('tags' in patch) content.tags = patch.tags;
  const lock = j.locked || (!existing && S.settings.lockNewEntries && S.settings.journalPin);
  if (lock) {
    if (!JL.key) { toast('Unlock the journal to write.'); return; }
    const c = { body: '', tags: [], ...(JL.cache[date] || {}), ...content };
    JL.cache[date] = c;
    j.locked = true; j.body = ''; j.tags = []; j.enc = await encJSON(JL.key, c);
    if (!c.body && !c.tags.length && !j.mood) { delete S.journal[date]; delete JL.cache[date]; } else S.journal[date] = j;
    touchJournalLock();
  } else {
    Object.assign(j, content);
    if (!j.body && !j.mood && !(j.tags || []).length) delete S.journal[date]; else S.journal[date] = j;
  }
  save(true);
  const el = $('#journalSaved'); if (el) el.textContent = 'Saved ' + new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + (j.locked ? ' · 🔒 encrypted' : '');
}
let jPending = {};
const flushJournal = debounce(async () => { const p = jPending; jPending = {}; for (const [d, patch] of Object.entries(p)) await writeJournal(d, patch); }, 400);
function saveJournal(date, patch) { jPending[date] = { ...(jPending[date] || {}), ...patch }; flushJournal(); }

/* ----- Journal view ----- */
const MOODS = [[1, '😞'], [2, '😕'], [3, '😐'], [4, '🙂'], [5, '😄']];
function viewJournal(date) {
  const d = date || viewState.journalDate || today();
  viewState.journalDate = d;
  const raw = S.journal[d];
  const pinSet = !!S.settings.journalPin;
  const lockNew = S.settings.lockNewEntries && pinSet;
  const sealed = !JL.key && ((raw && raw.locked) || (!raw && lockNew));
  const j = entryView(d) || { mood: null, tags: [], body: '' };
  const entries = Object.keys(S.journal).sort().reverse();
  const q = (viewState.journalQ || '').toLowerCase();
  const shown = entries.filter((k) => { if (!q) return true; const e = entryView(k); return !e.sealed && ((e.body || '').toLowerCase().includes(q) || (e.tags || []).join(' ').toLowerCase().includes(q)); });
  const lockedCount = entries.filter((k) => S.journal[k].locked).length;
  let streak = 0; for (let k = today(); S.journal[k]; k = addDays(k, -1)) streak++;
  const nav = `<div class="card-head"><a class="btn ghost" href="#/journal/${addDays(d, -1)}">‹</a><input type="date" value="${d}" data-input="journal-date" max="${today()}"><a class="btn ghost ${d >= today() ? 'hidden' : ''}" href="#/journal/${addDays(d, 1)}">›</a><h2 style="margin:0 0 0 6px" class="grow">${esc(fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</h2></div>`;
  const editor = sealed
    ? `<div class="locked-panel"><div class="lock-icon">🔒</div><div>${raw ? 'This entry is locked.' : 'New entries are locked automatically.'}</div><button class="primary" data-act="journal-unlock">Enter passcode</button></div>`
    : `<div class="row wrap" style="margin-bottom:10px"><span class="muted small">Mood</span><div class="mood">${MOODS.map(([v, e]) => `<button class="${j.mood === v ? 'on' : ''}" data-act="journal-mood" data-v="${v}" data-date="${d}">${e}</button>`).join('')}</div>
        <span class="spacer"></span>
        ${raw ? (raw.locked ? `<button class="chip on" data-act="journal-unlock-entry" data-date="${d}" data-tip="Stored encrypted. Click to store it unencrypted again.">🔒 Locked</button>` : `<button class="chip" data-act="journal-lock" data-date="${d}" data-tip="Encrypt this entry with your passcode">🔓 Lock entry</button>`) : ''}
        <button class="chip ${viewState.journalPreview ? 'on' : ''}" data-act="journal-preview">${viewState.journalPreview ? 'Edit' : 'Preview'}</button></div>
      ${viewState.journalPreview ? `<div class="md">${renderMarkdown(j.body) || '<div class="faint">Nothing written yet.</div>'}</div>` : `<textarea class="journal-text" data-input="journal-body" data-date="${d}" placeholder="What happened today? Wins, worries, things to remember…  (Markdown works: **bold**, - lists, | tables |)">${esc(j.body)}</textarea>`}
      <label class="field" style="margin-top:10px">Tags (comma separated)<input data-input="journal-tags" data-date="${d}" value="${esc((j.tags || []).join(', '))}" placeholder="baby, work, gratitude"></label>
      <div class="faint small" style="margin-top:8px" id="journalSaved">${raw ? 'Saved automatically' + (raw.locked ? ' · 🔒 encrypted' : '') : lockNew ? 'This entry will be locked when saved.' : ''}</div>`;
  return `<div class="page-head"><h1>Journal</h1><span class="sub">${plural(entries.length, 'entry')}${lockedCount ? ` · ${lockedCount} locked` : ''}${streak > 1 ? ` · 🔥 ${streak}-day streak` : ''}</span><span class="spacer"></span>
    ${pinSet ? (JL.key ? '<button data-act="journal-lock-now" data-tip="Locks again automatically after 5 minutes idle">🔒 Lock journal</button>' : lockedCount || lockNew ? '<button data-act="journal-unlock">🔓 Unlock</button>' : '') : ''}</div>
  <div class="cols-2">
    <div class="card">${nav}${editor}</div>
    <div class="card"><div class="card-head"><h2 style="margin:0">Entries</h2><span class="spacer"></span><input type="search" placeholder="Search…" data-input="journal-q" value="${esc(viewState.journalQ || '')}" style="width:140px"></div>
      ${shown.length ? shown.slice(0, 60).map((k) => { const e = entryView(k); return `<a class="entry-link" href="#/journal/${k}" ${k === d ? 'style="background:var(--surface-2)"' : ''}><div class="row"><b>${esc(fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</b><span class="spacer"></span>${S.journal[k].locked ? '🔒 ' : ''}${MOODS.find((m) => m[0] === S.journal[k].mood)?.[1] || ''}</div><div class="faint small">${e.sealed ? 'Locked' : esc((e.body || '').slice(0, 90))}</div></a>`; }).join('') : '<div class="empty">No entries yet.</div>'}
    </div>
  </div>`;
}

/* ----- Library: quotes, books, passages ----- */
/* Pick from a list with a seed (FNV-1a hash). The seed decides how often the pick changes. */
function seededPick(arr, seed, shift) {
  if (!arr.length) return null;
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; // mix so consecutive minutes land far apart
  return arr[((h >>> 0) + (shift || 0)) % arr.length];
}
const dailyPick = (arr, salt, shift) => seededPick(arr, today() + salt, shift);
const allQuotes = () => S.quotes.concat(S.settings.starterQuotes ? STARTER_QUOTES : []);
// Seeded on the current date + time to the minute: a new quote each time you land on Today (same one within a minute).
/* Seeded on the date + time to the minute: something new each time you land on Today
   (steady within a minute), never the same item twice in a row. */
function rotatingPick(kind, items, shift = 0) {
  if (!items.length) return null;
  const minute = `${today()}T${nowHM()}`;
  const key = `dp.last.${kind}`;
  let last = {};
  try { last = JSON.parse(localStorage.getItem(key) || '{}'); } catch { /* ignore */ }
  let it;
  if (last.minute === minute && last.shift === shift) it = items.find((x) => x.id === last.id);
  if (!it) {
    it = seededPick(items, `${minute}|${kind}`, shift);
    if (items.length > 1 && it.id === last.id) it = items[(items.indexOf(it) + 1) % items.length];
    localStorage.setItem(key, JSON.stringify({ minute, shift, id: it.id }));
  }
  return it;
}
const quoteOfDay = () => rotatingPick('quote', allQuotes(), viewState.quoteShift || 0);
const allIdioms = () => (S.idioms || []).concat(S.settings.starterIdioms === false ? [] : STARTER_IDIOMS);
const idiomOfDay = () => rotatingPick('idiom', allIdioms(), viewState.idiomShift || 0);
const allPassages = () => S.books.flatMap((b) => (b.passages || []).map((p) => ({ ...p, book: b })));
const passageOfDay = () => dailyPick(allPassages(), 'passage', viewState.passageShift);
/* Bulk quotes: blocks separated by a blank line; optional trailing "— Author[, Source]". */
function parseQuoteBlocks(text) {
  const strip = (t) => t.trim().replace(/^["“”'‘’«»]+|["“”'‘’«»]+$/g, '').trim();
  return String(text || '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return null;
    let by = '';
    const attr = /^(?:—|–|-{1,2}|~)\s*(.+)$/;
    const last = lines[lines.length - 1];
    if (lines.length > 1 && attr.test(last)) { by = attr.exec(last)[1]; lines.pop(); }
    else { const m = /^(.*?[^\s])\s+(?:—|–|--|~)\s*([^—–~]{2,80})$/.exec(lines[lines.length - 1]); if (m) { lines[lines.length - 1] = m[1]; by = m[2]; } }
    const body = strip(lines.join('\n'));
    if (!body) return null;
    const [author, ...src] = by.split(/,\s*/);
    return { text: body, author: (author || '').trim(), source: src.join(', ').trim() };
  }).filter(Boolean);
}
function importQuotes(text) {
  const have = S.quotes.map((q) => quoteKey(q.text));
  let added = 0, dup = 0;
  for (const q of parseQuoteBlocks(text)) {
    const k = quoteKey(q.text);
    if (!k || have.some((h) => sameQuote(h, k))) { dup++; continue; }
    have.push(k);
    S.quotes.push({ id: uid('q'), ...q, fav: false, added: today() });
    added++;
  }
  return { added, dup };
}
/* ----- Goodreads: import the library export CSV (Goodreads → My Books → Import and export → Export library) ----- */
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  const src = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}
const grDate = (s) => { const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec((s || '').trim()); return m ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : null; };
const grText = (s) => (s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const goodreadsUrl = (b) => (b.goodreadsId ? `https://www.goodreads.com/book/show/${encodeURIComponent(b.goodreadsId)}` : `https://www.goodreads.com/search?q=${encodeURIComponent([b.title, b.author].filter(Boolean).join(' '))}`);
function importGoodreads(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('the file is empty');
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => head.indexOf(name);
  const need = ['title', 'author'];
  if (!need.every((n) => col(n) >= 0)) throw new Error('this doesn’t look like a Goodreads export (no Title/Author columns)');
  const get = (r, name) => { const i = col(name); return i >= 0 ? (r[i] || '').trim() : ''; };
  const norm = (t) => (t || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  let added = 0, updated = 0;
  for (const r of rows.slice(1)) {
    const title = get(r, 'title'); if (!title) continue;
    const shelf = get(r, 'exclusive shelf');
    const status = shelf === 'currently-reading' ? 'reading' : shelf === 'to-read' ? 'want' : 'read';
    const rating = Number(get(r, 'my rating')) || null;
    const review = grText(get(r, 'my review')), priv = grText(get(r, 'private notes'));
    const shelves = get(r, 'bookshelves').split(',').map((x) => x.trim()).filter((x) => x && !['read', 'to-read', 'currently-reading'].includes(x));
    const g = {
      goodreadsId: get(r, 'book id') || null, title, author: get(r, 'author'), status, rating,
      finished: status === 'read' ? grDate(get(r, 'date read')) : null, added: grDate(get(r, 'date added')) || today(),
      isbn: get(r, 'isbn13').replace(/[^0-9X]/gi, '') || get(r, 'isbn').replace(/[^0-9X]/gi, '') || null,
      pages: Number(get(r, 'number of pages')) || null, year: Number(get(r, 'original publication year') || get(r, 'year published')) || null,
      tags: shelves,
    };
    const notes = [review, priv && `**Private notes:** ${priv}`].filter(Boolean).join('\n\n');
    const existing = S.books.find((b) => (g.goodreadsId && b.goodreadsId === g.goodreadsId) || (norm(b.title) === norm(title) && norm(b.author) === norm(g.author)));
    if (existing) {
      // Goodreads is the source for shelf/rating/dates; your passages and notes here are kept.
      Object.assign(existing, { goodreadsId: g.goodreadsId || existing.goodreadsId, status: g.status, rating: g.rating ?? existing.rating, finished: g.finished || existing.finished, isbn: g.isbn || existing.isbn, pages: g.pages || existing.pages, year: g.year || existing.year, tags: g.tags.length ? g.tags : existing.tags || [] });
      if (!existing.notes && notes) existing.notes = notes;
      updated++;
    } else {
      S.books.push({ id: uid('b'), ...g, started: null, notes, passages: [] });
      added++;
    }
  }
  S.settings.goodreadsImported = nowLocal();
  return { added, updated };
}
/* ----- Fuzzy quote matching ----- */
// Compare letters and digits only: spacing, punctuation, quote marks, case and accents never matter.
const quoteKey = (t) => (t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
// Allowed typos grow with length but stay small, so a dropped "not" in a short quote is never merged.
const editBudget = (len) => (len < 15 ? 0 : len < 40 ? 1 : len < 100 ? 2 : Math.min(5, Math.floor(len * 0.03)));
function withinEdits(a, b, k) {
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > k) return false;
  let prev = new Array(m + 1).fill(Infinity), cur = new Array(m + 1).fill(Infinity);
  for (let j = 0; j <= Math.min(m, k); j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur.fill(Infinity);
    if (i <= k) cur[0] = i;
    let best = cur[0];
    for (let j = Math.max(1, i - k); j <= Math.min(m, i + k); j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > k) return false;
    [prev, cur] = [cur, prev];
  }
  return prev[m] <= k;
}
function sameQuote(ka, kb) {
  if (ka === kb) return !!ka;
  if (ka.replace(/[^0-9]/g, '') !== kb.replace(/[^0-9]/g, '')) return false; // "Rule 1" ≠ "Rule 2"
  const k = editBudget(Math.min(ka.length, kb.length));
  return k > 0 && withinEdits(ka, kb, k);
}
let quoteGroupCache = { sig: null, groups: [] };
/* Groups of near-identical quotes (each group in original order). */
function quoteGroups() {
  const keys = S.quotes.map((q) => quoteKey(q.text));
  const sig = S.quotes.map((q) => q.id).join(',') + '|' + keys.join('|');
  if (quoteGroupCache.sig === sig) return quoteGroupCache.groups;
  const parent = keys.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const order = keys.map((_, i) => i).sort((x, y) => keys[x].length - keys[y].length);
  for (let a = 0; a < order.length; a++) {
    const i = order[a], ki = keys[i], k = editBudget(ki.length);
    for (let b = a + 1; b < order.length; b++) {
      const j = order[b];
      if (keys[j].length - ki.length > k) break;
      if (find(i) !== find(j) && sameQuote(ki, keys[j])) parent[find(j)] = find(i);
    }
  }
  const byRoot = new Map();
  S.quotes.forEach((q, i) => { const r = find(i); if (!byRoot.has(r)) byRoot.set(r, []); byRoot.get(r).push(q); });
  quoteGroupCache = { sig, groups: [...byRoot.values()] };
  return quoteGroupCache.groups;
}
const duplicateQuoteCount = () => S.quotes.length - quoteGroups().length;
/* Keep one copy per group: the favourite if any, else the oldest; it inherits a missing author/source. */
function dedupPlan() {
  return quoteGroups().filter((g) => g.length > 1).map((g) => {
    const keep = g.find((q) => q.fav) || g[0];
    return { keep, drop: g.filter((q) => q !== keep) };
  });
}
function dedupQuotes() {
  const plan = dedupPlan();
  const dropIds = new Set();
  for (const { keep, drop } of plan) for (const q of drop) {
    if (!keep.author && q.author) keep.author = q.author;
    if (!keep.source && q.source) keep.source = q.source;
    if (q.fav) keep.fav = true;
    dropIds.add(q.id);
  }
  S.quotes = S.quotes.filter((q) => !dropIds.has(q.id));
  return dropIds.size;
}
function dedupModal() {
  const plan = dedupPlan();
  if (!plan.length) { toast('No duplicate quotes found.'); return; }
  const n = plan.reduce((a, p) => a + p.drop.length, 0);
  const line = (q, kept) => `<div class="dedup-q ${kept ? 'kept' : 'dropped'}"><span class="dedup-mark">${kept ? '✓ keep' : '✕ remove'}</span><span>${esc(q.text)}${q.author ? ` <span class="faint">— ${esc(q.author)}</span>` : ''}${q.fav ? ' ★' : ''}</span></div>`;
  openModal(`Remove ${plural(n, 'duplicate')}?`, `<p class="muted small" style="margin-top:0">${plural(plan.length, 'quote')} appear more than once (ignoring spacing, punctuation, quote marks, capitals and small typos). One copy of each stays.</p>
    <div class="dedup-list">${plan.map((p) => `<div class="dedup-group">${line(p.keep, true)}${p.drop.map((q) => line(q, false)).join('')}</div>`).join('')}</div>`,
  () => { const removed = dedupQuotes(); save(); toast(`Removed ${plural(removed, 'duplicate quote')}. ${plural(S.quotes.length, 'quote')} left.`); },
  { submitLabel: `Remove ${plural(n, 'duplicate')}` });
}
/* ----- Google Keep import: Google Takeout zip / note JSON files, or pasted checklist text ----- */
async function readZip(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error(`${file.name} is not a zip file`);
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || off === 0xffffffff) throw new Error('this zip is too large to open in the browser — unzip it and choose the .json files from Takeout/Keep instead');
  const dec = new TextDecoder();
  const entries = [];
  for (let n = 0; n < count && dv.getUint32(off, true) === 0x02014b50; n++) {
    const nameLen = dv.getUint16(off + 28, true), extraLen = dv.getUint16(off + 30, true), commLen = dv.getUint16(off + 32, true);
    entries.push({ name: dec.decode(buf.subarray(off + 46, off + 46 + nameLen)), method: dv.getUint16(off + 10, true), csize: dv.getUint32(off + 20, true), local: dv.getUint32(off + 42, true) });
    off += 46 + nameLen + extraLen + commLen;
  }
  const read = async (e) => {
    const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const data = buf.subarray(start, start + e.csize);
    if (e.method === 0) return dec.decode(data);
    if (e.method === 8) {
      if (!('DecompressionStream' in window)) throw new Error('this browser can’t unzip files — unzip it and choose the .json files instead');
      return dec.decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    throw new Error('unsupported zip compression');
  };
  return { entries, read };
}
/* Gather Keep note JSON (Takeout: Takeout/Keep/<note>.json) from zips and/or loose .json files. */
async function keepNotesFromFiles(files) {
  const notes = [];
  const take = (name, text) => { try { const j = JSON.parse(text); if (j && (j.listContent || j.textContent !== undefined || j.title !== undefined)) notes.push({ file: name, j }); } catch { /* not a note */ } };
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const z = await readZip(f);
      for (const e of z.entries) if (/\.json$/i.test(e.name) && !/\/$/.test(e.name)) take(e.name, await z.read(e));
    } else if (/\.json$/i.test(f.name)) take(f.name, await f.text());
  }
  return notes;
}
function importKeepNotes(notes, { category, useLabels, includeArchived, includeText }) {
  const catByName = (n) => S.categories.find((c) => c.name.toLowerCase() === n.toLowerCase() || slugify(c.name) === slugify(n));
  const seen = new Set(S.lists.map((l) => l.keepId).filter(Boolean));
  const seenNotes = new Set([...S.lists.flatMap((l) => [...walk(l.items)].map(({ it }) => it.keepId))].filter(Boolean));
  const usec = (v) => { const n = Number(v); return n ? ymd(new Date(n / 1000)) : today(); };
  let lists = 0, items = 0, texts = 0, skipped = 0;
  let textList = null;
  for (const { file, j } of notes) {
    const keepId = String(j.createdTimestampUsec || '') + ':' + (file.split('/').pop() || '');
    if (j.isTrashed || (j.isArchived && !includeArchived)) { skipped++; continue; }
    const labels = (j.labels || []).map((x) => x.name).filter(Boolean);
    const cat = (useLabels && labels.map(catByName).find(Boolean)) || catById(category) || sortedCats()[0];
    const created = usec(j.createdTimestampUsec);
    if (Array.isArray(j.listContent) && j.listContent.length) {
      if (seen.has(keepId)) { skipped++; continue; }
      const title = (j.title || '').trim() || (j.listContent[0].text || 'Keep list').slice(0, 40);
      const its = j.listContent.filter((x) => (x.text || '').trim()).map((x) => newItem(x.text.trim(), { done: !!x.isChecked, done_at: x.isChecked ? nowLocal() : null, start: created, ostart: created }));
      S.lists.push({ id: uid('l'), title, kind: cat.chores ? 'chores' : cat.id === 'shopping' ? 'shopping' : 'custom', category: cat.id, freq: cat.chores ? 'weekly' : null, icon: j.isPinned ? '📌' : '📝', sort: S.lists.length, archived: false, created, keepId, items: cat.chores ? its.map((it) => ({ ...it, repeat: 'weekly', due: today() })) : its });
      seen.add(keepId); lists++; items += its.length;
    } else if (includeText && ((j.textContent || '').trim() || (j.title || '').trim())) {
      if (seenNotes.has(keepId)) { skipped++; continue; }
      if (!textList) {
        textList = S.lists.find((l) => l.keepNotes && !l.archived);
        if (!textList) { textList = { id: uid('l'), title: 'Keep notes', kind: 'custom', category: catById('tasks') ? 'tasks' : sortedCats()[0].id, icon: '🗒️', sort: S.lists.length, archived: false, created: today(), keepNotes: true, items: [] }; S.lists.push(textList); }
      }
      const body = (j.textContent || '').trim();
      textList.items.push(newItem((j.title || '').trim() || body.split('\n')[0].slice(0, 80), { notes: (j.title || '').trim() ? body : body.split('\n').slice(1).join('\n'), tags: labels.map(slugify), start: created, ostart: created, keepId }));
      seenNotes.add(keepId); texts++;
    } else skipped++;
  }
  return { lists, items, texts, skipped };
}
/* ----- Plain text → list: bullets, tick-boxes, indentation, section headers, comma lists,
   quantities (shopping) and dates (tasks). Returns plain nodes; nodesToItems() makes real items. ----- */
const QTY_UNITS = '(?:kg|kgs|g|gm|gms|grams?|lb|lbs|pounds?|oz|ounces?|l|ltr|litres?|liters?|ml|cups?|tbsp|tsp|packs?|packets?|pkts?|pcs|pieces?|dozen|doz|bottles?|cans?|jars?|box(?:es)?|bags?|bunch(?:es)?|loaf|loaves|rolls?|cartons?|tins?|tubs?|sachets?)';
const RE_QTY_LEAD = new RegExp(`^(\\d+(?:[.,/]\\d+)?\\s*(?:x|×)?\\s*${QTY_UNITS}?\\.?)\\s+(?:of\\s+)?(.*[a-z].*)$`, 'i');
const RE_QTY_TRAIL_X = /^(.*?[a-z].*?)\s*[-–:,]?\s*(?:x|×)\s*(\d+(?:[.,]\d+)?)$/i;
const RE_QTY_TRAIL_X2 = /^(.*?[a-z].*?)\s+(\d+(?:[.,]\d+)?)\s*(?:x|×)$/i;
const RE_QTY_TRAIL_UNIT = new RegExp(`^(.*?[a-z].*?)\\s*[-–:,]?\\s+(\\d+(?:[.,/]\\d+)?\\s*${QTY_UNITS}\\.?)$`, 'i');
const RE_QTY_PAREN = /^(.*?[a-z].*?)\s*\(([^)]*\d[^)]*)\)$/i;
function splitQty(t) {
  let m;
  if ((m = RE_QTY_TRAIL_X.exec(t)) || (m = RE_QTY_TRAIL_X2.exec(t))) return { title: m[1].trim(), qty: m[2] };
  if ((m = RE_QTY_TRAIL_UNIT.exec(t)) || (m = RE_QTY_PAREN.exec(t))) return { title: m[1].trim(), qty: m[2].trim() };
  if ((m = RE_QTY_LEAD.exec(t))) return { title: m[2].trim(), qty: m[1].replace(/\s*(x|×)\s*$/i, '').trim() };
  return { title: t, qty: '' };
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function inferYear(m, d, y) {
  if (y) return `${String(y).length === 2 ? '20' + y : y}-${pad(m)}-${pad(d)}`;
  const t = today(); let iso = `${t.slice(0, 4)}-${pad(m)}-${pad(d)}`;
  if (diffDays(iso, t) > 60) iso = `${Number(t.slice(0, 4)) + 1}-${pad(m)}-${pad(d)}`;
  return iso;
}
function extractWhen(t) {
  let due = null, time = null, m;
  const cut = (x) => { t = t.replace(x, ' '); };
  const tm = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?!\w)|\bat\s+(\d{1,2}):(\d{2})\b|\b(noon)\b/i.exec(t);
  if (tm) { const p = parseTime(tm[0]); if (p) { time = p.hm; cut(tm[0]); } }
  if ((m = /\b(?:due|by|on)?\s*(today|tonight)\b/i.exec(t))) { due = today(); cut(m[0]); }
  else if ((m = /\b(?:due|by|on)?\s*tomorrow\b/i.exec(t))) { due = addDays(today(), 1); cut(m[0]); }
  else if ((m = /\b(?:due|by|on)?\s*(\d{4}-\d{2}-\d{2})\b/i.exec(t))) { due = m[1]; cut(m[0]); }
  else if ((m = /\b(?:due|by|on)\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/i.exec(t)) || (m = /(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(t))) { if (+m[1] <= 12 && +m[2] <= 31) { due = inferYear(+m[1], +m[2], m[3]); cut(m[0]); } }
  else if ((m = new RegExp(`\\b(?:due|by|on)?\\s*(${MONTHS.join('|')})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`, 'i').exec(t))) { due = inferYear(MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1, +m[2], m[3]); cut(m[0]); }
  else if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join('|')})[a-z]*\\.?(?:\\s+(\\d{4}))?\\b`, 'i').exec(t))) { due = inferYear(MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1, +m[1], m[3]); cut(m[0]); }
  else if ((m = /\b(?:due|by|on|next|this)\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i.exec(t))) { const target = DOW.indexOf(m[1].toLowerCase()); let d = addDays(today(), 1); while (parseYmd(d).getDay() !== target) d = addDays(d, 1); due = d; cut(m[0]); }
  if (time && !due) due = today();
  t = t.replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/\s*[-–—,:(]\s*$/, '').replace(/^\s*[-–—,:)]\s*/, '').trim();
  return { title: t, due, time };
}
const BULLET_RE = /^(?:[-*+•▪◦‣·–—]|\(?\d{1,3}[.)]|\(?[a-hA-H][.)](?=\s))\s+/;
const BOX_RE = /^(?:\[( |x|X|✓|✔|-)\]|([☐□◻○◯❏])|([☑☒✅✓✔■●✗✘]))\s*/;
/* Nesting comes from indentation, and from headings: Markdown "#…######" nest by level, and a
   "Section:" / **Section** line groups what follows until a blank line or the next heading. */
function parseBulkList(text, { qty = false, dates = false } = {}) {
  const isRow = (l) => /^\s*>?\s*\|.*\|\s*$/.test(l || ''), isSep = (l) => /^\s*>?\s*\|[\s:|-]+\|\s*$/.test(l || '');
  // drop Markdown table header rows (the row right above a |---|---| separator)
  const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n').filter((l, i, all) => !(isRow(l) && !isSep(l) && isSep(all[i + 1])));
  const nonEmpty = lines.filter((l) => l.trim() && !/^\s*(```|~~~)/.test(l)).length;
  const root = [], stack = [{ ind: -1, node: { children: root } }];
  const H = []; // active headings: { level, node, soft }
  const mk = (raw, done, heading) => {
    let title = raw.trim(), prio = null;
    if (!heading) {
      if (/^(!{1,3}|‼)\s*/.test(title)) { prio = 'high'; title = title.replace(/^(!{1,3}|‼)\s*/, ''); }
      if (/\s*(!{2,3}|\((?:urgent|high|important)\))$/i.test(title)) { prio = 'high'; title = title.replace(/\s*(!{2,3}|\((?:urgent|high|important)\))$/i, ''); }
    }
    const n = { title, done, qty: '', due: null, time: null, prio, heading: !!heading, children: [] };
    if (!heading && qty) Object.assign(n, splitQty(n.title));
    if (!heading && dates) Object.assign(n, extractWhen(n.title));
    if (!n.title) n.title = title;
    return n;
  };
  const place = (ind, node) => {
    while (stack.length > 1 && ind <= stack[stack.length - 1].ind) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ ind, node });
  };
  const openHeading = (level, title, soft) => {
    while (H.length && H[H.length - 1].level >= level) H.pop();
    const node = mk(title, false, true);
    place(H.length * 1000, node);
    H.push({ level, node, soft });
  };
  let inFence = false;
  for (const raw of lines) {
    if (/^\s*(```|~~~)/.test(raw)) { inFence = !inFence; continue; }
    if (!raw.trim()) { const top = H[H.length - 1]; if (top && top.soft && top.node.children.length) H.pop(); continue; }
    let ind = raw.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length;
    let t = raw.trim(), done = false, bullet = false, m;
    if (!inFence) {
      // blockquotes: strip "> " but keep their own indentation
      while ((m = /^>\s?/.exec(t))) t = t.slice(m[0].length);
      if ((m = /^(#{1,6})\s+(.+?)\s*#*$/.exec(t))) { openHeading(m[1].length, m[2], false); continue; }
      // tables: skip separator rows; a row becomes "cell — cell"
      if (/^\|.*\|$/.test(t)) {
        if (/^\|[\s:|-]+\|$/.test(t)) continue;
        t = t.slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean).join(' — ');
        if (!t) continue;
      }
      for (let guard = 0; guard < 3; guard++) {
        let hit = false;
        if ((m = BULLET_RE.exec(t))) { t = t.slice(m[0].length); bullet = hit = true; }
        if ((m = BOX_RE.exec(t)) && m[0]) { done = done || !!m[3] || (!!m[1] && m[1] !== ' ' && m[1] !== '-'); t = t.slice(m[0].length); bullet = hit = true; }
        if (!hit) break;
      }
      if (/^~~.+~~$/.test(t)) { t = t.slice(2, -2); done = true; }
      if (!bullet && ((m = /^\*\*(.+?)\*\*:?$/.exec(t)) || (m = /^__(.+?)__:?$/.exec(t)) || (m = /^([^:]{1,60}):$/.exec(t)))) { openHeading(7 + ind, m[1].trim(), true); continue; }
    }
    t = t.trim();
    if (!t) continue;
    const eff = H.length * 1000 + ind;
    const parts = t.split(/\s*;\s*|,\s+/).map((x) => x.trim()).filter(Boolean);
    const splitIt = !/\]\(/.test(t) && parts.length > 1 && parts.every((x) => x.length <= 40) && (qty || (!bullet && nonEmpty === 1 && parts.length > 2));
    if (splitIt) parts.forEach((x) => place(eff, mk(x, done)));
    else place(eff, mk(t, done));
  }
  return root;
}
/* Rich paste (Google Docs, Apple Notes, Word/OneNote, Notion, web pages) → indented Markdown. */
function htmlToListText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,meta,title,link,head').forEach((e) => e.remove());
  const out = [];
  const LIST = new Set(['UL', 'OL']);
  const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'LI', 'PRE', 'HR']);
  const boldStyle = (el) => /font-weight:\s*(bold|[6-9]00)/i.test(el.getAttribute?.('style') || '');
  const strikeStyle = (el) => /line-through/i.test(el.getAttribute?.('style') || '');
  const inline = (node) => {
    let s = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { s += c.textContent; continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (LIST.has(t) || t === 'INPUT') continue;
      if (t === 'BR') { s += ' '; continue; }
      const inner = inline(c);
      if (t === 'A' && /^https?:/i.test(c.getAttribute('href') || '') && inner.trim()) s += `[${inner.trim()}](${c.getAttribute('href')})`;
      else if (['S', 'DEL', 'STRIKE'].includes(t) || strikeStyle(c)) s += inner.trim() ? `~~${inner.trim()}~~` : '';
      else if ((t === 'STRONG' || (t === 'B' && !/font-weight:\s*normal/i.test(c.getAttribute('style') || '')) || (t === 'SPAN' && boldStyle(c))) && inner.trim()) s += `**${inner.trim()}**`;
      else if ((t === 'EM' || t === 'I') && inner.trim()) s += `*${inner.trim()}*`;
      else s += inner;
    }
    return s.replace(/\s+/g, ' ');
  };
  const doneOf = (li) => {
    const cb = li.querySelector('input[type=checkbox]');
    if (cb && cb.closest('li') === li) return cb.checked || cb.hasAttribute('checked');
    const ac = li.getAttribute('aria-checked') || li.querySelector('[aria-checked]')?.getAttribute('aria-checked');
    if (ac) return ac === 'true';
    if (/checked|done|complete/i.test(li.className || '') && /check/i.test(li.className || '')) return /(^|\s|-)checked|done|complete/i.test(li.className);
    if (strikeStyle(li) || li.querySelector('s,del,strike')?.textContent.trim() === li.textContent.trim()) return true;
    return null;
  };
  const isChecklist = (li) => !!li.querySelector('input[type=checkbox]') || li.hasAttribute('aria-checked') || /check/i.test((li.className || '') + ' ' + (li.parentElement?.className || ''));
  const levelOf = (el, fallback) => {
    const al = el.getAttribute('aria-level'); if (al) return Math.max(0, +al - 1);
    const st = el.getAttribute('style') || '';
    let m = /mso-list:[^;]*level(\d+)/i.exec(st); if (m) return +m[1] - 1;
    m = /lst-kix_[a-z0-9]+-(\d+)/i.exec(el.className || el.parentElement?.className || ''); if (m) return +m[1];
    return fallback;
  };
  const strip = (t) => t.replace(/^~~(.*)~~$/, '$1');
  const list = (el, depth) => {
    for (const li of el.children) {
      if (LIST.has(li.tagName)) { list(li, depth + 1); continue; } // <ul> directly inside <ul>
      if (li.tagName !== 'LI') continue;
      const lvl = levelOf(li, depth);
      let text = inline(li).trim();
      let done = doneOf(li);
      if (done === null && /^~~.+~~$/.test(text)) done = true;
      if (done) text = strip(text);
      if (text) out.push(`${'  '.repeat(lvl)}- ${done === true ? '[x] ' : done === false || isChecklist(li) ? '[ ] ' : ''}${text}`);
      // lists nested inside this <li> (directly or wrapped in a <div>/<p>), but not ones inside a deeper <li>
      for (const sub of li.querySelectorAll('ul,ol')) if (sub.parentElement.closest('li') === li) list(sub, lvl + 1);
    }
  };
  const block = (el) => {
    for (const c of el.childNodes) {
      if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, ' ').trim(); if (t) out.push(t); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName;
      if (LIST.has(t)) { list(c, 0); out.push(''); continue; }
      if (/^H[1-6]$/.test(t)) { const x = inline(c).trim().replace(/^\*\*(.*)\*\*$/, '$1'); if (x) out.push('#'.repeat(+t[1]) + ' ' + x); continue; }
      if (t === 'TABLE') { for (const tr of c.querySelectorAll('tr')) { const cells = [...tr.children].map((td) => inline(td).trim()).filter(Boolean); if (cells.length) out.push('- ' + cells.join(' — ')); } out.push(''); continue; }
      if (t === 'HR') { out.push(''); continue; }
      const hasBlocks = [...c.children].some((k) => BLOCK.has(k.tagName));
      if (hasBlocks) { block(c); continue; }
      const st = c.getAttribute('style') || '';
      const mso = /mso-list:[^;]*level(\d+)/i.exec(st) || (/MsoListParagraph/i.test(c.className || '') ? [0, '1'] : null);
      let text = inline(c).trim();
      if (!text) { if (t === 'P' || t === 'DIV') out.push(''); continue; }
      if (mso) { text = text.replace(/^(?:[·•o§▪\-–]|\d+[.)])\s+/, ''); out.push(`${'  '.repeat(+mso[1] - 1)}- ${text}`); continue; }
      if (boldStyle(c)) text = `**${text.replace(/^\*\*(.*)\*\*$/, '$1')}**`;
      out.push(text);
      if (t === 'P') out.push('');
    }
  };
  block(doc.body);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function nodesToItems(nodes, extra = {}) {
  return nodes.map((n) => newItem(n.title, { done: !!n.done, done_at: n.done ? nowLocal() : null, qty: n.qty || '', due: n.due || extra.due || null, time: n.time || null, prio: n.prio || null, repeat: extra.repeat || null, anchor: extra.anchor || null, anchorDay: extra.anchorDay || null, children: nodesToItems(n.children, extra) }));
}
const parseChecklist = (text) => nodesToItems(parseBulkList(text));
/* Add converted items to a list (optionally under an item), skipping ones already there. */
function addParsedItems(list, parentId, nodes, { skipDups = true, anchor = null, anchorDay = null } = {}) {
  const parent = parentId ? findItem(parentId)?.it : null;
  const target = parent ? (parent.children ||= []) : list.items;
  const extra = {};
  if (list.freq) { extra.repeat = list.freq; extra.anchor = anchor || today(); extra.anchorDay = anchorDay || null; extra.due = firstOccurrence(list.freq, extra.anchor, today(), extra.anchorDay); }
  else if (list.kind === 'today' && !parent) extra.due = today();
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  let added = 0, revived = 0, skipped = 0;
  const rec = (arr, ns) => {
    for (const n of ns) {
      const ex = skipDups && arr.find((x) => norm(x.title) === norm(n.title));
      if (ex) {
        if (ex.done && !n.done && !ex.repeat) { ex.done = false; ex.done_at = null; revived++; } else skipped++;
        if (n.qty && !ex.qty) ex.qty = n.qty;
        rec((ex.children ||= []), n.children);
        continue;
      }
      const [it] = nodesToItems([{ ...n, children: [] }], extra);
      arr.push(it); added++;
      rec(it.children, n.children);
    }
  };
  rec(target, nodes);
  if (parent) { parent.collapsed = false; if (parent.done && added) { parent.done = false; parent.done_at = null; } }
  stretchTimelines(list);
  return { added, revived, skipped };
}
/* ----- Anchor picker, shaped by the frequency:
   weekly → weekday · every N weeks → weekday + first week · monthly → day of month ·
   every N months → day + starting month · yearly → month + day · every N days → start date ----- */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const isWeekStep = (st) => !!(st && st.days && st.days % 7 === 0);
const nextWeekday = (wd, from = today()) => { let d = from; while (parseYmd(d).getDay() !== wd) d = addDays(d, 1); return d; };
/* Anchors are picked inside the current week (Mon–Sun) / month / year, then repeat from there. */
const weekStartOf = (d) => { while (parseYmd(d).getDay() !== 1) d = addDays(d, -1); return d; };
const weekdayInWeek = (wd, weekOffset = 0) => addDays(weekStartOf(today()), (wd + 6) % 7 + 7 * weekOffset);
const monthShift = (ym, n) => addMonthsClamp(ym + '-01', n, 1).slice(0, 7);
const weekOptLabel = (k, d) => `${k === 0 ? 'This week' : k === 1 ? 'Next week' : `In ${k} weeks`} · ${fmtDate(d)}`;
function anchorPickerHTML(repeat, value, id = 'anchorDate', anchorDay) {
  const st = repeatStep(repeat);
  const t = today();
  const v = value || t;
  const head = `<div class="anchor-picker" data-repeat="${esc(repeat || '')}" data-target="${id}"`;
  const hidden = (a, d) => `<input type="hidden" id="${id}" name="${id}" value="${esc(a)}"><input type="hidden" id="${id}Day" name="${id}Day" value="${esc(d || '')}">`;
  if (!st) return `${head}>${hidden('', '')}<div class="faint small">${repeat === 'daily' ? 'Happens every day, so there’s no day to pick.' : repeat === 'weekdays' ? 'Happens Monday to Friday, so there’s no day to pick.' : 'Not repeating.'}</div></div>`;
  let ctl = '';
  if (isWeekStep(st)) {
    const wd = parseYmd(v).getDay();
    const weeks = st.days / 7;
    ctl = `<div class="field">Day of the week<div class="row wrap" style="gap:6px">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" class="chip ${d === wd ? 'on' : ''}" data-act="anchor-wd" data-wd="${d}">${WEEKDAY_NAMES[d].slice(0, 3)}</button>`).join('')}</div></div>`;
    if (weeks > 1) {
      const diffW = Math.round(diffDays(weekStartOf(t), weekStartOf(v)) / 7);
      const idx = ((diffW % weeks) + weeks) % weeks;
      ctl += `<label class="field" style="margin-top:8px">Which week it starts<select data-part="week" data-input="anchor-ctl">${Array.from({ length: weeks }, (_, k) => `<option value="${k}" ${k === idx ? 'selected' : ''}>${esc(weekOptLabel(k, weekdayInWeek(wd, k)))}</option>`).join('')}</select></label>`;
    }
    return `${head} data-wd="${wd}">${ctl}${hidden(v, '')}<div class="anchor-desc small" id="${id}Desc"></div></div>`;
  }
  if (st.days) return `${head}><label class="field">Starting on<input type="date" data-part="date" data-input="anchor-ctl" value="${esc(v)}"></label>${hidden(v, '')}<div class="anchor-desc small" id="${id}Desc"></div></div>`;
  const dom = anchorDay || Number(v.slice(8, 10));
  const daySel = `<label class="field">Day of the month<select data-part="dom" data-input="anchor-ctl">${Array.from({ length: 31 }, (_, k) => k + 1).map((n) => `<option value="${n}" ${n === dom ? 'selected' : ''}>${n === 31 ? 'Last day' : ordinal(n)}</option>`).join('')}</select></label>`;
  if (st.months === 12) {
    const mon = Number(v.slice(5, 7));
    ctl = `<div class="row wrap" style="gap:10px"><label class="field">Month<select data-part="mon" data-input="anchor-ctl">${MONTH_NAMES.map((m, k) => `<option value="${k + 1}" ${k + 1 === mon ? 'selected' : ''}>${m}</option>`).join('')}</select></label>${daySel}</div>`;
  } else if (st.months > 1) {
    const curYM = t.slice(0, 7);
    const opts = Array.from({ length: st.months }, (_, k) => monthShift(curYM, k - (st.months - 1)));
    const mIdx = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
    const selected = opts.find((ym) => ((mIdx(ym) - mIdx(v.slice(0, 7))) % st.months + st.months) % st.months === 0) || curYM;
    ctl = `<div class="row wrap" style="gap:10px">${daySel}<label class="field">Starting month<select data-part="mon" data-input="anchor-ctl">${opts.map((ym) => `<option value="${ym}" ${ym === selected ? 'selected' : ''}>${esc(fmtDate(ym + '-01', { month: 'long', year: 'numeric' }))}</option>`).join('')}</select></label></div>
      <div class="faint small" style="margin-top:4px">Pick the month of the current cycle (the most recent ${st.months} months); it then repeats every ${st.months} months from there.</div>`;
  } else ctl = daySel;
  return `${head}>${ctl}${hidden(v, dom)}<div class="anchor-desc small" id="${id}Desc"></div></div>`;
}
/* Read the picker's controls → { anchor, anchorDay } and refresh its summary line. */
function syncAnchorPicker(box) {
  if (!box) return null;
  const repeat = box.dataset.repeat, st = repeatStep(repeat), id = box.dataset.target, t = today();
  const q = (sel) => box.querySelector(sel);
  let anchor = '', anchorDay = null;
  if (st) {
    if (isWeekStep(st)) anchor = weekdayInWeek(Number(box.dataset.wd), Number(q('[data-part=week]')?.value || 0));
    else if (st.days) anchor = q('[data-part=date]')?.value || t;
    else {
      anchorDay = Number(q('[data-part=dom]').value);
      const [y, m] = t.split('-');
      if (st.months === 12) anchor = addMonthsClamp(`${y}-${pad(Number(q('[data-part=mon]').value))}-01`, 0, anchorDay); // this year's date
      else if (st.months > 1) anchor = addMonthsClamp(`${q('[data-part=mon]').value}-01`, 0, anchorDay);      // in the current cycle
      else anchor = addMonthsClamp(`${y}-${m}-01`, 0, anchorDay);                                           // this month's day
    }
  }
  const a = document.getElementById(id), ad = document.getElementById(id + 'Day');
  if (a) a.value = anchor; if (ad) ad.value = anchorDay || '';
  const desc = document.getElementById(id + 'Desc');
  if (desc && anchor) {
    const first = firstOccurrence(repeat, anchor, t, anchorDay);
    const period = isWeekStep(st) ? (st.days === 7 ? 'this week’s' : 'this cycle’s') : st && st.months === 12 ? 'this year’s' : st && st.months === 1 ? 'this month’s' : st && st.months ? 'this cycle’s' : 'the start';
    desc.innerHTML = `${esc(describeRepeat(repeat, anchor, anchorDay))} · ${anchor < t ? `${period} was ${esc(fmtDate(anchor))} · next on <b>${esc(fmtDate(first))}</b>` : anchor === t ? '<b>today</b>, then repeats' : `starts <b>${esc(fmtDate(first))}</b>`}`;
  }
  return { anchor: anchor || null, anchorDay };
}
const syncAllAnchorPickers = () => $$('#modalForm .anchor-picker').forEach(syncAnchorPicker);
const readAnchor = (id = 'anchorDate') => ({ anchor: document.getElementById(id)?.value || null, anchorDay: Number(document.getElementById(id + 'Day')?.value) || null });
/* Set repeat + anchor on items (optionally their whole subtree). */
function applyAnchor(items, repeat, { anchor, anchorDay }, withChildren) {
  let n = 0;
  const set = (it) => { it.repeat = repeat; it.anchor = repeat ? anchor : null; it.anchorDay = repeat ? anchorDay : null; if (repeat) it.due = firstOccurrence(repeat, anchor, today(), anchorDay); n++; };
  for (const it of items) { if (withChildren) for (const { it: x } of walk([it])) set(x); else set(it); }
  return n;
}
/* Adding a chore to a repeating list asks when it happens. */
function choreAnchorModal(list, title, presetDate) {
  openModal(`When does “${title}” happen?`, `<p class="muted small" style="margin-top:0">${esc(list.title)} chores repeat <b>${esc(repeatLabel(list.freq).toLowerCase())}</b>. Pick when, so it always lands on the same ${isWeekStep(repeatStep(list.freq)) ? 'weekday' : 'date'}.</p>
    ${anchorPickerHTML(list.freq, presetDate || today())}`, () => {
    const r = readAnchor();
    list.items.push(newItem(title, { repeat: list.freq, anchor: r.anchor, anchorDay: r.anchorDay, due: firstOccurrence(list.freq, r.anchor, today(), r.anchorDay) }));
    save();
    toast(`Added “${title}” · ${describeRepeat(list.freq, r.anchor, r.anchorDay)}.`);
    setTimeout(() => $('form[data-form="add-item"] input[name="title"]')?.focus(), 30);
  }, { submitLabel: 'Add chore' });
  syncAllAnchorPickers();
}
/* 🔁 on an item (or a whole list): pick the day, for one item or its whole branch. */
function anchorModal({ itemId, listId }) {
  const f = itemId ? findItem(itemId) : null;
  const list = f ? f.list : listById(listId);
  if (!list) return;
  const target = f ? [f.it] : list.items;
  const sample = f ? f.it : target.find((x) => x.repeat) || target[0];
  const repeat = (f && f.it.repeat) || list.freq || sample?.repeat || 'weekly';
  const subCount = f ? progressOf(f.it.children || []).total : target.reduce((a, it) => a + progressOf(it.children || []).total, 0);
  openModal(f ? `Repeat day for “${f.it.title}”` : `Set the day for all chores in ${list.title}`, `
    <label class="field">Repeats<select name="repeat" data-input="anchor-repeat">${REPEATS.filter((r) => r[0]).map(([v, l]) => `<option value="${v}" ${v === repeat ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div id="anchorWrap" style="margin-top:10px">${anchorPickerHTML(repeat, sample?.anchor || sample?.due || today(), 'anchorDate', sample?.anchorDay)}</div>
    ${subCount ? `<label class="row" style="margin-top:12px"><input type="checkbox" name="withChildren" ${f ? 'checked' : ''}> Apply to ${f ? 'its' : 'their'} ${plural(subCount, 'sub-item')} too</label><div class="faint small">Untick to change only ${f ? 'this item' : 'the top-level chores'}; you can still set a sub-item’s own day from its 🔁.</div>` : ''}
    ${!f ? `<p class="faint small">Applies to ${plural(target.length, 'chore')} in this list.</p>` : ''}`, (d) => {
    const n = applyAnchor(target, d.repeat, readAnchor(), !!d.withChildren);
    stretchTimelines(list); save();
    toast(`${describeRepeat(d.repeat, readAnchor().anchor, readAnchor().anchorDay)} · set on ${plural(n, 'item')}.`);
  }, { submitLabel: 'Save' });
  syncAllAnchorPickers();
}
function bulkOptions() {
  return { qty: !!$('#bulkQty')?.checked, dates: !!$('#bulkDates')?.checked, skipDups: !!$('#bulkDup')?.checked, parent: $('#bulkParent')?.value || '' };
}
function renderBulkPreview() {
  const el = $('#bulkPreview'); if (!el) return;
  const o = bulkOptions();
  const nodes = parseBulkList($('#bulkText')?.value || '', o);
  let total = 0, nested = 0, done = 0;
  const rows = [];
  const rec = (ns, d) => ns.forEach((n) => { total++; if (d) nested++; if (n.done) done++; if (rows.length < 80) rows.push(`<div class="bp-row ${n.heading ? 'bp-head' : ''}" style="padding-left:${d * 18}px"><span class="check ${n.done ? 'on' : ''}" aria-hidden="true"></span><span class="grow">${mdInline(n.title)}</span>${n.qty ? `<span class="chip">× ${esc(n.qty)}</span>` : ''}${n.due ? `<span class="chip blue">📅 ${esc(fmtShort(n.due))}${n.time ? ' ' + esc(fmtTime(n.time)) : ''}</span>` : ''}${n.prio ? '<span class="chip danger">‼</span>' : ''}</div>`); rec(n.children, d + 1); });
  rec(nodes, 0);
  el.innerHTML = total ? `<div class="faint small" style="margin-bottom:6px">${plural(total, 'item')}${nested ? ` · ${nested} nested` : ''}${done ? ` · ${done} already done` : ''}</div>${rows.join('')}${total > rows.length ? `<div class="faint small">…and ${total - rows.length} more</div>` : ''}` : '<div class="faint small">The converted list appears here as you paste.</div>';
  const btn = $('#modalForm button[type=submit]'); if (btn) btn.textContent = total ? `Add ${plural(total, 'item')}` : 'Add';
}
function bulkAddModal(listId) {
  const l = listById(listId); if (!l) return;
  const shopping = l.kind === 'shopping' || l.kind === 'grocery';
  const parents = [...walk(l.items)].filter(({ it }) => !it.done).slice(0, 300);
  openModal(`Bulk add to ${l.title}`, `
    <label class="field">Paste or type anything list-like — plain text, Markdown, or copied from Docs/Notes/web<textarea id="bulkText" data-rich data-input="bulk-text" rows="9" placeholder="${shopping ? 'Milk x2&#10;Eggs (12)&#10;Rice 5kg&#10;Produce:&#10;- apples, bananas, spinach' : '- Book flights by Friday&#10;- Renew passport&#10;    - photos&#10;    - fill form&#10;Call plumber tomorrow at 10am'}"></textarea></label>
    <div class="row wrap" style="margin-top:10px;gap:14px">
      <label class="field">Add under<select id="bulkParent" data-input="bulk-opt"><option value="">Top of the list</option>${parents.map(({ it, depth }) => `<option value="${it.id}">${'— '.repeat(depth)}${esc(it.title.slice(0, 60))}</option>`).join('')}</select></label>
      <label class="row small"><input type="checkbox" id="bulkDup" data-input="bulk-opt" checked> Skip items already on the list${shopping ? ' (done ones go back on the list)' : ''}</label>
      <label class="row small"><input type="checkbox" id="bulkQty" data-input="bulk-opt" ${shopping ? 'checked' : ''}> Detect quantities</label>
      <label class="row small"><input type="checkbox" id="bulkDates" data-input="bulk-opt" ${shopping || l.freq ? '' : 'checked'}> Detect dates & times</label>
      <label class="row small" data-tip="Pasting from Google Docs, Apple Notes, Word, Notion or a web page keeps its nesting, checkboxes, headings and links (converted to Markdown you can edit)"><input type="checkbox" id="bulkRich" checked> Keep formatting when pasting (rich text → Markdown)</label>
    </div>
    ${l.freq ? `<div class="section-label">Repeats ${esc(repeatLabel(l.freq).toLowerCase())} — anchor for these chores</div>${anchorPickerHTML(l.freq, today(), 'bulkAnchor')}` : ''}
    <div class="section-label">Preview</div>
    <div id="bulkPreview" class="bulk-preview"></div>`, () => {
    const o = bulkOptions();
    const nodes = parseBulkList($('#bulkText').value, o);
    if (!nodes.length) { toast('Nothing to add — paste some lines first.'); return false; }
    const r = addParsedItems(l, o.parent, nodes, { skipDups: o.skipDups, ...(l.freq ? readAnchor('bulkAnchor') : {}) });
    save();
    toast(`Added ${plural(r.added, 'item')} to ${l.title}${r.revived ? ` · ${r.revived} put back on the list` : ''}${r.skipped ? ` · ${r.skipped} already there` : ''}.`);
  }, { submitLabel: 'Add' });
  renderBulkPreview();
  syncAllAnchorPickers();
}
function keepImportModal() {
  const cats = sortedCats();
  openModal('Import from Google Keep', `
    <div class="kv" style="margin-bottom:10px"><b>All your Keep notes (Google Takeout):</b> go to <a href="https://takeout.google.com/" target="_blank" rel="noopener">takeout.google.com</a> → <b>Deselect all</b> → tick only <b>Keep</b> → <b>Next step</b> → <b>Create export</b>. When the email arrives, download the <b>.zip</b> and choose it below (or the unzipped <code>Takeout/Keep/*.json</code> files).</div>
    <label class="field">Takeout .zip or Keep .json files<input type="file" id="keepFiles" accept=".zip,.json,application/zip,application/json" multiple></label>
    <div class="form-grid" style="margin-top:10px">
      <label class="field">Put lists in<select name="category">${cats.map((c) => `<option value="${c.id}" ${c.id === 'tasks' ? 'selected' : ''}>${esc(c.icon || '')} ${esc(c.name)}</option>`).join('')}</select></label>
      <div class="field" style="gap:6px;justify-content:flex-end">
        <label class="row small"><input type="checkbox" name="useLabels" checked> Use a Keep label as the category when it matches one</label>
        <label class="row small"><input type="checkbox" name="includeArchived"> Include archived notes</label>
        <label class="row small"><input type="checkbox" name="includeText" checked> Text notes → items in a “Keep notes” list</label>
      </div>
    </div>
    <div class="section-label">Or paste one list</div>
    <div class="form-grid">
      <label class="field">List name<input name="pasteTitle" placeholder="e.g. Costco run"></label>
      <div class="faint small" style="align-self:end">In Keep, select the list’s text and copy. ☐ / ☑, [ ] / [x], “-” or “•” bullets and indented sub-items are understood.</div>
      <label class="field full"><textarea name="pasteText" data-rich rows="6" placeholder="☐ Milk&#10;☐ Eggs&#10;☑ Bread&#10;    ☐ whole wheat"></textarea></label>
    </div>
    <div class="pin-err" id="keepErr"></div>`, (d) => {
    const files = [...($('#keepFiles')?.files || [])];
    const err = (m) => { const e = $('#keepErr'); if (e) e.textContent = m; };
    if (!files.length && !(d.pasteText || '').trim()) { err('Choose a Takeout file or paste a list.'); return false; }
    (async () => {
      try {
        const parts = [];
        if (files.length) {
          err('Reading…');
          const notes = await keepNotesFromFiles(files);
          if (!notes.length && !(d.pasteText || '').trim()) { err('No Keep notes found in those files. Choose the Takeout .zip, or the .json files inside Takeout/Keep.'); return; }
          const r = importKeepNotes(notes, { category: d.category, useLabels: !!d.useLabels, includeArchived: !!d.includeArchived, includeText: !!d.includeText });
          parts.push(`${plural(r.lists, 'list')} (${plural(r.items, 'item')})`);
          if (r.texts) parts.push(`${plural(r.texts, 'text note')}`);
          if (r.skipped) parts.push(`${r.skipped} skipped (trashed, archived or already imported)`);
        }
        if ((d.pasteText || '').trim()) {
          const items = nodesToItems(parseBulkList(d.pasteText, { qty: d.category === 'shopping' }));
          if (items.length) {
            const cat = catById(d.category) || cats[0];
            const l = { id: uid('l'), title: d.pasteTitle || 'Imported list', kind: cat.id === 'shopping' ? 'shopping' : 'custom', category: cat.id, icon: '📝', sort: S.lists.length, archived: false, created: today(), items };
            S.lists.push(l);
            parts.push(`“${l.title}” with ${plural(progressOf(items).total, 'item')}`);
          }
        }
        closeModal(); save();
        toast(`Imported from Keep: ${parts.join(' · ') || 'nothing new'}.`);
      } catch (e2) { err('Could not import: ' + e2.message); }
    })();
    return false;
  }, { submitLabel: 'Import' });
}
const BOOK_STATUS = [['reading', '📖 Reading'], ['read', '✅ Read'], ['want', '🔖 Want to read']];
const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
function viewLibrary(tab) {
  const t = tab === 'books' || tab === 'idioms' ? tab : 'quotes';
  const yr = today().slice(0, 4);
  const readThisYear = S.books.filter((b) => b.status === 'read' && (b.finished || '').startsWith(yr)).length;
  const head = `<div class="page-head"><h1>Library</h1><span class="sub">${plural(S.quotes.length, 'quote')} · ${plural((S.idioms || []).length, 'idiom')} · ${plural(S.books.length, 'book')}${readThisYear ? ` · ${readThisYear} read in ${yr}` : ''}</span><span class="spacer"></span>
    <a class="chip ${t === 'quotes' ? 'on' : ''}" href="#/library/quotes">💬 Quotes</a><a class="chip ${t === 'idioms' ? 'on' : ''}" href="#/library/idioms">🗣️ Idioms</a><a class="chip ${t === 'books' ? 'on' : ''}" href="#/library/books">📚 Books</a></div>`;
  if (t === 'idioms') {
    const mine = [...(S.idioms || [])].reverse();
    const card = (x, own) => `<div class="card quote-card idiom-card"><div class="row"><div class="idiom grow">${esc(x.idiom)}</div>${own ? `<button class="ghost" data-act="delete-idiom" data-id="${x.id}" data-tip="Delete">🗑</button>` : ''}</div><div class="idiom-meaning">${esc(x.meaning || '')}</div>${x.example ? `<blockquote class="quote passage idiom-example">${esc(x.example)}</blockquote>` : ''}</div>`;
    return head + `<form class="card" data-form="add-idiom"><div class="form-grid">
        <label class="field">Idiom<input name="idiom" required placeholder="Over the moon"></label>
        <label class="field">Meaning<input name="meaning" placeholder="Extremely happy"></label>
        <label class="field full">Example sentence<input name="example" placeholder="She was over the moon about the new job."></label></div>
        <div class="row" style="margin-top:10px"><label class="row small muted"><input type="checkbox" data-input="starter-idioms" ${S.settings.starterIdioms !== false ? 'checked' : ''}> Also use ${STARTER_IDIOMS.length} built-in idioms for “idiom of the day”</label><span class="spacer"></span><button class="primary">Add idiom</button></div></form>
      ${mine.length ? `<div class="section-label">Yours · ${mine.length}</div><div class="quote-grid">${mine.map((x) => card(x, true)).join('')}</div>` : ''}
      ${S.settings.starterIdioms !== false ? `<details class="card bulk"><summary>Built-in idioms · ${STARTER_IDIOMS.length}</summary><div class="quote-grid" style="margin-top:12px">${STARTER_IDIOMS.map((x) => card(x, false)).join('')}</div></details>` : ''}`;
  }
  if (t === 'quotes') {
    const dups = duplicateQuoteCount();
    const clearBtn = S.quotes.length ? `<div class="row" style="margin:-4px 0 12px"><span class="spacer"></span>${S.quotes.length > 1 ? `<button class="ghost small" data-act="dedup-quotes" ${dups ? '' : 'disabled'} data-tip="Finds quotes that match ignoring spacing, punctuation, quote marks, capitals and small typos. You review the list before anything is removed.">🧹 ${dups ? `Remove ${plural(dups, 'duplicate')}` : 'No duplicates'}</button>` : ''}<button class="ghost danger small" data-act="clear-quotes">Clear all ${plural(S.quotes.length, 'quote')}</button></div>` : '';
    const qs = [...S.quotes].sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.added || '').localeCompare(a.added || ''));
    return head + `<form class="card" data-form="add-quote"><div class="form-grid">
        <label class="field full">Quote<textarea name="text" rows="2" required placeholder="Paste or type a quote…"></textarea></label>
        <label class="field">Author<input name="author" placeholder="Who said it"></label>
        <label class="field">Source (optional)<input name="source" placeholder="Book, talk, film…"></label></div>
        <div class="row" style="margin-top:10px"><label class="row small muted"><input type="checkbox" data-input="starter-quotes" ${S.settings.starterQuotes ? 'checked' : ''}> Also use ${STARTER_QUOTES.length} starter quotes for “quote of the day”</label><span class="spacer"></span><button class="primary">Add quote</button></div></form>
      <details class="card bulk" ${viewState.bulkOpen ? 'open' : ''}><summary data-act="bulk-toggle">📋 Paste many quotes</summary>
        <form data-form="bulk-quotes" style="margin-top:10px">
          <textarea name="text" rows="9" required placeholder="Paste quotes here. Leave a blank line between quotes.&#10;&#10;The best way out is always through.&#10;— Robert Frost&#10;&#10;Well begun is half done. — Aristotle&#10;&#10;Quotes without an author are fine too."></textarea>
          <div class="row" style="margin-top:8px"><span class="faint small grow">A blank line separates quotes. End a quote with “— Author” (or “- Author”, “~ Author”) to set its author; “— Author, Book” also saves the source. Duplicates are skipped.</span><button class="primary">Import quotes</button></div>
        </form></details>${clearBtn}
      ${qs.length ? `<div class="quote-grid">${qs.map((q) => `<div class="card quote-card"><blockquote class="quote">${esc(q.text)}</blockquote><div class="row"><div class="quote-by grow">— ${esc(q.author || 'Unknown')}${q.source ? `, <i>${esc(q.source)}</i>` : ''}</div>
        <button class="ghost" data-act="fav-quote" data-id="${q.id}" data-tip="${q.fav ? 'Unfavourite' : 'Favourite'}">${q.fav ? '★' : '☆'}</button><button class="ghost" data-act="edit-quote" data-id="${q.id}">✎</button><button class="ghost" data-act="delete-quote" data-id="${q.id}">🗑</button></div></div>`).join('')}</div>` : '<div class="card empty">No quotes yet. Add the ones that stick with you. One is shown on Today each day.</div>'}`;
  }
  return head + `<div class="row wrap" style="margin-bottom:14px"><span class="muted small grow">Save passages you love on each book. Today shows one each day.</span>
      <label class="btn" data-tip="Goodreads → My Books → Import and export → Export library, then choose the downloaded CSV here. Re-import any time to sync.">📗 Import from Goodreads<input type="file" accept=".csv,text/csv" data-input="goodreads-file" hidden></label>
      <button class="primary" data-act="new-book">＋ Book</button></div>
    ${!S.books.some((b) => b.goodreadsId) ? `<div class="card small muted">📗 <b>Bring in your Goodreads books:</b> on goodreads.com open <b>My Books → Import and export</b> (bottom of the left sidebar) → <b>Export library</b>, wait for the link, download the CSV, then press <b>Import from Goodreads</b> above. Shelves map to Read / Reading / Want to read, with your ratings, dates and reviews. Re-importing later adds new books and keeps your saved passages.</div>` : `<div class="faint small" style="margin:-6px 0 12px">Last Goodreads import: ${esc((S.settings.goodreadsImported || '').replace('T', ' '))}</div>`}
    ${BOOK_STATUS.map(([st, label]) => { const bs = S.books.filter((b) => (b.status || 'read') === st).sort((a, b) => (b.finished || b.added || '').localeCompare(a.finished || a.added || '')); if (!bs.length) return ''; return `<div class="section-label">${label} · ${bs.length}</div><div class="grid">${bs.map((b) => `<a class="card list-card" href="#/book/${b.id}"><div class="lc-title">${esc(b.title)}</div><div class="lc-meta">${esc(b.author || '')}</div><div class="lc-meta"><span class="stars">${stars(b.rating)}</span>${b.finished ? ` · finished ${esc(fmtDate(b.finished, { month: 'short', year: 'numeric' }))}` : ''}${b.passages?.length ? ` · ${plural(b.passages.length, 'passage')}` : ''}</div>${b.tags?.length ? `<div class="item-meta" style="margin-top:6px">${b.tags.slice(0, 3).map((t) => `<span class="chip">#${esc(t)}</span>`).join('')}</div>` : ''}</a>`).join('')}</div>`; }).join('') || '<div class="card empty">No books yet. Add what you’ve read, are reading, or want to read.</div>'}`;
}
function viewBook(id) {
  const b = S.books.find((x) => x.id === id);
  if (!b) return '<div class="empty">Book not found. <a href="#/library/books">Back</a></div>';
  return `<div class="page-head"><a class="btn ghost" href="#/library/books">← Books</a><h1>${esc(b.title)}</h1><span class="sub">${esc(b.author || '')}${b.year ? ` · ${b.year}` : ''}${b.pages ? ` · ${b.pages} pages` : ''}</span><span class="spacer"></span><a class="btn" href="${esc(goodreadsUrl(b))}" target="_blank" rel="noopener">📗 ${b.goodreadsId ? 'On Goodreads' : 'Find on Goodreads'}</a><button data-act="edit-book" data-id="${b.id}">✎ Edit</button></div>
  <div class="cols-2"><div>
    <form class="card" data-form="add-passage" data-id="${b.id}"><h2>Add a passage</h2>
      <textarea name="text" rows="4" required placeholder="A paragraph that moved you…"></textarea>
      <div class="row" style="margin-top:8px"><input name="page" placeholder="Page / location" style="max-width:160px"><span class="spacer"></span><button class="primary">Save passage</button></div></form>
    ${(b.passages || []).length ? [...b.passages].reverse().map((p) => `<div class="card quote-card"><blockquote class="quote passage">${esc(p.text)}</blockquote><div class="row"><span class="quote-by grow">${p.page ? 'p. ' + esc(p.page) : ''}</span><button class="ghost" data-act="delete-passage" data-id="${b.id}" data-pid="${p.id}">🗑</button></div></div>`).join('') : '<div class="card empty">No passages yet.</div>'}
  </div>
  <div class="card"><div class="row wrap" style="margin-bottom:8px">${BOOK_STATUS.map(([st, l]) => `<button class="chip ${b.status === st ? 'on' : ''}" data-act="book-status" data-id="${b.id}" data-st="${st}">${l}</button>`).join('')}</div>
    <div class="kv">${b.rating ? `<span class="stars">${stars(b.rating)}</span> · ` : ''}${b.started ? `Started <b>${esc(fmtDate(b.started))}</b> ` : ''}${b.finished ? `· Finished <b>${esc(fmtDate(b.finished))}</b>` : ''}</div>
    ${b.notes ? `<div class="section-label">Notes</div><div class="md">${renderMarkdown(b.notes)}</div>` : '<div class="faint small" style="margin-top:10px">No notes. Use ✎ Edit to add your thoughts.</div>'}
  </div></div>`;
}
function editQuoteModal(id) {
  const q = S.quotes.find((x) => x.id === id); if (!q) return;
  openModal('Edit quote', `<div class="form-grid"><label class="field full">Quote<textarea name="text" rows="3" required>${esc(q.text)}</textarea></label>
    <label class="field">Author<input name="author" value="${esc(q.author || '')}"></label><label class="field">Source<input name="source" value="${esc(q.source || '')}"></label></div>`,
  (d) => { Object.assign(q, { text: d.text, author: d.author, source: d.source }); save(); });
}
function editBookModal(id) {
  const b = id ? S.books.find((x) => x.id === id) : null;
  openModal(b ? 'Edit book' : 'Add book', `<div class="form-grid">
    <label class="field full">Title<input name="title" value="${esc(b?.title || '')}" required></label>
    <label class="field">Author<input name="author" value="${esc(b?.author || '')}"></label>
    <label class="field">Status<select name="status">${BOOK_STATUS.map(([v, l]) => `<option value="${v}" ${(b?.status || 'read') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field">Started<input type="date" name="started" value="${esc(b?.started || '')}"></label>
    <label class="field">Finished<input type="date" name="finished" value="${esc(b?.finished || '')}"></label>
    <label class="field">Rating<select name="rating"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${b?.rating === n ? 'selected' : ''}>${stars(n)}</option>`).join('')}</select></label>
    <label class="field full">Notes (Markdown)<textarea name="notes" rows="5">${esc(b?.notes || '')}</textarea></label>
  </div>`, (d) => {
    const vals = { title: d.title, author: d.author, status: d.status, started: d.started || null, finished: d.finished || (d.status === 'read' && !b?.finished ? today() : b?.finished || null), rating: d.rating ? Number(d.rating) : null, notes: d.notes };
    if (b) Object.assign(b, vals); else { const nb = { id: uid('b'), ...vals, passages: [], added: today() }; S.books.push(nb); location.hash = `#/book/${nb.id}`; }
    save();
  }, { extraFoot: b ? `<button type="button" class="danger" data-act="delete-book" data-id="${b.id}">Delete</button>` : '' });
}

/* ----- Categories ----- */
function editCatModal(id) {
  const c = id ? catById(id) : null;
  const n = c ? S.lists.filter((l) => l.category === c.id).length : 0;
  openModal(c ? 'Edit category' : 'New category', `<div class="form-grid">
    <label class="field">Name<input name="name" value="${esc(c?.name || '')}" required placeholder="Travel"></label>
    <label class="field">Icon (emoji)<input name="icon" value="${esc(c?.icon || '')}" maxlength="4" placeholder="✈️"></label>
    <div class="field full">Colour<div class="row wrap swatches">${SWATCHES.map((n) => `<label class="swatch g${n}"><input type="radio" name="color" value="${n}" ${(c?.color || (S.categories.length % 6) + 1) === n ? 'checked' : ''}><span></span></label>`).join('')}</div></div>
    <label class="row full"><input type="checkbox" name="chores" ${c?.chores ? 'checked' : ''}> Chore category: each list is a frequency, and its items repeat on that schedule</label>
  </div>`, (d) => {
    const color = Number(d.color) || 1;
    if (c) Object.assign(c, { name: d.name, icon: d.icon, chores: !!d.chores, color });
    else S.categories.push({ id: uid('c'), name: d.name, icon: d.icon, chores: !!d.chores, color, sort: S.categories.length, collapsed: false });
    save();
  }, { extraFoot: c ? `<button type="button" class="danger" data-act="delete-cat" data-id="${c.id}" ${S.categories.length < 2 ? 'disabled' : ''}>Delete${n ? ` (moves ${plural(n, 'list')})` : ''}</button>` : '' });
}

/* ----- Theme: system / by time of day / light / dark ----- */
const THEMES = [['system', '◐', 'System'], ['time', '🌗', 'By time'], ['light', '☀︎', 'Light'], ['dark', '☾', 'Dark']];
const themeMode = () => { const m = localStorage.getItem('dp.theme'); return THEMES.some((t) => t[0] === m) ? m : 'system'; };
const themeTimes = () => ({ dark: localStorage.getItem('dp.themeDark') || '19:00', light: localStorage.getItem('dp.themeLight') || '07:00' });
function applyTheme() {
  const m = themeMode();
  let t = m;
  if (m === 'time') { const { dark, light } = themeTimes(); const hm = nowHM(); t = (dark > light ? hm >= dark || hm < light : hm >= dark && hm < light) ? 'dark' : 'light'; }
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
  const [, icon, label] = THEMES.find((x) => x[0] === m);
  const b = $('#themeToggle');
  b.innerHTML = `${icon} <span>${label}</span>`;
  b.title = `Theme: ${label}${m === 'time' ? ` (dark ${themeTimes().dark}–${themeTimes().light})` : m === 'system' ? ' (follows your device)' : ''} — click to switch`;
}
function setThemeMode(m) { if (m === 'system') localStorage.removeItem('dp.theme'); else localStorage.setItem('dp.theme', m); applyTheme(); }

/* =========================================================================
 * Google Drive sync — profile keyed by your Google email.
 * Drive: My Drive/DailyProphet/dailyprophet-sync.json (+ a readable Markdown/CSV copy).
 * Merge: three-way (last synced copy · this device · Drive), item by item.
 * ========================================================================= */
const SYNC_FILE = 'dailyprophet-sync.json';
const DRIVE_SCOPE = 'openid email https://www.googleapis.com/auth/drive.file';
const SYNC = { email: localStorage.getItem('dp.profile') || null, token: null, exp: 0, folderId: null, fileId: null, version: null, status: 'off', detail: '', last: null, busy: false, again: false, applying: false, folders: {} };
const gClientId = () => localStorage.getItem('dp.gclient') || window.DP_CONFIG?.googleClientId || '';
const NATIVE = window.DPNative || null; // the Android app injects this bridge
const syncOriginOK = () => !!NATIVE || location.protocol === 'https:' || location.hostname === 'localhost';
const hasDriveScope = (scope) => /auth\/drive\.file/.test(scope || '');
const baseKey = () => `dp.base:${SYNC.email}`;
const loadBase = () => { try { return JSON.parse(localStorage.getItem(baseKey()) || 'null'); } catch { return null; } };
const saveBase = (b) => { try { localStorage.setItem(baseKey(), JSON.stringify(b)); } catch { /* storage full: next sync merges two-way */ } };
const deviceName = () => (navigator.userAgentData?.platform || navigator.platform || 'browser') + ' · ' + (/(Edg|Chrome|Firefox|Safari)\//.exec(navigator.userAgent)?.[1] || 'web');

/* ---- three-way merge ---- */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const stable = (v) => JSON.stringify(v, (k, x) => (isObj(x) ? Object.keys(x).sort().reduce((o, kk) => ((o[kk] = x[kk]), o), {}) : x));
const same = (a, b) => stable(a) === stable(b);
let MERGE_PREFER = 'local'; // 'remote' when this device has never synced: Drive is the truth
function merge3(b, l, r) {
  if (same(l, r)) return l;
  if (b !== undefined && same(b, l)) return r;   // only Drive changed
  if (b !== undefined && same(b, r)) return l;   // only this device changed
  if (Array.isArray(l) && Array.isArray(r)) return mergeArr(Array.isArray(b) ? b : [], l, r);
  if (isObj(l) && isObj(r)) return mergeObj(isObj(b) ? b : {}, l, r);
  if (l === undefined) return r;
  if (r === undefined) return l;
  return MERGE_PREFER === 'remote' ? r : l;     // both changed the same value
}
function mergeObj(b, l, r) {
  const out = {};
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const inL = k in l, inR = k in r, inB = k in b;
    if (inL && inR) out[k] = merge3(b[k], l[k], r[k]);
    else if (inL) { if (!(inB && same(b[k], l[k]))) out[k] = l[k]; }   // missing on Drive: deleted there unless edited here
    else if (!(inB && same(b[k], r[k]))) out[k] = r[k];               // missing here: deleted here unless edited on Drive
  }
  return out;
}
const idArray = (a) => a.every((x) => isObj(x) && typeof x.id === 'string');
function mergeArr(b, l, r) {
  if (idArray(l) && idArray(r) && (l.length || r.length)) {
    const bm = new Map((idArray(b) ? b : []).map((x) => [x.id, x])), lm = new Map(l.map((x) => [x.id, x])), rm = new Map(r.map((x) => [x.id, x]));
    const out = [];
    for (const x of l) {
      if (rm.has(x.id)) out.push(merge3(bm.get(x.id), x, rm.get(x.id)));
      else if (!(bm.has(x.id) && same(bm.get(x.id), x))) out.push(x);
    }
    r.forEach((x, i) => {
      if (lm.has(x.id) || (bm.has(x.id) && same(bm.get(x.id), x))) return;
      let pos = 0;
      for (let j = i - 1; j >= 0; j--) { const k = out.findIndex((o) => o.id === r[j].id); if (k >= 0) { pos = k + 1; break; } }
      out.splice(pos, 0, x);
    });
    return out;
  }
  // plain values (tags, logs): keep everything either side added, drop what either side removed
  const bs = new Set(b.map(stable)), ls = new Set(l.map(stable)), rs = new Set(r.map(stable));
  const seen = new Set(), out = [];
  for (const x of [...l, ...r]) { const k = stable(x); if (seen.has(k)) continue; seen.add(k); if (!(bs.has(k) && (!ls.has(k) || !rs.has(k)))) out.push(x); }
  return out;
}

/* ---- Google sign-in (Google Identity Services, in the browser) ---- */
let gisLoading = null;
function loadGIS() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisLoading) gisLoading = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = res; s.onerror = () => { gisLoading = null; rej(new Error('could not load Google sign-in (offline?)')); }; document.head.appendChild(s); });
  return gisLoading;
}
function cachedToken() {
  try { const t = JSON.parse(localStorage.getItem('dp.gtoken') || 'null'); if (t && t.exp - 60000 > Date.now() && (!SYNC.email || t.email === SYNC.email) && hasDriveScope(t.scope)) { SYNC.token = t.token; SYNC.exp = t.exp; SYNC.scope = t.scope; return t.token; } } catch { /* ignore */ }
  return null;
}
/* Android app: the native side signs in (Google blocks sign-in pages inside app web views). */
let nativeTokenWaiters = [];
window.__dpNativeToken = (r) => { const ws = nativeTokenWaiters; nativeTokenWaiters = []; ws.forEach((w) => w(r || {})); };
function nativeToken(interactive) {
  return new Promise((res, rej) => {
    nativeTokenWaiters.push((r) => (r.token ? res(r) : rej(Object.assign(new Error(r.error || 'sign-in cancelled'), { needsConsent: r.error === 'needs_consent' }))));
    NATIVE.requestToken(!!interactive);
  });
}
async function getToken(interactive, force = false) {
  if (!force && SYNC.token && SYNC.exp - 60000 > Date.now() && hasDriveScope(SYNC.scope)) return SYNC.token;
  if (!force) { const c = cachedToken(); if (c) return c; }
  if (NATIVE) {
    try { const r = await nativeToken(interactive); SYNC.token = r.token; SYNC.exp = Date.now() + Number(r.expiresIn || 3300) * 1000; SYNC.scope = r.scope || 'https://www.googleapis.com/auth/drive.file'; return SYNC.token; }
    catch (e) { if (!interactive && e.needsConsent) return null; if (!interactive) return null; throw e; }
  }
  if (!interactive) return null;
  if (!gClientId()) throw new Error('add your Google OAuth client ID in Settings first');
  // No await before requestAccessToken when Google's script is already loaded: browsers only allow the
  // sign-in popup inside the click/key handler itself, and an await can lose that permission (Safari).
  if (!window.google?.accounts?.oauth2) await loadGIS();
  const r = await new Promise((res, rej) => {
    const tc = google.accounts.oauth2.initTokenClient({ client_id: gClientId(), scope: DRIVE_SCOPE, include_granted_scopes: true, hint: SYNC.email || undefined, prompt: SYNC.needConsent ? 'consent' : SYNC.email ? '' : 'select_account', callback: (x) => (x.error ? rej(new Error(x.error_description || x.error)) : res(x)), error_callback: (x) => rej(new Error(x?.message || x?.type || 'sign-in was closed')) });
    tc.requestAccessToken();
  });
  if (!hasDriveScope(r.scope)) {
    SYNC.needConsent = true;
    throw Object.assign(new Error('Google Drive permission wasn’t granted. Press Reconnect and tick the box “See, edit, create and delete only the specific Google Drive files you use with this app”.'), { scopeMissing: true });
  }
  SYNC.needConsent = false;
  SYNC.token = r.access_token; SYNC.exp = Date.now() + Number(r.expires_in || 3600) * 1000; SYNC.scope = r.scope;
  return SYNC.token;
}
function rememberToken() { if (!NATIVE) localStorage.setItem('dp.gtoken', JSON.stringify({ token: SYNC.token, exp: SYNC.exp, email: SYNC.email, scope: SYNC.scope })); }
async function gfetch(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${SYNC.token}`, ...(opts.headers || {}) } });
  if (!res.ok) {
    const txt = await res.text();
    const e = new Error(`Google ${res.status}: ${txt.slice(0, 160)}`); e.status = res.status;
    if (res.status === 403 && /insufficient|scope|ACCESS_TOKEN_SCOPE/i.test(txt)) { e.scopeMissing = true; e.message = 'Google Drive permission wasn’t granted. Press Reconnect and tick the Google Drive box.'; }
    throw e;
  }
  return res;
}
const DRIVE = 'https://www.googleapis.com/drive/v3/files', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const q = (s) => encodeURIComponent(s);
async function driveFind(name, parent, folder) {
  const query = `name='${name.replace(/'/g, "\\'")}' and '${parent}' in parents and trashed=false` + (folder ? " and mimeType='application/vnd.google-apps.folder'" : '');
  const j = await (await gfetch(`${DRIVE}?q=${q(query)}&spaces=drive&fields=files(id,name,version,modifiedTime)`)).json();
  return j.files?.[0] || null;
}
async function driveFolder(name, parent) {
  const f = await driveFind(name, parent, true);
  if (f) return f.id;
  const j = await (await gfetch(`${DRIVE}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) })).json();
  return j.id;
}
async function driveWrite(fileId, name, parent, content, mime) {
  if (fileId) return (await gfetch(`${UPLOAD}/${fileId}?uploadType=media&fields=id,version,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': mime }, body: content })).json();
  const boundary = 'dp' + Math.random().toString(16).slice(2);
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent], mimeType: mime })}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n${content}\r\n--${boundary}--`;
  return (await gfetch(`${UPLOAD}?uploadType=multipart&fields=id,version,modifiedTime`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body })).json();
}

/* ---- profiles: local data is stored per Google email ---- */
function useProfile(email) {
  const anonKey = 'dp.v1', key = `dp.v1:${email}`;
  if (!localStorage.getItem(key) && KEY === anonKey && localStorage.getItem(anonKey)) localStorage.setItem(key, localStorage.getItem(anonKey)); // adopt this browser's data
  SYNC.email = email; localStorage.setItem('dp.profile', email);
  KEY = key; load(); lockJournal(); render();
}

/* ---- sign in / out ---- */
async function signInToDrive() {
  if (!syncOriginOK()) { toast('Drive sync needs the app opened at http://localhost:4317 (or an https address), not as a file.'); return; }
  try {
    setSyncStatus('syncing', 'Signing in…');
    SYNC.email = null;
    await getToken(true);
    const info = await (await gfetch('https://www.googleapis.com/oauth2/v3/userinfo')).json();
    if (!info.email) throw new Error('Google did not return an email');
    useProfile(info.email.toLowerCase());
    rememberToken();
    await firstSync();
  } catch (e) { setSyncStatus(e.scopeMissing ? 'reconnect' : 'error', e.message); toast((e.scopeMissing ? '' : 'Google sign-in failed: ') + e.message); }
}
async function reconnectDrive({ quiet = false } = {}) {
  if (SYNC.reconnecting) return;
  SYNC.reconnecting = true;
  setTimeout(() => (SYNC.reconnecting = false), 4000);
  const old = { token: SYNC.token, exp: SYNC.exp, scope: SYNC.scope };
  try { await getToken(true, true); rememberToken(); SYNC.reconnecting = false; syncNow(); }
  catch (e) {
    Object.assign(SYNC, old);
    if (SYNC.token && SYNC.exp - 60000 > Date.now()) return; // early refresh failed but the old sign-in still works
    setSyncStatus('reconnect', e.message); if (!quiet) toast(e.message);
    armReconnectOnGesture();
  }
}
/* Browsers only allow Google's sign-in popup right after a click or key press, so an expired (or
   about-to-expire) sign-in is renewed on your next interaction. You already approved the app, so the
   popup closes on its own. */
function armReconnectOnGesture() {
  if (SYNC.armed || NATIVE || !SYNC.email || !gClientId()) return;
  SYNC.armed = true;
  const handler = (e) => {
    if (e.target?.closest?.('#modal')) return;
    document.removeEventListener('click', handler, true);
    document.removeEventListener('keydown', handler, true);
    SYNC.armed = false;
    if (SYNC.token && SYNC.exp - 5 * 60000 > Date.now()) return; // renewed meanwhile
    reconnectDrive({ quiet: true });
  };
  document.addEventListener('click', handler, true);
  document.addEventListener('keydown', handler, true);
}
function signOutOfDrive() {
  if (!confirm(`Stop syncing ${SYNC.email}? This device keeps its copy; you can sign in again any time.`)) return;
  try { if (SYNC.token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(SYNC.token, () => {}); } catch { /* ignore */ }
  localStorage.removeItem('dp.gtoken'); localStorage.removeItem('dp.profile');
  SYNC.email = null; SYNC.token = null; SYNC.fileId = null; SYNC.folderId = null; SYNC.folders = {};
  KEY = 'dp.v1'; load(); setSyncStatus('off'); render();
}

/* ---- the sync ---- */
async function locateRemote() {
  if (!SYNC.folderId) SYNC.folderId = await driveFolder('DailyProphet', 'root');
  const f = await driveFind(SYNC_FILE, SYNC.folderId);
  SYNC.fileId = f?.id || null;
  return f;
}
async function readRemote(meta) {
  if (!meta) return null;
  const j = await (await gfetch(`${DRIVE}/${meta.id}?alt=media`)).json();
  if (j.format !== 'dailyprophet-sync' || !j.data) throw new Error('the Drive sync file is not a Daily Prophet file');
  if (j.email && j.email !== SYNC.email) throw new Error(`the Drive file belongs to ${j.email}`);
  return j;
}
async function writeRemote(data) {
  const rev = uid('rev');
  const doc = { format: 'dailyprophet-sync', version: 1, email: SYNC.email, rev, updatedAt: new Date().toISOString(), device: deviceName(), data };
  const r = await driveWrite(SYNC.fileId, SYNC_FILE, SYNC.folderId, JSON.stringify(doc), 'application/json');
  SYNC.fileId = r.id; SYNC.version = r.version;
  return rev;
}
function applyMerged(merged, snapshot) {
  // keep edits made on this device while the sync was running
  const finalData = same(S, snapshot) ? merged : merge3(snapshot, S, merged);
  if (same(finalData, S)) return false;
  SYNC.applying = true;
  S = finalData; migrate(); localStorage.setItem(KEY, JSON.stringify(S));
  SYNC.applying = false;
  if (JL.key) unlockWith(JL.key).then(render); else render();
  return true;
}
/* First sync on a device for this email: offer "use Drive" when both sides have data. */
async function firstSync() {
  setSyncStatus('syncing');
  const meta = await locateRemote();
  const remote = await readRemote(meta);
  if (remote && !loadBase()) {
    const choice = await new Promise((res) => {
      openModal('Daily Prophet is already on your Drive', `<p>Your Drive has data from <b>${esc(remote.device || 'another device')}</b>, saved ${esc(new Date(remote.updatedAt).toLocaleString())}.</p>
        <p class="muted small"><b>Use Drive's data</b> replaces what's in this browser (best for a new device). <b>Merge</b> keeps both, so you may get duplicates of the starter lists.</p>`, () => res('drive'), { submitLabel: 'Use Drive’s data', extraFoot: '<button type="button" data-act="sync-merge-choice">Merge both</button>' });
      SYNC.mergeChoice = () => { closeModal(); res('merge'); };
      $('#modal').addEventListener('close', () => res('drive-cancel'), { once: true });
    });
    if (choice === 'drive-cancel') { setSyncStatus('off'); return; }
    const snapshot = structuredClone(S);
    MERGE_PREFER = 'remote';
    let merged; try { merged = choice === 'drive' ? remote.data : merge3(undefined, S, remote.data); } finally { MERGE_PREFER = 'local'; }
    saveBase({ rev: remote.rev, data: remote.data });
    applyMerged(merged, snapshot);
    SYNC.version = meta.version;
  }
  return syncNow();
}
async function syncNow({ silentErrors = false } = {}) {
  if (!SYNC.email) return;
  if (SYNC.busy) { SYNC.again = true; return; }
  if (!(await getToken(false))) { setSyncStatus('reconnect'); armReconnectOnGesture(); return; }
  SYNC.busy = true; setSyncStatus('syncing');
  try {
    const snapshot = structuredClone(S);
    const meta = await locateRemote();
    const base = loadBase();
    const remote = await readRemote(meta);
    let merged = snapshot;
    if (remote && !(base && remote.rev === base.rev)) {
      MERGE_PREFER = base ? 'local' : 'remote';
      try { merged = merge3(base ? base.data : undefined, snapshot, remote.data); } finally { MERGE_PREFER = 'local'; }
    }
    SYNC.remoteRev = remote?.rev || null; SYNC.remoteDevice = remote?.device || ''; SYNC.remoteAt = remote?.updatedAt || '';
    let rev = remote?.rev;
    if (!remote || !same(merged, remote.data)) rev = await writeRemote(merged);
    else SYNC.version = meta.version;
    saveBase({ rev, data: merged });
    if (!loadBase()) console.warn('could not store the sync base (storage full?)');
    SYNC.localRev = rev;
    const pulled = applyMerged(merged, snapshot);
    SYNC.pending = !same(S, merged); // edits made while uploading go up on the next round
    if (SYNC.pending) SYNC.again = true;
    SYNC.last = Date.now();
    setSyncStatus('ok');
    if (route.name === 'settings' && !pulled) render();
    if (pulled) toast('☁︎ Synced changes from your other devices.');
    mirrorReadable(false).catch(() => {});
  } catch (e) {
    if (e.status === 401 || e.scopeMissing) { SYNC.token = null; SYNC.scope = null; localStorage.removeItem('dp.gtoken'); if (e.scopeMissing) SYNC.needConsent = true; setSyncStatus('reconnect', e.scopeMissing ? e.message : ''); }
    else { setSyncStatus('error', e.message); if (!silentErrors) console.warn('sync failed', e); }
  } finally {
    SYNC.busy = false;
    if (SYNC.again) { SYNC.again = false; scheduleSync(); }
  }
}
const scheduleSync = debounce(() => syncNow({ silentErrors: true }), 2500);
/* Escape hatch: make this device exactly match Drive (this device's unsynced edits are dropped). */
async function replaceFromDrive() {
  if (!confirm('Replace everything on this device with the copy on Google Drive? Changes on this device that haven’t synced will be lost.')) return;
  if (!(await getToken(false))) { try { await getToken(true, true); rememberToken(); } catch (e) { toast(e.message); return; } }
  try {
    setSyncStatus('syncing', 'Downloading from Drive…');
    const meta = await locateRemote(); const remote = await readRemote(meta);
    if (!remote) { toast('There is no Daily Prophet file on this account’s Drive yet.'); setSyncStatus('ok'); return; }
    SYNC.applying = true; S = remote.data; migrate(); localStorage.setItem(KEY, JSON.stringify(S)); SYNC.applying = false;
    saveBase({ rev: remote.rev, data: remote.data }); SYNC.version = meta.version; SYNC.remoteRev = remote.rev; SYNC.localRev = remote.rev; SYNC.pending = false;
    SYNC.remoteDevice = remote.device || ''; SYNC.remoteAt = remote.updatedAt || ''; SYNC.last = Date.now();
    if (JL.key) await unlockWith(JL.key);
    setSyncStatus('ok'); render(); toast('This device now matches Google Drive.');
  } catch (e) { setSyncStatus('error', e.message); toast(e.message); }
}
async function pollRemote() {
  if (!SYNC.email || SYNC.busy || document.visibilityState !== 'visible') return;
  if (!NATIVE && SYNC.token && SYNC.exp - Date.now() < 5 * 60000) armReconnectOnGesture(); // renew early on next click
  if (!(await getToken(false))) { setSyncStatus('reconnect'); armReconnectOnGesture(); return; }
  if (!SYNC.fileId || SYNC.pending) { syncNow({ silentErrors: true }); return; }
  try {
    const m = await (await gfetch(`${DRIVE}/${SYNC.fileId}?fields=version`)).json();
    if (m.version !== SYNC.version) syncNow({ silentErrors: true });
  } catch (e) { if (e.status === 404) { SYNC.fileId = null; syncNow({ silentErrors: true }); } else if (e.status === 401) { SYNC.token = null; localStorage.removeItem('dp.gtoken'); setSyncStatus('reconnect'); armReconnectOnGesture(); } }
}
/* Readable copy (Markdown + CSV) beside the sync file, at most every 6 hours or on demand. */
async function mirrorReadable(force) {
  const lastKey = `dp.mirror:${SYNC.email}`;
  if (!force && Date.now() - Number(localStorage.getItem(lastKey) || 0) < 6 * 3600 * 1000) return;
  if (!(await getToken(false))) return;
  const files = buildDriveFiles();
  const listing = {};
  const folderFor = async (dirParts) => {
    let parent = SYNC.folderId, path = '';
    for (const part of dirParts) { path += '/' + part; if (!SYNC.folders[path]) SYNC.folders[path] = await driveFolder(part, parent); parent = SYNC.folders[path]; }
    return parent;
  };
  const existing = async (fid) => {
    if (!listing[fid]) { const j = await (await gfetch(`${DRIVE}?q=${q(`'${fid}' in parents and trashed=false`)}&fields=files(id,name)&pageSize=1000`)).json(); listing[fid] = Object.fromEntries((j.files || []).map((f) => [f.name, f.id])); }
    return listing[fid];
  };
  let n = 0;
  for (const [path, content] of files) {
    const parts = path.split('/').slice(1); // drop the leading "DailyProphet"
    const name = parts.pop();
    const fid = await folderFor(parts);
    const ex = await existing(fid);
    await driveWrite(ex[name] || null, name, fid, content, name.endsWith('.csv') ? 'text/csv' : 'text/markdown');
    n++;
  }
  localStorage.setItem(lastKey, String(Date.now()));
  if (force) toast(`Wrote ${plural(n, 'readable file')} to Drive › DailyProphet.`);
}

/* ---- status UI ---- */
function setSyncStatus(status, detail = '') {
  SYNC.status = status; SYNC.detail = detail;
  const b = $('#syncBadge'); if (!b) return;
  const map = { off: ['☁︎', 'Not syncing', 'Sign in to Google Drive in Settings'], syncing: ['⟳', 'Syncing…', detail || 'Talking to Google Drive'], ok: ['☁︎', 'Synced', `${SYNC.email}${SYNC.last ? ' · ' + new Date(SYNC.last).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''}`], reconnect: ['⚠︎', 'Reconnect', detail || 'Google sign-in expired — click to reconnect'], error: ['⚠︎', 'Sync error', detail] };
  let [icon, label, tip] = map[status] || map.off;
  if (status === 'reconnect' && SYNC.pending) label = 'Not synced';
  b.innerHTML = `<span class="${status === 'syncing' ? 'spin' : ''}">${icon}</span> <span>${label}</span>`;
  b.title = tip; b.dataset.state = status;
  renderSyncBanner();
  if (route.name === 'settings' && !SYNC.applying) { const el = $('#syncState'); if (el) el.textContent = `${label}${tip && status !== 'ok' ? ' — ' + tip : status === 'ok' ? ' · ' + tip : ''}`; }
}
function renderSyncBanner() {
  let el = document.getElementById('syncBanner');
  const show = SYNC.email && (SYNC.status === 'reconnect' || SYNC.status === 'error');
  if (!show) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'syncBanner'; el.dataset.act = 'sync-badge'; document.body.prepend(el); }
  el.className = 'sync-banner';
  el.innerHTML = SYNC.status === 'reconnect'
    ? `☁︎ <b>Sync paused</b> — Google sign-in expired. ${NATIVE ? 'Tap to reconnect.' : 'Click anywhere to reconnect'}${SYNC.pending ? '; your changes are saved here and will upload' : ''}.`
    : `⚠︎ <b>Sync error</b> — ${esc(SYNC.detail || 'could not reach Google Drive')}. Tap to retry.`;
}
function syncSettingsCard() {
  const cid = gClientId();
  const ok = syncOriginOK();
  return `<div class="card"><h2>☁︎ Google Drive sync</h2>
    ${!ok ? `<p class="small" style="color:var(--warn)"><b>Open the app at <a href="http://localhost:4317">http://localhost:4317</a> to sync.</b> Google sign-in doesn’t work when the page is opened as a file (${esc(location.protocol)}). Double-click <code>serve.command</code> in the DailyProphet folder to start it. This browser keeps separate data per address — use Backup / Restore below to bring this copy across.</p>` : ''}
    ${SYNC.email ? `<div class="row wrap"><span>Signed in as <b>${esc(SYNC.email)}</b></span><span class="faint small" id="syncState"></span></div>
      ${SYNC.status === 'reconnect' ? `<div class="row wrap" style="margin-top:8px"><button class="primary" data-act="sync-badge">Reconnect to Google Drive</button><span class="small" style="color:var(--warn)">${esc(SYNC.detail || 'Sign-in expired.')}</span></div>` : ''}
      <div class="row wrap" style="margin-top:10px"><button class="primary" data-act="sync-now">⟳ Sync now</button><button data-act="sync-mirror">Write readable copy now</button><button data-act="sync-replace">⬇ Replace this device with Drive’s copy</button><button data-act="sync-signout">Sign out</button></div>
      <details class="small" style="margin-top:10px" open><summary class="muted">Sync details — compare these on each device</summary>
        <table class="simple" style="margin-top:6px">
          <tr><td class="muted">Google account</td><td><b>${esc(SYNC.email)}</b></td></tr>
          <tr><td class="muted">Drive file</td><td><code>${esc(SYNC.fileId || '— (not found yet)')}</code></td></tr>
          <tr><td class="muted">Drive revision</td><td><code>${esc(SYNC.remoteRev || '—')}</code>${SYNC.remoteDevice ? ` · last written by ${esc(SYNC.remoteDevice)}` : ''}${SYNC.remoteAt ? ` · ${esc(new Date(SYNC.remoteAt).toLocaleString())}` : ''}</td></tr>
          <tr><td class="muted">This device</td><td>${esc(deviceName())} · last synced ${SYNC.last ? esc(new Date(SYNC.last).toLocaleTimeString()) : 'not yet this session'} · base <code>${esc(loadBase()?.rev || 'none')}</code>${SYNC.pending ? ' · <b style="color:var(--warn)">unsynced changes</b>' : ''}</td></tr>
          <tr><td class="muted">App version</td><td><code>${esc(document.querySelector('script[src^="app.js"]')?.getAttribute('src')?.split('v=')[1] || '?')}</code> · ${esc(location.origin)}</td></tr>
        </table>
        <div class="faint">Both devices should show the same account, Drive file and (after syncing) the same revision.</div></details>
      <p class="muted small">Syncs a few seconds after each change, when you come back to the tab, and every 45 seconds. Data lives in <b>My Drive › DailyProphet</b>: <code>${SYNC_FILE}</code> plus Markdown/CSV copies (refreshed every 6 hours). Locked journal entries stay encrypted on Drive.</p>`
    : `<p class="muted small">Sign in with Google to keep this app in sync on every device you open it on. Your Google email is the profile: each account gets its own data, on Drive and in the browser.</p>
      ${NATIVE ? '' : `<label class="field" style="max-width:520px">OAuth client ID (Web application)<input data-input="gclient" value="${esc(cid)}" placeholder="1234…apps.googleusercontent.com"></label>`}
      <div class="row" style="margin-top:10px"><button class="primary" data-act="sync-signin" ${(cid || NATIVE) && ok ? '' : 'disabled'}>Sign in with Google</button></div>
      <details class="small muted" style="margin-top:10px"><summary>One-time Google Cloud setup</summary><ol>
        <li>Google Cloud console → project <b>lyrical-amulet-516518-n8</b> → APIs &amp; Services → make sure <b>Google Drive API</b> is enabled.</li>
        <li>OAuth consent screen → add the scope <code>…/auth/drive.file</code>; while it’s in Testing, add your Gmail as a test user.</li>
        <li>Credentials → your <b>Web application</b> OAuth client → Authorized JavaScript origins → add <code>http://localhost:4317</code> (and any https address you host it on).</li>
        <li>Copy its client ID into the field above, then press Sign in.</li></ol></details>`}
  </div>`;
}

/* ----- Router & render ----- */
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  route = { name: name || 'today', arg: arg ? decodeURIComponent(arg) : null };
}
function render() {
  const main = $('#main');
  const scroll = window.scrollY;
  const active = document.activeElement;
  const focusKey = active && active.dataset && active.dataset.input ? `[data-input="${active.dataset.input}"][data-id="${active.dataset.id || ''}"]` : null;
  const views = { today: viewToday, lists: viewLists, list: () => viewList(route.arg), goals: viewGoals, habits: viewHabits, journal: () => viewJournal(route.arg), recipes: viewRecipes, recipe: () => viewRecipe(route.arg), periods: viewPeriods, settings: viewSettings, library: () => viewLibrary(route.arg), book: () => viewBook(route.arg) };
  main.innerHTML = (views[route.name] || viewToday)();
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === route.name || (route.name === 'list' && a.dataset.route === 'lists') || (route.name === 'recipe' && a.dataset.route === 'recipes') || (route.name === 'book' && a.dataset.route === 'library')));
  window.scrollTo(0, scroll);
  if (focusKey) { const el = main.querySelector(focusKey.replace('[data-id=""]', '')); if (el) { el.focus(); if (el.setSelectionRange && el.type !== 'number' && el.type !== 'date' && el.type !== 'time') { const n = el.value.length; el.setSelectionRange(n, n); } } }
  const addInput = main.querySelector('form[data-form="add-sub"] input'); if (addInput) addInput.focus();
}

/* =========================================================================
 * Modals: item, list, habit, recipe, period, goal
 * ========================================================================= */
function editItemModal(id) {
  const f = findItem(id); if (!f) return;
  const it = f.it;
  openModal('Edit item', `<div class="form-grid">
    <label class="field full">Title<input name="title" value="${esc(it.title)}" required></label>
    <label class="field">Due date<input type="date" name="due" value="${esc(it.due || '')}"></label>
    <label class="field">Time<input type="time" name="time" value="${esc(it.time || '')}"></label>
    <label class="field">Start date<input type="date" name="start" value="${esc(it.start || '')}"></label>
    <label class="field">Repeat<select name="repeat" data-input="repeat-select">${REPEATS.map(([v, l]) => `<option value="${v}" ${(it.repeat || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="field full ${it.repeat ? '' : 'hidden'}" id="anchorWrapOuter">When it repeats<div id="anchorWrap">${anchorPickerHTML(it.repeat || 'weekly', it.anchor || it.due || today(), 'anchorDate', it.anchorDay)}</div>
      ${it.children?.length ? `<label class="row small" style="margin-top:8px"><input type="checkbox" name="withChildren"> Also apply this repeat & day to its ${plural(progressOf(it.children).total, 'sub-item')}</label>` : ''}</div>
    <label class="field">Reminder<input type="datetime-local" name="remind" value="${esc(it.remind || '')}"></label>
    <label class="field">Priority<select name="prio">${[['', 'None'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High']].map(([v, l]) => `<option value="${v}" ${(it.prio || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field">Quantity<input name="qty" value="${esc(it.qty || '')}" placeholder="2 packs"></label>
    <label class="field">Tags<input name="tags" value="${esc((it.tags || []).join(', '))}" placeholder="urgent, baby"></label>
    <label class="field full">Notes<textarea name="notes" rows="3">${esc(it.notes || '')}</textarea></label>
    <label class="field full">Move to list<select name="list">${S.lists.filter((l) => !l.archived).map((l) => `<option value="${l.id}" ${l.id === f.list.id ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select></label>
    <div class="kv full">Original start <b>${esc(fmtDate(it.ostart) || '—')}</b>${it.odue ? ` · Originally due <b>${esc(fmtDate(it.odue))}</b>` : ''}${it.rolled ? ` · Pushed <b>${it.rolled}×</b>` : ''}${it.done_at ? ` · Done ${esc(it.done_at.replace('T', ' '))}` : ''}</div>
  </div>`, (d) => {
    const prevDue = it.due;
    const prevAnchor = it.anchor, prevRepeat = it.repeat;
    it.title = d.title || it.title; it.time = d.time || null; it.repeat = d.repeat || null;
    const ra = readAnchor();
    it.anchor = it.repeat ? (ra.anchor || it.anchor || null) : null;
    it.anchorDay = it.repeat ? (ra.anchorDay || null) : null; it.remind = d.remind || null; it.prio = d.prio || null; it.qty = d.qty; it.notes = d.notes;
    it.tags = d.tags ? d.tags.split(',').map((s) => s.trim()).filter(Boolean) : [];
    if (d.start && d.start !== it.start) { it.ostart ||= it.start; it.start = d.start; }
    const newDue = d.due || null;
    if (newDue !== prevDue) {
      if (prevDue && newDue && newDue > prevDue && !it.done) shiftDue(f.list, it, newDue, 'manual');
      else it.due = newDue;
    }
    if (it.repeat && (it.anchor !== prevAnchor || it.repeat !== prevRepeat) && newDue === prevDue) it.due = firstOccurrence(it.repeat, it.anchor || today(), today(), it.anchorDay);
    if (d.withChildren && it.children?.length) applyAnchor(it.children, it.repeat, { anchor: it.anchor, anchorDay: it.anchorDay }, true);
    if (it.remind) Object.keys(S.reminders.fired).filter((k) => k.startsWith(`item.${it.id}.`)).forEach((k) => delete S.reminders.fired[k]);
    if (d.list && d.list !== f.list.id) { f.arr.splice(f.index, 1); listById(d.list).items.push(it); }
    stretchTimelines(f.list);
    save();
  });
  syncAllAnchorPickers();
}
function pushMenu(id) {
  const t = today();
  const nextMon = (() => { let d = addDays(t, 1); while (parseYmd(d).getDay() !== 1) d = addDays(d, 1); return d; })();
  openModal('Push to later', `<div class="row wrap" style="margin-bottom:12px">
    ${[[addDays(t, 1), 'Tomorrow'], [addDays(t, 2), 'In 2 days'], [nextMon, 'Next Monday'], [addDays(t, 7), 'In a week'], [addDays(t, 30), 'In a month']].map(([d, l]) => `<button type="button" data-act="push-to" data-id="${id}" data-to="${d}">${l}<span class="faint small">${esc(fmtShort(d))}</span></button>`).join('')}
  </div><label class="field">Or pick a date<input type="date" name="to" min="${addDays(t, 1)}"></label>
  <p class="faint small">The original start and due dates are kept; the push is logged.</p>`, (d) => { if (d.to) { pushItem(id, d.to); save(); } }, { submitLabel: 'Push' });
}
function editListModal(id, presetCat) {
  const l = id ? listById(id) : null;
  const catId = l?.category || presetCat || sortedCats()[0].id;
  const choreCat = !!catById(catId)?.chores;
  openModal(l ? 'Edit list' : 'New list', `<div class="form-grid">
    <label class="field full">Name<input name="title" value="${esc(l?.title || '')}" ${choreCat ? '' : 'required'} placeholder="${choreCat ? 'Leave empty to use the frequency, e.g. “Weekly”' : 'Costco'}"></label>
    <label class="field">Category<select name="category">${sortedCats().map((c) => `<option value="${c.id}" ${c.id === catId ? 'selected' : ''}>${esc(c.icon || '')} ${esc(c.name)}</option>`).join('')}</select></label>
    <label class="field">Type<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${(l?.kind || (choreCat ? 'chores' : presetCat === 'shopping' ? 'shopping' : presetCat === 'work' || presetCat === 'growth' ? 'project' : 'custom')) === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
    <label class="field">Repeat every item (chores)<select name="freq"><option value="">— none —</option>${CHORE_FREQS.concat(REPEATS.filter((r) => r[0] && !CHORE_FREQS.some((c) => c[0] === r[0]))).map(([v, t]) => `<option value="${v}" ${(l?.freq || (choreCat && !l ? 'weekly' : '')) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field">Icon (emoji)<input name="icon" value="${esc(l?.icon || '')}" maxlength="4" placeholder="🛒"></label>
    ${l?.freq ? '<p class="faint small full">Changing the frequency updates the repeat on every item in this list.</p>' : ''}
  </div>`, (d) => {
    const freq = d.freq || null;
    const title = d.title || (freq ? repeatLabel(freq) : '');
    if (!title) { toast('Give the list a name.'); return false; }
    const kind = freq && d.kind === 'custom' ? 'chores' : d.kind;
    if (l) {
      if (freq && freq !== l.freq) for (const { it } of walk(l.items)) it.repeat = freq;
      Object.assign(l, { title, kind, category: d.category, freq, icon: d.icon || KINDS[kind].icon });
      save();
    } else {
      const nl = { id: uid('l'), title, kind, category: d.category, freq, icon: d.icon || (freq ? '🧹' : KINDS[kind].icon), sort: freq ? freqRank(freq) : S.lists.length, archived: false, created: today(), items: [] };
      S.lists.push(nl); location.hash = `#/list/${nl.id}`; save();
    }
  }, { extraFoot: l ? `<button type="button" class="danger" data-act="archive-list" data-id="${l.id}">Archive list</button>` : '' });
}
function newGoalModal() {
  const goalLists = S.lists.filter((l) => isGoalKind(l.kind) && !l.archived);
  openModal('New goal', `<div class="form-grid">
    <label class="field full">Goal<input name="title" required placeholder="Run a 5K · Learn Spanish A2 · Read 12 books"></label>
    <label class="field">List<select name="list">${goalLists.map((l) => `<option value="${l.id}">${esc(l.icon || '')} ${esc(l.title)}</option>`).join('')}</select></label>
    <label class="field">Start date<input type="date" name="start" value="${today()}"></label>
    <label class="field">Target date<input type="date" name="due"></label>
    <label class="field full">First tasks (one per line, optional)<textarea name="tasks" rows="4" placeholder="Buy running shoes&#10;Run 1K three times this week"></textarea></label>
  </div>`, (d) => {
    const l = listById(d.list) || goalLists[0];
    if (!l) { toast('Create a Learning or Health goal list first.'); return; }
    const start = d.start || today();
    const g = newItem(d.title, { start, ostart: start, due: d.due || null, children: (d.tasks || '').split('\n').map((s) => s.trim()).filter(Boolean).map((s) => newItem(s, { start, ostart: start })) });
    l.items.push(g); save();
  }, { submitLabel: 'Create goal' });
}
function editHabitModal(id) {
  const h = id ? S.habits.find((x) => x.id === id) : null;
  const days = h?.days === 'daily' || !h ? DOW : h.days.split(',');
  openModal(h ? 'Edit habit' : 'New habit', `<div class="form-grid">
    <label class="field">Name<input name="name" value="${esc(h?.name || '')}" required placeholder="Vitamin D"></label>
    <label class="field">Group<input name="tag" list="habitTags" value="${esc(h?.tag || '')}" placeholder="Nutrition, Exercise…"><datalist id="habitTags">${[...new Set(S.habits.map((x) => x.tag).filter(Boolean))].map((t) => `<option value="${esc(t)}">`).join('')}</datalist></label>
    <label class="field">Type<select name="kind">${[['check', 'Checkmark'], ['count_min', 'Number — at least'], ['count_max', 'Number — at most'], ['text', 'Note (what did you do)']].map(([v, l]) => `<option value="${v}" ${h?.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field">Reminder time<input type="time" name="remind_at" value="${esc(h?.remind_at || '')}"></label>
    <label class="field">Target (numbers)<input name="target" inputmode="decimal" value="${esc(h?.target ?? '')}" placeholder="8"></label>
    <label class="field">Unit<input name="unit" value="${esc(h?.unit || '')}" placeholder="cups"></label>
    <div class="field full">Days<div class="row wrap">${DOW.map((d) => `<label class="chip"><input type="checkbox" name="day_${d}" ${days.includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div>
    ${h ? `<label class="row full"><input type="checkbox" name="enabled" ${h.enabled ? 'checked' : ''}> Active (uncheck to pause — history is kept)</label>` : ''}
  </div>`, (d) => {
    const sel = DOW.filter((x) => d['day_' + x]);
    const daysStr = sel.length === 7 || !sel.length ? 'daily' : DOW.slice(1).concat('sun').filter((x) => sel.includes(x)).join(',');
    const vals = { name: d.name, tag: d.tag, kind: d.kind, remind_at: d.remind_at || '', target: d.target === '' ? null : Number(d.target), unit: d.unit, days: daysStr };
    if (h) { Object.assign(h, vals, { enabled: !!d.enabled }); delete S.reminders.fired[`habit.${h.id}.${today()}`]; }
    else S.habits.push({ id: uniqueHabitId(d.name), ...vals, enabled: true, sort: S.habits.length, created: today() });
    save();
  }, { extraFoot: h ? `<button type="button" class="danger" data-act="delete-habit" data-id="${h.id}">Delete</button>` : '' });
}
function editRecipeModal(id) {
  const r = id ? S.recipes.find((x) => x.id === id) : null;
  openModal(r ? 'Edit recipe' : 'New recipe', `<div class="form-grid">
    <label class="field full">Title<input name="title" value="${esc(r?.title || '')}" required placeholder="Ragi porridge"></label>
    <label class="field">For<select name="audience"><option value="baby" ${r?.audience === 'baby' ? 'selected' : ''}>🍼 Baby</option><option value="adult" ${r?.audience !== 'baby' ? 'selected' : ''}>🍽️ Adult</option></select></label>
    <label class="field">Age (baby)<input name="age" value="${esc(r?.age || '')}" placeholder="6m+"></label>
    <label class="field">Servings<input name="servings" value="${esc(r?.servings || '')}"></label>
    <label class="field">Prep minutes<input name="prep_minutes" inputmode="numeric" value="${esc(r?.prep_minutes || '')}"></label>
    <label class="field full">Tags<input name="tags" value="${esc((r?.tags || []).join(', '))}" placeholder="breakfast, iron-rich"></label>
    <label class="field full">Links (one per line)<textarea name="links" rows="2" placeholder="https://youtube.com/…">${esc((r?.links || []).join('\n'))}</textarea></label>
    <div class="field full"><div class="row">Recipe (Markdown: lists, tables, links)<span class="spacer"></span><button type="button" class="chip" data-act="insert-template" data-t="recipe">+ Ingredients/steps</button><button type="button" class="chip" data-act="insert-template" data-t="table">+ Table</button></div>
      <textarea name="body" rows="12" id="recipeBody">${esc(r?.body ?? RECIPE_TEMPLATE)}</textarea></div>
  </div>`, (d) => {
    const vals = { title: d.title, audience: d.audience, age: d.age, servings: d.servings, prep_minutes: d.prep_minutes ? Number(d.prep_minutes) : null, tags: d.tags.split(',').map((s) => s.trim()).filter(Boolean), links: d.links.split('\n').map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s)), body: $('#recipeBody').value, updated_at: nowLocal() };
    if (r) Object.assign(r, vals); else { const nr = { id: uid('r'), ...vals }; S.recipes.push(nr); location.hash = `#/recipe/${nr.id}`; }
    save();
  }, { extraFoot: r ? `<button type="button" class="danger" data-act="delete-recipe" data-id="${r.id}">Delete</button>` : '' });
}
function editPeriodModal(id) {
  const p = id ? S.periods.find((x) => x.id === id) : null;
  openModal(p ? 'Edit period' : 'Log period', `<div class="form-grid">
    <label class="field">Start<input type="date" name="start_date" value="${esc(p?.start_date || today())}" required max="${today()}"></label>
    <label class="field">End (leave empty if ongoing)<input type="date" name="end_date" value="${esc(p?.end_date || '')}"></label>
    <label class="field">Flow<select name="flow"><option value="">—</option>${FLOWS.map((f) => `<option ${p?.flow === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
    <div class="field full">Symptoms<div class="row wrap">${SYMPTOMS.map((s) => `<label class="chip"><input type="checkbox" name="sym_${s}" ${p?.symptoms?.includes(s) ? 'checked' : ''}> ${s}</label>`).join('')}</div></div>
    <label class="field full">Notes<textarea name="notes" rows="2">${esc(p?.notes || '')}</textarea></label>
  </div>`, (d) => {
    if (d.end_date && d.end_date < d.start_date) { toast('End date is before start date.'); return false; }
    const vals = { start_date: d.start_date, end_date: d.end_date || null, flow: d.flow || null, symptoms: SYMPTOMS.filter((s) => d['sym_' + s]), notes: d.notes };
    if (p) Object.assign(p, vals); else S.periods.push({ id: uid('p'), ...vals });
    save();
  }, { extraFoot: p ? `<button type="button" class="danger" data-act="delete-period" data-id="${p.id}">Delete</button>` : '' });
}

/* =========================================================================
 * Events (delegated)
 * ========================================================================= */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act, id = a.dataset.id;
  const handlers = {
    'toggle': () => toggleItem(id),
    'collapse': () => { const f = findItem(id); if (f) { f.it.collapsed = !f.it.collapsed; save(); } },
    'add-sub': () => { viewState.addingUnder = id; render(); },
    'cancel-sub': () => { viewState.addingUnder = null; render(); },
    'edit-item': () => editItemModal(id),
    'del-item': () => { const f = findItem(id); if (f && (!f.it.children?.length || confirm(`Delete “${f.it.title}” and its ${progressOf(f.it.children).total} sub-items?`))) { f.arr.splice(f.index, 1); save(); toast('Deleted.'); } },
    'push-menu': () => pushMenu(id),
    'push-to': () => { pushItem(id, a.dataset.to); closeModal(); save(); toast(`Pushed to ${fmtDate(a.dataset.to)}.`); },
    'push-all-tomorrow': () => {
      const t = today(), to = addDays(t, 1); let n = 0;
      for (const list of S.lists) { if (list.archived) continue; for (const { it, depth } of walk(list.items)) if (!it.done && !it.time && !it.repeat && ((it.due && it.due <= t) || (list.kind === 'today' && depth === 0 && !it.due))) { if (shiftDue(list, it, to, 'manual')) n++; } stretchTimelines(list); }
      save(); toast(`Pushed ${plural(n, 'task')} to tomorrow.`);
    },
    'new-list': () => editListModal(null, a.dataset.cat),
    'new-cat': () => editCatModal(null),
    'keep-import': () => keepImportModal(),
    'sync-signin': () => signInToDrive(),
    'sync-now': () => syncNow(),
    'sync-mirror': () => mirrorReadable(true).catch((e) => toast('Could not write readable copy: ' + e.message)),
    'sync-signout': () => signOutOfDrive(),
    'sync-replace': () => replaceFromDrive(),
    'sync-merge-choice': () => SYNC.mergeChoice && SYNC.mergeChoice(),
    'sync-badge': () => { if (SYNC.status === 'reconnect') reconnectDrive(); else if (SYNC.email) syncNow(); else location.hash = '#/settings'; },
    'bulk-add': () => bulkAddModal(id),
    'anchor-wd': () => { const box = a.closest('.anchor-picker'); box.dataset.wd = a.dataset.wd; box.querySelectorAll('[data-act=anchor-wd]').forEach((b) => b.classList.toggle('on', b === a)); const sel = box.querySelector('[data-part=week]'); if (sel) [...sel.options].forEach((o, k) => (o.textContent = weekOptLabel(k, weekdayInWeek(Number(a.dataset.wd), k)))); syncAnchorPicker(box); },
    'anchor-item': () => anchorModal({ itemId: id }),
    'anchor-list': () => anchorModal({ listId: id }),
    'edit-cat': () => editCatModal(id),
    'delete-cat': () => {
      const c = catById(id); const others = sortedCats().filter((x) => x.id !== id); if (!others.length) return;
      const ls = S.lists.filter((l) => l.category === id);
      if (!confirm(`Delete category “${c.name}”?${ls.length ? ` Its ${plural(ls.length, 'list')} move to “${others[0].name}”.` : ''}`)) return;
      ls.forEach((l) => (l.category = others[0].id)); S.categories = S.categories.filter((x) => x.id !== id); closeModal(); save();
    },
    'cat-collapse': () => { const c = catById(id); c.collapsed = !c.collapsed; save(); },
    'cat-collapse-all': () => { const all = S.categories.every((c) => c.collapsed); S.categories.forEach((c) => (c.collapsed = !all)); save(); },
    'cat-move': () => { const cs = sortedCats(); const i = cs.findIndex((c) => c.id === id), j = i + Number(a.dataset.dir); if (j < 0 || j >= cs.length) return; [cs[i], cs[j]] = [cs[j], cs[i]]; cs.forEach((c, k) => (c.sort = k)); save(); },
    'habit-group': () => { const t = a.dataset.tag; S.settings.habitCollapsed[t] = !S.settings.habitCollapsed[t]; save(); },
    'bulk-toggle': () => { setTimeout(() => (viewState.bulkOpen = !!a.closest('details')?.open), 0); return 'native'; },
    'shuffle': () => { const k = { quote: 'quoteShift', idiom: 'idiomShift' }[a.dataset.what] || 'passageShift'; viewState[k] = (viewState[k] || 0) + 1; render(); },
    'dedup-quotes': () => dedupModal(),
    'delete-idiom': () => { if (confirm('Delete this idiom?')) { S.idioms = S.idioms.filter((x) => x.id !== id); save(); } },
    'clear-quotes': () => { const n = S.quotes.length; if (n && confirm(`Delete all ${plural(n, 'quote')}? Make a backup first if you might want them back.`)) { S.quotes = []; save(); toast(`Deleted ${plural(n, 'quote')}.`); } },
    'fav-quote': () => { const q = S.quotes.find((x) => x.id === id); q.fav = !q.fav; save(); },
    'edit-quote': () => editQuoteModal(id),
    'delete-quote': () => { if (confirm('Delete this quote?')) { S.quotes = S.quotes.filter((x) => x.id !== id); save(); } },
    'new-book': () => editBookModal(null),
    'edit-book': () => editBookModal(id),
    'delete-book': () => { const b = S.books.find((x) => x.id === id); if (confirm(`Delete “${b.title}” and its ${plural((b.passages || []).length, 'passage')}?`)) { S.books = S.books.filter((x) => x.id !== id); closeModal(); location.hash = '#/library/books'; save(); } },
    'book-status': () => { const b = S.books.find((x) => x.id === id); b.status = a.dataset.st; if (b.status === 'read' && !b.finished) b.finished = today(); if (b.status === 'reading' && !b.started) b.started = today(); save(); },
    'delete-passage': () => { const b = S.books.find((x) => x.id === id); if (confirm('Delete this passage?')) { b.passages = b.passages.filter((p) => p.id !== a.dataset.pid); save(); } },
    'theme-mode': () => { setThemeMode(a.dataset.m); render(); },
    'passcode': () => passcodeModal(),
    'passcode-remove': () => removePasscodeModal(),
    'lock-all': () => withJournalKey(lockAllEntries),
    'journal-unlock': () => askPin(),
    'journal-lock-now': () => { lockJournal(); toast('Journal locked.'); },
    'journal-lock': () => { const d = a.dataset.date; withJournalKey(() => lockEntry(d)); },
    'journal-unlock-entry': () => {
      const d = a.dataset.date;
      if (!confirm('Remove the lock from this entry? It will be stored unencrypted.')) return;
      withJournalKey(() => { const j = S.journal[d], c = JL.cache[d] || { body: '', tags: [] }; j.body = c.body || ''; j.tags = c.tags || []; delete j.enc; j.locked = false; delete JL.cache[d]; save(); });
    },
    'edit-list': () => editListModal(id),
    'archive-list': () => { const l = listById(id); l.archived = true; closeModal(); location.hash = '#/lists'; save(); toast(`Archived “${l.title}”.`); },
    'unarchive-list': () => { listById(id).archived = false; save(); },
    'delete-list': () => { const l = listById(id); if (confirm(`Permanently delete “${l.title}”? This cannot be undone.`)) { S.lists = S.lists.filter((x) => x.id !== id); save(); } },
    'uncheck-all': () => { const l = listById(id); for (const { it } of walk(l.items)) { it.done = false; it.done_at = null; } save(); },
    'clear-done': () => { const l = listById(id); const prune = (arr) => arr.filter((it) => !it.done).map((it) => ({ ...it, children: prune(it.children || []) })); const before = progressOf(l.items).total; l.items = prune(l.items); save(); toast(`Removed ${before - progressOf(l.items).total} done items.`); },
    'new-goal': () => newGoalModal(),
    'habit-toggle': () => { const v = habitValue(a.dataset.date, id); setHabit(a.dataset.date, id, habitDone({ kind: 'check' }, v) ? null : 1); },
    'habit-step': () => { const h = S.habits.find((x) => x.id === id); const v = Number(habitValue(a.dataset.date, id) || 0) + Number(a.dataset.step); setHabit(a.dataset.date, id, v <= 0 ? null : v); void h; },
    'habit-day': () => { const d = Number(a.dataset.delta); viewState.habitDate = d === 0 ? null : addDays(viewState.habitDate || today(), d); if (viewState.habitDate >= today()) viewState.habitDate = null; render(); },
    'heat-cell': () => { viewState.habitDate = a.dataset.date === today() ? null : a.dataset.date; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    'stats-range': () => { viewState.statsRange = a.dataset.range; if (a.dataset.range === 'custom' && !viewState.statsFrom) { viewState.statsFrom = addDays(today(), -29); viewState.statsTo = today(); } render(); },
    'new-habit': () => editHabitModal(null),
    'edit-habit': () => editHabitModal(id),
    'delete-habit': () => { const h = S.habits.find((x) => x.id === id); if (confirm(`Delete “${h.name}”? Its tracker history is kept in the data but hidden. (Tip: pause instead.)`)) { S.habits = S.habits.filter((x) => x.id !== id); closeModal(); save(); } },
    'habit-move': () => { const hs = S.habits.slice().sort((x, y) => x.sort - y.sort); const i = hs.findIndex((x) => x.id === id), j = i + Number(a.dataset.dir); if (j < 0 || j >= hs.length) return; [hs[i], hs[j]] = [hs[j], hs[i]]; hs.forEach((h, k) => (h.sort = k)); save(); },
    'export-tracker': () => { download(`tracker-${today()}.csv`, trackerCSV(), 'text/csv'); },
    'ask-notify': () => askNotify(),
    'test-reminder': () => fireReminder({ key: 'test.' + Date.now(), title: 'Test reminder', body: 'This is how reminders look. Snooze or mark done.' }),
    'journal-mood': async () => { const d = a.dataset.date, v = Number(a.dataset.v); const cur = S.journal[d]?.mood; await writeJournal(d, { mood: cur === v ? null : v }); render(); },
    'journal-preview': () => { viewState.journalPreview = !viewState.journalPreview; render(); },
    'new-recipe': () => editRecipeModal(null),
    'edit-recipe': () => editRecipeModal(id),
    'delete-recipe': () => { const r = S.recipes.find((x) => x.id === id); if (confirm(`Delete recipe “${r.title}”?`)) { S.recipes = S.recipes.filter((x) => x.id !== id); closeModal(); location.hash = '#/recipes'; save(); } },
    'recipe-filter': () => { viewState.recipeFilter = a.dataset.f; render(); },
    'insert-template': () => { const ta = $('#recipeBody'); const tpl = a.dataset.t === 'table' ? TABLE_TEMPLATE : RECIPE_TEMPLATE; const pos = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, pos) + (pos && ta.value[pos - 1] !== '\n' ? '\n' : '') + tpl + ta.value.slice(pos); ta.focus(); },
    'recipe-to-grocery': () => {
      const r = S.recipes.find((x) => x.id === id); const g = S.lists.find((l) => l.kind === 'grocery' && !l.archived);
      if (!g) { toast('No grocery list found.'); return; }
      const m = /#+\s*ingredients?\s*\n([\s\S]*?)(\n#|$)/i.exec(r.body || '');
      let lines = m ? m[1].split('\n') : (r.body || '').split('\n');
      lines = lines.map((s) => s.replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '').trim()).filter((s) => s && !s.startsWith('|') && !s.startsWith('#'));
      // table rows: | Ingredient | Amount |
      const tbl = (r.body || '').split('\n').filter((s) => /^\s*\|/.test(s)).slice(2).map((s) => s.split('|').map((c) => c.trim()).filter(Boolean)).filter((c) => c.length);
      const items = (m ? lines : []).concat(tbl.map((c) => c[0] + (c[1] ? ` (${c[1]})` : '')));
      if (!items.length) { toast('Add an “## Ingredients” list or an ingredient table to the recipe first.'); return; }
      items.forEach((s) => g.items.push(newItem(s, { tags: [slugify(r.title)] })));
      save(); toast(`Added ${plural(items.length, 'ingredient')} to ${g.title}.`);
    },
    'new-period': () => editPeriodModal(null),
    'edit-period': () => editPeriodModal(id),
    'period-end': () => { const p = S.periods.find((x) => x.id === id); p.end_date = today(); save(); },
    'delete-period': () => { if (confirm('Delete this period entry?')) { S.periods = S.periods.filter((x) => x.id !== id); closeModal(); save(); } },
    'show-rollover-log': () => openModal('Push log', `<div style="max-height:60vh;overflow:auto"><table class="simple"><thead><tr><th>When</th><th>Item</th><th>From → To</th><th></th></tr></thead><tbody>${S.rolloverLog.slice(-300).reverse().map((r) => `<tr><td class="small">${esc(r.at.replace('T', ' '))}</td><td>${esc(r.title)}</td><td class="small">${esc(r.from_due || '—')} → ${esc(r.to_due)}</td><td class="small faint">${esc(r.reason)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Nothing pushed yet.</td></tr>'}</tbody></table></div>`, () => {}, { submitLabel: 'Close' }),
    'export-zip': () => { download(`DailyProphet-${today()}.zip`, makeZip(buildDriveFiles())); toast('Exported. Unzip it into Google Drive to keep a readable copy.'); },
    'export-json': () => download(`dailyprophet-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'),
    'reset-all': () => { if (confirm('Erase ALL Daily Prophet data in this browser? Export a backup first!') && prompt('Type ERASE to confirm') === 'ERASE') { localStorage.removeItem(KEY); if (SYNC.email) localStorage.removeItem(baseKey()); load(); render(); toast(SYNC.email ? 'Erased on this device. Your Drive copy is untouched; sign out first if you don’t want it to sync back.' : 'All data erased. Fresh start.'); } },
    'modal-close': () => closeModal(),
    'toast-close': () => a.closest('.toast')?.remove(),
    'rem-done': () => {
      const t = a.closest('.toast'); const r = JSON.parse(t.dataset.payload); t.remove();
      if (r.habitId) { const h = S.habits.find((x) => x.id === r.habitId); if (h && h.kind !== 'check') { viewState.habitDate = r.date === today() ? null : r.date; location.hash = '#/habits'; render(); return; } setHabit(r.date, r.habitId, 1); }
      else if (r.itemId) toggleItem(r.itemId, true);
    },
    'rem-snooze': () => { const t = a.closest('.toast'); const r = JSON.parse(t.dataset.payload); t.remove(); snooze(r, Number(a.dataset.min)); },
  };
  if (handlers[act]) { if (act === 'bulk-toggle') { handlers[act](); return; } e.preventDefault(); await handlers[act](); }
});

document.addEventListener('submit', (e) => {
  const form = e.target;
  if (form.id === 'modalForm') {
    e.preventDefault();
    if (e.submitter && e.submitter.value !== 'ok') return;
    const fn = modalSubmit;
    const res = fn ? fn(formData()) : null;
    if (res !== false) closeModal();
    return;
  }
  const kind = form.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(form).entries());
  if (kind === 'quick') { quickAdd(fd.q || ''); }
  else if (kind === 'bulk-quotes') {
    const { added, dup } = importQuotes(fd.text);
    viewState.bulkOpen = false;
    save();
    toast(added ? `Imported ${plural(added, 'quote')}${dup ? ` · ${dup} skipped (duplicates or empty)` : ''}.` : 'No new quotes found. Separate quotes with a blank line.');
  }
  else if (kind === 'add-idiom') { const idiom = (fd.idiom || '').trim(); if (!idiom) return; (S.idioms ||= []).push({ id: uid('idm'), idiom, meaning: (fd.meaning || '').trim(), example: (fd.example || '').trim(), added: today() }); save(); toast('Idiom saved.'); }
  else if (kind === 'add-quote') { const text = (fd.text || '').trim(); if (!text) return; S.quotes.push({ id: uid('q'), text, author: (fd.author || '').trim(), source: (fd.source || '').trim(), fav: false, added: today() }); save(); toast('Quote saved.'); }
  else if (kind === 'add-passage') { const b = S.books.find((x) => x.id === form.dataset.id); const text = (fd.text || '').trim(); if (!b || !text) return; (b.passages ||= []).push({ id: uid('p'), text, page: (fd.page || '').trim(), added: today() }); save(); toast('Passage saved.'); }
  else if (kind === 'add-item') {
    const l = listById(form.dataset.id); const title = (fd.title || '').trim(); if (!title) return;
    const extra = {}; if (fd.due) extra.due = fd.due; if (fd.qty) extra.qty = fd.qty.trim();
    if (l.kind === 'today' && !extra.due) extra.due = today();
    if (l.freq) { form.reset(); choreAnchorModal(l, title, fd.due); return; }
    // allow quick "Milk x2" in shopping
    l.items[l.kind === 'shopping' || l.kind === 'grocery' ? 'unshift' : 'push'](newItem(title, extra));
    save();
    const inp = $(`form[data-form="add-item"] input[name="title"]`); if (inp) inp.focus();
  } else if (kind === 'add-sub') {
    const f = findItem(form.dataset.id); const title = (fd.title || '').trim(); if (!f || !title) return;
    const rep = f.it.repeat || f.list.freq || null;
    f.it.children ||= []; f.it.children.push(newItem(title, rep ? { repeat: rep, anchor: f.it.anchor || null, anchorDay: f.it.anchorDay || null, due: f.it.anchor ? firstOccurrence(rep, f.it.anchor, today(), f.it.anchorDay) : f.it.due || today() } : {})); f.it.collapsed = false;
    if (f.it.done) { f.it.done = false; f.it.done_at = null; }
    save(); // keep the inline add open for rapid entry
  }
});

document.addEventListener('change', (e) => {
  const el = e.target, k = el.dataset.input;
  if (!k) return;
  if (k === 'bulk-opt') { renderBulkPreview(); return; }
  if (k === 'anchor-ctl') { syncAnchorPicker(el.closest('.anchor-picker')); return; }
  if (k === 'repeat-select' || k === 'anchor-repeat') {
    $('#anchorWrapOuter')?.classList.toggle('hidden', !el.value);
    const wrap = $('#anchorWrap');
    if (wrap && el.value) { const cur = readAnchor(); wrap.innerHTML = anchorPickerHTML(el.value, cur.anchor, 'anchorDate', cur.anchorDay); syncAllAnchorPickers(); }
    return;
  }
  if (k === 'habit-num') setHabit(el.dataset.date, el.dataset.id, el.value === '' ? null : Number(el.value));
  else if (k === 'habit-text') setHabit(el.dataset.date, el.dataset.id, el.value.trim() || null);
  else if (k === 'habit-remind') { const h = S.habits.find((x) => x.id === el.dataset.id); h.remind_at = el.value; delete S.reminders.fired[`habit.${h.id}.${today()}`]; save(); if (el.value && notifyPermission() === 'default') toast('Tip: enable notifications in Settings to get reminders outside the page.'); }
  else if (k === 'stats-from') { viewState.statsFrom = el.value; render(); }
  else if (k === 'stats-to') { viewState.statsTo = el.value; render(); }
  else if (k === 'journal-date') { if (el.value) location.hash = `#/journal/${el.value}`; }
  else if (k === 'journal-tags') saveJournal(el.dataset.date, { tags: el.value.split(',').map((s) => s.trim()).filter(Boolean) });
  else if (k === 'setting-rollover') { S.settings.rollover = el.checked; save(); }
  else if (k === 'goodreads-file' && el.files[0]) {
    el.files[0].text().then((txt) => {
      try { const { added, updated } = importGoodreads(txt); save(); toast(`Goodreads: added ${plural(added, 'book')}${updated ? `, updated ${updated}` : ''}.`); }
      catch (err) { toast('Could not import: ' + err.message); }
    });
    el.value = '';
  }
  else if (k === 'gclient') { localStorage.setItem('dp.gclient', el.value.trim()); render(); }
  else if (k === 'starter-quotes') { S.settings.starterQuotes = el.checked; save(); }
  else if (k === 'starter-idioms') { S.settings.starterIdioms = el.checked; save(); }
  else if (k === 'lock-new') { S.settings.lockNewEntries = el.checked; save(); }
  else if (k === 'theme-dark' && el.value) { localStorage.setItem('dp.themeDark', el.value); applyTheme(); }
  else if (k === 'theme-light' && el.value) { localStorage.setItem('dp.themeLight', el.value); applyTheme(); }
  else if (k === 'setting-calendar') { S.settings.calendarId = el.value.trim(); save(true); toast('Saved.'); }
  else if (k === 'ics-file' && el.files[0]) { el.files[0].text().then(importICS); el.value = ''; }
  else if (k === 'import-json' && el.files[0]) {
    el.files[0].text().then((txt) => {
      try { const data = JSON.parse(txt); if (!data.lists || !data.habits) throw new Error('not a Daily Prophet backup'); if (!confirm('Replace all current data with this backup?')) return; S = data; migrate(); lockJournal(); save(); toast('Backup restored.'); }
      catch (err) { toast('Could not restore: ' + err.message); }
    });
    el.value = '';
  }
});
document.addEventListener('input', (e) => {
  const el = e.target, k = el.dataset.input;
  if (k === 'bulk-text' || k === 'bulk-opt') { renderBulkPreview(); return; }
  if (k === 'anchor-ctl' && el.type === 'date') { syncAnchorPicker(el.closest('.anchor-picker')); return; }
  if (k === 'journal-body') { saveJournal(el.dataset.date, { body: el.value }); touchJournalLock(); }
  else if (k === 'recipe-q') { viewState.recipeQ = el.value; rerenderKeepFocus(); }
  else if (k === 'journal-q') { viewState.journalQ = el.value; rerenderKeepFocus(); }
});
const rerenderKeepFocus = debounce(() => render(), 150);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && viewState.addingUnder) { viewState.addingUnder = null; render(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); location.hash = '#/today'; setTimeout(() => $('form[data-form="quick"] input')?.focus(), 30); }
});
document.addEventListener('paste', (e) => {
  const ta = e.target;
  if (!ta || !ta.matches?.('textarea[data-rich]')) return;
  if (ta.id === 'bulkText' && !$('#bulkRich')?.checked) return;
  const html = e.clipboardData?.getData('text/html');
  if (!html || !/<(ul|ol|li|h[1-6]|p|div|br|table|b|strong)\b/i.test(html)) return;
  const md = htmlToListText(html);
  if (!md) return;
  e.preventDefault();
  ta.setRangeText(md, ta.selectionStart, ta.selectionEnd, 'end');
  if (ta.id === 'bulkText') renderBulkPreview();
});
document.addEventListener('mousemove', showTip);
document.addEventListener('scroll', () => ($('#tip').hidden = true), true);

$('#themeToggle').addEventListener('click', () => {
  const i = THEMES.findIndex((t) => t[0] === themeMode());
  setThemeMode(THEMES[(i + 1) % THEMES.length][0]);
  if (route.name === 'settings') render();
});

/* Multi-tab safety: another tab saved → reload state */
window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { S = JSON.parse(e.newValue); migrate(); if (JL.key) unlockWith(JL.key).then(render); else render(); } if (e.key && e.key.startsWith('dp.theme')) applyTheme(); });
window.addEventListener('hashchange', () => { parseRoute(); viewState.addingUnder = null; window.scrollTo(0, 0); render(); });

/* Boot */
load();
parseRoute();
applyTheme();
setInterval(applyTheme, 60000);
const rolled = rollover();
render();
if (rolled) toast(`Rolled ${plural(rolled, 'unfinished task')} forward to today. Original dates are kept.`);
reminderTick();
setInterval(reminderTick, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { reminderTick(); render(); if (SYNC.email) syncNow({ silentErrors: true }); } });
setSyncStatus(SYNC.email ? 'syncing' : 'off');
if (SYNC.email && syncOriginOK()) {
  if (!NATIVE && gClientId()) loadGIS().catch(() => {});
  if (NATIVE || cachedToken()) syncNow({ silentErrors: true }); else { setSyncStatus('reconnect'); armReconnectOnGesture(); }
}
setInterval(pollRemote, 45000);
takeNativeActions(); pushNativeReminders();
window.addEventListener('online', () => SYNC.email && syncNow({ silentErrors: true }));
