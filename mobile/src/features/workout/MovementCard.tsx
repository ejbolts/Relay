import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextInput,
} from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  historyOnMachine,
  lastWorkingSessionSets,
  machineAliases,
  movementHistory,
  recentExerciseHistory,
} from '../../../../frontend/src/exerciseHistory';
import { EXTRA_REP_KINDS, hasExtraReps, tracksExtraReps } from '../../../../frontend/src/extraReps';
import { matchingLastSessionSet } from '../../../../frontend/src/lastSessionSet';
import {
  footerCollapseFinishes,
  foldedMovementSummary,
  workingSetsDone,
} from '../../../../frontend/src/movementFold';
import { lastDoneShort, timeSince } from '../../../../frontend/src/machineHistory';
import { bodyweightContext, heaviestLoggedSetKey } from '../../../../frontend/src/relativeStrength';
import { progressionHint, progressionTarget } from '../../../../frontend/src/repProgression';
import { unusualSetEntryWarning } from '../../../../frontend/src/setEntryConfirmation';
import {
  RPE_OPTIONS,
  SET_KINDS,
  setKindOf,
  setNumberLabels,
  type SetKind,
} from '../../../../frontend/src/setFieldValues';
import type {
  ExerciseHistoryBaseline,
  TrackedSet,
  TrackedWorkout,
} from '../../../../frontend/src/types';
import { formatSeconds, localDate } from '../../../../frontend/src/utils';
import {
  weightInputKg,
  weightInputValue,
  type WeightUnit,
} from '../../../../frontend/src/weightUnits';
import { isAllTimePr, prBadgeLabel } from '../../../../frontend/src/workoutPr';
import type {
  WorkoutDraftMovement,
  WorkoutDraftSet,
} from '../../../../frontend/src/workoutMovements';
import {
  previousSetRests,
  restRowShown,
  restToAdd,
} from '../../../../frontend/src/workoutRestHistory';
import { hasRecordedPerformance } from '../../../../frontend/src/workoutSets';
import { supersetGroupName } from '../../../../frontend/src/workoutSupersets';
import { useAuthorisedImage } from '../../data/authorisedImage';
import { useExercises, useTrainingPreferences } from '../../data/queries';
import { cardSurface } from '../../ui/components';
import { haptics } from '../../ui/haptics';
import { Icon, type IconPair } from '../../ui/Icon';
import { MenuButton, type MenuItem } from '../../ui/MenuButton';
import { promptText } from '../../ui/prompts';
import { useTheme } from '../../ui/theme';
import { showToast } from '../../ui/Toast';
import { ExerciseIcon } from '../../ui/ExerciseIcon';
import { LoggerTipSlot, useLoggerTips } from '../guides/LoggerTips';
import { restTimesPreference } from '../settings/devicePreferences';
import { CardioSetImport } from './CardioSetImport';
import { lastUsedMachines, useMachinePhotos } from './loggerQueries';
import type { SetMove } from './loggerState';
import { formatPlain, NumberField, parseDecimal, parseWhole } from './NumberField';
// Train together (stream M): partners' latest sets on this lift.
import { PartnerPace } from '../train/TrainDeck';
import { restMenuItems } from './restChoices';
import { SetDragGesture, useSetDrag } from './SetDrag';
import { SetInsertRow, SetRestRow } from './SetRestRow';

export interface MovementActions {
  updateSet: (movementKey: string, setKey: string, update: Partial<WorkoutDraftSet>) => void;
  addSet: (movementKey: string) => void;
  /** Adds a set at `position`, the "+" between sets. Without it the card offers no "+". */
  insertSet?: (movementKey: string, position: number) => void;
  /** `via` says a swipe deleted it, rather than the set menu. */
  deleteSet: (movementKey: string, setKey: string, via?: 'swipe') => void;
  /** Moves a set by its key, one place or into another set's place. */
  moveSet: (movementKey: string, setKey: string, move: SetMove) => void;
  setKind: (movementKey: string, setKey: string, kind: SetKind) => void;
  completeExercise: (movementKey: string, isComplete: boolean) => void;
  openActions: (movementKey: string) => void;
  skipHighRepWarning: () => void;
  /** Opens the exercise's machines. */
  openMachines: (movementKey: string) => void;
  /** Pins the machines the exercise's last session used, for a movement that has none yet. */
  restoreMachines: (movementKey: string, machinePhotoIds: string[]) => void;
  /** Brings the exercise's header back into view, after folding it from the bottom of its card. */
  revealMovement?: (movementKey: string) => void;
  /** Opens the details of the PR a set earned, from its badge. */
  showRecord?: (movementKey: string, setKey: string) => void;
}

const NO_BADGES: ReadonlyMap<string, string[]> = new Map();
const MACHINE_EQUIPMENT = /machine|cable|smith/i;
/** The web's vertical ⋮ beside each exercise. */
const MORE_VERTICAL: IconPair = { sf: 'ellipsis', md: 'more-vert' };

