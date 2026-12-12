import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type {
  ProfileBadge,
  ProfileBadges,
  ProfileBorder,
  ProfileBorders,
  SharedCollection,
  SharedProfile,
  User,
} from '../../../../frontend/src/types';
import {
  borderProgressLabel,
  borderProgressPercent,
  borderSets,
  shownTier,
  borderTimeLabel,
} from '../../../../frontend/src/profileBorderProgress';
import { borderUnlockedLabel, RARITY_LABELS } from '../../../../frontend/src/profileBorderLabels';
import {
  BADGE_GROUPS,
  badgeEarnedLabel,
  badgeGoalLabel,
  badgeGoalPercent,
  badgeKindLabel,
  badgeSets,
  challengeRunLabel,
  pinnedBadges,
  pinnedInSet,
  setRun,
  shownBadgeTier,
  startingKey,
  togglePinned,
  MAX_PINNED_BADGES,
} from '../../../../frontend/src/profileBadges';
import { apiGet, apiSend } from '../../data/api';
import { useOptionalSession } from '../../session/SessionProvider';
import { Medal } from '../../ui/AwardArt';
import { ErrorState, Loading, errorMessage } from '../../ui/components';
import { Segmented } from '../../ui/controls';
import { Sheet } from '../../ui/Sheet';
import { isToastAccountCurrent, showToast, toastAccount } from '../../ui/Toast';
import { useTheme } from '../../ui/theme';
import { Avatar } from './Avatar';
import { SmallButton } from './parts';
import { refreshSocial, socialKeys } from './socialQueries';

type Collection = { frames: ProfileBorders; medals: ProfileBadges };
async function loadCollection(profile: SharedProfile, signal: AbortSignal): Promise<Collection> {
  if (profile.is_you) {
    const [frames, medals] = await Promise.all([
      apiGet<ProfileBorders>('/api/profile/borders', signal),
      apiGet<ProfileBadges>('/api/profile/badges', signal),
    ]);
    return { frames, medals };
  }
  const shared = await apiGet<SharedCollection>(
    '/api/sharing/profiles/' + encodeURIComponent(profile.id) + '/collection',
    signal,
  );
  const selected = profile.profile_border ?? null;
  const pinned = profile.profile_badges?.map((b) => b.key) ?? [];
  return {
    frames: {
      selected,
      sex: null,
      borders: shared.borders.map((b) => ({
        ...b,
        // An older server sends only the worn border's requirement, on the profile.
        requirement:
          b.requirement ?? (b.key === selected ? (profile.profile_border_requirement ?? '') : ''),
        needs_sex: false,
        progress: null,
      })),
    },
    medals: {
      pinned,
      badges: shared.badges.map((b) => ({ ...b, pinned: pinned.includes(b.key) })),
    },
  };
}

function Progress({ label, percent }: { label: string; percent: number }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ width: '100%', gap: 6 }}>
      <Text style={[type.footnote, { textAlign: 'center', color: colors.text }]}>{label}</Text>
      <View style={{ height: 6, backgroundColor: colors.lineStrong, borderRadius: 6 }}>
        <View
          style={{
            height: 6,
            width: (percent + '%') as `${number}%`,
            backgroundColor: colors.accent,
            borderRadius: 6,
          }}
        />
      </View>
    </View>
  );
}

type Award = ProfileBorder | ProfileBadge;
function earned(b: Award) {
  return 'rarity' in b ? b.unlocked : !!b.earned_on;
}
function Art({
  award,
  profile,
  large = false,
}: {
  award: Award;
  profile: SharedProfile;
  large?: boolean;
}) {
  return 'rarity' in award ? (
    <Avatar person={{ ...profile, profile_border: award.key }} size={large ? 114 : 60} />
  ) : (
    <Medal badgeKey={award.key} kind={award.kind} size={large ? 102 : 54} />
  );
}

