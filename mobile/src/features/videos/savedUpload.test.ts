import type { WorkoutSession } from '../../../../frontend/src/types';
import { ApiError, apiGet, apiSend } from '../../data/api';
import { sessionToken } from '../../data/session';
import { memoryKv } from '../../testing/memoryKvStore';
import { startClipUpload } from './clipUpload';
import { readSavedUpload, resetSavedUploadForTests } from './savedUpload';
import type { PhoneClip } from './videoData';
import {
  resetVideoUploadStore,
  syncVideoUploadSession,
  UPLOAD_INTERRUPTED,
  videoUploadActions,
  videoUploadSnapshot,
} from './videoUploadStore';

jest.mock('expo-sqlite/kv-store', () => jest.requireActual('../../testing/memoryKvStore'));
jest.mock('../../data/api', () => ({
  ...jest.requireActual<typeof import('../../data/api')>('../../data/api'),
  serverOrigin: () => 'https://relay.test',
  apiGet: jest.fn(),
  apiSend: jest.fn(),
}));
jest.mock('./clipUpload', () => ({ startClipUpload: jest.fn() }));
jest.mock('../../data/session', () => ({
  ...jest.requireActual<typeof import('../../data/session')>('../../data/session'),
  sessionToken: jest.fn(),
  forgetSessionTokenIf: jest.fn(),
}));
jest.mock('../../ui/Toast', () => ({ showToast: jest.fn(), toastAccount: () => 'user:u1#0' }));
jest.mock('../../session/SessionProvider', () => ({ useOptionalSession: () => null }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));

const session: WorkoutSession = {
  id: 's1',
  name: 'Leg day',
  workout_date: '2026-11-20',
  notes: 'Heavy',
  status: 'uploading',
  expected_clip_count: 2,
  uploaded_clip_count: 0,
  processing_error: null,
  youtube_video_id: null,
  youtube_url: null,
  created_at: '2026-11-20T00:00:00Z',
  updated_at: '2026-11-20T00:00:00Z',
  clips: [],
  timestamps: [],
};
const clip = (index: number): PhoneClip => ({
  clientId: `clip-${index}`,
  uri: `file:///cache/set-${index}.mp4`,
  name: `set-${index}.mp4`,
  type: 'video/mp4',
  size: 1048576,
  durationMs: 12000,
  exerciseLabel: index === 1 ? 'Back Squat' : '',
  status: 'waiting',
  progress: 0,
});
const stored = (index: number) => ({
  id: `server-${index}`,
  client_clip_id: `clip-${index}`,
  original_filename: `set-${index}.mp4`,
  order_index: index - 1,
  exercise_label: null,
  file_size: 1048576,
  upload_status: 'uploaded' as const,
  uploaded_at: '2026-11-20T00:01:00Z',
  duration_ms: 12000,
});
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const state = videoUploadSnapshot;

/** Starts a two-clip batch whose first clip arrives and whose second is still on its way. */
async function startInterruptedBatch() {
  syncVideoUploadSession('u1');
  await flush();
  jest.mocked(apiSend).mockImplementation(async (path: string) => {
    if (path === '/api/sessions') return session;
    throw new Error(`Unexpected ${path}`);
  });
  jest.mocked(startClipUpload).mockImplementation((_path, file) => ({
    done: file.name === 'set-1.mp4' ? Promise.resolve({} as never) : new Promise(() => {}),
    stop: jest.fn(),
  }));
  videoUploadActions.setName('Leg day');
  videoUploadActions.addClips([clip(1), clip(2)]);
  void videoUploadActions.startUpload(2, true);
  await flush();
  await flush();
}

/** As when the phone closes the app: everything in memory is gone, storage stays. */
function closeApp() {
  resetVideoUploadStore();
  resetSavedUploadForTests();
  jest.mocked(startClipUpload).mockClear();
  jest.mocked(apiSend).mockClear();
}

beforeEach(() => {
  jest.clearAllMocks();
  memoryKv.clear();
  resetSavedUploadForTests();
  resetVideoUploadStore();
  jest.mocked(sessionToken).mockResolvedValue('tok-A');
  jest.mocked(apiGet).mockRejectedValue(new Error('Unexpected read'));
});
afterEach(() => resetVideoUploadStore());

