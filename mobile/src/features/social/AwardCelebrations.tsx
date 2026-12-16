import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { badgeLevel } from '../../../../frontend/src/profileBadgeShapes';
import {
  alsoUnlockedLabel,
  celebrationQueue,
  type CelebrationQueue,
} from '../../../../frontend/src/profileUnlocks';
import type { ProfileUnlocks, User } from '../../../../frontend/src/types';
import { apiGet, apiSend } from '../../data/api';
import { readJson, writeJson } from '../../data/deviceStorage';
import { useOptionalSession } from '../../session/SessionProvider';
import { Medal } from '../../ui/AwardArt';
import { Button } from '../../ui/components';
import { Sheet, sheetShowing } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';
import { Avatar } from './Avatar';

/** The last check for new awards, so reopening the app at the same revision doesn't ask again. */
const LAST_CHECK_KEY = 'relay.mobile.award-check.v1';
/** Awards that don't follow training (such as a challenge's) are asked for again after this. */
const CHECK_KEPT_MS = 30 * 60_000;

type LastCheck = { userId: string; revision: string; at: number };

function lastCheckFor(userId: string): string {
  const last = readJson<LastCheck>(LAST_CHECK_KEY);
  return last?.userId === userId && Date.now() - last.at < CHECK_KEPT_MS ? last.revision : '';
}

export function AwardCelebrations({
  updatedAt,
  revisionKey,
}: {
  updatedAt: number;
  /** Stable training revision or dashboard fingerprint so unchanged refetches skip `/unlocks`. */
  revisionKey?: string | null;
}) {
  const session = useOptionalSession();
  if (session?.status.kind !== 'signed-in') return null;
  const user = session.status.user;
  return <Unlocks key={user.id} user={user} updatedAt={updatedAt} revisionKey={revisionKey} />;
}

function Unlocks({
  user,
  updatedAt,
  revisionKey,
}: {
  user: User;
  updatedAt: number;
  revisionKey?: string | null;
}) {
  const { colors, type } = useTheme();
  const [queue, setQueue] = useState<CelebrationQueue | null>(null);
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState(() => lastCheckFor(user.id));
  const revision = `${revisionKey ?? updatedAt}-${user.sex}`;
  useEffect(() => {
    if (queue || checked === revision) return;
    const controller = new AbortController();
    // Wait for the weekly review, release announcement and any other sheet to finish.
    function present(next: CelebrationQueue) {
      if (controller.signal.aborted) return;
      if (sheetShowing()) {
        timer = setTimeout(() => present(next), 650);
        return;
      }
      setChecked(revision);
      writeJson(LAST_CHECK_KEY, { userId: user.id, revision, at: Date.now() } satisfies LastCheck);
      if (!next.items.length) return;
      setStep(0);
      setQueue(next);
    }
    let timer = setTimeout(() => {
      void apiGet<ProfileUnlocks>('/api/profile/unlocks', controller.signal)
        .then((data) => present(celebrationQueue(data.unlocks, badgeLevel)))
        .catch(() => {
          /* An older server or offline session can wait for the next refresh. */
        });
    }, 900);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [checked, revision, queue, user.id]);
  useEffect(() => {
    if (queue) void apiSend('/api/profile/unlocks/seen', 'POST', queue.seen).catch(() => undefined);
  }, [queue]);
  if (!queue) return null;
  const item = queue.items[step];
  const { unlock } = item;
  const also = alsoUnlockedLabel(item);
  const last = step + 1 === queue.items.length;
  const close = () => setQueue(null);
  return (
    <Sheet
      visible
      fit
      title={unlock.kind === 'badge' ? 'Badge unlocked' : 'Border unlocked'}
      onClose={close}
    >
      <View style={{ alignItems: 'center', gap: 12 }}>
        {unlock.kind === 'badge' ? (
          <Medal badgeKey={unlock.key} kind={unlock.badge_kind ?? 'badge'} size={120} />
        ) : (
          <Avatar person={{ ...user, profile_border: unlock.key }} size={144} />
        )}
        <Text style={[type.title, { color: colors.text, textAlign: 'center' }]}>{unlock.name}</Text>
        <Text style={[type.callout, { color: colors.secondary, textAlign: 'center' }]}>
          {unlock.requirement}
        </Text>
        {!!also && <Text style={[type.footnote, { color: colors.accentText }]}>{also}</Text>}
        {last && queue.more > 0 && (
          <Text style={[type.footnote, { color: colors.secondary }]}>
            {queue.more} more in your collection
          </Text>
        )}
      </View>
      <Button label={last ? 'Done' : 'Next'} onPress={last ? close : () => setStep(step + 1)} />
    </Sheet>
  );
}
