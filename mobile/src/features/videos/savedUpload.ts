import { readJson, writeJson } from '../../data/deviceStorage';
import type { PhoneClip } from './videoData';

// The batch being uploaded, kept on the phone so it survives the app being closed by the phone
// or by the person: its server session and the clips picked for it, in order. Without it a
// stopped upload left its session on the server where nothing listed it, and the clips already
// sent were wasted. On the next launch the batch reopens with Retry and Stop and discard.

const KEY = 'relay.mobile.video-upload.v1';

/** A picked clip as it is kept: where its file is and how it is sent, not how far it got. */
export type SavedClip = Pick<
  PhoneClip,
  'clientId' | 'uri' | 'name' | 'type' | 'size' | 'durationMs' | 'exerciseLabel'
>;

export interface SavedUpload {
  /** The account that started the batch; nobody else is offered it. */
  userId: string;
  sessionId: string;
  clips: SavedClip[];
}

let written: string | null | undefined;

function valid(value: SavedUpload | null): value is SavedUpload {
  return (
    !!value &&
    typeof value.userId === 'string' &&
    typeof value.sessionId === 'string' &&
    Array.isArray(value.clips) &&
    value.clips.every(
      (clip) =>
        clip && typeof clip.clientId === 'string' && typeof clip.uri === 'string' && !!clip.name,
    )
  );
}

export function readSavedUpload(): SavedUpload | null {
  const saved = readJson<SavedUpload>(KEY);
  return valid(saved) ? saved : null;
}

/** Keeps the batch, writing only when its session or clips have changed. */
export function saveUpload(userId: string, sessionId: string, clips: PhoneClip[]) {
  const next: SavedUpload = {
    userId,
    sessionId,
    clips: clips.map(({ clientId, uri, name, type, size, durationMs, exerciseLabel }) => ({
      clientId,
      uri,
      name,
      type,
      size,
      durationMs,
      exerciseLabel,
    })),
  };
  const text = JSON.stringify(next);
  if (text === written) return;
  written = text;
  writeJson(KEY, next);
}

/** Forgets the kept batch, or only the one for `sessionId` when given. */
export function forgetSavedUpload(sessionId?: string) {
  if (sessionId !== undefined && readSavedUpload()?.sessionId !== sessionId) return;
  written = null;
  writeJson(KEY, null);
}

/** For tests: forget what this module remembers having written. */
export function resetSavedUploadForTests() {
  written = undefined;
}