/** One exercise of the live workout: its target, sets and actions. */
export const MovementCard = memo(function MovementCard({
  number: order,
  movement,
  lastDone = null,
  bodyweight = null,
  supersetNames,
  history,
  olderLatest = null,
  excludedWorkoutId,
  prBadges = NO_BADGES,
  workoutDate,
  weightUnit,
  skipHighRepWarning,
  machineTip = false,
  supersetUpNext = false,
  actions,
  trainPace = false,
}: {
  /** Its place in the workout, on the picture's badge. */
  number: number;
  movement: WorkoutDraftMovement;
  /** The day the exercise was last done, shown as "Yesterday" or "3 days ago". */
  lastDone?: string | null;
  /** The bodyweight the workout is logged at, for the heaviest set's "1.03× BW". */
  bodyweight?: number | null;
  /** The names in this exercise's superset, in order, when it is in one. */
  supersetNames: string[] | null;
  history: TrackedWorkout[];
  /** The exercise's latest session before the loaded history, if any. */
  olderLatest?: ExerciseHistoryBaseline['latest'];
  /** A saved workout being resumed, which is not its own last session. */
  excludedWorkoutId?: string;
  /** Record labels by set key, for sets that beat a record. */
  prBadges?: ReadonlyMap<string, string[]>;
  workoutDate: string;
  weightUnit: WeightUnit;
  skipHighRepWarning: boolean;
  /** The machine photo tip applies: a machine or cable exercise logged a few times without one. */
  machineTip?: boolean;
  /** Next to do in its superset's round in progress: opens if folded and says "Up next". */
  supersetUpNext?: boolean;
  actions: MovementActions;
  /** Train together: show partners' latest sets on this lift above the set columns. */
  trainPace?: boolean;
}) {
  const { colors, type, radius, space } = useTheme();
  const cardio = movement.exercise.kind === 'cardio';
  const exerciseId = movement.exercise.id;
  // Machines show for machine, cable and Smith exercises, and whenever one is pinned.
  const machineRow =
    !cardio &&
    (movement.machinePhotoIds.length > 0 ||
      MACHINE_EQUIPMENT.test(movement.exercise.equipment ?? ''));
  const machines = useMachinePhotos(exerciseId, machineRow).data;
  const aliases = useMemo(() => machineAliases(machines ?? []), [machines]);
  const machineNames = useMemo(
    () => new Map((machines ?? []).map((photo) => [photo.id, photo.caption || 'Machine'])),
    [machines],
  );
  const pinnedMachine = movement.machinePhotoIds.at(-1);
  // The catalogue's copy of the exercise, as on the web, so turning partial and assisted reps on
  // from this card's menu shows their fields at once.
  const extraReps = tracksExtraReps(
    useExercises().data?.find((item) => item.id === exerciseId) ?? movement.exercise,
  );
  // A movement new to this workout starts on the machines its last session used, as on the web.
  const { restoreMachines } = actions;
  useEffect(() => {
    if (cardio || movement.machinePhotosInitialized) return;
    let active = true;
    lastUsedMachines(exerciseId)
      .then((photos) => {
        if (active)
          restoreMachines(
            movement.key,
            photos.map((photo) => photo.id),
          );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [cardio, exerciseId, movement.key, movement.machinePhotosInitialized, restoreMachines]);
  // Hints come from the last session with working sets, as on the web, reaching back into
  // older history when the loaded workouts don't include the exercise. With a machine pinned,
  // its own sessions supply them, and the rests too.
  const exerciseHistory = useMemo(
    () =>
      recentExerciseHistory(
        history.filter((workout) => workout.workout_date <= workoutDate),
        movement.exercise.id,
        excludedWorkoutId,
        Number.POSITIVE_INFINITY,
        olderLatest,
      ),
    [history, movement.exercise.id, workoutDate, excludedWorkoutId, olderLatest],
  );
  const pinnedHistory = useMemo(
    () => movementHistory(exerciseHistory, pinnedMachine, aliases),
    [exerciseHistory, pinnedMachine, aliases],
  );
  const lastSession = useMemo(() => lastWorkingSessionSets(pinnedHistory), [pinnedHistory]);
  // Settings > Show rest times draws each set's rest between the sets, as on the web.
  const showRestTimes = restTimesPreference.use();
  const defaultRest = useTrainingPreferences().data?.default_rest_seconds ?? null;
  const { insertSet } = actions;
  const target =
    movement.repRange && !cardio
      ? progressionHint(
          movement.repRange,
          progressionTarget(movement.repRange, lastSession, weightUnit),
          weightUnit,
        )
      : null;
  const labels = setNumberLabels(movement.sets);
  const name = movement.exercise.name;
  // The bodyweight ratio is said once per exercise, on its heaviest logged set, as on the web.
  const ratioSetKey = cardio ? null : heaviestLoggedSetKey(movement.sets);
  const pinnedPhoto = machines?.find((photo) => photo.id === pinnedMachine) ?? null;
  // Finished exercises open folded, as on the web, and reopen when marked as not finished;
  // ticking sets never folds a card, only the collapse controls do, so the next set stays in reach.
  const [expanded, setExpanded] = useState(!movement.isComplete);
  const [wasComplete, setWasComplete] = useState(movement.isComplete);
  if (wasComplete !== movement.isComplete) {
    setWasComplete(movement.isComplete);
    if (!movement.isComplete) setExpanded(true);
  }
  // The next exercise in a superset round opens, as on the web, so its set is in reach.
  const [wasUpNext, setWasUpNext] = useState(supersetUpNext);
  if (wasUpNext !== supersetUpNext) {
    setWasUpNext(supersetUpNext);
    if (supersetUpNext) setExpanded(true);
  }
  const toggle = () => {
    haptics.selection();
    setExpanded((current) => !current);
  };
  const { revealMovement } = actions;
  // Once green, the collapse button under the sets finishes the exercise too, as on the web.
  const footerFinishes = footerCollapseFinishes(movement);
  const collapseFromFooter = () => {
    haptics.selection();
    if (footerFinishes) actions.completeExercise(movement.key, true);
    setExpanded(false);
    revealMovement?.(movement.key);
  };
  const allWorkingSetsDone = workingSetsDone(movement.sets);
  // Holding a set and dragging it moves it, as the web's set handle does.
  const { moveSet } = actions;
  const dropSet = useCallback(
    (setKey: string, targetKey: string) => moveSet(movement.key, setKey, { to: targetKey }),
    [moveSet, movement.key],
  );
  const setKeys = movement.sets.map((item) => item.key);
  const setDrag = useSetDrag(setKeys, dropSet);
  const dragFrom = setDrag.drag ? setKeys.indexOf(setDrag.drag.key) : -1;
  // Tips keep away while a set is being dragged.
  const { hold: holdTips } = useLoggerTips();
  const dragging = !!setDrag.drag;
  useEffect(
    () => (dragging ? holdTips(`drag:${movement.key}`) : undefined),
    [dragging, holdTips, movement.key],
  );

  return (
    <View
      accessibilityLabel={name}
      style={[
        cardSurface(colors),
        styles.card,
        { padding: space.lg },
        movement.isComplete && { borderColor: `${colors.good}8C` },
      ]}
    >
      {supersetNames && (
        <View style={styles.badgeRow}>
          <Icon name={{ sf: 'link', md: 'link' }} size={12} color={colors.accentText} />
          <Text style={[type.caption, { color: colors.accentText, fontWeight: '700' }]}>
            {supersetGroupName(supersetNames.length)}
          </Text>
          {supersetUpNext && (
            <Text style={[type.caption, { color: colors.good, fontWeight: '800' }]}>Up next</Text>
          )}
        </View>
      )}
      <View style={styles.header}>
        <View>
          <ExerciseIcon exercise={movement.exercise} size={44} />
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.order, { backgroundColor: colors.accent, borderColor: colors.surface }]}
          >
            <Text style={[styles.orderText, { color: colors.onAccent }]}>{order}</Text>
          </View>
        </View>
        {/* Tapping the header folds or opens the card, as on the web; the chevron says so. */}
        <Pressable accessible={false} onPress={toggle} style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={[styles.name, { color: colors.accentText }]}>
            {name}
          </Text>
          {!cardio && !!lastDone && (
            <Text
              accessibilityLabel={`Last done ${timeSince(lastDone, localDate())}`}
              style={[type.footnote, { color: colors.secondary }]}
            >
              {lastDoneShort(lastDone, localDate())}
            </Text>
          )}
          {!!movement.swappedFrom && (
            <Text style={[type.footnote, { color: colors.muted }]}>
              Swapped from {movement.swappedFrom}
            </Text>
          )}
          {!!target && <Text style={[type.footnote, { color: colors.secondary }]}>{target}</Text>}
          {!!movement.notes.trim() && (
            <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={3}>
              {movement.notes.trim()}
            </Text>
          )}
          {!expanded && (
            <Text style={[type.caption, styles.foldSummary, { color: colors.secondary }]}>
              {foldedMovementSummary(movement.sets, cardio)}
            </Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${name}`}
          accessibilityState={{ expanded }}
          hitSlop={4}
          onPress={toggle}
          style={({ pressed }) => [styles.chevronButton, pressed && styles.pressed]}
        >
          {/* A folded card's chevron is tinted, as on the web, so it reads as "open me". */}
          <View style={[styles.chevronFace, !expanded && { backgroundColor: colors.accentSoft }]}>
            <Icon
              name={expanded ? 'chevronUp' : 'chevronDown'}
              size={18}
              color={expanded ? colors.secondary : colors.accentText}
            />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            movement.isComplete ? `Mark ${name} as not finished` : `Finish ${name}`
          }
          accessibilityState={{ selected: movement.isComplete }}
          onPress={() => {
            haptics.selection();
            actions.completeExercise(movement.key, !movement.isComplete);
          }}
          style={({ pressed }) => [
            styles.squareButton,
            movement.isComplete
              ? { backgroundColor: colors.good, borderColor: colors.good }
              : { backgroundColor: colors.surface, borderColor: colors.lineStrong },
            pressed && styles.pressed,
          ]}
        >
          <Icon
            name="check"
            size={18}
            color={movement.isComplete ? colors.onAccent : colors.secondary}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${name}`}
          onPress={() => {
            haptics.press();
            actions.openActions(movement.key);
          }}
          style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
        >
          <Icon name={MORE_VERTICAL} size={20} color={colors.accentText} />
        </Pressable>
      </View>

      {expanded && machineRow && (
        <LoggerTipSlot id="machine" eligible={machineTip && movement.machinePhotoIds.length === 0}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              pinnedMachine
                ? `Machine: ${machineNames.get(pinnedMachine) ?? 'pinned'}`
                : `Choose a machine for ${name}`
            }
            onPress={() => actions.openMachines(movement.key)}
            style={({ pressed }) => [
              styles.machine,
              { backgroundColor: colors.surface2, borderRadius: radius.lg },
              pressed && styles.pressed,
            ]}
          >
            <MachineThumb url={pinnedPhoto?.thumbnail_url ?? null} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={[type.callout, { color: colors.text, fontWeight: '600' }]}
                numberOfLines={1}
              >
                {pinnedMachine
                  ? `${machineNames.get(pinnedMachine) ?? 'Machine'}${movement.machinePhotoIds.length > 1 ? ` +${movement.machinePhotoIds.length - 1}` : ''}`
                  : 'Choose machine'}
              </Text>
              {!!movement.machineSettings?.length && (
                <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={1}>
                  {movement.machineSettings
                    .map((setting) => `${setting.name} ${setting.value}`)
                    .join(' · ')}
                </Text>
              )}
            </View>
            <Icon name="chevronDown" size={18} color={colors.secondary} />
          </Pressable>
        </LoggerTipSlot>
      )}

      {expanded && trainPace && <PartnerPace exerciseId={exerciseId} unit={weightUnit} />}

      {expanded && (
        <>
          <View style={[styles.columns, { borderColor: colors.line }]}>
            <Text style={[styles.head, styles.setColumn, { color: colors.muted }]}>Set</Text>
            <Text style={[styles.head, styles.valueColumn, { color: colors.muted }]}>
              {cardio ? 'Min' : `Weight (${weightUnit})`}
            </Text>
            <Text style={[styles.head, styles.valueColumn, { color: colors.muted }]}>
              {cardio ? 'Km' : 'Reps'}
            </Text>
            <Text style={[styles.head, styles.rpeColumn, { color: colors.muted }]}>RPE</Text>
            <View style={styles.checkColumn} />
          </View>

          {insertSet && movement.sets.length > 0 && (
            <SetInsertRow beforeSet={1} onInsert={() => insertSet(movement.key, 0)} />
          )}
          {movement.sets.map((item, index) => {
            const number = index + 1;
            const restShown = restRowShown(item, cardio, showRestTimes);
            // Between two sets; after the last set, Add set does the same job.
            const onInsert =
              insertSet && index < movement.sets.length - 1
                ? () => insertSet(movement.key, index + 1)
                : undefined;
            const restHistory = item.machine_photo_id
              ? historyOnMachine(exerciseHistory, item.machine_photo_id, aliases)
              : pinnedHistory;
            const update = (values: Partial<WorkoutDraftSet>) =>
              actions.updateSet(movement.key, item.key, values);
            const removeRest = () => {
              const before = item.rest_seconds;
              update({ rest_seconds: null });
              showToast(
                'Rest removed',
                { label: 'Undo', run: () => update({ rest_seconds: before }) },
                { duration: 'quick' },
              );
            };
            const dragging = setDrag.drag?.key === item.key;
            const dropTarget = !!setDrag.drag && !dragging && setDrag.drag.target === index;
            return (
              <Animated.View
                key={item.key}
                testID={`set-block-${number}`}
                onLayout={(event) =>
                  setDrag.measure(item.key, {
                    y: event.nativeEvent.layout.y,
                    height: event.nativeEvent.layout.height,
                  })
                }
                style={
                  dragging && [
                    styles.dragging,
                    {
                      backgroundColor: colors.surfaceRaised,
                      borderRadius: radius.md,
                      shadowColor: colors.shadow,
                      transform: [{ translateY: setDrag.offset }, { scale: 1.02 }],
                    },
                  ]
                }
              >
                {dropTarget && (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.dropTarget,
                      dragFrom > index ? styles.dropAbove : styles.dropBelow,
                      { backgroundColor: colors.accent },
                    ]}
                  />
                )}
                <SetRow
                  movement={movement}
                  item={item}
                  index={index}
                  label={labels[index]}
                  previous={matchingLastSessionSet(movement.sets, index, lastSession)}
                  records={prBadges.get(item.key) ?? null}
                  ratio={
                    item.key === ratioSetKey && (item.bodyweight_kg ?? bodyweight) != null
                      ? bodyweightContext(
                          item.weight_kg,
                          item.bodyweight_kg ?? bodyweight,
                          weightUnit,
                        )
                      : null
                  }
                  machines={movement.machinePhotoIds.length > 1 ? movement.machinePhotoIds : null}
                  machineNames={machineNames}
                  extraReps={extraReps}
                  weightUnit={weightUnit}
                  skipHighRepWarning={skipHighRepWarning}
                  actions={actions}
                  drag={{
                    enabled: movement.sets.length > 1,
                    onStart: () => setDrag.start(item.key),
                    onMove: (dy) => setDrag.move(item.key, dy),
                    onEnd: (canceled) => setDrag.end(item.key, canceled),
                  }}
                />
                {restShown ? (
                  <SetRestRow
                    setNumber={number}
                    seconds={item.rest_seconds!}
                    ghost={
                      !item.completed &&
                      !item.restConfirmed &&
                      previousSetRests(movement.sets, index, restHistory)[0]?.seconds ===
                        item.rest_seconds
                    }
                    onChange={(seconds) => update({ rest_seconds: seconds })}
                    onRemove={removeRest}
                    onInsert={onInsert}
                  />
                ) : (
                  index < movement.sets.length - 1 && (
                    <SetInsertRow
                      beforeSet={number + 1}
                      onInsert={onInsert}
                      onAddRest={
                        !cardio && showRestTimes
                          ? (seconds) => update({ rest_seconds: seconds, restRevealed: true })
                          : undefined
                      }
                      suggestedRest={restToAdd(movement.sets, index, restHistory, defaultRest)}
                    />
                  )
                )}
              </Animated.View>
            );
          })}

          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add set to ${name}`}
              onPress={() => {
                haptics.tap();
                actions.addSet(movement.key);
              }}
              style={({ pressed }) => [
                styles.addSet,
                { backgroundColor: colors.accentSoft, borderRadius: radius.md },
                pressed && styles.pressed,
              ]}
            >
              <Icon name="plus" size={16} color={colors.accentText} />
              <Text style={[type.button, { color: colors.accentText }]}>Add set</Text>
            </Pressable>
            {/* Folds the card from its bottom edge; green once every working set is ticked. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${footerFinishes ? 'Finish and collapse' : 'Collapse'} ${name}`}
              onPress={collapseFromFooter}
              style={({ pressed }) => [
                styles.footerCollapse,
                { borderRadius: radius.md },
                allWorkingSetsDone
                  ? { backgroundColor: colors.goodSoft, borderColor: `${colors.good}73` }
                  : { backgroundColor: colors.surface2, borderColor: colors.lineStrong },
                pressed && styles.pressed,
              ]}
            >
              <Icon
                name="chevronUp"
                size={18}
                color={allWorkingSetsDone ? colors.good : colors.secondary}
              />
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
});

/** The pinned machine's photo at the start of the machine strip, as on the web. */
function MachineThumb({ url }: { url: string | null }) {
  const { colors, radius } = useTheme();
  const image = useAuthorisedImage(url);
  return (
    <View style={[styles.thumb, { backgroundColor: colors.surface3, borderRadius: radius.sm }]}>
      {image ? (
        <Image source={{ uri: image }} style={styles.thumbImage} />
      ) : (
        <Icon name={{ sf: 'wrench.adjustable', md: 'build' }} size={16} color={colors.secondary} />
      )}
    </View>
  );
}

const minutesFormat = (seconds: number | null) =>
  seconds === null ? '' : String(Number((seconds / 60).toFixed(2)));
const minutesParse = (text: string) => {
  const minutes = parseDecimal(text);
  return minutes === null ? null : Math.round(minutes * 60);
};

function SetRow({
  movement,
  item,
  index,
  label,
  previous,
  records,
  ratio,
  machines,
  machineNames,
  extraReps,
  weightUnit,
  skipHighRepWarning,
  actions,
  drag,
}: {
  movement: WorkoutDraftMovement;
  item: WorkoutDraftSet;
  index: number;
  label: string;
  previous: TrackedSet | undefined;
  /** The records this set beat, once it is logged. */
  records: string[] | null;
  /** "1.03× BW · at 82.5 kg BW", on the exercise's heaviest logged set. */
  ratio: string | null;
  /** With several machines pinned, the ones each set chooses between. */
  machines: string[] | null;
  machineNames: ReadonlyMap<string, string>;
  /** The exercise tracks partial and assisted reps, so each set offers them. */
  extraReps: boolean;
  weightUnit: WeightUnit;
  skipHighRepWarning: boolean;
  actions: MovementActions;
  /** Holding the row and dragging it reorders the sets. */
  drag: {
    enabled: boolean;
    onStart: () => void;
    onMove: (dy: number) => void;
    onEnd: (canceled: boolean) => void;
  };
}) {
  const { colors, type, radius } = useTheme();
  const swipeable = useRef<{ close: () => void } | null>(null);
  const firstField = useRef<ComponentRef<typeof TextInput>>(null);
  const secondField = useRef<ComponentRef<typeof TextInput>>(null);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const cardio = movement.exercise.kind === 'cardio';
  const number = index + 1;
  const update = (values: Partial<WorkoutDraftSet>) =>
    actions.updateSet(movement.key, item.key, values);
  const kindLabel = SET_KINDS.find((option) => option.kind === setKindOf(item))?.label;
  const suggested = item.fromPrevious === true && !item.completed;
  const weightFormat = useMemo(
    () => (kg: number | null) => weightInputValue(kg, weightUnit),
    [weightUnit],
  );
  const weightParse = (text: string) => weightInputKg(text, weightUnit, item.weight_kg);

  function complete() {
    if (item.completed) {
      update({ completed: false });
      return;
    }
    if (!hasRecordedPerformance(movement.exercise.kind, item)) {
      // Nothing to log yet: go to the field it needs instead of ticking it.
      haptics.warning();
      (cardio ? firstField : secondField).current?.focus();
      return;
    }
    const others = [...movement.sets.slice(0, index).reverse(), ...movement.sets.slice(index + 1)];
    const reference =
      others.find(
        (candidate) =>
          candidate.weight_kg !== null &&
          candidate.set_type === item.set_type &&
          candidate.warmup === item.warmup,
      )?.weight_kg ??
      others.find((candidate) => candidate.weight_kg !== null)?.weight_kg ??
      null;
    const warning = cardio
      ? null
      : unusualSetEntryWarning(
          {
            reps: item.reps,
            weightKg: item.weight_kg,
            referenceWeightKg: reference,
            skipHighRepWarning,
          },
          weightUnit,
        );
    const log = () => update({ completed: true, rest_seconds: item.rest_seconds });
    if (!warning) {
      log();
      return;
    }
    Alert.alert(warning.title, warning.message, [
      { text: 'Go back', style: 'cancel' },
      ...(warning.highReps
        ? [
            {
              text: "Log and don't ask again",
              onPress: () => {
                actions.skipHighRepWarning();
                log();
              },
            },
          ]
        : []),
      { text: 'Log set', onPress: log },
    ]);
  }

  // An unlogged set without an RPE offers last time's as a guide, as the web shows it faintly.
  const lastRpe = item.rpe === null && !item.completed && !cardio ? (previous?.rpe ?? null) : null;
  const editNote = () =>
    promptText({
      title: `Note for set ${number}`,
      value: item.notes ?? '',
      placeholder: 'Add a note',
      submitLabel: 'Save',
      multiline: true,
      onSubmit: (notes) => update({ notes: notes.trim() ? notes : null }),
    });

  const rpeItems: MenuItem[] = [
    { label: 'No RPE', checked: item.rpe === null, onPress: () => update({ rpe: null }) },
    ...RPE_OPTIONS.map((rpe) => ({
      label: String(rpe),
      checked: item.rpe === rpe,
      onPress: () => update({ rpe }),
    })),
  ];
  // Last time's RPE shows faintly in an unlogged set's RPE, as on the web.
  const rpeText = item.rpe !== null ? String(item.rpe) : lastRpe !== null ? String(lastRpe) : '–';
  const rpeInk = item.rpe !== null ? colors.text : colors.muted;

  // The set pill's menu, built each render so it always reflects the set as it is now.
  const setMenu: MenuItem[] = [
    ...(cardio
      ? []
      : SET_KINDS.map((option) => ({
          label: option.label,
          checked: option.kind === setKindOf(item),
          onPress: () => actions.setKind(movement.key, item.key, option.kind),
        }))),
    ...(cardio
      ? []
      : [
          {
            label: item.rest_seconds ? `Rest ${formatSeconds(item.rest_seconds)}` : 'Rest time',
            items: restMenuItems({
              current: item.rest_seconds,
              onPick: (seconds) => update({ rest_seconds: seconds }),
              onNone: () => update({ rest_seconds: null }),
            }),
          },
        ]),
    {
      label:
        item.rpe !== null
          ? `RPE ${item.rpe}`
          : lastRpe !== null
            ? `RPE · ${lastRpe} last time`
            : 'RPE',
      items: rpeItems,
    },
    { label: item.notes ? 'Edit note' : 'Add note', onPress: editNote },
    ...(machines
      ? [
          {
            label: item.machine_photo_id
              ? `Machine: ${machineNames.get(item.machine_photo_id) ?? 'pinned'}`
              : 'Machine',
            items: machines.map((id) => ({
              label: machineNames.get(id) ?? 'Machine',
              checked: item.machine_photo_id === id,
              onPress: () => update({ machine_photo_id: id }),
            })),
          },
        ]
      : []),
    ...(index > 0
      ? [{ label: 'Move up', onPress: () => actions.moveSet(movement.key, item.key, { by: -1 }) }]
      : []),
    ...(index < movement.sets.length - 1
      ? [{ label: 'Move down', onPress: () => actions.moveSet(movement.key, item.key, { by: 1 }) }]
      : []),
    {
      label: 'Delete set',
      destructive: true,
      onPress: () => actions.deleteSet(movement.key, item.key),
    },
  ];

  // A logged set is tinted green; rows stay opaque so the swipe's Delete never shows through.
  const rowColor = item.completed ? `${colors.good}1F` : 'transparent';
  return (
    <SetDragGesture {...drag}>
      <ReanimatedSwipeable
        ref={(methods) => {
          swipeable.current = methods;
        }}
        friction={2}
        rightThreshold={48}
        overshootRight={false}
        renderRightActions={() => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete set ${number}`}
            onPress={() => {
              swipeable.current?.close();
              actions.deleteSet(movement.key, item.key, 'swipe');
            }}
            style={[
              styles.deleteAction,
              { backgroundColor: colors.dangerFill, borderRadius: radius.md },
            ]}
          >
            <Icon name="trash" size={18} color={colors.onAccent} />
          </Pressable>
        )}
      >
        <View style={{ backgroundColor: colors.surface }}>
          {/* The tint covers the set and its details, such as the bodyweight ratio, as on the web. */}
          <View style={{ backgroundColor: rowColor, borderRadius: radius.md }}>
            <View style={styles.row}>
              <MenuButton
                accessibilityLabel={`Set ${number} type: ${kindLabel ?? 'Working set'}`}
                title={`Set ${number}${kindLabel ? ` · ${kindLabel}` : ''}`}
                items={setMenu}
                trigger={{
                  text: label,
                  color: /^\d+$/.test(label) ? colors.text : colors.accentText,
                }}
                width={34}
                height={36}
                fill={rowColor}
                cornerRadius={radius.sm}
                style={[styles.setColumn, styles.setBadge, { borderRadius: radius.sm }]}
              >
                <Text
                  style={[
                    type.callout,
                    type.number,
                    {
                      fontWeight: '700',
                      color: /^\d+$/.test(label) ? colors.text : colors.accentText,
                    },
                  ]}
                >
                  {label}
                </Text>
              </MenuButton>
              {cardio ? (
                <>
                  <View style={styles.valueColumn}>
                    <NumberField
                      ref={firstField}
                      label={`Duration minutes for set ${number}`}
                      value={item.duration_seconds}
                      format={minutesFormat}
                      parse={minutesParse}
                      onChange={(duration_seconds) => update({ duration_seconds })}
                      suggested={suggested}
                      done={item.completed}
                    />
                  </View>
                  <View style={styles.valueColumn}>
                    <NumberField
                      ref={secondField}
                      label={`Distance kilometres for set ${number}`}
                      value={item.distance_km}
                      format={formatPlain}
                      parse={parseDecimal}
                      onChange={(distance_km) => update({ distance_km })}
                      suggested={suggested}
                      done={item.completed}
                    />
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.valueColumn}>
                    <NumberField
                      ref={firstField}
                      label={`Weight ${weightUnit === 'lb' ? 'pounds' : 'kilograms'} for set ${number}`}
                      value={item.weight_kg}
                      format={weightFormat}
                      parse={weightParse}
                      onChange={(weight_kg) => update({ weight_kg })}
                      suggested={suggested}
                      done={item.completed}
                      onSubmitEditing={() => secondField.current?.focus()}
                    />
                  </View>
                  <View style={styles.valueColumn}>
                    <NumberField
                      ref={secondField}
                      label={`Repetitions for set ${number}`}
                      keyboardType="number-pad"
                      value={item.reps}
                      format={formatPlain}
                      parse={parseWhole}
                      onChange={(reps) => update({ reps })}
                      suggested={suggested}
                      done={item.completed}
                    />
                  </View>
                </>
              )}
              <MenuButton
                accessibilityLabel={
                  item.rpe !== null ? `RPE ${item.rpe} for set ${number}` : `RPE for set ${number}`
                }
                title={`RPE · set ${number}`}
                items={rpeItems}
                trigger={{ text: rpeText, color: rpeInk }}
                width={44}
                height={38}
                touch={{ height: 44 }}
                fill={rowColor}
                cornerRadius={radius.sm}
                style={[styles.rpeColumn, styles.rpe]}
              >
                <Text style={[type.callout, type.number, { color: rpeInk, fontWeight: '600' }]}>
                  {rpeText}
                </Text>
              </MenuButton>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  item.completed ? `Mark set ${number} incomplete` : `Complete set ${number}`
                }
                accessibilityState={{ checked: item.completed }}
                hitSlop={4}
                onPress={() => {
                  haptics.selection();
                  complete();
                }}
                style={({ pressed }) => [
                  styles.checkColumn,
                  styles.check,
                  item.completed
                    ? { backgroundColor: colors.good, borderColor: colors.good }
                    : { backgroundColor: colors.surface, borderColor: colors.lineStrong },
                  pressed && styles.pressed,
                ]}
              >
                <Icon
                  name="check"
                  size={18}
                  color={item.completed ? colors.onAccent : colors.secondary}
                />
              </Pressable>
            </View>
            <SetDetails
              item={item}
              number={number}
              records={records}
              onShowRecord={
                actions.showRecord ? () => actions.showRecord!(movement.key, item.key) : undefined
              }
              ratio={ratio}
              machine={
                machines
                  ? item.machine_photo_id
                    ? (machineNames.get(item.machine_photo_id) ?? 'Machine')
                    : item.completed
                      ? null
                      : undefined
                  : undefined
              }
              onEditNote={editNote}
            />
            {!cardio && (extraReps || hasExtraReps(item)) && (
              <RepExtras item={item} number={number} update={update} />
            )}
            {cardio && (
              <CardioExtras
                item={item}
                number={number}
                open={extrasOpen}
                treadmill={/treadmill/i.test(movement.exercise.equipment ?? movement.exercise.name)}
                onToggle={() => setExtrasOpen((value) => !value)}
                update={update}
              />
            )}
            {cardio && (
              <View style={{ paddingLeft: 40 }}>
                <CardioSetImport
                  number={number}
                  done={item.completed}
                  // A scanned screenshot is the finished set, so it is logged, as on the web.
                  onScanned={(values) => update({ ...values, completed: true })}
                />
              </View>
            )}
          </View>
        </View>
      </ReanimatedSwipeable>
    </SetDragGesture>
  );
}

/** What a set carries besides its numbers: the records it beat, its RPE and its note. */
function SetDetails({
  item,
  number,
  records,
  onShowRecord,
  ratio,
  machine,
  onEditNote,
}: {
  item: WorkoutDraftSet;
  number: number;
  records: string[] | null;
  /** Opens the record's details popup from its badge. */
  onShowRecord?: () => void;
  ratio: string | null;
  /** The set's machine when several are pinned; null for a logged set that needs one. */
  machine?: string | null;
  onEditNote: () => void;
}) {
  const { colors, type, radius } = useTheme();
  const note = item.notes?.trim();
  if (!records && !ratio && !note && machine === undefined) return null;
  return (
    <View style={styles.details}>
      {!!ratio && (
        <Text style={[type.footnote, type.number, { color: colors.secondary }]}>{ratio}</Text>
      )}
      {records &&
        (() => {
          const allTime = isAllTimePr(records);
          const badge = prBadgeLabel(records);
          const pill = (
            <View
              style={[styles.record, { backgroundColor: colors.goldSoft, borderRadius: radius.sm }]}
            >
              <Icon name="trophy" size={12} color={colors.gold} />
              <Text
                style={[type.caption, { color: colors.text, fontWeight: '700', flexShrink: 1 }]}
              >
                {badge}
              </Text>
            </View>
          );
          const framed = allTime ? (
            <View
              style={{
                borderWidth: 1.5,
                borderColor: colors.allTimeRing,
                borderRadius: radius.sm + 2,
                padding: 1.5,
              }}
            >
              {pill}
            </View>
          ) : (
            pill
          );
          return (
            <Pressable
              accessible
              accessibilityRole={onShowRecord ? 'button' : undefined}
              accessibilityLabel={`Set ${number}: ${badge}`}
              accessibilityHint={onShowRecord ? 'Shows the record details' : undefined}
              disabled={!onShowRecord}
              onPress={onShowRecord}
              hitSlop={8}
              style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.7 : 1 })}
            >
              {framed}
            </Pressable>
          );
        })()}
      {machine !== undefined && (
        <Text
          style={[
            type.footnote,
            { color: machine ? colors.secondary : colors.danger, fontWeight: '600' },
          ]}
        >
          {machine ?? 'Choose a machine from the set menu'}
        </Text>
      )}
      {!!note && (
        <View style={styles.detailLine}>
          {!!note && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit note for set ${number}: ${note}`}
              onPress={onEditNote}
              hitSlop={6}
              style={{ flexShrink: 1 }}
            >
              <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={2}>
                {note}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

/** A strength set's partial and assisted reps, under its full reps. */
function RepExtras({
  item,
  number,
  update,
}: {
  item: WorkoutDraftSet;
  number: number;
  update: (values: Partial<WorkoutDraftSet>) => void;
}) {
  const { colors, type } = useTheme();
  return (
    <View style={styles.repExtras}>
      {EXTRA_REP_KINDS.map(({ field, label }) => (
        <View key={field} style={styles.repExtra}>
          <Text style={[type.caption, { color: colors.muted, fontWeight: '600' }]}>{label}</Text>
          <View style={styles.repExtraField}>
            <NumberField
              label={`${label} reps for set ${number}`}
              keyboardType="number-pad"
              value={item[field] ?? null}
              format={formatPlain}
              parse={parseWhole}
              onChange={(value) => update({ [field]: value })}
              done={item.completed}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Calories, heart rate, speed and incline for a cardio set, folded away until wanted. */
function CardioExtras({
  item,
  number,
  open,
  treadmill,
  onToggle,
  update,
}: {
  item: WorkoutDraftSet;
  number: number;
  open: boolean;
  treadmill: boolean;
  onToggle: () => void;
  update: (values: Partial<WorkoutDraftSet>) => void;
}) {
  const { colors, type } = useTheme();
  const filled = [
    item.calories_kcal,
    item.average_heart_rate_bpm,
    item.speed_kph,
    item.incline_percent,
  ].some((value) => value != null);
  const fields: {
    label: string;
    short: string;
    value: number | null;
    whole: boolean;
    set: (value: number | null) => Partial<WorkoutDraftSet>;
  }[] = [
    {
      label: 'Active calories',
      short: 'kcal',
      value: item.calories_kcal ?? null,
      whole: true,
      set: (calories_kcal) => ({ calories_kcal }),
    },
    {
      label: 'Average heart rate',
      short: 'bpm',
      value: item.average_heart_rate_bpm ?? null,
      whole: true,
      set: (average_heart_rate_bpm) => ({ average_heart_rate_bpm }),
    },
    {
      label: 'Average speed kilometres per hour',
      short: 'km/h',
      value: item.speed_kph ?? null,
      whole: false,
      set: (speed_kph) => ({ speed_kph }),
    },
    ...(treadmill || item.incline_percent != null
      ? [
          {
            label: 'Treadmill incline percentage',
            short: 'incline %',
            value: item.incline_percent ?? null,
            whole: false,
            set: (incline_percent: number | null) => ({ incline_percent }),
          },
        ]
      : []),
  ];
  return (
    <View style={{ paddingLeft: 40 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? `Hide details for set ${number}` : `Details for set ${number}`}
        onPress={onToggle}
        style={styles.extrasToggle}
      >
        <Text style={[type.footnote, { color: colors.accentText, fontWeight: '600' }]}>
          {open ? 'Hide details' : filled ? 'Details ·' : 'Details'}
        </Text>
        {!open && filled && (
          <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={1}>
            {fields
              .filter((field) => field.value != null)
              .map((field) => `${field.value} ${field.short}`)
              .join(' · ')}
          </Text>
        )}
      </Pressable>
      {open && (
        <View style={styles.extras}>
          {fields.map((field) => (
            <View key={field.short} style={styles.extraField}>
              <Text style={[type.caption, { color: colors.muted }]}>{field.short}</Text>
              <NumberField
                label={`${field.label} for set ${number}`}
                keyboardType={field.whole ? 'number-pad' : 'decimal-pad'}
                value={field.value}
                format={formatPlain}
                parse={field.whole ? parseWhole : parseDecimal}
                onChange={(value) => update(field.set(value))}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 6,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  order: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: { fontSize: 11, fontWeight: '800' },
  // The web's exercise name: accent, 17 pt, bold, a link to its history.
  name: { fontSize: 17, lineHeight: 22, fontWeight: '700', letterSpacing: -0.3 },
  squareButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreButton: {
    width: 44,
    height: 44,
    marginLeft: -6,
    marginRight: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingTop: 6,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  head: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
  setColumn: { width: 34, textAlign: 'center' },
  setBadge: { height: 36, alignItems: 'center', justifyContent: 'center' },
  valueColumn: { flex: 1, textAlign: 'center' },
  rpeColumn: { width: 44, textAlign: 'center' },
  rpe: { height: 38, alignItems: 'center', justifyContent: 'center' },
  checkColumn: { width: 44 },
  check: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAction: {
    width: 72,
    marginLeft: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { flexDirection: 'row', gap: 8, marginTop: 6 },
  // A picked-up set floats over the others while it is dragged.
  dragging: {
    zIndex: 2,
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  // The place a dragged set will drop into: an accent line on the side it arrives from.
  dropTarget: { position: 'absolute', left: 4, right: 4, height: 3, borderRadius: 2, zIndex: 1 },
  dropAbove: { top: -2 },
  dropBelow: { bottom: -2 },
  footerCollapse: {
    width: 44,
    minHeight: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronButton: {
    width: 36,
    height: 44,
    marginRight: -4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronFace: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  foldSummary: { fontWeight: '700', marginTop: 2 },
  addSet: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  details: { paddingLeft: 44, paddingRight: 4, paddingBottom: 4, gap: 4 },
  machine: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 8,
    marginBottom: 4,
  },
  thumb: {
    width: 36,
    height: 36,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: { width: 36, height: 36 },
  record: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  detailLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  // Starts under the Weight column; the second field wraps below on a narrow phone.
  repExtras: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 4,
    paddingLeft: 44,
    paddingRight: 4,
    paddingBottom: 6,
  },
  repExtra: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  repExtraField: { width: 56, flexDirection: 'row' },
  extrasToggle: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
  extras: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 6 },
  extraField: { width: '46%', gap: 2 },
});
