import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  machineMatch,
  machineUsageDetail,
  machineUsageLine,
  NO_MACHINES_NOTE,
  normaliseSavedNotice,
  normaliseStatus,
  severalMachinesNote,
  switchedNormalise,
} from '../../../../frontend/src/exerciseMachines';
import { mergedAwayIds, pinnedAfterMerge } from '../../../../frontend/src/machinePhotoMerge';
import { cleanMachineSettings } from '../../../../frontend/src/setMachines';
import type { Exercise, MachinePhotoUsage, MachineSetting } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import type { WeightUnit } from '../../../../frontend/src/weightUnits';
import { apiSend } from '../../data/api';
import { useAuthorisedImage } from '../../data/authorisedImage';
import { refreshTraining, useWeightUnit } from '../../data/queries';
import { Button, errorMessage } from '../../ui/components';
import { Switch } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { promptText, showMenu } from '../../ui/prompts';
import { Sheet } from '../../ui/Sheet';
import { showToast } from '../../ui/Toast';
import { useTheme } from '../../ui/theme';
import {
  exerciseKeys,
  saveWeightMapping,
  useScopedExerciseProgress,
  useWeightMapping,
} from '../exercises/exerciseQueries';
import { loggerKeys, machineSettings, useMachinePhotos } from './loggerQueries';
import { PhotoViewer } from '../social/PhotoViewer';
import {
  askForMachinePhoto,
  deleteMachinePhoto,
  renameMachinePhoto,
  uploadMachinePhoto,
} from './machineMedia';
import { MachineMerge } from './MachineMerge';

export interface MachineTarget {
  movementKey: string;
  exercise: Exercise;
  machinePhotoIds: string[];
  machineSettings?: MachineSetting[];
}

/** What a workout does with the machines; without it, the sheet only manages them. */
interface MachineUse {
  /** `chosen` marks machines the person picked rather than ones restored automatically. */
  onChoose: (machinePhotoIds: string[], photos: MachinePhotoUsage[]) => void;
  onSettings: (settings: MachineSetting[]) => void;
  /**
   * Duplicates were merged into `mergedId`: every id in `awayIds` now means it. Given, it moves
   * the pins and set assignments together, so a logged set keeps its machine; otherwise the pins
   * alone move through `onChoose`.
   */
  onMerged?: (mergedId: string, awayIds: string[], photos: MachinePhotoUsage[]) => void;
}

/**
 * An exercise's Machine option while logging, as the web's: tick the machine in use (or several,
 * then each set names its machine), photograph a new one, keep its settings such as seat height,
 * and normalise the machines' weights. Choosing a machine suggests sets from its own last session.
 */
export function MachineSheet({
  target,
  onAdjustWeights,
  onClose,
  ...use
}: {
  target: MachineTarget | null;
  /** Opens the full Machine weights editor. Without it, normalising still switches on and off. */
  onAdjustWeights?: () => void;
  onClose: () => void;
} & MachineUse) {
  return (
    <Sheet visible={!!target} onClose={onClose} title="Machine" kicker={target?.exercise.name}>
      {target && (
        <ExerciseMachines
          key={target.movementKey}
          exercise={target.exercise}
          pinned={target.machinePhotoIds}
          settings={target.machineSettings}
          use={use}
          onAdjustWeights={onAdjustWeights}
        />
      )}
    </Sheet>
  );
}

/** The same option outside a workout, from the exercise's progress. */
export function SavedMachineSheet({
  exercise,
  visible,
  onAdjustWeights,
  onShowWorkouts,
  onClose,
}: {
  exercise: Exercise;
  visible: boolean;
  onAdjustWeights: () => void;
  /** Lists the workouts done on a machine. */
  onShowWorkouts: (photo: MachinePhotoUsage) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Machine" kicker={exercise.name}>
      {visible && (
        <ExerciseMachines
          exercise={exercise}
          onAdjustWeights={onAdjustWeights}
          onShowWorkouts={onShowWorkouts}
        />
      )}
    </Sheet>
  );
}

const NO_PINS: string[] = [];

