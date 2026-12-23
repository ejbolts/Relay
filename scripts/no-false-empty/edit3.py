src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('homePendingReads.ts',[("""export const SCREEN_READS: Readonly<Record<string, readonly string[] | undefined>> = {
  dashboard: HOME_READS,
  history: ['dashboard', 'workouts'],
  body: ['checkIns'],
};
""","""export const SCREEN_READS = {
  dashboard: HOME_READS,
  history: ['dashboard', 'workouts'],
  body: ['checkIns'],
} as const satisfies Record<string, readonly HomeRead[]>;

/** The reads the card of the screen open speaks for; none on a screen without one. */
export function readsOnScreen(screen: string): readonly HomeRead[] {
  return screen in SCREEN_READS ? SCREEN_READS[screen as keyof typeof SCREEN_READS] : [];
}
""")])
edit('App.tsx',[("""  SCREEN_READS,
  STILL_LOADING_AFTER_MS,
""","""  readsOnScreen,
  STILL_LOADING_AFTER_MS,
"""),("""      const onScreen = SCREEN_READS[currentTabRef.current] ?? [];
""","""      const onScreen = readsOnScreen(currentTabRef.current);
""")])
edit('api.ts',[
("""async function readSaved<T>(
  path: string,
  savedKey: string,
  owner: string,
  scope: AccountCacheScope,
  conditional = true,
): Promise<T> {""","""async function readSaved<T>(
  path: string,
  savedKey: string,
  owner: string,
  scope: AccountCacheScope,
  signal?: AbortSignal,
  conditional = true,
): Promise<T> {"""),
("""  const answer = await request<T | typeof NOT_MODIFIED>(path, undefined, {""","""  const answer = await request<T | typeof NOT_MODIFIED>(path, signal && { signal }, {"""),
("""return readSaved<T>(path, savedKey, owner, scope, false);""","""return readSaved<T>(path, savedKey, owner, scope, signal, false);"""),
(""" * `fromSaved` shapes a saved copy before it is shown, for parts a copy cannot vouch for.
 */
function accountRead<T>(
  path: string,
  savedKey = `response:${path}`,
  fromSaved?: (copy: T) => T,
): Promise<T> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return request<T>(path);
""",""" * `fromSaved` shapes a saved copy before it is shown, for parts a copy cannot vouch for.
 * `signal` ends the request once nobody waits for its answer.
 */
function accountRead<T>(
  path: string,
  savedKey = `response:${path}`,
  fromSaved?: (copy: T) => T,
  signal?: AbortSignal,
): Promise<T> {
  const scope = captureAccountCacheScope();
  const owner = scope.owner;
  if (!owner) return request<T>(path, signal && { signal });
"""),
("""      readSaved<T>(path, savedKey, owner, scope).then((value) => {""","""      readSaved<T>(path, savedKey, owner, scope, signal).then((value) => {"""),
("""  /** A revision already confirmed for this read, such as the one a save just reported. */
  knownRevision?: string,
): Promise<TrackedWorkout[]> {""","""  /** A revision already confirmed for this read, such as the one a save just reported. */
  knownRevision?: string,
  signal?: AbortSignal,
): Promise<TrackedWorkout[]> {"""),
("""        : await request<WorkoutCacheRevision>('/api/workouts/revision');""","""        : await request<WorkoutCacheRevision>('/api/workouts/revision', signal && { signal });"""),
("""        `/api/workouts/snapshot?${new URLSearchParams({ start: since })}`,
      );
      checkAccount();
      await writeWorkoutCache""","""        `/api/workouts/snapshot?${new URLSearchParams({ start: since })}`,
        signal && { signal },
      );
      checkAccount();
      await writeWorkoutCache"""),
("""function startOpeningReads(windowStart: string): OpeningReads {""","""function startOpeningReads(windowStart: string, signal?: AbortSignal): OpeningReads {"""),
("""    return startLabelledReads(windowStart, owner);""","""    return startLabelledReads(windowStart, owner, signal);"""),
("""function startLabelledReads(windowStart: string, owner: string): OpeningReads {""","""function startLabelledReads(
  windowStart: string,
  owner: string,
  signal?: AbortSignal,
): OpeningReads {"""),
("""      load: () => api.dashboard(windowStart),""","""      load: () => api.dashboard(windowStart, signal),"""),
("""      load: () => api.listExercises(),""","""      load: () => api.listExercises(signal),"""),
("""      load: () => api.listPersonalRecords(),""","""      load: () => api.listPersonalRecords(undefined, signal),"""),
("""  listExercises: () => accountRead<Exercise[]>(EXERCISES_PATH),""","""  listExercises: (signal?: AbortSignal) =>
    accountRead<Exercise[]>(EXERCISES_PATH, undefined, undefined, signal),"""),
("""  dashboard: (calendarStart?: string) =>
    accountRead<DashboardData>(dashboardPath(calendarStart), DASHBOARD_CACHE_KEY),""","""  dashboard: (calendarStart?: string, signal?: AbortSignal) =>
    accountRead<DashboardData>(
      dashboardPath(calendarStart),
      DASHBOARD_CACHE_KEY,
      undefined,
      signal,
    ),"""),
("""  workoutRevision: () =>
    request<WorkoutCacheRevision>('/api/workouts/revision', {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    }),""","""  workoutRevision: (signal?: AbortSignal) =>
    request<WorkoutCacheRevision>('/api/workouts/revision', {
      cache: 'no-store',
      signal: timeoutOr(15000, signal),
    }),"""),
("""  listBodyMeasurements: () => listLocalBodyMeasurements(bodyMeasurementTransport),""","""  listBodyMeasurements: (signal?: AbortSignal) =>
    listLocalBodyMeasurements(bodyMeasurementTransport, signal),"""),
("""  listPersonalRecords: (params?: { exerciseId?: string; workoutId?: string }) => {""","""  listPersonalRecords: (
    params?: { exerciseId?: string; workoutId?: string },
    signal?: AbortSignal,
  ) => {"""),
("""      : accountRead<PersonalRecord[]>(path);""","""      : accountRead<PersonalRecord[]>(path, undefined, undefined, signal);"""),
("""/** How long a read waits for the server before showing""","""/** Ends after `ms`, or with `signal`. (AbortSignal.any is newer than some supported browsers.) */
function timeoutOr(ms: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  if (!signal) return timeout;
  const first = new AbortController();
  for (const source of [timeout, signal])
    source.addEventListener('abort', () => first.abort(source.reason), { once: true });
  return first.signal;
}

/** How long a read waits for the server before showing"""),
])
edit('bodyMeasurementStore.ts',[
("""export async function refreshBodyMeasurements(transport: BodyMeasurementTransport) {""","""export async function refreshBodyMeasurements(
  transport: BodyMeasurementTransport,
  signal?: AbortSignal,
) {"""),
("""  const rows = await transport.list();
  return locked""","""  const rows = await transport.list(signal);
  return locked"""),
("""export async function listLocalBodyMeasurements(transport: BodyMeasurementTransport) {""","""export async function listLocalBodyMeasurements(
  transport: BodyMeasurementTransport,
  signal?: AbortSignal,
) {"""),
("""    if (navigator.onLine !== false) void refreshBodyMeasurements(transport).catch(() => undefined);
    return local;
  }
  return refreshBodyMeasurements(transport);""","""    if (navigator.onLine !== false)
      void refreshBodyMeasurements(transport, signal).catch(() => undefined);
    return local;
  }
  return refreshBodyMeasurements(transport, signal);"""),
])