test('a batch the app was closed on reopens, and Retry sends only the clips that never arrived', async () => {
  await startInterruptedBatch();
  expect(readSavedUpload()).toMatchObject({ userId: 'u1', sessionId: 's1' });
  expect(readSavedUpload()?.clips.map((item) => item.clientId)).toEqual(['clip-1', 'clip-2']);

  closeApp();
  jest.mocked(apiGet).mockResolvedValue({ ...session, clips: [stored(1)], uploaded_clip_count: 1 });
  syncVideoUploadSession('u1');
  await flush();
  await flush();

  expect(state()).toMatchObject({
    step: 'progress',
    name: 'Leg day',
    notes: 'Heavy',
    message: UPLOAD_INTERRUPTED,
    phase: 'idle',
    busy: false,
  });
  expect(state().session?.id).toBe('s1');
  expect(state().clips.map((item) => [item.name, item.status, item.exerciseLabel])).toEqual([
    ['set-1.mp4', 'uploaded', 'Back Squat'],
    ['set-2.mp4', 'failed', ''],
  ]);

  jest.mocked(startClipUpload).mockImplementation(() => ({
    done: Promise.resolve({} as never),
    stop: jest.fn(),
  }));
  jest.mocked(apiSend).mockImplementation(async (path: string) => {
    if (path === '/api/sessions/s1/process') return { ...session, status: 'queued' };
    throw new Error(`Unexpected ${path}`);
  });
  await videoUploadActions.retryFailedUploads(2);

  // Only the second clip is sent, to the same session and in its own place.
  expect(
    jest
      .mocked(startClipUpload)
      .mock.calls.map(([path, file, fields]) => [path, file.name, fields]),
  ).toEqual([
    [
      '/api/sessions/s1/clips',
      'set-2.mp4',
      { client_clip_id: 'clip-2', order_index: '1', exercise_label: '' },
    ],
  ]);
  expect(state()).toMatchObject({ step: 'processing' });
  expect(state().session?.status).toBe('queued');
});

test('every clip had arrived: the batch reopens offering to start processing', async () => {
  await startInterruptedBatch();
  closeApp();
  jest.mocked(apiGet).mockResolvedValue({ ...session, clips: [stored(1), stored(2)] });
  syncVideoUploadSession('u1');
  await flush();
  expect(state()).toMatchObject({ step: 'progress', processFailed: true, message: null });
  expect(state().clips.every((item) => item.status === 'uploaded')).toBe(true);
});

test('a session that was already processing is followed', async () => {
  await startInterruptedBatch();
  closeApp();
  jest
    .mocked(apiGet)
    .mockResolvedValue({ ...session, status: 'stitching', clips: [stored(1), stored(2)] });
  syncVideoUploadSession('u1');
  await flush();
  expect(state()).toMatchObject({ step: 'processing', message: null });
  expect(state().session?.status).toBe('stitching');
});

test('another account is never offered the batch, and it waits for its own', async () => {
  await startInterruptedBatch();
  closeApp();
  syncVideoUploadSession('u2');
  await flush();
  expect(apiGet).not.toHaveBeenCalled();
  expect(state()).toMatchObject({ step: 'upload', session: null, clips: [] });
  expect(readSavedUpload()?.userId).toBe('u1');
});

test('a session gone from the server, finished or cancelled is forgotten', async () => {
  for (const answer of [
    () => Promise.reject(new ApiError(404, 'Session not found.')),
    () => Promise.resolve({ ...session, status: 'complete' }),
    () => Promise.resolve({ ...session, status: 'cancelled' }),
  ]) {
    memoryKv.clear();
    resetSavedUploadForTests();
    resetVideoUploadStore();
    await startInterruptedBatch();
    closeApp();
    jest.mocked(apiGet).mockImplementation(answer as never);
    syncVideoUploadSession('u1');
    await flush();
    expect(state()).toMatchObject({ step: 'upload', session: null });
    expect(readSavedUpload()).toBeNull();
  }
});

test('with no connection the batch is kept, and reopens when Videos asks again', async () => {
  await startInterruptedBatch();
  closeApp();
  jest.mocked(apiGet).mockRejectedValue(new Error('Could not reach Relay.'));
  syncVideoUploadSession('u1');
  await flush();
  expect(readSavedUpload()?.sessionId).toBe('s1');

  jest.mocked(apiGet).mockResolvedValue({ ...session, clips: [stored(1)] });
  await videoUploadActions.restoreInterrupted();
  expect(state()).toMatchObject({ step: 'progress', message: UPLOAD_INTERRUPTED });
});

test('a batch that is discarded or started over is not reopened', async () => {
  await startInterruptedBatch();
  expect(readSavedUpload()).not.toBeNull();
  videoUploadActions.reset();
  expect(readSavedUpload()).toBeNull();
});

test('a form being filled in is never replaced by an older batch', async () => {
  await startInterruptedBatch();
  closeApp();
  let answer!: (value: WorkoutSession) => void;
  jest.mocked(apiGet).mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);
  syncVideoUploadSession('u1');
  videoUploadActions.setName('Push day');
  answer({ ...session, clips: [stored(1)] });
  await flush();
  expect(state()).toMatchObject({ step: 'upload', name: 'Push day', session: null });
});
