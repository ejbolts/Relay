import { QueryClient } from '@tanstack/react-query';
import { apiGet, apiGetConditional } from './api';
import { conditionalGet, etagOf, trackEtags } from './conditionalReads';
import { heardEtag } from './etagCapture';

jest.mock('./api', () => ({ apiGet: jest.fn(), apiGetConditional: jest.fn() }));

const mockGet = apiGet as jest.MockedFunction<typeof apiGet>;
const mockConditional = apiGetConditional as jest.MockedFunction<typeof apiGetConditional>;

function newClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  trackEtags(client);
  return client;
}

const read = (client: QueryClient) =>
  client.fetchQuery({
    queryKey: ['exercises'],
    queryFn: (context) => conditionalGet<unknown>(context, '/api/exercises'),
  });

beforeEach(() => {
  mockGet.mockReset();
  mockConditional.mockReset();
});

test('asks again with the ETag the answer came with, and keeps its data while unchanged', async () => {
  const client = newClient();
  const first = [{ id: 'bench' }];
  mockGet.mockImplementationOnce(async (path) => {
    heardEtag(path, 'W/"one"');
    return first as never;
  });
  await expect(read(client)).resolves.toEqual(first);
  expect(etagOf(client.getQueryData(['exercises']))).toBe('W/"one"');

  mockConditional.mockResolvedValueOnce({ notModified: true });
  await read(client);
  expect(mockConditional.mock.calls[0].slice(0, 2)).toEqual(['/api/exercises', 'W/"one"']);
  expect(client.getQueryData(['exercises'])).toBe(first);
  expect(etagOf(client.getQueryData(['exercises']))).toBe('W/"one"');

  mockConditional.mockResolvedValueOnce({
    notModified: false,
    data: [{ id: 'squat' }],
    etag: 'W/"two"',
  });
  await read(client);
  expect(client.getQueryData(['exercises'])).toEqual([{ id: 'squat' }]);
  expect(etagOf(client.getQueryData(['exercises']))).toBe('W/"two"');
  expect(mockGet).toHaveBeenCalledTimes(1);
});

test('a change made on the phone, or a server without ETags, reads in full', async () => {
  const client = newClient();
  mockGet.mockImplementationOnce(async (path) => {
    heardEtag(path, 'W/"one"');
    return [{ id: 'bench' }] as never;
  });
  await read(client);

  client.setQueryData(['exercises'], [{ id: 'bench' }, { id: 'row' }]);
  expect(etagOf(client.getQueryData(['exercises']))).toBeNull();
  // No ETag this time, as from a server without them.
  mockGet.mockResolvedValueOnce([{ id: 'bench' }, { id: 'row' }] as never);
  await read(client);
  expect(mockGet).toHaveBeenCalledTimes(2);
  expect(mockConditional).not.toHaveBeenCalled();
  expect(etagOf(client.getQueryData(['exercises']))).toBeNull();

  mockGet.mockResolvedValueOnce([{ id: 'bench' }] as never);
  await read(client);
  expect(mockGet).toHaveBeenCalledTimes(3);
  expect(mockConditional).not.toHaveBeenCalled();
});
