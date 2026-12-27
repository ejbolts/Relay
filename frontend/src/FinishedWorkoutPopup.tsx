import { useState } from 'react';
import { Icon } from './Icon';
import { NextRewardSummary } from './NextRewardSummary';
import { closeTopOverlay } from './overlayBack';
import { PopupDialog } from './PopupDialog';
import { FinishWaitingNote } from './FinishWaitingNote';
import { RepRangeDialog } from './RepRangeDialog';
import { formatVolume, shortDate } from './trainingSummary';
import { formatWeight } from './weightUnits';
import { useWeightUnit } from './trainingPreferencesContext';
import { useUserSession } from './userContext';
import { useWorkoutShareReminder } from './useWorkoutShareReminder';
import {
  checkedLifts,
  FINISH_LIFTS_SHOWN,
  finishLiftText,
  finishSetsNote,
  isRecordLine,
  shownReward,
} from './finishLines';
import type { FinishSummary } from './finishSummary';
import './weeklyReview.css';
import './finishedWorkout.css';

/** The line over the title. A greeting takes its place, so it never needs a row of its own. */
const GREETING = {
  first: 'YOUR FIRST WORKOUT',
  back: 'WELCOME BACK',
  none: 'WORKOUT FINISHED',
};

/** Each number keeps its unit, so a narrow tile wraps "2 h" above "22 min". */
function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes}\u00a0min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}\u00a0h${rest ? ` ${rest}\u00a0min` : ''}`;
}

function Delta({ value, label }: { value: number; label: string }) {
  if (!value) return null;
  return (
    <span className={`weekly-delta ${value > 0 ? 'is-good' : 'is-neutral'}`}>
      {value > 0 ? '+' : '−'}
      {label}
    </span>
  );
}

/**
 * The workout just finished, in one pop-up over Home. It is built on the device, so it opens the
 * moment the logger closes, complete and at its full height: the lifts that got better and the one
 * thing worth doing next. The server's answer only corrects a line in place. Closing it,
 * or leaving through one of its links, is the end of it.
 */
export function FinishedWorkoutPopup({
  summary,
  onClose,
  onOpenWorkout,
  onCompareMachines,
  onNotice,
  onShare,
  waiting = false,
  onResume,
}: {
  summary: FinishSummary;
  onClose: () => void;
  onOpenWorkout: () => void;
  onCompareMachines: (exerciseId: string) => void;
  onNotice: (message: string) => void;
  /** Opens the share card; available once the workout has saved. */
  onShare?: () => void;
  /** The workout has not reached the server yet. */
  waiting?: boolean;
  /** Goes back to logging the workout just finished; available once it has saved. */
  onResume?: () => void;
}) {
  const unit = useWeightUnit();
  const { user } = useUserSession();
  const [shareReminder] = useWorkoutShareReminder();
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeSaved, setRangeSaved] = useState(false);
  const news = summary.news;
  const opened = news?.lifts ?? [];
  const lifts = checkedLifts(opened, summary.records);
  const more = lifts.length - FINISH_LIFTS_SHOWN;
  const tip = news?.tip;
  const reward = shownReward(news);
  const step = !tip
    ? null
    : tip.kind === 'machines'
      ? {
          icon: 'trend' as const,
          detail: 'Different machine from last time',
          action: 'Compare machines',
          run: () => onCompareMachines(tip.exerciseId),
        }
      : rangeSaved
        ? null
        : {
            icon: 'up' as const,
            detail: `${formatWeight(tip.weightKg, unit)} × ${tip.reps}, three sessions running`,
            action: 'Set rep range',
            run: () => setRangeOpen(true),
          };

  const cardioOnly = !summary.sets && Boolean(summary.cardio);
  const previous = cardioOnly ? null : summary.previous;
  const setChange = previous ? summary.sets - previous.sets : 0;
  const volumeChange = previous ? summary.volumeKg - previous.volumeKg : 0;
  const compared = setChange !== 0 || volumeChange !== 0 ? previous : null;
  const setsNote = finishSetsNote(summary);

  return (
    <PopupDialog
      variant="sheet"
      kicker={GREETING[news?.greeting ?? 'none']}
      title={summary.name}
      className="finished-workout-popup"
      onClose={onClose}
      actions={
        <>
          {shareReminder && (
            <button type="button" disabled={!onShare} onClick={onShare}>
              <Icon name="share" />
              Share
            </button>
          )}
          {/* Closes as × does, so the sheet slides away. */}
          <button type="button" className="popup-primary-action" onClick={() => closeTopOverlay()}>
            Done
          </button>
        </>
      }
    >
      <div className="finished-workout-body">
        <div>
          <dl className="weekly-review-stats">
            <div>
              <dt>Time</dt>
              <dd>{summary.durationMinutes ? minutesLabel(summary.durationMinutes) : '–'}</dd>
            </div>
            <div>
              <dt>{cardioOnly ? 'Cardio' : 'Sets'}</dt>
              <dd>
                {summary.sets || summary.cardio || '–'}
                <Delta value={setChange} label={String(Math.abs(setChange))} />
              </dd>
            </div>
            <div>
              <dt>Volume</dt>
              <dd>
                {summary.volumeKg > 0 ? formatVolume(summary.volumeKg, unit) : '–'}
                <Delta value={volumeChange} label={formatVolume(Math.abs(volumeChange), unit)} />
              </dd>
            </div>
          </dl>
          {(setsNote || compared) && (
            <p className="finished-workout-compared">
              {setsNote && <span>{setsNote}</span>}
              {setsNote && compared && ' · '}
              {compared && (
                <span>
                  {setsNote ? 'compared' : 'Compared'} with {shortDate(compared.workoutDate)}
                </span>
              )}
            </p>
          )}
        </div>
        {lifts.length > 0 && (
          <ul className="finished-workout-lifts" aria-label="What got better">
            {lifts.slice(0, FINISH_LIFTS_SHOWN).map((lift, index) => {
              const record = isRecordLine(lift);
              const [set, why] = finishLiftText(lift, unit);
              return (
                <li key={lift.exerciseId} className={record ? 'is-record' : undefined}>
                  <span className="finished-workout-lift-icon" aria-hidden="true">
                    <Icon name={record ? 'trophy' : 'up'} />
                  </span>
                  <strong>{lift.name}</strong>
                  {/* Keeps the room of its first words, so a corrected line moves nothing. */}
                  <small data-opened={finishLiftText(opened[index], unit).join(' ·\n')}>
                    <span>
                      {record && <span className="sr-only">Record: </span>}
                      <span>
                        {set}
                        <span className="finished-workout-lift-dot"> ·</span>
                      </span>{' '}
                      <span>{why}</span>
                    </span>
                  </small>
                </li>
              );
            })}
            {more > 0 && <li className="finished-workout-more">and {more} more</li>}
          </ul>
        )}
        {tip && step && (
          <div className="finished-workout-step">
            <button type="button" onClick={step.run}>
              <span className="finished-workout-step-icon" aria-hidden="true">
                <Icon name={step.icon} />
              </span>
              <span className="finished-workout-step-copy">
                <strong>{tip.exerciseName}</strong>
                <small>{step.detail}</small>
                <span className="finished-workout-step-action">{step.action}</span>
              </span>
              <Icon name="chevron-right" />
            </button>
          </div>
        )}
        {reward && user && (
          <div className="next-reward">
            <NextRewardSummary user={user} next={reward} />
          </div>
        )}
        <div className="finished-workout-links">
          <button type="button" className="pulse-button link small" onClick={onOpenWorkout}>
            View workout
          </button>
          <button
            type="button"
            className="pulse-button link small"
            disabled={!onResume}
            onClick={onResume}
          >
            Resume workout
          </button>
        </div>
        {waiting && <FinishWaitingNote share={shareReminder} />}
      </div>
      {rangeOpen && tip?.kind === 'range' && (
        <RepRangeDialog
          exerciseId={tip.exerciseId}
          exerciseName={tip.exerciseName}
          reps={tip.reps}
          routineId={tip.routineId}
          onClose={() => setRangeOpen(false)}
          onSaved={() => {
            setRangeSaved(true);
            setRangeOpen(false);
            onNotice('Rep range saved.');
          }}
        />
      )}
    </PopupDialog>
  );
}
