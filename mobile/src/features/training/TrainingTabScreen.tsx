import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { refreshTraining } from '../../data/queries';
import { Screen } from '../../ui/components';
import { CheckInSyncCard } from '../body/BodyNotices';
import { CardioSection } from './CardioSection';
import { ExercisesSection } from './ExercisesSection';
import { Segmented } from './parts';
import { TrainingHeaderActions } from './TrainingHeaderActions';
import { SessionsSection } from './SessionsSection';
import { useTrainingHistory } from './trainingQueries';

/** Training's sections, named as the web's segmented control names them. */
export const TRAINING_SECTIONS = ['Sessions', 'Exercises', 'Cardio'] as const;

/** The section names other screens open Training at, such as Home's cardio cards. */
export type TrainingSection = 'sessions' | 'exercises' | 'cardio';
const SECTION_PARAMS: readonly TrainingSection[] = ['sessions', 'exercises', 'cardio'];

/**
 * The web's Training tab: Sessions, Exercises and Cardio under one header. Another screen opens
 * it at a section with `requestedSection`; each request has its own `requestId`, so asking for
 * the same section again switches back to it after the person has moved on.
 *
 * Visited sections stay mounted (hidden via `display: 'none'`) so switching between Sessions,
 * Exercises and Cardio is instantaneous and preserves filters, search and expanded cards, matching
 * the web's `HistoryScreen`.
 */
export function TrainingTabScreen({
  requestedSection,
  requestId,
}: {
  requestedSection?: string;
  requestId?: string;
} = {}) {
  const client = useQueryClient();
  const history = useTrainingHistory();
  const requested = SECTION_PARAMS.indexOf(requestedSection as TrainingSection);
  const initialSection = Math.max(requested, 0);
  const [section, setSection] = useState(initialSection);
  const [visited, setVisited] = useState<readonly number[]>(() => [initialSection]);
  const [applied, setApplied] = useState(requestId);
  if (requestId !== applied) {
    setApplied(requestId);
    if (requested >= 0) {
      setSection(requested);
      if (!visited.includes(requested)) setVisited((current) => [...current, requested]);
    }
  }
  const selectSection = (next: number) => {
    setSection(next);
    if (!visited.includes(next)) setVisited((current) => [...current, next]);
  };
  const [refreshing, setRefreshing] = useState(false);
  const total = Math.max(history.summary?.total_workouts ?? 0, history.workouts.length);
  return (
    <Screen
      title="Training"
      eyebrow={
        history.loading ? undefined : `${total} ${total === 1 ? 'workout' : 'workouts'} logged`
      }
      // The bell, your profile and Settings, as on every main tab of the web.
      actions={<TrainingHeaderActions />}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void refreshTraining(client).finally(() => setRefreshing(false));
      }}
    >
      <CheckInSyncCard />
      <Segmented
        accessibilityLabel="Training sections"
        values={TRAINING_SECTIONS}
        selectedIndex={section}
        onChange={selectSection}
      />
      <View>
        {visited.includes(0) && (
          <View
            style={section === 0 ? undefined : styles.hidden}
            accessibilityElementsHidden={section !== 0}
            importantForAccessibility={section === 0 ? 'auto' : 'no-hide-descendants'}
          >
            <SessionsSection history={history} />
          </View>
        )}
        {visited.includes(1) && (
          <View
            style={section === 1 ? undefined : styles.hidden}
            accessibilityElementsHidden={section !== 1}
            importantForAccessibility={section === 1 ? 'auto' : 'no-hide-descendants'}
          >
            <ExercisesSection active={section === 1} />
          </View>
        )}
        {visited.includes(2) && (
          <View
            style={section === 2 ? undefined : styles.hidden}
            accessibilityElementsHidden={section !== 2}
            importantForAccessibility={section === 2 ? 'auto' : 'no-hide-descendants'}
          >
            <CardioSection active={section === 2} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
});
