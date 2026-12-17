import { QueryClient } from '@tanstack/react-query';
import { refreshFriendPresence, socialKeys } from '../features/social/socialQueries';
import { needsSocketCatchUp } from './socketCatchUp';

test('a reopened socket reads again only the lists not read moments ago', () => {
  const client = new QueryClient();
  const now = Date.now();
  // Read as the app came back: already current.
  client.setQueryData(socialKeys.friends, {}, { updatedAt: now - 1_000 });
  // Read a minute ago: pushes may have been missed since.
  client.setQueryData(socialKeys.feed(5), {}, { updatedAt: now - 60_000 });
  refreshFriendPresence(client);
  expect(client.getQueryState(socialKeys.friends)?.isInvalidated).toBe(false);
  expect(client.getQueryState(socialKeys.feed(5))?.isInvalidated).toBe(true);
  client.clear();
});

test('a reopened socket reads Social’s feed again unless it was read moments ago', () => {
  const client = new QueryClient();
  const now = Date.now();
  client.setQueryData(
    socialKeys.timeline,
    { pages: [], pageParams: [] },
    { updatedAt: now - 60_000 },
  );
  refreshFriendPresence(client);
  expect(client.getQueryState(socialKeys.timeline)?.isInvalidated).toBe(true);
  client.setQueryData(
    socialKeys.timeline,
    { pages: [], pageParams: [] },
    { updatedAt: now - 1_000 },
  );
  refreshFriendPresence(client);
  expect(client.getQueryState(socialKeys.timeline)?.isInvalidated).toBe(false);
  client.clear();
});

test('a query being read needs no catch-up; one never read does', () => {
  const client = new QueryClient();
  const query = client.getQueryCache().build(client, { queryKey: socialKeys.friends });
  expect(needsSocketCatchUp(query)).toBe(true);
  query.setState({ ...query.state, fetchStatus: 'fetching' });
  expect(needsSocketCatchUp(query)).toBe(false);
  client.clear();
});
