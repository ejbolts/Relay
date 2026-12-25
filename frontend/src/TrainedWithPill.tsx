import { colourThemePreference } from './colourThemes';
import { ProfileAvatar } from './ProfileAvatar';
import { trainedWithFaces, trainedWithLabel, type TrainedWith } from './trainTogether';
import { TrainTogetherAvatar } from './TrainTogetherAvatar';
import { partnerPalettes } from './trainTogetherTheme';

function isLightMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.colourMode === 'light';
}

/**
 * Compact "with Sam" pill for saved workout cards (History, Workout Detail, Shared Workouts).
 * Displays up to 3 overlapping 18px avatars + label from `trainedWithLabel`.
 */
export function TrainedWithPill({
  trainedWith,
  trainedWithCount,
  viewerId,
  className = '',
}: {
  trainedWith?: TrainedWith[] | null;
  trainedWithCount?: number | null;
  viewerId?: string | null;
  className?: string;
}) {
  const label = trainedWithLabel(trainedWith, trainedWithCount, viewerId);
  if (!label) return null;

  const people = (trainedWith ?? []).slice(0, 3);
  const palettes = partnerPalettes(
    colourThemePreference(),
    Math.max(people.length, 1),
    isLightMode(),
  );

  return (
    <span className={`tt-with-pill${className ? ` ${className}` : ''}`}>
      {people.length > 0 && (
        <span className="tt-avatar-stack" aria-hidden="true">
          {people.map((person, index) => {
            const isViewer = Boolean(viewerId && person.user_id === viewerId);
            return (
              <TrainTogetherAvatar
                key={person.user_id}
                person={person}
                size="xs"
                variant={isViewer ? 'self' : 'partner'}
                palette={isViewer ? undefined : palettes[index]}
              />
            );
          })}
        </span>
      )}
      <span className="tt-with-pill-label">{label}</span>
    </span>
  );
}

/**
 * Just the faces of who a workout was trained with, for Social feed cards: up to three plain
 * profile pictures overlapping, and "+2" for anyone the viewer can't see. Its name and tooltip
 * say who ("Trained with Maya").
 */
export function TrainedWithFaces({
  trainedWith,
  trainedWithCount,
  viewerId,
  className = '',
}: {
  trainedWith?: TrainedWith[] | null;
  trainedWithCount?: number | null;
  viewerId?: string | null;
  className?: string;
}) {
  const faces = trainedWithFaces(trainedWith, trainedWithCount, viewerId);
  if (!faces) return null;
  return (
    <span
      role="img"
      aria-label={faces.label}
      title={faces.label}
      className={`tt-with-faces${className ? ` ${className}` : ''}`}
    >
      {faces.people.map((person) => (
        <ProfileAvatar
          key={person.user_id}
          className="tt-with-face"
          size={1.5}
          user={{
            display_name: person.display_name,
            username: person.username,
            profile_photo_url: person.photo_url,
          }}
        />
      ))}
      {faces.more > 0 && (
        <span className="tt-with-face is-more" aria-hidden="true">
          +{faces.more}
        </span>
      )}
    </span>
  );
}
