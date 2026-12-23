import type { ReactNode } from 'react';
import { RestTimeSelect } from './RestTimeSelect';
import './setRestControl.css';

export function SetRestControl({
  seconds,
  setIndex,
  suggested,
  onChange,
  leading,
}: {
  seconds: number;
  setIndex: number;
  /** Still a suggestion (`restIsSuggestion`): shown dim, like a suggested weight. */
  suggested: boolean;
  onChange: (seconds: number) => void;
  /** An action placed over the start of the divider, such as adding a set here. */
  leading?: ReactNode;
}) {
  return (
    <div className={`rest-between${suggested ? ' rest-is-suggested' : ''}`}>
      {leading}
      <i aria-hidden="true" />
      <div className="rest-between-controls">
        <label>
          <RestTimeSelect
            seconds={seconds}
            label={`Rest after set ${setIndex + 1}`}
            onChange={onChange}
          />
        </label>
        <span>rest</span>
      </div>
      <i aria-hidden="true" />
    </div>
  );
}
