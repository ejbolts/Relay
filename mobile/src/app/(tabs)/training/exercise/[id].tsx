import { useLocalSearchParams } from 'expo-router';
import { isCardioActivityRow } from '../../../../../../frontend/src/cardioLibrary';
import { waitingForNetwork } from '../../../../data/offline';
import { useExercises } from '../../../../data/queries';
import { Loading } from '../../../../ui/components';
import { CardioExerciseScreen } from '../../../../features/training/CardioSection';
import { ExerciseDetailScreen } from '../../../../features/training/ExerciseDetailScreen';

/** A lift's progress, or a cardio exercise's (or logged activity's) minutes and sessions. */
export default function ExerciseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercises = useExercises();
  if (isCardioActivityRow(id)) return <CardioExerciseScreen exerciseId={id} />;
  // The exercise's kind decides the page. Offline or failed, the lift's page says so itself.
  if (exercises.isPending && !waitingForNetwork(exercises))
    return <Loading label="Loading exercise" />;
  if (exercises.data?.some((exercise) => exercise.id === id && exercise.kind === 'cardio'))
    return <CardioExerciseScreen exerciseId={id} />;
  return <ExerciseDetailScreen exerciseId={id} />;
}
