import type { KeyboardEvent } from 'react';

export function describedBy(id: string, error?: string, hint?: string): string | undefined {
  if (error) return `${id}-error`;
  return hint ? `${id}-hint` : undefined;
}

/** Return in a field moves on to the next empty required field instead of submitting. */
export function advanceOnEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  const fields = [...event.currentTarget.elements].filter(
    (element): element is HTMLInputElement => element instanceof HTMLInputElement,
  );
  const index = fields.indexOf(event.target as HTMLInputElement);
  if (index < 0) return;
  const next = fields.slice(index + 1).find((field) => field.required && !field.value);
  if (!next) return;
  event.preventDefault();
  next.focus();
}
