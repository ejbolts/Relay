// src/trainingSummary.ts
var DAY_MS = 864e5;
function parseLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}
function isoLocalDate(value) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
    value.getDate()
  ).padStart(2, "0")}`;
}
function addDays(value, days) {
  const date = parseLocalDate(value);
  date.setDate(date.getDate() + days);
  return isoLocalDate(date);
}
function daysBetween(start, end) {
  return Math.round((parseLocalDate(end).getTime() - parseLocalDate(start).getTime()) / DAY_MS);
}
var SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
];
function shortDate(value) {
  const date = parseLocalDate(value);
  return `${SHORT_DAYS[date.getDay()]} ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
}

// src/trainingSplit.ts
var MAX_SPLIT_DAYS = 28;
var MAX_EXTRA_DAY_TYPES = 3;
function splitDayTypeIds(step) {
  return step?.workout_type_id ? [step.workout_type_id, ...step.extra_workout_type_ids ?? []] : [];
}
function withExplicitDayTypes(days) {
  return days.map((day) => ({
    ...day,
    extra_workout_type_ids: day.workout_type_id ? day.extra_workout_type_ids ?? [] : []
  }));
}
function splitPreviewLabel(name) {
  return name.replace(/\b(upper|lower|full) body\b/gi, "$1");
}
var SPLIT_TEMPLATES = [
  { id: "upper-lower", name: "Upper / Lower", types: ["upper", "lower", null] },
  { id: "ppl", name: "Push / Pull / Legs", types: ["push", "pull", "lower", null] },
  { id: "fbeod", name: "FBEOD", types: ["full_body", null] },
  { id: "cardio", name: "Cardio", types: ["cardio", null] }
];
function splitFromTemplate(id, startDate) {
  const preset = SPLIT_TEMPLATES.find((item) => item.id === id);
  return {
    name: preset?.name ?? "My split",
    enabled: true,
    start_date: startDate,
    steps: (preset?.types ?? ["upper", null]).map((workout_type_id) => ({ workout_type_id }))
  };
}
function splitStepOnDate(split, date) {
  const dayNumber = (value) => {
    const parsed = parseLocalDate(value);
    return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()) / 864e5;
  };
  const size = split.steps.length;
  const shift = followsWorkouts(split) ? null : split.shift;
  if (size && shift && date >= shift.from_date)
    return (shift.step + dayNumber(date) - dayNumber(shift.from_date)) % size;
  const elapsed = dayNumber(date) - dayNumber(split.start_date);
  return elapsed < 0 || !size ? null : elapsed % size;
}
function currentSplitStep(split, today) {
  if (!split.steps.length) return null;
  return followsWorkouts(split) ? split.next_step ?? null : splitStepOnDate(split, today);
}
function nextTrainingStep(split, step) {
  const size = split.steps.length;
  for (let ahead = 1; ahead <= size; ahead += 1) {
    const next = (step + ahead) % size;
    if (split.steps[next].workout_type_id !== null) return next;
  }
  return step;
}
function followsWorkouts(split) {
  return split.progression !== "calendar";
}
var MOST_WORKOUTS_IN_ANY_ORDER = 4;
function replay(steps, index, workouts) {
  const size = steps.length;
  let moved = 0;
  const done = /* @__PURE__ */ new Set();
  const unfinished = [];
  for (const { typeId } of workouts) {
    const other = unfinished.indexOf(typeId);
    if (other >= 0) {
      unfinished.splice(other, 1);
      continue;
    }
    const offset = steps.findIndex((_, ahead) => steps[(index + ahead) % size].includes(typeId));
    if (offset < 0) continue;
    const step = (index + offset) % size;
    unfinished.push(...steps[step].filter((item) => item !== typeId));
    done.add(step);
    moved += offset + 1;
    index = (step + 1) % size;
  }
  return { index, moved, done };
}
function namesDoneDay(steps, day) {
  const next = steps[day.index].join();
  return [...day.done].some((step) => steps[step].join() === next);
}
function everyOrder(items) {
  if (items.length < 2) return [[...items]];
  return items.flatMap(
    (item, at) => everyOrder(items.filter((_, other) => other !== at)).map((rest) => [item, ...rest])
  );
}
function doDay(steps, index, workouts, anyOrder) {
  const given = replay(steps, index, workouts);
  if (!anyOrder || workouts.length > MOST_WORKOUTS_IN_ANY_ORDER || !namesDoneDay(steps, given))
    return given;
  let best = given;
  for (const order of everyOrder(workouts)) {
    const day = replay(steps, index, order);
    if (day.moved >= given.moved) continue;
    const better = Number(namesDoneDay(steps, best)) - Number(namesDoneDay(steps, day));
    if (better > 0 || better === 0 && day.moved < best.moved) best = day;
  }
  return best;
}
function followSplit({ steps: days, any_order_from: anyOrderFrom }, { from, step, until }, logged) {
  const steps = days.map(splitDayTypeIds);
  const size = steps.length;
  let index = step;
  let day = from;
  const daysOff = (count) => {
    for (let left = count; left > 0 && !steps[index].length; left -= 1) index = (index + 1) % size;
  };
  const byDay = /* @__PURE__ */ new Map();
  for (const workout of logged)
    if (from <= workout.date && workout.date <= until)
      byDay.set(workout.date, [...byDay.get(workout.date) ?? [], workout]);
  for (const [date, workouts] of [...byDay].sort(([left], [right]) => left.localeCompare(right))) {
    daysOff(daysBetween(day, date));
    const did = doDay(steps, index, workouts, anyOrderFrom != null && date >= anyOrderFrom);
    index = did.index;
    if (!did.done.size && date < until) daysOff(1);
    day = addDays(date, 1);
  }
  daysOff(daysBetween(day, until));
  return index;
}
function previewDay(split, date, step) {
  const item = split.steps[step];
  return { date, step, typeId: item.workout_type_id, typeIds: splitDayTypeIds(item) };
}
function splitPreview(split, from, count = 7) {
  if (followsWorkouts(split)) return followedSplitPreview(split, from, count);
  return Array.from({ length: count }, (_, offset) => {
    const date = addDays(from, offset);
    const index = splitStepOnDate(split, date);
    return index === null ? { date, typeId: void 0, typeIds: [] } : previewDay(split, date, index);
  });
}
function followedSplitPreview(split, from, count) {
  const size = split.steps.length;
  const first = split.next_date ?? split.start_date;
  let index = split.next_step ?? 0;
  let saved = split.rest_saved === true;
  let started = false;
  return Array.from({ length: count }, (_, offset) => {
    const date = addDays(from, offset);
    if (!size || date < first) return { date, typeId: void 0, typeIds: [] };
    if (started) index = (index + 1) % size;
    started = true;
    if (saved && split.steps[index].workout_type_id === null) {
      saved = false;
      index = (index + 1) % size;
    }
    return previewDay(split, date, index);
  });
}
function splitCalendarDays(split, today, daysAhead) {
  const days = /* @__PURE__ */ new Map();
  if (!split?.enabled) return days;
  for (const day of split.missed_days ?? []) {
    if (day.workout_date < today)
      days.set(
        day.workout_date,
        day.workout_type_ids?.length ? day.workout_type_ids : [day.workout_type_id]
      );
  }
  for (const { date, typeIds } of splitPreview(split, today, daysAhead + 1)) {
    if (typeIds.length) days.set(date, typeIds);
  }
  return days;
}

