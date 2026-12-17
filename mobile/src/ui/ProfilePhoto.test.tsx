import { act, render } from '@testing-library/react-native';
import { beginOpening, markHomeDrawn } from '../data/openingPhase';
import { ProfilePhoto } from './ProfilePhoto';

jest.mock('../data/api', () => ({ apiOrigin: 'https://relay.test' }));
jest.mock('./theme', () => ({
  useTheme: () => ({ colors: { accent: '#000', accentSoft: '#eee', accentText: '#111' } }),
}));
jest.mock('./AwardArt', () => ({ Frame: () => null }));

/** The props of each server image drawn, newest last. */
const mockDrawn: { url?: string | null; placeholderUrl?: string | null }[] = [];
jest.mock('./ServerImage', () => ({
  ServerImage: (props: { url?: string | null; placeholderUrl?: string | null }) => {
    mockDrawn.push(props);
    return null;
  },
}));

const user = {
  display_name: 'Sam',
  username: 'sam',
  profile_photo_url: '/api/profile-photos/u1',
  profile_border: null,
};

beforeEach(() => {
  mockDrawn.length = 0;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('a large photo shows its full copy, a small one its small copy', async () => {
  await render(<ProfilePhoto user={user} size={104} />);
  expect(mockDrawn.at(-1)).toMatchObject({ url: '/api/profile-photos/u1', placeholderUrl: null });
  await render(<ProfilePhoto user={user} size={40} />);
  expect(mockDrawn.at(-1)).toMatchObject({ url: '/api/profile-photos/u1?variant=small' });
});

test('after signing in, a large photo shows its small copy until the opening settles', async () => {
  beginOpening({ signIn: true });
  await render(<ProfilePhoto user={user} size={104} />);
  expect(mockDrawn.at(-1)).toMatchObject({ url: '/api/profile-photos/u1?variant=small' });

  await act(async () => {
    markHomeDrawn();
    await jest.advanceTimersByTimeAsync(1500);
  });
  // The small copy stands in until the full one arrives.
  expect(mockDrawn.at(-1)).toMatchObject({
    url: '/api/profile-photos/u1',
    placeholderUrl: '/api/profile-photos/u1?variant=small',
  });
});

test('an app launch shows the full copy at once (it is on the phone)', async () => {
  beginOpening();
  await render(<ProfilePhoto user={user} size={104} />);
  expect(mockDrawn.at(-1)).toMatchObject({ url: '/api/profile-photos/u1', placeholderUrl: null });
  await act(() => jest.advanceTimersByTimeAsync(10_000));
});
