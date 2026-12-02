import { useState, type FormEvent } from 'react';
import { api } from './api';
import { CollapsibleSection } from './CollapsibleSection';
import {
  FRESH_START_KIND_LABELS,
  FRESH_START_KINDS,
  freshStartsOf,
  type FreshStartKind,
} from './freshStartView';
import { HelpPopup } from './HelpPopup';
import { Icon } from './Icon';
import { blockDay } from './trainingBlocks';
import { useTrainingBlocks } from './trainingBlocksContext';
import { freshStartDateError } from './trainingSettings';
import type { TrainingBlocks } from './types';
import { localDate } from './utils';
import './freshStartSetting.css';

/** Account-wide fresh starts, kept apart for training history and body history. */
export function FreshStartSetting() {
  return (
    <section className="settings-panel panel" aria-labelledby="pr-fresh-start-title">
      <header>
        <h2 id="pr-fresh-start-title" className="profile-help-row">
          Fresh starts{' '}
          <HelpPopup title="Fresh starts">
            <p>
              Lifts from a training fresh start form a new baseline until the next one, so you can
              earn Fresh start PRs again after a break, an injury or a change of gym. Exercise
              graphs open at it. All-time PRs still count.
            </p>
            <p>
              Body graphs open at your latest body fresh start, such as the start of a cut or a
              bulk. No workouts or measurements are changed.
            </p>
          </HelpPopup>
        </h2>
      </header>
      {FRESH_START_KINDS.map((kind) => (
        <FreshStartGroup key={kind} kind={kind} />
      ))}
    </section>
  );
}

function FreshStartGroup({ kind }: { kind: FreshStartKind }) {
  const { config, changed } = useTrainingBlocks();
  const freshStarts = [...freshStartsOf(config, kind)].reverse();
  const today = localDate();
  const label = FRESH_START_KIND_LABELS[kind];
  const current = freshStarts[0];
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = (request: Promise<TrainingBlocks>, failure: string) => {
    setSaving(true);
    setError(null);
    return request
      .then(changed)
      .catch((reason: unknown) =>
        setError(
          reason instanceof Error ? `${failure} ${reason.message}` : `${failure} Try again.`,
        ),
      )
      .finally(() => setSaving(false));
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    const error = freshStartDateError(date, today, freshStarts);
    if (error) {
      setError(error);
      return;
    }
    void save(api.trainingBlocks.addFreshStart(date, kind), 'Could not add the fresh start.');
  };

  return (
    <CollapsibleSection
      className={`fresh-start-group is-${kind}`}
      title={label}
      headingLevel={3}
      headingId={`${kind}-fresh-start-title`}
      headingClassName="fresh-start-group-title"
      badge={
        <span className="fresh-start-summary">{current ? blockDay(current, true) : 'None'}</span>
      }
    >
      {freshStarts.length > 0 && (
        <ul className="fresh-start-list" aria-label={`${label} fresh starts`}>
          {freshStarts.map((item, index) => {
            const day = blockDay(item, true);
            return (
              <li key={item} className="notification-setting-row">
                <strong>{day}</strong>
                {index === 0 && <span className="fresh-start-current">Current</span>}
                <button
                  type="button"
                  className="pulse-button link small icon-only fresh-start-remove"
                  aria-label={`Remove ${label.toLowerCase()} fresh start on ${day}`}
                  disabled={saving}
                  onClick={() =>
                    void save(
                      api.trainingBlocks.removeFreshStart(item, kind),
                      'Could not remove the fresh start.',
                    )
                  }
                >
                  <Icon name="trash" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="notification-setting-row fresh-start-add" onSubmit={add}>
        <input
          type="date"
          required
          max={today}
          value={date}
          aria-label={`${label} fresh start date`}
          disabled={saving}
          onChange={(event) => {
            setDate(event.target.value);
            setError(null);
          }}
        />
        <button type="submit" className="pulse-button small" disabled={saving}>
          Start fresh
        </button>
      </form>
      {error && (
        <p className="fresh-start-error" role="alert">
          {error}
        </p>
      )}
    </CollapsibleSection>
  );
}
