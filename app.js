(() => {
  // src/core/dates.js
  var WD_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  var WD_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  var MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var pad = (n) => String(n).padStart(2, "0");
  function iso(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  function parse(day) {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d, 12);
  }
  function today(now = /* @__PURE__ */ new Date()) {
    return iso(now);
  }
  function addDays(day, n) {
    const d = parse(day);
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  function diffDays(from, to) {
    return Math.round((parse(to) - parse(from)) / 864e5);
  }
  function weekday(day) {
    return (parse(day).getDay() + 6) % 7;
  }
  function weekStart(day) {
    return addDays(day, -weekday(day));
  }
  function weekDays(day) {
    const start = weekStart(day);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  function monthStart(day) {
    return `${day.slice(0, 8)}01`;
  }
  function daysInMonth(day) {
    const d = parse(day);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }
  function addMonths(day, n) {
    const d = parse(monthStart(day));
    d.setMonth(d.getMonth() + n);
    return iso(d);
  }
  function monthDays(day) {
    const start = monthStart(day);
    return Array.from({ length: daysInMonth(day) }, (_, i) => addDays(start, i));
  }
  function monthGrid(day) {
    const days = monthDays(day);
    const cells = [...Array(weekday(days[0])).fill(null), ...days];
    while (cells.length % 7) cells.push(null);
    return cells;
  }
  function isoWeek(day) {
    const thursday = addDays(day, 3 - weekday(day));
    const firstWeek = weekStart(`${thursday.slice(0, 4)}-01-04`);
    return 1 + Math.round(diffDays(firstWeek, weekStart(thursday)) / 7);
  }
  function dayOfMonth(day) {
    return Number(day.slice(8));
  }
  function monthName(day) {
    return MONTHS[Number(day.slice(5, 7)) - 1];
  }
  function monthLabel(day) {
    return `${monthName(day)} ${day.slice(0, 4)}`;
  }
  function longDate(day) {
    return `${WD_LONG[weekday(day)]}, ${dayOfMonth(day)}. ${monthName(day)}`;
  }
  function shortDate(day) {
    return `${WD_SHORT[weekday(day)]}, ${dayOfMonth(day)}. ${monthName(day)}`;
  }

  // src/core/format.js
  function formatNumber(value) {
    return Number(value).toLocaleString("de-DE", { maximumFractionDigits: 2 });
  }
  function parseNumber(text) {
    let s = String(text ?? "").trim().replace(/\s/g, "");
    if (!s) return null;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    return Number(s);
  }
  var NICE = [0.25, 0.5, 1, 2, 5, 10, 15, 20, 25, 50, 100, 250, 500, 1e3, 2500, 5e3, 1e4];
  function quickSteps(target) {
    const wish = target >= 100 ? target / 10 : target / 3;
    const big = [...NICE].reverse().find((n) => n <= wish) ?? NICE[0];
    return [big / 2, big];
  }
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  // src/core/model.js
  var SCHEMA = 1;
  function emptyState() {
    return { v: SCHEMA, habits: [], entries: {}, settings: { theme: "system" }, training: { custom: [], videos: {}, plans: [], sessions: [], active: null } };
  }
  function newId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  function validateHabit(input) {
    const errors = {};
    const name = String(input.name ?? "").trim();
    if (!name) errors.name = "Gib der Gewohnheit einen Namen.";
    if (name.length > 80) errors.name = "Der Name darf höchstens 80 Zeichen haben.";
    if (input.type === "amount") {
      if (!(Number(input.target) > 0)) errors.target = "Das Ziel muss größer als 0 sein.";
      if (!String(input.unit ?? "").trim()) errors.unit = "Gib eine Einheit an, zum Beispiel Minuten.";
    }
    const s = input.schedule ?? {};
    if (s.kind === "weekdays" && !(s.days?.length > 0)) errors.schedule = "Wähle mindestens einen Wochentag.";
    if (s.kind === "weekly" && !(s.times >= 1 && s.times <= 7)) errors.schedule = "Wähle 1 bis 7 Mal pro Woche.";
    if (!["daily", "weekdays", "weekly"].includes(s.kind)) errors.schedule = "Wähle einen Rhythmus.";
    return errors;
  }
  function cleanSchedule(s) {
    if (s.kind === "weekdays") return { kind: "weekdays", days: [...new Set(s.days)].sort((a, b) => a - b) };
    if (s.kind === "weekly") return { kind: "weekly", times: Number(s.times) };
    return { kind: "daily" };
  }
  function cleanFields(input) {
    const amount = input.type === "amount";
    return {
      name: String(input.name).trim(),
      type: amount ? "amount" : "check",
      target: amount ? Number(input.target) : 1,
      unit: amount ? String(input.unit).trim() : "",
      schedule: cleanSchedule(input.schedule),
      ...cleanChoice(input.choice) ? { choice: cleanChoice(input.choice) } : {}
    };
  }
  var CHOICE_MAX_OPTIONS = 30;
  var cleanOption = (text) => String(text ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  function cleanChoice(choice) {
    if (!choice) return null;
    const options = [...new Set((choice.options ?? []).map(cleanOption).filter(Boolean))].slice(0, CHOICE_MAX_OPTIONS);
    if (!options.length) return null;
    return { label: cleanOption(choice.label) || "Auswahl", options };
  }
  function createHabit(input, day, now = Date.now()) {
    return { id: newId(), ...cleanFields(input), createdAt: day, paused: false, updatedAt: now, pos: now };
  }
  function addHabit(state, habit) {
    return { ...state, habits: [...state.habits, habit] };
  }
  function updateHabit(state, id, input, now = Date.now()) {
    return {
      ...state,
      habits: state.habits.map((h) => {
        if (h.id !== id) return h;
        const { choice, ...rest } = h;
        return { ...rest, ...cleanFields(input), updatedAt: now };
      })
    };
  }
  function addChoiceOption(state, id, option, now = Date.now()) {
    const habit = getHabit(state, id);
    const text = cleanOption(option);
    if (!habit?.choice || !text || habit.choice.options.includes(text) || habit.choice.options.length >= CHOICE_MAX_OPTIONS) return state;
    const choice = { ...habit.choice, options: [...habit.choice.options, text] };
    return { ...state, habits: state.habits.map((h) => h.id === id ? { ...h, choice, updatedAt: now } : h) };
  }
  function setChoice(state, id, day, option, now = Date.now()) {
    const mine = { ...entriesOf(state, id) };
    if (!mine[day]) return state;
    const entry = { ...mine[day], t: now };
    const text = cleanOption(option);
    if (text) entry.c = text;
    else delete entry.c;
    mine[day] = entry;
    return { ...state, entries: { ...state.entries, [id]: mine } };
  }
  function choiceOn(entries, day) {
    return entries[day]?.c ?? "";
  }
  function removeHabit(state, id) {
    const entries = { ...state.entries };
    delete entries[id];
    return { ...state, habits: state.habits.filter((h) => h.id !== id), entries };
  }
  function getHabit(state, id) {
    return state.habits.find((h) => h.id === id) ?? null;
  }
  function entriesOf(state, id) {
    return state.entries[id] ?? {};
  }
  function valueOn(entries, day) {
    return entries[day]?.v ?? 0;
  }
  function setEntry(state, id, day, value, now = Date.now()) {
    const mine = { ...entriesOf(state, id) };
    const { g, hr, hm, im, iv, hs, ...kept } = mine[day] ?? {};
    if (value > 0) mine[day] = { ...kept, v: value, t: now };
    else delete mine[day];
    return { ...state, entries: { ...state.entries, [id]: mine } };
  }
  function setTheme(state, theme) {
    return { ...state, settings: { ...state.settings, theme } };
  }
  function setPaused(state, id, paused, now = Date.now()) {
    return { ...state, habits: state.habits.map((h) => h.id === id ? { ...h, paused, updatedAt: now } : h) };
  }
  function setNote(state, id, day, text, now = Date.now()) {
    const mine = { ...entriesOf(state, id) };
    if (!mine[day]) return state;
    const entry = { ...mine[day], t: now };
    const clean2 = String(text ?? "").trim().slice(0, 500);
    if (clean2) entry.n = clean2;
    else delete entry.n;
    mine[day] = entry;
    return { ...state, entries: { ...state.entries, [id]: mine } };
  }
  function noteOn(entries, day) {
    return entries[day]?.n ?? "";
  }

  // src/core/sprints.js
  function sprintsOf(habit) {
    return habit.sprints ?? [];
  }
  function sprintSchedule(sprint) {
    return sprint.schedule ?? (sprint.everyDay ? { kind: "daily" } : null);
  }
  function sprintEnd(sprint) {
    return sprint.endedAt ?? addDays(sprint.start, sprint.days - 1);
  }
  function activeSprint(habit, day) {
    return sprintsOf(habit).find((s) => s.start <= day && day <= sprintEnd(s)) ?? null;
  }
  function currentSprint(habit, today2) {
    const active3 = activeSprint(habit, today2);
    return (active3 && !active3.endedAt ? active3 : null) ?? sprintsOf(habit).filter((s) => s.start > today2).sort((a, b) => a.start < b.start ? -1 : 1)[0] ?? null;
  }
  function validateSprint(habit, input, today2) {
    const errors = {};
    const days = Number(input.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) errors.days = "Die Dauer muss zwischen 1 und 365 Tagen liegen.";
    if (habit.type === "amount" && !(Number(input.target) > 0)) errors.target = "Das Ziel muss größer als 0 sein.";
    const sc = input.schedule;
    if (sc?.kind === "weekdays" && !(sc.days?.length > 0)) errors.schedule = "Wähle mindestens einen Wochentag.";
    if (sc?.kind === "weekly" && !(sc.times >= 1 && sc.times <= 7)) errors.schedule = "Wähle 1 bis 7 Mal pro Woche.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start ?? "") || input.start < today2) errors.start = "Der Start darf nicht in der Vergangenheit liegen.";
    if (!errors.days && !errors.start) {
      const end = addDays(input.start, days - 1);
      if (sprintsOf(habit).some((s) => s.start <= end && sprintEnd(s) >= input.start)) {
        errors.start = "In diesem Zeitraum liegt schon ein Sprint. Beende ihn zuerst oder starte später.";
      }
    }
    return errors;
  }
  function cleanSchedule2(s) {
    if (!s) return null;
    if (s.kind === "weekdays") return { kind: "weekdays", days: [...new Set(s.days)].sort((a, b) => a - b) };
    if (s.kind === "weekly") return { kind: "weekly", times: Number(s.times) };
    return { kind: "daily" };
  }
  function createSprint(habit, input) {
    return {
      id: newId(),
      start: input.start,
      days: Number(input.days),
      schedule: cleanSchedule2(input.schedule ?? (input.everyDay ? { kind: "daily" } : null)),
      target: habit.type === "amount" ? Number(input.target) : null
    };
  }
  function mapHabit(state, habitId, fn, now) {
    return { ...state, habits: state.habits.map((h) => h.id === habitId ? { ...fn(h), updatedAt: now } : h) };
  }
  function addSprint(state, habitId, sprint, now = Date.now()) {
    return mapHabit(state, habitId, (h) => ({ ...h, sprints: [...sprintsOf(h), sprint] }), now);
  }
  function endSprint(state, habitId, sprintId, today2, now = Date.now()) {
    return mapHabit(state, habitId, (h) => ({
      ...h,
      sprints: sprintsOf(h).flatMap((s) => s.id !== sprintId ? [s] : s.start > today2 ? [] : [{ ...s, endedAt: today2 }])
    }), now);
  }
  function removeSprint(state, habitId, sprintId, now = Date.now()) {
    return mapHabit(state, habitId, (h) => ({ ...h, sprints: sprintsOf(h).filter((s) => s.id !== sprintId) }), now);
  }

  // src/core/schedule.js
  function targetOn(habit, day) {
    if (habit.type !== "amount") return 1;
    return activeSprint(habit, day)?.target ?? habit.target;
  }
  function isDone(habit, value, target = habit.target) {
    return habit.type === "amount" ? value >= target : value >= 1;
  }
  function doneOn(habit, entries, day) {
    return isDone(habit, valueOn(entries, day), targetOn(habit, day));
  }
  function fraction(habit, value, target = habit.target) {
    if (habit.type !== "amount") return value >= 1 ? 1 : 0;
    return Math.max(0, Math.min(1, value / target));
  }
  function fractionOn(habit, entries, day) {
    return fraction(habit, valueOn(entries, day), targetOn(habit, day));
  }
  function firstDay(habit, entries) {
    const days = Object.keys(entries);
    return days.reduce((min, d) => d < min ? d : min, habit.createdAt);
  }
  function isWeekly(habit) {
    return habit.schedule.kind === "weekly";
  }
  function scheduleOn(habit, day) {
    const sprint = activeSprint(habit, day);
    return (sprint && sprintSchedule(sprint)) ?? habit.schedule;
  }
  function weeklyOn(habit, day) {
    return scheduleOn(habit, day).kind === "weekly";
  }
  function isFixedDue(habit, day) {
    const s = scheduleOn(habit, day);
    if (s.kind === "daily") return true;
    if (s.kind === "weekdays") return s.days.includes(weekday(day));
    return false;
  }
  function weekDoneCount(habit, entries, day) {
    return weekDays(day).filter((d) => doneOn(habit, entries, d)).length;
  }
  function weeklyMet(habit, entries, day) {
    const times = scheduleOn(habit, day).times ?? habit.schedule.times ?? 1;
    return weekDoneCount(habit, entries, day) >= times;
  }
  function showOn(habit, entries, day) {
    if (habit.paused) return false;
    if (isFixedDue(habit, day)) return true;
    if (!weeklyOn(habit, day)) return false;
    return doneOn(habit, entries, day) || !weeklyMet(habit, entries, day);
  }
  function scheduleText(s) {
    if (s.kind === "daily") return "Täglich";
    if (s.kind === "weekly") return `${s.times}× pro Woche`;
    const names = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    if (s.days.join() === "0,1,2,3,4") return "Mo–Fr";
    return s.days.map((d) => names[d]).join(", ");
  }
  function scheduleLabel(habit) {
    return scheduleText(habit.schedule);
  }

  // src/core/exercises.js
  var TAGS = ["Brust", "Rücken", "Schultern", "Nacken", "Bizeps", "Trizeps", "Unterarme", "Bauch", "Beine", "Gesäß", "Waden"];
  var VIDEO_SOURCE = "Renaissance Periodization";
  var ex = (id, name, tags2, video2, how, tips) => ({ id, name, tags: tags2, builtin: true, video: video2 ? { id: video2[0], title: video2[1] } : null, how, tips });
  var LIBRARY = [
    ex(
      "bankdruecken",
      "Bankdrücken (Brustpresse)",
      ["Brust", "Trizeps", "Schultern"],
      ["YQ2s_Y7g5Qk", "Flat Dumbbell Bench Press"],
      ["Leg dich flach auf die Bank, Füße fest am Boden, Schulterblätter nach hinten unten ziehen.", "Senk die Hanteln kontrolliert neben die Brust, bis du eine deutliche Dehnung spürst.", "Drück sie nach oben und leicht zusammen, ohne die Schultern nach vorn zu schieben."],
      ["Ellbogen etwa 45 bis 70 Grad vom Körper, nicht rechtwinklig abspreizen.", "Unten nicht abfedern: kurz stabil bleiben, dann drücken.", "Die Schulterblätter bleiben die ganze Zeit auf der Bank fixiert."]
    ),
    ex(
      "schraegbankdruecken",
      "Schrägbankdrücken",
      ["Brust", "Schultern", "Trizeps"],
      ["5CECBjd7HLQ", "Incline Dumbbell Press"],
      ["Stell die Lehne auf etwa 30 bis 45 Grad und setz dich mit festem Stand hin.", "Senk die Hanteln neben die obere Brust, die Unterarme stehen senkrecht.", "Drück gerade nach oben, bis die Arme fast gestreckt sind."],
      ["Je steiler die Lehne, desto mehr übernimmt die Schulter. Für die obere Brust eher flach einstellen.", "Brust raus und Schulterblätter zusammen, auch oben.", "Tief absenken bringt mehr als schweres Gewicht mit halbem Weg."]
    ),
    ex(
      "fliegende",
      "Kurzhantel-Flys",
      ["Brust"],
      ["JFm8KbhjibM", "Flat Dumbbell Flye"],
      ["Leg dich flach hin, Hanteln über der Brust, Ellbogen leicht gebeugt.", "Öffne die Arme in einem weiten Bogen, bis die Brust deutlich gedehnt ist.", "Führ die Hanteln im selben Bogen zurück nach oben."],
      ["Der Ellbogenwinkel bleibt gleich. Sobald du beugst und streckst, wird es Bankdrücken.", "Nimm deutlich weniger Gewicht als beim Drücken.", "Die Dehnung unten ist der wichtigste Teil: langsam hinein, nicht hineinfallen."]
    ),
    ex(
      "schraegbank-fliegende",
      "Schrägbank-Flys",
      ["Brust", "Schultern"],
      ["8oR5hBwbIBc", "Incline Dumbbell Flye"],
      ["Lehne auf etwa 30 Grad, Hanteln über der oberen Brust, Ellbogen leicht gebeugt.", "Öffne die Arme weit zur Seite, bis die obere Brust gedehnt ist.", "Führ die Hanteln im Bogen wieder zusammen."],
      ["Schultern bleiben hinten unten, sonst zieht es vorn in der Schulter.", "Ruhiges Tempo, vor allem auf dem Weg nach unten.", "Bei Schmerzen in der Schulter den Weg etwas verkürzen."]
    ),
    ex(
      "ueberzuege",
      "Überzüge",
      ["Brust", "Rücken"],
      ["jQjWlIwG4sI", "Dumbbell Pullover"],
      ["Leg dich auf die Bank und halte eine Hantel mit beiden Händen über der Brust.", "Führ sie mit fast gestreckten Armen hinter den Kopf, bis du die Dehnung an Rücken und Brustkorb spürst.", "Zieh sie im Bogen zurück, bis sie über der Brust steht."],
      ["Rippen unten halten, nicht ins Hohlkreuz ausweichen.", "Die Arme bleiben fast gestreckt, sonst wird es eine Trizepsübung.", "Die Hantel sicher greifen: beide Hände unter der oberen Scheibe."]
    ),
    ex(
      "enges-bankdruecken",
      "Enges Bankdrücken",
      ["Trizeps", "Brust"],
      null,
      ["Leg dich flach hin und halte die Hanteln eng nebeneinander über der Brust, Handflächen zueinander.", "Senk sie zur unteren Brust, die Ellbogen bleiben nah am Körper.", "Drück nach oben und streck die Arme ganz durch."],
      ["Ellbogen eng führen: Das verlagert die Arbeit auf den Trizeps.", "Oben bewusst ganz strecken.", "Die Hanteln dürfen sich berühren, das macht die Bewegung stabiler."]
    ),
    ex(
      "rudern-einarmig",
      "Rudern einarmig",
      ["Rücken", "Bizeps"],
      ["DMo3HJoawrU", "Single Arm Dumbbell Row"],
      ["Stütz eine Hand und das Knie derselben Seite auf die Bank, der Rücken ist gerade und fast waagerecht.", "Lass die Hantel ganz nach unten hängen, bis sich der Rücken dehnt.", "Zieh den Ellbogen nah am Körper nach hinten oben zur Hüfte."],
      ["Mit dem Ellbogen ziehen, nicht mit der Hand: So arbeitet der Rücken statt des Bizeps.", "Den Oberkörper nicht mitdrehen.", "Unten ganz aushängen lassen, das ist kein verlorener Weg."]
    ),
    ex(
      "rudern-vorgebeugt",
      "Rudern vorgebeugt",
      ["Rücken", "Bizeps"],
      ["5PoEksoJNaw", "Two Arm Dumbbell Row"],
      ["Beug dich mit geradem Rücken aus der Hüfte weit nach vorn, Knie leicht gebeugt.", "Lass beide Hanteln gerade nach unten hängen.", "Zieh sie zum Bauch und senk sie kontrolliert wieder ab."],
      ["Der Oberkörper bleibt ruhig. Wenn du dich aufrichten musst, ist das Gewicht zu schwer.", "Rücken gerade, Blick schräg nach unten.", "Ermüdet der untere Rücken zuerst, nimm das Rudern auf der Schrägbank."]
    ),
    ex(
      "rudern-schraegbank",
      "Rudern auf der Schrägbank",
      ["Rücken", "Bizeps"],
      ["tZUYS7X50so", "Incline Dumbbell Row"],
      ["Lehne auf etwa 30 bis 45 Grad, leg dich mit der Brust darauf.", "Lass die Hanteln gerade nach unten hängen und die Schultern nach vorn sinken.", "Zieh die Ellbogen nach hinten und drück die Schulterblätter zusammen."],
      ["Die Brust bleibt auf dem Polster, so kannst du nicht mit Schwung arbeiten.", "Schont den unteren Rücken: gut für Supersätze mit Drückübungen.", "Oben kurz halten."]
    ),
    ex(
      "reverse-flys",
      "Reverse Flys",
      ["Schultern", "Rücken"],
      ["34gVHrkaiz0", "Bent Lateral Raise"],
      ["Beug dich mit geradem Rücken weit nach vorn, die Hanteln hängen unter der Brust.", "Heb die Arme mit leicht gebeugten Ellbogen weit zur Seite.", "Senk sie langsam wieder ab."],
      ["Sehr leichtes Gewicht reicht, die hintere Schulter ist klein.", "Die Arme nach außen führen, nicht die Schulterblätter zusammenreißen.", "Kein Schwung aus dem Oberkörper."]
    ),
    ex(
      "shrugs",
      "Shrugs",
      ["Nacken"],
      ["_t3lrPI6Ns4", "Dumbbell Shrug"],
      ["Steh aufrecht, die Hanteln hängen neben dem Körper.", "Zieh die Schultern gerade nach oben Richtung Ohren.", "Halte kurz und lass sie langsam ganz nach unten sinken."],
      ["Nicht kreisen, nur hoch und runter.", "Die Arme bleiben gestreckt, sie sind nur Haken.", "Unten bewusst die Dehnung zulassen."]
    ),
    ex(
      "schulterdruecken",
      "Schulterdrücken",
      ["Schultern", "Trizeps"],
      ["HzIiNhHhhtA", "Seated Dumbbell Shoulder Press"],
      ["Setz dich aufrecht an die steile Lehne, Hanteln auf Ohrhöhe, Unterarme senkrecht.", "Drück die Hanteln über den Kopf, bis die Arme fast gestreckt sind.", "Senk sie tief ab, mindestens bis auf Ohrhöhe."],
      ["Kein starkes Hohlkreuz: Bauch anspannen, Rücken an der Lehne.", "Die Ellbogen leicht vor dem Körper führen, nicht ganz zur Seite.", "Lieber tief absenken als schwer und kurz drücken."]
    ),
    ex(
      "arnold-press",
      "Arnold Press",
      ["Schultern", "Trizeps"],
      null,
      ["Setz dich aufrecht hin, Hanteln vor den Schultern, Handflächen zu dir.", "Drück nach oben und dreh dabei die Handflächen nach vorn.", "Senk ab und dreh wieder zurück in die Ausgangsstellung."],
      ["Drehen und Drücken laufen gleichzeitig und flüssig.", "Etwas leichter wählen als beim normalen Schulterdrücken.", "Der Rumpf bleibt ruhig, nicht zurücklehnen."]
    ),
    ex(
      "seitheben",
      "Seitheben",
      ["Schultern"],
      ["OuG1smZTsQQ", "Lateral Raise"],
      ["Steh aufrecht, Hanteln neben dem Körper, Ellbogen leicht gebeugt.", "Heb die Arme zur Seite bis etwa auf Schulterhöhe.", "Senk sie langsam wieder ab."],
      ["Die Ellbogen führen die Bewegung, die Hände sind nie höher als die Ellbogen.", "Kein Schwung und kein Hochziehen der Schultern.", "Leichtes Gewicht und saubere Wiederholungen wirken hier am besten."]
    ),
    ex(
      "frontheben",
      "Frontheben",
      ["Schultern"],
      ["hRJ6tR5-if0", "Dumbbell Front Raise"],
      ["Steh aufrecht, die Hanteln liegen vor den Oberschenkeln.", "Heb die fast gestreckten Arme nach vorn bis auf Schulterhöhe.", "Senk sie kontrolliert wieder ab."],
      ["Nicht zurücklehnen, der Oberkörper bleibt still.", "Die vordere Schulter arbeitet schon bei jedem Drücken mit. Wenige Sätze reichen meist.", "Abwechselnd oder beidarmig, beides ist in Ordnung."]
    ),
    ex(
      "bizeps-curls",
      "Bizeps-Curls",
      ["Bizeps"],
      ["iixND1P2lik", "Alternating Dumbbell Curl"],
      ["Steh aufrecht, Arme gestreckt, Handflächen nach vorn.", "Beug die Ellbogen und bring die Hanteln Richtung Schultern.", "Senk sie langsam ab, bis die Arme wieder ganz gestreckt sind."],
      ["Die Ellbogen bleiben neben dem Körper und wandern nicht nach vorn.", "Kein Schwung aus Hüfte und Rücken.", "Unten wirklich ganz strecken."]
    ),
    ex(
      "hammer-curls",
      "Hammer-Curls",
      ["Bizeps", "Unterarme"],
      ["XOEL4MgekYE", "Hammer Curl"],
      ["Steh aufrecht, Hanteln neben dem Körper, Daumen zeigen nach vorn.", "Beug die Ellbogen, ohne das Handgelenk zu drehen.", "Senk langsam bis zur vollen Streckung ab."],
      ["Der Daumen bleibt die ganze Zeit oben.", "Trainiert auch den Muskel unter dem Bizeps und den Unterarm.", "Ellbogen ruhig am Körper halten."]
    ),
    ex(
      "schraegbank-curls",
      "Curls auf der Schrägbank",
      ["Bizeps"],
      ["aTYlqC_JacQ", "Incline Dumbbell Curl"],
      ["Lehne auf etwa 45 bis 60 Grad, lehn dich an und lass die Arme gerade nach unten hängen.", "Beug die Ellbogen, die Oberarme bleiben senkrecht.", "Senk langsam ab, bis der Bizeps wieder gedehnt ist."],
      ["Die Ellbogen bleiben hinter dem Körper: Daher kommt die starke Dehnung.", "Deutlich leichter als im Stehen.", "Kopf und Schultern bleiben an der Lehne."]
    ),
    ex(
      "konzentrations-curls",
      "Konzentrations-Curls",
      ["Bizeps"],
      null,
      ["Setz dich auf die Bank und stütz den Oberarm innen am Oberschenkel ab.", "Beug den Arm und bring die Hantel Richtung Schulter.", "Senk langsam bis zur vollen Streckung ab."],
      ["Der Oberarm bleibt am Bein fixiert, so ist kein Schwung möglich.", "Oben kurz anspannen.", "Mit dem schwächeren Arm beginnen."]
    ),
    ex(
      "trizeps-ueber-kopf",
      "Trizepsdrücken über Kopf",
      ["Trizeps"],
      null,
      ["Setz dich aufrecht hin und halte eine Hantel mit beiden Händen über dem Kopf.", "Senk sie hinter den Kopf, die Ellbogen zeigen nach vorn oben.", "Streck die Arme wieder ganz durch."],
      ["Tief absenken: Die Dehnung hinter dem Kopf ist der Sinn der Übung.", "Ellbogen so eng halten, wie es angenehm geht.", "Bauch anspannen, kein Hohlkreuz."]
    ),
    ex(
      "stirndruecken",
      "Skullcrusher (Stirndrücken)",
      ["Trizeps"],
      ["jPjhQ2hsAds", "Dumbbell Skullcrusher"],
      ["Leg dich flach hin, Arme gestreckt über der Brust, Handflächen zueinander.", "Beug nur die Ellbogen und senk die Hanteln neben oder hinter den Kopf.", "Streck die Arme wieder, die Oberarme bleiben dabei ruhig."],
      ["Die Oberarme leicht nach hinten geneigt halten, dann bleibt Spannung auf dem Trizeps.", "Langsam absenken, die Hanteln sind nah am Kopf.", "Bei Ellbogenbeschwerden leichter und mit mehr Wiederholungen arbeiten."]
    ),
    ex(
      "kickbacks",
      "Trizeps-Kickbacks",
      ["Trizeps"],
      null,
      ["Stütz dich mit einer Hand auf der Bank ab, Oberkörper fast waagerecht, Oberarm am Körper.", "Streck den Unterarm nach hinten, bis der Arm gerade ist.", "Senk langsam bis zum rechten Winkel ab."],
      ["Der Oberarm bleibt waagerecht und bewegt sich nicht.", "Sehr leichtes Gewicht, oben kurz halten.", "Kein Schwung aus der Schulter."]
    ),
    ex(
      "goblet-squats",
      "Goblet Squats",
      ["Beine", "Gesäß"],
      null,
      ["Halte eine Hantel senkrecht vor der Brust, Füße etwa schulterbreit.", "Geh tief in die Hocke, die Knie schieben in Richtung der Zehen.", "Drück dich über den ganzen Fuß wieder nach oben."],
      ["Oberkörper aufrecht, die Ellbogen bleiben unter der Hantel.", "So tief, wie es mit geradem Rücken geht.", "Die Fersen bleiben am Boden."]
    ),
    ex(
      "ausfallschritte",
      "Ausfallschritte",
      ["Beine", "Gesäß"],
      ["eFWCn5iEbTU", "Dumbbell Walking Lunge"],
      ["Steh aufrecht, Hanteln neben dem Körper.", "Mach einen großen Schritt nach vorn und senk das hintere Knie fast bis zum Boden.", "Drück dich über das vordere Bein hoch und geh mit dem anderen Bein weiter."],
      ["Ein großer Schritt trifft mehr das Gesäß, ein kürzerer mehr den Oberschenkel.", "Das vordere Knie zeigt in Richtung der Zehen und kippt nicht nach innen.", "Auf wenig Platz: abwechselnd auf der Stelle oder nach hinten treten."]
    ),
    ex(
      "bulgarian-split-squats",
      "Bulgarian Split Squats",
      ["Beine", "Gesäß"],
      null,
      ["Stell dich einen großen Schritt vor die Bank und leg den hinteren Fuß darauf ab.", "Senk dich gerade nach unten, bis das hintere Knie fast den Boden berührt.", "Drück dich über das vordere Bein wieder hoch."],
      ["Fast das ganze Gewicht liegt auf dem vorderen Bein.", "Den Abstand zur Bank einmal in Ruhe ausprobieren, bevor du Gewicht nimmst.", "Mit dem schwächeren Bein beginnen."]
    ),
    ex(
      "rumaenisches-kreuzheben",
      "Rumänisches Kreuzheben",
      ["Beine", "Gesäß", "Rücken"],
      ["cYKYGwcg0U8", "Dumbbell Stiff Legged Deadlift"],
      ["Steh hüftbreit, Hanteln vor den Oberschenkeln, Knie leicht gebeugt.", "Schieb die Hüfte weit nach hinten und lass die Hanteln nah an den Beinen sinken.", "Sobald die Oberschenkelrückseite stark gedehnt ist, richte dich über die Hüfte wieder auf."],
      ["Der Rücken bleibt gerade. Du gehst nur so tief, wie das möglich ist.", "Die Bewegung kommt aus der Hüfte, die Knie beugen sich kaum weiter.", "Die Hanteln bleiben nah am Körper."]
    ),
    ex(
      "hip-thrust",
      "Hip Thrust",
      ["Gesäß", "Beine"],
      ["CSXVj047Ss4", "Dumbbell Single Leg Hip Thrust"],
      ["Lehn die Schulterblätter an die Bankkante, Füße hüftbreit aufgestellt, Hantel auf der Hüfte.", "Drück die Hüfte nach oben, bis Oberkörper und Oberschenkel eine Linie bilden.", "Halte kurz und senk die Hüfte kontrolliert wieder ab."],
      ["Kinn leicht zur Brust und Rippen unten: So arbeitet das Gesäß statt des unteren Rückens.", "Oben stehen die Schienbeine senkrecht.", "Wird die Hantel zu leicht, mach die Übung einbeinig."]
    ),
    ex(
      "step-ups",
      "Step-ups auf die Bank",
      ["Beine", "Gesäß"],
      null,
      ["Stell einen Fuß ganz auf die Bank, Hanteln neben dem Körper.", "Drück dich über das obere Bein hoch, bis du aufrecht auf der Bank stehst.", "Steig langsam mit demselben Bein wieder ab."],
      ["Nicht mit dem unteren Bein abstoßen.", "Der Weg nach unten ist der wertvolle Teil: langsam absenken.", "Prüf vorher, dass die Bank sicher steht."]
    ),
    ex(
      "wadenheben",
      "Wadenheben",
      ["Waden"],
      ["__qfDhdByMY", "Stair Calves"],
      ["Stell dich mit den Fußballen auf eine Stufe oder Kante, die Fersen hängen frei.", "Senk die Fersen so tief wie möglich und halte die Dehnung kurz.", "Drück dich so hoch wie möglich auf die Zehenspitzen."],
      ["Unten eine bis zwei Sekunden bleiben, nicht federn.", "Einbeinig mit einer Hantel in der Hand wird es deutlich schwerer.", "Halt dich mit der freien Hand fest."]
    ),
    ex(
      "russian-twist",
      "Russian Twist",
      ["Bauch"],
      null,
      ["Setz dich auf den Boden, Oberkörper leicht zurückgelehnt, eine Hantel vor der Brust.", "Dreh den Oberkörper langsam zur einen Seite.", "Dreh über die Mitte zur anderen Seite."],
      ["Der ganze Brustkorb dreht sich, nicht nur die Arme.", "Rücken gerade halten, nicht rund werden.", "Füße am Boden ist leichter, angehoben schwerer."]
    ),
    ex(
      "crunch-gewicht",
      "Crunch mit Gewicht",
      ["Bauch"],
      null,
      ["Leg dich auf den Rücken, Füße aufgestellt, eine Hantel auf der oberen Brust.", "Roll den Oberkörper ein, bis die Schulterblätter vom Boden abheben.", "Roll langsam wieder ab."],
      ["Den Bauch einrollen, nicht den Kopf nach vorn ziehen.", "Kurzer Weg, dafür mit voller Spannung.", "Beim Hochkommen ausatmen."]
    ),
    ex(
      "seitbeugen",
      "Seitbeugen",
      ["Bauch"],
      null,
      ["Steh aufrecht mit einer Hantel in einer Hand.", "Neig dich langsam zur Seite der Hantel.", "Richte dich wieder auf und etwas darüber hinaus."],
      ["Nur eine Hantel nehmen: Mit zwei heben sich die Gewichte gegenseitig auf.", "Gerade zur Seite beugen, nicht nach vorn oder hinten.", "Langsam und ohne Schwung."]
    ),
    ex(
      "farmers-walk",
      "Farmer’s Walk",
      ["Unterarme", "Nacken", "Bauch"],
      null,
      ["Heb zwei schwere Hanteln mit geradem Rücken auf.", "Geh aufrecht mit kurzen, ruhigen Schritten.", "Stell die Hanteln kontrolliert ab, bevor der Griff aufgeht."],
      ["Schultern hinten unten, nicht nach vorn sinken lassen.", "Hier zählt Zeit oder Strecke statt Wiederholungen. Trag die Sekunden oder Meter ins Feld für Wiederholungen ein.", "Auf wenig Platz: auf der Stelle gehen oder nur halten."]
    ),
    ex(
      "liegestuetze",
      "Liegestütze",
      ["Brust", "Trizeps", "Schultern"],
      ["mm6_WcoCVTA", "Pushup"],
      ["Stütz die Hände etwas weiter als schulterbreit auf, der Körper bildet eine gerade Linie.", "Senk die Brust bis kurz über den Boden.", "Drück dich wieder hoch, bis die Arme gestreckt sind."],
      ["Bauch und Gesäß anspannen, die Hüfte hängt nicht durch.", "Ellbogen etwa 45 Grad vom Körper.", "Zu leicht? Hände auf zwei Hanteln stellen und tiefer gehen. Zu schwer? Hände auf die Bank."]
    ),
    ex(
      "kniebeugen-koerpergewicht",
      "Kniebeugen ohne Gewicht",
      ["Beine", "Gesäß"],
      null,
      ["Steh etwa schulterbreit, die Fußspitzen zeigen leicht nach außen.", "Geh so tief in die Hocke, wie es mit geradem Rücken geht.", "Drück dich über den ganzen Fuß wieder hoch."],
      ["Langsam absenken, das macht die Übung auch ohne Gewicht fordernd.", "Die Fersen bleiben am Boden, die Knie zeigen in Richtung der Zehen.", "Hier trägst du nur die Wiederholungen ein, das Gewicht bleibt leer."]
    ),
    ex(
      "curls-liegend",
      "Curls im Liegen",
      ["Bizeps"],
      null,
      ["Leg dich flach auf die Bank und lass die Arme seitlich nach unten hängen.", "Beug die Ellbogen und bring die Hanteln nach oben.", "Senk langsam ab, bis die Arme wieder ganz gestreckt sind."],
      ["Die Oberarme bleiben hinter dem Körper: Daher kommt die starke Dehnung im Bizeps.", "Deutlich leichter als im Stehen.", "Die Schultern bleiben auf der Bank und rollen nicht nach vorn."]
    ),
    ex(
      "split-squats",
      "Split Squats",
      ["Beine", "Gesäß"],
      ["pjAewD4LxXs", "Dumbbell Split Squat"],
      ["Stell dich in einen großen Ausfallschritt, beide Füße am Boden, Hanteln neben dem Körper.", "Senk dich gerade nach unten, bis das hintere Knie fast den Boden berührt.", "Drück dich über das vordere Bein hoch. Die Füße bleiben stehen."],
      ["Erst alle Wiederholungen einer Seite, dann wechseln.", "Ein langer Schritt und leicht vorgeneigter Oberkörper betonen das Gesäß.", "Das vordere Knie darf über die Zehen wandern, solange die Ferse am Boden bleibt."]
    ),
    ex(
      "kniebeugen-kurzhanteln",
      "Kniebeugen mit Kurzhanteln",
      ["Beine", "Gesäß"],
      null,
      ["Steh etwa schulterbreit, die Hanteln hängen neben dem Körper.", "Geh tief in die Hocke, der Rücken bleibt gerade.", "Drück dich über den ganzen Fuß wieder hoch."],
      ["Die Hanteln hängen locker, die Arme arbeiten nicht mit.", "Fersen leicht erhöht, etwa auf einer Hantelscheibe, bringt mehr Tiefe.", "Wird der Griff zum Engpass, nimm Goblet Squats."]
    ),
    ex(
      "crunches",
      "Crunches",
      ["Bauch"],
      null,
      ["Leg dich auf den Rücken, Füße aufgestellt, Hände an die Schläfen oder über Kreuz auf die Brust.", "Roll den Oberkörper ein, bis die Schulterblätter vom Boden abheben.", "Roll langsam wieder ab, ohne den Kopf ganz abzulegen."],
      ["Der untere Rücken bleibt am Boden. Es ist ein kurzes Einrollen, kein Aufsetzen.", "Nicht am Kopf ziehen: Das Kinn bleibt eine Faustbreit von der Brust.", "Beim Hochkommen ausatmen und oben kurz halten."]
    )
  ];
  var WORKOUTS = [
    { id: "cClSiXBNGa8", title: "30 Minute Full Body Dumbbell Workout With (the real) Doctor Mike", about: "Ganzkörper in etwa 30 Minuten" },
    { id: "1ShJI00LXeM", title: "Build Bigger Legs In 30 Mins! The Ultimate Dumbbell Home Workout", about: "Beine, mit einem Paar leichter Kurzhanteln" },
    { id: "-xfC3JPArnw", title: "Optimized Dumbbell Leg & Glute Day w/ Lean Beef Patty", about: "Beine und Gesäß" }
  ];

  // src/core/validate.js
  var isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
  var isNum = (n) => typeof n === "number" && Number.isFinite(n);
  var isCount = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  var isText = (s, max) => typeof s === "string" && s.length <= max;
  var isId = (s) => isText(s, 100) && s.length > 0;
  var isObject = (o) => Boolean(o) && typeof o === "object" && !Array.isArray(o);
  var optional = (value, check) => value === void 0 || value === null || check(value);
  var texts = (list3, max) => Array.isArray(list3) && list3.every((t) => isText(t, max));
  function validSchedule(s) {
    if (s?.kind === "daily") return true;
    if (s?.kind === "weekdays") return Array.isArray(s.days) && s.days.length > 0 && s.days.every((d) => isCount(d, 0, 7));
    if (s?.kind === "weekly") return isCount(s.times, 1, 7);
    return false;
  }
  var validSprint = (s) => isObject(s) && isId(s.id) && isDay(s.start) && isCount(s.days, 1, 365) && optional(s.target, (t) => isNum(t) && t > 0) && optional(s.schedule, validSchedule) && optional(s.endedAt, isDay);
  var validHabit = (h) => isObject(h) && isId(h.id) && isText(h.name, 200) && h.name.trim() !== "" && ["check", "amount"].includes(h.type) && validSchedule(h.schedule) && isDay(h.createdAt) && isNum(h.target) && h.target > 0 && optional(h.unit, (u) => isText(u, 100)) && optional(h.choice, (c) => isObject(c) && isText(c.label, 40) && texts(c.options, 40) && c.options.length >= 1 && c.options.length <= 30) && optional(h.garmin, (g) => ["cardio", "steps", "strength"].includes(g));
  var validEntry = (e) => isObject(e) && isNum(e.v) && optional(e.t, isNum) && optional(e.n, (n) => isText(n, 2e3)) && optional(e.c, (c) => isText(c, 40)) && optional(e.g, (g) => g === 1) && optional(e.hr, (n) => isCount(n, 20, 260)) && optional(e.hm, (n) => isCount(n, 20, 260)) && optional(e.im, (n) => isCount(n, 0, 1440)) && optional(e.iv, (n) => isCount(n, 0, 1440)) && optional(e.hs, (s) => Array.isArray(s) && s.length <= 120 && s.every((p) => Array.isArray(p) && p.length === 2 && isCount(p[0], 0, 1440) && isCount(p[1], 20, 260)));
  var validExercise = (e) => isObject(e) && isId(e.id) && isText(e.name, 100) && e.name.trim() !== "" && Array.isArray(e.tags) && e.tags.every((t) => TAGS.includes(t)) && optional(e.how, (l) => texts(l, 500)) && optional(e.tips, (l) => texts(l, 500));
  var validPlan = (p) => isObject(p) && isId(p.id) && isText(p.name, 100) && optional(p.habitId, (h) => isText(h, 100)) && optional(p.video, (v) => v === "" || /^[\w-]{11}$/.test(v)) && Array.isArray(p.items) && p.items.every((i) => isObject(i) && optional(i.id, isId) && isId(i.exerciseId) && isCount(i.sets, 1, 10));
  var validSet = (s) => isObject(s) && isId(s.ex) && isCount(s.n, 1, 10) && isCount(s.g, 0, 1e3) && optional(s.w, isNum) && optional(s.r, isNum) && optional(s.note, (n) => isText(n, 500));
  var validSession = (s) => isObject(s) && isId(s.id) && optional(s.planId, isId) && isText(s.planName, 100) && isDay(s.day) && isNum(s.start) && Array.isArray(s.sets) && s.sets.length <= 500 && s.sets.every(validSet);
  var filterObject = (object, keep) => Object.fromEntries(Object.entries(isObject(object) ? object : {}).filter(keep));
  function normalize(raw) {
    const base = emptyState();
    if (!isObject(raw) || !Array.isArray(raw.habits)) return base;
    const habits = raw.habits.filter(validHabit).map((h) => h.sprints === void 0 ? h : { ...h, sprints: Array.isArray(h.sprints) ? h.sprints.filter(validSprint) : [] });
    const ids = new Set(habits.map((h) => h.id));
    const entries = {};
    for (const [id, days] of Object.entries(isObject(raw.entries) ? raw.entries : {})) {
      if (ids.has(id) && isObject(days)) entries[id] = filterObject(days, ([day, entry]) => isDay(day) && validEntry(entry));
    }
    const theme = ["system", "light", "dark"].includes(raw.settings?.theme) ? raw.settings.theme : "system";
    const t = isObject(raw.training) ? raw.training : {};
    const list3 = (x, valid) => Array.isArray(x) ? x.filter(valid) : [];
    const training2 = {
      custom: list3(t.custom, validExercise),
      videos: filterObject(t.videos, ([id, url]) => isId(id) && isText(url, 500) && /^https:\/\/\S+$/.test(url)),
      plans: list3(t.plans, validPlan),
      sessions: list3(t.sessions, (s) => validSession(s) && isNum(s.end)),
      active: validSession(t.active) && t.active.end === null ? t.active : null
    };
    return { v: SCHEMA, habits, entries, settings: { theme }, training: training2 };
  }

  // src/core/remote.js
  var clean = (value) => JSON.parse(JSON.stringify(value));
  var built = /* @__PURE__ */ new WeakMap();
  function once(part, build) {
    if (!built.has(part)) built.set(part, build());
    return built.get(part);
  }
  function entryDocs(habitId, days) {
    var _a;
    const months = {};
    for (const [day, entry] of Object.entries(days)) (months[_a = day.slice(0, 7)] ?? (months[_a] = {}))[day] = entry;
    return Object.entries(months).map(([month, inMonth]) => [`entries_${habitId}_${month}`, clean({ kind: "entries", habitId, month, days: inMonth })]);
  }
  function stateToDocs(state) {
    const docs = /* @__PURE__ */ new Map();
    docs.set("settings", once(state.settings, () => ({ kind: "settings", theme: state.settings.theme })));
    for (const habit of state.habits) {
      docs.set(`habit_${habit.id}`, once(habit, () => clean({ kind: "habit", ...habit })));
      const days = state.entries[habit.id];
      if (days) for (const [id, data2] of once(days, () => entryDocs(habit.id, days))) docs.set(id, data2);
    }
    const t = state.training;
    if (t) {
      if (t.custom.length || Object.keys(t.videos).length) docs.set("training", clean({ kind: "training", custom: t.custom, videos: t.videos }));
      for (const plan of t.plans) docs.set(`plan_${plan.id}`, once(plan, () => clean({ kind: "plan", ...plan })));
      for (const session of [...t.sessions, ...t.active ? [t.active] : []]) docs.set(`session_${session.id}`, once(session, () => clean({ kind: "session", ...session })));
    }
    return docs;
  }
  function docsToState(docs) {
    var _a;
    const state = emptyState();
    const habits = [];
    for (const { data: data2 } of docs) {
      if (data2?.kind === "habit" && typeof data2.id === "string" && typeof data2.name === "string" && data2.schedule?.kind) {
        const { kind, ...habit } = data2;
        habits.push(habit);
      }
      if (data2?.kind === "settings" && ["system", "light", "dark"].includes(data2.theme)) state.settings.theme = data2.theme;
    }
    habits.sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0) || a.name.localeCompare(b.name, "de"));
    const ids = new Set(habits.map((h) => h.id));
    const entries = {};
    for (const { data: data2 } of docs) {
      if (data2?.kind !== "entries" || !ids.has(data2.habitId) || typeof data2.days !== "object") continue;
      Object.assign(entries[_a = data2.habitId] ?? (entries[_a] = {}), data2.days);
    }
    const training2 = state.training;
    const pos = /* @__PURE__ */ new Map();
    docs.forEach(({ data: data2 }, i) => {
      if (data2?.kind === "training") {
        if (Array.isArray(data2.custom)) training2.custom = data2.custom.filter((e) => e && typeof e.id === "string");
        if (data2.videos && typeof data2.videos === "object") training2.videos = data2.videos;
      }
      if (data2?.kind === "plan" && typeof data2.id === "string" && Array.isArray(data2.items)) {
        const { kind, ...plan } = data2;
        training2.plans.push(plan);
        pos.set(plan.id, i);
      }
      if (data2?.kind === "session" && typeof data2.id === "string" && Array.isArray(data2.sets)) {
        const { kind, ...session } = data2;
        if (session.end) training2.sessions.push(session);
        else if (!training2.active || session.start > training2.active.start) training2.active = session;
      }
    });
    training2.plans.sort((a, b) => a.name.localeCompare(b.name, "de") || pos.get(a.id) - pos.get(b.id));
    training2.sessions.sort((a, b) => a.start - b.start);
    return normalize({ v: SCHEMA, habits: clean(habits), entries: clean(entries), settings: state.settings, training: clean(training2) });
  }
  function diffDocs(before, after) {
    const sets = [];
    const deletes = [];
    for (const [id, data2] of after) {
      if (before.get(id) === data2) continue;
      if (!before.has(id) || JSON.stringify(before.get(id)) !== JSON.stringify(data2)) sets.push({ id, data: data2 });
    }
    for (const id of before.keys()) {
      if (!after.has(id)) deletes.push(id);
    }
    return { sets, deletes };
  }

  // src/core/store.js
  var STORAGE_KEY = "habit-tracker.v1";
  var MARKER_KEY = "habit-tracker.v2";
  var DOC_PREFIX = "habit-tracker.v2/";
  function storedDocs(storage) {
    const docs = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(DOC_PREFIX)) continue;
      try {
        docs.push({ id: key.slice(DOC_PREFIX.length), data: JSON.parse(storage.getItem(key)) });
      } catch {
      }
    }
    return docs;
  }
  function createStore(storage) {
    let persistent = Boolean(storage);
    let fresh = false;
    let written = /* @__PURE__ */ new Map();
    function save(state) {
      try {
        const docs = stateToDocs(state);
        for (const [id, data2] of docs) {
          if (written.get(id) === data2) continue;
          const text = JSON.stringify(data2);
          if (storage.getItem(DOC_PREFIX + id) !== text) storage.setItem(DOC_PREFIX + id, text);
        }
        for (const id of written.keys()) if (!docs.has(id)) storage.removeItem(DOC_PREFIX + id);
        if (storage.getItem(MARKER_KEY) === null) storage.setItem(MARKER_KEY, "1");
        written = docs;
        persistent = true;
      } catch {
        persistent = false;
      }
      return persistent;
    }
    function adopt(state) {
      written = new Map(storedDocs(storage).map((d) => [d.id, d.data]));
      save(state);
      return state;
    }
    function load2() {
      try {
        if (storage.getItem(MARKER_KEY) !== null) {
          const state = docsToState(storedDocs(storage));
          written = stateToDocs(state);
          return state;
        }
        const old = storage.getItem(STORAGE_KEY);
        if (old !== null) {
          const state = adopt(normalize(JSON.parse(old)));
          if (persistent) storage.removeItem(STORAGE_KEY);
          return state;
        }
        fresh = true;
        return emptyState();
      } catch {
        return emptyState();
      }
    }
    return {
      get persistent() {
        return persistent;
      },
      get fresh() {
        return fresh;
      },
      load: load2,
      save
    };
  }
  function browserStorage() {
    try {
      const s = globalThis.localStorage;
      s.setItem(`${STORAGE_KEY}.probe`, "1");
      s.removeItem(`${STORAGE_KEY}.probe`);
      return s;
    } catch {
      return null;
    }
  }

  // src/core/garmin.js
  var GARMIN_SOURCES = {
    cardio: "Ausdauer",
    steps: "Schritte",
    strength: "Krafttraining"
  };
  function sourcesFor(habit) {
    return habit.type === "amount" ? ["cardio", "steps", "strength"] : ["cardio", "strength"];
  }
  var FALLBACK_KIND = "Cardio allgemein";
  var CARDIO_KINDS_DEFAULT = ["Crosstrainer", "Laufband gehen", "Rudern", "Radfahren", FALLBACK_KIND];
  var KINDS = [
    [/strength|weight/, "kraft"],
    [/yoga|pilates|breath|meditat|stretch|flexib|mobility/, null],
    [/ellipt/, "Crosstrainer"],
    [/row/, "Rudern"],
    [/cycl|bik|ride|spin/, "Radfahren"],
    [/treadmill.*walk|indoor_walk|walk.*treadmill/, "Laufband gehen"],
    [/run|walk|hik|treadmill|stair|step|cardio|hiit|swim|ski|skat|paddl|rope|box|climb|fitness_equipment|soccer|tennis|basketball/, FALLBACK_KIND]
  ];
  function activityKind(typeKey) {
    const key = String(typeKey ?? "").toLowerCase();
    if (!key) return null;
    for (const [pattern, kind] of KINDS) if (pattern.test(key)) return kind;
    return null;
  }
  var isDay2 = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text);
  var gmtMs = (text) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(text ?? ""));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
  };
  var whole = (n, min, max) => Number.isFinite(Number(n)) && Number(n) >= min && Number(n) <= max ? Math.round(Number(n)) : null;
  function summarizeActivities(activities) {
    const days = {};
    for (const a of Array.isArray(activities) ? activities : []) {
      const day = String(a?.startTimeLocal ?? "").slice(0, 10);
      const seconds = Number(a?.duration);
      const kind = activityKind(a?.activityType?.typeKey);
      if (!isDay2(day) || !kind || !(seconds > 0)) continue;
      const d = days[day] ?? (days[day] = { cardio: 0, strength: 0, kinds: {}, hrSum: 0, hrTime: 0, max: 0, moderate: 0, vigorous: 0, longest: 0, window: null });
      if (kind === "kraft") {
        d.strength += seconds;
        continue;
      }
      d.cardio += seconds;
      d.kinds[kind] = (d.kinds[kind] ?? 0) + seconds;
      const avg = whole(a.averageHR, 20, 260);
      if (avg) {
        d.hrSum += avg * seconds;
        d.hrTime += seconds;
      }
      d.max = Math.max(d.max, whole(a.maxHR, 20, 260) ?? 0);
      d.moderate += whole(a.moderateIntensityMinutes, 0, 1440) ?? 0;
      d.vigorous += whole(a.vigorousIntensityMinutes, 0, 1440) ?? 0;
      const start = gmtMs(a.startTimeGMT);
      if (seconds > d.longest && start !== null) {
        d.longest = seconds;
        d.window = { start, end: start + Math.round(Number(a.elapsedDuration) > 0 ? a.elapsedDuration : seconds) * 1e3 };
      }
    }
    const out = {};
    for (const [day, d] of Object.entries(days)) {
      const kind = Object.entries(d.kinds).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
      out[day] = {
        cardioMinutes: Math.round(d.cardio / 60),
        strengthMinutes: Math.round(d.strength / 60),
        kind,
        hr: d.hrTime ? Math.round(d.hrSum / d.hrTime) : 0,
        hm: d.max,
        im: Math.min(d.moderate, 1440),
        iv: Math.min(d.vigorous, 1440),
        window: d.window
      };
    }
    return out;
  }
  var HEART_POINTS = 90;
  function heartSeries(values, window2, max = HEART_POINTS) {
    if (!window2 || !Array.isArray(values)) return [];
    const points = [];
    for (const pair of values) {
      const ts = Number(pair?.[0]);
      const bpm = whole(pair?.[1], 20, 260);
      if (!bpm || !(ts >= window2.start && ts <= window2.end)) continue;
      points.push([Math.min(1440, Math.round((ts - window2.start) / 6e4)), bpm]);
    }
    points.sort((a, b) => a[0] - b[0]);
    if (points.length <= max) return points;
    const step = points.length / max;
    return Array.from({ length: max }, (_, k) => points[Math.floor(k * step)]);
  }
  function daysNeedingHeart(state, activities, limit) {
    const cardio = summarizeActivities(activities);
    const habits = state.habits.filter((h) => h.garmin === "cardio" && !h.paused);
    if (!habits.length) return [];
    return Object.keys(cardio).filter((day) => cardio[day].window && cardio[day].cardioMinutes >= 1 && habits.some((h) => !state.entries[h.id]?.[day]?.hs?.length)).sort().reverse().slice(0, limit).map((day) => ({ day, window: cardio[day].window }));
  }
  function stepsByDay(steps) {
    const out = {};
    for (const s of Array.isArray(steps) ? steps : []) {
      const day = String(s?.calendarDate ?? "");
      const total = Number(s?.totalSteps);
      if (isDay2(day) && total > 0) out[day] = Math.round(total);
    }
    return out;
  }
  function choiceFor(habit, kind) {
    const options = habit.choice?.options;
    if (!options || !kind) return "";
    const find = (text) => options.find((o) => o.toLowerCase() === text.toLowerCase());
    return find(kind) ?? find(FALLBACK_KIND) ?? "";
  }
  function suggestSource(habit) {
    const name = habit.name.toLowerCase();
    if (/schritt|steps/.test(name) && habit.type === "amount") return "steps";
    if (/kraft|strength/.test(name)) return "strength";
    if (/ausdauer|cardio/.test(name)) return "cardio";
    return "";
  }
  function setGarminSource(state, id, source, now = Date.now()) {
    const habit = state.habits.find((h) => h.id === id);
    if (!habit) return state;
    const next = sourcesFor(habit).includes(source) ? source : "";
    if ((habit.garmin ?? "") === next) return state;
    const { garmin: garmin2, ...rest } = habit;
    const changed = next ? { ...rest, garmin: next, updatedAt: now } : { ...rest, updatedAt: now };
    return { ...state, habits: state.habits.map((h) => h.id === id ? changed : h) };
  }
  function valueFor(habit, source, day, cardio, steps, heart) {
    const amount = habit.type === "amount";
    if (source === "steps") return amount && steps[day] ? { v: steps[day] } : null;
    const sum = cardio[day];
    const minutes = source === "cardio" ? sum?.cardioMinutes : sum?.strengthMinutes;
    if (!(minutes >= 1)) return null;
    const found = { v: amount ? minutes : 1 };
    if (source !== "cardio") return found;
    const c = choiceFor(habit, sum.kind);
    if (c) found.c = c;
    if (sum.hr) found.hr = sum.hr;
    if (sum.hm) found.hm = sum.hm;
    if (sum.im || sum.iv) {
      found.im = sum.im;
      found.iv = sum.iv;
    }
    const series = heartSeries(heart?.[day], sum.window);
    if (series.length >= 2) found.hs = series;
    return found;
  }
  var shape = (entry) => JSON.stringify(Object.keys(entry).filter((k) => k !== "t").sort().map((k) => [k, entry[k]]));
  function importGarmin(state, { activities, steps, heart }, now = Date.now()) {
    const cardio = summarizeActivities(activities);
    const stepDays = stepsByDay(steps);
    const days = [.../* @__PURE__ */ new Set([...Object.keys(cardio), ...Object.keys(stepDays)])].sort();
    let entries = state.entries;
    let written = 0;
    for (const habit of state.habits) {
      if (!habit.garmin || habit.paused) continue;
      const mine = { ...entries[habit.id] };
      let changed = false;
      for (const day of days) {
        const found = valueFor(habit, habit.garmin, day, cardio, stepDays, heart);
        if (!found) continue;
        const old = mine[day];
        const next = { ...found, t: now, g: 1 };
        if (old?.n) next.n = old.n;
        if (old?.c && !next.c) next.c = old.c;
        if (old?.g && old.hs && !next.hs && habit.garmin === "cardio") next.hs = old.hs;
        if (old && shape(old) === shape(next)) continue;
        mine[day] = next;
        changed = true;
        written += 1;
      }
      if (changed) entries = { ...entries, [habit.id]: mine };
    }
    return { state: entries === state.entries ? state : { ...state, entries }, written };
  }
  function ensureCardioChoice(state, now = Date.now()) {
    if (!state.habits.some((h) => h.garmin === "cardio" && !h.choice)) return state;
    return { ...state, habits: state.habits.map((h) => h.garmin === "cardio" && !h.choice ? { ...h, choice: { label: "Art", options: [...CARDIO_KINDS_DEFAULT] }, updatedAt: now } : h) };
  }

  // src/core/activities.js
  var NUMBERS = [
    "distance",
    "duration",
    "elapsedDuration",
    "movingDuration",
    "elevationGain",
    "elevationLoss",
    "averageSpeed",
    "maxSpeed",
    "calories",
    "bmrCalories",
    "averageHR",
    "maxHR",
    "steps",
    "lapCount",
    "averageRunningCadenceInStepsPerMinute",
    "maxRunningCadenceInStepsPerMinute",
    "averageBikingCadenceInRevPerMinute",
    "maxBikingCadenceInRevPerMinute",
    "avgStrokeCadence",
    "maxStrokeCadence",
    "strokes",
    "avgPower",
    "maxPower",
    "normPower",
    "aerobicTrainingEffect",
    "anaerobicTrainingEffect",
    "activityTrainingLoad",
    "vO2MaxValue",
    "moderateIntensityMinutes",
    "vigorousIntensityMinutes",
    "hrTimeInZone_1",
    "hrTimeInZone_2",
    "hrTimeInZone_3",
    "hrTimeInZone_4",
    "hrTimeInZone_5",
    "avgRespirationRate",
    "minRespirationRate",
    "maxRespirationRate",
    "avgStress",
    "startStress",
    "endStress",
    "maxStress",
    "differenceBodyBattery",
    "minTemperature",
    "maxTemperature",
    "minElevation",
    "maxElevation",
    "waterEstimated",
    "totalSets",
    "activeSets",
    "totalReps",
    "floorsClimbed",
    "avgStrideLength"
  ];
  var TEXTS = ["activityName", "startTimeLocal", "startTimeGMT", "trainingEffectLabel", "aerobicTrainingEffectMessage", "anaerobicTrainingEffectMessage", "locationName"];
  var ACTIVITIES_MAX = 400;
  function pickActivity(raw) {
    const id = Number(raw?.activityId);
    const start = String(raw?.startTimeLocal ?? "");
    if (!Number.isSafeInteger(id) || id <= 0 || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(start)) return null;
    const out = { id, type: String(raw?.activityType?.typeKey ?? "").slice(0, 40).replace(/[^a-z0-9_]/gi, "") };
    for (const key of NUMBERS) {
      const n = Number(raw[key]);
      if (raw[key] !== null && raw[key] !== void 0 && Number.isFinite(n) && Math.abs(n) < 1e9) out[key] = Math.round(n * 100) / 100;
    }
    for (const key of TEXTS) if (typeof raw[key] === "string" && raw[key]) out[key] = raw[key].slice(0, 80);
    return out;
  }
  function mergeActivities(old, fresh) {
    const byId = /* @__PURE__ */ new Map();
    for (const a of [...Array.isArray(old) ? old : [], ...fresh]) if (a && Number.isSafeInteger(a.id) && typeof a.startTimeLocal === "string") byId.set(a.id, a);
    return [...byId.values()].sort((a, b) => b.startTimeLocal.localeCompare(a.startTimeLocal)).slice(0, ACTIVITIES_MAX);
  }
  var TYPE_NAMES = {
    elliptical: "Crosstrainer",
    indoor_rowing: "Rudern (Gerät)",
    rowing: "Rudern",
    rowing_v2: "Rudern",
    indoor_cycling: "Indoor-Radfahren",
    cycling: "Radfahren",
    road_biking: "Rennrad",
    mountain_biking: "Mountainbike",
    virtual_ride: "Virtuelle Radfahrt",
    running: "Laufen",
    treadmill_running: "Laufband",
    trail_running: "Trailrunning",
    indoor_running: "Laufen (Halle)",
    walking: "Gehen",
    indoor_walking: "Gehen (drinnen)",
    treadmill_walking: "Laufband gehen",
    casual_walking: "Spaziergang",
    speed_walking: "Schnelles Gehen",
    hiking: "Wandern",
    strength_training: "Krafttraining",
    indoor_cardio: "Cardio",
    cardio: "Cardio",
    hiit: "HIIT",
    stair_climbing: "Treppensteigen",
    stair_stepper: "Stepper",
    lap_swimming: "Schwimmen (Bahn)",
    open_water_swimming: "Freiwasserschwimmen",
    swimming: "Schwimmen",
    yoga: "Yoga",
    pilates: "Pilates",
    breathwork: "Atemübung",
    fitness_equipment: "Fitnessgerät",
    other: "Sonstiges"
  };
  var typeName = (type) => TYPE_NAMES[type] ?? (type ? type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Aktivität");
  var activityDay = (a) => a.startTimeLocal.slice(0, 10);
  var activityClock = (a) => a.startTimeLocal.slice(11, 16);
  var activityCounts = (a) => activityKind(a.type);
  var de = (n, digits = 0) => n.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  function clock(seconds) {
    const s = Math.round(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor(s % 3600 / 60);
    const rest = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${rest} h` : `${m}:${rest} min`;
  }
  var km = (meters) => meters >= 1e3 ? `${de(meters / 1e3, 2)} km` : `${de(meters)} m`;
  var paced = (type) => /run|walk|hik|treadmill/.test(type);
  var speed = (type, mps) => paced(type) ? `${clock(1e3 / mps).replace(" min", "")} min/km` : `${de(mps * 3.6, 1)} km/h`;
  var EFFECT = { NO_BENEFIT: "Kein Nutzen", RECOVERY: "Erholung", MINOR_BENEFIT: "Geringer Nutzen", MAINTAINING: "Erhaltend", IMPROVING: "Verbessernd", HIGHLY_IMPROVING: "Stark verbessernd", OVERREACHING: "Überlastend" };
  var LABEL = { RECOVERY: "Erholung", AEROBIC_BASE: "Grundlage", TEMPO: "Tempo", LACTATE_THRESHOLD: "Schwelle", SPEED: "Geschwindigkeit", VO2MAX: "VO2max", ANAEROBIC_CAPACITY: "Anaerob", SPRINT: "Sprint", UNKNOWN: "" };
  var words = (table, text) => {
    const key = String(text ?? "").toUpperCase().replace(/_\d+$/, "");
    return table[key] ?? Object.entries(table).find(([k]) => key.startsWith(k))?.[1] ?? "";
  };
  var effect = (value, message) => `${de(value, 1)}${words(EFFECT, message) ? ` · ${words(EFFECT, message)}` : ""}`;
  function heartZones(a) {
    const seconds = [1, 2, 3, 4, 5].map((z) => a[`hrTimeInZone_${z}`] ?? 0);
    const total = seconds.reduce((x, y) => x + y, 0);
    return total > 0 ? seconds.map((s, i) => ({ zone: i + 1, seconds: s, share: s / total })) : [];
  }
  function activityFacts(a) {
    const has = (key) => a[key] !== void 0 && a[key] !== null;
    const row2 = (rows, label, key, format) => {
      if (has(key) && (a[key] !== 0 || key === "differenceBodyBattery")) rows.push([label, format(a[key])]);
    };
    const groups = [];
    const add = (title, build) => {
      const rows = [];
      build(rows);
      if (rows.length) groups.push({ title, rows });
    };
    add("Überblick", (r) => {
      row2(r, "Dauer", "duration", clock);
      if (has("movingDuration") && Math.abs(a.movingDuration - (a.duration ?? 0)) >= 5) row2(r, "Zeit in Bewegung", "movingDuration", clock);
      if (has("elapsedDuration") && Math.abs(a.elapsedDuration - (a.duration ?? 0)) >= 5) row2(r, "Verstrichene Zeit", "elapsedDuration", clock);
      row2(r, "Distanz", "distance", km);
      row2(r, paced(a.type) ? "Ø Tempo" : "Ø Geschwindigkeit", "averageSpeed", (v) => speed(a.type, v));
      row2(r, paced(a.type) ? "Bestes Tempo" : "Max. Geschwindigkeit", "maxSpeed", (v) => speed(a.type, v));
      row2(r, "Kalorien gesamt", "calories", (v) => `${de(v)} kcal`);
      if (has("calories") && has("bmrCalories") && a.calories > a.bmrCalories) r.push(["Davon aktiv", `${de(a.calories - a.bmrCalories)} kcal`]);
      row2(r, "Schritte", "steps", (v) => de(v));
      row2(r, "Runden", "lapCount", (v) => de(v));
    });
    add("Herzfrequenz", (r) => {
      row2(r, "Ø Puls", "averageHR", (v) => `${de(v)} S/min`);
      row2(r, "Spitzenpuls", "maxHR", (v) => `${de(v)} S/min`);
    });
    add("Trainingswirkung", (r) => {
      row2(r, "Aerob", "aerobicTrainingEffect", (v) => effect(v, a.aerobicTrainingEffectMessage));
      row2(r, "Anaerob", "anaerobicTrainingEffect", (v) => effect(v, a.anaerobicTrainingEffectMessage));
      if (words(LABEL, a.trainingEffectLabel)) r.push(["Hauptnutzen", words(LABEL, a.trainingEffectLabel)]);
      row2(r, "Trainingsbelastung", "activityTrainingLoad", (v) => de(v));
      row2(r, "VO2max", "vO2MaxValue", (v) => de(v));
    });
    add("Intensitätsminuten", (r) => {
      const moderate = a.moderateIntensityMinutes ?? 0;
      const vigorous = a.vigorousIntensityMinutes ?? 0;
      if (!moderate && !vigorous) return;
      r.push(["Einfach (moderat)", `${de(moderate)} min`], ["Intensiv", `${de(vigorous)} min, zählt doppelt: ${de(2 * vigorous)}`], ["Gesamt", `${de(moderate + 2 * vigorous)} min`]);
    });
    add("Bewegung", (r) => {
      row2(r, "Ø Schrittfrequenz", "averageRunningCadenceInStepsPerMinute", (v) => `${de(v)} Schritte/min`);
      row2(r, "Max. Schrittfrequenz", "maxRunningCadenceInStepsPerMinute", (v) => `${de(v)} Schritte/min`);
      row2(r, "Ø Schrittlänge", "avgStrideLength", (v) => `${de(v / 100, 2)} m`);
      row2(r, "Ø Trittfrequenz", "averageBikingCadenceInRevPerMinute", (v) => `${de(v)} U/min`);
      row2(r, "Max. Trittfrequenz", "maxBikingCadenceInRevPerMinute", (v) => `${de(v)} U/min`);
      row2(r, "Ø Schlagfrequenz", "avgStrokeCadence", (v) => `${de(v)} Schläge/min`);
      row2(r, "Max. Schlagfrequenz", "maxStrokeCadence", (v) => `${de(v)} Schläge/min`);
      row2(r, "Schläge", "strokes", (v) => de(v));
      row2(r, "Ø Leistung", "avgPower", (v) => `${de(v)} W`);
      row2(r, "Max. Leistung", "maxPower", (v) => `${de(v)} W`);
      row2(r, "Normalisierte Leistung", "normPower", (v) => `${de(v)} W`);
      row2(r, "Sätze", "totalSets", (v) => has("activeSets") ? `${de(a.activeSets)} aktiv von ${de(v)}` : de(v));
      row2(r, "Wiederholungen", "totalReps", (v) => de(v));
    });
    add("Höhe", (r) => {
      row2(r, "Anstieg", "elevationGain", (v) => `${de(v)} m`);
      row2(r, "Abstieg", "elevationLoss", (v) => `${de(v)} m`);
      row2(r, "Niedrigster Punkt", "minElevation", (v) => `${de(v)} m`);
      row2(r, "Höchster Punkt", "maxElevation", (v) => `${de(v)} m`);
      row2(r, "Stockwerke", "floorsClimbed", (v) => de(v));
    });
    add("Körper", (r) => {
      row2(r, "Ø Atemfrequenz", "avgRespirationRate", (v) => `${de(v)} Atemzüge/min`);
      if (has("minRespirationRate") && has("maxRespirationRate")) r.push(["Atemfrequenz von bis", `${de(a.minRespirationRate)} bis ${de(a.maxRespirationRate)}`]);
      row2(r, "Ø Stress", "avgStress", (v) => de(v));
      if (has("startStress") && has("endStress")) r.push(["Stress Beginn und Ende", `${de(a.startStress)} → ${de(a.endStress)}`]);
      row2(r, "Body Battery", "differenceBodyBattery", (v) => `${v > 0 ? "+" : ""}${de(v)}`);
      row2(r, "Geschätzter Schweißverlust", "waterEstimated", (v) => `${de(v)} ml`);
      if (has("minTemperature") && has("maxTemperature")) r.push(["Temperatur", `${de(a.minTemperature)} bis ${de(a.maxTemperature)} °C`]);
    });
    return groups;
  }

  // src/core/stats.js
  function countDue(habit, entries, days, today2) {
    const start = firstDay(habit, entries);
    let due = 0;
    let done = 0;
    for (const day of days) {
      if (day < start || day > today2 || !isFixedDue(habit, day)) continue;
      const ok = doneOn(habit, entries, day);
      if (ok) done += 1;
      if (ok || day !== today2) due += 1;
    }
    return { done, due };
  }
  function monthSummary(habit, entries, month, today2) {
    const days = monthDays(month);
    if (isWeekly(habit)) return { done: days.filter((d) => d <= today2 && doneOn(habit, entries, d)).length, due: null };
    return countDue(habit, entries, days, today2);
  }
  function rate30(habit, entries, today2) {
    if (isWeekly(habit)) return null;
    const days = Array.from({ length: 30 }, (_, i) => addDays(today2, -i));
    const { done, due } = countDue(habit, entries, days, today2);
    return due ? Math.round(done / due * 100) : null;
  }
  function average30(habit, entries, today2) {
    const start = firstDay(habit, entries);
    const days = Array.from({ length: 30 }, (_, i) => addDays(today2, -i)).filter((d) => d >= start);
    if (!days.length) return null;
    return days.reduce((sum, d) => sum + valueOn(entries, d), 0) / days.length;
  }
  function dayStatus(state, day) {
    let due = 0;
    let done = 0;
    for (const habit of state.habits) {
      const entries = entriesOf(state, habit.id);
      if (habit.paused || day < firstDay(habit, entries) || !isFixedDue(habit, day)) continue;
      due += 1;
      if (doneOn(habit, entries, day)) done += 1;
    }
    return { due, done, complete: due > 0 && done === due };
  }
  function todayList(state, day) {
    const shown = state.habits.filter((h) => showOn(h, entriesOf(state, h.id), day));
    const done = shown.filter((h) => doneOn(h, entriesOf(state, h.id), day));
    return { open: shown.filter((h) => !done.includes(h)), done, total: shown.length };
  }
  function sprintStats(habit, entries, sprint, today2) {
    const end = sprintEnd(sprint);
    const total = diffDays(sprint.start, end) + 1;
    const state = today2 < sprint.start ? "planned" : today2 > end || sprint.endedAt ? "ended" : "running";
    let done = 0;
    let elapsed = 0;
    for (let day = sprint.start; day <= end && day <= today2; day = addDays(day, 1)) {
      const ok = doneOn(habit, entries, day);
      if (ok) done += 1;
      if (isFixedDue(habit, day) && (ok || day !== today2)) elapsed += 1;
    }
    const dayNo = Math.max(1, Math.min(total, diffDays(sprint.start, today2) + 1));
    const countable = (sprintSchedule(sprint) ?? habit.schedule).kind !== "weekly";
    return { state, total, dayNo, done, elapsed: countable ? elapsed : null, end };
  }
  function notesIn(entries, month) {
    const prefix = month.slice(0, 7);
    return Object.entries(entries).filter(([day, e]) => day.startsWith(prefix) && e.n).sort(([a], [b]) => a < b ? 1 : -1).map(([day, e]) => ({ day, value: e.v, text: e.n, choice: e.c ?? "" }));
  }
  function choiceSummary(entries, month) {
    const prefix = month.slice(0, 7);
    const groups = /* @__PURE__ */ new Map();
    for (const [day, e] of Object.entries(entries)) {
      if (!day.startsWith(prefix)) continue;
      const g = groups.get(e.c ?? "") ?? { option: e.c ?? "", count: 0, total: 0 };
      g.count += 1;
      g.total += e.v;
      groups.set(g.option, g);
    }
    const rows = [...groups.values()].sort((a, b) => (a.option === "") - (b.option === "") || b.total - a.total || b.count - a.count);
    return rows.some((r) => r.option !== "") ? rows : [];
  }
  function noteCount(entries) {
    return Object.values(entries).filter((e) => e.n).length;
  }
  function lifeStart(habit, entries) {
    let first = habit.createdAt;
    for (const day of Object.keys(entries)) if (day < first && entries[day].v > 0) first = day;
    return first;
  }
  function amountDashboard(habit, entries, today2) {
    const s = habit.schedule;
    const daily = s.kind === "daily";
    const perWeek = s.kind === "weekly" ? s.times : s.kind === "weekdays" ? s.days.length : 7;
    const first = lifeStart(habit, entries);
    const span = (from, to) => {
      let total = 0;
      let count = 0;
      let hit = 0;
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const v = entries[d]?.v ?? 0;
        if (v > 0) {
          total += v;
          count += 1;
        }
        if (v >= habit.target) hit += 1;
      }
      return { total, count, hit };
    };
    const liveDays = (from, to) => Math.max(0, diffDays(from < first ? first : from, to > today2 ? today2 : to) + 1);
    const thisMonday = weekStart(today2);
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const start = addDays(thisMonday, -7 * i);
      const end = addDays(start, 6);
      const { total, count } = span(start, end);
      const days = liveDays(start, end);
      weeks.push({ start, total, count, value: daily ? days ? total / days : 0 : total, current: i === 0 });
    }
    const last7 = span(addDays(today2, -6), today2);
    const last30 = span(addDays(today2, -29), today2);
    const prev30 = span(addDays(today2, -59), addDays(today2, -30));
    const days7 = liveDays(addDays(today2, -6), today2);
    const days30 = liveDays(addDays(today2, -29), today2);
    const daysPrev = liveDays(addDays(today2, -59), addDays(today2, -30));
    const avg30 = days30 ? last30.total / days30 : 0;
    const avgPrev = daysPrev ? prev30.total / daysPrev : 0;
    let best = null;
    for (const [day, e] of Object.entries(entries)) if (e.v > 0 && (!best || e.v > best.value)) best = { day, value: e.v };
    const full = weeks.filter((w) => !w.current && addDays(w.start, 6) >= first);
    return {
      daily,
      any: Object.values(entries).some((e) => e.v > 0),
      weeks,
      weekTarget: daily ? habit.target : habit.target * perWeek,
      avg7: days7 ? last7.total / days7 : 0,
      avg30,
      trend: avgPrev > 0 && daysPrev >= 14 ? Math.round((avg30 - avgPrev) / avgPrev * 100) : null,
      hit30: last30.hit,
      days30,
      count30: last30.count,
      perSession: last30.count ? last30.total / last30.count : 0,
      thisWeek: weeks[7],
      avgWeek: full.length ? full.reduce((sum, w) => sum + w.total, 0) / full.length : null,
      best
    };
  }
  function intensityWeeks(entries, today2) {
    const thisMonday = weekStart(today2);
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const start = addDays(thisMonday, -7 * i);
      let moderate = 0;
      let vigorous = 0;
      for (let d = start; d <= addDays(start, 6); d = addDays(d, 1)) {
        moderate += entries[d]?.im ?? 0;
        vigorous += entries[d]?.iv ?? 0;
      }
      weeks.push({ start, moderate, vigorous, total: moderate + 2 * vigorous, current: i === 0 });
    }
    return { any: Object.values(entries).some((e) => e.im > 0 || e.iv > 0), weeks };
  }
  function recentSessions(entries, limit = 5) {
    return Object.keys(entries).filter((day) => entries[day].g && (entries[day].hr || entries[day].im || entries[day].iv)).sort().reverse().slice(0, limit).map((day) => {
      const e = entries[day];
      return { day, value: e.v, kind: e.c ?? "", hr: e.hr ?? 0, max: e.hm ?? 0, moderate: e.im ?? 0, vigorous: e.iv ?? 0, total: (e.im ?? 0) + 2 * (e.iv ?? 0), series: e.hs ?? [] };
    });
  }
  function dashboardHabits(state) {
    const live = state.habits.filter((h) => !h.paused);
    const pick = (source, pattern, amountOnly = false) => live.find((h) => h.garmin === source) ?? live.find((h) => pattern.test(h.name) && (!amountOnly || h.type === "amount")) ?? null;
    return { steps: pick("steps", /schritt|steps/i, true), cardio: pick("cardio", /ausdauer|cardio/i), strength: pick("strength", /kraft|strength/i) };
  }
  function periodSummary(habit, entries, from, to) {
    const first = lifeStart(habit, entries);
    const start = from < first ? first : from;
    const out = { days: Math.max(0, diffDays(start, to) + 1), total: 0, count: 0, hit: 0, best: null, last: null, hr: 0, max: 0, moderate: 0, vigorous: 0 };
    let hrSum = 0;
    let hrWeight = 0;
    for (let d = start; d <= to; d = addDays(d, 1)) {
      const e = entries[d];
      if (!(e?.v > 0)) continue;
      out.total += e.v;
      out.count += 1;
      out.last = d;
      if (e.v >= habit.target) out.hit += 1;
      if (!out.best || e.v > out.best.value) out.best = { day: d, value: e.v };
      if (e.hr) {
        hrSum += e.hr * e.v;
        hrWeight += e.v;
      }
      out.max = Math.max(out.max, e.hm ?? 0);
      out.moderate += e.im ?? 0;
      out.vigorous += e.iv ?? 0;
    }
    out.hr = hrWeight ? Math.round(hrSum / hrWeight) : 0;
    out.intensity = out.moderate + 2 * out.vigorous;
    return out;
  }
  var DASH_PERIODS = { tage7: "7 Tage", wochen4: "4 Wochen", wochen8: "8 Wochen" };
  function dashRange(period, today2) {
    if (period === "tage7") {
      const from2 = addDays(today2, -6);
      const buckets2 = Array.from({ length: 7 }, (_, i) => {
        const d = addDays(from2, i);
        return { start: d, end: d, label: WD_SHORT[weekday(d)], name: WD_SHORT[weekday(d)], current: d === today2 };
      });
      return { period, unit: "day", from: from2, to: today2, prevFrom: addDays(from2, -7), prevTo: addDays(from2, -1), buckets: buckets2 };
    }
    const n = period === "wochen4" ? 4 : 8;
    const monday = weekStart(today2);
    const from = addDays(monday, -7 * (n - 1));
    const buckets = Array.from({ length: n }, (_, i) => {
      const start = addDays(from, 7 * i);
      return { start, end: addDays(start, 6), label: String(isoWeek(start)), name: `KW ${isoWeek(start)}`, current: start === monday };
    });
    return { period: n === 4 ? "wochen4" : "wochen8", unit: "week", from, to: today2, prevFrom: addDays(from, -7 * n), prevTo: addDays(from, -1), buckets };
  }
  function bucketValues(entries, buckets, today2) {
    return buckets.map((b) => {
      const out = { ...b, total: 0, count: 0, moderate: 0, vigorous: 0, days: Math.max(0, diffDays(b.start, b.end > today2 ? today2 : b.end) + 1) };
      for (let d = b.start; d <= b.end; d = addDays(d, 1)) {
        const e = entries[d];
        if (!(e?.v > 0)) continue;
        out.total += e.v;
        out.count += 1;
        out.moderate += e.im ?? 0;
        out.vigorous += e.iv ?? 0;
      }
      out.intensity = out.moderate + 2 * out.vigorous;
      return out;
    });
  }
  function changePercent(now, nowDays, before, beforeDays) {
    if (!(before > 0) || !(beforeDays > 0) || !(nowDays > 0)) return null;
    return Math.round((now / nowDays - before / beforeDays) / (before / beforeDays) * 100);
  }

  // src/core/streaks.js
  function currentDays(habit, entries, today2) {
    const start = firstDay(habit, entries);
    let n = 0;
    for (let day = today2; day >= start; day = addDays(day, -1)) {
      if (!isFixedDue(habit, day)) continue;
      if (doneOn(habit, entries, day)) n += 1;
      else if (day !== today2) break;
    }
    return n;
  }
  function longestDays(habit, entries, today2) {
    let best = 0;
    let run = 0;
    for (let day = firstDay(habit, entries); day <= today2; day = addDays(day, 1)) {
      if (!isFixedDue(habit, day)) continue;
      if (doneOn(habit, entries, day)) run += 1;
      else if (day !== today2) run = 0;
      best = Math.max(best, run);
    }
    return best;
  }
  function currentWeeks(habit, entries, today2) {
    const start = weekStart(firstDay(habit, entries));
    const thisWeek = weekStart(today2);
    let n = 0;
    for (let week = thisWeek; week >= start; week = addDays(week, -7)) {
      if (weeklyMet(habit, entries, week)) n += 1;
      else if (week !== thisWeek) break;
    }
    return n;
  }
  function longestWeeks(habit, entries, today2) {
    const thisWeek = weekStart(today2);
    let best = 0;
    let run = 0;
    for (let week = weekStart(firstDay(habit, entries)); week <= thisWeek; week = addDays(week, 7)) {
      if (weeklyMet(habit, entries, week)) run += 1;
      else if (week !== thisWeek) run = 0;
      best = Math.max(best, run);
    }
    return best;
  }
  function streakUnit(habit, n) {
    if (isWeekly(habit)) return n === 1 ? "Woche" : "Wochen";
    return n === 1 ? "Tag" : "Tage";
  }
  function currentStreak(habit, entries, today2) {
    return isWeekly(habit) ? currentWeeks(habit, entries, today2) : currentDays(habit, entries, today2);
  }
  function longestStreak(habit, entries, today2) {
    return isWeekly(habit) ? longestWeeks(habit, entries, today2) : longestDays(habit, entries, today2);
  }

  // src/ui/text.js
  var esc = escapeHtml;
  var fmt = formatNumber;
  function amountText(habit, entries, day) {
    return `${fmt(valueOn(entries, day))} von ${fmt(targetOn(habit, day))} ${esc(habit.unit)}`;
  }
  function streakText(habit, entries, today2) {
    const n = currentStreak(habit, entries, today2);
    return n > 0 ? `Serie ${n} ${streakUnit(habit, n)}` : "";
  }
  function monthText(habit, entries, month, today2) {
    const { done, due } = monthSummary(habit, entries, month, today2);
    if (due === null) return `${done} Mal`;
    return `${done} von ${due}`;
  }
  function metaTail(habit, entries, day, today2 = day) {
    const parts = [];
    const sprint = activeSprint(habit, day);
    if (weeklyOn(habit, day)) parts.push(`${weekDoneCount(habit, entries, day)} von ${scheduleOn(habit, day).times} ${day === today2 ? "diese" : "in der"} Woche`);
    else if (habit.type !== "amount" && !sprint) parts.push(scheduleLabel(habit));
    const streak = day === today2 ? streakText(habit, entries, today2) : "";
    if (sprint) {
      const st = sprintStats(habit, entries, sprint, day);
      parts.push(`Sprint, Tag ${st.dayNo} von ${st.total}`);
    } else if (streak) parts.push(streak);
    else if (!isWeekly(habit) && day === today2) {
      const { done, due } = monthSummary(habit, entries, today2, today2);
      if (due > 0) parts.push(`${done} von ${due} im ${monthName(today2)}`);
    }
    return parts.join(" · ");
  }
  function sprintRhythm(habit, sprint) {
    const s = sprintSchedule(sprint);
    if (!s) return scheduleLabel(habit);
    return s.kind === "daily" ? "jeden Tag" : scheduleText(s);
  }
  function sprintLabel(habit, sprint) {
    const parts = [`${sprint.days} ${sprint.days === 1 ? "Tag" : "Tage"}`, sprintRhythm(habit, sprint)];
    if (habit.type === "amount") parts.push(`${fmt(sprint.target)} ${esc(habit.unit)}`);
    return parts.join(" · ");
  }

  // src/ui/charts.js
  var compact = (n) => n >= 1e4 ? `${(Math.round(n / 100) / 10).toLocaleString("de-DE")}k` : fmt(n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
  var round = (n) => fmt(n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
  function barChart({ buckets, target = 0, caption, goalText = "", axis = "" }) {
    const top = Math.max(target, ...buckets.map((b) => b.value)) || 1;
    const bars = buckets.map((b) => {
      const height = Math.round(b.value / top * 100);
      const met = target > 0 && b.value >= target;
      return `<div class="wbar${b.current ? " current" : ""}${met ? " met" : ""}"><span class="num">${b.value > 0 ? compact(b.value) : ""}</span><div class="col"><i style="height:${b.value > 0 ? Math.max(height, 3) : 0}%"></i></div><small>${b.label}</small></div>`;
    }).join("");
    const summary = buckets.map((b) => `${b.name}: ${round(b.value)}`).join(", ");
    const goal = target > 0 ? `<div class="plot"><div class="goal" style="bottom:${Math.round(target / top * 100)}%"></div></div>` : "";
    const legend = [goalText ? `<span><i class="dash"></i>${goalText}</span>` : "", target > 0 ? '<span><i class="sw double"></i>Ziel erreicht</span>' : "", axis ? `<span>${axis}</span>` : ""].filter(Boolean).join("");
    return `<div class="card wchart"><p class="hint">${caption}</p>
<div class="wbars" role="img" aria-label="${caption}. ${summary}.${goalText ? ` ${goalText}.` : ""}">${goal}${bars}</div>
${legend ? `<p class="hint wlegend">${legend}</p>` : ""}</div>`;
  }
  function weekChart({ weeks, target = 0, what, goalText = "" }) {
    return barChart({ buckets: weeks.map((w) => ({ ...w, label: String(isoWeek(w.start)), name: `KW ${isoWeek(w.start)}` })), target, caption: `Letzte 8 Wochen · ${what}`, goalText, axis: "Unten: Kalenderwoche" });
  }
  function intensityBars({ buckets, caption, first = "Woche" }) {
    const top = Math.max(1, ...buckets.map((w) => w.total));
    const bars = buckets.map((w) => `<div class="wbar${w.current ? " current" : ""}"><span class="num">${w.total || ""}</span><div class="col stackcol"><i class="double" style="height:${2 * w.vigorous / top * 100}%"></i><i class="single" style="height:${w.moderate / top * 100}%"></i></div><small>${w.label}</small></div>`).join("");
    const rows = [...buckets].reverse().map((w) => `<tr${w.current ? ' class="current"' : ""}><th scope="row">${w.name}</th><td>${w.moderate}</td><td>${w.vigorous} <small>× 2 = ${2 * w.vigorous}</small></td><td><b>${w.total}</b></td></tr>`).join("");
    return `<div class="card wchart"><p class="hint">${caption}</p>
<div class="wbars" role="img" aria-label="${caption}. ${buckets.map((w) => `${w.name}: ${w.total}`).join(", ")}.">${bars}</div>
<p class="hint wlegend"><span><i class="sw single"></i>einfach (moderat)</span><span><i class="sw double"></i>doppelt (intensiv × 2)</span></p>
<table class="itable"><thead><tr><th scope="col">${first}</th><th scope="col">Einfach</th><th scope="col">Intensiv</th><th scope="col">Gesamt</th></tr></thead><tbody>${rows}</tbody></table>
<p class="hint">Aus den Ausdauer-Einheiten der Uhr. Intensive Minuten zählen doppelt, wie bei Garmin.</p></div>`;
  }
  function intensityChart(weeks) {
    return intensityBars({ buckets: weeks.map((w) => ({ ...w, label: String(isoWeek(w.start)), name: `KW ${isoWeek(w.start)}` })), caption: "Letzte 8 Wochen · gesamt pro Woche" });
  }
  var tile = (value, label, sub = "") => `<div class="tile"><b class="num">${value}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ""}</div>`;
  function heartLine(series, label) {
    if (series.length < 2) return "";
    const W = 300;
    const H = 64;
    const last = series[series.length - 1][0] || 1;
    const low = Math.min(...series.map((p) => p[1]));
    const high = Math.max(...series.map((p) => p[1]));
    const y = (bpm) => high === low ? H / 2 : H - 4 - (bpm - low) / (high - low) * (H - 8);
    const points = series.map(([m, bpm]) => `${(m / last * W).toFixed(1)},${y(bpm).toFixed(1)}`).join(" ");
    return `<div class="hline"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
<p class="hint"><span>Puls ${low} bis ${high}</span><span>${last} Min.</span></p></div>`;
  }

  // src/ui/icons.js
  var svg = (size, width, body) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  var icon = {
    check: (size = 20) => svg(size, 2.6, '<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    right: (size = 16) => svg(size, 2.4, '<path d="M9 5l7 7-7 7"/>'),
    left: (size = 20) => svg(size, 2, '<path d="M15 5l-7 7 7 7"/>'),
    down: (size = 18) => svg(size, 2, '<path d="M6 9l6 6 6-6"/>'),
    up: (size = 18) => svg(size, 2, '<path d="M6 15l6-6 6 6"/>'),
    plus: (size = 18) => svg(size, 2.4, '<path d="M12 5v14M5 12h14"/>'),
    minus: (size = 18) => svg(size, 2.4, '<path d="M5 12h14"/>'),
    today: () => svg(22, 2, '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>'),
    overview: () => svg(22, 2, '<path d="M5 20V10M12 20V4M19 20v-7"/>'),
    trash: (size = 20) => svg(size, 2, '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
    training: () => svg(22, 2, '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>'),
    dashboard: () => svg(22, 2, '<path d="M4 13a8 8 0 0 1 16 0"/><path d="M12 13l4-4"/><path d="M4 18h16"/>'),
    settings: () => svg(22, 2, '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>')
  };

  // src/ui/activity-view.js
  var ZONE_NAMES = ["Aufwärmen", "Leicht", "Aerob", "Schwelle", "Maximum"];
  function zonesBlock(a) {
    const zones = heartZones(a);
    if (!zones.length) return "";
    const rows = [...zones].reverse().map((z) => `<div class="zrow z${z.zone}"><p><b>Zone ${z.zone}</b><span>${ZONE_NAMES[z.zone - 1]}</span></p><div class="track" aria-hidden="true"><div style="width:${Math.round(z.share * 100)}%"></div></div><p class="num">${clock(z.seconds)} · ${Math.round(z.share * 100)} %</p></div>`).join("");
    return `<div class="stack"><h2 class="label">Zeit in Pulsbereichen</h2><div class="card zones-card">${rows}</div></div>`;
  }
  function heartBlock(a, sheet) {
    if (sheet.series?.length >= 2) return `<div class="stack"><h2 class="label">Pulsverlauf</h2><div class="card hcard">${heartLine(sheet.series, `Pulsverlauf am ${shortDate(activityDay(a))}`)}</div></div>`;
    const text = { loading: "Pulsverlauf wird geladen …", error: "Der Pulsverlauf konnte gerade nicht geladen werden.", none: "Für diese Aktivität gibt es keinen Pulsverlauf." }[sheet.heart];
    return text ? `<p class="hint u-inset" role="status">${text}</p>` : "";
  }
  function activityRow(a) {
    const counts = activityCounts(a);
    const facts = [a.duration ? clock(a.duration) : "", a.averageHR ? `Ø ${Math.round(a.averageHR)} S/min` : "", a.distance ? `${(a.distance / 1e3).toLocaleString("de-DE", { maximumFractionDigits: 1 })} km` : ""].filter(Boolean).join(" · ");
    return `<button class="arow" data-action="activity-open" data-id="${a.id}"><span class="arow-main"><b>${esc(typeName(a.type))}</b><span>${shortDate(activityDay(a))} · ${activityClock(a)} Uhr${counts ? "" : " · wird nicht gezählt"}</span></span><span class="arow-side num">${facts}</span>${icon.right()}</button>`;
  }
  function activitySheet(app2, sheet) {
    const a = (app2.garmin?.activities ?? []).find((x) => x.id === sheet.id);
    if (!a) {
      return `<div class="layer" data-action="backdrop"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="act-title"><div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="act-title">Aktivität</h1></div><p class="hint">Diese Aktivität ist auf diesem Gerät nicht mehr gespeichert. Gleiche Garmin neu ab.</p>
<button type="button" class="secondary" data-action="close">Schließen</button></div></div>`;
    }
    const counts = activityCounts(a);
    const countsText = counts === "kraft" ? "Zählt als Krafttraining" : counts ? `Zählt bei Ausdauer als ${esc(counts)}` : "Wird in der App nicht gezählt";
    const name = a.activityName && a.activityName !== typeName(a.type) ? `<p class="hint">${esc(a.activityName)}${a.locationName ? ` · ${esc(a.locationName)}` : ""}</p>` : "";
    const top = [a.duration ? [clock(a.duration).replace(/ (min|h)$/, ""), "Dauer"] : null, a.averageHR ? [Math.round(a.averageHR), "Ø Puls"] : null, a.calories ? [Math.round(a.calories).toLocaleString("de-DE"), "kcal"] : null].filter(Boolean);
    const groups = activityFacts(a).map((g) => `<div class="stack"><h2 class="label">${g.title}</h2><dl class="card facts-list">${g.rows.map(([label, value]) => `<div><dt>${label}</dt><dd class="num">${esc(value)}</dd></div>`).join("")}</dl></div>`).join("");
    return `<div class="layer" data-action="backdrop"><div class="page" role="dialog" aria-modal="true" aria-labelledby="act-title">
<div class="page-top"><button type="button" data-action="close">Schließen</button></div>
<div class="page-title"><h1 class="title" id="act-title">${esc(typeName(a.type))}</h1><p class="date u-plain">${longDate(activityDay(a))} · ${activityClock(a)} Uhr</p>${name}</div>
<div class="page-body act-body">
${top.length ? `<div class="kpis">${top.map(([big, label]) => `<div><b>${big}</b><span>${label}</span></div>`).join("")}</div>` : ""}
<p class="hint u-inset">${countsText}</p>
${heartBlock(a, sheet)}
${zonesBlock(a)}
${groups || '<p class="hint u-inset">Zu dieser Aktivität hat die Uhr keine weiteren Angaben geliefert.</p>'}
<p class="hint u-inset">Quelle: Garmin Connect. Gezeigt wird, was die Uhr für diese Aktivität aufgezeichnet hat.</p>
</div>
<div class="page-foot"><button type="button" class="secondary" data-action="close">Schließen</button></div>
</div></div>`;
  }

  // src/ui/dashboard.js
  var LIST_MAX = 15;
  var numericDate = (day) => `${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`;
  var weekly = (value, days) => value / (Math.max(days, 7) / 7);
  var weekTarget = (habit) => {
    const s = habit.schedule;
    return s.kind === "weekly" ? s.times : s.kind === "weekdays" ? s.days.length : 7;
  };
  function load(app2, habit, range2) {
    const entries = entriesOf(app2.data, habit.id);
    return {
      entries,
      now: periodSummary(habit, entries, range2.from, range2.to),
      before: periodSummary(habit, entries, range2.prevFrom, range2.prevTo),
      buckets: bucketValues(entries, range2.buckets, app2.today)
    };
  }
  function kpi({ label, value, unit, goal = null, goalText = "", change: change2 = null, empty = false }) {
    if (empty) return `<div class="kcard"><p class="klabel">${label}</p><p class="kvalue"><b class="num">–</b></p><p class="kline">Noch keine Daten</p></div>`;
    const reached = goal !== null && value >= goal;
    const goalLine = goal === null ? goalText ? `<p class="kline">${goalText}</p>` : "" : `<p class="kline ${reached ? "ok" : "low"}"><i aria-hidden="true"></i>${goalText} · ${reached ? "erreicht" : "nicht erreicht"}</p>`;
    const changeLine = change2 === null ? '<p class="kline">kein Vergleich davor</p>' : `<p class="kline">${change2 > 0 ? "▲ +" : change2 < 0 ? "▼ " : "● "}${change2} % zum Zeitraum davor</p>`;
    return `<div class="kcard"><p class="klabel">${label}</p><p class="kvalue"><b class="num">${round(value)}</b><span>${unit}</span></p>${goalLine}${changeLine}</div>`;
  }
  function section(title, habit, body) {
    return `<section class="stack dash-sec"><div class="dash-head"><h2 class="label">${title}</h2>${habit ? `<button class="textbtn" data-action="open" data-id="${habit.id}">Details</button>` : ""}</div>${body}</section>`;
  }
  var none = (text) => `<p class="hint u-inset">${text}</p>`;
  function dashboard(app2) {
    const range2 = dashRange(app2.ui.dashPeriod, app2.today);
    const byDay = range2.unit === "day";
    const axis = byDay ? "" : "Unten: Kalenderwoche";
    const span = byDay ? "je Tag" : "je Woche";
    const { steps, cardio, strength } = dashboardHabits(app2.data);
    const S = steps ? load(app2, steps, range2) : null;
    const C = cardio ? load(app2, cardio, range2) : null;
    const K = strength ? load(app2, strength, range2) : null;
    const hasIntensity = Boolean(C && (C.now.intensity || C.before.intensity));
    const cards = [];
    if (S) cards.push(kpi({ label: "Schritte", unit: "Ø pro Tag", value: S.now.days ? S.now.total / S.now.days : 0, goal: steps.target, goalText: `Ziel ${fmt(steps.target)}`, change: changePercent(S.now.total, S.now.days, S.before.total, S.before.days), empty: !S.now.count }));
    if (C && cardio.type === "amount") cards.push(kpi({ label: "Ausdauer", unit: `${esc(cardio.unit)} pro Woche`, value: weekly(C.now.total, C.now.days), goal: cardio.target * weekTarget(cardio), goalText: `Ziel ${fmt(cardio.target * weekTarget(cardio))}`, change: changePercent(C.now.total, C.now.days, C.before.total, C.before.days), empty: !C.now.count }));
    else if (C) cards.push(kpi({ label: "Ausdauer", unit: "Einheiten pro Woche", value: weekly(C.now.count, C.now.days), goal: weekTarget(cardio), goalText: `Ziel ${weekTarget(cardio)}`, change: changePercent(C.now.count, C.now.days, C.before.count, C.before.days), empty: !C.now.count }));
    if (hasIntensity) cards.push(kpi({ label: "Intensitätsminuten", unit: "pro Woche", value: weekly(C.now.intensity, C.now.days), goalText: `${C.now.moderate} einfach · ${C.now.vigorous} intensiv`, change: changePercent(C.now.intensity, C.now.days, C.before.intensity, C.before.days), empty: !C.now.intensity }));
    if (K) cards.push(kpi({ label: "Krafttraining", unit: "pro Woche", value: weekly(K.now.count, K.now.days), goal: weekTarget(strength), goalText: `Ziel ${weekTarget(strength)}`, change: changePercent(K.now.count, K.now.days, K.before.count, K.before.days), empty: !K.now.count }));
    const parts = [];
    if (S) {
      parts.push(section("Schritte", steps, !S.now.count ? none("In diesem Zeitraum noch keine Schritte eingetragen.") : `${barChart({
        buckets: S.buckets.map((b) => ({ ...b, value: byDay ? b.total : b.days ? b.total / b.days : 0 })),
        target: steps.target,
        caption: byDay ? "Schritte je Tag" : "Ø Schritte pro Tag, je Woche",
        goalText: `Ziel ${fmt(steps.target)} pro Tag`,
        axis
      })}
<div class="tiles three">${tile(fmt(S.now.total), "Gesamt")}${tile(`${S.now.hit} <small>von ${S.now.days}</small>`, "Tage mit Ziel")}${tile(fmt(S.now.best.value), "Bester Tag", numericDate(S.now.best.day))}</div>`));
    }
    if (C) {
      const amount = cardio.type === "amount";
      const target = byDay ? 0 : amount ? cardio.target * weekTarget(cardio) : weekTarget(cardio);
      parts.push(section("Ausdauer", cardio, !C.now.count ? none("In diesem Zeitraum noch keine Einheit eingetragen.") : `${barChart({
        buckets: C.buckets.map((b) => ({ ...b, value: amount ? b.total : b.count })),
        target,
        caption: `${amount ? esc(cardio.unit) : "Einheiten"} ${span}`,
        goalText: target ? `Ziel ${fmt(target)} pro Woche` : "",
        axis
      })}
<div class="tiles three">${tile(C.now.count, C.now.count === 1 ? "Einheit" : "Einheiten")}${amount ? tile(round(C.now.total / C.now.count), "Ø pro Einheit", esc(cardio.unit)) : ""}${tile(C.now.hr || "–", "Ø Puls", C.now.max ? `Spitze ${C.now.max}` : "")}</div>`));
    }
    if (hasIntensity) {
      parts.push(section("Intensitätsminuten", null, !C.now.intensity ? none("In diesem Zeitraum keine Intensitätsminuten.") : `${intensityBars({
        buckets: C.buckets.map((b) => ({ ...b, total: b.intensity })),
        caption: `Intensitätsminuten ${span}`,
        first: byDay ? "Tag" : "Woche"
      })}
<div class="tiles three">${tile(C.now.intensity, "Gesamt")}${tile(C.now.moderate, "Einfach")}${tile(C.now.vigorous, "Intensiv", `× 2 = ${2 * C.now.vigorous}`)}</div>`));
    }
    if (K) {
      const target = byDay ? 0 : weekTarget(strength);
      const done = K.buckets.filter((b) => !b.current && b.count >= weekTarget(strength)).length;
      const closed = K.buckets.filter((b) => !b.current).length;
      parts.push(section("Krafttraining", strength, `${barChart({
        buckets: K.buckets.map((b) => ({ ...b, value: b.count })),
        target,
        caption: `Trainings ${span}`,
        goalText: target ? `Ziel ${target}× pro Woche` : "",
        axis
      })}
<div class="tiles three">${tile(K.now.count, K.now.count === 1 ? "Training" : "Trainings")}${byDay ? "" : tile(`${done} <small>von ${closed}</small>`, "Wochen mit Ziel", "abgeschlossene")}${tile(K.now.last ? numericDate(K.now.last) : "–", "Zuletzt")}</div>`));
    }
    const acts = (app2.garmin?.activities ?? []).filter((a) => activityDay(a) >= range2.from && activityDay(a) <= range2.to);
    if (acts.length) {
      parts.push(section("Aktivitäten der Uhr", null, `<div class="card alist">${acts.slice(0, LIST_MAX).map(activityRow).join("")}</div>
<p class="hint u-inset">${acts.length > LIST_MAX ? `Die ${LIST_MAX} jüngsten von ${acts.length}. ` : ""}Tipp auf eine Aktivität für alle Daten.</p>`));
    }
    const body = !cards.length && !parts.length ? '<p class="hint u-pad-m">Das Dashboard zeigt Schritte, Ausdauer und Krafttraining, sobald es dazu eine Gewohnheit gibt. Es erkennt sie an der Garmin-Zuordnung oder am Namen.</p>' : `${cards.length ? `<section class="stack"><h2 class="label u-inset">Auf einen Blick</h2><div class="kgrid">${cards.join("")}</div></section>` : ""}${parts.join("")}`;
    return `<div class="view">
<header class="head u-pr"><div class="head-row"><div><p class="date">${shortDate(range2.from)} bis ${shortDate(range2.to)}</p><h1>Dashboard</h1></div></div></header>
<div class="body gap20 u-gap-m">
<div class="seg u-mx-s" role="group" aria-label="Zeitraum">${Object.entries(DASH_PERIODS).map(([key, text]) => `<button data-action="dash-period" data-period="${key}" aria-pressed="${range2.period === key}">${text}</button>`).join("")}</div>
${body}
</div></div>`;
  }

  // src/core/csv.js
  function csvCell(value) {
    let text = value === null || value === void 0 ? "" : String(value);
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }
  function parseCsv(text) {
    const rows = [];
    let row2 = [];
    let field = "";
    let quoted = false;
    const src = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) {
        if (c === '"' && src[i + 1] === '"') {
          field += '"';
          i++;
        } else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ";") {
        row2.push(field);
        field = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && src[i + 1] === "\n") i++;
        row2.push(field);
        field = "";
        rows.push(row2);
        row2 = [];
      } else field += c;
    }
    if (field !== "" || row2.length) {
      row2.push(field);
      rows.push(row2);
    }
    return rows;
  }

  // src/core/training.js
  var lines = (text) => String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 12).map((l) => l.slice(0, 300));
  function emptyTraining() {
    return { custom: [], videos: {}, plans: [], sessions: [], active: null };
  }
  function trainingOf(state) {
    return { ...emptyTraining(), ...state.training ?? {} };
  }
  var change = (state, fn) => ({ ...state, training: fn(trainingOf(state)) });
  function allExercises(state) {
    return [...LIBRARY, ...trainingOf(state).custom].sort((a, b) => a.name.localeCompare(b.name, "de"));
  }
  function exerciseById(state, id) {
    return LIBRARY.find((e) => e.id === id) ?? trainingOf(state).custom.find((e) => e.id === id) ?? null;
  }
  function exerciseName(state, id) {
    return exerciseById(state, id)?.name ?? "Gelöschte Übung";
  }
  var isLink = (url) => /^https:\/\/\S+$/.test(String(url ?? "").trim());
  function videoLink(state, exercise) {
    const own = trainingOf(state).videos[exercise.id];
    if (isLink(own)) return { kind: "own", url: own.trim(), own: true };
    if (exercise.video) return { kind: "video", url: `https://www.youtube.com/watch?v=${exercise.video.id}`, title: exercise.video.title, own: false };
    return { kind: "search", own: false, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exercise.name} Kurzhantel Ausführung`)}`, own: false };
  }
  function validateExercise(input) {
    const errors = {};
    if (!input.builtin) {
      const name = String(input.name ?? "").trim();
      if (!name) errors.name = "Gib der Übung einen Namen.";
      if (name.length > 60) errors.name = "Der Name darf höchstens 60 Zeichen haben.";
      if (!(input.tags?.length > 0)) errors.tags = "Wähle mindestens einen Körperbereich.";
    }
    const video2 = String(input.video ?? "").trim();
    if (video2 && !isLink(video2)) errors.video = "Der Link muss mit https:// beginnen.";
    return errors;
  }
  function saveExercise(state, input) {
    return change(state, (t) => {
      const id = input.id ?? newId();
      const video2 = String(input.video ?? "").trim();
      const videos = { ...t.videos };
      if (video2) videos[id] = video2;
      else delete videos[id];
      if (input.builtin) return { ...t, videos };
      const exercise = { id, name: String(input.name).trim(), tags: TAGS.filter((tag) => input.tags.includes(tag)), how: lines(input.how), tips: lines(input.tips) };
      const custom = t.custom.some((e) => e.id === id) ? t.custom.map((e) => e.id === id ? exercise : e) : [...t.custom, exercise];
      return { ...t, custom, videos };
    });
  }
  function removeExercise(state, id) {
    return change(state, (t) => {
      const videos = { ...t.videos };
      delete videos[id];
      return { ...t, custom: t.custom.filter((e) => e.id !== id), videos };
    });
  }
  function validatePlan(state, input) {
    const errors = {};
    if (!String(input.name ?? "").trim()) errors.name = "Gib dem Plan einen Namen.";
    if (!(input.items?.length > 0)) errors.items = "Füge mindestens eine Übung hinzu.";
    else if (input.items.some((i) => !exerciseById(state, i.exerciseId))) errors.items = "Wähle bei jeder Zeile eine Übung.";
    else if (input.items.some((i) => !(Number.isInteger(i.sets) && i.sets >= 1 && i.sets <= 10))) errors.items = "Jede Übung braucht 1 bis 10 Sätze.";
    return errors;
  }
  function savePlan(state, input) {
    const plan = {
      id: input.id ?? newId(),
      name: String(input.name).trim(),
      habitId: input.habitId ?? "",
      video: /^[\w-]{11}$/.test(input.video ?? "") ? input.video : "",
      // YouTube-Video, aus dem der Plan stammt
      // Die letzte Übung kann nichts mehr an eine nächste binden.
      items: input.items.map((i, k) => ({ id: i.id ?? newId(), exerciseId: i.exerciseId, sets: i.sets, link: Boolean(i.link) && k < input.items.length - 1 }))
    };
    return change(state, (t) => ({ ...t, plans: t.plans.some((p) => p.id === plan.id) ? t.plans.map((p) => p.id === plan.id ? plan : p) : [...t.plans, plan] }));
  }
  function removePlan(state, id) {
    return change(state, (t) => ({ ...t, plans: t.plans.filter((p) => p.id !== id) }));
  }
  function planById(state, id) {
    return trainingOf(state).plans.find((p) => p.id === id) ?? null;
  }
  function groupsOf(plan) {
    const groups = [];
    let open = null;
    for (const item of plan.items) {
      if (open) open.push(item);
      else groups.push(open = [item]);
      if (!item.link) open = null;
    }
    return groups;
  }
  function sequence(plan) {
    const steps = [];
    groupsOf(plan).forEach((group, g) => {
      const rounds = Math.max(...group.map((i) => i.sets));
      for (let n = 1; n <= rounds; n++) {
        for (const item of group) {
          if (n <= item.sets) steps.push({ ex: item.exerciseId, n, g });
        }
      }
    });
    return steps;
  }
  function planTotals(plan) {
    return { exercises: plan.items.length, sets: plan.items.reduce((sum, i) => sum + i.sets, 0) };
  }
  function startSession(state, planId, day, now = Date.now()) {
    const plan = planById(state, planId);
    if (!plan || trainingOf(state).active) return state;
    const sets = sequence(plan).map((s) => ({ ...s, w: null, r: null, note: "", done: false }));
    return change(state, (t) => ({ ...t, active: { id: newId(), planId, planName: plan.name, day, start: now, end: null, sets } }));
  }
  function updateSet(state, index, patch) {
    return change(state, (t) => !t.active ? t : { ...t, active: { ...t.active, sets: t.active.sets.map((s, i) => i === index ? { ...s, ...patch } : s) } });
  }
  function lastValues(state, exerciseId, n) {
    const sessions = [...trainingOf(state).sessions].sort((a, b) => b.start - a.start);
    for (const session of sessions) {
      const mine = session.sets.filter((s) => s.ex === exerciseId && (s.w !== null || s.r !== null));
      if (!mine.length) continue;
      const hit = mine.find((s) => s.n === n) ?? mine[mine.length - 1];
      return { w: hit.w, r: hit.r, note: hit.note ?? "", day: session.day };
    }
    return null;
  }
  function toggleSet(state, index) {
    const set = trainingOf(state).active?.sets[index];
    if (!set) return state;
    if (set.done) return updateSet(state, index, { done: false });
    const last = lastValues(state, set.ex, set.n);
    return updateSet(state, index, { done: true, w: set.w ?? last?.w ?? null, r: set.r ?? last?.r ?? null });
  }
  var MAX_SETS = 10;
  function editActive(state, fn) {
    const active3 = trainingOf(state).active;
    if (!active3) return state;
    const sets = fn(active3.sets);
    return sets === active3.sets ? state : change(state, (t) => ({ ...t, active: { ...active3, sets } }));
  }
  var sameBlock = (ex2, g) => (s) => s.ex === ex2 && s.g === g;
  function addSessionExercise(state, exerciseId, sets, superset = false) {
    if (!exerciseById(state, exerciseId)) return state;
    return editActive(state, (list3) => {
      const lastGroup = list3.reduce((max, s) => Math.max(max, s.g), -1);
      const g = superset && lastGroup >= 0 ? lastGroup : lastGroup + 1;
      if (list3.some(sameBlock(exerciseId, g))) return list3;
      const count = Math.max(1, Math.min(MAX_SETS, sets));
      return [...list3, ...Array.from({ length: count }, (_, i) => ({ ex: exerciseId, n: i + 1, g, w: null, r: null, note: "", done: false }))];
    });
  }
  function removeSessionExercise(state, exerciseId, g) {
    return editActive(state, (list3) => list3.some(sameBlock(exerciseId, g)) ? list3.filter((s) => !sameBlock(exerciseId, g)(s)) : list3);
  }
  function removeSessionSet(state, index) {
    return editActive(state, (list3) => {
      const gone = list3[index];
      if (!gone) return list3;
      return list3.filter((_, i) => i !== index).map((s) => sameBlock(gone.ex, gone.g)(s) && s.n > gone.n ? { ...s, n: s.n - 1 } : s);
    });
  }
  function addSessionSet(state, exerciseId, g) {
    return editActive(state, (list3) => {
      const mine = list3.filter(sameBlock(exerciseId, g));
      if (!mine.length || mine.length >= MAX_SETS) return list3;
      const at = list3.lastIndexOf(mine[mine.length - 1]) + 1;
      const fresh = { ex: exerciseId, n: mine.length + 1, g, w: null, r: null, note: "", done: false };
      return [...list3.slice(0, at), fresh, ...list3.slice(at)];
    });
  }
  function itemsFromSession(session) {
    const blocks = [];
    for (const s of session.sets) {
      const block = blocks.find((b) => b.exerciseId === s.ex && b.g === s.g);
      if (block) block.sets += 1;
      else blocks.push({ exerciseId: s.ex, g: s.g, sets: 1 });
    }
    blocks.sort((a, b) => a.g - b.g);
    return blocks.map((b, i) => ({ exerciseId: b.exerciseId, sets: b.sets, link: blocks[i + 1]?.g === b.g }));
  }
  function sessionChanges(state) {
    const session = trainingOf(state).active;
    const none2 = { changed: false, added: [], removed: [], resized: [] };
    if (!session) return none2;
    const plan = planById(state, session.planId);
    if (!plan) return none2;
    const now = itemsFromSession(session);
    const left = [...plan.items];
    const added = [];
    const resized = [];
    for (const item of now) {
      const at = left.findIndex((p) => p.exerciseId === item.exerciseId);
      if (at < 0) {
        added.push({ exerciseId: item.exerciseId, sets: item.sets });
        continue;
      }
      const [was] = left.splice(at, 1);
      if (was.sets !== item.sets) resized.push({ exerciseId: item.exerciseId, from: was.sets, to: item.sets });
    }
    const removed = left.map((p) => ({ exerciseId: p.exerciseId, sets: p.sets }));
    return { changed: added.length + removed.length + resized.length > 0, added, removed, resized };
  }
  function finishSession(state, now = Date.now(), plan = { mode: "once" }) {
    const active3 = trainingOf(state).active;
    if (!active3) return state;
    const source = planById(state, active3.planId);
    const items = itemsFromSession(active3);
    let next = change(state, (t) => {
      const sets = t.active.sets.filter((s) => s.done || s.w !== null || s.r !== null).map((s) => ({ ...s, done: true }));
      return { ...t, active: null, sessions: [...t.sessions, { ...t.active, sets, end: now }] };
    });
    if (!items.length) return next;
    if (plan.mode === "update" && source) next = savePlan(next, { ...source, items });
    if (plan.mode === "new") next = savePlan(next, { name: String(plan.name ?? "").trim() || `${active3.planName} (neu)`, habitId: source?.habitId ?? "", video: "", items });
    return next;
  }
  function cancelSession(state) {
    return change(state, (t) => ({ ...t, active: null }));
  }
  function removeSession(state, id) {
    return change(state, (t) => ({ ...t, sessions: t.sessions.filter((s) => s.id !== id) }));
  }
  function sessionSummary(session, now = Date.now()) {
    const done = session.sets.filter((s) => s.done);
    return {
      sets: done.length,
      total: session.sets.length,
      volume: done.reduce((sum, s) => sum + (s.w ?? 0) * (s.r ?? 0), 0),
      minutes: Math.max(0, Math.round(((session.end ?? now) - session.start) / 6e4))
    };
  }
  function lastSessionOf(state, planId) {
    return trainingOf(state).sessions.filter((s) => s.planId === planId).sort((a, b) => b.start - a.start)[0] ?? null;
  }
  function clock2(ms) {
    const s = Math.max(0, Math.floor(ms / 1e3));
    const two = (n) => String(n).padStart(2, "0");
    const h = Math.floor(s / 3600);
    return h ? `${h}:${two(Math.floor(s % 3600 / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
  }

  // src/core/backup.js
  var CSV_COLUMNS = ["Bereich", "Datum", "Gewohnheit", "Wert", "Einheit", "Ziel", "Rhythmus", "Notiz", "Plan", "Übung", "Satz", "Gewicht (kg)", "Wiederholungen", "Dauer (min)", "Bis", "Auswahl", "Daten"];
  var number = (n) => typeof n === "number" && Number.isFinite(n) ? String(n).replace(".", ",") : "";
  function exportRows(state) {
    const rows = [];
    const add = (row2) => rows.push(CSV_COLUMNS.map((column) => row2[column] ?? ""));
    const habits = [...state.habits].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
    for (const h of habits) {
      add({ Bereich: "Gewohnheit", Datum: h.createdAt, Gewohnheit: h.name, Einheit: h.unit, Ziel: number(h.target), Rhythmus: scheduleText(h.schedule), Notiz: h.paused ? "pausiert" : "", Auswahl: h.choice ? `${h.choice.label}: ${h.choice.options.join(", ")}` : "" });
    }
    for (const h of habits) {
      for (const day of Object.keys(state.entries[h.id] ?? {}).sort()) {
        const entry = state.entries[h.id][day];
        add({ Bereich: "Eintrag", Datum: day, Gewohnheit: h.name, Wert: number(entry.v), Einheit: h.unit, Notiz: entry.n, Auswahl: entry.c });
      }
    }
    for (const h of habits) {
      for (const s of [...h.sprints ?? []].sort((a, b) => a.start.localeCompare(b.start))) {
        const schedule = sprintSchedule(s);
        add({ Bereich: "Sprint", Datum: s.start, Gewohnheit: h.name, Wert: number(s.days), Einheit: "Tage", Ziel: number(s.target), Rhythmus: schedule ? scheduleText(schedule) : scheduleText(h.schedule), Notiz: s.endedAt ? "vorzeitig beendet" : "", Bis: s.endedAt ?? sprintEnd(s) });
      }
    }
    const training2 = trainingOf(state);
    for (const plan of training2.plans) {
      plan.items.forEach((item, i) => {
        const inSuperset = item.link || plan.items[i - 1]?.link;
        add({ Bereich: "Plan", Plan: plan.name, Übung: exerciseName(state, item.exerciseId), Satz: number(item.sets), Notiz: inSuperset ? "Supersatz" : "" });
      });
    }
    for (const session of [...training2.sessions].sort((a, b) => a.start - b.start)) {
      add({ Bereich: "Training", Datum: session.day, Plan: session.planName, Satz: number(session.sets.length), "Dauer (min)": number(Math.max(0, Math.round((session.end - session.start) / 6e4))) });
      for (const set of session.sets) {
        add({ Bereich: "Satz", Datum: session.day, Plan: session.planName, Übung: exerciseName(state, set.ex), Satz: number(set.n), "Gewicht (kg)": number(set.w), Wiederholungen: number(set.r), Notiz: set.note });
      }
    }
    return rows;
  }
  var CHUNK = 3e4;
  var MARK = "B64:";
  function toBase64(text) {
    let binary = "";
    for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
    return btoa(binary);
  }
  function fromBase64(code) {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(code), (c) => c.charCodeAt(0)));
  }
  function backupRows(state, now) {
    const code = toBase64(JSON.stringify({ app: "habit-tracker", exportedAt: now, state }));
    const parts = [];
    for (let i = 0; i < code.length; i += CHUNK) parts.push(code.slice(i, i + CHUNK));
    return parts.map((part, i) => CSV_COLUMNS.map((column) => ({ Bereich: "Sicherung", Wert: String(i + 1), Ziel: String(parts.length), Notiz: i === 0 ? "Nicht ändern: Diese Zeilen braucht die App zum Wiederherstellen." : "", Daten: MARK + part })[column] ?? ""));
  }
  function exportCsv(state, now = Date.now()) {
    return `\uFEFF${[CSV_COLUMNS, ...exportRows(state), ...backupRows(state, now)].map((row2) => row2.map(csvCell).join(";")).join("\r\n")}\r
`;
  }
  function parseBackup(text) {
    const fail = (error) => ({ error });
    if (typeof text !== "string" || text.length > 2e7) return fail("Die Datei ist zu groß oder nicht lesbar.");
    const rows = parseCsv(text);
    const head = rows[0] ?? [];
    const at = (name) => head.indexOf(name);
    if (at("Bereich") < 0 || at("Daten") < 0) return fail("Das ist keine Sicherung aus dieser App.");
    const parts = rows.filter((r) => r[at("Bereich")] === "Sicherung").sort((a, b) => Number(a[at("Wert")]) - Number(b[at("Wert")]));
    if (!parts.length) return fail("In der Datei fehlt der Teil zum Wiederherstellen. Nimm die Datei so, wie die App sie exportiert hat.");
    if (parts.length !== Number(parts[0][at("Ziel")]) || parts.some((r) => !String(r[at("Daten")]).startsWith(MARK))) return fail("Die Sicherung ist unvollständig oder wurde verändert.");
    let payload;
    try {
      payload = JSON.parse(fromBase64(parts.map((r) => r[at("Daten")].slice(MARK.length)).join("")));
    } catch {
      return fail("Die Sicherung ist beschädigt und lässt sich nicht lesen.");
    }
    if (payload?.app !== "habit-tracker" || !Array.isArray(payload.state?.habits)) return fail("Das ist keine Sicherung aus dieser App.");
    const state = normalize(payload.state);
    const counts = {
      habits: state.habits.length,
      entries: Object.values(state.entries).reduce((sum, days) => sum + Object.keys(days).length, 0),
      plans: state.training.plans.length,
      sessions: state.training.sessions.length
    };
    return { state, exportedAt: typeof payload.exportedAt === "number" ? payload.exportedAt : null, counts };
  }
  var exportFilename = (day) => `habit-tracker-sicherung-${day}.csv`;

  // src/ui/garmin-view.js
  var number2 = (n) => n.toLocaleString("de-DE");
  function previewBlock(preview) {
    if (!preview) return "";
    const rows = preview.activities.map((a) => {
      const counts = a.kind === "kraft" ? "zählt als Krafttraining" : a.kind ? `zählt als ${esc(a.kind)}` : "wird nicht gezählt";
      return `<button class="prow" data-action="activity-open" data-id="${a.id}"><p>${esc(a.name)}<br><span class="hint">${shortDate(a.day)} · ${a.minutes} Min. · ${counts}</span></p>${icon.right()}</button>`;
    }).join("");
    const steps = preview.steps === null ? "noch keine" : number2(preview.steps);
    return `<div class="card lines"><div><p>Schritte heute</p><p class="hint u-right">${steps}</p></div>${rows || '<div><p class="hint">In den letzten zwei Monaten keine Aktivitäten.</p></div>'}</div>`;
  }
  function sourcesBlock(app2) {
    const habits = app2.data.habits.filter((h) => !h.paused);
    if (!habits.length) return "";
    const rows = habits.map((h) => `<div><label for="gs-${h.id}">${esc(h.name)}</label>
<select class="input" id="gs-${h.id}" data-change="garmin-source" data-id="${h.id}"><option value="">Nichts</option>${sourcesFor(h).map((s) => `<option value="${s}"${h.garmin === s ? " selected" : ""}>${GARMIN_SOURCES[s]}</option>`).join("")}</select></div>`).join("");
    return `<h3 class="label">Was wird übernommen?</h3><div class="card lines garmin-links">${rows}</div>
<p class="hint u-inset">Hat die Uhr für einen Tag Daten, gelten sie, auch wenn du schon etwas eingetragen hast. Notizen bleiben. Tage ohne Daten der Uhr bleiben unberührt.</p>`;
  }
  function garminBlock(app2) {
    const g = app2.garmin;
    if (!g?.available) return "";
    const error = g.error ? `<p class="error" id="garmin-error" role="alert">${esc(g.error)}</p>` : "";
    const showButton = `<button type="button" class="textbtn" data-action="garmin-show" aria-pressed="${g.show}">${g.show ? "Schlüssel verbergen" : "Schlüssel anzeigen"}</button>`;
    if (!g.connected) {
      return `<div class="stack"><h2 class="label">Garmin</h2>
<div class="field"><label for="garmin-key">Persönlicher API-Schlüssel</label>
${g.show ? `<textarea class="input keybox" id="garmin-key" rows="9" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="4000">${esc(g.draft)}</textarea>` : `<input class="input" id="garmin-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="4000" value="${esc(g.draft)}">`}
${showButton}</div>
<div class="field"><label for="garmin-relay">Adresse der Zwischenstation</label>
<input class="input" id="garmin-relay" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="https://….workers.dev" value="${esc(g.relay)}">
<p class="hint">Garmin lässt Abfragen direkt aus dem Browser nicht zu. Die Zwischenstation reicht sie durch.</p></div>
${error}
<button class="secondary" data-action="garmin-connect"${g.busy ? " disabled" : ""}>${g.busy ? "Verbinde …" : "Verbinden und testen"}</button>
<p class="hint u-inset">Den Schlüssel erzeugst du in Garmin Connect im Browser. Er bleibt auf diesem Gerät und steht nicht in der Datensicherung. Die App liest damit nur, sie ändert bei Garmin nichts.</p></div>`;
    }
    const when = g.last ? new Date(g.last).toLocaleString("de-DE", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "noch nie";
    return `<div class="stack"><h2 class="label">Garmin</h2>
<div class="card lines"><div><p class="u-nowrap">Verbunden</p><p class="hint u-right">Zuletzt abgeglichen: ${when}</p></div>${g.relay ? `<div><p class="u-nowrap">Über</p><p class="hint u-right keyline">${esc(g.relay.replace("https://", ""))}</p></div>` : ""}</div>
${g.show ? `<p class="keytext">${esc(g.shownKey)}</p>` : ""}
${showButton}
${error}
<button class="secondary" data-action="garmin-sync"${g.busy ? " disabled" : ""}>${g.busy ? "Gleiche ab …" : "Jetzt abgleichen"}</button>
${g.heartNote ? `<p class="hint u-inset" role="status">${esc(g.heartNote)}</p>` : ""}
<p class="hint u-inset">Holt Aktivitäten, Puls, Intensitätsminuten und Schritte der letzten zwei Monate. Das passiert auch von selbst, wenn du die App öffnest.</p>
${sourcesBlock(app2)}
${g.preview ? `<h3 class="label">Zuletzt von der Uhr</h3>${previewBlock(g.preview)}<p class="hint u-inset">Tipp auf eine Aktivität für alle Daten.</p>` : ""}
<button class="textbtn danger" data-action="garmin-remove">Schlüssel von diesem Gerät entfernen</button></div>`;
  }

  // src/ui/einstellungen.js
  function einstellungen(app2) {
    const theme = app2.data.settings.theme;
    const option = (value, label) => `<button data-action="theme" data-theme="${value}" aria-pressed="${theme === value}">${label}</button>`;
    const paused = app2.data.habits.filter((h) => h.paused);
    const pausedBlock = !paused.length ? "" : `<div class="stack"><h2 class="label">Pausiert</h2><div class="card lines">${paused.map((h) => `<div><p>${esc(h.name)}</p><button class="textbtn u-tap-flush" data-action="resume" data-id="${h.id}">Fortsetzen</button></div>`).join("")}</div></div>`;
    const mode = app2.sync.mode;
    const where = mode === "db" ? "Datenbank deines Claude-Kontos" : mode === "connecting" || mode === "slow" ? "Verbinde mit der Datenbank …" : app2.persistent ? "Nur auf diesem Gerät, in diesem Browser" : "Dieser Browser lässt kein Speichern zu";
    const note = mode === "db" ? "Deine Gewohnheiten und Einträge liegen privat in der Datenbank dieser App. Du siehst sie auf jedem Gerät, auf dem du mit deinem Claude-Konto angemeldet bist." : mode === "connecting" || mode === "slow" ? "Bis die Datenbank antwortet, siehst du den Stand dieses Geräts." : app2.persistent ? "Die Datenbank ist in dieser Ansicht nicht verfügbar. Deine Einträge liegen deshalb nur in diesem Browser." : "Deine Einträge bleiben nur, solange diese Seite offen ist.";
    const inst = app2.install;
    const installBlock = inst === "none" ? "" : `<div class="stack"><h2 class="label">App</h2>${inst === "standalone" ? '<div class="card lines"><div><p>Installiert</p><p class="hint">Läuft als eigene App</p></div></div>' : `<button class="secondary" data-action="install">${inst === "installed" ? "Installierte App öffnen" : "Als App installieren"}</button>
<p class="hint u-inset">Die App bekommt ein eigenes Symbol und ein eigenes Fenster.</p>`}</div>`;
    const up = app2.update;
    const busy = ["checking", "loading", "restarting"].includes(up.state);
    const upText = { idle: "", checking: "Suche nach einer neuen Version …", current: "Du hast die neueste Version.", offline: "Keine Verbindung. Versuch es später noch einmal.", loading: `Neue Version wird geladen … ${up.percent} %`, restarting: "Fertig geladen. Die App startet neu …" }[up.state];
    const progress2 = up.state === "loading" || up.state === "restarting" ? `<div class="track" role="progressbar" aria-label="Fortschritt der Aktualisierung" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${up.percent}"><div style="width:${up.percent}%"></div></div>` : up.state === "checking" ? '<div class="track busy" role="progressbar" aria-label="Suche nach einer neuen Version"><div></div></div>' : "";
    const built2 = up.time ? new Date(up.time).toLocaleString("de-DE", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    const updateBlock = !up.available ? "" : `<div class="stack"><h2 class="label">Version</h2>
<div class="card lines"><div><p>Stand</p><p class="hint u-right">${built2}</p></div></div>
<button class="secondary" data-action="update"${busy ? " disabled" : ""}>App aktualisieren</button>
${progress2}
<p class="hint u-inset" role="status">${upText || "Holt die neueste Version der App. Deine Gewohnheiten, Einträge und Trainings bleiben erhalten."}</p></div>`;
    return `<div class="view">
<header class="head u-head-top"><h1>Einstellungen</h1></header>
<div class="body u-gap-l">
<div class="stack"><h2 class="label">Darstellung</h2>
<div class="seg">${option("system", "System")}${option("light", "Hell")}${option("dark", "Dunkel")}</div>
<p class="hint u-inset">System folgt der Einstellung deines Geräts.</p></div>
${pausedBlock}
${installBlock}
<div class="stack"><h2 class="label">Daten</h2>
<div class="card lines"><div><p class="u-nowrap">Speicherort</p><p class="hint u-right">${where}</p></div></div>
<p class="hint u-inset">${note}</p>
<button class="secondary" data-action="export">Sicherung als CSV exportieren</button>
<p class="hint u-inset">Eine Datei mit allen Gewohnheiten, Einträgen, Notizen, Sprints, Plänen und Trainings. Sie lässt sich in Excel öffnen.</p>
${app2.canShare ? `<button class="secondary" data-action="share">Sicherung teilen</button>
<p class="hint u-inset">Öffnet das Teilen-Menü deines Geräts, zum Beispiel für E-Mail, Drive oder Claude. Die Datei enthält alle deine Daten.</p>` : ""}
<label class="secondary filebtn"><input class="sr" type="file" accept=".csv,text/csv,text/plain" data-change="restore-file">Aus Sicherung wiederherstellen</label>
<p class="hint u-inset">Wähle eine Datei, die diese App exportiert hat. Vor dem Ersetzen siehst du, was darin steht.</p></div>
${garminBlock(app2)}
${updateBlock}
</div></div>`;
  }
  function restoreSheet(app2, sheet) {
    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    if (sheet.error) {
      return `<div class="layer" data-action="backdrop"><div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="restore-title">
<div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="restore-title">Nicht wiederherstellbar</h1><p class="date">${esc(sheet.name)}</p></div>
<p class="error" role="alert">${esc(sheet.error)}</p>
<button type="button" class="secondary" data-action="close">Schließen</button>
</div></div>`;
    }
    const c = sheet.counts;
    const when = sheet.exportedAt ? new Date(sheet.exportedAt).toLocaleString("de-DE", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "unbekannt";
    const now = app2.data;
    const nowEntries = Object.values(now.entries).reduce((sum, days) => sum + Object.keys(days).length, 0);
    return `<div class="layer" data-action="backdrop"><div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="restore-title">
<div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="restore-title">Sicherung wiederherstellen?</h1><p class="date">${esc(sheet.name)}</p></div>
<div class="card lines">
<div><p>Exportiert am</p><p class="hint u-right">${when}</p></div>
<div><p>In der Sicherung</p><p class="hint u-right">${count(c.habits, "Gewohnheit", "Gewohnheiten")} · ${count(c.entries, "Eintrag", "Einträge")}<br>${count(c.plans, "Plan", "Pläne")} · ${count(c.sessions, "Training", "Trainings")}</p></div>
<div><p>Jetzt in der App</p><p class="hint u-right">${count(now.habits.length, "Gewohnheit", "Gewohnheiten")} · ${count(nowEntries, "Eintrag", "Einträge")}<br>${count(now.training.plans.length, "Plan", "Pläne")} · ${count(now.training.sessions.length, "Training", "Trainings")}</p></div>
</div>
<p class="hint u-inset">Die Sicherung ersetzt alles, was jetzt in der App steht. Das lässt sich nicht rückgängig machen. Exportiere vorher den jetzigen Stand, wenn du ihn behalten willst.</p>
<button type="button" class="secondary danger" data-action="restore-yes">Alles ersetzen</button>
<button type="button" class="secondary" data-action="close">Abbrechen</button>
</div></div>`;
  }

  // src/ui/files.js
  async function saveFile(filename, text, type = "text/csv;charset=utf-8") {
    try {
      const downloads = await globalThis.claude?.use?.("downloads");
      if (downloads) {
        await downloads.save({ filename, data: text });
        return true;
      }
      if (globalThis.claude?.use) return false;
      const url = URL.createObjectURL(new Blob([text], { type }));
      const link = Object.assign(document.createElement("a"), { href: url, download: filename });
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e4);
      return true;
    } catch {
      return false;
    }
  }
  var asFile = (filename, text, type) => new File([text], filename, { type });
  function canShareFiles() {
    try {
      return Boolean(navigator.share && navigator.canShare?.({ files: [asFile("probe.csv", "a", "text/csv")] }));
    } catch {
      return false;
    }
  }
  async function shareFile(filename, text, title, type = "text/csv") {
    try {
      await navigator.share({ files: [asFile(filename, text, type)], title });
      return "shared";
    } catch (error) {
      return error?.name === "AbortError" ? "cancelled" : "failed";
    }
  }

  // src/ui/update.js
  var CACHE_PREFIX = "habit-tracker-";
  async function download(path, onBytes) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    if (!response.body) {
      const blob = await response.blob();
      onBytes(blob.size);
      return new Response(blob, { headers: response.headers });
    }
    const reader = response.body.getReader();
    const chunks = [];
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      onBytes(value.length);
    }
    return new Response(new Blob(chunks), { headers: { "Content-Type": response.headers.get("Content-Type") ?? "application/octet-stream" } });
  }
  function createUpdater(onChange) {
    const build = globalThis.__BUILD__ ?? null;
    let state = "idle";
    let percent = 0;
    const set = (next) => {
      state = next;
      onChange();
    };
    async function install2(latest) {
      const files = Array.isArray(latest.files) ? latest.files : [];
      const total = files.reduce((sum, f) => sum + f.bytes, 0) || 1;
      let loaded = 0;
      const cacheName = CACHE_PREFIX + latest.stamp;
      const cache = await caches.open(cacheName);
      for (const file of files) {
        const response = await download(file.path, (bytes) => {
          loaded += bytes;
          const next = Math.min(99, Math.floor(loaded / total * 100));
          if (next !== percent) {
            percent = next;
            onChange();
          }
        });
        await cache.put(file.path, response.clone());
        if (file.path === "index.html") await cache.put("./", response);
      }
      percent = 100;
      set("restarting");
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update().catch(() => {
      });
      for (const key of await caches.keys()) if (key !== cacheName) await caches.delete(key);
    }
    async function run() {
      if (!build || ["checking", "loading", "restarting"].includes(state)) return;
      set("checking");
      let latest;
      try {
        const response = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) throw new Error(String(response.status));
        latest = await response.json();
      } catch {
        return set("offline");
      }
      if (latest.stamp === build.stamp) return set("current");
      percent = 0;
      set("loading");
      try {
        await install2(latest);
      } catch {
        await caches.delete(CACHE_PREFIX + latest.stamp).catch(() => {
        });
        return set("offline");
      }
      location.reload();
    }
    return { run, status: () => ({ available: Boolean(build), time: build?.time ?? null, state, percent }) };
  }

  // src/ui/data-actions.js
  var MAX_FILE_BYTES = 2e7;
  function createDataController({ app: app2, apply: apply2, flushQuiet: flushQuiet2, go: go2, render: render2, openSheet: openSheet2, closeSheet: closeSheet2, showSnack: showSnack2 }) {
    const updater = createUpdater(() => {
      app2.update = updater.status();
      render2();
    });
    app2.update = updater.status();
    app2.canShare = canShareFiles();
    function begin(state) {
      app2.ui.welcome = false;
      apply2(() => state);
      go2({ name: "heute" });
    }
    async function readBackup(input) {
      const file = input.files?.[0];
      input.value = "";
      if (!file) return;
      const result = file.size > MAX_FILE_BYTES ? { error: "Die Datei ist zu groß." } : parseBackup(await file.text().catch(() => null));
      openSheet2({ kind: "restore", name: file.name, ...result }, '[data-action="close"]');
    }
    const actions2 = {
      update: () => updater.run(),
      export: async () => {
        flushQuiet2();
        const saved = await saveFile(exportFilename(app2.today), exportCsv(app2.data));
        showSnack2(saved ? "Sicherung exportiert" : "Die Sicherung konnte hier nicht gespeichert werden");
        render2();
      },
      share: async () => {
        flushQuiet2();
        const result = await shareFile(exportFilename(app2.today), exportCsv(app2.data), "Habit-Tracker Sicherung");
        if (result === "cancelled") return;
        showSnack2(result === "shared" ? "Sicherung geteilt" : "Teilen ist hier nicht möglich. Nutze den Export.");
        render2();
      },
      "start-empty": () => begin(app2.data),
      // Die Beispiele beginnen heute, nicht an dem Tag, an dem sie geschrieben wurden.
      "start-examples": () => {
        const examples2 = normalize(app2.examples);
        begin({ ...examples2, habits: examples2.habits.map((h) => ({ ...h, createdAt: app2.today })) });
      },
      "restore-yes": () => {
        const restored = app2.ui.sheet?.state;
        if (!restored) return;
        closeSheet2();
        app2.ui.welcome = false;
        app2.ui.openNotes = [];
        showSnack2("Sicherung wiederhergestellt");
        apply2(() => restored);
        go2({ name: "heute" });
      }
    };
    function onChange(event) {
      if (event.target.dataset?.change !== "restore-file") return false;
      readBackup(event.target);
      return true;
    }
    return { actions: actions2, onChange, sheets: { restore: restoreSheet } };
  }

  // src/core/cells.js
  function cellState(habit, entries, day, today2) {
    const weekly2 = weeklyOn(habit, day);
    if (doneOn(habit, entries, day)) return "done";
    if (habit.type === "amount" && valueOn(entries, day) > 0) return "partial";
    if (day > today2) return weekly2 || isFixedDue(habit, day) ? "future" : "notdue";
    if (day === today2) {
      if (weekly2) return weeklyMet(habit, entries, day) ? "notdue" : "open";
      return isFixedDue(habit, day) ? "open" : "notdue";
    }
    if (!weekly2 && isFixedDue(habit, day) && day >= firstDay(habit, entries)) return "missed";
    return "notdue";
  }
  var CELL_LABEL = {
    done: "erledigt",
    partial: "teilweise",
    open: "heute offen",
    missed: "ausgelassen",
    future: "kommt noch",
    notdue: "nicht fällig"
  };

  // src/ui/gewohnheit.js
  function kpi2(big, small, label) {
    return `<div><b>${big}${small ? ` <small>${small}</small>` : ""}</b><span>${label}</span></div>`;
  }
  var range = (from, to) => `${dayOfMonth(from)}.${monthName(from) === monthName(to) ? "" : ` ${monthName(from)}`} bis ${dayOfMonth(to)}. ${monthName(to)}`;
  function sprintCard(app2, habit, entries) {
    const sprint = currentSprint(habit, app2.today);
    if (!sprint) return "";
    const st = sprintStats(habit, entries, sprint, app2.today);
    const running = st.state === "running";
    const bar = st.total <= 31 ? `<div class="segs" aria-hidden="true">${Array.from({ length: st.total }, (_, i) => `<span class="${running && i < st.dayNo - (st.elapsed !== null && st.elapsed < st.dayNo ? 1 : 0) ? "on" : ""}"></span>`).join("")}</div>` : `<div class="track" aria-hidden="true"><div style="width:${running ? Math.round(st.dayNo / st.total * 100) : 0}%"></div></div>`;
    const progress2 = !running ? "beginnt noch" : st.elapsed === 0 ? "heute noch offen" : st.elapsed === null ? `bisher ${st.done} Mal geschafft` : `bisher ${st.done} von ${st.elapsed} geschafft`;
    const foot = app2.ui.sprintConfirm ? `<div class="stack"><button class="secondary" data-action="sprint-end" data-id="${habit.id}" data-sprint="${sprint.id}">${running ? "Heute beenden, Tage behalten" : "Geplanten Sprint entfernen"}</button>
${running ? `<button class="secondary danger" data-action="sprint-delete" data-id="${habit.id}" data-sprint="${sprint.id}">Sprint löschen</button>` : ""}
<button class="secondary" data-action="sprint-keep">Doch nicht</button></div>` : `<button class="textbtn u-tight" data-action="sprint-ask">${running ? "Sprint beenden" : "Sprint entfernen"}</button>`;
    return `<section class="sprint" aria-label="Sprint">
<div class="sprint-top"><p>${running ? "Sprint läuft" : "Sprint geplant"}</p><p class="num">${running ? `Tag ${st.dayNo} von ${st.total}` : `ab ${dayOfMonth(sprint.start)}. ${monthName(sprint.start)}`}</p></div>
<p class="sprint-title">${sprintLabel(habit, sprint)}</p>
${bar}
<p class="hint">${range(sprint.start, st.end)} · ${progress2}</p>
${foot}
</section>`;
  }
  function calendar(app2, habit, entries) {
    const { today: today2 } = app2;
    const month = app2.ui.detailMonth;
    let planned = false;
    const cells = monthGrid(month).map((d) => {
      if (!d) return "<div></div>";
      const s = cellState(habit, entries, d, today2);
      let cls = s === "notdue" ? "plain" : s;
      if (d > today2 && s !== "done" && s !== "partial" && activeSprint(habit, d)) {
        cls = "sprint";
        planned = true;
      }
      return `<button class="calcell ${cls}${d === today2 ? " is-today" : ""}" data-action="cell" data-id="${habit.id}" data-day="${d}" aria-label="${dayOfMonth(d)}. ${monthName(d)}: ${cls === "sprint" ? "Sprint geplant" : CELL_LABEL[s]}">${dayOfMonth(d)}</button>`;
    }).join("");
    return `<div class="cal">
<div class="monthnav">
<button class="iconbtn u-pull-l" data-action="dmonth-prev" aria-label="Voriger Monat">${icon.left()}</button>
<p>${monthLabel(month)}</p>
<button class="iconbtn u-pull-r" data-action="dmonth-next" aria-label="Nächster Monat">${icon.right(20)}</button>
</div>
<div class="grid7">${WD_SHORT.map((w) => `<span class="wd">${w}</span>`).join("")}</div>
<div class="grid7">${cells}</div>
<div class="legend"><span><i class="done"></i>Erledigt</span>${habit.type === "amount" ? '<span><i class="partial"></i>Teilweise</span>' : ""}${isWeekly(habit) && !sprintsOf(habit).length ? "" : '<span><i class="missed"></i>Ausgelassen</span>'}${planned ? '<span><i class="sprint"></i>Sprint geplant</span>' : ""}</div>
<p class="hint">Tipp auf einen Tag, um ihn nachzutragen oder vorab abzuhaken.</p>
</div>`;
  }
  function heat(app2, habit, entries) {
    const { today: today2 } = app2;
    const start = addDays(weekStart(today2), -77);
    const cells = Array.from({ length: 84 }, (_, i) => {
      const d = addDays(start, i);
      const s = cellState(habit, entries, d, today2);
      const cls = s === "done" || s === "partial" || s === "missed" ? s : "";
      return `<i class="${cls}${d === today2 ? " is-today" : ""}"></i>`;
    }).join("");
    return `<div class="stack">
<h2 class="label u-inset-s">Letzte 12 Wochen</h2>
<div class="heat"><div class="heat-wd" aria-hidden="true"><span>Mo</span><span></span><span>Mi</span><span></span><span>Fr</span><span></span><span>So</span></div><div class="heat-grid" role="img" aria-label="Zwölf Wochen als Raster">${cells}</div></div>
<div class="heat-cap"><span>ab ${dayOfMonth(start)}. ${monthName(start)}</span><span>diese Woche</span></div>
</div>`;
  }
  function sprintList(app2, habit, entries) {
    const all = [...sprintsOf(habit)].sort((a, b) => a.start < b.start ? 1 : -1);
    const rows = all.map((s) => {
      const st = sprintStats(habit, entries, s, app2.today);
      const word = { planned: "geplant", running: "läuft", ended: s.endedAt ? "vorzeitig beendet" : "beendet" }[st.state];
      const score = st.state === "planned" ? "" : st.elapsed === null ? `${st.done} Mal` : `${st.done} von ${st.state === "ended" ? st.total : st.elapsed}`;
      return `<div class="srow"><div><b>${sprintLabel(habit, s)}</b><span>${range(s.start, st.end)} · ${word}</span></div><p class="num u-strong-s">${score}</p></div>`;
    }).join("");
    const canPlan = !currentSprint(habit, app2.today);
    return `${all.length ? `<div class="card">${rows}</div>` : '<p class="hint u-pad-s">Noch kein Sprint. Ein Sprint gibt dieser Gewohnheit für eine feste Zeit einen eigenen Rhythmus und ein eigenes Ziel.</p>'}
${canPlan ? `<button class="textbtn u-inset-s" data-action="sprint-new" data-id="${habit.id}">${icon.plus()}Sprint planen</button>` : '<p class="hint u-pad-s">Ein neuer Sprint geht, sobald der jetzige beendet ist.</p>'}`;
  }
  function noteList(app2, habit, entries) {
    const month = app2.ui.detailMonth;
    const notes = notesIn(entries, month);
    const unit = habit.type === "amount" ? (v) => ` · ${fmt(v)} ${esc(habit.unit)}` : () => "";
    const rows = notes.map((n) => `<button class="note" data-action="note" data-id="${habit.id}" data-day="${n.day}" aria-label="Notiz vom ${dayOfMonth(n.day)}. ${monthName(n.day)} bearbeiten"><span>${shortDate(n.day)}${unit(n.value)}${n.choice ? ` · <b>${esc(n.choice)}</b>` : ""}</span><p>${esc(n.text)}</p></button>`).join("");
    const todayDone = valueOn(entries, app2.today) > 0;
    return `<p class="label u-pad-top">${monthLabel(month)}</p>
${notes.length ? `<div class="card">${rows}</div>` : `<p class="hint u-pad-s">Keine Notizen im ${monthName(month)}. Nach dem Abhaken kannst du eine hinterlegen.</p>`}
${todayDone ? `<button class="textbtn u-inset-s" data-action="note" data-id="${habit.id}" data-day="${app2.today}">${icon.plus()}Notiz für heute</button>` : ""}`;
  }
  function choiceBlock(app2, habit, entries) {
    const month = app2.ui.detailMonth;
    const rows = choiceSummary(entries, month);
    if (!rows.length) return "";
    const amount = habit.type === "amount";
    const most = Math.max(...rows.map((r) => amount ? r.total : r.count));
    const bars = rows.map((r) => `<div class="cbar"><p><b>${r.option ? esc(r.option) : "Ohne Angabe"}</b><span class="num">${r.count}×${amount ? ` · ${fmt(r.total)} ${esc(habit.unit)}` : ""}</span></p><div class="track" aria-hidden="true"><div style="width:${Math.round((amount ? r.total : r.count) / most * 100)}%"></div></div></div>`).join("");
    return `<div class="stack"><p class="label u-inset">Nach ${esc(habit.choice?.label ?? "Auswahl")} im ${monthName(month)}</p><div class="card cbars">${bars}</div></div>`;
  }
  function dashBlock(app2, habit, entries) {
    if (habit.type !== "amount") return "";
    const d = amountDashboard(habit, entries, app2.today);
    if (!d.any) return "";
    const unit = esc(habit.unit);
    const trend = d.trend === null ? "" : `${d.trend > 0 ? "+" : ""}${d.trend} % zu den 30 Tagen davor`;
    const bestTile = d.best ? tile(fmt(d.best.value), d.daily ? "Bester Tag" : "Längste Einheit", shortDate(d.best.day)) : "";
    const tiles = d.daily ? [tile(round(d.avg7), "Ø pro Tag · 7 Tage"), tile(round(d.avg30), "Ø pro Tag · 30 Tage", trend), tile(`${d.hit30} <small>von ${d.days30}</small>`, "Ziel erreicht · 30 Tage"), bestTile] : [
      tile(fmt(Math.round(d.thisWeek.total)), "Diese Woche", `${d.thisWeek.count} ${d.thisWeek.count === 1 ? "Einheit" : "Einheiten"} · Ziel ${fmt(d.weekTarget)}`),
      tile(d.avgWeek === null ? "–" : round(d.avgWeek), "Ø pro Woche", "abgeschlossene Wochen"),
      tile(d.count30 ? round(d.perSession) : "–", "Ø pro Einheit · 30 Tage", `${d.count30} ${d.count30 === 1 ? "Einheit" : "Einheiten"}`),
      bestTile
    ];
    const what = d.daily ? `Ø ${unit} pro Tag` : `${unit} pro Woche`;
    return `<div class="stack"><p class="label u-inset">Auswertung</p>
<div class="tiles">${tiles.join("")}</div>
${weekChart({ weeks: d.weeks, target: d.weekTarget, what, goalText: `Ziel ${fmt(d.weekTarget)} ${d.daily ? "pro Tag" : "pro Woche"}` })}</div>`;
  }
  function garminBlock2(habit, entries, today2, activities = []) {
    const open = (day) => {
      const hit = activities.filter((x) => x.startTimeLocal.startsWith(day) && activityCounts(x) && activityCounts(x) !== "kraft").sort((x, y) => (y.duration ?? 0) - (x.duration ?? 0))[0];
      return hit ? `<button class="textbtn u-tap-flush" data-action="activity-open" data-id="${hit.id}">Alle Daten dieser Einheit</button>` : "";
    };
    const intensity = intensityWeeks(entries, today2);
    const sessions = recentSessions(entries);
    if (!intensity.any && !sessions.length) return "";
    const chart = !intensity.any ? "" : `<div class="stack"><p class="label u-inset">Intensitätsminuten</p>${intensityChart(intensity.weeks)}</div>`;
    const list3 = !sessions.length ? "" : `<div class="stack"><p class="label u-inset">Letzte Einheiten</p><div class="card sessions">${sessions.map((s) => `<div class="sess">
<p class="sess-head"><b>${shortDate(s.day)}</b><span>${s.kind ? `${esc(s.kind)} · ` : ""}${habit.type === "amount" ? `${fmt(s.value)} ${esc(habit.unit)}` : "erledigt"}</span></p>
<div class="facts"><div><b class="num">${s.hr || "–"}</b><span>Ø Puls</span></div><div><b class="num">${s.max || "–"}</b><span>Spitzenpuls</span></div><div><b class="num">${s.total}</b><span>Intensitätsmin.</span><small>${s.moderate} einfach · ${s.vigorous} doppelt</small></div></div>
${heartLine(s.series, `Pulsverlauf am ${shortDate(s.day)}`)}
${open(s.day)}</div>`).join("")}</div></div>`;
    return chart + list3;
  }
  function gewohnheit(app2, id) {
    const habit = getHabit(app2.data, id);
    if (!habit) {
      return `<div class="view"><div class="detail-top"><button data-action="go" data-route="heute">${icon.left()}Heute</button></div><div class="body"><p class="hint u-pad-l">Diese Gewohnheit gibt es nicht mehr.</p></div></div>`;
    }
    const { today: today2 } = app2;
    const entries = entriesOf(app2.data, habit.id);
    const now = currentStreak(habit, entries, today2);
    const best = longestStreak(habit, entries, today2);
    const month = monthSummary(habit, entries, today2, today2);
    const third = month.due === null ? kpi2(month.done, "Mal", `Im ${monthName(today2)}`) : kpi2(month.done, `von ${month.due}`, `Im ${monthName(today2)}`);
    const rate = rate30(habit, entries, today2);
    const avg = habit.type === "amount" ? average30(habit, entries, today2) : null;
    const facts = [];
    if (rate !== null) facts.push(`In den letzten 30 Tagen zu ${rate} % erreicht`);
    if (avg !== null) facts.push(`${facts.length ? "im" : "Im"} Schnitt ${fmt(avg >= 100 ? Math.round(avg) : Math.round(avg * 10) / 10)} ${esc(habit.unit)} pro Tag`);
    const goal = habit.type === "amount" ? ` · Ziel ${fmt(habit.target)} ${esc(habit.unit)}` : "";
    const tab = app2.ui.detailTab;
    return `<div class="view">
<div class="detail-top"><button data-action="go" data-route="heute">${icon.left()}Heute</button><button data-action="edit" data-id="${habit.id}">Bearbeiten</button></div>
<div class="detail-head"><h1 class="title">${esc(habit.name)}</h1><p class="date u-plain">${scheduleLabel(habit)}${goal}${habit.paused ? " · pausiert" : ""}</p></div>
<div class="body gap20 u-pad-page">
${sprintCard(app2, habit, entries)}
<div class="kpis u-inset-s">${kpi2(now, streakUnit(habit, now), "Aktuelle Serie")}${kpi2(best, streakUnit(habit, best), "Längste Serie")}${third}</div>
${facts.length ? `<p class="hint u-subline">${facts.join(", ")}.</p>` : ""}
${calendar(app2, habit, entries)}
${heat(app2, habit, entries)}
${dashBlock(app2, habit, entries)}
${garminBlock2(habit, entries, app2.today, app2.garmin?.activities ?? [])}
${choiceBlock(app2, habit, entries)}
<div class="stack">
<div class="seg"><button data-action="tab" data-tab="sprints" aria-pressed="${tab === "sprints"}">Sprints · ${sprintsOf(habit).length}</button><button data-action="tab" data-tab="notizen" aria-pressed="${tab === "notizen"}">Notizen · ${noteCount(entries)}</button></div>
${tab === "sprints" ? sprintList(app2, habit, entries) : noteList(app2, habit, entries)}
</div>
</div></div>`;
  }

  // src/ui/heute.js
  var MANY = 8;
  function row(app2, habit) {
    const day = app2.ui.day;
    const entries = entriesOf(app2.data, habit.id);
    const done = doneOn(habit, entries, day);
    const tail = metaTail(habit, entries, day, app2.today);
    const amount = habit.type === "amount";
    const value = amount ? `<button class="value" data-action="amount" data-id="${habit.id}" data-day="${day}" aria-label="Menge für ${esc(habit.name)} eintragen">${amountText(habit, entries, day)}</button>${tail ? " · " : ""}` : "";
    const bar = amount && !done ? `<div class="bar" aria-hidden="true"><div style="width:${Math.round(fractionOn(habit, entries, day) * 100)}%"></div></div>` : "";
    return `<div class="row">
<div class="row-main">
<button class="row-name" data-action="open" data-id="${habit.id}"><span>${esc(habit.name)}</span>${icon.right()}</button>
<p class="meta">${value}${esc(tail)}</p>${bar}
</div>
<button class="check${done ? " on" : ""}" data-action="toggle" data-id="${habit.id}" data-day="${day}" aria-pressed="${done}" aria-label="${esc(habit.name)} ${done ? "erledigt, zurücknehmen" : "abhaken"}">${icon.check()}</button>
</div>`;
  }
  function progress(done, total) {
    if (total <= 7) {
      return `<div class="segs" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<span class="${i < done ? "on" : ""}"></span>`).join("")}</div>`;
    }
    return `<div class="track" aria-hidden="true"><div style="width:${Math.round(done / total * 100)}%"></div></div>`;
  }
  function emptyState2() {
    return `<div class="empty">
