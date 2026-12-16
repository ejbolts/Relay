import { QueryClient } from '@tanstack/react-query';
import { refreshFriendActivity, socialKeys } from './socialQueries';

test("a friend's activity marks the friends list, feeds and that member's profile stale", () => {
  const client = new QueryClient();
  const keys = [
    socialKeys.friends,
    socialKeys.feed(5),
    socialKeys.timeline,
    socialKeys.profile('alex'),
    socialKeys.workouts('alex'),
    socialKeys.profile('jordan'),
    socialKeys.notifications,
  ];
  for (const key of keys) client.setQueryData(key, {});
  refreshFriendActivity(client, new Set(['alex']));
  const stale = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated;
  expect(stale(socialKeys.friends)).toBe(true);
  expect(stale(socialKeys.feed(5))).toBe(true);
  expect(stale(socialKeys.timeline)).toBe(true);
  expect(stale(socialKeys.profile('alex'))).toBe(true);
  expect(stale(socialKeys.workouts('alex'))).toBe(true);
  // Other members' profiles and the inbox have their own signals.
  expect(stale(socialKeys.profile('jordan'))).toBe(false);
  expect(stale(socialKeys.notifications)).toBe(false);
  client.clear();
});
