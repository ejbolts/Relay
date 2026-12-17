import { chartModel, type ChartPoint } from './ProgressChart';
jest.mock('react-native-reanimated', () => jest.requireActual('../../testing/reanimatedMock'));
jest.mock('react-native-worklets', () => jest.requireActual('../../testing/reanimatedMock'));

jest.mock(
  'react-native-gesture-handler',
  () =>
    jest.requireActual<typeof import('../../testing/chartGestureMock')>(
      '../../testing/chartGestureMock',
    ).chartGestureStubs,
);

const points: ChartPoint[] = [
  { date: '2026-10-08', value: 80, id: 'a', detail: '' },
  { date: '2026-11-20', value: 84, id: 'b', detail: '' },
];

test('a marker before the first session starts the axis at its date', () => {
  const model = chartModel(points, 340, 200, false, {
    date: '2026-10-01',
    label: 'Fresh start',
  });
  // The plot's left edge is its 40 pt padding.
  expect(model?.marker).toEqual({ x: 40, label: 'Fresh start' });
  expect(model!.coords[0].x).toBeGreaterThan(40);
});

test('a marker between sessions sits between their points', () => {
  const model = chartModel(points, 340, 200, false, {
    date: '2026-11-01',
    label: 'Fresh start',
  });
  expect(model!.marker!.x).toBeGreaterThan(model!.coords[0].x);
  expect(model!.marker!.x).toBeLessThan(model!.coords[1].x);
});

test('no marker draws no line', () => {
  expect(chartModel(points, 340, 200)?.marker).toBeNull();
});