function ExerciseMachines({
  exercise,
  pinned = NO_PINS,
  settings,
  use,
  onAdjustWeights,
  onShowWorkouts,
}: {
  exercise: Exercise;
  pinned?: string[];
  settings?: MachineSetting[];
  use?: MachineUse;
  onAdjustWeights?: () => void;
  onShowWorkouts?: (photo: MachinePhotoUsage) => void;
}) {
  const { colors, type } = useTheme();
  const client = useQueryClient();
  const unit = useWeightUnit();
  const query = useMachinePhotos(exercise.id);
  const photos = query.data ?? [];
  const mapping = useWeightMapping(exercise.id, photos.length > 1).data ?? null;
  const [uploading, setUploading] = useState(false);
  const [merging, setMerging] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [viewing, setViewing] = useState<MachinePhotoUsage | null>(null);
  const [today] = useState(localDate);
  const primary = pinned.at(-1);
  const edited = photos.find((photo) => photo.id === editing);
  const severalNote = severalMachinesNote(pinned.length);

  const choose = (ids: string[], list = photos) => {
    if (!use) return;
    void Haptics.selectionAsync();
    use.onChoose(ids, list);
    // A newly chosen machine records its saved settings, as on the web.
    const added = ids.at(-1);
    if (added && added !== primary)
      void machineSettings(exercise.id, added)
        .then((result) => use.onSettings(result.settings))
        .catch(() => undefined);
  };

  const setPhotos = (list: MachinePhotoUsage[]) => {
    client.setQueryData(loggerKeys.machines(exercise.id), list);
    void client.invalidateQueries({ queryKey: loggerKeys.allMachines, exact: true });
    // Progress names each machine, and normalising compares them.
    void client.invalidateQueries({ queryKey: exerciseKeys.mapping(exercise.id) });
    void client.invalidateQueries({ queryKey: ['workouts', 'progress', exercise.id] });
  };

  function rename(photo: MachinePhotoUsage) {
    promptText({
      title: 'Rename machine',
      value: photo.caption,
      placeholder: 'Machine name',
      submitLabel: 'Save',
      onSubmit: (text) => {
        const caption = text.trim();
        if (!caption || caption === photo.caption) return;
        void renameMachinePhoto(photo.id, caption)
          .then((updated) => {
            setPhotos(
              photos.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
            );
            showToast('Machine name saved');
          })
          .catch((reason) => Alert.alert('Name not saved', errorMessage(reason)));
      },
    });
  }

  function remove(photo: MachinePhotoUsage) {
    const several = (photo.images?.length ?? 0) > 1;
    Alert.alert(
      several ? `Delete ${photo.caption || 'this machine'} and all its photos?` : 'Delete photo?',
      several
        ? 'Also removes these photos from saved workouts.'
        : 'Also removes this photo from saved workouts.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: several ? 'Delete machine' : 'Delete',
          style: 'destructive',
          onPress: () =>
            void deleteMachinePhoto(photo.id)
              .then(() => {
                const list = photos.filter((item) => item.id !== photo.id);
                setPhotos(list);
                void refreshTraining(client);
                if (pinned.includes(photo.id))
                  use?.onChoose(
                    pinned.filter((id) => id !== photo.id),
                    list,
                  );
                showToast(several ? 'Machine deleted' : 'Photo deleted');
              })
              .catch((reason) => Alert.alert('Not deleted', errorMessage(reason))),
        },
      ],
    );
  }

  function openActions(photo: MachinePhotoUsage) {
    const count = photo.images?.length ?? 1;
    showMenu(photo.caption || 'Machine', [
      {
        label: count > 1 ? `View ${count} photos` : 'View photo',
        onPress: () => setViewing(photo),
      },
      { label: 'Settings', onPress: () => setEditing(photo.id) },
      { label: 'Rename', onPress: () => rename(photo) },
      ...(onShowWorkouts && photo.workout_count > 0
        ? [{ label: 'All workouts on this machine', onPress: () => onShowWorkouts(photo) }]
        : []),
      {
        label: count > 1 ? 'Delete machine' : 'Delete',
        destructive: true,
        onPress: () => remove(photo),
      },
    ]);
  }

  if (merging)
    return (
      <MachineMerge
        exerciseId={exercise.id}
        photos={photos}
        onCancel={() => setMerging(false)}
        onMerged={(merged, sourceIds) => {
          const sources = new Set(sourceIds);
          const list = [merged, ...photos.filter((photo) => !sources.has(photo.id))];
          setPhotos(list);
          const away = mergedAwayIds(photos, sourceIds);
          if (use?.onMerged) use.onMerged(merged.id, away, list);
          else if (use) {
            const next = pinnedAfterMerge(pinned, merged.id, away);
            if (next.join(',') !== pinned.join(',')) use.onChoose(next, list);
          }
          void refreshTraining(client);
          setMerging(false);
          showToast('Machines merged');
        }}
      />
    );

  if (edited)
    return (
      <MachineSettings
        exerciseId={exercise.id}
        photo={edited}
        onBack={() => setEditing(null)}
        onSaved={(saved) => {
          // The machine in use records its new settings with this workout too.
          if (edited.id === primary) use?.onSettings(saved);
          showToast('Machine settings saved');
        }}
      />
    );

  function addPhoto() {
    askForMachinePhoto((file, caption) => {
      setUploading(true);
      void uploadMachinePhoto(exercise.id, file, caption, [])
        .then((photo) => {
          const added: MachinePhotoUsage = {
            ...photo,
            exercise_name: exercise.name,
            workout_count: 0,
            last_used_date: null,
          };
          const list = [added, ...photos];
          setPhotos(list);
          choose([...new Set([...pinned, photo.id])], list);
          showToast('Machine saved');
        })
        .catch((reason) =>
          Alert.alert(
            'Photo not saved',
            reason instanceof Error ? reason.message : 'Could not save the photo.',
          ),
        )
        .finally(() => setUploading(false));
    });
  }

  return (
    <View style={{ gap: 14 }}>
      {query.isPending ? (
        <ActivityIndicator color={colors.accentText} />
      ) : query.isError && !photos.length ? (
        <Text style={[type.callout, { color: colors.secondary }]}>
          Could not load this exercise&apos;s machines.
        </Text>
      ) : !photos.length ? (
        <Text style={[type.callout, { color: colors.secondary }]}>{NO_MACHINES_NOTE}</Text>
      ) : (
        photos.map((photo) => {
          const on = pinned.includes(photo.id);
          return (
            <MachineRow
              key={photo.id}
              photo={photo}
              on={use ? on : null}
              detail={machineUsageLine(photo, today)}
              match={machineMatch(mapping, photo.id, unit)}
              onPress={() =>
                use
                  ? choose(on ? pinned.filter((id) => id !== photo.id) : [...pinned, photo.id])
                  : setEditing(photo.id)
              }
              onView={() => setViewing(photo)}
              onActions={() => openActions(photo)}
            />
          );
        })
      )}
      {!!severalNote && (
        <Text style={[type.footnote, { color: colors.secondary }]}>{severalNote}</Text>
      )}
      <Button
        label={uploading ? 'Saving photo…' : 'Add machine photo'}
        icon={{ sf: 'camera', md: 'photo-camera' }}
        variant="secondary"
        disabled={uploading}
        onPress={addPhoto}
      />
      {photos.length >= 2 && (
        <Button
          label="Merge duplicates"
          icon={{ sf: 'square.on.square', md: 'merge-type' }}
          variant="link"
          style={styles.leading}
          onPress={() => setMerging(true)}
        />
      )}
      {use && primary && (
        <SettingsEditor
          // Each machine keeps its own settings.
          key={primary}
          exerciseId={exercise.id}
          machinePhotoId={primary}
          settings={settings ?? []}
          onSaved={(saved) => {
            use.onSettings(saved);
            showToast('Machine settings saved');
          }}
        />
      )}
      {photos.length > 0 && (
        <NormaliseWeights
          exerciseId={exercise.id}
          saved={photos.length}
          unit={unit}
          onAdjust={onAdjustWeights}
        />
      )}
      {viewing && (
        <PhotoViewer
          photos={(viewing.images?.length ? viewing.images : [viewing]).map(
            (image, index, all) => ({
              id: image.id,
              url: image.full_url,
              label: `${viewing.caption || 'Machine'}, photo ${index + 1} of ${all.length}`,
            }),
          )}
          title={() => viewing.caption || 'Machine'}
          onClose={() => setViewing(null)}
        />
      )}
    </View>
  );
}