<div class="ghost" aria-hidden="true"><div><i></i><b></b></div><div class="u-dim"><i></i><b></b></div><div class="u-faint"><i></i><b></b></div></div>
<div class="empty-text"><h2>Noch keine Gewohnheit</h2><p>Leg die erste an. Ein Name genügt, alles Weitere kannst du später ändern.</p></div>
<button class="primary" data-action="new">Erste Gewohnheit anlegen</button>
</div>`;
  }
  function list(app2) {
    const { open, done, total } = todayList(app2.data, app2.ui.day);
    if (!total) {
      return `<p class="hint u-pad-m">An diesem Tag steht nichts an.</p>
<button class="textbtn" data-action="new">${icon.plus()}Neue Gewohnheit</button>`;
    }
    const many = total > MANY;
    const folded = many && !app2.ui.showDone;
    const doneBlock = !done.length ? "" : folded ? `<div class="card"><button class="fold" data-action="fold" aria-expanded="false"><span class="fold-left"><span class="dot-done">${icon.check(14)}</span>${done.length} erledigt</span><span class="fold-right">Anzeigen${icon.down()}</span></button></div>` : `<h2 class="label">Erledigt${many ? ` · ${done.length}` : ""}</h2><div class="card">${done.map((h) => row(app2, h)).join("")}${many ? `<button class="fold" data-action="fold" aria-expanded="true"><span class="fold-left">Erledigte einklappen</span><span class="fold-right">${icon.up()}</span></button>` : ""}</div>`;
    return `<div class="stack${many ? " dense" : ""}">
