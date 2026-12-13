import { useState } from 'react';
import type { TrainingTime } from './types';
import {
  trainingTimeStats,
  trainingTimeForRange,
  TRAINING_TIME_RANGES,
  type TrainingTimeRange,
} from './trainingTimeDisplay';
import { importedTime } from './utils';

/** How much of a profile total came from a CSV import rather than being logged in Relay. */
export function ImportedShare({ value }: { value: string }) {
  return <small className="stat-imported">Imported {value}</small>;
}

/** The same totals on your own and shared profiles. */
export function TrainingTimeStats({ time }: { time: TrainingTime | null }) {
  const stats = trainingTimeStats(time);
  return (
    <dl className="shared-stat-row">
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt>{stat.label}</dt>
          <dd className="num">{stat.value}</dd>
          {stat.detail && <small>{stat.detail}</small>}
          {!!stat.imported && <ImportedShare value={importedTime(stat.imported)} />}
        </div>
      ))}
    </dl>
  );
}

/** Time trained, all time by default, with a past-year view when the server provides it. */
export function TrainingTimeCard({
  allTime,
  pastYear,
}: {
  allTime: TrainingTime;
  pastYear?: TrainingTime | null;
}) {
  const [range, setRange] = useState<TrainingTimeRange>('all');
  const time = trainingTimeForRange(allTime, pastYear, range);
  return (
    <section
      className="settings-panel panel profile-training-time"
      aria-labelledby="shared-training-time-title"
    >
      <header>
        <div>
          <p className="section-kicker">ACTIVITY</p>
          <h2 id="shared-training-time-title">Time trained</h2>
        </div>
        {pastYear && (
          <div
            className="segmented-control compact training-time-range"
            role="radiogroup"
            aria-label="Time trained range"
          >
            {TRAINING_TIME_RANGES.map((option) => (
              <button
                type="button"
                role="radio"
                key={option.value}
                aria-checked={range === option.value}
                className={range === option.value ? 'active' : ''}
                onClick={() => setRange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </header>
      <TrainingTimeStats time={time} />
    </section>
  );
}
