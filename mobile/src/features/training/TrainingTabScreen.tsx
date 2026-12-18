import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { refreshTraining } from '../../data/queries';
import { Screen } from '../../ui/components';
import { CheckInSyncCard } from '../body/BodyNotices';
import { CardioWeekStrip } from './CardioSection';
import { ExercisesSection } from './ExercisesSection';
import { Segmented } from './parts';
import { TrainingHeaderActions } from './TrainingHeaderActions';
import { SessionsSection } from './SessionsSection';
import { useTrainingHistory } from './trainingQueries';

/** Training's sections, named as the web's segmented control names them. */
export const TRAINING_SECTIONS = ['Sessions', 'Exercises'] as const;

/**
 * The section names other screens open Training at. Cardio, which Home's cardio cards and older
 * links ask for, is this week's cardio at the top of Sessions.
 */
export type TrainingSection = 'sessions' | 'exercises' | 'cardio';
const SECTION_PARAMS: readonly TrainingSection[] = ['sessions', 'exercises'];
const sectionIndex = (name: string | undefined) =>
  name === 'cardio' ? 0 : SECTION_PARAMS.indexOf(name as TrainingSection);

/**
 * The web's Training tab: Sessions and Exercises under one header. Another screen opens
 * it at a section with `requestedSection`; each request has its own `requestId`, so asking for
 * the same section again switches back to it after the person has moved on.
 *
 * Visited sections stay mounted (hidden via `display: 'none'`) so switching between Sessions
 * and Exercises is instantaneous and preserves filters, search and expanded cards, matching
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
  const requested = sectionIndex(requestedSection);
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
            style={section === 0 ? styles.sessions : styles.hidden}
            accessibilityElementsHidden={section !== 0}
            importantForAccessibility={section === 0 ? 'auto' : 'no-hide-descendants'}
          >
            <CardioWeekStrip active={section === 0} />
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
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sessions: { gap: 20 },
  hidden: { display: 'none' },
});
