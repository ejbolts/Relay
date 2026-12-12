import { useLocalSearchParams } from 'expo-router';
import { SharedWorkoutScreen } from '../../../features/social/SharedWorkoutScreen';

/**
 * A shared workout: `member` logged it on `date`; `comments=1` scrolls to its comments, and
 * `comment` highlights one, as when it is opened from a notification. `exercise` (a movement id)
 * scrolls to that exercise and outlines it, as when it is tapped on a feed card.
 */
export default function SharedWorkout() {
  const { id, member, date, comments, comment, exercise } = useLocalSearchParams<{
    id: string;
    member: string;
    date: string;
    comments?: string;
    comment?: string;
    exercise?: string;
  }>();
  return (
    <SharedWorkoutScreen
      key={id}
      workoutId={id}
      memberId={member}
      date={date}
      showComments={comments === '1'}
      highlightCommentId={comment}
      highlightMovementId={exercise}
    />
  );
}
