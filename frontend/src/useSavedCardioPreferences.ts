import { useEffect, useState } from 'react';
import { api } from './api';
import type { CardioPreferences } from './types';

/**
 * The account's heart-rate zones from this device's saved copy, read only while `needed`: Home's
 * figures come without them, and waiting cardio has no zone from the server yet. Null until read,
 * or when this device has never loaded them.
 */
export function useSavedCardioPreferences(needed: boolean): CardioPreferences | null {
  const [preferences, setPreferences] = useState<CardioPreferences | null>(null);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    void api.saved
      ?.cardioOverview?.()
      .then((saved) => {
        if (active) setPreferences(saved?.cardio_preferences ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [needed]);
  return preferences;
}
