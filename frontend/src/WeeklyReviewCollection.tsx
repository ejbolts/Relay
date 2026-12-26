import { useEffect, useState } from 'react';
import { api } from './api';
import {
  collectionEarnedRows,
  collectionProgressRows,
  hasCollectionProgress,
} from './collectionProgress';
import { ProfileAvatar, type AvatarUser } from './ProfileAvatar';
import { ProfileBadge } from './ProfileBadge';
import type { CollectionProgress } from './types';
import { useUserSession } from './userContext';

/** The most borders listed as moving closer; the rest are counted. */
const PROGRESS_ROWS = 4;

const NO_USER: AvatarUser = {
  display_name: '',
  username: '',
  profile_photo_url: null,
  profile_border: null,
};

/**
 * The weekly review's Collection section: borders and badges earned in the week, and the borders
 * that moved closer to their next tier. It loads on its own, so the rest of the review never
 * waits for it, and shows nothing while loading, when nothing moved, or when the server can't
 * say (an older server answers 404).
 */
export function WeeklyReviewCollection({ start, end }: { start: string; end: string }) {
  const user = useUserSession().user ?? NO_USER;
  const [loaded, setLoaded] = useState<{ range: string; progress: CollectionProgress } | null>(
    null,
  );
  const range = `${start}/${end}`;

  useEffect(() => {
    let current = true;
    api.collectionProgress(start, end).then(
      (progress) => {
        if (current) setLoaded({ range: `${start}/${end}`, progress });
      },
      () => {
        if (current) setLoaded(null);
      },
    );
    return () => {
      current = false;
    };
  }, [start, end]);

  // A week stepped away from keeps its answer out of the next week's section.
  const progress = loaded?.range === range ? loaded.progress : null;
  if (!hasCollectionProgress(progress)) return null;
  const earned = collectionEarnedRows(progress);
  const { rows, more } = collectionProgressRows(progress, PROGRESS_ROWS);

  return (
    <div className="weekly-review-block weekly-review-collection">
      <h3>
        Collection
        {earned.length > 0 && <span className="num">{earned.length} earned</span>}
      </h3>
      {earned.length > 0 && (
        <ul className="weekly-review-earned" aria-label="Earned this week">
          {earned.map((row) => (
            <li key={`${row.earned.type}:${row.key}`}>
              {row.earned.type === 'border' ? (
                <ProfileAvatar
                  className="profile-avatar weekly-review-earned-avatar"
                  size={1.75}
                  user={{ ...user, profile_border: row.key }}
                />
              ) : (
                <ProfileBadge
                  badge={{ key: row.key, kind: row.earned.badge_kind ?? 'badge' }}
                  className="weekly-review-earned-badge"
                />
              )}
              <span>
                <b>{row.name}</b>
                <small>{row.type}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <ul className="weekly-review-closer" aria-label="Closer this week">
          {rows.map((row) => (
            <li key={row.key}>
              <span className="weekly-review-closer-head">
                <b>{row.name}</b>
                <small className="weekly-delta is-good num">{row.change}</small>
              </span>
              <span
                className="border-progress-track"
                role="progressbar"
                aria-label={`${row.name} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={row.percent}
                aria-valuetext={row.progress}
              >
                <span style={{ width: `${row.percent}%` }} />
              </span>
              <small className="num">{row.progress}</small>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="weekly-review-more">+{more} more</p>}
    </div>
  );
}