/** One tap to show every machine's sessions on one scale, and the way into the full editor. */
function NormaliseWeights({
  exerciseId,
  saved,
  unit,
  onAdjust,
}: {
  exerciseId: string;
  saved: number;
  unit: WeightUnit;
  onAdjust?: () => void;
}) {
  const { colors, type } = useTheme();
  const client = useQueryClient();
  const mapping = useWeightMapping(exerciseId, saved > 1);
  // Matches come from every session, whichever training block Progress shows.
  const progress = useScopedExerciseProgress(exerciseId, null, saved > 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = normaliseStatus(mapping.data ?? null, saved);
  const failed = status.ready && (mapping.isError || progress.isError);

  async function toggle() {
    if (!mapping.data || !progress.data || saving) return;
    setSaving(true);
    setError(null);
    try {
      const next = switchedNormalise(mapping.data, progress.data, localDate(), unit);
      showToast(normaliseSavedNotice(await saveWeightMapping(client, exerciseId, next)));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.normalise, { borderTopColor: colors.line }]}>
      <View style={styles.normaliseRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.headline, { color: colors.text }]}>Normalise weights</Text>
          <Text style={[type.footnote, { color: colors.muted }]}>{status.note}</Text>
        </View>
        <Switch
          accessibilityLabel="Normalise weights"
          value={status.on}
          disabled={!status.ready || !mapping.data || !progress.data || saving}
          onChange={() => void toggle()}
        />
      </View>
      {status.on && onAdjust && (
        <Button label="Adjust matches" variant="link" style={styles.leading} onPress={onAdjust} />
      )}
      {(!!error || failed) && (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {error ?? 'Could not load how these machines compare.'}
        </Text>
      )}
      {failed && !error && (
        <Button
          label="Retry"
          variant="link"
          style={styles.leading}
          onPress={() => {
            void mapping.refetch();
            void progress.refetch();
          }}
        />
      )}
    </View>
  );
}