${open.length ? `<h2 class="label">Offen${many ? ` · ${open.length}` : ""}</h2><div class="card">${open.map((h) => row(app2, h)).join("")}</div>` : ""}
${doneBlock}
</div>
<button class="textbtn" data-action="new">${icon.plus()}Neue Gewohnheit</button>`;
  }
  function pickButton(app2, d, label, extra = "") {
    const s = dayStatus(app2.data, d);
    const cls = `${d === app2.ui.day ? " sel" : ""}${d === app2.today ? " now" : ""}${s.complete ? " full" : ""}`;
    const state = s.due ? `${s.done} von ${s.due} erledigt` : "nichts Tägliches fällig";
    return `<button class="pick${cls}${extra}" data-action="pick-day" data-day="${d}" aria-pressed="${d === app2.ui.day}" aria-label="${longDate(d)}${d === app2.today ? ", heute" : ""}: ${state}">${label}<i aria-hidden="true"></i></button>`;
  }
  function picker(app2) {
    const { ui } = app2;
    const week = ui.pickMode === "woche";
    const body = week ? `<div class="grid7">${weekDays(ui.day).map((d, i) => pickButton(app2, d, `<span>${WD_SHORT[i]}</span><b>${dayOfMonth(d)}</b>`)).join("")}</div>` : `<div class="grid7">${WD_SHORT.map((w) => `<span class="wd">${w}</span>`).join("")}</div>
