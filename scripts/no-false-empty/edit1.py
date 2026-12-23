import re,sys
root='/home/user/wt/no-false-empty/frontend/src/'
def edit(name, pairs):
    p=root+name; s=open(p,encoding='utf-8').read()
    for old,new,*n in pairs:
        want=n[0] if n else 1
        c=s.count(old)
        if c!=want: print('MISS',name,c,repr(old[:90])); sys.exit(1)
        s=s.replace(old,new)
    open(p,'w',encoding='utf-8').write(s)

open(root+'LoadProblem.tsx','w').write('''/**
 * A part of the app that could not be loaded, or is taking a while, with a way to ask again.
 * `waiting` says the load is still under way rather than failed; `busy` that it was just asked
 * for again.
 */
export function LoadProblem({
  message,
  onRetry,
  waiting = false,
  busy = false,
}: {
  message: string;
  onRetry: () => void;
  waiting?: boolean;
  busy?: boolean;
}) {
  return (
    <section className="settings-panel panel">
      <p className={waiting ? undefined : 'inline-error'} role={waiting ? 'status' : 'alert'}>
        {message}
      </p>
      <button type="button" className="profile-secondary" disabled={busy} onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}
''')
open(root+'HomeReadProblem.tsx','w').write('''import { homeReadNotice, type HomeRead, type HomeReads, type HomeWait } from './homePendingReads';
import { LoadingState } from './LoadingState';
import { LoadProblem } from './LoadProblem';

/** Where the reads a screen draws from stand, and how it asks for them again. */
export interface HomeReadsView {
  reads: HomeReads;
  wait: HomeWait;
  onRetry: () => void;
}

/**
 * The one card a screen shows for the reads it is missing, however many there are. An opening
 * still within its time is left to the screen's own placeholders, or is a loading line where
 * `outline` asks for one.
 */
export function HomeReadProblem({
  view: { reads, wait, onRetry },
  names,
  outline = false,
}: {
  view: HomeReadsView;
  names: readonly HomeRead[];
  outline?: boolean;
}) {
  const notice = homeReadNotice(reads, names, wait);
  if (!notice) return null;
  if (notice.kind === 'waiting') return outline ? <LoadingState message={notice.message} /> : null;
  return (
    <LoadProblem
      message={notice.message}
      onRetry={onRetry}
      waiting={notice.kind !== 'failed'}
      busy={notice.kind === 'again'}
    />
  );
}
''')
edit('LoadingState.tsx',[('''export function LoadingState() {''','''export function LoadingState({ message = 'Loading your training log…' }: { message?: string }) {'''),('''<p>Loading your training log…</p>''','''<p>{message}</p>''')])
s=open(root+'SharedProfiles.tsx',encoding='utf-8').read()
i=s.index('export function LoadProblem('); j=s.index('\n}\n',i)+3
start=s.rfind('\n\n',0,i)
print(repr(s[start:i]))
s=s[:start+2]+s[j:].lstrip('\n')
open(root+'SharedProfiles.tsx','w',encoding='utf-8').write(s)
edit('SocialFeed.tsx',[("import { LoadProblem, SharingLocked, type LinkedWorkout } from './SharedProfiles';","import { SharingLocked, type LinkedWorkout } from './SharedProfiles';")])
edit('PendingValue.tsx',[('''/**
 * Stands in for a figure whose data is still on its way, so a count is never shown as 0 and then
 * corrected. Sized like a short number, so the figure replaces it without moving anything.
 */
export function PendingValue({ wide = false }: { wide?: boolean }) {
''','''/**
 * Stands in for a figure whose data is still on its way, so a count is never shown as 0 and then
 * corrected. Sized like a short number, so the figure replaces it without moving anything. Once
 * its read has `failed` there is nothing to wait for, and the figure is a dash.
 */
export function PendingValue({ wide = false, failed = false }: { wide?: boolean; failed?: boolean }) {
  if (failed) return <>–</>;
''')])
