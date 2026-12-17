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
type Found = { source: Source | null; unavailable: boolean; shared?: boolean };
const mockSources = new Map<string, Found>();
jest.mock('../data/authorisedImage', () => {
  const find = (url: string | null | undefined): Found =>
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
    recyclingKey: '/full',
  });
});

it("draws a friend's photo from its confirmed file, kept out of the disk cache", async () => {
  const file = { uri: 'file:///cache/shared-images/abc', cacheKey: 'https://relay.test/p#"e1"' };
  mockSources.set('/friend', { source: file, unavailable: false, shared: true });
  await render(<ServerImage url="/friend" />);
  expect(mockDrawn.at(-1)).toMatchObject({
    source: file,
    cachePolicy: 'memory',
    recyclingKey: '/friend',
  });
});

it("shows the copy on screen while a friend's photo is being confirmed", async () => {
  const small = { uri: 'file:///cache/shared-images/small', cacheKey: 'small#"e2"' };
  mockSources.set('/large', { source: null, unavailable: false, shared: true });
  mockSources.set('/small', { source: small, unavailable: false, shared: true });
  await render(<ServerImage url="/large" placeholderUrl="/small" />);
  expect(mockDrawn.at(-1)).toMatchObject({
    source: small,
    placeholder: null,
    recyclingKey: '/large',
  });
});

it("draws neither copy once a friend's photo is no longer shared", async () => {
  const small = { uri: 'file:///cache/shared-images/small', cacheKey: 'small#"e2"' };
  mockSources.set('/revoked', { source: null, unavailable: true, shared: true });
  mockSources.set('/small', { source: small, unavailable: false, shared: true });
  const onError = jest.fn();
  await render(<ServerImage url="/revoked" placeholderUrl="/small" onError={onError} />);
  expect(mockDrawn).toEqual([]);
  expect(onError).toHaveBeenCalledTimes(1);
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
