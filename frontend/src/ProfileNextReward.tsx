import { useEffect, useMemo, useState } from 'react';
import { cachedCollection, savedCollection, subscribeCollection } from './collectionStore';
import { Icon } from './Icon';
import { collectedCount, nextReward, trainingPace } from './nextReward';
import { NextRewardSummary } from './NextRewardSummary';
import { isoLocalDate } from './trainingSummary';
import type { ProfileCollection, TrackedWorkout, User } from './types';

/** The Collection as the app keeps it, and again whenever it is read anew. Reads nothing itself. */
function useKeptCollection(): ProfileCollection | null {
  const [collection, setCollection] = useState(cachedCollection);
  useEffect(() => {
    let current = true;
    const unsubscribe = subscribeCollection(setCollection);
    void savedCollection().then((saved) => {
      if (current && saved) setCollection(saved);
    });
    return () => {
      current = false;
      unsubscribe();
    };
  }, []);
  return collection;
}

/**
 * What the account has collected and the reward it reaches next at its own pace, on its own
 * profile. Shown once both the Collection and the training are known; with no reward within reach
 * it is the count alone.
 */
export function ProfileNextReward({
  user,
  workouts,
  onOpen,
}: {
  user: User;
  /** The loaded workouts, or null until they are. */
  workouts: TrackedWorkout[] | null;
  /** Opens the Collection, at a border when there is one to show. */
  onOpen: (border: string | null, opener: HTMLElement) => void;
}) {
  const collection = useKeptCollection();
  const next = useMemo(
    () =>
      collection && workouts
        ? nextReward(collection.borders.borders, trainingPace(workouts, isoLocalDate(new Date())))
        : null,
    [collection, workouts],
  );
  if (!collection || !workouts) return null;
  const collected = collectedCount(collection);
  if (!next)
    return collected ? <p className="next-reward-count num">{collected} collected</p> : null;
  return (
    <button
      type="button"
      className="next-reward"
      aria-haspopup="dialog"
      onClick={(event) => onOpen(next.key, event.currentTarget)}
    >
      <NextRewardSummary user={user} next={next} collected={collected} />
      <Icon name="chevron-right" />
    </button>
  );
}
