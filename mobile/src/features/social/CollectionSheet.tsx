import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type {
  ProfileBadge,
  ProfileBadges,
  ProfileBorder,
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
  borderPace,
  challengePace,
  challengeRestart,
  type AwardPace,
} from '../../../../frontend/src/awardPace';
import { isoLocalDate } from '../../../../frontend/src/trainingSummary';
import {
  BADGE_GROUPS,
  badgeEarnedLabel,
  badgeGoals,
  badgeProgressTier,
  badgeGoalLabel,
  badgeGoalPercent,
  badgeKindLabel,
  badgeSets,
  challengeRunLabel,
  pinnedBadges,
  pinnedCountLabel,
  pinnedInSet,
  pinnedSlots,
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
import { ownCollectionQuery, updateOwnCollection, type Collection } from './collectionData';
import { SmallButton } from './parts';
import { refreshSocial, socialKeys } from './socialQueries';

/** A friend's collection, read fresh each time it opens. */
function friendCollectionQuery(profile: SharedProfile) {
  return queryOptions({
    queryKey: [...socialKeys.profile(profile.id), 'collection', false] as readonly unknown[],
    queryFn: ({ signal }) => loadFriendCollection(profile, signal),
    retry: false,
    staleTime: 0,
  });
}

async function loadFriendCollection(
  profile: SharedProfile,
  signal: AbortSignal,
): Promise<Collection> {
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

/** Whether a time-limited border or challenge is on track: a coloured chip and one line. */
function Pace({ pace, restart = false }: { pace: AwardPace; restart?: boolean }) {
  const { colors, type } = useTheme();
  const [ink, fill] =
    pace.status === 'on-track'
      ? [colors.good, colors.goodSoft]
      : pace.status === 'out-of-reach'
        ? [colors.danger, colors.dangerSoft]
        : [colors.gold, colors.goldSoft];
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <View style={[styles.chip, { backgroundColor: fill }]}>
        <Text style={[type.caption, { color: ink, fontWeight: '700' }]}>{pace.label}</Text>
      </View>
      <Text style={[type.footnote, { color: colors.secondary, textAlign: 'center' }]}>
        {pace.detail}
      </Text>
      {restart && !!pace.restart && (
        <Text style={[type.footnote, { color: colors.secondary, textAlign: 'center' }]}>
          {pace.restart}
        </Text>
      )}
    </View>
  );
}

/** Your pinned badges in order and the empty slots left, with how many are pinned. */
function PinnedRow({
  medals,
  onSelect,
}: {
  medals: ProfileBadges;
  onSelect: (key: string) => void;
}) {
  const { colors, type, radius } = useTheme();
  const slots = pinnedSlots(medals);
  return (
    <View
      style={[
        styles.pinned,
        { backgroundColor: colors.surface2, borderRadius: radius.md, borderColor: colors.line },
      ]}
    >
      <Text style={[type.callout, { color: colors.text, flex: 1 }]}>
        Pinned{' '}
        <Text style={[type.number, { fontWeight: '700' }]}>{pinnedCountLabel(medals.pinned)}</Text>
      </Text>
      {slots.map((slot, index) =>
        slot ? (
          <Pressable
            key={slot.key}
            accessibilityRole="button"
            accessibilityLabel={'Pinned: ' + slot.name}
            hitSlop={4}
            onPress={() => onSelect(slot.key)}
          >
            <Medal badgeKey={slot.key} kind={slot.kind} size={34} />
          </Pressable>
        ) : (
          <View
            key={'empty-' + index}
            accessibilityLabel="Empty pin slot"
            style={[styles.slot, { borderColor: colors.lineStrong }]}
          />
        ),
      )}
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
  // Your own opens from the copy kept on this phone and refreshes behind the scenes.
  const options = mine ? ownCollectionQuery(profile.id) : friendCollectionQuery(profile);
  const queryKey = options.queryKey;
  const query = useQuery<Collection>(options);
  const [today] = useState(() => isoLocalDate(new Date()));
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
      updateOwnCollection(client, profile.id, patch);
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
    const target = badge ? badgeProgressTier(related, badge) : undefined;
    const goals = badgeGoals(target);
    const timer = border ? borderTimeLabel(border) : run ? challengeRunLabel(run) : null;
    const pace = border ? borderPace(border, today) : null;
    // A running challenge's goals each get a pace, and the restart line shows once.
    const paces =
      run && active && !target?.progress
        ? goals.map((goal) => challengePace(run, goal, today))
        : [];
    const restart = challengeRestart(paces);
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
    function restartChallenge(key: string) {
      const path = '/api/profile/badges/' + encodeURIComponent(key) + '/run';
      Alert.alert('Restart challenge?', "This run's progress is lost.", [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restart',
          style: 'destructive',
          onPress: () =>
            void save(async () => {
              await apiSend<ProfileBadges>(path, 'DELETE');
              try {
                return { medals: await apiSend<ProfileBadges>(path, 'POST') };
              } catch (e) {
                // The run stopped but no new one started: show it as it is now.
                void client.invalidateQueries({ queryKey, exact: true });
                throw e;
              }
            }, 'Challenge restarted'),
        },
      ]);
    }
    return (
      <>
        {tab === 1 && mine && <PinnedRow medals={medals} onSelect={select} />}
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
          {!!pace && <Pace pace={pace} restart />}
          {border?.streak &&
            info(
              'Current ' +
                border.streak.current +
                ' · Best ' +
                border.streak.best +
                ' ' +
                border.streak.unit,
            )}
          {badge?.earned_on && target && goals.length > 0 && info('Next · ' + target.name)}
          {goals.map((goal, index) => {
            const goalPace = paces[index];
            return (
              <Fragment key={goal.label}>
                <Progress
                  label={goal.label + ' · ' + badgeGoalLabel(goal)}
                  percent={badgeGoalPercent(goal)}
                />
                {!!goalPace && <Pace pace={goalPace} />}
              </Fragment>
            );
          })}
          {!!restart && info(restart)}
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
          {mine && badge?.kind === 'challenge' && !!restart && (
            <SmallButton
              busy={busy}
              label="Restart challenge"
              onPress={() => restartChallenge(badge.key)}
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
                    const tileGoals =
                      'rarity' in item
                        ? []
                        : badgeGoals(badgeProgressTier(set as ProfileBadge[], item));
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
                        {tileGoals.length === 1 && (
                          <View
                            style={{
                              width: '65%',
                              height: 3,
                              borderRadius: 3,
                              backgroundColor: colors.lineStrong,
                            }}
                          >
                            <View
                              style={{
                                width: `${badgeGoalPercent(tileGoals[0])}%`,
                                height: 3,
                                borderRadius: 3,
                                backgroundColor: colors.accent,
                              }}
                            />
                          </View>
                        )}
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
      {query.data ? (
        contents(query.data)
      ) : query.error ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <Loading label="Loading collection" />
      )}
    </Sheet>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  pinned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  slot: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderStyle: 'dashed' },
});
