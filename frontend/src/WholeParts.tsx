import { Fragment } from 'react';

/**
 * A line of facts joined with " · ", such as "Week 9 · since 24 Oct". When it needs a second line
 * it breaks after a dot, never inside a date or between a number and its unit.
 */
export function WholeParts({ text }: { text: string }) {
  const parts = text.split(' · ');
  return parts.map((part, index) => (
    <Fragment key={index}>
      <span className="whole-part">
        {part}
        {index < parts.length - 1 && <span className="whole-part-dot"> ·</span>}
      </span>
      {index < parts.length - 1 && ' '}
    </Fragment>
  ));
}
