import type { ReactNode } from 'react';
import { RestTimeSelect } from './RestTimeSelect';
import './setRestControl.css';

export function SetRestControl({
  seconds,
  setName,
  suggested,
  onChange,
  leading,
}: {
  seconds: number;
  /** What the set above is called, such as "set 2" or "warm-up". */
  setName: string;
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
      {/* The menu lies over the pill and the word, so a tap on either opens it. */}
      <label className="rest-between-controls">
        <RestTimeSelect seconds={seconds} label={`Rest after ${setName}`} onChange={onChange} />
        <span aria-hidden="true">rest</span>
      </label>
      <i aria-hidden="true" />
    </div>
  );
}
