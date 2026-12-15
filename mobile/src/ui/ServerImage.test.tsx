import { render } from '@testing-library/react-native';
import { ServerImage } from './ServerImage';

/** The props of each expo-image drawn, newest last. */
const mockDrawn: Record<string, unknown>[] = [];
jest.mock('expo-image', () => ({
  Image: (props: Record<string, unknown>) => {
    mockDrawn.push(props);
    return null;
  },
}));

type Source = { uri: string; headers?: Record<string, string>; cacheKey?: string };
const mockSources = new Map<string, { source: Source | null; unavailable: boolean }>();
jest.mock('../data/authorisedImage', () => {
  const find = (url: string | null | undefined) =>
    (url && mockSources.get(url)) || { source: null, unavailable: false };
  return {
    useAuthorisedImageSource: find,
    useAuthorisedImage: (url: string | null | undefined) => find(url).source,
  };
});

const signed = (path: string): Source => ({
  uri: `https://relay.test${path}`,
  headers: { Authorization: 'Bearer tok' },
  cacheKey: `https://relay.test${path}`,
});

beforeEach(() => {
  mockSources.clear();
  mockDrawn.length = 0;
});

it('loads through the memory and disk cache, with the copy on screen standing in', async () => {
  const full = signed('/api/workout-photos/p1/image?variant=full');
  const medium = signed('/api/workout-photos/p1/image?variant=medium');
  mockSources.set('/full', { source: full, unavailable: false });
  mockSources.set('/medium', { source: medium, unavailable: false });
  await render(<ServerImage url="/full" placeholderUrl="/medium" contentFit="contain" />);
  expect(mockDrawn.at(-1)).toMatchObject({
    source: full,
    placeholder: medium,
    contentFit: 'contain',
    placeholderContentFit: 'contain',
    cachePolicy: 'memory-disk',
    recyclingKey: full.cacheKey,
  });
});

it('draws nothing until the session can ask for it', async () => {
  mockSources.set('/pending', { source: null, unavailable: false });
  const onError = jest.fn();
  await render(<ServerImage url="/pending" onError={onError} />);
  expect(mockDrawn).toEqual([]);
  expect(onError).not.toHaveBeenCalled();
});

it("reports an image that can't be asked for, so the view can say so", async () => {
  mockSources.set('/signed-out', { source: null, unavailable: true });
  const onError = jest.fn();
  await render(<ServerImage url="/signed-out" onError={onError} />);
  expect(mockDrawn).toEqual([]);
  expect(onError).toHaveBeenCalledTimes(1);
});
