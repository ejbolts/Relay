// ../../../home/user/wt/back-off/frontend/src/setFieldValues.ts
function setKindOf(item) {
  if (item.set_type === "warmup" || item.warmup) return "warmup";
  if (item.set_type === "drop") return "drop";
  if (item.failed) return "failure";
  return "normal";
}

// ../../../home/user/wt/back-off/frontend/src/workoutSets.ts
function createWorkoutSet(kind, previous, isFirstSet = previous === void 0, defaultRest = null) {
  const setType = isFirstSet || previous?.warmup ? "warmup" : previous?.set_type ?? "normal";
  return {
    reps: kind === "strength" ? previous?.reps ?? null : null,
    weight_kg: kind === "strength" ? previous?.weight_kg ?? null : null,
    // Effort is logged only when picked; last time's RPE is shown as a hint instead.
    rpe: null,
    rest_seconds: kind === "strength" ? previous?.rest_seconds ?? defaultRest : null,
    duration_seconds: kind === "cardio" ? previous?.duration_seconds ?? null : null,
    distance_km: kind === "cardio" ? previous?.distance_km ?? null : null,
    calories_kcal: kind === "cardio" ? previous?.calories_kcal ?? null : null,
    average_heart_rate_bpm: kind === "cardio" ? previous?.average_heart_rate_bpm ?? null : null,
    incline_percent: kind === "cardio" ? previous?.incline_percent ?? null : null,
    steps_per_minute: kind === "cardio" ? previous?.steps_per_minute ?? null : null,
    speed_kph: kind === "cardio" ? previous?.speed_kph ?? null : null,
    notes: null,
    set_type: setType,
    failed: false,
    target_reps: previous?.target_reps ?? null,
    warmup: setType === "warmup",
    completed: false
  };
}
function withSuggestedValues(kind, item) {
  return kind === "strength" ? { ...item, suggested: { weight_kg: item.weight_kg, reps: item.reps } } : item;
}
function createSuggestedWorkoutSet(kind, previous) {
  return withSuggestedValues(kind, {
    ...createWorkoutSet(kind, previous, false),
    rest_seconds: kind === "strength" ? previous.rest_seconds : null
  });
}
var isWorkingKind = (item) => ["normal", "failure"].includes(setKindOf(item));
function suggestedAlike(a, b, field) {
  if (!a.suggested || !b.suggested) return true;
  return (a.suggested[field] ?? null) === (b.suggested[field] ?? null);
}
function suggestNextSetFromLoggedSet(kind, sets, loggedIndex) {
  const logged = sets[loggedIndex];
  const next = sets[loggedIndex + 1];
  if (kind !== "strength" || !logged?.completed || !next?.fromPrevious || next.completed) {
    return sets;
  }
  if (!isWorkingKind(logged) || !isWorkingKind(next)) return sets;
  if (next.machine_photo_id !== logged.machine_photo_id) return sets;
  if (!suggestedAlike(logged, next, "weight_kg")) return sets;
  const { weight_kg } = logged;
  const reps = suggestedAlike(logged, next, "reps") ? logged.reps : next.reps;
  if (next.weight_kg === weight_kg && next.reps === reps) return sets;
  return sets.map(
    (item, index) => index === loggedIndex + 1 ? { ...item, weight_kg, reps } : item
  );
}
function latestExerciseSets(workouts, exerciseId, onOrBeforeDate, excludedWorkoutId) {
  const newestFirst = [...workouts].sort(
    (left, right) => right.workout_date.localeCompare(left.workout_date) || right.created_at.localeCompare(left.created_at)
  );
  const sessions = [];
  for (const workout of newestFirst) {
    if (workout.id === excludedWorkoutId || workout.workout_date > onOrBeforeDate) continue;
    const movement = workout.movements.find((item) => item.exercise.id === exerciseId);
    const completedSets = movement?.sets.filter((item) => item.completed).sort((left, right) => left.order_index - right.order_index);
    if (!completedSets?.some(isLoggedWorkingSet)) continue;
    sessions.push(completedSets);
    if (sessions.length === 2) break;
  }
  const [latest, before] = sessions;
  if (!latest) return [];
  const working = latest.filter(isLoggedWorkingSet);
  const missing = (before?.filter(isLoggedWorkingSet).length ?? 0) - working.length;
  if (missing <= 0) return latest;
  const last = working[working.length - 1];
  const lastIndex = latest.lastIndexOf(last);
  const repeats = Array.from({ length: missing }, (_, offset) => ({
    ...last,
    id: `${last.id}-repeat-${offset + 1}`,
    notes: null
  }));
  return [...latest.slice(0, lastIndex + 1), ...repeats, ...latest.slice(lastIndex + 1)];
}
function isLoggedWorkingSet(item) {
  return item.completed && item.set_type !== "warmup" && !item.warmup;
}