<div class="grid7">${monthGrid(ui.pickMonth).map((d) => d ? pickButton(app2, d, `<b>${dayOfMonth(d)}</b>`, " small") : "<div></div>").join("")}</div>`;
    const title = week ? monthLabel(ui.day) : monthLabel(ui.pickMonth);
    return `<div class="picker">
<div class="picker-top">
<button class="iconbtn" data-action="pick-prev" aria-label="${week ? "Vorige Woche" : "Voriger Monat"}">${icon.left()}</button>
<p class="num">${title}</p>
<button class="iconbtn" data-action="pick-next" aria-label="${week ? "Nächste Woche" : "Nächster Monat"}">${icon.right(20)}</button>
</div>
${body}
<div class="picker-foot">
<div class="seg small"><button data-action="pick-mode" data-mode="woche" aria-pressed="${week}">Woche</button><button data-action="pick-mode" data-mode="monat" aria-pressed="${!week}">Monat</button></div>
${ui.day === app2.today ? "" : '<button class="textbtn u-low" data-action="pick-today">Zu heute</button>'}
</div>
</div>`;
  }
  function matrix(app2) {
    const { data: data2, today: today2 } = app2;
    const days = monthDays(app2.ui.day);
    const habits = data2.habits.filter((h) => !h.paused);
    const head = days.map((d) => `<div class="mhead${d === today2 ? " today" : ""}"><span>${WD_SHORT[weekday(d)][0]}</span><b>${dayOfMonth(d)}</b></div>`).join("");
    const rows = habits.map((h) => {
      const entries = entriesOf(data2, h.id);
      const cells = days.map((d) => {
        const s = cellState(h, entries, d, today2);
        return `<span class="mcell ${s}" title="${dayOfMonth(d)}.: ${CELL_LABEL[s]}"></span>`;
      }).join("");
      return `<div class="mrow"><p>${esc(h.name)}</p>${cells}</div>`;
    }).join("");
    const full = days.map((d) => `<span>${d <= today2 && dayStatus(data2, d).complete ? icon.check(14) : ""}</span>`).join("");
    const count = days.filter((d) => d <= today2 && dayStatus(data2, d).complete).length;
    return `<section class="wide" aria-label="Monatsraster">
