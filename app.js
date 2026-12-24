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
      schedule: cleanSchedule(input.schedule)
    };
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
      habits: state.habits.map((h) => h.id === id ? { ...h, ...cleanFields(input), updatedAt: now } : h)
    };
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
    if (value > 0) mine[day] = { ...mine[day], v: value, t: now };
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
  var texts = (list2, max) => Array.isArray(list2) && list2.every((t) => isText(t, max));
  function validSchedule(s) {
    if (s?.kind === "daily") return true;
    if (s?.kind === "weekdays") return Array.isArray(s.days) && s.days.length > 0 && s.days.every((d) => isCount(d, 0, 7));
    if (s?.kind === "weekly") return isCount(s.times, 1, 7);
    return false;
  }
  var validSprint = (s) => isObject(s) && isId(s.id) && isDay(s.start) && isCount(s.days, 1, 365) && optional(s.target, (t) => isNum(t) && t > 0) && optional(s.schedule, validSchedule) && optional(s.endedAt, isDay);
  var validHabit = (h) => isObject(h) && isId(h.id) && isText(h.name, 200) && h.name.trim() !== "" && ["check", "amount"].includes(h.type) && validSchedule(h.schedule) && isDay(h.createdAt) && isNum(h.target) && h.target > 0 && optional(h.unit, (u) => isText(u, 100));
  var validEntry = (e) => isObject(e) && isNum(e.v) && optional(e.t, isNum) && optional(e.n, (n) => isText(n, 2e3));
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
    const list2 = (x, valid) => Array.isArray(x) ? x.filter(valid) : [];
    const training2 = {
      custom: list2(t.custom, validExercise),
      videos: filterObject(t.videos, ([id, url]) => isId(id) && isText(url, 500) && /^https:\/\/\S+$/.test(url)),
      plans: list2(t.plans, validPlan),
      sessions: list2(t.sessions, (s) => validSession(s) && isNum(s.end)),
      active: validSession(t.active) && t.active.end === null ? t.active : null
    };
    return { v: SCHEMA, habits, entries, settings: { theme }, training: training2 };
  }

  // src/core/store.js
  var STORAGE_KEY = "habit-tracker.v1";
  function createStore(storage, seed = null) {
    let persistent = Boolean(storage);
    return {
      get persistent() {
        return persistent;
      },
      load() {
        try {
          const saved = storage.getItem(STORAGE_KEY);
          if (saved === null && seed) {
            const start = normalize(seed);
            this.save(start);
            return start;
          }
          return normalize(JSON.parse(saved));
        } catch {
          return emptyState();
        }
      },
      save(state) {
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(state));
          persistent = true;
        } catch {
          persistent = false;
        }
        return persistent;
      }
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
  function finishSession(state, now = Date.now()) {
    return change(state, (t) => {
      if (!t.active) return t;
      const sets = t.active.sets.filter((s) => s.done || s.w !== null || s.r !== null).map((s) => ({ ...s, done: true }));
      return { ...t, active: null, sessions: [...t.sessions, { ...t.active, sets, end: now }] };
    });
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
  function clock(ms) {
    const s = Math.max(0, Math.floor(ms / 1e3));
    const two = (n) => String(n).padStart(2, "0");
    const h = Math.floor(s / 3600);
    return h ? `${h}:${two(Math.floor(s % 3600 / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
  }

  // src/core/backup.js
  var CSV_COLUMNS = ["Bereich", "Datum", "Gewohnheit", "Wert", "Einheit", "Ziel", "Rhythmus", "Notiz", "Plan", "Übung", "Satz", "Gewicht (kg)", "Wiederholungen", "Dauer (min)", "Bis", "Daten"];
  var number = (n) => typeof n === "number" && Number.isFinite(n) ? String(n).replace(".", ",") : "";
  function exportRows(state) {
    const rows = [];
    const add = (row2) => rows.push(CSV_COLUMNS.map((column) => row2[column] ?? ""));
    const habits = [...state.habits].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));
    for (const h of habits) {
      add({ Bereich: "Gewohnheit", Datum: h.createdAt, Gewohnheit: h.name, Einheit: h.unit, Ziel: number(h.target), Rhythmus: scheduleText(h.schedule), Notiz: h.paused ? "pausiert" : "" });
    }
    for (const h of habits) {
      for (const day of Object.keys(state.entries[h.id] ?? {}).sort()) {
        const entry = state.entries[h.id][day];
        add({ Bereich: "Eintrag", Datum: day, Gewohnheit: h.name, Wert: number(entry.v), Einheit: h.unit, Notiz: entry.n });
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
    return Object.entries(entries).filter(([day, e]) => day.startsWith(prefix) && e.n).sort(([a], [b]) => a < b ? 1 : -1).map(([day, e]) => ({ day, value: e.v, text: e.n }));
  }
  function noteCount(entries) {
    return Object.values(entries).filter((e) => e.n).length;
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
    const built = up.time ? new Date(up.time).toLocaleString("de-DE", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    const updateBlock = !up.available ? "" : `<div class="stack"><h2 class="label">Version</h2>
<div class="card lines"><div><p>Stand</p><p class="hint u-right">${built}</p></div></div>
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
<label class="secondary filebtn"><input class="sr" type="file" accept=".csv,text/csv,text/plain" data-change="restore-file">Aus Sicherung wiederherstellen</label>
<p class="hint u-inset">Wähle eine Datei, die diese App exportiert hat. Vor dem Ersetzen siehst du, was darin steht.</p></div>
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
      "restore-yes": () => {
        const restored = app2.ui.sheet?.state;
        if (!restored) return;
        closeSheet2();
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
    const weekly = weeklyOn(habit, day);
    if (doneOn(habit, entries, day)) return "done";
    if (habit.type === "amount" && valueOn(entries, day) > 0) return "partial";
    if (day > today2) return weekly || isFixedDue(habit, day) ? "future" : "notdue";
    if (day === today2) {
      if (weekly) return weeklyMet(habit, entries, day) ? "notdue" : "open";
      return isFixedDue(habit, day) ? "open" : "notdue";
    }
    if (!weekly && isFixedDue(habit, day) && day >= firstDay(habit, entries)) return "missed";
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
    training: () => svg(22, 2, '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>'),
    settings: () => svg(22, 2, '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>')
  };

  // src/ui/gewohnheit.js
  function kpi(big, small, label) {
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
    const rows = notes.map((n) => `<button class="note" data-action="note" data-id="${habit.id}" data-day="${n.day}" aria-label="Notiz vom ${dayOfMonth(n.day)}. ${monthName(n.day)} bearbeiten"><span>${shortDate(n.day)}${unit(n.value)}</span><p>${esc(n.text)}</p></button>`).join("");
    const todayDone = valueOn(entries, app2.today) > 0;
    return `<p class="label u-pad-top">${monthLabel(month)}</p>
${notes.length ? `<div class="card">${rows}</div>` : `<p class="hint u-pad-s">Keine Notizen im ${monthName(month)}. Nach dem Abhaken kannst du eine hinterlegen.</p>`}
${todayDone ? `<button class="textbtn u-inset-s" data-action="note" data-id="${habit.id}" data-day="${app2.today}">${icon.plus()}Notiz für heute</button>` : ""}`;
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
    const third = month.due === null ? kpi(month.done, "Mal", `Im ${monthName(today2)}`) : kpi(month.done, `von ${month.due}`, `Im ${monthName(today2)}`);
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
<div class="kpis u-inset-s">${kpi(now, streakUnit(habit, now), "Aktuelle Serie")}${kpi(best, streakUnit(habit, best), "Längste Serie")}${third}</div>
${facts.length ? `<p class="hint u-subline">${facts.join(", ")}.</p>` : ""}
${calendar(app2, habit, entries)}
${heat(app2, habit, entries)}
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
    if (!habit) return { name: "", type: "check", target: "", unit: "", kind: "daily", days: [0, 1, 2, 3, 4], times: 3 };
    const s = habit.schedule;
    return {
      name: habit.name,
      type: habit.type,
      target: habit.type === "amount" ? formatNumber(habit.target) : "",
      unit: habit.unit,
      kind: s.kind,
      days: s.kind === "weekdays" ? [...s.days] : [0, 1, 2, 3, 4],
      times: s.kind === "weekly" ? s.times : 3
    };
  }
  var err = (errors, key) => errors[key] ? `<p class="error" role="alert">${errors[key]}</p>` : "";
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
<button type="submit" class="primary">Notiz speichern</button>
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

  // src/core/remote.js
  var clean = (value) => JSON.parse(JSON.stringify(value));
  function stateToDocs(state) {
    var _a;
    const docs = /* @__PURE__ */ new Map();
    docs.set("settings", { kind: "settings", theme: state.settings.theme });
    for (const habit of state.habits) {
      docs.set(`habit_${habit.id}`, clean({ kind: "habit", ...habit }));
      const months = {};
      for (const [day, entry] of Object.entries(state.entries[habit.id] ?? {})) {
        (months[_a = day.slice(0, 7)] ?? (months[_a] = {}))[day] = entry;
      }
      for (const [month, days] of Object.entries(months)) {
        docs.set(`entries_${habit.id}_${month}`, clean({ kind: "entries", habitId: habit.id, month, days }));
      }
    }
    const t = state.training;
    if (t) {
      if (t.custom.length || Object.keys(t.videos).length) docs.set("training", clean({ kind: "training", custom: t.custom, videos: t.videos }));
      for (const plan of t.plans) docs.set(`plan_${plan.id}`, clean({ kind: "plan", ...plan }));
      for (const session of [...t.sessions, ...t.active ? [t.active] : []]) docs.set(`session_${session.id}`, clean({ kind: "session", ...session }));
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
      if (!before.has(id) || JSON.stringify(before.get(id)) !== JSON.stringify(data2)) sets.push({ id, data: data2 });
    }
    for (const id of before.keys()) {
      if (!after.has(id)) deletes.push(id);
    }
    return { sets, deletes };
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

  // src/core/images.js
  var IMAGES = {
    "bankdruecken": "data:image/webp;base64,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",
    "schraegbankdruecken": "data:image/webp;base64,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",
    "fliegende": "data:image/webp;base64,UklGRvQeAABXRUJQVlA4IOgeAABQmgCdASrkAaAAPslapk4npL+1KHNsg/AZCWQHApgF4SIFOQufVP2k+B56PIfg7GyxE+0M2v3vvjf7X1j/370ovLW9c39W/7/qj/o/o+f+P1vf4f0meqa9BbzpfWk/yuPkTKetnFP8jlGYUO5k2PwzssfEf+h2An6z0QHhS+5TYbj9XlNVDOdMxaae9emnARYlrzieJ3v3J+8E7pAO99B50OuM3JdbmRd3J1iaojrkv+EwFLxEXFWew0O6DlgXUOYjupDKzSJDi+RQWgrzBD3WqQI0wgBSJbzkBo5isohgZOZDNIjuecZ9NEd1C6+qNU9AdgBbaHd8k9QCJ/lSIdjUJ3xBA5EPy+6z/k7AbP1Ba+FWsWMRKsxF5XOtN6yjwT3wC0WcKTfDM8iFVD93TWsbVLw1PxpXfP8n8pHmc+lvu9dnW7SJ+xL56tcruEsW5mdvBGBB3W3U2+UxHQSDkomfU74PmSiygudCzn1t7KxtfKNi9uK2r36G5I4Rm2aWwz5ZW+xULx44lAx2P8g/pvId3Lsi/RaPWpEZ2XsbDYeD47HZxWydHhwcF9zYCaQG3+vLH8VUMBS788mr9AeSrYuD688C8QteLUCSylw0bSyQYojIbxV5aN76iOYN29A3PcaJkyi1gre2qrhiBYo6FLnjFPhxemn/tX+qXyNg0B+eqLm+SjAwxeRT0dKu9exRZ4r+9HR5n49uy6wxXtPCy/e9VlTFSOolwlDE2ktZ06gLozRH91qfTsOnqXv5WEofmaeCvHno07QyDE+HFTEG//s6AbUOCLwpTooX8Ga+qFi/xSDkwpKAwB2rI7Ifnnn6k5RIjG3a/HNaGtNnMJOAMhbJOXVlS8DYlE/FPARSpH04mQXmg6qbZpgrlLetAvJmTPgmLy/zKKmV/VTmIUi6NqT+5PsUTGiekh0qT8I5y0vmO5G7yYYMnDSHv0HJ7E+aY0dzpUQ4vTV/XcdR5BdOrUrJ8aT7/kq+rXKjFRvGpLfrHYZnBq++lmBq6XFB4HV0n5k09F8PY/nY7KCmh9eZ9NqphQS4Tj+hVNv2DWq1vEqW4Nmu11r0QNcxkeTvqY8zN6yrLeOeSmt5+WxeBtnOP4REYHoZuO5H5eoOJu2SbVCIbU9vMsJfKZMpy8ZbQUJ86QLZCo8f42L1ZP+4FzD6NhDHMU9UhjYcvxg2ZvPq1YLWpkh+4TfSSqWOT4RGbZMLK3vzX/dnT4XpdEja87fwK2raNBW8vh9sRxdqeCupGHoanabhoN8YUhoVW/+ChN0BKpvoneLmwLbtw6ipWNKeWAfiHszl+OUTjyMSE09sYEgRMH2tFTj7H7w4XQqW0jgg/Q+VhbZpKYvrYqizDq9kqtSMIPdGUrrKUytzqg8paDT6myp7JNlVkrGtsCr14YbE0OionqT0t0aov+7C3kFMeSbZCY5I+VGEPvYzQSAYGrmSUu+a6koTIw3QuRGNQSt0JwfCW0HiPtuQzpv+hUjRkW/9pXuC+naWk4eQfo06mVCvTrXIsAkmgalACbAqhsAUVXHClVU4cyFohdu16/x/Ts9DFDn5/2wy4P5yhTDQfRHHP0GRyjeZR8gOGHMLOqP0J3zB8I9yfU9fvmoQjO8Kp43USiYRb2ZhCzGWeOgLSfCfsR1GP92Zai+VB1GgAP7tlH9bQuyL6egqUwflAYxnpX/vJipRZM1UukV83x2kGGdHG4rL6eLmoLABtmDJ7pCzS0EU8ZPu/kmdUetgyY6+FXNn2NYjqVFPJBAXwWQsVM0bZAIcCfAvTSI8/z9shWW9bvV71ffpQrdXKsW6h5w4to4Ms+tEi1rgR942f0H7JECGFsL33FGNpR9vIGzycBaGEbH6MD6sPEihnMWtxOch5MlKE5DeecMKxUEy0xk/EHDvzXlMarFpi5LNmrDrFOPgDhCUN6+oUodnDlV5ZQ2t5xeUwaghzUjcuPhcwSu8QZFAhXwVZ9cX8gPwTBQu+S5SY6hatz3EXi+RrXqaH/6AcXuT+IT8MiFJ+fuD8VUkQtVEi+LAs/7I/+BrYAbcWUYffIGHXlyhhKeLbU0qrKOs0j2cUjOIutHA2q31unmXBzBROIIasQGzFb7/Ve2vleI3Rw3GxxW4zuAqH/VizXSCh5Z3TGwPBqdPNKNHLzvYYFsj4xcklwI3HPjXL7z838F2ehDeRfBM7NJelnRDwOb+SNL6G7m79g2RdUXPrnEsJD6wQ+8zci6LCVvtvKEFVpn87Vsuu9WNvjCQnuzrH+L/7AzcRQHbDeONH36CHVFWQalImKnQGCiyJ8lNhN8XFu+nW072eoMnnd4R8tQNKc0Lddxh5LDdgd19aweVipLbVKVutC8YOBk7JjRh6a9PdgjLr+WIFtAR6SFxjoJV//eHLSEIUts6IyTe6Foq8M/9OG8/FK+AH3d8zWmFRD/euLpLojBOJTcEYHV/3tz//iZIxGbjzbga7zUtbIP+1DM9MmE1tPuWJ0h3z1xk9NxdSk2XE+rFOi1n8mUh55OOv8/Tuy8mucvCjgQV8YMrsKs2v5zbN3BRXNBMVDwBPoL60h6nMDrJiihvTcGgswe+zNHO4J6ZGVqKBYtvmKqWfCXfIpVrq9F9ZJbf/IC/nWkQntaSJbtwNIaiWe47oOLv9741k80135pByOR0B7xGP2A4msOEn4b2ioGl8HIl80lHFry+RVIUnlQyh8+z/nl2lT2U4oMfE5y3ia9P0SGwcW53BWFOH6o62Ve25wIiTnkUy/R52YjV1OUec1Puwidzm0sRlZNERk031LALi8ENb551yq4Ua0AGjS4yGF6tZ5HS48EG9oq42rM3pyIGvOJ8wzHBC1Fbn8dGUzP0NF5kH3KkVXt7+A+SM6KsOg865Ka4rpuPxMsTgehMdQI+cLq370bWJsX5yod7b6S2j8gpScODeAMfz7mVu719v18GTrZWiDjVbXQjO4R7uY8aT2RYmzOG95YRNBR+2ukUYqPQiB8hEDf58vRr0fupkV1solJGCk175SFKhkWptWnE4Kq64ey6kzzS/GFYPkD7xTbjxCwLHJMDQwjtvZPaJXsc0CUMneahBg7Is9w+0RpreIjvzokj5v1nY/LzxHvorZUsxIJsovC2sIuPn762o3xsFPbCcChkVOB/KIOgWWom0C7PdnFEqSW208tekOlqpF7xdeJHBL43ZSffz47RsVEJk5HP8BD/2ya7WChwPQply1sMeORTbKQdOIJrKKOxQ+z1LaZodDi4I5hPQUovg4PMhtumzeUvWmdq1Bkf0X20RBrDSImCX0r70RYQaBzdO5O+Ljn9fedj55NHXNRAPbCMWOWz1p94apRj/fqSv8tOYQcj+ZtNVtqt4sqWV2IJCT3XZrFwfSA2dIMloWUIKP511+tm611WCpeZYHnTPubLCwZ4hrVgnmFYF+8Dn5VqiXU1q5JnzmR0zyV1JB2k52Jmqf0ZRK2yFcnSVpz2TMCUbHTz3zPESbnHKgbuyPbRhSMjvnt//3U9gQM4sEGdABZhA56g4eX4qFX5PdcvBv/ytLzEuinWTyZhOLWa29c9b30TCqIcgA75LbpiakF6t58xqEE1k6/485gC4KuCba5eLz0rm+ogTEiPOArVbetdbRZF82XtwSBI66cpAQAN+c8WzwqXeUWYDztorKlPzbskWPcj82P6EC/l6j2yD8F0/mkdMMsI/9YGEHh/UsYBbxSSJOXa4Y/CP/5b5n/PbCrXFCuqsYJZkzUcBEwOOV8ioSU5Vmb9RpUD6DJZaBkQDsehjqvvkrrGP/EiAup5+gDwrsOo4e6XCzWVtsOXZ2hNx54IFQ3acrXGBVq34MSfXfskKi2f82cupibWTb+Jselx5h+YaDA6py3dcAc2EzJev3pU1izn1IUeQAdqacoNmg7dMbp9PVQyzYifBU7zrgmT8/Dk4B9fFNSR+d8HbwM1eMtkHr3cPHK/qohxOEpRAypJwj5R+VEB+awKczqbQC5I0QSYF4Am/67Kf7x6YiKS/Mow8as/ytNmetTyG18zmawMByneNMUeY240rQEPcmXXpqkdav3gxElw1blMOvFoNuuzwnR+bz6pnzKR13IGsKTtTDj6Mz3mqqWmZmdzQzly0vR1GDQayBMePgqFxR5xp4N8mvQxE8xJUSoVjrg1HxjqwripS7gdrf8C/2nBBQ3l0rjRvtVkjwyqy91WDSO+YkcO+KihuGEgwwyR5k9eM3ZJIdQcFcCa3hNvsRs5fz+mNWIN+ST2Ui14SD+icaL47854I/HRS9Noa7A+DnoDBZEfLS5z45NbtniYqFVTDMzDl2rY/orqBBlJGTZ0Vxdd25VuFGJaeZIEmyZhMxCeozz5gBC5s9hmQzczvmuXpM2eDan7hDoKXIUkEA1hljEBLql/BZgjsYXUWLumyb+7zVHoESHPtHlSKH2n0U3u4Dq/guAQtbWjuw8NmjopgTqHigqkZhLJkBu6qQ8fsXy8idc/f8ULUWSeaIEmoKxbTebM5I+9qIjjAOn2N/vVJsjtTqzXJtJxtcDVMaxYNuKTt3KXCLJZIWKLze4SF4aebsDuESUUeQqZq67HcHOjriqTozrxQwlP4qIxA6p9YBA8LHr1iDfzIuIXGap8GQEHKkXygmJ2cFCu4dG/8NnDP3O9ELHjZlq8wdzKCKfhrHOxBu2kI9U/D5DqM7x1Mq3s9fGz1Y6hi1tohU50RQzMbP5YgGXljxiPBE/rwedMDNvSEoCGY0obAo7pcIFcBaGX3AtTsDJUWb7+3cDa0J8umDm6eljr0Rzy6ak0vwa8ydaaN+n8H/+1EYlL1/SZV1JL3EcsA03Y8QSvVXrghGsSl2/1zOWtPmYjVhmC8FVBzsxXmnMZV1qtf93ziEFWWfWk+q4q2mQCC0XaHa6+79nXb3DfJMHyfzRzqTdpkUTuuK/TSVPIYAPKplnCxccCJ1hirWbfrnmNCl9p3ACATdbnlhqAq9G9ZNG/BhBB3FY0rbnO1dbEqubcVycA4YNSMEViub7Cc1oTx3cnU5Oi9T2txHq5JHI25arVC8XKIYs/fCv8vdyHdjUBh52Fp28OO4+OZ8kb5xJF354RoD7nmpV/i3ixGNWNORefU5jQa8lBp70I9nIvpmiVVg0zparOqLOutgP3lgtbu/bHufZEGMH1rk2yg0QKMK605uyETEdu89rKTbckl4UVzDv4oUt8cu2u5drb7Ki53ML/R7FbHB4S//W2+p7v1xSz/w418KvGQUl4s+FujGqT2l8vkPh3ZNiF7HypmEa5zipfU7e28BuOG6fQRivpUJgWxcmy0BBnc1b/+l8Hw41sLxyjKzC5q8347LrjQQzwybubPFcYHCe84heCyN9P2lvQuxaH4QUFlPRn7Osmls4U32Aw4qa2GAIvLKqQupvXcPg2gyjfENZuHjmdHGCUS87WPGBNS6vd4RA0xp4wpiMgp0OHxX8B9vjQ/i5yl6HIN7WaCPvMFXA36FV1dUYeWOjOsahsjTZU7k5PeU5aRpydhRVbWKlnR2f3MmNtapH1BYKRGbz2sbay+C/R+qOFdug5+uqeQZF7N1zBUeDzLbEaotPeMc0FiAgoUujPbwxHIJZTEj71mRzPH3rL1KZOZ7gfryslQoIHeZ0yiqGQ6Qe+y4IDu+r+Y39UcxZCbH6rMtqniRObeO/pWj18WuKNp/IzFSYt2SieJIG7ZAgVzOgjMrt5kok2eC5t7RoMlCM0m20+C8MrnKLa8tVJvni8oVp/AMtOe823kWVp4HUI85i5MT2rNHxAWjLdqJ3471Wn4Jmu2EBoeUbmAE9I5rAx7qZFdE2p55lFj7O6uzKpF65m0Mmt14Xz2mrHx3PWX5TNmXqiewlqj0bSYKS5GF2H0Stp9VdrrCRqezJcxcDCwVuwav/K3TkkmaFAilq/sbqtU0DUMLR3PIxH1x3q95xJ9sKTXrKLmkER8KIUuP8RKocJk+46JhyPWLmpw9K9rS+MughO4fRn0iJBHxOdaSJC+LNkMwZ22E1Fg/y1h8NWQS00gOoo0PtRzqE1y8F3cURYwmigGx+9m81kS1Gk8lKgGI+xCCTazvnP5dFjDtDjWrnLGX82lVPDVny+jmlvAnP//VS/F6Ci6t8QYagsD4b6V4D9TnFFGkdU3W2HzAunRisLtkP+lY+JF65nT7/k+gunNriCTzlVDJnjr82XbljbXJAHhs7kTtFZsPgbPBT1akYr16PVonA46Y3FjYm80ONhj+wglbnp+fBy2NWtJYqbSqJAxpgfYVlIhnyD/GIEcTs5dz9aSYbQnce457TWtU55hjaJ+uQlx9jNjto5e2D4SpDzKr7XV83TUsIUTey69XRlFPt+tn2AA0OFaQ5YKnE0J0uJ3dMpPiqGauhJ++eKFb5ZxNNXwnGyJd9PP+Md5i1omWJ/oPp0Obz4/tLKbS4/3rJJMKKI9NhGBGyFe2oSG1lcWIZGxvGbjIND1jixLh1eUbwYL2IHAxjuJDS2haR4omZ8ky7AAN4U/SMprcyztbu/vh7L0Iz/MPpd/RrpQuED3bgCEYG/SOLZcHDxXXi9FTV1Vyz/rRVbL7psu6JYjlqy1Rh501P5T8aIm6zbcJUz696IHTYe0fkszLWlcn1ass4Q4bvprcVljdVcKiHqHkBIDOZXZKuaTWLPma/463rUVVFea2NnhT9GLF/WfFA+RDwMR8fMjCTpFYhfRfnirH7Yjh7JNJEBNe0Vce7ODRtpf3tgyLYaK+mTlFAZaT1FmldtZDW9LSBPxU0vgkIEACtkZu/I4H4GnJ0iIY4KElSrabuh1Sd3IwAENUM1KA8A9f/K0Vs3+XrQ31sMaiwa3Hr4AFp0VBRMM8ZDk9sBqZVMrhms8Gu6owVJRZOpq3+igyGI30vUU76hfpo36Q0kUXDvTtqBh/dI168ZDaRmemSP/0sO/xTvEIE4L1iCWYTrCJLJ1aKrI8H7m1fz42sygE07PiWIOMBVz8YKfllzEr1r35BDV3/Y/A3MQjdNBia6lpTDksKFZook1UF1kINisamP5T6owA7YFnC2Mzl346l8T2YYrGhuht2i7cY/+m6tB7Gvxf6c4/aPsTiTqz3ZTpi5XOu1y7pgAM7GTmTxcvShqyMy+abIu4QOZSBNwdZeYegiOZUrdu10orZaLyDgiCVpgS8YGyAVJtVPYPxT7Tw5kp54qhjSnA2oU09nnpPeQuP5s8TmQgEz5JxQbq5UsGfGt1uO/i5SCfwElOrU1paC7ifH88Tm813w9ILQFPMY+Rgn/B4CyGgfpO5zDHrRTteq08mgtyBQ7G1zm4L48D8kv99Aj9f5tAPBlKyWh/3Qq+X3PgkP6a4X0bZjWmyYbXY2M39ohE378mhVwxTyUK+O2C5Xdos8bDPXHw57kHcDP5C/OiDHMIMIXlUZJ8m+/czM/MaVCpU7qI5kQS0OMW+hvLCrAiWEEH+QEBO6i6ZukarDIvGoMf2IXwv01LEC6kP2ZgH1jdZ1JzjHyPohtjBan5EDTUsiAtnDF+BbMqWcxEo+cIdftiBG7dzT+lPxnIX5hjj7G1adbk51JDQAXdIJKHR/QEXOsgUD57qloFM1ujGxIRdXRBGk3/GTTxM70c2NW0YExyVR+mtGgPA0BwPR4bYWAyAqhNh2h553/uOKwDaxtv9LW8YpCFSSEomxW+p7k0b4gy8ZR3hJppe+/uenS+B3HoEYiU97clPrtLmXLhKkSyqlm4P4S6MPCHZZzu3FgjjTVBPejbDQ2DiAQ2kxf8gMNlr3HFV/2KgTOqSrDFiEs4AyX4HsYeYQ1ueb0XX7rhfBeNy4LRNLINN/YjX2Qm/Tc4ZSxKIj3YoYIFAxdpGcSvVWgIvfTEgNg6FaP45u2237TrV1FIC1jFXu7LA8SxeXQklEP/5KSQZLS7xtoFTCGgRcCGp1myYI3eEioQwpI4oM2il4zLwLHzU03PN7LR5RZTizFih9eOWuxXM2fwXNhkE0clMAtIOgyQsY5KnQwATl7uBDf/n1xe3tqnrOH53P1SDwLqxlKr9dO/cwdylHN7Lvd2s56yoqIp1kiSSwEae56PP/GCUSLlbCyu8rT2AOw4ntj5OL/sCdS2+R5y+yQFNDhnDiNd9wVKqa0DwWWPtyw2dCZ8u5ncOk0iXa500YRVVxxvWbQBCVFHjEM6CsEOiFCeWoAW7jvqNJLQS9uhyOEeWuHop0wvRbYhWaYj5gMbHFNG7uEYSam/kc4j8wREoeXZJjfld9MN/XwkQCtAlKYO/myeHNBJbOKxyQ/SNv2jcPAa18pSTyPP917hRdQZLvYvIEPi7yd/ytEmXjjng/GUx4w+PhN4myKNIc+olR52R3xnyehkYbCbyyja9wvPcZQQ7qrgMBFQ3JxPlpejCPGR4M3PiV0JK1KPcfZAxdYuEnTBNgaEzh9hOmqb/F3Bct9XSxbhX/93vFMviANOEVfpMqSpdLUjq/vCL/bgqre7yHVuVT7x9oK3N1VRQFWYTfbRspcc424vQx5nFUF/sen8I/0Op+5kSyVRkx2/AlncIpJpnegrVlyeY5m6QMzaIPSPBHrpnr3A/GerEjqGOW+U6nc+KGnG2iLHHOYGijd7dvQ+1mLyTOAzjofOzXpghYKwPzFWH5BVUW484p42+AgWtFZVmjuoWXM1eShoFsWdrL7PaaQhTt2frceL8Cz8vFK9IU+tarmZ9avrW3+lZXRm7rXQOXZWCOapAssSyRpApgUuvzJLEAYDU5/915H6KdEuePQgd7re+2kLzmb4RuVa/J7q90peIhH+SK7E6PETCFdwZIM+g2JRTSUcCsgDYts2JIjb2Zvs4QaEJgYo9q1bDsBME0Qk94P4HdTjvjpvuC7qXbg2+cHlgrkU1UtNn2lnZyJVbSF8iNhZbbAaf8a6PlnNKJ/mqMIklOEZDI3d7A+skDnyxJKQFx8HYj6o4kK6ShrkE2ULH5l0wqKDL5BnXd5LoCcI+ysHw0BBhi5oUBmhESajQJHwTLaLozU+5HZi5qffmcdr170HdpE/HkA7Ib2ytiMvht7O4cu1TGaSU5Naa3Jj/TpP9vrEc7opZufHlI4X/mqtl1B2Sh6ZoBgkYcpJaVU6RQhAlhBARDc/63ABFG2ATT3iI91tj3l4LyFLOjdKNiBa3jkRRkc46zpCcEmVH5SN5M8KEkPcCdkEQfUPKwewe6tdBjXHRoxfLuXFbeRZr19mLv/UpBa+faUT5TI9nPcBRTIS4jxqWJAZFzgfGUl7IueaI5aq/ZyvAwK4eJX0rnDsuJ46LPidFt8pcL9mbzaaPdIjD84kszU4xTT3VTgiBkCQvVV34JbLL/DS6ExxVPwfsD8h83O4NuBJNMg2XIjZGZGgEJYzqOLIzXA+SbCacHLbW5EunxUgTuMtduR5zYqvSLPjWMjAQaxBUNkp3tXzpqWcwFw1h3jjSRCNkmMvxQLBzAliR71Tib1AYgok8xyQZukuUGuMiJBYp8J01jYdxp2qGnIjNhErkRxjeeIfC3bOd1eAwgkN/K+azpeyY5ugHoR9t+Qs9CLttI/ftmMX7egXOMEx0VZJY2bINzorHnMCx3QHA74jek4hm4zN3U43U5dXUVbB4pigHm5rVt/nYtQxbLFjsFuoB2qOo/cQumHhBmDFyfAWzREJ/nRQym1XZPjw6tArEYYPS0vOoH9gRRo3yJORkSxWXbqoKNQdCB4l7QGzq0bya+9Oe1DJC6WGih/wWaVSYdq3bd4Fdn0/BsTTtLpEtsSMgHWN/k1l+bf3EsnZ17ga35A2pmJEiFqmjxhsG4tojUwzGuLUHjXvQMiqUYOsZshCVvNluyJ+kGrzKO9J2KN7D9gNdM1sukrr19TLL+9EbvuUEOPRiZ5KcQSSQi9eRsVyeMc/3BhAx3FG97qSFs/nE2YlFyJnx1NAI2XnSm74mCBStYjPi7CThWDWhHhLmIhqBf5OH4F03bGbHFC9XzxqOtQSmy5G5KtdTpFjph/CH2DdpmyYjLiFcv4KatDFG+SbINpab6h77B5oNVGjhTAhWCxKE3b6hhRcqI9ia3LjRo88sis70+pP0OD7Hj8CrapWBeCK0P94Dk//RuMb3GDsJvuNSRv+PzqhucmTZrLmPdpY8r9WdiQOHwCJf0XFHhNMrtp0jtVsMiTzrhBQwkQY6kLBN9A17a5UylB8Su1fgiqghDMM9QHKSNQZsl9i7ul4QqRSSKyWL2CJmLBCl2Xv8calM1bugDDHVyDIiSswFXrvX8+qw2HUozK1CwVSEdc+3nd1RhXmPd1q6xftlXMMJKUkqaG80Q3iT8LP84qGSeELWn66HWOFjV93uxJtiZPACw3qmOLBBpa2RO5iibSAvI0A+AL+XZux8WhSwnQTFG9UwYkQNFbVw+530Yqpan4nLKs2+vFOJlUpXioCD+FqfUclaTkFDzWRuft5u4xKSBkyrqsw3TVD40wSr2bnu433Sfb5X8EpStr49LRUaic3xyNamJCfEPQIjqkSYJ5MT8Iao30HJq9xPZFWgRxgi7pJM3IlhQghUJTN1Q+KbwvWfFGIKcmeJW2qszp+nZ44AjchsZ1o+oG7AA",
    "schraegbank-fliegende": "data:image/webp;base64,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",
    "ueberzuege": "data:image/webp;base64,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",
    "enges-bankdruecken": "data:image/webp;base64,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",
    "rudern-einarmig": "data:image/webp;base64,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",
    "rudern-vorgebeugt": "data:image/webp;base64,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",
    "rudern-schraegbank": "data:image/webp;base64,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",
    "reverse-flys": "data:image/webp;base64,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",
    "shrugs": "data:image/webp;base64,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",
    "schulterdruecken": "data:image/webp;base64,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",
    "arnold-press": "data:image/webp;base64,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",
    "seitheben": "data:image/webp;base64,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",
    "frontheben": "data:image/webp;base64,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",
    "bizeps-curls": "data:image/webp;base64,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",
    "hammer-curls": "data:image/webp;base64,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",
    "schraegbank-curls": "data:image/webp;base64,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",
    "konzentrations-curls": "data:image/webp;base64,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",
    "trizeps-ueber-kopf": "data:image/webp;base64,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",
    "stirndruecken": "data:image/webp;base64,UklGRmwlAABXRUJQVlA4IGAlAADQtwCdASrkAaAAPslWpEynpL+oK9L9Q/AZCWZtpciSAio7M6az1nvv8X6a3H/bd70+8f4vlZLT9D57f/g+rv9GesR0WPM7/SfR79Ov+m9IDqnf7V6gHnOesP/b8fylyam+NOroxR/CZS5A35DzF/bb8V4M2th9O6E+NE/AeoXxtXmIpi5vfkVgMJBQjibBIGr8zdcsBTBb/mCAD5YtmIRVtBtVdZTE7MkzJiPPqd+Nt/fUe7IPngv5DfzUdoBzK1PM9w+BlV/HZPTvGGMrlFUBWGhGnEH3x+d3CmGT/w7S4ylgFPUFk6ONKGJwauVgLyZO4cMm6aYBNm0yIzvZWA8+1vYNed/5AByfN0L7ewriukJ5Rq+w4AyaQNt1NASaAtkiAZd7imF5WcLWEEr8Jcrq2kB8+v2/bMDYLEv1owYEiw33fmrmAINGmMyWcDtzNz+EiCdIlCi2npm8WJbhtplu7QBz6AZvLTq8RF6qe86oBqB4j2N5JBZNN0oujtGk99GeDd0FPAS4MGxJIMeL8aDF9BQ0Xvk43v/hni7O9iaf3wxWs4e8MbahjKnSLB9XigNJV+Bl6ZbvYdlKNkezD/5IgsM4wZ53hLIz2xWMsHzj0ZtWbF0WZ5G1HoZdmMBGqb4JYyhy+x8Th1ucxZ42RntVLuaJ0Fzd5RD+gR/fZ5jXrJ57xXs1nN7tZlTCVj61F4AUuSg/GeyAD79VJ6ZkAjX1IzmAy1XiJzUPswLxz+XhjAOnxmWBRssoI/vZEnWPGt/3k8NfN8lc/QmWFucKx0zV5mzjExQB9Nv1v3OuvAkPGxp2jFcrOiNleqhh9cD8MM2rFCiK+zE0bScuVaz+41+NIX89hubML895cRu7F+I7ZVC09ZdiQQ7AjbikJF56pH4pKqOAIjTxzq7gPC1dr7ye0t48/v/mR3/0fxYIyaEtdZLmCm688s5OQc1KWBof0CyR1RJcqDO9Z2KNpu0PZzrYS8wIn1zx/v1/xTBcUkiNJKJhCOFZCnqbD2/BQa2yVIZEt/2iPvXXt6pU3mzXfqoZjundJhFKmaWFmACXH1fR31nvAZPxYEH/hKkAw0vCASFICa3T755X1Fcrl5AwU0ERt8AWYGjO8GtBgxQePIUf4462RICman+wMa8+XUCCf+dpfPbiLiOgl8J7bAlaCYK8ahLO6SjjirnzeWG7eX1Q/3XVOiFeIOaW1qjY2jNz4AOSQBiOPbIdcg+RxK2NffmqWNIo2JdgPhUWfPPE1B+FxLi+n7OcPh5NrBv8QMeEDXiKT9WxQcdIFOxrX+/D+v7lPBVccnP/p+7Cjn9m85EE2fQGLkddTftSNKqzjz55OZ1ePL38gYToteRhkVVCDndPZrqNfS6w5IilTmOH7zCYG1Y7X1wtOP0rTFvpN2LoOzkW7oqcNBT52a/yyICCxL98byrsk75ecHQzCWjw96wZLK8wG/Ye54DK/oBO5885OhZgBXv4y9VP1WH4I1Y7oCAaw+CnwP/oLjKaurTFyEg2vjdr0zIJ0y5jVBMYfLTrLGPfZlGRRdPvAbl9Y/kVlxaKB6O/jnTTSCS65IUBqzs4ONqx40MGFwctt0DwAS/9iuBdX7sWnJ+aOSzV5Px/uHLk3mPIgMmehGLjRujxZUFmF3ILLDEkn/7yeFcmVH5EK/MZ/zHnHmhND1iMpOuFluHwYN6O0mM6vnBBNS+Wj9n9/htP4vT5bv0AiP/x2mhwjcIMduxqGxPdmY0Z0njoGq1MCyKZtQpu1aQGTQpgM5LPOST1uBF0bVTY1OXlZvBWbBmK/DY8kgMvf3gng2J+Xb3AFXL8a/wCeQQt5asheh8QuwNI5dQ4D+mxZph30uNpmOh8aY43XOVKH9S31oRwnEosRsn+dMWi6s8zifYTetra3eW6YShZtzUgBDhnqkGjEeJu4aYCFqmQzg2e9jObhpKoyEPQEz2V5Vcsf/8zyrSCzrYMixUlKDYA976SARnKRUYE9uPmWNgo47w7/2kjOl3X+FBLfR/LDJEVOYZjD/QIpmo7K1FbgT+uF2xcmT4eogCBATFjodx0bl0d1nStv2FlufynLQfdTQzBwr5AgrcXpudS/lwFWIwCqIkq/ci6swLLOM7YYSruRGO+DFEMfAWYZGb2YC6mfTKM9Xueys8L+v6b74HoMQ2pewBC5eko88XGIaiwZeS/NU1O3I3miT1vGri30+AjMDfXzr1Esj3bqorytKKAF2G+ZXYPlqAUMpYnDj1v+Mdt82kUxi2ooZSi9WNmV8wHBR1r53G5dD/SrbvcSKcM6klVpjgbGOVY86ixmCGFAe4UQHCxME7I3jY0Lw5bwwoFRHjJ73nkndKeQ2HTmL9lWaMuPNhBGUSz55jLG+vPVyqKjyW6wpw44Xk35n0iKSOf9yuO+EzmHqlVnN+4O6uWdEwqZ6R0S+Df5Nzk5+ZO9vxoadzhV6kw51JegdctqK36fK/cPLrcZkrULfEla6XAqwD045KSTl3C6zMgrT+KtYyXtdZA0DDav6123ZmHleViBEH0iAvzHO45nCGMVSdiN9iEiUug49r00zfemm4nCb61Muc6IMl3DMKwjvdFr404wjcw5SvT5HPrROL7//Z2b//eUP+5joYdCuU78lhGP9xjzhD2ZY2Q6fZRphVoSmYl277iXaAfu9zFVqyB+uA+qDeWQ3uyCEHW8MkJ1H+3vaw6SC+ybhsTLG4v107nZr1kIonWM+n9udBWdBiO8gHDUeHcbnrSn+M2ObuBqIuOC/UgFARecU723lbKfrXCT2s5mbZPdzY9rBLSw5BwM7ksAnti8CGjndd2/TXKma2Q1lT1pf2fzP8+rUhH9tUOQTPOYO3RKyw3vY3wmv2rCfmdxoKdp1YaZTcUx6wv1JYz66aC0v2J8QKMqNWJLkY7WbvF7/MRJ0mr/tFLSbvQci0EpYpYroziKzHWXsLcRRG8SQRMCGn1Ptq8hT0fZHHHmo5TwLsOE/BZgRFHwDK1YgX9KCtyhqgXruzK9zdDadvsaheGI+1G+pb+Pt4t5IF5rqK9O36KDHcm7vX8mWRU1ZNfPeZZXcJsxm/mOVESnLA6ujRqBMV515A7S79QDil912ae88j/hJ4YTdjg785nsYHlg7faZaH3EYktGvqbCyY6koEOxaJOdJ1prdlu0K/uBT3r2mfX0Nk5UrbtYss8jGTzFkURH68Ny1H4uy/UbzKsOrswQuOVjNYdfZxhrOE1sdMzZGt7UhJmAD/JHwAq0yM+QsxWCQMLt3njYVHlKD7OgXP0rsVq1E6Ya9BYbhVCrqcqTPBy37GsTpAWOaKAlr3Q/tv3NVGyZVzBS06s9O7TKxERDBpRXPpLm8+NVzXTaMkCsymbLk9DeKNUx8l/3C99Ol37kWbHgINMAxDH/I6teaeh7qd6PU9UEA4YtEZSHJfwtiYcIttiIeASGjrOQoQnrB0JFqcbhtKgpgFRNgG1/LhCVJosAcZeFdMhPeNqbLNBsO0ZI+YaKsZntfMnkTsHvU9u7brJM8jp9g2BgYAqTK+THHaEaYP1B66hYDlxbV65cVvJE/nrS/0kR9Z3klpUo2ztMW4ZenR0hT8GmC1Ul0bgSNW5W/jhV9iG9xvVBFJHdf8GlJlBhu9Rb2eRK6wLu93WkFmOiq7+7V80bdtAwiTEronG2dlpK61SoNEv3kYVruND34kda0UG2BoZgVfs8c+e2fr/lAbO2m/gBKLzlNTex5H1+kO2YlQZMSxTXE2Y5+ezPwm6ihwYcUQMJlzQYSJZzWFeFGMSJU+bYaxH/UaJpHxp6NwIgdpltqxsJ94NmaAKfzs3E3cS8KLdIKOCczaHCuyWn8R5EW2D1yzmO2oMGGC19t9jEcSiyi/Bfg43g5DJLY2SnCAQvYb9n5eD6+kjw8oTbaHdmwsoPYIE0NU+pCW+AhTiVvT+gG9qf2Uyfu7IzhtzUukLjnMjcF80YxFlmcinJ3cw2xqRlu9kR1/TTeE5aXkMPCgu62d3M14ODeZODDcNeV9DHzbdGNfPipm53Aj4vnVhX6Cq2/yC382ROybFSq5YRI8x7UtRv7lN/OMa19b+L+46Itcia708zt9ZNJmzypgXkgkrmdyjOgapNYcghvlTrQYQA9gWRwp0c+TPPHNZIjql1ekWIbANNxsPmJOhK4BTlazMMPmBwFFYf65IKndkFVisFu9I/NYtTsObF1zFGoG6PBUuy3gzroydgdgw0t76y1Fk05dxeSbcurAwqG3x2pj/9H43iBugwk2xV/GubpHSrFApekI7+rtSmUpgfxY4Lkdb+gOrYZgI54SB4nrDSr8L5rd+YzxC8U+l3pxfWgv5zul2+4m0i2CEn6GnL4wfMoRuE1LLMYxDIYXiEuOjw2N6oOM/uQIHUYy/VK5lUv8c67Lfbl0MS4nSPs2OIP3nPOermUsvPVt6m26H/4ovXBZW5SCg1hVudKZclBcZ39roYetK8omM0SdbFLUkGHJ6DsTb9cL+WfFfWbgWJtVvySh/erB936F7qbxm3A0nFWsOfkLd3w2eMICWBkq86tSU0ppR3uM8yoTJWqPv/JX/pPjW4JiFxJwxgOL662DUijA3TVPWkgP/54mhbVvrL65A74OAPWhqx0F5JeAMfjtFpTPi1yOXoWcQWRQFaiuLs60D30OY7YHe2WILRzMc5BipYkboJMatLQYLjQryiMfKUqiys7it3nEpUh0BLlLsSHIGCN0a+BW6pg5y/9293gQKcxzL8RakMLD2IAc+5+1J91b9ENA6UIvrxVJN43EIlFifnXqlP0p5Lnsv9oA8Q/NDttgpPdtPGWrnA+/VruPVYH3eA3lgOiiO4zT3LQeqZ82evuk7Skiu/9X8WHK4TZPnXlzZvIZutusvHOt7B/6Y/JPkSDUDnfLXHbmu3qTB7oPowCZqL+rHRWvDAynKJcZlXiFrnw26ecc1d97PIeBgUUBedFyfWN3F6nb3bIm1HS+vofc5Nsdw69SDYhxqtgY3hnfeHDOHhpYI90MmnhjCbfJOcuAcJ/fU0xuXKCT9gYvTrpziK6nDcm4Nq8u7/s9IOxo+8CcwAHg6FJK14RnMLpK9lpEnLfWJeh7bqiSaVZgHGgKJiJsMbhfwZ/fEufLr5Kp6jhmE/jTMETppweCFyTPOK/OMeAZlmo+BimTOg5L757U1f3clpKxPoxZNvhI9sdnl+IC3jUSizfukLlsArm0FcKsu+jsu7hl8Z0xFBefdpJ/uA9pLtHXSVV9Tktu6kYOPCYHssvzPLE0TR7XWkcTdrLJYWRse9hiEtieGeyK8use9GGMdTa0WAhoom+7IbvAY3o4szSJFaJe5+0FGX/Bo0LsCym7QSwcnygDXdqSEWf2hy3Ey49EZs/m6cUo8nMTuC06FztHZL+keVoKRtqzDDddNwHn6Br+vRmkRguK8hsVJeIUKS/w9qq4y5pyfOxMfxaiN5LIRewfw3lv8ScQN3cyK20Tyi+mvW2UgLDBn263Rx5LxoSWqYfmFwrxuSZLz5VGqfZnqjLFXHRpa8GOF2rUxTSXkrHo1r3CRVFHRyiuDf/2V0aSe09oFzU3BR0v0kRdRFJvhw7RKaOR/3gzoTywWWIAdquQKaq3E0KpDrxWd26YbxaXjsXu1onoDZetg/CWmNyx3AwdZSobslaKsR2DI/oA8vgXgR++1ClJ7uzbD65Sk0Kokm3P0WDog5Mrmg34PDHipQyls4nb3qri0sHwXnAJAqTbH6Q+m84sjtUbfZisMFtxQNPtWANopeLFVbcoR9b8hM2rIfV9DB0QTc4xoRqRBl+4W/yt0XG/IVftSTIhcAI/OZPH7/vZ8Y+JWGs9roeC3Lkj/f32dQuipiJ4qnQbEd4wgcRqu4Tmpbk1xutUp8vjFtACGlvGNLqnHFJmkMOAykVAXrl18IraHdYyslsR8tqNdAUOmOl7Mmxl4vKnpYO2pjEFPVJE/Z/T7uuusGdJEmOLUkjBDWqzXD2IC9iPRY+PB+osbqc9Own2mCEvIlCY0wu8fnPvfxcIWJh5eQ26EFkvZEIkt3k3ZPRfjxksU5Pf85+7VIpd7Zol7fBI4Oh2pdnJdgy8VrTQWPxIzzhm8B7mGPH2OZdzP+vTCxUDuG0mHRe8TyGHJJ9RwfNySHe87qTHKz94OWxnGZDisLEXmgvzIaHEr3fJsJBjBlgTc+rbHkDDx13c2C2r3H64MptwKTRfburX0RosmWno1laz3zLMCyUghFkSQZ8mIHiIctveAxVLt/JflqMv6/vCE2uP+GKp0CntrGrAC6/uvN4rZAo2w68gZ0pue8micy6ILGVJLqVCE24nsXftOgSWECi6gGwXHRR5Eb0L+++5oLMjOCoR01JKiBkc5SzZETKPWA1JT/Wp2TzMpN9xPzSXvtKNbcFg+BQX5j25FsDZeIKtFZXq9+SJLeEAbNQFiLZNzTaNpCBKy4NC/lwfgAlPMLN+DCeU+WBPSLSJ7GZHTSBXvkZgIAbvLiq+7JbqV4IxKNyvysHEPcFU1a1XwLNJf2o5fmeUv1pBhs8FX7mTuXjls34B6BdK9dywZxlq2V+Uz25mFzhJiHYp9N21PpexpXKDT6fMQ47YOovNo9oQ+TLibh7avo1nuIX4v+XJU8EBRvykh8g2H241Q3Kr7RHx2G5uHWEKwNjDcvaC2CIPhInaeZXEBfF9fZmYld30n03lgA6CudJkLrB58Wls4+IyxjOsMG9PmZh0kU9jWRQobnQlmosH8Ie1RMSAEOhdSTtwus8prYwGDCUQf45cFpBrTslS0s/8/O2MvQvrK6sqjHkx98C+CJNuUJN6CJNnwrliea7BlfWvMlBrVXrijPM9Jm/pgnyN4CVFSEzccqTzXVDAs6ny1poMGvfJ9+SKTKxqfUIKtOoe2zHsYq4VmVK59JDnZMpHZWhpbdAvJTBt1R4qFuc2xaJPwr3B6gaNQjbGBTYr6fzHnfPWHm7Td4lKOeCW4YNZmsEGYYRyJXsW1V257Y6cda06G7QggiRnBnq78AHjbAnLEwS6hLKbjzbWBMkvcQAj1bWArdVbOF9a76+PNsgtHSMDA/eCBSQoYU67IXohAcZe/6PuOp64jcl0qgBXNWCIKmGC/GWVngEDkdaoK7hSXTzmGwScYE6aucFkV4vgKmAiKs50x8VaDsF8xD9BiaKTWjm7feg5aKb+GdLHwzErlbX9eugls21NbWwK2sGtfObJ5bVo7u5IJj/qI8UtalSMsclTeFwuR4paae0YObVezXuEP7bu2aeYWa7D9BW8trkApvoeFn5l3YNcy15cryahKYghXjT06fA8pNE5kB8zY8kqzJQBOS3vnaDSu5O1jaCeu1XY5mTCCQb1se+6zp4ci6pfc8YRlD0X5vAq0/cNjP94/U9uwuu/DBFS7nxuBykbnXlP8nfcPidgi5tSSRnBd1/4wja6hY+AkNiZvwEEd/isMq9LzmrXPtVhLiWKMayhdZbPeOR24WWPYbvjyJnjMpFhZVj85PXwg6IKN9H0SbDdwuCklo2k1OcxSyOP6+0qo8PfG7McZn3xdtYIUJK6HbVNjQbwYxmOrNfXp3hoMVKmbFDpXoSx+SyjgRAGb7AmgH3IgWimqk0a8EsR1MfpJP2GKuyFbDIdGY79gmt7ONXIE4e0vttHQo1lZpZgkxoHsaS9k/JKoOqPY6yyjTz7vyAIyH8ebjQUUFFZHcCCFEzzzLW5eS/ZejzfIQbnfEuP5tFGpoOeKilfbf9tn2iVrE3VwXHgoprNBpGM/rmbIDKjJj95gbbnyQqyQ5X7YS5W3VX+wgpN9X2D0Wyk9c96rw3th43eUGvBYEVac7+aH91zjhkbZxrERxQeQWM74Jtyo7NwmTxRG/DGEPo+TRhJ/MDcXVG9ZmMtcPkIbZ/AI8nYEHG+D15MWvAXe/EtHb9tTJrT6L0ZYlqLJs6UPlFsnI9ZLNF7UpRaD4GJI0qkxDW4mYzZL+e9+gqEWIDj3Pmi+PwAFy0Y86m6qhg64BFID7jWfStp54pisf/7EMQUQ/7E68o2LidrZd7DNXK70k/PMwfK/BRf5rpN51pUO2ukFfVgwbU/QhyYfavr2HbCTLhVNXwNM3kjyXzZ65WcyXN6AXnpNB5B6436sx3EjummDrrq+LsFnPojzHvCxwdAMfGezySfyTfcnRPrLVxJeJ1c2x0noWazXuS9EUbaNbrHY4tuJ0C2g8+PIdReNdCTQR6EuY/aNgJ7lGciPFNCEtzoZZRHdH5W4TgMP6kU8GKQVrURMI9IZei4whHms80J8g6xnEoMKU8fXZs1wyKZb5ku7KlJJMIDn50ipOFvybSUBFeFx4tlr9KS48FrUZYYFYIYFtTR0PnaxQFHCFyD7U1M0QtHn3CCo2sqo/L+QHbzZP6vdzy456UtinhTWe44ZdCo/zpqUb63LvQJZecbU1g4I7vUTa1dE+86MNNZNqsr78Bwt2x0yTLDlrLBIVzhdW50zFpcs4lYxXfLzEBaJVQnCBxaKdmDFPt6qpaoHsFoRGL7y6JP6MVllyT4z6MGTK/S0/BAAdieVPtTLX+ZIMXhljMm+6A5Mxu9JpoK3zza0exN2tfsOoMp0MS7mpFnlV+lcetxVvcjKFusk75J5u3XcLig0XZzZYsxrzeHokdWeFgvxvNBEV3jA0FtoG/w/H76Jk8zu46/ifLx93N7G24LJZ3H9KxJSxse8WCQtOghvv9waqIOjVwXAx7oOCE2IN9ixpitAAaqg/fyyF4dzAnRpO0ndhTUTKXsYStHodzf5gFJromjczumYcvr91vxpqkAaCsG1Z4paX5DIpgWSzwEw7XHOtY3M9zcuastmN/tLZwA1vGQqW7jXFxLt0JcpCqtRqd3OSH2hC+BbtTonWqhw16CHjJI49rSKCZgbuNFdOcbobhqYvFuTtdOvCKWQ1ShVtNWCkvUUx7nEMkKKRan8Er9cYEkXgNWARBoAMomeyV/w6b78FmCCoojpey+fKmAswfiAZcTF9cit2e3BIYa+cO3Ip+J5C+h9cqS5ElkMEyHyD7KvNpiWej/Sem60OgNV/3eVhHZsE5jzVYzH/6/Dr4BEyAVWDZBaspwvrsLbx71K1mA/8ef7YJfxiNKzyoUl/5o/DRovabS0/iCCWKQouhkkl/v6vbSKBfM9JciFGGeMZARSBtl7TfkkRzjjBXaaMflTgDhQ3aU6zE+gjYml0j9Dph/5G32jGlME6NaHUQl01jwROw8DMjDg2Ib16AUW2dCMoMOo63shidMVvksMlLssZ2wIZtVBvQjF7fDmy2+FuENoWCElUiyiHkCgaJf9jQTMzdqzutbJedWZasKiYUheLYoK/I3XcudSONddFFCrVS6/cet/Xkq7PlXGEnS9h9i7yHs+jmLPWEXnewxg+nnXMvjBylG6lCIXJZD6IePZjXmTbnk++hgWNp+6x6ybEf2CUztYzQGgpPORO26WQGtCGHJ64KMuojcUYVVVQd6041zJNOPCpcTzO88z51rUeJLLBFy1eN9A9p9NKB+xXyy3DouZvbVx5EcFqCujoU2RKSUihQAeci7ZogbY5SGLH9Ue/CSjU1BJ2C8VSxy7OWI4MzhmE/0DoUm3raYRdyGCExcoahPHfuC0aKh5VMRYYs77z4oFWUlNQUpX++yqp4ZEWkz31l8eNeg4eealpIYtrJAPl/cDhpAzVxOoBcyzZI/OQ04z01kfeN0SeqKeZz64FqIeJWGaz+bGGyXI2atRCvawwrtQHHfOwg5bCWpVzdUY7y4PJX4r2dQJ1sYZBdWRdBh17rBmBTeltwDwLFEpSDfDXG56U95LIHndEkPjEIrYJrp/GggbOhlbsFDw9rmm643iJLqR0hia+w8a7hgXAQwl4BopW/9c2PfhqfN8n4FK4yCq4yrHbd88htbqfnU55H0GUj+WvP85jLsou8KYwTo0N+bEqQqCl+sqHUBS7CNcwO4HN93Y92wuhP/m6gn2YMfObeml8oL0+F877wrbidtQl7kvMMGu8o4CZpqfkSLjLL9MmIS7ypOxedEcr2MVe4Iv+LDw41z9a5xRzYGsHGHUeprSSGWarlfs6gbyxalZOTRk2fRo1x/8c/U6exsZlM+r9+nGUsL/EsbzjMX0JzOJhThFAqyt/sr67fNoX6dUkbL2R3PlNTEJTVJtjOLmIde4m9DxiGZrsrtUXBH00C3v4ud5k15BppWbjs5szgtIVmnMIwIh98LduyTttKoDW9E3YdHEl7C1qtuuo2uq2fUtFb3iI8P1n9k5OWoBfgazGeTgC/CKknMcBvOa/D6UF0Aq7owV12ZplMRrpH/F+wKE+8ekRVNVufWAgpVtT3YEPsFEE/GhhocLF1soXCQeJn1vAEdPVaxRO/7AfwmvsxzvXD9QZ/wO+oV2VQLexiBDBsGiIuWXlZIZ748tDRDJCV32Ne4iairwspal+BDZp9mIaEiJrqnPbAzLV8iyftah4FJttR/WSKORcHrYJmGVuTkfX1PTewuVxL76mvWY7NgYE8F1bxckGF0bVd0JLGCjQKTHuypehZb5osTUzJUr/qixxSVhkOIYEVKk6d+eUaHGM57CLekFdBtxcecstuEgJoxtOwu1Ho9o82mb+cjIhnBgzmadvpqqy2aEg3QYH4AHHjF9XzLI7U7SB0ngA9nHY2HFRM23o8lZbNvZmvNlJTYpERo6v7OYDMcLiveVcCcMacBGFz7ajOh/ARYlSl7oKCgZhpsSmNpD03rzvSVwADp6f3chZtkl2GUsnnqjIjRg70yweCcI79KbVfxG+sSZdV1Ffk0wzC2UJ4Oocytd7c9ep/a/kdN9pgu4H6ZvbH+BHqfRWgWKECv4QvSr6a5H7kIA+cEy0eROHMrTSfHKg6fh1I3p9D4SeJhOT0cqMpvbnTy0DdYgRbzUiarfwUP2e653od3Cj9WL2UtqPTwSG7c7ZEcfcIokkPO7jrFt/rlekhuiyJbqRltOByD92iFmTmzoKXzQ/p4SZhsR85NTcU1lOPBGdFJvbteAim7oGc7MPnQ9mhEuRSGCMLZCxGyqbR8u2FS4jipYfXNYgsup8a8ntMaSL6v06ch3mUl/o9tdRbL1oKO1EjVbPEpqFj0unLd2f5/lnFSzvkKBBdHFG4PNwh2PQ92pOn+nybRayURyMUHJ9Yy3F/yiMX84q/LqF3FVzBxnjGP/ESL+RwrBjnhdMbRCa8khtNkPOOvyLBoRZr/lhsW1WICsvCx/GUGZTwf7HqI790iGXe8xt8ec1k0aTtbElHuRdZ2hJXA778q3uZ1SJ4jgluf57UU4Dj/7aQ4xZXXm5Nx647FQaXs+oBu6OYSWdzlczQ6e/wZweD+6fUJ0nB7v2sZJv5+cwDq7rTmxjGqk0UCJY3FPIxGkkc9vfNul/hGvQklO6aBnD/GxNLWQN6gk/UhGXb2PnC2zPHJ3G/o1WdgZlxTWxIAsfrwVirUm+UEXLlRszBDX5rfJc5PgPWs5UGCr9UtdW15inaXrmZEX+OLqbWBknkX1xsfe2RvGvAX8qgbP6Keh1w4RAmeXFYvzlPxi3M4CQUa3QeZlFzVOyOBcivz0nDkXQbZjQ5Bo8TQPAN1neR9bMoZYe2gSf4vm3x+tV/3OtGGAVeEfdtKnuHi9nP/zyt49ifkE3+YZkdHHg7JVq1dcKNgnelLCbizakNZ95Rqh5FVDg1DkM6Eq+GJgCwSRh2MW2LfZctMZqiaSciiEyRpc3ktCy9ExYwge89uvnOig0OYEh+KJMChSZDe85kVqyGvCoBYdjFf2SKWvf1H8fsrCPIyBNAoUWaeQPxuRUzDEzL2U2nSv4M3SIlDerjTmEHQg6fIS11PcUM/Xy9ALORE7HHvJqSarSOusF/q8Z1XDWHdf3sHe3DT+UT3DHZWIyhCBPFv/t3MsBn+bqnOaNqir96bMx/7SWgh8lRh6OwfcLfWOla8HZ/9MXyKIAAw+vpw2k1uTCuN7CsDAhwSwQPY1sPOm2HYoTu6tsjJsRYvaJPx83pHuvnhmbK4I2cpqu8i5PnUbbbKx8WE/8Qs9MXGbZ4uowq93+Nc3hnnqtZhx80oouk5bh85wS8737kucfm9E14tpUm7gm7pTNO6clAlGUa7taoWMAwF9ictoaPuIaiWV9uA89n2SoY9oravy46WNvmlpJ+ip+oeFTkT5TfH0d2i91yhISGVicMmDONFGKbyYK2+PjvQXeG4+xnE/fTH3ebVh55lNO36H7DoLZzAHOchZmxHNqAtxfvjqIAB0p6N8AAAAD9NSdpsx5YZpN6u90HKpGERW/AmflKjoaB4h2a2LW2mXyckECp3VhRrriLd5B7x12reHOxGS9tYizV8SdvUIWDo3jrmx+TaXwFGDmS5gZaKusJwGzYnDeqwqGn8wksbWg4lxMnlq6FDwpGljZUbVRap7U9qjBiincmlQ/1IrkF5REQ5ZROKttiUQUbThZdbunP5XVIKvB4FvuhOI+nzv/rQClL+40zZuDovHwqwVrNwDCB6OUjaORLyljB7NZ/sNB+K1UY7wKaxb32wRhiVCya47foFBGt/tdHMxJHK6cs4gmX842qIXfHjWq7pKB9vobK9ioSbg76ZbxifmZmxmu9YgunZJLDi7YokyKwO/BFec/53O4ygjsGKZYhJ7zNA0q3g2GyZXWzG96N7qzQ1x0Gg/PPQNwjVUkIi7iMC5S3xdrLmraWDxV0sN6ypFut4/oFik2P2arvEFBV1/2PriRzW6UUAc3H6XT9DYeHDGfFANKL/PsBbNgAbEAAAA",
    "kickbacks": "data:image/webp;base64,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",
    "goblet-squats": "data:image/webp;base64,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",
    "ausfallschritte": "data:image/webp;base64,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",
    "bulgarian-split-squats": "data:image/webp;base64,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",
    "rumaenisches-kreuzheben": "data:image/webp;base64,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",
    "hip-thrust": "data:image/webp;base64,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",
    "step-ups": "data:image/webp;base64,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",
    "wadenheben": "data:image/webp;base64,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",
    "russian-twist": "data:image/webp;base64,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",
    "crunch-gewicht": "data:image/webp;base64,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",
    "seitbeugen": "data:image/webp;base64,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",
    "farmers-walk": "data:image/webp;base64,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",
    "liegestuetze": "data:image/webp;base64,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",
    "kniebeugen-koerpergewicht": "data:image/webp;base64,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",
    "curls-liegend": "data:image/webp;base64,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",
    "split-squats": "data:image/webp;base64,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",
    "kniebeugen-kurzhanteln": "data:image/webp;base64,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",
    "crunches": "data:image/webp;base64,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"
  };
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

  // src/ui/training.js
  var tags = (list2) => `<span class="tags">${list2.map((t) => `<i>${esc(t)}</i>`).join("")}</span>`;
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
<div class="set-head"><p><b>Satz ${set.n}</b>${showName ? ` · ${esc(exerciseName(app2.data, set.ex))}` : ""}</p>${noteOpen ? "" : `<button class="textbtn small" data-action="set-note" data-i="${index}">Notiz</button>`}</div>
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
    const cards = groups.filter(Boolean).map((rows) => {
      var _a;
      const ids = [...new Set(rows.map((r) => r.set.ex))];
      const isSuper = ids.length > 1;
      const head = ids.map((id) => {
        const exercise = exerciseById(app2.data, id);
        return `<div class="ex-head"><b>${esc(exerciseName(app2.data, id))}</b>${exercise ? `${tags(exercise.tags)}<div class="ex-links"><button class="video" data-action="exercise-info" data-id="${esc(id)}">Ausführung und Tipps</button>${video(app2, exercise)}</div>` : ""}</div>`;
      }).join("");
      if (!isSuper) return `<section class="card group">${head}${rows.map((r) => setRow(app2, r.set, r.index, false)).join("")}</section>`;
      const rounds = [];
      for (const r of rows) (rounds[_a = r.set.n] ?? (rounds[_a] = [])).push(r);
      const boxes = rounds.filter(Boolean).map((round) => `<div class="round"><p class="round-label">Runde ${round[0].set.n}</p>${round.map((r) => setRow(app2, r.set, r.index, true)).join("")}</div>`).join("");
      return `<section class="card group supercard"><p class="super">Supersatz · ${ids.length} Übungen im Wechsel</p>${head}${boxes}</section>`;
    }).join("");
    const foot = app2.ui.trainConfirm ? `<div class="confirm"><p>Training abbrechen? Die Eingaben dieses Trainings gehen verloren.</p><button class="secondary danger" data-action="train-cancel-yes">Training verwerfen</button><button class="secondary" data-action="train-cancel-no">Weiter trainieren</button></div>` : `<button class="primary" data-action="train-finish">Training abschließen</button><button class="textbtn center" data-action="train-cancel">Abbrechen</button>`;
    return `<div class="view">
<header class="head train-head"><p class="date">Training läuft · ${sum.sets} von ${sum.total} Sätzen</p>
<div class="head-row"><h1 class="title">${esc(session.planName)}</h1><p class="timer num" id="timer" role="timer" aria-label="Dauer">${clock(Date.now() - session.start)}</p></div>
<div class="track" aria-hidden="true"><div style="width:${sum.total ? Math.round(sum.sets / sum.total * 100) : 0}%"></div></div></header>
<div class="body train-body">${cards}<div class="stack train-foot">${foot}</div></div></div>`;
  }
  function trainingView(app2) {
    const session = trainingOf(app2.data).active;
    return session ? active(app2, session) : overview(app2);
  }
  function planDraft(app2, plan) {
    if (plan) return { ...plan, items: plan.items.map((i) => ({ ...i })) };
    const kraft = app2.data.habits.find((h) => /kraft/i.test(h.name));
    return { id: null, name: "", habitId: kraft?.id ?? "", items: [{ exerciseId: "", sets: 3, link: false }] };
  }
  function exerciseSelect(app2, item, i) {
    const all = allExercises(app2.data);
    const byTag = TAGS.map((tag) => [tag, all.filter((e) => e.tags[0] === tag)]).filter(([, list2]) => list2.length);
    const known = all.some((e) => e.id === item.exerciseId);
    return `<select class="input" aria-label="Übung ${i + 1}" data-change="plan-ex" data-i="${i}">
<option value=""${item.exerciseId ? "" : " selected"}>Übung wählen …</option>
${item.exerciseId && !known ? `<option value="${esc(item.exerciseId)}" selected>Gelöschte Übung</option>` : ""}
${byTag.map(([tag, list2]) => `<optgroup label="${tag}">${list2.map((e) => `<option value="${esc(e.id)}"${e.id === item.exerciseId ? " selected" : ""}>${esc(e.name)}</option>`).join("")}</optgroup>`).join("")}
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
    return `<div class="layer" data-action="backdrop"><div class="page" role="dialog" aria-modal="true" aria-labelledby="lib-title">
<div class="page-top"><button type="button" data-action="close">Schließen</button></div>
<div class="page-title"><h1 class="title" id="lib-title">Wissen</h1><p class="date plain">Übungen für Kurzhanteln und Hantelbank: Ausführung, Tipps und Videos</p></div>
<div class="page-body end">
<section class="know"><h2 class="label">Komplette Workouts mit Kurzhanteln</h2><div class="card">${WORKOUTS.map((w) => `<a class="workout" href="https://www.youtube.com/watch?v=${w.id}" target="_blank" rel="noopener"><span><b>${esc(w.about)}</b><span>${VIDEO_SOURCE} · „${esc(w.title)}“</span></span><i aria-hidden="true">↗</i></a>`).join("")}</div></section>
<h2 class="label snug">Einzelne Übungen</h2>
<div class="chips wrap" role="group" aria-label="Körperbereich">${chips}</div>
<div class="card">${rows || '<p class="hint pad">Keine Übung für diesen Körperbereich.</p>'}</div>
<button type="button" class="secondary" data-action="exercise-new">Eigene Übung anlegen</button>
<p class="hint">Bilder: free-exercise-db (gemeinfrei). Videos: YouTube-Kanal von ${VIDEO_SOURCE}.</p>
</div></div></div>`;
  }
  function exercisePage(app2, sheet) {
    const e = exerciseById(app2.data, sheet.id);
    if (!e) return libraryPage(app2, sheet);
    const link = videoLink(app2.data, e);
    const source = { own: "Dein eigener Link", video: `${VIDEO_SOURCE} · „${link.title}“`, search: "Für diese Übung ist noch kein Video hinterlegt. Der Knopf öffnet die YouTube-Suche." }[link.kind];
    const list2 = (title, items, ordered) => items?.length ? `<section class="know"><h2 class="label">${title}</h2><${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}></section>` : "";
    const empty = !e.how?.length && !e.tips?.length ? '<p class="hint">Zu dieser Übung hast du noch keine Beschreibung hinterlegt.</p>' : "";
    return `<div class="layer" data-action="backdrop"><div class="page" role="dialog" aria-modal="true" aria-labelledby="know-title">
<div class="page-top"><button type="button" data-action="${sheet.back ? "library" : "close"}">${sheet.back ? "Zurück" : "Schließen"}</button></div>
<div class="page-title"><h1 class="title" id="know-title">${esc(e.name)}</h1>${tags(e.tags)}</div>
<div class="page-body end">
<div class="know-video"><a class="primary" href="${esc(link.url)}" target="_blank" rel="noopener">${link.kind === "search" ? "Auf YouTube suchen" : "Video ansehen"} ↗</a><p class="hint">${esc(source)}</p></div>
${IMAGES[e.id] ? `<figure class="know-img"><img src="${IMAGES[e.id]}" width="484" height="160" alt="${esc(e.name)}: links die Ausgangsstellung, rechts die Endstellung"><figcaption class="hint">Links der Anfang, rechts das Ende der Bewegung.${IMAGE_NOTES[e.id] ? ` ${esc(IMAGE_NOTES[e.id])}` : ""}</figcaption></figure>` : ""}
${list2("So geht die Übung", e.how, true)}${list2("Tipps", e.tips, false)}${empty}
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
    const openLibrary = () => openSheet2({ kind: "library", tag: app2.ui.libraryTag });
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
    function finish() {
      const session = trainingOf(app2.data).active;
      if (!session) return;
      const habit = getHabit(app2.data, planById(app2.data, session.planId)?.habitId);
      const day = app2.today;
      const tick = Boolean(habit) && !doneOn(habit, entriesOf(app2.data, habit.id), day);
      resetSession();
      showSnack2(tick ? `Training abgeschlossen · ${habit.name} abgehakt` : "Training abgeschlossen");
      apply2((s) => {
        const next = finishSession(s);
        return tick ? setEntry(next, habit.id, day, targetOn(habit, day)) : next;
      });
      window.scrollTo(0, 0);
    }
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
      "train-finish": finish,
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
        const text = clock(Date.now() - session.start);
        if (el.textContent !== text) el.textContent = text;
      }, 250);
    }
    return {
      actions: actions2,
      forms: { plan: savePlan2, exercise: saveExercise2 },
      sheets: { plan: planForm, library: libraryPage, exercise: exerciseForm, know: exercisePage },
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
    const head = days.map((d, i) => `<div class="dayhead${d === today2 ? " today" : ""}"><span>${WD_SHORT[i]}</span><b>${dayOfMonth(d)}</b></div>`).join("");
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
<div class="totals"><div class="grid7">${totals}</div><p class="hint">Tägliche Gewohnheiten je Tag. Wochenziele zählen in ihrer Zeile.</p></div></div>`;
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
      return `<div class="calcell ${cls}${d === today2 ? " is-today" : ""}" aria-label="${dayOfMonth(d)}. ${monthName(d)}: ${label}">${dayOfMonth(d)}</div>`;
    }).join("");
    const lines2 = active2(app2).map((h) => `<div><p>${esc(h.name)}</p><p class="num">${monthText(h, entriesOf(data2, h.id), month, today2)}</p></div>`).join("");
    return `<div class="cal">
<div class="grid7">${WD_SHORT.map((w) => `<span class="wd">${w}</span>`).join("")}</div>
<div class="grid7">${cells}</div>
<div class="legend"><span><i class="done"></i>Komplett</span><span><i class="partial"></i>Teilweise</span><span><i class="missed"></i>Unter der Hälfte</span></div>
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
  var store = createStore(browserStorage(), globalThis.__HABIT_SEED__ ?? null);
  var day0 = today();
  var app = {
    data: store.load(),
    persistent: store.persistent,
    today: day0,
    route: { name: "heute" },
    ui: { mode: "woche", week: day0, month: day0, day: day0, pickMode: "woche", pickMonth: day0, detailMonth: day0, detailTab: "sprints", sprintConfirm: false, showDone: false, sheet: null, snack: null, openNotes: [], openSession: null, libraryTag: "", trainConfirm: false }
  };
  var root = document.getElementById("root");
  var layer = document.getElementById("layer");
  var snackTimer = null;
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
    if (name === "uebersicht" || name === "einstellungen" || name === "training") return { name };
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
    const section = app.route.name === "gewohnheit" ? "heute" : app.route.name;
    const cur = (name) => section === name ? ' aria-current="page"' : "";
    const tabs = [["heute", "Heute", icon.today()], ["uebersicht", "Übersicht", icon.overview()], ["training", "Training", icon.training()], ["einstellungen", "Einstellungen", icon.settings()]];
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
    const draw = { habit: habitForm, amount: amountSheet, note: noteSheet, sprint: sprintForm, ...data.sheets, ...training.sheets };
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
  var training = createTrainingController({ app, root, apply, applyQuiet, flushQuiet, render, renderLayer, openSheet, closeSheet, showSnack });
  function setValue(habit, day, value, verb, note) {
    const entries = entriesOf(app.data, habit.id);
    const undo = { id: habit.id, day, prev: valueOn(entries, day), prevNote: noteOn(entries, day) };
    const done = isDone(habit, value, targetOn(habit, day));
    showSnack(`${habit.name} ${verb}`, undo, done ? { id: habit.id, day } : null);
    apply((s) => {
      const next = setEntry(s, habit.id, day, value);
      return note === void 0 ? next : setNote(next, habit.id, day, note);
    });
  }
  function openNote(id, day) {
    const text = noteOn(entriesOf(app.data, id), day);
    clearTimeout(snackTimer);
    app.ui.snack = null;
    render();
    openSheet({ kind: "note", habitId: id, day, text, had: Boolean(text) }, "#f-note");
  }
  function saveNote(text) {
    const { habitId, day } = app.ui.sheet;
    closeSheet();
    app.ui.detailTab = "notizen";
    apply((s) => setNote(s, habitId, day, text));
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
    openSheet({ kind: "amount", habitId: id, day, text: value ? formatNumber(value) : "", note: noteOn(entries, day), error: "" }, "#f-amount");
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
    setValue(habit, sheet.day, value, "gespeichert", sheet.note);
  }
  function saveHabit() {
    const sheet = app.ui.sheet;
    const d = sheet.draft;
    const input = {
      name: d.name,
      type: d.type,
      target: parseNumber(d.target) ?? 0,
      unit: d.unit,
      schedule: d.kind === "weekdays" ? { kind: "weekdays", days: d.days } : d.kind === "weekly" ? { kind: "weekly", times: d.times } : { kind: "daily" }
    };
    sheet.errors = validateHabit(input);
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
    "pick-today": () => {
      app.ui.day = app.today;
      app.ui.pickMonth = app.today;
      render();
    },
    "pick-prev": () => pickShift(-1),
    "pick-next": () => pickShift(1),
    install: () => install.request(),
    ...data.actions,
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
    if (training.onInput(event)) return;
    const field = event.target.dataset?.field;
    const sheet = app.ui.sheet;
    if (!field || !sheet) return;
    if (sheet.kind === "note") sheet.text = event.target.value;
    else if (sheet.kind === "amount") sheet[field === "note" ? "note" : "text"] = event.target.value;
    else sheet.draft[field] = event.target.value;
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
  document.addEventListener("change", (event) => data.onChange(event) || training.onChange(event));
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
  });
  window.addEventListener("pagehide", flushQuiet);
  training.startClock();
  setInterval(checkDay, 6e4);
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  app.route = parseHash(location.hash);
  render();
  sync.start();
  install.start();
})();
