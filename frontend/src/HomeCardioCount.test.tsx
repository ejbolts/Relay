// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { HOME_READS_SHOWN, type HomeReads } from './homePendingReads';
import { TodayScreen } from './TodayScreen';
import type { DashboardData, TrackedWorkout, WorkoutTypeColors } from './types';
import { useHomeLayout } from './useHomeLayout';
import { reviewSet, reviewWorkout } from './weeklyReviewFixtures';

const TODAY = '2026-11-18';
const lifted = reviewWorkout('lift', '2026-11-16', [reviewSet(100, 5)]);
const ran = {
  ...reviewWorkout('run', '2026-11-16', [reviewSet(0, 0, { duration_seconds: 1800 })]),
};
ran.movements = ran.movements.map((item) => ({
  ...item,
  exercise: { ...item.exercise, kind: 'cardio' as const },
}));

function Home({
  data,
  workouts,
  reads,
  card,
}: {
  data: DashboardData | null;
  workouts: TrackedWorkout[];
  reads: Partial<HomeReads>;
  card: boolean;
}) {
  const home = useHomeLayout();
  const hidden = home.layout.hidden.filter((id) => !(card && id === 'cardio-sessions'));
  return (
    <TodayScreen
      home={{ ...home, layout: { ...home.layout, hidden } }}
      data={data}
      homeReads={{ reads: { ...HOME_READS_SHOWN, ...reads }, wait: 'opening', onRetry: vi.fn() }}
      workouts={workouts}
      measurements={[]}
      personalRecords={[]}
      categoryColors={{} as WorkoutTypeColors}
      workoutStartedAt={null}
      todayBodyweight={null}
      onSaveBodyweight={vi.fn()}
      onStartTemplate={vi.fn()}
      onStartEmpty={vi.fn()}
      onOpenHistory={vi.fn()}
      onOpenProgress={vi.fn()}
      onOpenCardio={vi.fn()}
      onOpenBody={vi.fn()}
      onOpenSettings={vi.fn()}
      thisWeek={<p>Week</p>}
      today={TODAY}
    />
  );
}

/** This week's cardio as Home's own card shows it, and the line beside the week without the card. */
function shown(
  data: Partial<DashboardData> | null,
  workouts: TrackedWorkout[] = [],
  reads: Partial<HomeReads> = {},
) {
  const page = (card: boolean) => {
    const root = document.createElement('div');
    root.innerHTML = renderToStaticMarkup(
      <Home data={data as DashboardData | null} {...{ workouts, reads, card }} />,
    );
    return root;
  };
  const card = [...page(true).querySelectorAll('.pulse-kpi')].find((item) =>
    item.textContent?.startsWith('Cardio sessions'),
  );
  return {
    card: card?.querySelector('strong')?.textContent,
    average: card?.querySelector('em')?.textContent,
    bars: card?.querySelectorAll('.pulse-sparkbars i').length,
    line: page(false).textContent?.match(/\d+ workouts?( · \d+ cardio)?/)?.[0] ?? null,
  };
}

const dashboard = (dates: string[]) => ({
  heatmap: [],
  // Still counted by the server, such as while its deletion waits for an Undo.
  workouts_this_week: 1,
  cardio_dates_without_workout: dates,
});

it('counts cardio saved without a workout, with and without workouts beside it', () => {
  expect(shown(dashboard(['2026-11-17']))).toMatchObject({
    card: '1',
    line: '0 workouts · 1 cardio',
  });
  expect(shown(dashboard(['2026-11-17']), [lifted])).toMatchObject({
    card: '1',
    line: '1 workout · 1 cardio',
  });
  // Last week's is not this week's.
  expect(shown(dashboard(['2026-11-12']))).toMatchObject({ card: '0', line: '0 workouts' });
});

it('says 0 only once everything that could hold cardio is here', () => {
  const days = dashboard(['2026-11-17']);
  expect(shown(dashboard([])).card).toBe('0');
  expect(shown(null, [lifted], { dashboard: 'waiting' }).card).toBe('Loading');
  expect(shown(null, [lifted], { dashboard: 'failed' })).toMatchObject({
    card: '–',
    average: '8-wk avg –',
  });
  // One is known from the workouts, but there may be more.
  expect(shown(null, [ran], { dashboard: 'failed' })).toMatchObject({
    card: '–',
    bars: 0,
    line: '0 workouts',
  });
  expect(shown(dashboard([]), [ran])).toMatchObject({
    card: '1',
    bars: 8,
    line: '0 workouts · 1 cardio',
  });
  expect(shown(days, [], { workouts: 'waiting' })).toMatchObject({ card: 'Loading', line: null });
  expect(shown(days, [], { workouts: 'failed' })).toMatchObject({ card: '–', line: null });
});
