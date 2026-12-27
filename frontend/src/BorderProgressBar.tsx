import { borderProgressLabel, borderProgressPercent } from './profileBorderProgress';
import type { ProfileBorder } from './types';

/** How far a reward is, as a thin bar; its label beside it says the same in words. */
export function BorderProgressBar({
  name,
  progress,
}: {
  name: string;
  progress: NonNullable<ProfileBorder['progress']>;
}) {
  const percent = borderProgressPercent(progress);
  return (
    <span
      className="border-progress-track"
      role="progressbar"
      aria-label={`${name} progress`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={borderProgressLabel(progress)}
    >
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}
