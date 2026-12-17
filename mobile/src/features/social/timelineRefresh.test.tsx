import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { socialApi } from './socialApi';
import { useTimeline } from './socialQueries';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('./socialApi', () => ({
  socialApi: { timeline: jest.fn(async () => ({ items: [], has_more: false })) },
}));

const timeline = socialApi.timeline as jest.Mock;

async function renderTimeline() {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = await renderHook(() => useTimeline(), { wrapper });
  return { client, view };
}

afterEach(() => {
  timeline.mockClear();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

test('coming back to the app reads the feed again even if it was read moments ago', async () => {
  const { client, view } = await renderTimeline();
  await waitFor(() => expect(view.result.current.isSuccess).toBe(true));
  expect(timeline).toHaveBeenCalledTimes(1);

  // A hint can't arrive while the app is away, so a feed read 1 s before leaving may be missing
  // a workout a friend saved meanwhile: the 30 s staleness rule must not skip the read.
  await act(async () => focusManager.setFocused(false));
  await act(async () => focusManager.setFocused(true));
  await waitFor(() => expect(timeline).toHaveBeenCalledTimes(2));

  await act(async () => onlineManager.setOnline(false));
  await act(async () => onlineManager.setOnline(true));
  await waitFor(() => expect(timeline).toHaveBeenCalledTimes(3));
  await view.unmount();
  client.clear();
});
