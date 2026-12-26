import { Icon } from './Icon';
import { dayMonth, formatVolume } from './trainingSummary';
import { recordDisplayValue, weightFromKg, type WeightUnit } from './weightUnits';
import { reviewHasActivity, type WeeklyReview } from './weeklyReview';
import {
  cardioReviewEmptyText,
  reviewBodyDelta,
  reviewDeloadText,
  reviewDelta,
  reviewEmptyText,
  reviewNumber as trim,
  reviewRecordDetail,
  reviewZoneShare,
  type ReviewDelta,
} from './weeklyReviewDisplay';
import './weeklyReview.css';

/** A change against the week before: more is good, and less is only a change. */
function Delta({
  change,
  format = trim,
}: {
  change: number | null;
  format?: (value: number) => string;
}) {
  return <DeltaText delta={reviewDelta(change, { format })} />;
}

function DeltaText({ delta }: { delta: ReviewDelta | null }) {
  if (!delta) return null;
  return (
    <small className={`weekly-delta is-${delta.tone}`} aria-label={delta.label}>
      {delta.text}
    </small>
  );
}

/** One week's figures against the week before, shown in the weekly review popup. */
export function WeeklyReviewSummary({
  review,
  weightUnit,
  isCurrentWeek,
  onOpenProgress,
  onOpenCardio,
  onOpenBody,
}: {
  review: WeeklyReview;
  weightUnit: WeightUnit;
  isCurrentWeek: boolean;
  onOpenProgress: (exerciseId?: string) => void;
  onOpenCardio: () => void;
  onOpenBody: () => void;
}) {
  const { training, previousTraining, muscles, cardio, body } = review;
  const deloadText = reviewDeloadText(review);

  return (
    <>
      <p className="weekly-review-range">
        {dayMonth(review.weekStart)} – {dayMonth(review.weekEnd)}
        {!review.complete && ' · so far'}
      </p>
      {deloadText && <p className="weekly-review-deload">{deloadText}</p>}

      <dl className="weekly-review-stats">
        <div>
          <dt>Workouts</dt>
          <dd className="num">
            {training.workouts}
            <Delta change={training.workouts - previousTraining.workouts} />
          </dd>
        </div>
        <div>
          <dt>Sets</dt>
          <dd className="num">
            {training.sets}
            <Delta change={training.sets - previousTraining.sets} />
          </dd>
        </div>
        <div>
          <dt>Volume</dt>
          <dd className="num">
            {formatVolume(training.volumeKg, weightUnit)}
            <Delta
              change={training.volumeKg - previousTraining.volumeKg}
              format={(value) => formatVolume(value, weightUnit)}
            />
          </dd>
        </div>
      </dl>

      {!reviewHasActivity(review) && (
        <p className="pulse-empty-line">{reviewEmptyText(isCurrentWeek)}</p>
      )}

      <div className="weekly-review-block">
        <h3>
          Records
          <span className="num">
            {review.recordCount}
            <Delta change={review.recordCount - review.previousRecordCount} />
          </span>
        </h3>
        {review.records.length > 0 ? (
          <ul className="weekly-review-records">
            {review.records.slice(0, 3).map((record) => {
              const detail = reviewRecordDetail(record, weightUnit);
              return (
                <li key={record.id}>
                  <button type="button" onClick={() => onOpenProgress(record.exercise_id)}>
                    <Icon name="trophy" />
                    <span>
                      <b>{record.exercise_name ?? 'Exercise'}</b>
                      <small>{detail.kind}</small>
                      <small>{detail.date}</small>
                    </span>
                    <span className="weekly-review-record-value num">
                      <strong>{recordDisplayValue(record, weightUnit)}</strong>
                      {detail.bodyweight && <small>{detail.bodyweight}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="pulse-empty-line">No new strength records.</p>
        )}
        {review.records.length > 3 && (
          <button
            type="button"
            className="pulse-button link small"
            onClick={() => onOpenProgress()}
          >
            All {review.recordCount} in Exercises
          </button>
        )}
      </div>

      <div className="weekly-review-block">
        <h3>
          Sets per muscle
          {muscles && (
            <span className="num">
              {muscles.atGoal} at goal
              <Delta
                change={
                  muscles.previousAtGoal === null ? null : muscles.atGoal - muscles.previousAtGoal
                }
              />
            </span>
          )}
        </h3>
        {muscles && muscles.totalSets > 0 ? (
          muscles.movers.length > 0 && (
            <ul className="weekly-review-movers" aria-label="Biggest changes on the week before">
              {muscles.movers.map((item) => (
                <li key={item.muscle}>
                  <span>{item.muscle}</span>
                  <b className="num">
                    {trim(item.sets)}
                    <Delta change={item.change} />
                  </b>
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="pulse-empty-line">No working sets logged.</p>
        )}
      </div>

      <div className="weekly-review-block">
        <h3>
          Cardio
          {cardio && (
            <span className="num">
              {trim(cardio.totalMinutes)} min
              <Delta
                change={
                  cardio.previousTotalMinutes === null
                    ? null
                    : cardio.totalMinutes - cardio.previousTotalMinutes
                }
              />
            </span>
          )}
        </h3>
        {cardio && cardio.zones.length > 0 ? (
          <ul className="weekly-review-zones">
            {cardio.zones.map((zone) => (
              <li key={zone.zone}>
                <span>Zone {zone.zone}</span>
                <span className="weekly-review-zone-bar" aria-hidden="true">
                  <i style={{ width: `${reviewZoneShare(zone)}%` }} />
                </span>
                <b className="num">
                  {zone.unknown ? '–' : trim(zone.minutes)} / {trim(zone.goalMinutes)} min
                  <Delta
                    change={
                      zone.unknown || zone.previousMinutes === null
                        ? null
                        : zone.minutes - zone.previousMinutes
                    }
                  />
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pulse-empty-line">{cardioReviewEmptyText(cardio)}</p>
        )}
        <button type="button" className="pulse-button link small" onClick={onOpenCardio}>
          Cardio
        </button>
      </div>

      <div className="weekly-review-block">
        <h3>
          Body weight
          {body.averageKg !== null && (
            <span className="num">
              {weightFromKg(body.averageKg, weightUnit).toFixed(1)} {weightUnit}
              <DeltaText delta={reviewBodyDelta(body, weightUnit)} />
            </span>
          )}
        </h3>
        {body.averageKg === null && <p className="pulse-empty-line">No check-ins logged.</p>}
        <button type="button" className="pulse-button link small" onClick={onOpenBody}>
          Body
        </button>
      </div>
    </>
  );
}