export function CollectionSheet({
  profile,
  initialBadge,
  onClose,
}: {
  profile: SharedProfile;
  initialBadge?: string;
  onClose: () => void;
}) {
  const { colors, type, radius } = useTheme();
  const client = useQueryClient();
  const session = useOptionalSession();
  const router = useRouter();
  const mine = profile.is_you;
  const queryKey = [...socialKeys.profile(profile.id), 'collection', mine];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => loadCollection(profile, signal),
    retry: false,
    staleTime: 0,
  });
  const [tab, setTab] = useState(initialBadge ? 1 : 0);
  const [key, setKey] = useState<string | null>(initialBadge ?? profile.profile_border ?? null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const account = toastAccount();
  function select(value: string | null) {
    setKey(value);
    setError('');
  }
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [tab, key]);
  async function save(action: () => Promise<Partial<Collection>>, message: string) {
    if (busy || !mine || !isToastAccountCurrent(account)) return;
    setBusy(true);
    setError('');
    try {
      await client.cancelQueries({ queryKey, exact: true });
      if (!isToastAccountCurrent(account)) return;
      const patch = await action();
      if (!isToastAccountCurrent(account)) return;
      client.setQueryData<Collection>(queryKey, (old) => (old ? { ...old, ...patch } : old));
      client.setQueryData<SharedProfile>(socialKeys.profile(profile.id), (old) =>
        old
          ? {
              ...old,
              ...(patch.frames ? { profile_border: patch.frames.selected } : {}),
              ...(patch.medals ? { profile_badges: pinnedBadges(patch.medals) } : {}),
            }
          : old,
      );
      showToast(message, undefined, { account });
      void refreshSocial(client);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function contents({ frames, medals }: Collection) {
    const borderGroups = borderSets(frames.borders);
    const badgeGroups = BADGE_GROUPS.map(
      ([title, include]) =>
        [title, badgeSets(medals.badges.filter((b) => include(b.kind)))] as const,
    );
    const groups = tab === 0 ? borderGroups : badgeGroups;
    const border =
      tab === 0
        ? (frames.borders.find((b) => b.key === (key ?? frames.selected)) ?? frames.borders[0])
        : undefined;
    const badge =
      tab === 1 ? medals.badges.find((b) => b.key === startingKey(medals, key)) : undefined;
    const selected = border ?? badge;
    if (!selected) return null;
    const tiers: Award[] = groups
      .flatMap(([, sets]): Award[][] => sets)
      .find((set) => set.some((b) => b.key === selected.key)) ?? [selected];
    const date = border
      ? borderUnlockedLabel(border.unlocked_on)
      : badgeEarnedLabel(badge?.earned_on);
    const workout = border?.unlocked_workout_id ?? badge?.earned_workout_id;
    const wearing = frames.selected === border?.key;
    const related = badge
      ? (badgeSets(medals.badges).find((set) => set.includes(badge)) ?? [])
      : [];
    const pin = pinnedInSet(related, medals.pinned);
    const nextPins = badge ? togglePinned(medals.pinned, pin ?? badge.key) : null;
    const run = setRun(related);
    const active = run?.status === 'active';
    const goals = badge?.progress
      ? [badge.progress]
      : active && !badge?.earned_on
        ? (badge?.run?.goals ?? [])
        : [];
    const timer = border ? borderTimeLabel(border) : run ? challengeRunLabel(run) : null;
    const info = (text: ReactNode) => (
      <Text style={[type.footnote, { color: colors.secondary, textAlign: 'center' }]}>{text}</Text>
    );
    function challenge(key: string, stop: boolean) {
      const change = () =>
        save(
          async () => ({
            medals: await apiSend<ProfileBadges>(
              '/api/profile/badges/' + encodeURIComponent(key) + '/run',
              stop ? 'DELETE' : 'POST',
            ),
          }),
          stop ? 'Challenge stopped' : 'Challenge started',
        );
      if (stop)
        Alert.alert('Stop challenge?', "This run's progress is lost.", [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Stop', style: 'destructive', onPress: change },
        ]);
      else void change();
    }
    return (
      <>
        <View
          style={{
            alignItems: 'center',
            gap: 9,
            backgroundColor: colors.surface2,
            borderRadius: radius.md,
            padding: 14,
          }}
        >
          <Art award={selected} profile={profile} large />
          <Text style={[type.cardTitle, { color: colors.text, textAlign: 'center' }]}>
            {selected.name}
          </Text>
          <Text style={[type.caption, { fontWeight: '700', color: colors.accentText }]}>
            {border ? (RARITY_LABELS[border.rarity] ?? border.rarity) : badgeKindLabel(badge!)}
            {earned(selected) ? '' : ' · Locked'}
          </Text>
          {tiers.length > 1 && (
            <View style={styles.row}>
              {tiers.map((t) => (
                <Pressable
                  key={t.key}
                  accessibilityLabel={t.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: t.key === selected.key }}
                  onPress={() => select(t.key)}
                  style={{
                    minWidth: 40,
                    minHeight: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: t.key === selected.key ? colors.accentSoft : colors.surface,
                    borderColor: t.key === selected.key ? colors.accent : colors.lineStrong,
                    borderWidth: 1,
                  }}
                >
                  <Text
                    style={[
                      type.callout,
                      {
                        fontWeight: '700',
                        color: earned(t) ? colors.accentText : colors.secondary,
                      },
                    ]}
                  >
                    {t.tier}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {!!selected.requirement && info(selected.requirement)}
          {!!timer && info(timer)}
          {border?.needs_sex && info('Set your sex in Edit profile for this standard.')}
          {border?.progress && !border.unlocked && (
            <Progress
              label={borderProgressLabel(border.progress)}
              percent={borderProgressPercent(border.progress)}
            />
          )}
          {border?.streak &&
            info(
              'Current ' +
                border.streak.current +
                ' · Best ' +
                border.streak.best +
                ' ' +
                border.streak.unit,
            )}
          {goals.map((goal) => (
            <Progress
              key={goal.label}
              label={goal.label + ' · ' + badgeGoalLabel(goal)}
              percent={badgeGoalPercent(goal)}
            />
          ))}
          {active && !!badge?.run?.note && info(badge.run.note)}
          {date &&
            (mine && workout ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  onClose();
                  router.push({ pathname: '/training/session/[id]', params: { id: workout } });
                }}
              >
                <Text style={[type.callout, { color: colors.accentText }]}>{date} ›</Text>
              </Pressable>
            ) : (
              info(date)
            ))}
          {!mine && (wearing || pin) && info(wearing ? 'Wearing' : 'Pinned')}
          {mine && border?.unlocked && (
            <SmallButton
              variant={wearing ? 'secondary' : 'primary'}
              busy={busy}
              label={wearing ? 'Remove border' : 'Wear border'}
              onPress={() =>
                void save(
                  async () => {
                    const saved = await apiSend<User>('/api/profile/border', 'PUT', {
                      border: wearing ? null : border.key,
                    });
                    if (isToastAccountCurrent(account)) session?.updateUser(saved);
                    return { frames: { ...frames, selected: saved.profile_border ?? null } };
                  },
                  wearing ? 'Border removed' : 'Border equipped',
                )
              }
            />
          )}
          {mine && badge?.earned_on && (
            <SmallButton
              variant={pin ? 'secondary' : 'primary'}
              busy={busy}
              disabled={!nextPins}
              label={
                pin
                  ? 'Unpin'
                  : nextPins
                    ? 'Pin to profile'
                    : MAX_PINNED_BADGES + ' of ' + MAX_PINNED_BADGES + ' pinned'
              }
              onPress={() =>
                void save(
                  async () => ({
                    medals: await apiSend<ProfileBadges>('/api/profile/badges/pins', 'PUT', {
                      badges: nextPins,
                    }),
                  }),
                  pin ? 'Badge unpinned' : 'Badge pinned',
                )
              }
            />
          )}
          {mine &&
            badge?.kind === 'challenge' &&
            !badge.earned_on &&
            (!active || !run?.tiers_reached) && (
              <SmallButton
                variant={active ? 'secondary' : 'primary'}
                busy={busy}
                label={active ? 'Stop challenge' : run ? 'Start again' : 'Start challenge'}
                onPress={() => challenge(badge.key, active)}
              />
            )}
          {!!error && <Text style={{ color: colors.danger }}>{error}</Text>}
        </View>
        {groups.map(
          ([name, sets]) =>
            sets.length > 0 && (
              <View key={name} style={{ gap: 10 }}>
                <Text style={[type.cardTitle, { color: colors.text }]}>{name}</Text>
                <View
                  style={[
                    styles.row,
                    { justifyContent: 'space-between', rowGap: 10, columnGap: 0 },
                  ]}
                >
                  {sets.map((set: Award[]) => {
                    const item =
                      'rarity' in set[0]
                        ? shownTier(set as ProfileBorder[], frames.selected)
                        : shownBadgeTier(set as ProfileBadge[]);
                    const current = set.some((t) => t.key === selected.key);
                    const status =
                      'rarity' in item
                        ? item.key === frames.selected
                          ? 'Wearing'
                          : borderTimeLabel(item)
                        : pinnedInSet(set, medals.pinned)
                          ? 'Pinned'
                          : setRun(set as ProfileBadge[])?.status === 'active'
                            ? 'Active'
                            : null;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: current }}
                        accessibilityLabel={
                          item.name + ', ' + (status ?? (earned(item) ? 'Earned' : 'Locked'))
                        }
                        onPress={() => select(item.key)}
                        style={{
                          width: '32%',
                          alignItems: 'center',
                          gap: 5,
                          minHeight: 112,
                          padding: 6,
                          backgroundColor: current ? colors.accentSoft : colors.surface2,
                          borderColor: current ? colors.accent : colors.lineStrong,
                          borderWidth: 1,
                          borderRadius: radius.md,
                        }}
                      >
                        <View style={{ opacity: earned(item) ? 1 : 0.58 }}>
                          <Art award={item} profile={profile} />
                        </View>
                        <Text
                          style={[
                            type.caption,
                            { color: colors.text, textAlign: 'center', fontWeight: '600' },
                          ]}
                        >
                          {item.name}
                        </Text>
                        {!!status && (
                          <Text
                            style={[
                              type.caption,
                              { color: colors.accentText, textAlign: 'center' },
                            ]}
                          >
                            {status}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                  {sets.length % 3 === 2 && <View style={{ width: '32%' }} />}
                </View>
              </View>
            ),
        )}
      </>
    );
  }
  return (
    <Sheet visible title="Collection" scrollRef={scroll} onClose={onClose} allowSwipeDismissal>
      <Segmented
        values={['Borders', 'Badges']}
        selectedIndex={tab}
        onChange={(value) => {
          setTab(value);
          select(null);
        }}
        accessibilityLabel="Collection"
      />
      {query.error ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : query.data ? (
        contents(query.data)
      ) : (
        <Loading label="Loading collection" />
      )}
    </Sheet>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
});
