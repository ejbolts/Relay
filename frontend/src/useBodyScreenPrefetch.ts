import { useEffect, useRef } from 'react';
import { prefetchBodyScreen, primeBodyScreenFromDevice } from './bodyScreenData';

/**
 * Gets Body's own data ready before Body is opened: this device's saved copies once Home is on
 * screen, then one server read once the opening reads are done. Later visits show the latest copy
 * while Body checks it, so this runs once per opening, not after every change.
 */
export function useBodyScreenPrefetch({
  homeShown,
  openingDone,
  dataRevision,
}: {
  homeShown: boolean;
  openingDone: boolean;
  dataRevision: string | null;
}) {
  useEffect(() => {
    if (homeShown) void primeBodyScreenFromDevice();
  }, [homeShown]);

  const prefetched = useRef(false);
  useEffect(() => {
    // The revision the opening reads settled on; later revisions keep the copy this reads.
    if (!openingDone || dataRevision === null || prefetched.current) return;
    prefetched.current = true;
    prefetchBodyScreen(dataRevision);
  }, [openingDone, dataRevision]);
}