<h2>${monthLabel(app2.ui.day)}</h2>
<div class="matrix-scroll"><div class="matrix" style="--days:${days.length}">
<div class="mrow"><span></span>${head}</div>
${rows}
<div class="mrow mfoot"><p>Tag komplett</p>${full}</div>
</div></div>
<p class="hint">${count === 1 ? "1 kompletter Tag" : `${count} komplette Tage`} im ${monthName(app2.ui.day)}. Abgehakt wird links, das Raster zeigt den Monat.</p>
</section>`;
  }
  function heute(app2) {
    const { data: data2, today: today2 } = app2;
    const day = app2.ui.day;
    const isToday = day === today2;
    const title = isToday ? "Heute" : WD_LONG[weekday(day)];
    const sub = isToday ? longDate(day) : `${dayOfMonth(day)}. ${monthLabel(day)}${day < today2 ? " · vergangen" : " · kommt noch"}`;
    if (!data2.habits.length) {
      return `<div class="view"><header class="head"><p class="date">${longDate(today2)}</p><h1>Heute</h1></header><div class="body">${emptyState2()}</div></div>`;
    }
    const { done, total } = todayList(data2, day);
    return `<div class="view split">
<div class="pane">
<header class="head">
<p class="date">${sub}</p>
<div class="head-row"><h1>${title}</h1>${total ? `<p class="count">${done.length} von ${total} erledigt</p>` : ""}</div>
${total ? progress(done.length, total) : ""}
</header>
<div class="body">${picker(app2)}${list(app2)}</div>
</div>
${matrix(app2)}
</div>`;
  }

  // src/ui/install.js
  var ACCENT = "#1D6B5F";
  function drawIcon(size = 256) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext("2d");
    const r = size * 0.22;
    c.fillStyle = ACCENT;
    c.beginPath();
    c.roundRect(0, 0, size, size, r);
    c.fill();
    c.strokeStyle = "#FFFFFF";
    c.lineWidth = size * 0.09;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(size * 0.28, size * 0.53);
    c.lineTo(size * 0.44, size * 0.68);
    c.lineTo(size * 0.73, size * 0.36);
    c.stroke();
    return canvas.toDataURL("image/png");
  }
  function createInstall(onChange) {
    let state = "none";
    let claudeInstall = null;
    let browserPrompt = null;
    const set = (next) => {
      if (state !== next) {
        state = next;
        onChange();
      }
    };
    async function start() {
      if (window.matchMedia?.("(display-mode: standalone)").matches) set("standalone");
      window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        browserPrompt = event;
        set("available");
      });
      window.addEventListener("appinstalled", () => {
        browserPrompt = null;
        set("installed");
      });
      try {
        const desktop = await globalThis.claude?.use?.("desktop");
        desktop?.app?.dock?.setIcon(drawIcon()).catch(() => {
        });
        claudeInstall = desktop?.install ?? null;
        const s = await claudeInstall?.state();
        if (s === "available" || s === "installed") set(s);
      } catch {
      }
    }
    async function request() {
      try {
        if (browserPrompt) {
          const prompt = browserPrompt;
          browserPrompt = null;
          await prompt.prompt();
          const choice = await prompt.userChoice;
          set(choice.outcome === "accepted" ? "installed" : "none");
        } else if (claudeInstall) {
          const result = state === "installed" && claudeInstall.open ? await claudeInstall.open() : await claudeInstall.request();
          if (result === "installed") set("installed");
        }
      } catch {
      }
    }
    return { start, request, status: () => state };
  }

  // src/ui/sheets.js
  function draftFrom(habit) {
    if (!habit) return { name: "", type: "check", target: "", unit: "", kind: "daily", days: [0, 1, 2, 3, 4], times: 3, choiceOn: false, choiceLabel: "", choiceOptions: [], choiceNew: "" };
    const s = habit.schedule;
    return {
      name: habit.name,
      type: habit.type,
      target: habit.type === "amount" ? formatNumber(habit.target) : "",
      unit: habit.unit,
      kind: s.kind,
      days: s.kind === "weekdays" ? [...s.days] : [0, 1, 2, 3, 4],
      times: s.kind === "weekly" ? s.times : 3,
      choiceOn: Boolean(habit.choice),
      choiceLabel: habit.choice?.label ?? "",
      choiceOptions: [...habit.choice?.options ?? []],
      choiceNew: ""
    };
  }
  var err = (errors, key) => errors[key] ? `<p class="error" role="alert">${errors[key]}</p>` : "";
  var CARDIO_CHOICE = { label: "Art", options: ["Crosstrainer", "Laufband gehen", "Rudern", "Radfahren", "Cardio allgemein"] };
  function choiceSection(d, errors) {
    const toggle2 = `<button type="button" class="toggle" data-action="draft-choice" aria-pressed="${d.choiceOn}"><i aria-hidden="true"></i>Beim Eintragen eine Auswahl abfragen</button>`;
    if (!d.choiceOn) return `<div class="field"><span class="flabel">Auswahl beim Eintragen</span>${toggle2}<p class="hint u-inset">Zum Beispiel die Art des Ausdauertrainings oder die Mahlzeit.</p></div>`;
    const rows = d.choiceOptions.map((o, i) => `<div class="optrow"><span>${esc(o)}</span><button type="button" class="iconbtn" data-action="draft-choice-drop" data-i="${i}" aria-label="${esc(o)} entfernen">${icon.trash()}</button></div>`).join("");
    const full = d.choiceOptions.length >= CHOICE_MAX_OPTIONS;
    return `<div class="field"><span class="flabel">Auswahl beim Eintragen</span>${toggle2}</div>
<div class="field"><label for="f-choice-label">Bezeichnung der Auswahl</label><input class="input" id="f-choice-label" data-field="choiceLabel" maxlength="40" autocomplete="off" value="${esc(d.choiceLabel)}" placeholder="Art"></div>
<div class="field"><span class="flabel">Einträge der Liste</span>
${rows ? `<div class="card">${rows}</div>` : ""}
${full ? "" : `<div class="addrow"><label class="sr" for="f-choice-new">Neuer Eintrag</label><input class="input" id="f-choice-new" data-field="choiceNew" maxlength="40" autocomplete="off" value="${esc(d.choiceNew)}" placeholder="Neuer Eintrag"><button type="button" class="secondary" data-action="draft-choice-add">Hinzufügen</button></div>`}
${err(errors, "choice")}
<p class="hint u-inset">Entfernst du einen Eintrag, bleiben alte Einträge damit erhalten.</p></div>`;
  }
  function choiceField(habit, sheet) {
    if (!habit.choice) return "";
    const { label, options } = habit.choice;
    const all = sheet.choice && !options.includes(sheet.choice) ? [...options, sheet.choice] : options;
    const opts = all.map((o) => `<option value="${esc(o)}"${o === sheet.choice ? " selected" : ""}>${esc(o)}</option>`).join("");
    const adding = !sheet.choiceAdding ? "" : `<div class="addrow"><label class="sr" for="f-choice-new">Eigener Eintrag</label><input class="input" id="f-choice-new" data-field="choiceNew" maxlength="40" autocomplete="off" value="${esc(sheet.choiceNew ?? "")}" placeholder="Eigener Eintrag"><button type="button" class="secondary" data-action="choice-add">Hinzufügen</button></div>
<p class="hint u-inset">Der Eintrag steht danach immer in dieser Liste.</p>`;
    return `<div class="field"><label for="f-choice">${esc(label)}</label>
<select class="input" id="f-choice" data-change="entry-choice"><option value=""${sheet.choice ? "" : " selected"}>Keine Angabe</option>${opts}${options.length < CHOICE_MAX_OPTIONS ? '<option value="__neu__">Eigenen Eintrag hinzufügen …</option>' : ""}</select>${adding}</div>`;
  }
  var CHOICE_NEW = "__neu__";
  function habitForm(app2, sheet) {
    const { draft: d, errors } = sheet;
    const editing = Boolean(sheet.editId);
    const habit = editing ? getHabit(app2.data, sheet.editId) : null;
    const radio = (kind, label) => `<button type="button" class="radio" data-action="draft-kind" data-kind="${kind}" aria-pressed="${d.kind === kind}">${label}</button>`;
    const days = d.kind !== "weekdays" ? "" : `<div class="sub"><div class="days">${WD_SHORT.map((w, i) => `<button type="button" data-action="draft-day" data-day="${i}" aria-pressed="${d.days.includes(i)}">${w}</button>`).join("")}</div></div>`;
    const times = d.kind !== "weekly" ? "" : `<div class="sub"><div class="stepper">
<button type="button" data-action="draft-times" data-step="-1" aria-label="Seltener"${d.times <= 1 ? " disabled" : ""}>${icon.minus()}</button>
<p><b>${d.times}×</b> pro Woche</p>
<button type="button" data-action="draft-times" data-step="1" aria-label="Öfter"${d.times >= 7 ? " disabled" : ""}>${icon.plus()}</button></div></div>`;
    const amount = d.type !== "amount" ? "" : `<div><div class="pair">
<div class="field"><label for="f-target">Ziel pro Tag</label><input class="input" id="f-target" data-field="target" inputmode="decimal" autocomplete="off" value="${esc(d.target)}"></div>
<div class="field"><label for="f-unit">Einheit</label><input class="input" id="f-unit" data-field="unit" autocomplete="off" maxlength="20" value="${esc(d.unit)}" placeholder="Minuten"></div>
</div>${err(errors, "target")}${err(errors, "unit")}</div>`;
    const actions2 = !editing ? "" : sheet.confirmDelete ? `<div class="confirm"><p>„${esc(habit.name)}“ mit allen Einträgen löschen? Das lässt sich nicht zurücknehmen.</p>
<button type="button" class="secondary danger" data-action="delete-yes">Endgültig löschen</button>
<button type="button" class="secondary" data-action="delete-no">Doch nicht</button></div>` : `<div class="card">
<button type="button" class="action" data-action="pause"><b>${habit.paused ? "Fortsetzen" : "Pausieren"}</b><span>${habit.paused ? "Erscheint wieder in Heute." : "Nicht mehr in Heute, der Verlauf bleibt."}</span></button>
<button type="button" class="action" data-action="delete-ask"><b class="danger">Löschen</b><span>Mit allen Einträgen, nach Rückfrage.</span></button></div>`;
    return `<div class="layer" data-action="backdrop"><form class="page" data-form="habit" role="dialog" aria-modal="true" aria-labelledby="form-title" novalidate>
<div class="page-top"><button type="button" data-action="close">Abbrechen</button></div>
<div class="page-title"><h1 class="title" id="form-title">${editing ? "Bearbeiten" : "Neue Gewohnheit"}</h1></div>
<div class="page-body">
<div class="field"><label for="f-name">Name</label><input class="input" id="f-name" data-field="name" autocomplete="off" maxlength="80" value="${esc(d.name)}" placeholder="z. B. 30 min lesen">${err(errors, "name")}</div>
<div class="field"><span class="flabel">Art</span><div class="seg"><button type="button" data-action="draft-type" data-type="check" aria-pressed="${d.type === "check"}">Abhaken</button><button type="button" data-action="draft-type" data-type="amount" aria-pressed="${d.type === "amount"}">Menge</button></div></div>
${amount}
<div class="field"><span class="flabel">Rhythmus</span><div class="card">${radio("daily", "Täglich")}${radio("weekdays", "An bestimmten Wochentagen")}${days}${radio("weekly", "Mehrmals pro Woche")}${times}</div>${err(errors, "schedule")}</div>
${choiceSection(d, errors)}
${actions2}
</div>
<div class="page-foot"><button type="submit" class="primary">${editing ? "Speichern" : "Gewohnheit anlegen"}</button></div>
</form></div>`;
  }
  function amountSheet(app2, sheet) {
    const habit = getHabit(app2.data, sheet.habitId);
    if (!habit) return "";
    const target = targetOn(habit, sheet.day);
    const [small, big] = quickSteps(target);
    const when = sheet.day === app2.today ? `Heute, ${shortDate(sheet.day)}` : shortDate(sheet.day);
    return `<div class="layer" data-action="backdrop"><form class="sheet" data-form="amount" role="dialog" aria-modal="true" aria-labelledby="amount-title" novalidate>