/** Any saved machine's settings, whether or not this workout uses it. */
function MachineSettings({
  exerciseId,
  photo,
  onBack,
  onSaved,
}: {
  exerciseId: string;
  photo: MachinePhotoUsage;
  onBack: () => void;
  onSaved: (settings: MachineSetting[]) => void;
}) {
  const { colors, type } = useTheme();
  const [loaded, setLoaded] = useState<MachineSetting[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    let active = true;
    machineSettings(exerciseId, photo.id).then(
      (result) => {
        if (active) setLoaded(result.settings);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [exerciseId, photo.id, failed]);
  return (
    <View style={{ gap: 14 }}>
      <View style={styles.settingsHeader}>
        <Button label="Back" variant="link" style={styles.leading} onPress={onBack} />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[type.headline, { color: colors.text, flex: 1, textAlign: 'center' }]}
        >
          {photo.caption || 'Machine'}
        </Text>
        <View style={{ width: 60 }} />
      </View>
      <Text style={[type.footnote, { color: colors.muted }]}>
        {machineUsageDetail(photo, localDate())}
      </Text>
      {loaded ? (
        <SettingsEditor
          exerciseId={exerciseId}
          machinePhotoId={photo.id}
          settings={loaded}
          onSaved={onSaved}
        />
      ) : failed ? (
        <>
          <Text accessibilityRole="alert" style={[type.callout, { color: colors.danger }]}>
            Could not load settings.
          </Text>
          <Button label="Retry" variant="secondary" onPress={() => setFailed(false)} />
        </>
      ) : (
        <ActivityIndicator color={colors.accentText} />
      )}
    </View>
  );
}

function MachineRow({
  photo,
  on,
  detail,
  match,
  onPress,
  onView,
  onActions,
}: {
  photo: MachinePhotoUsage;
  /** Whether this workout uses it, or null outside a workout. */
  on: boolean | null;
  detail: string;
  /** How it compares while normalising is on. */
  match: ReturnType<typeof machineMatch>;
  onPress: () => void;
  /** Shows the machine's photos full screen. */
  onView: () => void;
  /** Rename, delete or view the machine. */
  onActions: () => void;
}) {
  const { colors, type, radius } = useTheme();
  const image = useAuthorisedImage(photo.thumbnail_url);
  return (
    <Pressable
      accessibilityRole={on === null ? 'button' : 'checkbox'}
      accessibilityLabel={
        on === null
          ? `Settings for ${photo.caption || 'machine'}`
          : [photo.caption || 'Machine', match?.text].filter(Boolean).join(', ')
      }
      accessibilityState={on === null ? undefined : { checked: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.surface2,
          borderRadius: radius.md,
          borderColor: on ? colors.accent : 'transparent',
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={`Enlarge ${photo.caption || 'machine'}`}
        onPress={onView}
        style={[styles.thumb, { backgroundColor: colors.surface3, borderRadius: radius.sm }]}
      >
        {image ? (
          <Image source={{ uri: image }} style={styles.thumbImage} />
        ) : (
          <Icon name={{ sf: 'photo', md: 'photo' }} size={18} color={colors.muted} />
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.headline, { color: colors.text }]} numberOfLines={1}>
          {photo.caption || 'Machine'}
        </Text>
        {!!detail && (
          <Text style={[type.footnote, { color: colors.muted }]} numberOfLines={1}>
            {detail}
          </Text>
        )}
        {match && (
          <Text
            style={[
              type.footnote,
              { color: match.reference ? colors.gold : colors.accentText, fontWeight: '600' },
            ]}
          >
            {match.reference ? `★ ${match.text}` : match.text}
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Actions for ${photo.caption || 'machine'}`}
        hitSlop={8}
        onPress={onActions}
        style={styles.more}
      >
        <Icon name="more" size={18} color={colors.secondary} />
      </Pressable>
      {on !== null && (
        <View
          style={[
            styles.check,
            {
              backgroundColor: on ? colors.accent : colors.surface,
              borderColor: colors.lineStrong,
            },
          ]}
        >
          {on && <Icon name="check" size={14} color={colors.onAccent} />}
        </View>
      )}
    </Pressable>
  );
}

function SettingsEditor({
  exerciseId,
  machinePhotoId,
  settings,
  onSaved,
}: {
  exerciseId: string;
  machinePhotoId: string;
  settings: MachineSetting[];
  onSaved: (settings: MachineSetting[]) => void;
}) {
  const { colors, type, radius } = useTheme();
  const [rows, setRows] = useState<MachineSetting[]>(() =>
    settings.length ? settings : [{ name: '', value: '' }],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = [
    styles.field,
    type.body,
    {
      backgroundColor: colors.surface2,
      borderColor: colors.lineStrong,
      borderRadius: radius.md,
      color: colors.text,
    },
  ];
  const changeRow = (index: number, values: Partial<MachineSetting>) => {
    setError(null);
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...values } : row)));
  };

  async function save() {
    let cleaned: MachineSetting[];
    try {
      cleaned = cleanMachineSettings(rows);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Enter a setting name and value.');
      return;
    }
    setSaving(true);
    try {
      const saved = await apiSend<{ settings: MachineSetting[] }>(
        `/api/exercises/${encodeURIComponent(exerciseId)}/machine-settings?machine_photo_id=${encodeURIComponent(machinePhotoId)}`,
        'PUT',
        { settings: cleaned },
      );
      onSaved(saved.settings);
      setRows(saved.settings.length ? saved.settings : [{ name: '', value: '' }]);
    } catch {
      setError('Could not save settings. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={[type.eyebrow, { color: colors.muted }]}>
        Settings
      </Text>
      {rows.map((row, index) => (
        <View key={index} style={styles.settingRow}>
          <TextInput
            value={row.name}
            onChangeText={(name) => changeRow(index, { name })}
            placeholder="Seat height"
            placeholderTextColor={colors.muted}
            accessibilityLabel={`Setting ${index + 1} name`}
            maxLength={40}
            style={[...field, { flex: 2 }]}
          />
          <TextInput
            value={row.value}
            onChangeText={(value) => changeRow(index, { value })}
            placeholder="5"
            placeholderTextColor={colors.muted}
            accessibilityLabel={`Setting ${index + 1} value`}
            keyboardType="decimal-pad"
            maxLength={12}
            style={[...field, { flex: 1 }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove setting ${index + 1}`}
            style={styles.remove}
            onPress={() =>
              setRows((current) =>
                current.length > 1
                  ? current.filter((_, i) => i !== index)
                  : [{ name: '', value: '' }],
              )
            }
          >
            <Icon name="close" size={16} color={colors.muted} />
          </Pressable>
        </View>
      ))}
      {!!error && (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {error}
        </Text>
      )}
      <View style={styles.settingActions}>
        <Button
          label="Add setting"
          icon="plus"
          variant="link"
          style={styles.leading}
          onPress={() => setRows((current) => [...current, { name: '', value: '' }])}
        />
        <Button
          label={saving ? 'Saving…' : 'Save settings'}
          variant="secondary"
          disabled={saving}
          onPress={() => void save()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderWidth: 2 },
  thumb: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: 52, height: 52 },
  more: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, borderWidth: 1 },
  remove: {
    width: 44,
    height: 44,
    marginHorizontal: -6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leading: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  settingsHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  normalise: { gap: 6, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  normaliseRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  settingActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
