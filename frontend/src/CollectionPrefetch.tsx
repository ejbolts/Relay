import { useEffect, useRef } from 'react';
import { prefetchCollection, savedCollection } from './collectionStore';

/** After the app has opened, so the Collection's read waits behind the opening reads. */
export const FIRST_PREFETCH_DELAY_MS = 3000;
/** After a save, behind the check for new borders and badges. */
export const SAVED_PREFETCH_DELAY_MS = 1500;

/**
 * Keeps the Collection read ahead of time: once the signed-in app has settled, and again after
 * each save that can change it (a new data revision), so opening it needs no wait.
 */
export function CollectionPrefetch({
  account,
  revision,
  ready,
}: {
  account: string | null;
  /** The account's data revision; a new one means something was saved. */
  revision: string | null;
  ready: boolean;
}) {
  const done = useRef<string | null>(null);

  // The device copy is a local read, so it is ready in memory before the Collection can open.
  useEffect(() => {
    if (account) void savedCollection();
  }, [account]);

  useEffect(() => {
    if (!ready || !account) return;
    const key = `${account}\n${revision ?? ''}`;
    if (done.current === key) return;
    const first = !done.current?.startsWith(`${account}\n`);
    const timer = window.setTimeout(
      () => {
        done.current = key;
        void prefetchCollection();
      },
      first ? FIRST_PREFETCH_DELAY_MS : SAVED_PREFETCH_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [account, revision, ready]);

  return null;
}