<div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="amount-title">${esc(habit.name)}</h1><p class="date">${when}</p></div>
<div class="field"><label for="f-amount">Stand</label>
<div class="bigfield"><input id="f-amount" data-field="amount" inputmode="decimal" autocomplete="off" value="${esc(sheet.text)}"><p>von ${fmt(target)} ${esc(habit.unit)}</p></div>
${sheet.error ? `<p class="error" role="alert">${sheet.error}</p>` : ""}</div>
<div class="chips"><button type="button" data-action="amount-add" data-step="${small}">+ ${fmt(small)}</button><button type="button" data-action="amount-add" data-step="${big}">+ ${fmt(big)}</button><button type="button" data-action="amount-goal">Ziel erreicht</button></div>
${choiceField(habit, sheet)}
<div class="field"><label for="f-anote">Notiz, wenn du magst</label><input class="input" id="f-anote" data-field="note" maxlength="500" autocomplete="off" value="${esc(sheet.note)}"></div>
<button type="submit" class="primary">Speichern</button>
<button type="button" class="secondary" data-action="close">Abbrechen</button>
</form></div>`;
  }
  function noteSheet(app2, sheet) {
    const habit = getHabit(app2.data, sheet.habitId);
    if (!habit) return "";
    const when = sheet.day === app2.today ? `Heute, ${shortDate(sheet.day)}` : shortDate(sheet.day);
    return `<div class="layer" data-action="backdrop"><form class="sheet" data-form="note" role="dialog" aria-modal="true" aria-labelledby="note-title" novalidate>
<div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="note-title">${esc(habit.name)}</h1><p class="date">${when} · erledigt</p></div>
<div class="field"><label for="f-note">Notiz</label>
<textarea class="input" id="f-note" data-field="note" maxlength="500" placeholder="Wie lief es?">${esc(sheet.text)}</textarea>
<p class="hint u-inset">Die Notiz steht später in der Gewohnheit unter „Notizen“.</p></div>
${choiceField(habit, sheet)}
<button type="submit" class="primary">${habit.choice ? "Speichern" : "Notiz speichern"}</button>
${sheet.had ? '<button type="button" class="secondary danger" data-action="note-delete">Notiz löschen</button>' : ""}
<button type="button" class="secondary" data-action="close">Abbrechen</button>
</form></div>`;
  }
  function sprintDraft(habit, today2) {
    return { len: "14", startMode: "heute", date: today2, target: habit.type === "amount" ? formatNumber(habit.target) : "", kind: "daily", days: [0, 1, 2, 3, 4], times: 3 };
  }
  function sprintStart(draft, today2) {
    if (draft.startMode === "morgen") return addDays(today2, 1);
    if (draft.startMode === "datum") return draft.date;
    return today2;
  }
  function sprintScheduleOf(draft) {
    if (draft.kind === "weekdays") return { kind: "weekdays", days: draft.days };
    if (draft.kind === "weekly") return { kind: "weekly", times: draft.times };
    return draft.kind === "same" ? null : { kind: "daily" };
  }
  function sprintForm(app2, sheet) {
    const habit = getHabit(app2.data, sheet.habitId);
    if (!habit) return "";
    const { draft: d, errors } = sheet;
    const days = Number(d.len);
    const start = sprintStart(d, app2.today);
    const valid = Number.isInteger(days) && days >= 1 && days <= 365 && /^\d{4}-\d{2}-\d{2}$/.test(start);
    const end = valid ? addDays(start, days - 1) : null;
    const amount = habit.type === "amount";
    const sc = sprintScheduleOf(d);
    const rhythm = !sc ? scheduleLabel(habit) : sc.kind === "daily" ? "jeden Tag" : sc.kind === "weekdays" && !sc.days.length ? "an noch keinem Tag" : scheduleText(sc);
    const what = `${rhythm}${amount ? `, ${esc(d.target)} ${esc(habit.unit)}` : ""}`;
    const radio = (kind, label) => `<button type="button" class="radio" data-action="draft-kind" data-kind="${kind}" aria-pressed="${d.kind === kind}">${label}</button>`;
    const dayCells = d.kind !== "weekdays" ? "" : `<div class="sub"><div class="days">${WD_SHORT.map((w, i) => `<button type="button" data-action="draft-day" data-day="${i}" aria-pressed="${d.days.includes(i)}">${w}</button>`).join("")}</div></div>`;
    const times = d.kind !== "weekly" ? "" : `<div class="sub"><div class="stepper">
<button type="button" data-action="draft-times" data-step="-1" aria-label="Seltener"${d.times <= 1 ? " disabled" : ""}>${icon.minus()}</button>
<p><b>${d.times}×</b> pro Woche</p>
<button type="button" data-action="draft-times" data-step="1" aria-label="Öfter"${d.times >= 7 ? " disabled" : ""}>${icon.plus()}</button></div></div>`;
    const chip = (n) => `<button type="button" data-action="sprint-days" data-days="${n}" aria-pressed="${d.len === String(n)}">${n} Tage</button>`;
    const mode = (m, label) => `<button type="button" data-action="sprint-mode" data-mode="${m}" aria-pressed="${d.startMode === m}">${label}</button>`;
    return `<div class="layer" data-action="backdrop"><form class="page" data-form="sprint" role="dialog" aria-modal="true" aria-labelledby="sprint-title" novalidate>
<div class="page-top"><button type="button" data-action="close">Abbrechen</button></div>
<div class="page-title"><h1 class="title" id="sprint-title">Sprint planen</h1><p class="date u-plain">für ${esc(habit.name)} · sonst ${scheduleLabel(habit)}</p></div>
<div class="page-body">
<div class="field"><label for="f-days">Dauer</label>
<div class="chips four">${[7, 14, 21, 30].map(chip).join("")}</div>
<div class="inline"><input id="f-days" data-field="len" inputmode="numeric" autocomplete="off" value="${esc(d.len)}"><p>Tage</p></div>${err(errors, "days")}</div>
<div class="field"><span class="flabel">Start</span><div class="seg">${mode("heute", "Heute")}${mode("morgen", "Morgen")}${mode("datum", "Datum")}</div>
${d.startMode === "datum" ? `<input class="input" type="date" aria-label="Startdatum" data-field="date" min="${app2.today}" value="${esc(d.date)}">` : ""}${err(errors, "start")}</div>
${amount ? `<div class="field"><label for="f-starget">Ziel im Sprint</label><div class="inline"><input id="f-starget" data-field="target" inputmode="decimal" autocomplete="off" value="${esc(d.target)}"><p>${esc(habit.unit)} · sonst ${fmt(habit.target)}</p></div>${err(errors, "target")}</div>` : ""}
<div class="field"><span class="flabel">Rhythmus im Sprint</span><div class="card">${radio("daily", "Jeden Tag")}${radio("weekdays", "An bestimmten Wochentagen")}${dayCells}${radio("weekly", "Mehrmals pro Woche")}${times}${radio("same", `Wie sonst, ${scheduleLabel(habit)}`)}</div>${err(errors, "schedule")}</div>
${end ? `<div class="summary"><b>${shortDate(start)} bis ${shortDate(end)}</b><span>${days} ${days === 1 ? "Tag" : "Tage"} lang ${what}. Danach gilt wieder ${scheduleLabel(habit)}.</span></div>` : ""}
</div>
<div class="page-foot"><button type="submit" class="primary">Sprint starten</button></div>
</form></div>`;
  }

  // src/ui/start.js
  function startView() {
    return `<div class="shell"><main><div class="view start">
<header class="head u-head-top"><h1>Willkommen</h1><p class="date">Womit möchtest du beginnen?</p></header>
<div class="body u-gap-l">
<div class="stack">
<button class="primary" data-action="start-examples">Mit Beispielen beginnen</button>
<p class="hint u-inset">Legt die Gewohnheit „Krafttraining“ und zwei Trainingspläne für Kurzhanteln an. Du kannst alles ändern oder löschen.</p></div>
<div class="stack">
<button class="secondary" data-action="start-empty">Leer beginnen</button>
<p class="hint u-inset">Du legst deine Gewohnheiten und Pläne selbst an.</p></div>
<div class="stack">
<label class="secondary filebtn"><input class="sr" type="file" accept=".csv,text/csv,text/plain" data-change="restore-file">Aus Sicherung wiederherstellen</label>
<p class="hint u-inset">Für ein neues Gerät: Wähle eine Datei, die du in dieser App exportiert hast.</p></div>
<p class="hint u-inset">Deine Daten bleiben auf diesem Gerät.</p>
</div></div></main></div>`;
  }

  // src/ui/garmin-api.js
  var GARMIN_BASE = "https://personal.connectapi.garmin.com";
  var TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
  var REFRESH_EARLY_MS = 36e5;
  var GarminError = class extends Error {
    constructor(kind, status = 0) {
      super(`Garmin: ${kind}`);
      this.kind = kind;
      this.status = status;
    }
  };
  async function call(fetcher, base, path, options) {
    let response;
    try {
      response = await fetcher(base + path, { ...options, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
    } catch {
      throw new GarminError("blocked");
    }
    if (response.status === 401 || response.status === 403) throw new GarminError("key", response.status);
    if (response.status === 429) throw new GarminError("limit", 429);
    if (!response.ok) throw new GarminError("server", response.status);
    return response;
  }
  function expiry(token, now) {
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (payload.exp > 0) return payload.exp * 1e3;
    } catch {
    }
    return now + 20 * 36e5;
  }
  async function requestToken(key, base = GARMIN_BASE, fetcher = fetch, now = Date.now()) {
    const response = await call(fetcher, base, TOKEN_PATH, { method: "POST", headers: { Accept: "*/*", Authorization: `ApiKey ${key}` } });
    const token = (await response.text()).trim();
    if (!token) throw new GarminError("server", response.status);
    return { token, exp: expiry(token, now) };
  }
  var tokenFresh = (cached, now = Date.now()) => Boolean(cached?.token) && cached.exp - now > REFRESH_EARLY_MS;
  async function read(base, path, token, fetcher) {
    const response = await call(fetcher, base, path, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } });
    try {
      return await response.json();
    } catch {
      throw new GarminError("server", response.status);
    }
  }
  var PAGE = 100;
  var MAX_PAGES = 5;
  var STEP_DAYS = 28;
  async function allActivities(base, token, start, end, fetcher) {
    const all = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const query = new URLSearchParams({ start: String(page * PAGE), limit: String(PAGE), startDate: start, endDate: end });
      const list3 = await read(base, `/activitylist-service/activities/search/activities?${query}`, token, fetcher);
      if (!Array.isArray(list3)) break;
      all.push(...list3);
      if (list3.length < PAGE) break;
    }
    return all;
  }
  function dayWindows(start, end, size, shift) {
    const windows = [];
    for (let from = start; from <= end; from = shift(from, size)) {
      const to = shift(from, size - 1);
      windows.push([from, to < end ? to : end]);
    }
    return windows;
  }
  async function fetchRange(token, start, end, shift, base = GARMIN_BASE, fetcher = fetch) {
    const [activities, ...steps] = await Promise.all([
      allActivities(base, token, start, end, fetcher),
      ...dayWindows(start, end, STEP_DAYS, shift).map(([from, to]) => read(base, `/usersummary-service/stats/steps/daily/${from}/${to}`, token, fetcher))
    ]);
    return { activities, steps: steps.flatMap((list3) => Array.isArray(list3) ? list3 : []) };
  }
  async function fetchHeart(token, day, base = GARMIN_BASE, fetcher = fetch) {
    const data2 = await read(base, `/wellness-service/wellness/dailyHeartRate?${new URLSearchParams({ date: day })}`, token, fetcher);
    return Array.isArray(data2?.heartRateValues) ? data2.heartRateValues : [];
  }
  function cleanRelay(text) {
    const value = String(text ?? "").trim().replace(/\/+$/, "");
    if (!value) return "";
    return /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.workers\.dev$/i.test(value) ? value.toLowerCase() : null;
  }

  // src/ui/garmin-actions.js
  var STORE_KEY = "habit-tracker.garmin";
  var ACTIVITIES_KEY = "habit-tracker.garmin-aktivitaeten";
  var AUTO_EVERY_MS = 30 * 6e4;
  var DAYS_BACK = 61;
  var HEART_PER_SYNC = 12;
  var MESSAGES = {
    blocked: "Garmin ist von hier nicht erreichbar. Entweder fehlt die Verbindung zum Netz, oder Garmin lässt Abfragen aus dem Browser nicht zu.",
    key: "Garmin hat den Schlüssel abgelehnt. Prüfe, ob er vollständig ist und noch gilt.",
    limit: "Zu viele Abfragen bei Garmin. Versuch es in ein paar Minuten noch einmal.",
    server: "Garmin hat unerwartet geantwortet. Versuch es später noch einmal."
  };
  function readSaved(storage) {
    try {
      const saved = JSON.parse(storage?.getItem(STORE_KEY) ?? "null");
      return saved && typeof saved.key === "string" && saved.key ? saved : null;
    } catch {
      return null;
    }
  }
  function readActivities(storage) {
    try {
      return mergeActivities(JSON.parse(storage?.getItem(ACTIVITIES_KEY) ?? "[]"), []);
    } catch {
      return [];
    }
  }
  function createGarminController({ app: app2, apply: apply2, render: render2, showSnack: showSnack2, openSheet: openSheet2, renderSheet, storage, available }) {
    let saved = available ? readSaved(storage) : null;
    const status = { available, connected: Boolean(saved), busy: false, error: "", last: saved?.last ?? 0, preview: null, written: null, draft: "", show: false, shownKey: "", relay: saved?.relay ?? "", heartNote: "", activities: available ? readActivities(storage) : [] };
    app2.garmin = status;
    function persist() {
      try {
        if (saved) storage.setItem(STORE_KEY, JSON.stringify(saved));
        else storage.removeItem(STORE_KEY);
      } catch {
      }
    }
    function preview(data2) {
      const activities = data2.activities.filter((a) => a?.startTimeLocal).sort((a, b) => String(b.startTimeLocal).localeCompare(String(a.startTimeLocal))).slice(0, 5).map((a) => ({
        id: Number(a.activityId) || 0,
        day: String(a.startTimeLocal).slice(0, 10),
        name: String(a.activityName ?? a.activityType?.typeKey ?? "Aktivität").slice(0, 60),
        type: String(a.activityType?.typeKey ?? "").slice(0, 40),
        minutes: Math.round(Number(a.duration) / 60) || 0,
        kind: activityKind(a.activityType?.typeKey)
      }));
      const today2 = data2.steps.find((s) => s?.calendarDate === app2.today);
      return { activities, steps: Number(today2?.totalSteps) > 0 ? Math.round(today2.totalSteps) : null };
    }
    async function sync2(key, quiet = false, relay = saved?.relay ?? "") {
      if (status.busy) return;
      const first = Boolean(key);
      const useKey = key ?? saved?.key;
      if (!useKey) return;
      Object.assign(status, { busy: true, error: "" });
      render2();
      try {
        const base = relay || GARMIN_BASE;
        const fresh = saved?.key === useKey && tokenFresh(saved) ? saved : await requestToken(useKey, base);
        saved = { key: useKey, relay, token: fresh.token, exp: fresh.exp, last: saved?.last ?? 0 };
        const data2 = await fetchRange(saved.token, addDays(app2.today, -DAYS_BACK), app2.today, addDays, base);
        saved.last = Date.now();
        persist();
        status.activities = mergeActivities(status.activities, data2.activities.map(pickActivity).filter(Boolean));
        try {
          storage.setItem(ACTIVITIES_KEY, JSON.stringify(status.activities));
        } catch {
        }
        Object.assign(status, { connected: true, last: saved.last, preview: preview(data2), draft: "", show: false, shownKey: "" });
        if (first && !app2.data.habits.some((h) => h.garmin)) {
          apply2((state) => state.habits.reduce((s, h) => suggestSource(h) ? setGarminSource(s, h.id, suggestSource(h)) : s, state));
        }
        const need = daysNeedingHeart(app2.data, data2.activities, HEART_PER_SYNC);
        const heart = {};
        let heartFailed = 0;
        await Promise.all(need.map(async ({ day }) => {
          try {
            heart[day] = await fetchHeart(saved.token, day, base);
          } catch (error) {
            heartFailed = error?.status || 1;
          }
        }));
        status.heartNote = heartFailed === 404 && relay ? "Der Pulsverlauf braucht die neue Fassung der Zwischenstation." : heartFailed ? "Der Pulsverlauf konnte nicht für alle Tage geladen werden." : need.length === HEART_PER_SYNC ? "Weitere Pulsverläufe folgen beim nächsten Abgleich." : "";
        let written = 0;
        apply2((state) => {
          const result = importGarmin(ensureCardioChoice(state), { ...data2, heart });
          written = result.written;
          return result.state;
        });
        status.written = written;
        if (!quiet) showSnack2(written ? `Garmin abgeglichen · ${written} ${written === 1 ? "Tag" : "Tage"} eingetragen` : "Garmin abgeglichen · nichts Neues");
      } catch (error) {
        status.error = (MESSAGES[error?.kind] ?? MESSAGES.server) + (error?.status ? ` (Antwort ${error.status})` : "");
        if (saved && error?.kind === "key") {
          saved = { ...saved, token: "", exp: 0 };
          persist();
        }
      } finally {
        status.busy = false;
        render2();
      }
    }
    async function openActivity(id) {
      const activity = status.activities.find((a) => a.id === id);
      const day = activity?.startTimeLocal.slice(0, 10);
      const stored = activity ? app2.data.habits.map((h) => app2.data.entries[h.id]?.[day]?.hs).find((s) => s?.length >= 2) ?? null : null;
      const start = activity?.startTimeGMT ? Date.parse(`${activity.startTimeGMT.replace(" ", "T")}Z`) : NaN;
      const canLoad = Boolean(activity && saved && Number.isFinite(start));
      const sheet = { kind: "activity", id, series: stored, heart: canLoad ? "loading" : stored ? "" : "none" };
      openSheet2(sheet, '[data-action="close"]');
      if (!canLoad) return;
      try {
        const base = saved.relay || GARMIN_BASE;
        if (!tokenFresh(saved)) {
          saved = { ...saved, ...await requestToken(saved.key, base) };
          persist();
        }
        const window2 = { start, end: start + Math.round(activity.elapsedDuration ?? activity.duration ?? 0) * 1e3 };
        const series = heartSeries(await fetchHeart(saved.token, day, base), window2, 120);
        Object.assign(sheet, series.length >= 2 ? { series, heart: "" } : { heart: stored ? "" : "none" });
      } catch {
        sheet.heart = stored ? "" : "error";
      }
      if (app2.ui.sheet === sheet) renderSheet();
    }
    const actions2 = {
      "activity-open": (el) => openActivity(Number(el.dataset.id)),
      "garmin-connect": () => {
        const key = status.draft.replace(/\s+/g, "");
        if (key.length < 8) {
          status.error = "Trag den Schlüssel aus Garmin Connect ein.";
          render2();
          return;
        }
        const relay = cleanRelay(status.relay);
        if (relay === null) {
          status.error = "Die Adresse der Zwischenstation muss mit https:// beginnen und auf workers.dev enden.";
          render2();
          return;
        }
        sync2(key, false, relay);
      },
      "garmin-sync": () => sync2(),
      // Anzeigen oder verbergen: beim Eintragen der getippte, danach der hinterlegte Schlüssel.
      "garmin-show": () => {
        status.show = !status.show;
        status.shownKey = status.show && status.connected ? saved?.key ?? "" : "";
        render2();
      },
      "garmin-remove": () => {
        saved = null;
        persist();
        Object.assign(status, { connected: false, error: "", last: 0, preview: null, written: null, draft: "", show: false, shownKey: "", activities: [] });
        try {
          storage.removeItem(ACTIVITIES_KEY);
        } catch {
        }
        showSnack2("Schlüssel entfernt");
        render2();
      }
    };
    function onChange(event) {
      const el = event.target;
      if (el.dataset?.change !== "garmin-source") return false;
      apply2((state) => setGarminSource(state, el.dataset.id, el.value));
      if (el.value && status.connected) sync2(void 0, true);
      return true;
    }
    function onInput(event) {
      if (event.target.id === "garmin-relay") status.relay = event.target.value;
      else if (event.target.id === "garmin-key") status.draft = event.target.value;
      else return false;
      if (status.error) {
        status.error = "";
        document.getElementById("garmin-error")?.remove();
      }
      return true;
    }
    function auto() {
      if (status.connected && !status.busy && navigator.onLine !== false && Date.now() - status.last > AUTO_EVERY_MS) sync2(void 0, true);
    }
    return { actions: actions2, onChange, onInput, auto, sheets: { activity: activitySheet } };
  }

  // src/ui/sync.js
  function createSync({ getState, setState, onChange }) {
    let mode = globalThis.claude?.use ? "connecting" : "local";
    let collection = null;
    let ready = false;
    let pending = [];
    let slowTimer = null;
    const chains = /* @__PURE__ */ new Map();
    const setMode = (next) => {
      if (mode !== next) {
        mode = next;
        onChange();
      }
    };
    function write(id, job) {
      const run = (chains.get(id) ?? Promise.resolve()).then(job).catch((error) => {
        setMode(error?.code === "unavailable" || error?.code === "resource_exhausted" ? "slow" : "error");
      });
      chains.set(id, run);
    }
    function push(before, after) {
      const { sets, deletes } = diffDocs(stateToDocs(before), stateToDocs(after));
      for (const { id, data: data2 } of sets) write(id, () => collection.doc(id).set(data2));
      for (const id of deletes) write(id, () => collection.doc(id).delete());
    }
    function onSnapshot(snap) {
      if (snap.metadata.fromCache) return;
      clearTimeout(slowTimer);
      const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      const remote = docsToState(docs);
      if (!ready) {
        ready = true;
        const local = getState();
        const target = !docs.length && local.habits.length ? local : pending.reduce((s, op) => op(s), remote);
        pending = [];
        push(remote, target);
        setState(target);
        mode = "db";
        onChange();
        return;
      }
      if (snap.metadata.hasPendingWrites) return;
      setState(remote);
      mode = "db";
      onChange();
    }
    async function start() {
      if (mode === "local") return;
      try {
        const [db, user] = await Promise.all([globalThis.claude.use("db"), globalThis.claude.use("user")]);
        const id = await user?.id();
        if (!db || !id) return setMode("local");
        collection = db.collection(`data/users/${id}`);
        slowTimer = setTimeout(() => {
          if (!ready) setMode("slow");
        }, 1e4);
        collection.onSnapshot(onSnapshot, () => {
          clearTimeout(slowTimer);
          setMode(ready ? "error" : "local");
        });
      } catch {
        setMode("local");
      }
    }
    return {
      start,
      status: () => ({ mode }),
      // Von der App nach jeder Aenderung gerufen.
      changed(op, before, after) {
        if (ready) push(before, after);
        else if (mode !== "local") pending.push(op);
      }
    };
  }

  // src/core/cardio.js
  var CARDIO_ZONES = [
    { name: "Locker", talk: "Du kannst dich in ganzen Sätzen unterhalten.", use: "Der größte Teil deines Ausdauertrainings. Baut die Grundlage auf und lässt dich schnell erholen." },
    { name: "Zügig", talk: "Du kannst noch sprechen, aber nur in kurzen Sätzen.", use: "Ein- bis zweimal pro Woche für 15 bis 30 Minuten am Stück oder in längeren Abschnitten." },
    { name: "Hart", talk: "Mehr als ein paar Wörter gehen nicht.", use: "Kurze Intervalle mit Pausen, höchstens einmal pro Woche. Bringt viel, kostet aber Erholung." }
  ];
  var CARDIO_KINDS = [
    {
      id: "cardio-crosstrainer",
      name: "Crosstrainer",
      how: ["Stell dich aufrecht hin, der Blick geht nach vorn, die Hände greifen locker die beweglichen Griffe.", "Die Füße bleiben ganz auf den Trittflächen, die Fersen heben nicht ab.", "Arme und Beine arbeiten gegengleich in einer runden, gleichmäßigen Bewegung."],
      tips: ["Nicht auf die Griffe stützen und nicht nach vorn hängen: Das nimmt den Beinen die Arbeit ab.", "Lieber den Widerstand erhöhen als hektisch schneller treten.", "Schont die Gelenke und eignet sich gut für längere lockere Einheiten."]
    },
    {
      id: "cardio-laufband-gehen",
      name: "Laufband gehen",
      how: ["Geh aufrecht, die Arme schwingen locker mit.", "Setz die Ferse auf und roll über den ganzen Fuß ab.", "Stell die Steigung so ein, dass du zügig gehst, ohne dich festhalten zu müssen."],
      tips: ["Nicht am Griff festhalten: Das verfälscht die Belastung und die Haltung.", "Steigung macht Gehen fordernd, ohne dass du laufen musst. 5 bis 10 Prozent reichen meist.", "Gut an Tagen nach dem Beintraining und für die tägliche Schrittzahl."]
    },
    {
      id: "cardio-rudern",
      name: "Rudern",
      how: ["Beginn vorn: Schienbeine senkrecht, Arme gestreckt, Rücken gerade.", "Der Zug läuft in dieser Reihenfolge: erst die Beine strecken, dann den Oberkörper leicht zurücklehnen, zuletzt die Arme zur unteren Brust ziehen.", "Zurück in umgekehrter Reihenfolge: Arme, Oberkörper, Beine. Der Rückweg dauert etwa doppelt so lang wie der Zug."],
      tips: ["Die Kraft kommt aus den Beinen, nicht aus den Armen.", "Niedrige Schlagzahl mit kräftigem Zug ist besser als viele hastige Schläge. 20 bis 26 Schläge pro Minute sind ein guter Bereich.", "Der Rücken bleibt die ganze Zeit gerade, auch vorn."]
    },
    {
      id: "cardio-radfahren",
      name: "Radfahren",
      how: ["Stell den Sattel so ein, dass das Knie am tiefsten Punkt noch leicht gebeugt ist.", "Tritt rund und gleichmäßig, der Oberkörper bleibt ruhig.", "Wähl den Widerstand so, dass du eine flüssige Trittfrequenz halten kannst."],
      tips: ["Ein zu tiefer Sattel belastet die Knie, ein zu hoher lässt die Hüfte wippen.", "80 bis 95 Umdrehungen pro Minute sind für die meisten angenehm.", "Sehr gelenkschonend und gut dosierbar, auch für Intervalle."]
    },
    {
      id: "cardio-allgemein",
      name: "Cardio allgemein",
      how: ["Alles, was den Puls für längere Zeit erhöht, zählt: zügiges Gehen draußen, Treppen, Schwimmen, Seilspringen, ein Spiel mit den Kindern.", "Fang locker an und steigere dich in den ersten fünf Minuten.", "Halte die Belastung so, dass du die geplante Zeit durchhältst."],
      tips: ["Abwechslung hält dich dabei und verteilt die Belastung.", "Für die Gesundheit zählt die Summe über die Woche mehr als die einzelne Einheit.", "Trag in der Notiz ein, was du gemacht hast, dann siehst du später, was dir liegt."]
    }
  ];
  var CARDIO_SESSIONS = [
    { name: "Lockere Grundlage", minutes: "30 bis 60", steps: ["5 Minuten ganz locker beginnen.", "Im lockeren Bereich bleiben: Unterhalten muss möglich sein.", "Die letzten Minuten ausrollen."] },
    { name: "Intervalle", minutes: "25 bis 30", steps: ["10 Minuten locker aufwärmen.", "5 bis 6 Mal: 2 Minuten hart, danach 2 Minuten ganz locker.", "5 Minuten locker auslaufen."] },
    { name: "Kurz und zügig", minutes: "20", steps: ["5 Minuten locker aufwärmen.", "12 Minuten zügig am Stück.", "3 Minuten locker ausrollen."] }
  ];
  var CARDIO_PROGRESS = [
    "Steigere zuerst die Dauer der lockeren Einheiten, etwa fünf Minuten mehr pro Woche.",
    "Dann die Häufigkeit: lieber eine vierte Einheit als drei immer längere.",
    "Zuletzt die Intensität: Erst wenn die Grundlage steht, kommen zügige und harte Abschnitte dazu.",
    "Nach drei Wochen Steigerung eine leichtere Woche einlegen."
  ];
  var CARDIO_WITH_STRENGTH = [
    "Am selben Tag: erst Krafttraining, danach Ausdauer. Müde Beine machen schwere Übungen unsicher.",
    "Harte Intervalle nicht auf den Tag vor oder nach einem schweren Beintraining legen.",
    "Lockeres Ausdauertraining an trainingsfreien Tagen hilft der Erholung, statt sie zu stören.",
    "Bei vier Ausdauer- und zwei Krafteinheiten pro Woche: höchstens eine der Ausdauereinheiten hart."
  ];

  // src/core/images.js
  var IMAGE_IDS = ["arnold-press", "ausfallschritte", "bankdruecken", "bizeps-curls", "bulgarian-split-squats", "cardio-crosstrainer", "cardio-laufband-gehen", "cardio-radfahren", "cardio-rudern", "crunch-gewicht", "crunches", "curls-liegend", "enges-bankdruecken", "farmers-walk", "fliegende", "frontheben", "goblet-squats", "hammer-curls", "hip-thrust", "kickbacks", "kniebeugen-koerpergewicht", "kniebeugen-kurzhanteln", "konzentrations-curls", "liegestuetze", "reverse-flys", "rudern-einarmig", "rudern-schraegbank", "rudern-vorgebeugt", "rumaenisches-kreuzheben", "russian-twist", "schraegbank-curls", "schraegbank-fliegende", "schraegbankdruecken", "schulterdruecken", "seitbeugen", "seitheben", "shrugs", "split-squats", "step-ups", "stirndruecken", "trizeps-ueber-kopf", "ueberzuege", "wadenheben"];
  var IMAGE_SIZE = { width: 484, height: 160 };
  var IMAGE_NOTES = {
    "hip-thrust": "Das Bild zeigt die Übung mit Langhantel. Mit einer Kurzhantel auf der Hüfte ist die Bewegung dieselbe.",
    "farmers-walk": "Das Bild zeigt Tragegriffe. Mit zwei Kurzhanteln geht es genauso.",
    "russian-twist": "Das Bild zeigt eine Hantelscheibe statt einer Kurzhantel.",
    "crunch-gewicht": "Das Bild zeigt eine Variante mit angehobenen Beinen und gestreckten Armen.",
    "reverse-flys": "Das Bild zeigt die Variante im Sitzen.",
    "ueberzuege": "Das Bild zeigt die Variante quer über der Bank.",
    "split-squats": "Das Bild zeigt die Übung ohne Hanteln.",
    "wadenheben": "Das Bild zeigt beide Beine auf einem flachen Brett. Auf einer Stufe wird der Weg größer."
  };
  var known = new Set(IMAGE_IDS);
  var imagePath = (id) => known.has(id) ? `img/${id}.webp` : null;

  // src/ui/ausdauer.js
  var list2 = (title, items, ordered = false) => `<section class="know"><h2 class="label">${title}</h2><${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}></section>`;
  var searchUrl = (name) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} richtige Technik Ausdauertraining`)}`;
  function cardioOverview() {
    const zones = CARDIO_ZONES.map((z) => `<div class="zone"><b>${esc(z.name)}</b><p>${esc(z.talk)}</p><p class="hint">${esc(z.use)}</p></div>`).join("");
    const kinds = CARDIO_KINDS.map((k) => `<button class="exrow" data-action="cardio-info" data-id="${k.id}"><span><b>${esc(k.name)}</b></span>${icon.right()}</button>`).join("");
    const sessions = CARDIO_SESSIONS.map((s) => `<div class="zone"><b>${esc(s.name)} <small>${esc(s.minutes)} Minuten</small></b><ol>${s.steps.map((t) => `<li>${esc(t)}</li>`).join("")}</ol></div>`).join("");
    return `<section class="know"><h2 class="label">Wie hart ist richtig?</h2><div class="card zones">${zones}</div>
<p class="hint u-inset">Der Sprechtest reicht als Maß. Eine Pulsuhr hilft, ist aber nicht nötig.</p></section>
<section class="know"><h2 class="label">Die Arten</h2><div class="card">${kinds}</div></section>
<section class="know"><h2 class="label">Einheiten zum Nachmachen</h2><div class="card zones">${sessions}</div></section>
${list2("Steigern", CARDIO_PROGRESS, true)}
${list2("Zusammen mit Krafttraining", CARDIO_WITH_STRENGTH)}
<p class="hint">Allgemeine Trainingshinweise, keine medizinische Beratung. Bilder: free-exercise-db (gemeinfrei).</p>`;
  }
  function cardioPage(app2, sheet) {
    const k = CARDIO_KINDS.find((kind) => kind.id === sheet.id);
    if (!k) return "";
    const src = imagePath(k.id);
    const figure2 = !src ? "" : `<figure class="know-img"><img src="${src}" width="${IMAGE_SIZE.width}" height="${IMAGE_SIZE.height}" loading="lazy" decoding="async" alt="${esc(k.name)}"><figcaption class="hint">Zwei Momente der Bewegung.</figcaption></figure>`;
    return `<div class="layer" data-action="backdrop"><div class="page" role="dialog" aria-modal="true" aria-labelledby="cardio-title">
<div class="page-top"><button type="button" data-action="library">Zurück</button></div>
<div class="page-title"><h1 class="title" id="cardio-title">${esc(k.name)}</h1></div>
<div class="page-body end">
<div class="know-video"><a class="primary" href="${searchUrl(k.name)}" target="_blank" rel="noopener">Auf YouTube suchen ↗</a><p class="hint">Für die Ausdauerarten ist noch kein Video hinterlegt. Der Knopf öffnet die YouTube-Suche.</p></div>
${figure2}
${list2("So geht es", k.how, true)}${list2("Tipps", k.tips)}
</div></div></div>`;
  }

  // src/ui/training.js
  function figure(id, name) {
    const src = imagePath(id);
    if (!src) return "";
    return `<figure class="know-img"><img src="${src}" width="${IMAGE_SIZE.width}" height="${IMAGE_SIZE.height}" loading="lazy" decoding="async" alt="${esc(name)}: links die Ausgangsstellung, rechts die Endstellung"><figcaption class="hint">Links der Anfang, rechts das Ende der Bewegung.${IMAGE_NOTES[id] ? ` ${esc(IMAGE_NOTES[id])}` : ""}</figcaption></figure>`;
  }
  var tags = (list3) => `<span class="tags">${list3.map((t) => `<i>${esc(t)}</i>`).join("")}</span>`;
  var err2 = (errors, key) => errors[key] ? `<p class="error" role="alert">${errors[key]}</p>` : "";
  var valueText = (w, r) => [w !== null ? `${fmt(w)} kg` : "", r !== null ? `${fmt(r)} Wdh.` : ""].filter(Boolean).join(" × ");
  function video(app2, exercise) {
    const link = videoLink(app2.data, exercise);
    const text = { own: "Dein Video ansehen", video: "Video ansehen", search: "Auf YouTube suchen" }[link.kind];
    return `<a class="video" href="${esc(link.url)}" target="_blank" rel="noopener">${text} ↗</a>`;
  }
  function planCard(app2, plan) {
    const { exercises, sets } = planTotals(plan);
    const last = lastSessionOf(app2.data, plan.id);
    const supers = groupsOf(plan).filter((g) => g.length > 1).length;
    const meta = [`${exercises} ${exercises === 1 ? "Übung" : "Übungen"}`, `${sets} Sätze`];
    if (supers) meta.push(`${supers} ${supers === 1 ? "Supersatz" : "Supersätze"}`);
    return `<div class="plan">
