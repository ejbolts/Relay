import type { AwardPace } from './awardPace';

/** Whether a time-limited border or challenge goal will be reached in time, under its bar. */
export function AwardPaceNote({ pace, restart = true }: { pace: AwardPace; restart?: boolean }) {
  return (
    <div className={`award-pace is-${pace.status}`}>
      <p>
        <span className="award-pace-chip">{pace.label}</span>
        <small className="num">{pace.detail}</small>
      </p>
      {restart && pace.restart && <small className="award-pace-restart">{pace.restart}</small>}
    </div>
  );
}