// ../../../home/user/wt/back-off/frontend/src/weightUnits.ts
var KG_TO_LB = 2.2046226218;
function weightFromKg(kg, unit) {
  return unit === "lb" ? kg * KG_TO_LB : kg;
}
function weightToKg(value, unit) {
  return unit === "lb" ? value / KG_TO_LB : value;
}

// ../../../home/user/wt/back-off/frontend/src/repProgression.ts
function nextWeightKg(weightKg, unit) {
  if (unit === "kg") return Math.round((weightKg + 2.5) * 100) / 100;
  return weightToKg(Math.round((weightFromKg(weightKg, "lb") + 5) * 100) / 100, "lb");
}
function progressionTarget(range, lastSession, unit) {
  const working = lastSession.filter(
    (item) => item.completed && !item.warmup && item.set_type !== "warmup" && item.reps != null
  );
  if (!working.length) return { kind: "start" };
  const weightKg = Math.max(...working.map((item) => item.weight_kg ?? 0));
  const topSets = working.filter((item) => (item.weight_kg ?? 0) === weightKg);
  if (topSets.every((item) => (item.reps ?? 0) >= range.max))
    return {
      kind: "increase",
      weightKg,
      nextWeightKg: weightKg > 0 ? nextWeightKg(weightKg, unit) : null
    };
  return { kind: "hold", weightKg };
}
function progressionWeightKg(target) {
  if (target.kind === "increase") return target.nextWeightKg;
  return target.kind === "hold" && target.weightKg > 0 ? target.weightKg : null;
}

// ../../../home/user/wt/back-off/frontend/src/lastSessionSet.ts
function kindGroup(item) {
  const kind = setKindOf(item);
  return kind === "failure" ? "normal" : kind;
}
function matchingLastSessionSet(rows, rowIndex, lastSession) {
  const row = rows[rowIndex];
  if (!row) return void 0;
  const group = kindGroup(row);
  const position = rows.slice(0, rowIndex).filter((item) => kindGroup(item) === group).length;
  return lastSession.filter((item) => kindGroup(item) === group)[position];
}
function lastSessionSetFor(rows, rowIndex, lastSession) {
  return matchingLastSessionSet(rows, rowIndex, lastSession) ?? lastSession.filter((item) => kindGroup(item) === kindGroup(rows[rowIndex])).at(-1);
}
function withTargetWeight(rows, lastSession, target) {
  const targetKg = target && progressionWeightKg(target);
  if (!target || target.kind === "start" || targetKg === null) return [...rows];
  return rows.map((row, index) => {
    if (row.weight_kg != null || kindGroup(row) === "warmup") return row;
    const last = lastSessionSetFor(rows, index, lastSession);
    return last && (last.weight_kg ?? 0) < target.weightKg ? { ...row, weight_kg: last.weight_kg ?? null, reps: last.reps ?? row.reps } : { ...row, weight_kg: targetKg };
  });
}
function withLastSessionReps(rows, lastSession) {
  return rows.map((row, index) => {
    if (kindGroup(row) === "warmup") return row;
    const last = matchingLastSessionSet(rows, index, lastSession);
    if (!last || last.reps == null || (last.weight_kg ?? null) !== (row.weight_kg ?? null)) {
      return row;
    }
    return { ...row, reps: last.reps };
  });
}
function withLastSessionValues(rows, lastSession, defaultRest) {
  return rows.map((row, index) => {
    const last = lastSessionSetFor(rows, index, lastSession);
    return {
      ...row,
      weight_kg: row.weight_kg ?? last?.weight_kg ?? null,
      reps: row.reps ?? last?.reps ?? null,
      rest_seconds: row.rest_seconds ?? last?.rest_seconds ?? defaultRest
    };
  });
}