<div class="plan-text"><b>${esc(plan.name)}</b><span>${meta.join(" · ")}</span><span>${last ? `Zuletzt am ${dayOfMonth(last.day)}. ${monthName(last.day)}` : "Noch nie trainiert"}</span>${plan.video ? `<a class="video" href="https://www.youtube.com/watch?v=${esc(plan.video)}" target="_blank" rel="noopener">Video zum Plan ↗</a>` : ""}</div>
<div class="plan-btns"><button class="primary slim" data-action="train-start" data-id="${plan.id}">Starten</button><button class="textbtn" data-action="plan-edit" data-id="${plan.id}">Bearbeiten</button></div>
</div>`;
  }
  function history(app2) {
    const sessions = [...trainingOf(app2.data).sessions].sort((a, b) => b.start - a.start).slice(0, 8);
    if (!sessions.length) return "";
    const rows = sessions.map((s) => {
      const sum = sessionSummary(s);
      const open = app2.ui.openSession === s.id;
      const detail = !open ? "" : `<div class="session-sets">${s.sets.map((x) => `<p><span>${esc(exerciseName(app2.data, x.ex))} · Satz ${x.n}</span><b class="num">${valueText(x.w, x.r) || "ohne Werte"}</b>${x.note ? `<em>${esc(x.note)}</em>` : ""}</p>`).join("")}
<button class="textbtn danger tight" data-action="session-delete" data-id="${s.id}">Dieses Training löschen</button></div>`;
      return `<div><button class="session" data-action="session-open" data-id="${s.id}" aria-expanded="${open}"><span><b>${shortDate(s.day)}</b><span>${esc(s.planName)}</span></span><span class="num">${sum.minutes} min · ${sum.sets} Sätze${sum.volume ? ` · ${fmt(Math.round(sum.volume))} kg` : ""}</span></button>${detail}</div>`;
    }).join("");
    return `<div class="stack"><h2 class="label">Letzte Trainings</h2><div class="card">${rows}</div></div>`;
  }
  function overview(app2) {
    const t = trainingOf(app2.data);
    const plans = t.plans.length ? `<div class="stack"><h2 class="label">Pläne</h2><div class="card">${t.plans.map((p) => planCard(app2, p)).join("")}</div></div>` : `<div class="empty-text top"><h2>Noch kein Trainingsplan</h2><p>Stell dir aus den Übungen einen Plan zusammen: Übungen, Sätze und Supersätze. Danach startest du ihn mit einem Tipp.</p></div>`;
    return `<div class="view">
<header class="head"><p class="date">Kurzhanteln und Hantelbank</p><h1>Training</h1></header>
<div class="body wide-gap">
${plans}
<button class="${t.plans.length ? "textbtn" : "primary"}" data-action="plan-new">${t.plans.length ? `${icon.plus()}Neuer Plan` : "Ersten Plan anlegen"}</button>
${history(app2)}
<button class="secondary" data-action="library">Wissen: Übungen, Ausführung und Videos</button>
</div></div>`;
  }
  function setRow(app2, set, index, showName) {
    const last = lastValues(app2.data, set.ex, set.n);
    const noteOpen = app2.ui.openNotes.includes(index) || set.note;
    const lastText = last ? valueText(last.w, last.r) : "";
    return `<div class="set${set.done ? " done" : ""}">
<div class="set-head"><p><b>Satz ${set.n}</b>${showName ? ` · ${esc(exerciseName(app2.data, set.ex))}` : ""}</p><span class="set-tools">${noteOpen ? "" : `<button class="textbtn small" data-action="set-note" data-i="${index}">Notiz</button>`}<button class="textbtn small" data-action="set-remove" data-i="${index}" aria-label="Satz ${set.n}${showName ? ` ${esc(exerciseName(app2.data, set.ex))}` : ""} entfernen">Entfernen</button></span></div>
<div class="set-row">
<label class="mini"><span class="sr">Gewicht in Kilogramm, Satz ${set.n}</span><input data-set="${index}" data-k="w" inputmode="decimal" autocomplete="off" value="${set.w === null ? "" : fmt(set.w)}" placeholder="${last?.w != null ? fmt(last.w) : ""}"><span aria-hidden="true">kg</span></label>
<label class="mini"><span class="sr">Wiederholungen, Satz ${set.n}</span><input data-set="${index}" data-k="r" inputmode="numeric" autocomplete="off" value="${set.r === null ? "" : fmt(set.r)}" placeholder="${last?.r != null ? fmt(last.r) : ""}"><span aria-hidden="true">Wdh.</span></label>
<button class="check${set.done ? " on" : ""}" data-action="set-done" data-i="${index}" aria-pressed="${set.done}" aria-label="Satz ${set.n} ${set.done ? "erledigt, zurücknehmen" : "abhaken"}">${icon.check()}</button>
</div>
${noteOpen ? `<label><span class="sr">Notiz zu Satz ${set.n}</span><input class="input slim" data-set="${index}" data-k="note" maxlength="200" autocomplete="off" value="${esc(set.note)}" placeholder="${last?.note ? esc(last.note) : "Notiz zu diesem Satz"}"></label>` : ""}
${lastText || last?.note ? `<p class="last">Letztes Mal${last.day ? `, ${dayOfMonth(last.day)}. ${monthName(last.day)}` : ""}: ${lastText || "ohne Werte"}${last.note ? ` · ${esc(last.note)}` : ""}</p>` : ""}
</div>`;
  }
  function active(app2, session) {
    const sum = sessionSummary(session);
    const groups = [];
    session.sets.forEach((set, index) => {
      var _a;
      (groups[_a = set.g] ?? (groups[_a] = [])).push({ set, index });
    });
    const planned = new Set((planById(app2.data, session.planId)?.items ?? []).map((item) => item.exerciseId));
    const changed = sessionChanges(app2.data).changed;
    const cards = groups.filter(Boolean).map((rows) => {
      var _a;
      const g = rows[0].set.g;
      const ids = [...new Set(rows.map((r) => r.set.ex))];
      const isSuper = ids.length > 1;
      const isNew = ids.some((id) => !planned.has(id));
      const head = ids.map((id) => {
        const exercise = exerciseById(app2.data, id);
        const name = exerciseName(app2.data, id);
        return `<div class="ex-head"><div class="ex-title"><b>${esc(name)}</b><button class="iconbtn" data-action="ex-remove" data-id="${esc(id)}" data-g="${g}" aria-label="${esc(name)} aus diesem Training entfernen">${icon.trash()}</button></div>${exercise ? `${tags(exercise.tags)}<div class="ex-links"><button class="video" data-action="exercise-info" data-id="${esc(id)}">Ausführung und Tipps</button>${video(app2, exercise)}</div>` : ""}</div>`;
      }).join("");
      const badge = isNew ? '<p class="super">Neu in diesem Training</p>' : "";
      const more = (id) => rows.filter((r) => r.set.ex === id).length >= MAX_SETS ? "" : `<button class="textbtn small" data-action="set-add" data-id="${esc(id)}" data-g="${g}">${icon.plus(16)}Satz${isSuper ? ` ${esc(exerciseName(app2.data, id))}` : ""}</button>`;
      const adders = `<div class="set-adders">${ids.map(more).join("")}</div>`;
      if (!isSuper) return `<section class="card group${isNew ? " newcard" : ""}">${badge}${head}${rows.map((r) => setRow(app2, r.set, r.index, false)).join("")}${adders}</section>`;
      const rounds = [];
      for (const r of rows) (rounds[_a = r.set.n] ?? (rounds[_a] = [])).push(r);
      const boxes = rounds.filter(Boolean).map((round2) => `<div class="round"><p class="round-label">Runde ${round2[0].set.n}</p>${round2.map((r) => setRow(app2, r.set, r.index, true)).join("")}</div>`).join("");
      return `<section class="card group supercard">${badge}<p class="super">Supersatz · ${ids.length} Übungen im Wechsel</p>${head}${boxes}${adders}</section>`;
    }).join("");
    const empty = session.sets.length ? "" : '<p class="hint pad">In diesem Training ist keine Übung mehr. Füg eine hinzu oder brich das Training ab.</p>';
    const foot = app2.ui.trainConfirm ? `<div class="confirm"><p>Training abbrechen? Die Eingaben dieses Trainings gehen verloren.</p><button class="secondary danger" data-action="train-cancel-yes">Training verwerfen</button><button class="secondary" data-action="train-cancel-no">Weiter trainieren</button></div>` : `<button class="primary" data-action="train-finish"${session.sets.length ? "" : " disabled"}>Training abschließen</button><button class="textbtn center" data-action="train-cancel">Abbrechen</button>`;
    return `<div class="view">
<header class="head train-head"><p class="date">Training läuft · ${sum.sets} von ${sum.total} Sätzen${changed ? " · Plan geändert" : ""}</p>
<div class="head-row"><h1 class="title">${esc(session.planName)}</h1><p class="timer num" id="timer" role="timer" aria-label="Dauer">${clock2(Date.now() - session.start)}</p></div>
<div class="track" aria-hidden="true"><div style="width:${sum.total ? Math.round(sum.sets / sum.total * 100) : 0}%"></div></div></header>
<div class="body train-body">${cards}${empty}<button class="addbtn" data-action="ex-add">${icon.plus()}Übung hinzufügen</button><div class="stack train-foot">${foot}</div></div></div>`;
  }
  function trainingView(app2) {
    const session = trainingOf(app2.data).active;
    return session ? active(app2, session) : overview(app2);
  }
  function addExerciseSheet(app2, sheet) {
    const session = trainingOf(app2.data).active;
    if (!session) return "";
    const all = allExercises(app2.data);
    const shown = sheet.tag ? all.filter((e) => e.tags.includes(sheet.tag)) : all;
    const chips = ["", ...TAGS].map((t) => `<button type="button" data-action="ex-add-tag" data-tag="${t}" aria-pressed="${(sheet.tag ?? "") === t}">${t || "Alle"}</button>`).join("");
    const rows = shown.map((e) => `<button type="button" class="exrow choose" data-action="ex-add-pick" data-id="${esc(e.id)}" aria-pressed="${sheet.exerciseId === e.id}"><span><b>${esc(e.name)}</b>${tags(e.tags)}</span><i class="radio-dot" aria-hidden="true">${icon.check(14)}</i></button>`).join("");
    const lastSet = session.sets[session.sets.length - 1];
    const picked = exerciseById(app2.data, sheet.exerciseId);
    const superset = !lastSet ? "" : `<button type="button" class="toggle" data-action="ex-add-super" aria-pressed="${sheet.superset}"><i aria-hidden="true"></i>Als Supersatz mit „${esc(exerciseName(app2.data, lastSet.ex))}“</button>`;
    return `<div class="layer" data-action="backdrop"><form class="page" data-form="ex-add" role="dialog" aria-modal="true" aria-labelledby="exadd-title" novalidate>
<div class="page-top"><button type="button" data-action="close">Abbrechen</button></div>
<div class="page-title"><h1 class="title" id="exadd-title">Übung hinzufügen</h1><p class="date plain">${esc(session.planName)} · kommt ans Ende des Trainings</p></div>
<div class="page-body">
<div class="chips wrap" role="group" aria-label="Körperbereich">${chips}</div>
<div class="card">${rows || '<p class="hint pad">Keine Übung für diesen Körperbereich.</p>'}</div>
</div>
<div class="page-foot stack">
<div class="stepper small"><button type="button" data-action="ex-add-sets" data-step="-1" aria-label="Weniger Sätze"${sheet.sets <= 1 ? " disabled" : ""}>${icon.minus()}</button><p><b>${sheet.sets}</b> ${sheet.sets === 1 ? "Satz" : "Sätze"}</p><button type="button" data-action="ex-add-sets" data-step="1" aria-label="Mehr Sätze"${sheet.sets >= MAX_SETS ? " disabled" : ""}>${icon.plus()}</button></div>
${superset}
<button type="submit" class="primary"${picked ? "" : " disabled"}>${picked ? `${esc(picked.name)} hinzufügen` : "Übung wählen"}</button>
</div>
</form></div>`;
  }
  function removeExerciseSheet(app2, sheet) {
    const session = trainingOf(app2.data).active;
    if (!session) return "";
    const name = exerciseName(app2.data, sheet.exerciseId);
    const done = session.sets.filter((s) => s.ex === sheet.exerciseId && s.g === sheet.g && (s.done || s.w !== null || s.r !== null));
    const lost = !done.length ? "<p>Für diese Übung ist noch nichts eingetragen.</p>" : `<p>${done.length === 1 ? "1 eingetragener Satz geht" : `${done.length} eingetragene Sätze gehen`} verloren:</p>${done.map((s) => `<p class="hint">Satz ${s.n} · ${valueText(s.w, s.r) || "ohne Werte"}</p>`).join("")}`;
    return `<div class="layer" data-action="backdrop"><div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="exrm-title">
<div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="exrm-title">${esc(name)} entfernen?</h1><p class="date">Nur aus diesem Training</p></div>
<div class="card infobox">${lost}</div>
<p class="hint u-inset">Ob die Übung auch aus dem Plan verschwindet, entscheidest du beim Abschließen.</p>
<button type="button" class="secondary danger" data-action="ex-remove-yes">Übung entfernen</button>
<button type="button" class="secondary" data-action="close">Doch nicht</button>
</div></div>`;
  }
  function finishSheet(app2, sheet) {
    const session = trainingOf(app2.data).active;
    if (!session) return "";
    const sum = sessionSummary(session);
    const c = sessionChanges(app2.data);
    const plan = planById(app2.data, session.planId);
    const setsText = (n) => `${n} ${n === 1 ? "Satz" : "Sätze"}`;
    const lines2 = [
      ...c.added.map((x) => `<p class="chg add">${icon.plus(16)}<span>${esc(exerciseName(app2.data, x.exerciseId))} · ${setsText(x.sets)}</span></p>`),
      ...c.removed.map((x) => `<p class="chg del">${icon.minus(16)}<span>${esc(exerciseName(app2.data, x.exerciseId))} · ${setsText(x.sets)}</span></p>`),
      ...c.resized.map((x) => `<p class="chg">${x.to > x.from ? icon.up(16) : icon.down(16)}<span>${esc(exerciseName(app2.data, x.exerciseId))} · ${setsText(x.to)} statt ${x.from}</span></p>`)
    ].join("");
    const option = (mode, title, text, extra = "") => `<div class="option${sheet.mode === mode ? " on" : ""}"><button type="button" data-action="finish-mode" data-mode="${mode}" aria-pressed="${sheet.mode === mode}"><i class="radio-dot ring" aria-hidden="true"></i><span><b>${title}</b><span>${text}</span></span></button>${sheet.mode === mode ? extra : ""}</div>`;
    const nameField = `<div class="field"><label class="sr" for="fin-name">Name des neuen Plans</label><input class="input" id="fin-name" data-field="name" maxlength="60" autocomplete="off" value="${esc(sheet.name)}">${sheet.error ? `<p class="error" role="alert">${sheet.error}</p>` : ""}</div>`;
    const planName = esc(session.planName);
    const submit = { once: "Training abschließen", update: "Abschließen und Plan ändern", new: "Abschließen und Plan speichern" }[sheet.mode];
    return `<div class="layer" data-action="backdrop"><form class="sheet" data-form="finish" role="dialog" aria-modal="true" aria-labelledby="fin-title" novalidate>
<div class="grab" aria-hidden="true"></div>
<div class="sheet-head"><h1 id="fin-title">Training abschließen</h1><p class="date">${planName} · ${sum.minutes} Minuten · ${sum.sets} ${sum.sets === 1 ? "Satz" : "Sätze"}</p></div>
<div class="field"><span class="flabel">Was du heute geändert hast</span><div class="card infobox">${lines2}</div></div>
<div class="field"><span class="flabel">Was soll mit dem Plan passieren?</span>
${option("once", "Nur dieses Mal", `Der Plan „${planName}“ bleibt, wie er war.`)}
${plan ? option("update", "Plan dauerhaft ändern", `„${planName}“ hat ab dem nächsten Training diese Übungen.`) : ""}
${option("new", "Als neuen Plan speichern", `„${planName}“ bleibt, der geänderte Ablauf kommt als eigener Plan dazu.`, nameField)}
</div>
<button type="submit" class="primary">${submit}</button>
<button type="button" class="secondary" data-action="close">Weiter trainieren</button>
</form></div>`;
  }
  function planDraft(app2, plan) {
    if (plan) return { ...plan, items: plan.items.map((i) => ({ ...i })) };
    const kraft = app2.data.habits.find((h) => /kraft/i.test(h.name));
    return { id: null, name: "", habitId: kraft?.id ?? "", items: [{ exerciseId: "", sets: 3, link: false }] };
  }
  function exerciseSelect(app2, item, i) {
    const all = allExercises(app2.data);
    const byTag = TAGS.map((tag) => [tag, all.filter((e) => e.tags[0] === tag)]).filter(([, list3]) => list3.length);
    const known2 = all.some((e) => e.id === item.exerciseId);
    return `<select class="input" aria-label="Übung ${i + 1}" data-change="plan-ex" data-i="${i}">
<option value=""${item.exerciseId ? "" : " selected"}>Übung wählen …</option>
${item.exerciseId && !known2 ? `<option value="${esc(item.exerciseId)}" selected>Gelöschte Übung</option>` : ""}
${byTag.map(([tag, list3]) => `<optgroup label="${tag}">${list3.map((e) => `<option value="${esc(e.id)}"${e.id === item.exerciseId ? " selected" : ""}>${esc(e.name)}</option>`).join("")}</optgroup>`).join("")}
</select>`;
  }
  function planForm(app2, sheet) {
    const { draft: d, errors } = sheet;
    const itemHtml = d.items.map((item, i) => {
      const exercise = exerciseById(app2.data, item.exerciseId);
      const last = i === d.items.length - 1;
      const linkedAbove = i > 0 && d.items[i - 1].link;
      return `<div class="pitem${linkedAbove ? " linked" : ""}">
${exerciseSelect(app2, item, i)}
${exercise ? tags(exercise.tags) : ""}
<div class="pitem-row">
<div class="stepper small"><button type="button" data-action="plan-sets" data-i="${i}" data-step="-1" aria-label="Weniger Sätze"${item.sets <= 1 ? " disabled" : ""}>${icon.minus()}</button><p><b>${item.sets}</b> ${item.sets === 1 ? "Satz" : "Sätze"}</p><button type="button" data-action="plan-sets" data-i="${i}" data-step="1" aria-label="Mehr Sätze"${item.sets >= 10 ? " disabled" : ""}>${icon.plus()}</button></div>
<button type="button" class="iconbtn" data-action="plan-move" data-i="${i}" data-step="-1" aria-label="Nach oben"${i === 0 ? " disabled" : ""}>${icon.up()}</button>
<button type="button" class="iconbtn" data-action="plan-move" data-i="${i}" data-step="1" aria-label="Nach unten"${last ? " disabled" : ""}>${icon.down()}</button>
<button type="button" class="textbtn danger narrow" data-action="plan-drop" data-i="${i}">Entfernen</button>
</div>
${last ? "" : `<button type="button" class="toggle" data-action="plan-link" data-i="${i}" aria-pressed="${item.link}"><i aria-hidden="true"></i>Supersatz mit der nächsten Übung</button>`}
</div>`;
    });
    const boxes = [];
    d.items.forEach((item, i) => {
      if (i > 0 && d.items[i - 1].link) boxes[boxes.length - 1].push(itemHtml[i]);
      else boxes.push([itemHtml[i]]);
    });
    const items = boxes.map((box) => box.length > 1 ? `<div class="superbox"><p class="super">Supersatz · ${box.length} Übungen im Wechsel</p>${box.join("")}</div>` : box[0]).join("");
    const habits = app2.data.habits.map((h) => `<option value="${h.id}"${h.id === d.habitId ? " selected" : ""}>${esc(h.name)}</option>`).join("");
    const remove = !d.id ? "" : sheet.confirmDelete ? `<div class="confirm"><p>Plan „${esc(d.name)}“ löschen? Die bisherigen Trainings bleiben im Verlauf.</p><button type="button" class="secondary danger" data-action="plan-delete-yes">Plan löschen</button><button type="button" class="secondary" data-action="plan-delete-no">Doch nicht</button></div>` : '<button type="button" class="textbtn danger" data-action="plan-delete-ask">Plan löschen</button>';
    return `<div class="layer" data-action="backdrop"><form class="page" data-form="plan" role="dialog" aria-modal="true" aria-labelledby="plan-title" novalidate>
<div class="page-top"><button type="button" data-action="close">Abbrechen</button></div>
<div class="page-title"><h1 class="title" id="plan-title">${d.id ? "Plan bearbeiten" : "Neuer Trainingsplan"}</h1></div>
<div class="page-body">
<div class="field"><label for="p-name">Name</label><input class="input" id="p-name" data-field="name" maxlength="60" autocomplete="off" value="${esc(d.name)}" placeholder="z. B. Oberkörper">${err2(errors, "name")}</div>
<div class="field"><span class="flabel">Übungen und Sätze</span><div class="pitems">${items}</div>${err2(errors, "items")}
<div class="plan-add"><button type="button" class="textbtn" data-action="plan-add">${icon.plus()}Übung hinzufügen</button>
${d.items.length ? `<button type="button" class="textbtn" data-action="plan-add-super">${icon.plus()}Als Supersatz anhängen</button>` : ""}</div>
<p class="hint inset">Supersatz: Die Übungen wechseln sich Satz für Satz ab, zum Beispiel Bankdrücken 1, Rudern 1, Bankdrücken 2, Rudern 2. Du kannst auch mehr als zwei Übungen verbinden.</p></div>
<div class="field"><label for="p-habit">Beim Abschluss abhaken</label><select class="input" id="p-habit" data-change="plan-habit"><option value="">Nichts abhaken</option>${habits}</select></div>
${remove}
</div>
<div class="page-foot"><button type="submit" class="primary">Plan speichern</button></div>
</form></div>`;
  }
  function libraryPage(app2, sheet) {
    const custom = new Set(trainingOf(app2.data).custom.map((e) => e.id));
    const all = allExercises(app2.data);
    const shown = sheet.tag ? all.filter((e) => e.tags.includes(sheet.tag)) : all;
    const chips = ["", ...TAGS].map((t) => `<button type="button" data-action="library-tag" data-tag="${t}" aria-pressed="${(sheet.tag ?? "") === t}">${t || "Alle"}</button>`).join("");
    const rows = shown.map((e) => `<button class="exrow" data-action="exercise-info" data-id="${esc(e.id)}"><span><b>${esc(e.name)}${custom.has(e.id) ? " <small>eigene</small>" : ""}</b>${tags(e.tags)}</span>${icon.right()}</button>`).join("");
    const cardio = sheet.section === "ausdauer";
    const strength = `<section class="know"><h2 class="label">Komplette Workouts mit Kurzhanteln</h2><div class="card">${WORKOUTS.map((w) => `<a class="workout" href="https://www.youtube.com/watch?v=${w.id}" target="_blank" rel="noopener"><span><b>${esc(w.about)}</b><span>${VIDEO_SOURCE} · „${esc(w.title)}“</span></span><i aria-hidden="true">↗</i></a>`).join("")}</div></section>
<h2 class="label snug">Einzelne Übungen</h2>
<div class="chips wrap" role="group" aria-label="Körperbereich">${chips}</div>
<div class="card">${rows || '<p class="hint pad">Keine Übung für diesen Körperbereich.</p>'}</div>
<button type="button" class="secondary" data-action="exercise-new">Eigene Übung anlegen</button>
<p class="hint">Bilder: free-exercise-db (gemeinfrei). Videos: YouTube-Kanal von ${VIDEO_SOURCE}.</p>`;
    return `<div class="layer" data-action="backdrop"><div class="page" role="dialog" aria-modal="true" aria-labelledby="lib-title">
<div class="page-top"><button type="button" data-action="close">Schließen</button></div>
<div class="page-title"><h1 class="title" id="lib-title">Wissen</h1><p class="date plain">${cardio ? "Ausdauer: Grundlagen, Arten und Einheiten" : "Übungen für Kurzhanteln und Hantelbank: Ausführung, Tipps und Videos"}</p></div>
<div class="page-body end">
<div class="seg"><button type="button" data-action="library-section" data-section="kraft" aria-pressed="${!cardio}">Kraft</button><button type="button" data-action="library-section" data-section="ausdauer" aria-pressed="${cardio}">Ausdauer</button></div>
${cardio ? cardioOverview() : strength}
</div></div></div>`;
  }
  function exercisePage(app2, sheet) {
    const e = exerciseById(app2.data, sheet.id);
    if (!e) return libraryPage(app2, sheet);
    const link = videoLink(app2.data, e);
    const source = { own: "Dein eigener Link", video: `${VIDEO_SOURCE} · „${link.title}“`, search: "Für diese Übung ist noch kein Video hinterlegt. Der Knopf öffnet die YouTube-Suche." }[link.kind];
    const list3 = (title, items, ordered) => items?.length ? `<section class="know"><h2 class="label">${title}</h2><${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}></section>` : "";
    const empty = !e.how?.length && !e.tips?.length ? '<p class="hint">Zu dieser Übung hast du noch keine Beschreibung hinterlegt.</p>' : "";
    return `<div class="layer" data-action="backdrop"><div class="page" role="dialog" aria-modal="true" aria-labelledby="know-title">
<div class="page-top"><button type="button" data-action="${sheet.back ? "library" : "close"}">${sheet.back ? "Zurück" : "Schließen"}</button></div>
<div class="page-title"><h1 class="title" id="know-title">${esc(e.name)}</h1>${tags(e.tags)}</div>
<div class="page-body end">
<div class="know-video"><a class="primary" href="${esc(link.url)}" target="_blank" rel="noopener">${link.kind === "search" ? "Auf YouTube suchen" : "Video ansehen"} ↗</a><p class="hint">${esc(source)}</p></div>
${figure(e.id, e.name)}
${list3("So geht die Übung", e.how, true)}${list3("Tipps", e.tips, false)}${empty}
<button type="button" class="secondary" data-action="exercise-edit" data-id="${esc(e.id)}">${e.builtin ? "Eigenen Video-Link hinterlegen" : "Übung bearbeiten"}</button>
</div></div></div>`;
  }
  function exerciseDraft(app2, id) {
    const e = id ? exerciseById(app2.data, id) : null;
    return { id: e?.id ?? null, builtin: Boolean(e?.builtin), name: e?.name ?? "", tags: e ? [...e.tags] : [], how: e && !e.builtin ? (e.how ?? []).join("\n") : "", tips: e && !e.builtin ? (e.tips ?? []).join("\n") : "", video: id && trainingOf(app2.data).videos[id] || "" };
  }
  function exerciseForm(app2, sheet) {
    const { draft: d, errors } = sheet;
    const chips = TAGS.map((t) => `<button type="button" data-action="exercise-tag" data-tag="${t}" aria-pressed="${d.tags.includes(t)}">${t}</button>`).join("");
    return `<div class="layer" data-action="backdrop"><form class="page" data-form="exercise" role="dialog" aria-modal="true" aria-labelledby="ex-title" novalidate>
<div class="page-top"><button type="button" data-action="${d.id ? "exercise-info" : "library"}" data-id="${esc(d.id ?? "")}">Zurück</button></div>
<div class="page-title"><h1 class="title" id="ex-title">${d.builtin ? esc(d.name) : d.id ? "Übung ändern" : "Eigene Übung"}</h1></div>
<div class="page-body">
${d.builtin ? "" : `<div class="field"><label for="e-name">Name</label><input class="input" id="e-name" data-field="name" maxlength="60" autocomplete="off" value="${esc(d.name)}">${err2(errors, "name")}</div>
<div class="field"><span class="flabel">Körperbereiche</span><div class="chips wrap">${chips}</div>${err2(errors, "tags")}</div>
<div class="field"><label for="e-how">So geht die Übung</label><textarea class="input area" id="e-how" data-field="how" rows="4" placeholder="Ein Schritt pro Zeile">${esc(d.how)}</textarea></div>
<div class="field"><label for="e-tips">Tipps</label><textarea class="input area" id="e-tips" data-field="tips" rows="3" placeholder="Ein Tipp pro Zeile">${esc(d.tips)}</textarea></div>`}
<div class="field"><label for="e-video">${d.builtin ? "Eigener Link zum Video" : "Link zum Video"}</label><input class="input" id="e-video" data-field="video" inputmode="url" autocomplete="off" value="${esc(d.video)}" placeholder="https://www.youtube.com/watch?v=…">
<p class="hint inset">${d.builtin ? "Dein Link ersetzt das mitgelieferte Video. Feld leeren, um wieder das mitgelieferte zu nutzen." : "Ohne Link führt die Übung zur YouTube-Suche."}</p>${err2(errors, "video")}</div>
${d.id && !d.builtin ? '<button type="button" class="textbtn danger" data-action="exercise-delete">Übung löschen</button>' : ""}
</div>
<div class="page-foot"><button type="submit" class="primary">Speichern</button></div>
</form></div>`;
  }

  // src/ui/training-actions.js
  function createTrainingController({ app: app2, root: root2, apply: apply2, applyQuiet: applyQuiet2, flushQuiet: flushQuiet2, render: render2, renderLayer: renderLayer2, openSheet: openSheet2, closeSheet: closeSheet2, showSnack: showSnack2 }) {
    const openLibrary = () => openSheet2({ kind: "library", tag: app2.ui.libraryTag, section: app2.ui.librarySection });
    const openPlan = (plan, focus) => openSheet2({ kind: "plan", draft: planDraft(app2, plan), errors: {}, confirmDelete: false }, focus);
    const sameButton = (el) => `[data-action="${el.dataset.action}"][data-i="${el.dataset.i}"]${el.dataset.step ? `[data-step="${el.dataset.step}"]` : ""}`;
    const editPlan = (change2, focus) => (el) => {
      change2(app2.ui.sheet.draft, Number(el.dataset.i), el);
      renderLayer2(focus?.(el, app2.ui.sheet.draft));
    };
    const lastSelect = (el, draft) => `[data-change="plan-ex"][data-i="${draft.items.length - 1}"]`;
    const resetSession = () => {
      app2.ui.openNotes = [];
      app2.ui.trainConfirm = false;
    };
    function savePlan2() {
      const sheet = app2.ui.sheet;
      sheet.errors = validatePlan(app2.data, sheet.draft);
      if (Object.keys(sheet.errors).length) return renderLayer2();
      const input = { ...sheet.draft, id: sheet.draft.id ?? newId() };
      closeSheet2();
      apply2((s) => savePlan(s, input));
    }
    function saveExercise2() {
      const sheet = app2.ui.sheet;
      sheet.errors = validateExercise(sheet.draft);
      if (Object.keys(sheet.errors).length) return renderLayer2();
      const input = { ...sheet.draft, id: sheet.draft.id ?? newId() };
      apply2((s) => saveExercise(s, input));
      openSheet2({ kind: "know", id: input.id, back: true });
    }
    function finish(plan = { mode: "once" }) {
      const session = trainingOf(app2.data).active;
      if (!session) return;
      const habit = getHabit(app2.data, planById(app2.data, session.planId)?.habitId);
      const day = app2.today;
      const tick = Boolean(habit) && !doneOn(habit, entriesOf(app2.data, habit.id), day);
      const now = Date.now();
      resetSession();
      const planNote = { once: "", update: " · Plan geändert", new: " · neuer Plan gespeichert" }[plan.mode];
      showSnack2(`Training abgeschlossen${tick ? ` · ${habit.name} abgehakt` : ""}${planNote}`);
      apply2((s) => {
        const next = finishSession(s, now, plan);
        return tick ? setEntry(next, habit.id, day, targetOn(habit, day)) : next;
      });
      window.scrollTo(0, 0);
    }
    function askFinish() {
      const session = trainingOf(app2.data).active;
      if (!session || !session.sets.length) return;
      if (!sessionChanges(app2.data).changed) return finish();
      flushQuiet2();
      openSheet2({ kind: "finish", mode: "once", name: `${session.planName} (neu)`, error: "" });
    }
    function submitFinish() {
      const sheet = app2.ui.sheet;
      if (sheet.mode === "new" && !sheet.name.trim()) {
        sheet.error = "Gib dem neuen Plan einen Namen.";
        return renderLayer2("#fin-name");
      }
      const plan = { mode: sheet.mode, name: sheet.name };
      closeSheet2();
      finish(plan);
    }
    function submitAddExercise() {
      const { exerciseId, sets, superset } = app2.ui.sheet;
      if (!exerciseId) return;
      closeSheet2();
      app2.ui.openNotes = [];
      apply2((s) => addSessionExercise(s, exerciseId, sets, superset));
      root2.querySelector(".group:last-of-type")?.scrollIntoView({ block: "center" });
    }
    const editSheet = (change2, focus) => (el) => {
      change2(app2.ui.sheet, el);
      renderLayer2(focus?.(el));
    };
    const actions2 = {
      // Pläne
      "plan-new": () => openPlan(null, "#p-name"),
      "plan-edit": (el) => openPlan(planById(app2.data, el.dataset.id)),
      "plan-add": editPlan((d) => d.items.push({ exerciseId: "", sets: 3, link: false }), lastSelect),
      "plan-add-super": editPlan((d) => {
        if (d.items.length) d.items[d.items.length - 1].link = true;
        d.items.push({ exerciseId: "", sets: d.items[d.items.length - 1]?.sets ?? 3, link: false });
      }, lastSelect),
      "plan-drop": editPlan((d, i) => d.items.splice(i, 1)),
      "plan-sets": editPlan((d, i, el) => {
        d.items[i].sets = Math.max(1, Math.min(10, d.items[i].sets + Number(el.dataset.step)));
      }, sameButton),
      "plan-link": editPlan((d, i) => {
        d.items[i].link = !d.items[i].link;
      }, sameButton),
      "plan-move": editPlan((d, i, el) => {
        const j = i + Number(el.dataset.step);
        if (j < 0 || j >= d.items.length) return;
        [d.items[i], d.items[j]] = [d.items[j], d.items[i]];
        d.items.forEach((item) => {
          item.link = false;
        });
      }),
      "plan-delete-ask": () => {
        app2.ui.sheet.confirmDelete = true;
        renderLayer2('[data-action="plan-delete-no"]');
      },
      "plan-delete-no": () => {
        app2.ui.sheet.confirmDelete = false;
        renderLayer2();
      },
      "plan-delete-yes": () => {
        const { id } = app2.ui.sheet.draft;
        closeSheet2();
        apply2((s) => removePlan(s, id));
      },
      // Wissen und Übungen
      library: openLibrary,
      "library-section": (el) => {
        app2.ui.librarySection = el.dataset.section;
        app2.ui.sheet.section = el.dataset.section;
        renderLayer2(`[data-action="library-section"][data-section="${el.dataset.section}"]`);
      },
      "cardio-info": (el) => openSheet2({ kind: "cardio", id: el.dataset.id }),
      "library-tag": (el) => {
        app2.ui.libraryTag = el.dataset.tag;
        app2.ui.sheet.tag = el.dataset.tag;
        renderLayer2(`[data-action="library-tag"][data-tag="${el.dataset.tag}"]`);
      },
      // Aus dem laufenden Training heraus schließt die Seite wieder, aus der Liste führt sie dorthin zurück.
      "exercise-info": (el) => el.dataset.id ? openSheet2({ kind: "know", id: el.dataset.id, back: app2.ui.sheet !== null }) : openLibrary(),
      "exercise-new": () => openSheet2({ kind: "exercise", draft: exerciseDraft(app2, null), errors: {} }, "#e-name"),
      "exercise-edit": (el) => openSheet2({ kind: "exercise", draft: exerciseDraft(app2, el.dataset.id), errors: {} }, "#e-video"),
      "exercise-tag": (el) => {
        const d = app2.ui.sheet.draft;
        const { tag } = el.dataset;
        d.tags = d.tags.includes(tag) ? d.tags.filter((t) => t !== tag) : [...d.tags, tag];
        renderLayer2(`[data-tag="${tag}"]`);
      },
      "exercise-delete": () => {
        const { id } = app2.ui.sheet.draft;
        apply2((s) => removeExercise(s, id));
        openLibrary();
      },
      // Laufendes Training und Verlauf
      "train-start": (el) => {
        const { id } = el.dataset;
        resetSession();
        apply2((s) => startSession(s, id, app2.today));
        window.scrollTo(0, 0);
      },
      "train-finish": askFinish,
      "finish-mode": editSheet((sheet, el) => {
        sheet.mode = el.dataset.mode;
        sheet.error = "";
      }, (el) => el.dataset.mode === "new" ? "#fin-name" : `[data-action="finish-mode"][data-mode="${el.dataset.mode}"]`),
      // Laufendes Training ändern
      "ex-add": () => {
        flushQuiet2();
        openSheet2({ kind: "ex-add", tag: "", exerciseId: "", sets: 3, superset: false });
      },
      "ex-add-tag": editSheet((sheet, el) => {
        sheet.tag = el.dataset.tag;
      }, (el) => `[data-action="ex-add-tag"][data-tag="${el.dataset.tag}"]`),
      "ex-add-pick": editSheet((sheet, el) => {
        sheet.exerciseId = el.dataset.id;
      }, (el) => `[data-action="ex-add-pick"][data-id="${el.dataset.id}"]`),
      "ex-add-sets": editSheet((sheet, el) => {
        sheet.sets = Math.max(1, Math.min(MAX_SETS, sheet.sets + Number(el.dataset.step)));
      }, (el) => `[data-action="ex-add-sets"][data-step="${el.dataset.step}"]`),
      "ex-add-super": editSheet((sheet) => {
        sheet.superset = !sheet.superset;
      }, () => '[data-action="ex-add-super"]'),
      "ex-remove": (el) => {
        flushQuiet2();
        openSheet2({ kind: "ex-remove", exerciseId: el.dataset.id, g: Number(el.dataset.g) }, '[data-action="close"]');
      },
      "ex-remove-yes": () => {
        const { exerciseId, g } = app2.ui.sheet;
        closeSheet2();
        app2.ui.openNotes = [];
        apply2((s) => removeSessionExercise(s, exerciseId, g));
      },
      "set-add": (el) => {
        const { id } = el.dataset;
        const g = Number(el.dataset.g);
        app2.ui.openNotes = [];
        apply2((s) => addSessionSet(s, id, g));
      },
      "set-remove": (el) => {
        const i = Number(el.dataset.i);
        app2.ui.openNotes = [];
        apply2((s) => removeSessionSet(s, i));
      },
      "train-cancel": () => {
        app2.ui.trainConfirm = true;
        render2();
      },
      "train-cancel-no": () => {
        app2.ui.trainConfirm = false;
        render2();
      },
      "train-cancel-yes": () => {
        resetSession();
        apply2((s) => cancelSession(s));
      },
      "set-done": (el) => {
        const i = Number(el.dataset.i);
        apply2((s) => toggleSet(s, i));
      },
      "set-note": (el) => {
        app2.ui.openNotes.push(Number(el.dataset.i));
        flushQuiet2();
        render2();
        root2.querySelector(`[data-set="${el.dataset.i}"][data-k="note"]`)?.focus();
      },
      "session-open": (el) => {
        app2.ui.openSession = app2.ui.openSession === el.dataset.id ? null : el.dataset.id;
        render2();
      },
      "session-delete": (el) => {
        const { id } = el.dataset;
        app2.ui.openSession = null;
        apply2((s) => removeSession(s, id));
      }
    };
    function onInput(event) {
      const { set, k } = event.target.dataset ?? {};
      if (set === void 0) return false;
      const text = event.target.value;
      const value = k === "note" ? text.slice(0, 200) : text.trim() === "" ? null : parseNumber(text);
      const unfinishedNumber = k !== "note" && value === null && text.trim() !== "";
      if (!unfinishedNumber) applyQuiet2((s) => updateSet(s, Number(set), { [k]: value }));
      return true;
    }
    function onChange(event) {
      const what = event.target.dataset?.change;
      const sheet = app2.ui.sheet;
      if (!what || sheet?.kind !== "plan") return;
      if (what === "plan-habit") sheet.draft.habitId = event.target.value;
      if (what === "plan-ex") {
        sheet.draft.items[Number(event.target.dataset.i)].exerciseId = event.target.value;
        renderLayer2(`[data-change="plan-ex"][data-i="${event.target.dataset.i}"]`);
      }
    }
    function startClock() {
      setInterval(() => {
        const el = document.getElementById("timer");
        const session = app2.data.training?.active;
        if (!el || !session) return;
        const text = clock2(Date.now() - session.start);
        if (el.textContent !== text) el.textContent = text;
      }, 250);
    }
    return {
      actions: actions2,
      forms: { plan: savePlan2, exercise: saveExercise2, "ex-add": submitAddExercise, finish: submitFinish },
      sheets: { plan: planForm, library: libraryPage, exercise: exerciseForm, know: exercisePage, cardio: cardioPage, "ex-add": addExerciseSheet, "ex-remove": removeExerciseSheet, finish: finishSheet },
      onInput,
      onChange,
      startClock
    };
  }

  // src/ui/uebersicht.js
  var active2 = (app2) => app2.data.habits.filter((h) => !h.paused);
  function nav(prevAction, nextAction, label, nextDisabled, prevLabel, nextLabel) {
    return `<div class="u-flex">
