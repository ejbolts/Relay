import { useRef } from 'react';
import { useCopyAccountId } from './useCopyAccountId';

/** A stable account identifier that someone else can paste into people search. */
export function ProfileAccountId({ accountId }: { accountId: string }) {
  const value = useRef<HTMLElement>(null);
  const copy = useCopyAccountId();
  return (
    <div className="profile-account-id">
      <span className="profile-account-id-label">Account UUID</span>
      <div className="profile-account-id-row">
        <code ref={value}>{accountId}</code>
        <button
          type="button"
          className="pulse-button link small"
          onClick={() => void copy(accountId, value.current)}
        >
          Copy UUID
        </button>
      </div>
    </div>
  );
}
