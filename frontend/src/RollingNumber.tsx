import type { CSSProperties } from 'react';
import './rollingNumber.css';

/** Whole-number places always kept, so a digit that comes or goes can widen or narrow smoothly. */
const PLACES = 4;

/** A number whose digits roll to their new value. Screen readers get the plain number. */
export function RollingNumber({ value }: { value: string }) {
  const [whole, fraction] = value.replaceAll(',', '').split('.');
  const places = Math.max(PLACES, whole.length);
  return (
    <span className="rolling-number">
      <span className="sr-only">{value}</span>
      <span className="rolling-number-digits" aria-hidden="true">
        {Array.from({ length: places }, (_, index) => {
          // Counted from the units, so 95 to 135 rolls the 9 to a 3 and brings in the 1.
          const place = places - index;
          const digit = whole.at(-place);
          return (
            <span
              key={place}
              className={`rolling-digit ${digit === undefined ? 'is-unused' : ''}`}
              style={{ '--digit': Number(digit ?? 0), '--place': place } as CSSProperties}
            />
          );
        })}
      </span>
      {/* Drawn from an attribute, so the number is in the page's text only once. */}
      {fraction && (
        <span className="rolling-number-fraction" aria-hidden="true" data-fraction={fraction} />
      )}
    </span>
  );
}