// src/pendingWorkoutPreview.ts
function alreadySaved(workouts, preview) {
  return Boolean(
    preview.client_session_id && workouts.some((workout) => workout.client_session_id === preview.client_session_id)
  );
}

// src/upNextDone.ts
function plannedTypeIds(recommendation) {
  if (recommendation.is_rest_day || recommendation.needs_split_update) return [];
  return [
    recommendation.workout_type?.id ?? recommendation.category,
    ...(recommendation.extra_workout_types ?? []).map((type) => type.id)
  ];
}
function loggedTypeId(workout) {
  return workout.workout_type_id ?? workout.category;
}
function movesOn(split, seen, { done, fresh, saved }, today) {
  const waiting = new Set(fresh.map((workout) => workout.id));
  const sessions = new Map(saved.map(({ id }) => [id, id]));
  for (const { id, client_session_id: session } of saved) if (session) sessions.set(id, session);
  const once = new Map(saved.map((workout) => [sessions.get(workout.id), workout]));
  const counted = [...once.values()].filter((workout) => !workout.is_sample && !waiting.has(workout.id)).sort((left, right) => left.created_at.localeCompare(right.created_at));
  const startTime = (workout) => (workout.start_time ?? "").slice(0, 5);
  const inOrder = (items) => [...items].sort((left, right) => startTime(left).localeCompare(startTime(right))).map((workout) => ({ date: workout.workout_date, typeId: loggedTypeId(workout) }));
  const { shift, start_date, steps } = split;
  const next = split.next_step;
  const starts = shift ? [{ from: shift.from_date, step: shift.step }] : steps.map((_, step) => ({ from: start_date, step }));
  const start = starts.find(
    (item) => followSplit(split, { ...item, until: seen }, inOrder(counted)) === next
  );
  const isRest = (step) => steps[step].workout_type_id === null;
  const named = (step) => isRest(next) && isRest(step) ? nextTrainingStep(split, step) : step;
  return [done, fresh].every((items) => {
    const step = start ? followSplit(split, { ...start, until: today }, inOrder([...counted, ...items])) : followSplit(split, { from: start_date, step: next, until: today }, inOrder(items));
    return named(step) !== named(next);
  });
}
function upNextDone({
  recommendation,
  dashboard,
  uncounted,
  workouts,
  today
}) {
  const planned = recommendation ? plannedTypeIds(recommendation) : [];
  if (!recommendation || !planned.length) return null;
  const split = dashboard.training_split;
  const lastCountedDate = dashboard.history?.last_workout_date ?? "";
  const fresh = uncounted.filter(
    ({ isNew, workout }) => isNew && !alreadySaved(dashboard.recent_workouts ?? [], workout)
  ).map(({ workout }) => workout);
  if (recommendation.split_name && split?.enabled && !followsWorkouts(split)) {
    const date2 = recommendation.scheduled_date ?? today;
    if (date2 > today) return null;
    const logged = workouts.filter((workout) => workout.workout_date === date2).map(loggedTypeId);
    if (!planned.every((typeId) => logged.includes(typeId))) return null;
    return {
      date: date2,
      nextAfterSync: date2 < today && fresh.some((workout) => workout.workout_date === date2)
    };
  }
  const done = fresh.filter(
    (workout) => planned.includes(loggedTypeId(workout)) && workout.workout_date <= today
  );
  const date = done.map((workout) => workout.workout_date).sort().at(-1);
  if (!date) return null;
  if (recommendation.split_name && split && split.start_date > today) return null;
  if (recommendation.split_name && split?.next_step != null) {
    const seen = dashboard.recommendation?.scheduled_date ?? today;
    const saved = [...workouts, ...dashboard.recent_workouts ?? []];
    if (!movesOn(split, seen, { done, fresh, saved }, today)) return null;
  } else if (date < lastCountedDate) return null;
  return { date, nextAfterSync: true };
}
var NEXT_AFTER_SYNC = "Your next workout shows once this syncs.";
function upNextDoneLabel({ date }, today) {
  if (date === today) return "Done today";
  return date === addDays(today, -1) ? "Done yesterday" : `Done ${shortDate(date)}`;
}
export {
  MAX_EXTRA_DAY_TYPES,
  MAX_SPLIT_DAYS,
  NEXT_AFTER_SYNC,
  SPLIT_TEMPLATES,
  addDays,
  currentSplitStep,
  followSplit,
  followsWorkouts,
  nextTrainingStep,
  splitCalendarDays,
  splitDayTypeIds,
  splitFromTemplate,
  splitPreview,
  splitPreviewLabel,
  splitStepOnDate,
  upNextDone,
  upNextDoneLabel,
  withExplicitDayTypes
};
