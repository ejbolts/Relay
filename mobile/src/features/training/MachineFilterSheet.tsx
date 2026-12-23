import { useRef, useState, type ComponentRef } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  filterMachines,
  machineExerciseLabel,
  machineExercises,
  machineLastUsedLabel,
  noMachinesMessage,
  type MachineExercise,
} from '../../../../frontend/src/machineHistory';
import type { MachinePhotoUsage } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import { useAuthorisedImage } from '../../data/authorisedImage';
import { OFFLINE_MESSAGE, waitingForNetwork } from '../../data/offline';
import { ErrorState, Loading, errorMessage } from '../../ui/components';
import { TextField } from '../../ui/controls';
import { haptics } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';
import { useReduceMotion } from '../settings/devicePreferences';
import { useAllMachinePhotos } from '../workout/loggerQueries';
import type { MachineFilter } from './MachinePhotos';
import { Chip } from './parts';

/** Past this many machines, the list gets a search field, as on the web. */
const SEARCH_THRESHOLD = 6;
/** The sheet's side padding, which the row of exercises runs across to the sheet's edges. */
const SHEET_PADDING = 20;

/**
 * Choose one saved machine to list only the workouts that pinned it, as the web's Filter by
 * machine dialog does: each machine with its exercise, when it was last used and how often.
 */
export function MachineFilterSheet({
  visible,
  onSelect,
  onClose,
}: {
  visible: boolean;
  onSelect: (filter: MachineFilter) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Filter by machine" kicker="Sessions">
      {/* Opened again, the search starts empty. */}
      {visible && <MachineChoices onSelect={onSelect} />}
    </Sheet>
  );
}

