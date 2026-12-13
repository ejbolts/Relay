/**
 * Shared training revision comparison rules for web and mobile.
 *
 * Pure module (zero packages, zero browser/native APIs) used by both apps to decide whether
 * cached training data is still current for the account and calendar day.
 */

export interface TrainingRefreshCheck {
  knownRevision: string | null;
  serverRevision: string | null;
  cachedDate: string | null;
  today: string;
}

/** True when two non-empty training revisions disagree. */
export function revisionChanged(
  knownRevision: string | null | undefined,
  serverRevision: string | null | undefined,
): boolean {
  const known = knownRevision?.trim() || null;
  const server = serverRevision?.trim() || null;
  if (!server) return false;
  return known !== server;
}

/**
 * True when cached training data must be refreshed: either the server's training revision moved
 * or the local calendar day rolled past the day the dashboard was computed for.
 */
export function needsTrainingRefresh({
  knownRevision,
  serverRevision,
  cachedDate,
  today,
}: TrainingRefreshCheck): boolean {
  if (cachedDate !== null && cachedDate !== today) return true;
  return revisionChanged(knownRevision, serverRevision);
}
