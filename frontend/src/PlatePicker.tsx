import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useBackLayer } from './overlayBack';
import { PLATES, addPair, pairsLoaded, removePair, type Plate } from './plateLoading';
import type { WeightUnit } from './weightUnits';

/**
 * The row of plates. Tapping one opens a bubble above it with − and + for a pair of that plate;
 * tapping the plate again, or anywhere else, closes it.
 */
export function PlatePicker({
  unit,
  perSide,
  open,
  onOpen,
  onChange,
}: {
  unit: WeightUnit;
  perSide: readonly number[];
  /** The plate whose bubble is open. */
  open: number | null;
  onOpen: (weight: number | null) => void;
  onChange: (perSide: number[]) => void;
}) {
  const plates = PLATES[unit];
  const bubbleId = useId();
  const root = useRef<HTMLDivElement>(null);
  // The bubble keeps its last plate while it closes, and glides only between two open plates.
  const [bubble, setBubble] = useState({ open, weight: open ?? plates[0].weight, from: '' });
  if (bubble.open !== open) {
    const glides = bubble.open !== null && open !== null;
    setBubble({
      open,
      weight: open ?? bubble.weight,
      from: !glides ? '' : open < bubble.weight ? 'from-right' : 'from-left',
    });
  }

  useEffect(() => {
    if (open === null) return;
    const outside = (event: Event) => {
      const target = event.target;
      if (!root.current || !(target instanceof Element)) return;
      const own = target.closest('.plate-bubble, .plate-calculator-plates button');
      if (own && root.current.contains(own)) return;
      // Safari focuses the popup around a tapped button rather than the button itself.
      if (event.type === 'focusin' && target.contains(root.current)) return;
      onOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onOpen(null);
      root.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, onOpen]);
  useBackLayer(open !== null, () => onOpen(null), root);

  const name = `${bubble.weight} ${unit} plates`;
  const count = pairsLoaded(perSide, bubble.weight);
  return (
    <div
      ref={root}
      className={`plate-picker ${open === null ? '' : 'is-open'}`}
      style={
        {
          '--plate': plates.findIndex((plate) => plate.weight === bubble.weight),
          '--plates': plates.length,
        } as CSSProperties
      }
    >
      <p className="plate-calculator-hint">Tap a plate to add or remove it.</p>
      <div className="plate-calculator-plates" role="group" aria-label="Plates">
        {plates.map((plate) => (
          <PlateButton
            key={plate.weight}
            plate={plate}
            unit={unit}
            count={pairsLoaded(perSide, plate.weight)}
            open={open === plate.weight}
            bubbleId={bubbleId}
            onClick={() => onOpen(open === plate.weight ? null : plate.weight)}
          />
        ))}
      </div>
      <div className={`plate-bubble-track ${bubble.from && 'is-gliding'}`}>
        <div className="plate-bubble" id={bubbleId} role="group" aria-label={name}>
          <button
            type="button"
            aria-label={`Remove a pair of ${name}`}
            disabled={count === 0}
            onClick={() => onChange(removePair(perSide, bubble.weight))}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <path d="M3 9h12" />
            </svg>
          </button>
          <span aria-live="polite">
            <BubbleCount key={bubble.weight} count={count} from={bubble.from} />
            <small>each side</small>
          </span>
          <button
            type="button"
            className="plate-bubble-add"
            aria-label={`Add a pair of ${name}`}
            onClick={() => onChange(addPair(perSide, bubble.weight))}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <path d="M9 3v12M3 9h12" />
            </svg>
          </button>
          <i aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

/** Counts changes to a number, and says which way the last one went. */
function useCountChange(count: number) {
  const [last, setLast] = useState({ count, changes: 0, direction: '' });
  if (last.count !== count) {
    setLast({
      count,
      changes: last.changes + 1,
      direction: count > last.count ? 'is-more' : 'is-fewer',
    });
  }
  return last;
}

function BubbleCount({ count, from }: { count: number; from: string }) {
  const { changes, direction } = useCountChange(count);
  // A new key restarts the entrance, however quickly the taps come.
  return (
    <b key={changes} className={direction || from}>
      {count}
    </b>
  );
}

function PlateButton({
  plate,
  unit,
  count,
  open,
  bubbleId,
  onClick,
}: {
  plate: Plate;
  unit: WeightUnit;
  count: number;
  open: boolean;
  bubbleId: string;
  onClick: () => void;
}) {
  const { changes, direction } = useCountChange(count);
  return (
    <button
      type="button"
      aria-label={`${plate.weight} ${unit} plates, ${count || 'none'} on each side`}
      aria-expanded={open}
      aria-controls={bubbleId}
      onClick={onClick}
    >
      <span
        key={changes}
        className={`plate-calculator-disc ${direction}`}
        style={{ background: plate.colour }}
      />
      <b>{plate.weight}</b>
      {/* The bubble shows the count while it is open. */}
      <span className={`plate-calculator-count ${count > 0 && !open ? '' : 'is-hidden'}`}>
        ×{Math.max(count, 1)}
      </span>
    </button>
  );
}
