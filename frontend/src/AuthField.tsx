import type { ReactNode } from 'react';

export function Spinner() {
  return <span className="auth-spinner" aria-hidden="true" />;
}

export function AuthField({
  id,
  label,
  error,
  hint,
  labelAction,
  children,
  footer,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  /** Sits at the end of the label row, such as Forgot password. */
  labelAction?: ReactNode;
  children: ReactNode;
  /** Follows the hint or error, such as a way to fix it. */
  footer?: ReactNode;
}) {
  return (
    <div className="auth-field">
      {labelAction ? (
        <div className="auth-label-row">
          <label htmlFor={id}>{label}</label>
          {labelAction}
        </div>
      ) : (
        <label htmlFor={id}>{label}</label>
      )}
      {children}
      {hint && !error && (
        <small id={`${id}-hint`} className="auth-hint">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className="auth-field-error">
          {error}
        </small>
      )}
      {footer}
    </div>
  );
}