<button class="iconbtn" data-action="${prevAction}" aria-label="${prevLabel}">${icon.left(22)}</button>
<button class="iconbtn" data-action="${nextAction}" aria-label="${nextLabel}"${nextDisabled ? " disabled" : ""}>${icon.right(22)}</button>
</div>`;
  }
  function weekView(app2) {
    const { data: data2, today: today2 } = app2;
    const days = weekDays(app2.ui.week);
    const head = days.map((d, i) => `<button class="dayhead${d === today2 ? " today" : ""}" data-action="jump-day" data-day="${d}" aria-label="${longDate(d)} öffnen"><span>${WD_SHORT[i]}</span><b>${dayOfMonth(d)}</b></button>`).join("");
    const rows = active2(app2).map((h) => {
      const entries = entriesOf(data2, h.id);
      const meta = weeklyOn(h, days[0]) ? `${weekDoneCount(h, entries, days[0])} von ${scheduleOn(h, days[0]).times} in der Woche` : streakText(h, entries, today2);
      const cells = days.map((d, i) => {
        const s = cellState(h, entries, d, today2);
        return `<button class="cell ${s}${d === today2 ? " is-today" : ""}" data-action="cell" data-id="${h.id}" data-day="${d}" aria-label="${esc(h.name)}, ${WD_SHORT[i]} ${dayOfMonth(d)}.: ${CELL_LABEL[s]}">${icon.check(18)}</button>`;
      }).join("");
      return `<div class="hrow"><div class="hrow-head"><button class="hrow-name" data-action="open" data-id="${h.id}">${esc(h.name)}</button><p class="hrow-meta">${esc(meta)}</p></div><div class="grid7">${cells}</div>${days.some((d) => activeSprint(h, d)) ? '<div class="sprintline" role="img" aria-label="In dieser Woche läuft ein Sprint"></div>' : ""}</div>`;
    }).join("");
    const totals = days.map((d) => {
      const s = dayStatus(data2, d);
      if (d > today2 || !s.due) return "<span></span>";
      return `<span class="num${s.complete ? " full" : ""}">${s.done}/${s.due}</span>`;
    }).join("");
    return `<div class="week"><div class="grid7">${head}</div>${rows}
<div class="totals"><div class="grid7">${totals}</div><p class="hint">Tägliche Gewohnheiten je Tag. Wochenziele zählen in ihrer Zeile. Tipp auf einen Tag oben, um ihn unter „Heute“ zu öffnen.</p></div></div>`;
  }
  function monthView(app2) {
    const { data: data2, today: today2 } = app2;
    const month = app2.ui.month;
    let complete = 0;
    const cells = monthGrid(month).map((d) => {
      if (!d) return "<div></div>";
      const s = dayStatus(data2, d);
      let cls = "plain";
      if (d > today2) cls = "future";
      else if (s.complete) {
        cls = "done";
        complete += 1;
      } else if (s.due && s.done / s.due >= 0.5) cls = "partial";
      else if (s.due && d < today2) cls = "missed";
      const label = d > today2 ? "kommt noch" : s.due ? `${s.done} von ${s.due} erledigt` : "nichts fällig";
      return `<button class="calcell ${cls}${d === today2 ? " is-today" : ""}" data-action="jump-day" data-day="${d}" aria-label="${dayOfMonth(d)}. ${monthName(d)}: ${label}. Öffnen">${dayOfMonth(d)}</button>`;
    }).join("");
    const lines2 = active2(app2).map((h) => `<div><p>${esc(h.name)}</p><p class="num">${monthText(h, entriesOf(data2, h.id), month, today2)}</p></div>`).join("");
    return `<div class="cal">
<div class="grid7">${WD_SHORT.map((w) => `<span class="wd">${w}</span>`).join("")}</div>
<div class="grid7">${cells}</div>
<div class="legend"><span><i class="done"></i>Komplett</span><span><i class="partial"></i>Teilweise</span><span><i class="missed"></i>Unter der Hälfte</span></div>
<p class="hint">Tipp auf einen Tag, um ihn unter „Heute“ zu öffnen.</p>
</div>
<div class="stack u-mt">
<div class="u-between"><h2 class="label u-flush">Im ${monthName(month)}</h2><p class="hint">${complete === 1 ? "1 kompletter Tag" : `${complete} komplette Tage`}</p></div>
<div class="card lines">${lines2}</div>
</div>`;
  }
  function uebersicht(app2) {
    const isWeek = app2.ui.mode === "woche";
    const days = weekDays(app2.ui.week);
    const sub = isWeek ? `KW ${isoWeek(app2.ui.week)} · ${dayOfMonth(days[0])}.${monthName(days[0]) === monthName(days[6]) ? "" : ` ${monthName(days[0])}`} bis ${dayOfMonth(days[6])}. ${monthName(days[6])}` : monthLabel(app2.ui.month);
    const controls = isWeek ? nav("week-prev", "week-next", "", false, "Vorige Woche", "Nächste Woche") : nav("month-prev", "month-next", "", false, "Voriger Monat", "Nächster Monat");
    const body = !active2(app2).length ? '<p class="hint u-pad-m">Sobald du eine Gewohnheit angelegt hast, siehst du hier Woche und Monat.</p>' : isWeek ? weekView(app2) : monthView(app2);
    return `<div class="view">
<header class="head u-pr"><div class="head-row"><div><p class="date">${sub}</p><h1>Übersicht</h1></div>${controls}</div></header>
<div class="body gap20 u-gap-m">
<div class="seg u-mx-s"><button data-action="mode" data-mode="woche" aria-pressed="${isWeek}">Woche</button><button data-action="mode" data-mode="monat" aria-pressed="${!isWeek}">Monat</button></div>
${body}
</div></div>`;
  }
  var shiftWeek = (day, n) => addDays(day, 7 * n);
  var shiftMonth = (day, n) => addMonths(day, n);

  // src/ui/app.js
  var store = createStore(browserStorage());
  var examples = globalThis.__HABIT_SEED__ ?? null;
  var day0 = today();
  var app = {
    data: store.load(),
    persistent: store.persistent,
    today: day0,
    examples,
    route: { name: "heute" },
    ui: { mode: "woche", week: day0, month: day0, day: day0, pickMode: "woche", pickMonth: day0, detailMonth: day0, detailTab: "sprints", sprintConfirm: false, showDone: false, sheet: null, snack: null, openNotes: [], openSession: null, libraryTag: "", librarySection: "kraft", trainConfirm: false, welcome: false, dashPeriod: "wochen4" }
  };
  app.ui.welcome = store.fresh && Boolean(examples);
  var root = document.getElementById("root");
  var layer = document.getElementById("layer");
  var snackTimer = null;
  globalThis.habitTracker = { state: () => app.data };
  var sync = createSync({
    getState: () => app.data,
    setState: (data2) => {
      app.data = data2;
      app.persistent = store.save(data2);
    },
    onChange: () => {
      app.sync = sync.status();
      const typing = root.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
      if (!typing) render();
    }
  });
  app.sync = sync.status();
  var install = createInstall(() => {
    app.install = install.status();
    render();
  });
  app.install = install.status();
  function parseHash(hash) {
    const name = hash.replace(/^#/, "");
    if (name === "uebersicht" || name === "einstellungen" || name === "training" || name === "dashboard") return { name };
    if (name.startsWith("g-")) return { name: "gewohnheit", id: name.slice(2) };
    return { name: "heute" };
  }
  function hashOf(route) {
    return route.name === "gewohnheit" ? `#g-${route.id}` : `#${route.name}`;
  }
  function go(route) {
    app.route = route;
    if (route.name === "gewohnheit") app.ui.detailMonth = app.today;
    app.ui.sprintConfirm = false;
    try {
      if (location.hash !== hashOf(route)) location.hash = hashOf(route);
    } catch {
    }
    render();
    window.scrollTo(0, 0);
  }
  function applyTheme() {
    const wish = app.data.settings.theme;
    const dark = wish === "dark" || wish === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.getElementById("theme-color")?.setAttribute("content", dark ? "#0E1012" : "#F5F6F7");
  }
  function viewHtml() {
    if (app.route.name === "uebersicht") return uebersicht(app);
    if (app.route.name === "einstellungen") return einstellungen(app);
    if (app.route.name === "training") return trainingView(app);
    if (app.route.name === "dashboard") return dashboard(app);
    if (app.route.name === "gewohnheit") return gewohnheit(app, app.route.id);
    return heute(app);
  }
  function bannerHtml() {
    const s = app.sync;
    if (s.mode === "db" || s.mode === "connecting") return "";
    if (s.mode === "slow") return '<p class="warn" role="status">Die Datenbank antwortet noch nicht. Was du jetzt einträgst, wird nachgetragen, sobald sie erreichbar ist.</p>';
    if (s.mode === "error") return '<p class="warn" role="status">Die Datenbank hat das Speichern abgelehnt. Deine Einträge liegen im Moment nur auf diesem Gerät.</p>';
    if (!app.persistent) return '<p class="warn" role="status">Dieser Browser speichert gerade nichts. Deine Einträge bleiben nur, solange die Seite offen ist.</p>';
    return "";
  }
  function shellHtml() {
    if (app.ui.welcome) return startView();
    const section2 = app.route.name === "gewohnheit" ? "heute" : app.route.name;
    const cur = (name) => section2 === name ? ' aria-current="page"' : "";
    const tabs = [["heute", "Heute", icon.today()], ["uebersicht", "Übersicht", icon.overview()], ["training", "Training", icon.training()], ["dashboard", "Dashboard", icon.dashboard()], ["einstellungen", "Einstellungen", icon.settings()]];
    const snack = app.ui.snack ? `<div class="snack"><p>${esc(app.ui.snack.text)}</p>${app.ui.snack.noteFor ? `<button data-action="note" data-id="${app.ui.snack.noteFor.id}" data-day="${app.ui.snack.noteFor.day}">Notiz</button>` : ""}${app.ui.snack.undo ? '<button data-action="undo">Rückgängig</button>' : ""}</div>` : "";
    return `<div class="shell">
<header class="topbar"><p class="brand">Gewohnheiten</p>
<nav class="topnav" aria-label="Bereiche">${tabs.map(([n, l]) => `<button data-action="go" data-route="${n}"${cur(n)}>${l}</button>`).join("")}</nav>
<p class="topdate">${longDate(app.today)}</p></header>
${bannerHtml()}
<main>${viewHtml()}</main>
<div class="snack-wrap" aria-live="polite">${snack}</div>
<nav class="tabbar" aria-label="Bereiche"><div class="tabbar-inner">${tabs.map(([n, l, i]) => `<button class="tab" data-action="go" data-route="${n}"${cur(n)}>${i}${l}</button>`).join("")}</div></nav>
</div>`;
  }
  function focusKey(el) {
    if (!el?.dataset?.action) return null;
    const d = el.dataset;
    return `[data-action="${d.action}"]${d.id ? `[data-id="${d.id}"]` : ""}${d.day ? `[data-day="${d.day}"]` : ""}${d.route ? `[data-route="${d.route}"]` : ""}`;
  }
  function render() {
    const key = root.contains(document.activeElement) ? focusKey(document.activeElement) : null;
    applyTheme();
    root.innerHTML = shellHtml();
    if (key) root.querySelector(key)?.focus({ preventScroll: true });
  }
  function renderLayer(focusSelector) {
    const sheet = app.ui.sheet;
    const draw = { habit: habitForm, amount: amountSheet, note: noteSheet, sprint: sprintForm, ...data.sheets, ...garmin.sheets, ...training.sheets };
    layer.innerHTML = sheet ? draw[sheet.kind](app, sheet) : "";
    document.body.style.overflow = sheet ? "hidden" : "";
    if (sheet && focusSelector) {
      const el = layer.querySelector(focusSelector);
      el?.focus();
      if (el?.select && sheet.kind === "amount") el.select();
    }
  }
  function apply(op) {
    flushQuiet();
    const before = app.data;
    app.data = op(before);
    app.persistent = store.save(app.data);
    sync.changed(op, before, app.data);
    render();
  }
  var quietOps = [];
  var quietBase = null;
  var quietTimer = null;
  function applyQuiet(op) {
    if (!quietOps.length) quietBase = app.data;
    quietOps.push(op);
    app.data = op(app.data);
    clearTimeout(quietTimer);
    quietTimer = setTimeout(flushQuiet, 800);
  }
  function flushQuiet() {
    clearTimeout(quietTimer);
    if (!quietOps.length) return;
    const ops = quietOps;
    quietOps = [];
    app.persistent = store.save(app.data);
    sync.changed((s) => ops.reduce((x, o) => o(x), s), quietBase, app.data);
  }
  function showSnack(text, undo, noteFor) {
    clearTimeout(snackTimer);
    app.ui.snack = { text, undo, noteFor };
    snackTimer = setTimeout(() => {
      app.ui.snack = null;
      render();
    }, 6e3);
  }
  function openSheet(sheet, focusSelector) {
    app.ui.sheet = sheet;
    renderLayer(focusSelector);
  }
  function closeSheet() {
    app.ui.sheet = null;
    renderLayer();
  }
  var data = createDataController({ app, apply, flushQuiet, go, render, openSheet, closeSheet, showSnack });
  var garmin = createGarminController({ app, apply, render, showSnack, openSheet, renderSheet: () => renderLayer(), storage: browserStorage(), available: Boolean(examples) });
  var training = createTrainingController({ app, root, apply, applyQuiet, flushQuiet, render, renderLayer, openSheet, closeSheet, showSnack });
  function setValue(habit, day, value, verb, note, choice) {
    const entries = entriesOf(app.data, habit.id);
    const undo = { id: habit.id, day, prev: valueOn(entries, day), prevNote: noteOn(entries, day) };
    const done = isDone(habit, value, targetOn(habit, day));
    showSnack(`${habit.name} ${verb}`, undo, done ? { id: habit.id, day } : null);
    apply((s) => {
      const next = setEntry(s, habit.id, day, value);
      const noted = note === void 0 ? next : setNote(next, habit.id, day, note);
      return choice === void 0 ? noted : setChoice(noted, habit.id, day, choice);
    });
  }
  function openNote(id, day) {
    const text = noteOn(entriesOf(app.data, id), day);
    clearTimeout(snackTimer);
    app.ui.snack = null;
    render();
    openSheet({ kind: "note", habitId: id, day, text, had: Boolean(text), choice: choiceOn(entriesOf(app.data, id), day), choiceAdding: false, choiceNew: "" }, "#f-note");
  }
  function pickedChoice(sheet) {
    const typed = sheet.choiceAdding ? String(sheet.choiceNew ?? "").trim() : "";
    if (typed) apply((s) => addChoiceOption(s, sheet.habitId, typed));
    return typed || sheet.choice || "";
  }
  function saveNote(text) {
    const sheet = app.ui.sheet;
    const { habitId, day } = sheet;
    const choice = getHabit(app.data, habitId)?.choice ? pickedChoice(sheet) : void 0;
    closeSheet();
    app.ui.detailTab = "notizen";
    apply((s) => {
      const noted = setNote(s, habitId, day, text);
      return choice === void 0 ? noted : setChoice(noted, habitId, day, choice);
    });
  }
  function saveSprint() {
    const sheet = app.ui.sheet;
    const habit = getHabit(app.data, sheet.habitId);
    const d = sheet.draft;
    const input = { start: sprintStart(d, app.today), days: parseNumber(d.len) ?? 0, target: parseNumber(d.target) ?? 0, schedule: sprintScheduleOf(d) };
    sheet.errors = validateSprint(habit, input, app.today);
    if (Object.keys(sheet.errors).length) return renderLayer();
    const fresh = createSprint(habit, input);
    closeSheet();
    app.ui.detailTab = "sprints";
    apply((s) => addSprint(s, habit.id, fresh));
  }
  function toggle(id, day) {
    const habit = getHabit(app.data, id);
    if (!habit) return;
    const done = doneOn(habit, entriesOf(app.data, id), day);
    setValue(habit, day, done ? 0 : targetOn(habit, day), done ? "zurückgenommen" : "abgehakt");
  }
  function openAmount(id, day) {
    const habit = getHabit(app.data, id);
    if (!habit) return;
    const entries = entriesOf(app.data, id);
    const value = valueOn(entries, day);
    openSheet({ kind: "amount", habitId: id, day, text: value ? formatNumber(value) : "", note: noteOn(entries, day), choice: choiceOn(entries, day), choiceAdding: false, choiceNew: "", error: "" }, "#f-amount");
  }
  function saveAmount() {
    const sheet = app.ui.sheet;
    const habit = getHabit(app.data, sheet.habitId);
    const value = sheet.text.trim() === "" ? 0 : parseNumber(sheet.text);
    if (value === null) {
      sheet.error = "Das ist keine Zahl. Beispiel: 6.480 oder 1,5.";
      return renderLayer("#f-amount");
    }
    closeSheet();
    setValue(habit, sheet.day, value, "gespeichert", sheet.note, habit.choice ? pickedChoice(sheet) : void 0);
  }
  function saveHabit() {
    const sheet = app.ui.sheet;
    const d = sheet.draft;
    const input = {
      name: d.name,
      type: d.type,
      target: parseNumber(d.target) ?? 0,
      unit: d.unit,
      schedule: d.kind === "weekdays" ? { kind: "weekdays", days: d.days } : d.kind === "weekly" ? { kind: "weekly", times: d.times } : { kind: "daily" },
      // Ein getippter, noch nicht hinzugefügter Eintrag zählt mit.
      choice: d.choiceOn ? { label: d.choiceLabel, options: [...d.choiceOptions, d.choiceNew] } : void 0
    };
    sheet.errors = validateHabit(input);
    if (d.choiceOn && !cleanChoice(input.choice)) sheet.errors.choice = "Die Liste braucht mindestens einen Eintrag.";
    if (Object.keys(sheet.errors).length) return renderLayer();
    const id = sheet.editId;
    const fresh = id ? null : createHabit(input, app.today);
    closeSheet();
    apply((s) => id ? updateHabit(s, id, input) : addHabit(s, fresh));
  }
  function pickShift(n) {
    if (app.ui.pickMode === "woche") {
      app.ui.day = shiftWeek(app.ui.day, n);
      app.ui.pickMonth = app.ui.day;
    } else app.ui.pickMonth = shiftMonth(app.ui.pickMonth, n);
    render();
  }
  var actions = {
    go: (el) => go({ name: el.dataset.route }),
    open: (el) => go({ name: "gewohnheit", id: el.dataset.id }),
    toggle: (el) => toggle(el.dataset.id, el.dataset.day),
    amount: (el) => openAmount(el.dataset.id, el.dataset.day),
    cell: (el) => {
      const habit = getHabit(app.data, el.dataset.id);
      if (habit?.type === "amount") openAmount(habit.id, el.dataset.day);
      else toggle(el.dataset.id, el.dataset.day);
    },
    undo: () => {
      const u = app.ui.snack?.undo;
      clearTimeout(snackTimer);
      app.ui.snack = null;
      if (u) apply((s) => setNote(setEntry(s, u.id, u.day, u.prev), u.id, u.day, u.prevNote));
      else render();
    },
    note: (el) => openNote(el.dataset.id, el.dataset.day),
    "note-delete": () => saveNote(""),
    tab: (el) => {
      app.ui.detailTab = el.dataset.tab;
      render();
    },
    "sprint-new": (el) => openSheet({ kind: "sprint", habitId: el.dataset.id, draft: sprintDraft(getHabit(app.data, el.dataset.id), app.today), errors: {} }),
    "sprint-days": (el) => {
      app.ui.sheet.draft.len = el.dataset.days;
      renderLayer(`[data-days="${el.dataset.days}"]`);
    },
    "sprint-mode": (el) => {
      app.ui.sheet.draft.startMode = el.dataset.mode;
      renderLayer(`[data-action="sprint-mode"][data-mode="${el.dataset.mode}"]`);
    },
    "sprint-ask": () => {
      app.ui.sprintConfirm = true;
      render();
    },
    "sprint-keep": () => {
      app.ui.sprintConfirm = false;
      render();
    },
    "sprint-end": (el) => {
      app.ui.sprintConfirm = false;
      const { id, sprint } = el.dataset;
      apply((s) => endSprint(s, id, sprint, app.today));
    },
    "sprint-delete": (el) => {
      app.ui.sprintConfirm = false;
      const { id, sprint } = el.dataset;
      apply((s) => removeSprint(s, id, sprint));
    },
    "pick-day": (el) => {
      app.ui.day = el.dataset.day;
      app.ui.pickMonth = el.dataset.day;
      render();
    },
    "pick-mode": (el) => {
      app.ui.pickMode = el.dataset.mode;
      app.ui.pickMonth = app.ui.day;
      render();
    },
    "dash-period": (el) => {
      app.ui.dashPeriod = el.dataset.period;
      render();
    },
    // Aus der Übersicht zu einem Tag springen: Er wird unter "Heute" geöffnet, in derselben Ansicht (Woche oder Monat).
    "jump-day": (el) => {
      app.ui.day = el.dataset.day;
      app.ui.pickMonth = el.dataset.day;
      app.ui.pickMode = app.ui.mode;
      go({ name: "heute" });
    },
    "pick-today": () => {
      app.ui.day = app.today;
      app.ui.pickMonth = app.today;
      render();
    },
    "pick-prev": () => pickShift(-1),
    "pick-next": () => pickShift(1),
    install: () => install.request(),
    ...data.actions,
    ...garmin.actions,
    ...training.actions,
    fold: () => {
      app.ui.showDone = !app.ui.showDone;
      render();
    },
    new: () => openSheet({ kind: "habit", editId: null, draft: draftFrom(null), errors: {}, confirmDelete: false }, "#f-name"),
    edit: (el) => openSheet({ kind: "habit", editId: el.dataset.id, draft: draftFrom(getHabit(app.data, el.dataset.id)), errors: {}, confirmDelete: false }),
    close: closeSheet,
    backdrop: (el, event) => {
      if (event.target === el) closeSheet();
    },
    "draft-type": (el) => {
      app.ui.sheet.draft.type = el.dataset.type;
      renderLayer(el.dataset.type === "amount" ? "#f-target" : null);
    },
    "draft-choice": () => {
      const d = app.ui.sheet.draft;
      d.choiceOn = !d.choiceOn;
      if (d.choiceOn && !d.choiceOptions.length && /ausdauer|cardio/i.test(d.name)) Object.assign(d, { choiceLabel: d.choiceLabel || CARDIO_CHOICE.label, choiceOptions: [...CARDIO_CHOICE.options] });
      delete app.ui.sheet.errors.choice;
      renderLayer('[data-action="draft-choice"]');
    },
    "draft-choice-add": () => {
      const d = app.ui.sheet.draft;
      const text = d.choiceNew.trim();
      if (text && !d.choiceOptions.includes(text)) d.choiceOptions.push(text);
      d.choiceNew = "";
      delete app.ui.sheet.errors.choice;
      renderLayer("#f-choice-new");
    },
    "draft-choice-drop": (el) => {
      app.ui.sheet.draft.choiceOptions.splice(Number(el.dataset.i), 1);
      renderLayer("#f-choice-new");
    },
    // Beim Eintragen: eigenen Eintrag in die Liste der Gewohnheit aufnehmen und gleich wählen
    "choice-add": () => {
      const sheet = app.ui.sheet;
      const text = String(sheet.choiceNew ?? "").trim();
      if (!text) return renderLayer("#f-choice-new");
      apply((s) => addChoiceOption(s, sheet.habitId, text));
      Object.assign(sheet, { choice: text, choiceAdding: false, choiceNew: "" });
      renderLayer("#f-choice");
    },
    "draft-kind": (el) => {
      app.ui.sheet.draft.kind = el.dataset.kind;
      renderLayer(`[data-kind="${el.dataset.kind}"]`);
    },
    "draft-day": (el) => {
      const d = app.ui.sheet.draft;
      const n = Number(el.dataset.day);
      d.days = d.days.includes(n) ? d.days.filter((x) => x !== n) : [...d.days, n];
      renderLayer(`[data-action="draft-day"][data-day="${n}"]`);
    },
    "draft-times": (el) => {
      const d = app.ui.sheet.draft;
      d.times = Math.max(1, Math.min(7, d.times + Number(el.dataset.step)));
      renderLayer(`[data-action="draft-times"][data-step="${el.dataset.step}"]`);
    },
    "amount-add": (el) => {
      const sheet = app.ui.sheet;
      sheet.text = formatNumber((parseNumber(sheet.text) ?? 0) + Number(el.dataset.step));
      sheet.error = "";
      renderLayer("#f-amount");
    },
    "amount-goal": () => {
      const sheet = app.ui.sheet;
      const habit = getHabit(app.data, sheet.habitId);
      closeSheet();
      setValue(habit, sheet.day, targetOn(habit, sheet.day), "abgehakt", sheet.note);
    },
    pause: () => {
      const habit = getHabit(app.data, app.ui.sheet.editId);
      closeSheet();
      apply((s) => setPaused(s, habit.id, !habit.paused));
    },
    resume: (el) => apply((s) => setPaused(s, el.dataset.id, false)),
    "delete-ask": () => {
      app.ui.sheet.confirmDelete = true;
      renderLayer('[data-action="delete-no"]');
    },
    "delete-no": () => {
      app.ui.sheet.confirmDelete = false;
      renderLayer('[data-action="delete-ask"]');
    },
    "delete-yes": () => {
      const id = app.ui.sheet.editId;
      closeSheet();
      app.ui.snack = null;
      apply((s) => removeHabit(s, id));
      go({ name: "heute" });
    },
    theme: (el) => apply((s) => setTheme(s, el.dataset.theme)),
    mode: (el) => {
      app.ui.mode = el.dataset.mode;
      render();
    },
    "week-prev": () => {
      app.ui.week = shiftWeek(app.ui.week, -1);
      render();
    },
    "week-next": () => {
      app.ui.week = shiftWeek(app.ui.week, 1);
      render();
    },
    "month-prev": () => {
      app.ui.month = shiftMonth(app.ui.month, -1);
      render();
    },
    "month-next": () => {
      app.ui.month = shiftMonth(app.ui.month, 1);
      render();
    },
    "dmonth-prev": () => {
      app.ui.detailMonth = shiftMonth(app.ui.detailMonth, -1);
      render();
    },
    "dmonth-next": () => {
      app.ui.detailMonth = shiftMonth(app.ui.detailMonth, 1);
      render();
    }
  };
  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el || el.disabled) return;
    actions[el.dataset.action]?.(el, event);
  });
  document.addEventListener("input", (event) => {
    if (training.onInput(event) || garmin.onInput(event)) return;
    const field = event.target.dataset?.field;
    const sheet = app.ui.sheet;
    if (!field || !sheet) return;
    const own = { amount: { amount: "text", note: "note", choiceNew: "choiceNew" }, note: { note: "text", choiceNew: "choiceNew" } }[sheet.kind];
    if (own) sheet[own[field] ?? field] = event.target.value;
    else if (sheet.draft) sheet.draft[field] = event.target.value;
    else sheet[field] = event.target.value;
    if (sheet.error) {
      sheet.error = "";
      event.target.closest(".field")?.querySelector(".error")?.remove();
    }
    if (sheet.errors?.[field]) {
      delete sheet.errors[field];
      event.target.closest(".field")?.querySelector(".error")?.remove();
    }
    if (sheet.kind === "sprint") {
      const fresh = document.createElement("div");
      fresh.innerHTML = sprintForm(app, sheet);
      const now = layer.querySelector(".summary");
      const next = fresh.querySelector(".summary");
      if (now && next) now.replaceWith(next);
      else if (now) now.remove();
      else if (next) layer.querySelector(".page-body").append(next);
      layer.querySelectorAll('[data-action="sprint-days"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.days === sheet.draft.len)));
    }
  });
  function onEntryChoice(event) {
    if (event.target.dataset?.change !== "entry-choice") return false;
    const sheet = app.ui.sheet;
    if (event.target.value === CHOICE_NEW) {
      sheet.choiceAdding = true;
      renderLayer("#f-choice-new");
    } else {
      Object.assign(sheet, { choice: event.target.value, choiceAdding: false });
      renderLayer("#f-choice");
    }
    return true;
  }
  document.addEventListener("change", (event) => onEntryChoice(event) || data.onChange(event) || garmin.onChange(event) || training.onChange(event));
  var forms = { habit: saveHabit, amount: saveAmount, note: () => saveNote(app.ui.sheet.text), sprint: saveSprint, ...training.forms };
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    forms[event.target.dataset.form]?.();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && app.ui.sheet) closeSheet();
  });
  window.addEventListener("hashchange", () => {
    const route = parseHash(location.hash);
    if (hashOf(route) === hashOf(app.route)) return;
    app.route = route;
    if (route.name === "gewohnheit") app.ui.detailMonth = app.today;
    render();
    window.scrollTo(0, 0);
  });
  function checkDay() {
    const now = today();
    if (now === app.today) return;
    if (app.ui.day === app.today) {
      app.ui.day = now;
      app.ui.pickMonth = now;
    }
    app.today = now;
    app.ui.week = now;
    app.ui.month = now;
    app.ui.detailMonth = now;
    render();
  }
  document.addEventListener("visibilitychange", () => {
    checkDay();
    if (document.hidden) flushQuiet();
    else garmin.auto();
  });
  window.addEventListener("pagehide", flushQuiet);
  training.startClock();
  setInterval(checkDay, 6e4);
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  app.route = parseHash(location.hash);
  render();
  sync.start();
  garmin.auto();
  install.start();
})();