function MachineChoices({ onSelect }: { onSelect: (filter: MachineFilter) => void }) {
  const { colors, type } = useTheme();
  const query = useAllMachinePhotos();
  const [search, setSearch] = useState('');
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  /** The whole list's height, kept while an exercise is chosen so the chips don't move. */
  const [fullHeight, setFullHeight] = useState(0);
  const [today] = useState(localDate);
  const machines = query.data;

  if (!machines) {
    if (waitingForNetwork(query))
      return <ErrorState message={OFFLINE_MESSAGE} onRetry={() => void query.refetch()} />;
    if (query.isError)
      return (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      );
    return <Loading label="Loading machines…" />;
  }
  if (!machines.length)
    return (
      <Text style={[type.callout, styles.message, { color: colors.muted }]}>
        No saved machine photos yet. While logging an exercise, tap Choose machine, then Add machine
        photo to save one.
      </Text>
    );

  const exercises = machineExercises(machines);
  const chosen = exercises.find((exercise) => exercise.id === exerciseId);
  const visible = filterMachines(machines, search, chosen?.id);
  const narrowed = !!chosen || !!search.trim();
  return (
    <View style={{ gap: 10 }}>
      {machines.length > SEARCH_THRESHOLD && (
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder="Search machines or exercises"
          accessibilityLabel="Search machines"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      )}
      {exercises.length > 1 && (
        <ExerciseChips
          exercises={exercises}
          total={machines.length}
          chosen={chosen?.id ?? null}
          onChoose={setExerciseId}
        />
      )}
      <View
        onLayout={(event) => {
          if (!narrowed) setFullHeight(event.nativeEvent.layout.height);
        }}
        // A sheet sized to its content (Android) would otherwise drop the chips down the screen.
        // About half the window is what a long list shows of itself.
        style={chosen && { minHeight: Math.min(fullHeight, windowHeight * 0.55) }}
      >
        {visible.length === 0 ? (
          <Text style={[type.callout, styles.message, { color: colors.muted }]}>
            {noMachinesMessage(search, chosen?.name)}
          </Text>
        ) : (
          <View accessibilityLabel="Saved machines" style={{ gap: 8 }}>
            {visible.map((machine) => (
              <MachineOption
                key={machine.id}
                machine={machine}
                today={today}
                onPress={() => {
                  haptics.selection();
                  onSelect({ photo: machine, exerciseName: machine.exercise_name });
                }}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

/** The saved machines' exercises in one row that scrolls sideways, to narrow the list to one. */
function ExerciseChips({
  exercises,
  total,
  chosen,
  onChoose,
}: {
  exercises: MachineExercise[];
  total: number;
  /** Null while every machine is listed. */
  chosen: string | null;
  onChoose: (exerciseId: string | null) => void;
}) {
  const { colors, type } = useTheme();
  const reduced = useReduceMotion();
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const shown = useRef({ offset: 0, width: 0 });
  const places = useRef(new Map<string | null, { x: number; width: number }>());

  /** A chip cut off at the edge comes fully into view. */
  const reveal = (id: string | null) => {
    const place = places.current.get(id);
    const { offset, width } = shown.current;
    if (!place || !width) return;
    const start = place.x - SHEET_PADDING;
    const end = place.x + place.width + SHEET_PADDING - width;
    const x = start < offset ? start : end > offset ? end : null;
    if (x !== null) row.current?.scrollTo({ x: Math.max(0, x), animated: !reduced });
  };

  const chip = (id: string | null, name: string, count: number) => (
    <View
      key={id ?? 'all'}
      style={styles.exercise}
      onLayout={(event) => {
        const { x, width } = event.nativeEvent.layout;
        places.current.set(id, { x, width });
      }}
    >
      <Chip
        label={name}
        accessibilityLabel={machineExerciseLabel(name, count)}
        selected={chosen === id}
        onPress={() => {
          reveal(id);
          onChoose(chosen === id ? null : id);
        }}
        trailing={
          <Text
            style={[
              type.footnote,
              type.number,
              { color: chosen === id ? colors.accentText : colors.muted, fontWeight: '600' },
            ]}
          >
            {count}
          </Text>
        }
      />
    </View>
  );

  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel="Exercise"
      style={styles.exercises}
      contentContainerStyle={styles.exercisesContent}
      scrollEventThrottle={16}
      onScroll={(event) => {
        shown.current.offset = event.nativeEvent.contentOffset.x;
      }}
      onLayout={(event) => {
        shown.current.width = event.nativeEvent.layout.width;
      }}
    >
      {chip(null, 'All', total)}
      {exercises.map(({ id, name, count }) => chip(id, name, count))}
    </ScrollView>
  );
}

function MachineOption({
  machine,
  today,
  onPress,
}: {
  machine: MachinePhotoUsage;
  today: string;
  onPress: () => void;
}) {
  const { colors, type, radius } = useTheme();
  const image = useAuthorisedImage(machine.thumbnail_url);
  const caption = machine.caption || 'Machine';
  const lastUsed = machineLastUsedLabel(machine.last_used_date, today);
  const count =
    machine.workout_count > 0
      ? `${machine.workout_count} ${machine.workout_count === 1 ? 'workout' : 'workouts'}`
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[caption, machine.exercise_name, lastUsed, count]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: colors.surface2, borderColor: colors.line, borderRadius: radius.md },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.thumb, { backgroundColor: colors.surface3, borderRadius: radius.sm }]}>
        {image ? (
          <Image source={{ uri: image }} style={StyleSheet.absoluteFill} />
        ) : (
          <Icon name={{ sf: 'photo', md: 'photo' }} size={18} color={colors.muted} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.headline, { color: colors.text }]} numberOfLines={2}>
          {caption}
        </Text>
        <Text style={[type.footnote, { color: colors.secondary }]} numberOfLines={1}>
          {machine.exercise_name}
        </Text>
        <Text
          style={[
            type.footnote,
            { color: colors.muted },
            !machine.last_used_date && { fontStyle: 'italic' },
          ]}
        >
          {lastUsed}
        </Text>
      </View>
      {machine.workout_count > 0 && (
        <Text style={[type.headline, type.number, { color: colors.accentText }]}>
          {machine.workout_count}×
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  message: { textAlign: 'center', paddingVertical: 12 },
  exercises: { marginHorizontal: -SHEET_PADDING, flexGrow: 0 },
  // The chips are 35 pt tall; the padding leaves room for the rest of their touch area.
  exercisesContent: { gap: 8, paddingHorizontal: SHEET_PADDING, paddingVertical: 5 },
  // One very long exercise name must not fill the row.
  exercise: { maxWidth: 260 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderWidth: 1,
    minHeight: 64,
  },
  thumb: {
    width: 64,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
