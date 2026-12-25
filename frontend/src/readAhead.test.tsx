// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from './api';
import { publishFriendActivity } from './presence';
import { useFriendConnections } from './friendConnections';
import { clearReadAheads, readAhead, takeReadAhead } from './readAhead';
import { readFriendConnectionsAhead, readTimelineAhead } from './socialReadAhead';
import { useTimeline } from './timeline';
import type { FriendConnections, Timeline } from './types';

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  clearReadAheads();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('hands a read started ahead to the first taker only', async () => {
  const read = vi.fn(async () => 'page');
  readAhead('feed', read);
  readAhead('feed', read);
  expect(read).toHaveBeenCalledTimes(1);
  await expect(takeReadAhead('feed')).resolves.toBe('page');
  expect(takeReadAhead('feed')).toBeUndefined();
});

it('drops a read started more than a minute ago', () => {
  vi.useFakeTimers();
  readAhead('feed', async () => 'page');
  vi.advanceTimersByTime(61_000);
  expect(takeReadAhead('feed')).toBeUndefined();
});

// Vitest fails the run on an unhandled rejection, so waiting before taking checks it stays quiet.
it('keeps a failed read quiet until it is taken, then reports it to the taker', async () => {
  readAhead('feed', () => Promise.reject(new Error('offline')));
  await new Promise((resolve) => setTimeout(resolve, 10));
  await expect(takeReadAhead('feed')).rejects.toThrow('offline');
});

it('drops every waiting read when cleared', () => {
  readAhead('feed', async () => 'page');
  clearReadAheads();
  expect(takeReadAhead('feed')).toBeUndefined();
});

it("uses the feed and friends reads started ahead for Social's first background read", async () => {
  const timeline = vi
    .spyOn(api.sharing, 'timeline')
    .mockResolvedValue({ items: [], has_more: false } as Timeline);
  const friends = vi
    .spyOn(api.sharing, 'friends')
    .mockResolvedValue({ friends: [], locked: false } as unknown as FriendConnections);
  readTimelineAhead();
  readFriendConnectionsAhead();
  expect(timeline).toHaveBeenCalledTimes(1);
  expect(friends).toHaveBeenCalledTimes(1);

  const states: string[] = [];
  function Social() {
    const feed = useTimeline(false, true);
    const people = useFriendConnections(false, true);
    states.push(`${feed.state} ${people.state}`);
    return null;
  }
  await act(async () => root.render(<Social />));
  await vi.waitFor(() => expect(states.at(-1)).toBe('ready ready'));
  expect(timeline).toHaveBeenCalledTimes(1);
  expect(friends).toHaveBeenCalledTimes(1);
});

it('reads for itself when nothing was started ahead', async () => {
  const timeline = vi
    .spyOn(api.sharing, 'timeline')
    .mockResolvedValue({ items: [], has_more: false } as Timeline);
  function Feed() {
    useTimeline(false, true);
    return null;
  }
  await act(async () => root.render(<Feed />));
  await vi.waitFor(() => expect(timeline).toHaveBeenCalledWith(0, 10));
});

it('reads Social again when a friend changed something while another tab was showing', async () => {
  const timeline = vi
    .spyOn(api.sharing, 'timeline')
    .mockResolvedValue({ items: [], has_more: false } as Timeline);
  const friends = vi
    .spyOn(api.sharing, 'friends')
    .mockResolvedValue({ friends: [], locked: false } as unknown as FriendConnections);
  function Social({ active }: { active: boolean }) {
    useTimeline(active);
    useFriendConnections(active);
    return null;
  }
  const show = (active: boolean) => act(async () => root.render(<Social active={active} />));
  await show(true);
  await show(false);
  await show(true);
  expect(timeline).toHaveBeenCalledTimes(1);
  expect(friends).toHaveBeenCalledTimes(1);

  // The hint is not sent again, so coming straight back reads though the last read is recent.
  await show(false);
  await act(async () => publishFriendActivity(new Set(['alex'])));
  await show(true);
  expect(timeline).toHaveBeenCalledTimes(2);
  expect(friends).toHaveBeenCalledTimes(2);
});