// ../../../home/user/wt/back-off/frontend/src/workoutStartMovements.ts
function emptyDraftSet(kind, previous, defaultRest, key) {
  return {
    key,
    ...createWorkoutSet(kind, previous, previous === void 0, defaultRest),
    restRevealed: true,
    ...previous && { fromPrevious: true },
    ...previous?.suggested && { suggested: previous.suggested }
  };
}
function suggestedSetsFromHistory(workouts, exercise, onOrBeforeDate, excludedWorkoutId, olderHistory, defaultRest, newKey) {
  let previousSets = latestExerciseSets(workouts, exercise.id, onOrBeforeDate, excludedWorkoutId);
  const older = olderHistory?.get(exercise.id)?.latest;
  if (!previousSets.length && older && older.workout_id !== excludedWorkoutId && older.workout_date <= onOrBeforeDate) {
    previousSets = older.sets;
  }
  if (!previousSets.length) return [emptyDraftSet(exercise.kind, void 0, defaultRest, newKey())];
  return previousSets.map((previous) => ({
    key: newKey(),
    ...createSuggestedWorkoutSet(exercise.kind, previous),
    fromPrevious: true,
    restRevealed: false
  }));
}
function latestSessionOf(exerciseId, context) {
  const { workouts, historyBaselines, date } = context;
  const loaded = latestExerciseSets(workouts, exerciseId, date);
  if (loaded.length || !historyBaselines || date < historyBaselines.before) return loaded;
  const older = historyBaselines.byExercise.get(exerciseId)?.latest;
  return older && older.workout_date <= date ? older.sets : [];
}
function withLastSessionWarmups(kind, rows, lastSession, newKey) {
  if (kind !== "strength" || rows.some((row) => setKindOf(row) === "warmup")) return rows;
  const warmups = lastSession.filter((set) => setKindOf(set) === "warmup").map((previous) => ({
    key: newKey(),
    ...createSuggestedWorkoutSet(kind, previous),
    fromPrevious: true,
    restRevealed: false
  }));
  return warmups.length ? [...warmups, ...rows] : rows;
}
function templateMovement(exercise, plannedSets, repRange, target, lastSession, context) {
  const { workouts, historyBaselines, date, defaultRest, newKey } = context;
  return {
    key: newKey(),
    exercise,
    ...repRange && { repRange },
    notes: "",
    machinePhotoIds: [],
    machinePhotosInitialized: false,
    supersetKey: null,
    isComplete: false,
    sets: plannedSets ? (
      // At last time's weight, a row shows last time's reps: the range is the target.
      withLastSessionReps(
        // What the plan leaves blank comes from last time, as for an exercise added by hand.
        withLastSessionValues(
          withLastSessionWarmups(
            exercise.kind,
            withTargetWeight(
              plannedSets.map((set) => ({
                ...createWorkoutSet(exercise.kind),
                ...set,
                key: newKey(),
                warmup: set.set_type === "warmup",
                completed: false,
                fromPrevious: true,
                restRevealed: false
              })),
              lastSession,
              target
            ),
            lastSession,
            newKey
          ),
          lastSession,
          exercise.kind === "strength" ? defaultRest : null
        ),
        lastSession
      ).map((row) => withSuggestedValues(exercise.kind, row))
    ) : suggestedSetsFromHistory(
      workouts,
      exercise,
      date,
      void 0,
      historyBaselines && date >= historyBaselines.before ? historyBaselines.byExercise : null,
      defaultRest,
      newKey
    )
  };
}
function templateDraftMovements(items, context) {
  return items.map(({ exercise, plannedSets, repRange }) => {
    const ranged = repRange && plannedSets && exercise.kind !== "cardio";
    const lastSession = plannedSets && exercise.kind === "strength" ? latestSessionOf(exercise.id, context) : [];
    const target = ranged ? progressionTarget(repRange, lastSession, context.weightUnit) : null;
    return templateMovement(exercise, plannedSets, repRange, target, lastSession, context);
  });
}
export {
  suggestNextSetFromLoggedSet,
  templateDraftMovements
};
