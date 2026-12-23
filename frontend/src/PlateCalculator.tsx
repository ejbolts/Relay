import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { motionReduced } from './motion';
import { PlatePicker } from './PlatePicker';
import { PopupDialog } from './PopupDialog';
import { RollingNumber } from './RollingNumber';
import {
  BAR_TYPES,
  loadPlates,
  plateFor,
  plateTotal,
  removePair,
  saveBar,
  savedBar,
  type BarType,
} from './plateLoading';
import { useWeightUnit } from './trainingPreferencesContext';
import type { Exercise } from './types';
import { weightInputKg, weightInputValue, type WeightUnit } from './weightUnits';
import './plateCalculator.css';

const formatNumber = (value: number) => Number(value.toFixed(2)).toLocaleString('en-GB');

/**
 * Shows the plates to load on each side for a set's weight, drawn on the bar. Plates can be
 * added or removed to build a weight, and "Use" copies the total into the set.
 */
export function PlateCalculatorDialog({
  exercise,
  barType: usualBar,
  setLabel,
  weightKg,
  onUse,
  onClose,
}: {
  exercise: Pick<Exercise, 'id' | 'name'>;
  /** The bar this exercise normally uses. */
  barType: BarType;
  /** Which set the weight is for, such as "Set 2" or "Warm-up". */
  setLabel: string;
  weightKg: number | null;
  onUse: (weightKg: number) => void;
  onClose: () => void;
}) {
  const unit = useWeightUnit();
  const [initial] = useState(() => {
    const bar = savedBar(exercise.id, usualBar, unit);
    // The weight as the set's own field shows it.
    const target = weightKg === null ? bar.weight : Number(weightInputValue(weightKg, unit));
    return { bar, target, perSide: loadPlates(target, bar.weight, unit).perSide };
  });
  const [barType, setBarType] = useState(initial.bar.type);
  const [barWeight, setBarWeight] = useState(initial.bar.weight);
  const [target, setTarget] = useState(initial.target);
  const [perSide, setPerSide] = useState(initial.perSide);
  /** The plate whose − and + bubble is open. */
  const [openPlate, setOpenPlate] = useState<number | null>(null);

  const total = plateTotal(barWeight, perSide);
  const shortPerSide = Math.max(0, Math.round(((target - total) / 2) * 100) / 100);
  const plateWeight = total - barWeight;

  function chooseBar(type: BarType) {
    const weight = BAR_TYPES[type].weight[unit];
    setBarType(type);
    setBarWeight(weight);
    setPerSide(loadPlates(target, weight, unit).perSide);
    saveBar(exercise.id, { type, weight, unit });
  }

  function buildPlates(next: number[]) {
    setPerSide(next);
    setTarget(plateTotal(barWeight, next));
  }

  const status =
    target < barWeight
      ? {
          warn: true,
          text: `${formatNumber(target)} ${unit} is lighter than the ${formatNumber(barWeight)} ${unit} bar`,
        }
      : shortPerSide > 0
        ? {
            warn: true,
            text: `${formatNumber(target)} ${unit} needs ${formatNumber(shortPerSide)} ${unit} more per side. Showing the nearest weight below.`,
          }
        : perSide.length === 0
          ? { warn: false, text: 'Just the bar' }
          : { warn: false, text: 'Loads exactly' };

  return (
    <PopupDialog
      title="Plate calculator"
      kicker={`${setLabel} · ${exercise.name}`}
      className="plate-calculator"
      // With a plate's bubble open, a tap outside the popup closes only the bubble.
      dismissOnBackdrop={openPlate === null}
      onClose={onClose}
      actions={
        <>
          <button type="button" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="popup-primary-action"
            onClick={() => {
              onUse(weightInputKg(String(total), unit, weightKg) ?? total);
              onClose();
            }}
          >
            Use {formatNumber(total)} {unit}
          </button>
        </>
      }
    >
      <div className="plate-calculator-body">
        <div className="plate-calculator-total" aria-live="polite">
          <strong>
            <RollingNumber value={formatNumber(total)} />
            <span>{unit}</span>
          </strong>
          <small>
            {formatNumber(barWeight)} {unit} bar + {formatNumber(plateWeight)} {unit} plates
          </small>
        </div>
        <p className={`plate-calculator-status ${status.warn ? 'is-warning' : ''}`} role="status">
          {status.warn ? '' : '✓ '}
          {status.text}
        </p>

        <BarbellDiagram
          barType={barType}
          perSide={perSide}
          unit={unit}
          onRemove={(weight) => buildPlates(removePair(perSide, weight))}
        />
        <p className="plate-calculator-side">
          Each side:{' '}
          <b>{perSide.length ? `${perSide.map(formatNumber).join(' + ')} ${unit}` : 'no plates'}</b>
        </p>

        <div className="plate-calculator-chips" role="group" aria-label="Bar">
          {(Object.keys(BAR_TYPES) as BarType[]).map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={barType === type}
              onClick={() => chooseBar(type)}
            >
              {BAR_TYPES[type].label}
            </button>
          ))}
        </div>

        <PlatePicker
          unit={unit}
          perSide={perSide}
          open={openPlate}
          onOpen={setOpenPlate}
          onChange={buildPlates}
        />
      </div>
    </PopupDialog>
  );
}

const WIDTH = 360;
const HEIGHT = 150;
const MIDDLE = HEIGHT / 2;
const SLEEVE_START = WIDTH / 2 - 64;
const COLLAR = 6;
const SLEEVE_END = 10;
/** How far a plate slides along the sleeve as it goes on or comes off, in drawing units. */
const SLIDE = 60;
/** How long a removed plate stays to slide off. Matches `plateCalculator.css`. */
const PLATE_LEAVE_MS = 260;

interface PlateOnBar {
  /** The weight and its place among plates of that weight, so a plate stays itself as others move. */
  key: string;
  weight: number;
  /** Distance from the collar and drawn thickness. */
  offset: number;
  thickness: number;
}

/** Where each plate sits on the sleeve, heaviest nearest the collar. */
function platesOnBar(perSide: readonly number[], unit: WeightUnit): PlateOnBar[] {
  const room = SLEEVE_START - COLLAR - SLEEVE_END - 2;
  const needed = perSide.reduce((sum, weight) => sum + plateFor(unit, weight).thickness, 0);
  // Very heavy loads are drawn thinner so they stay on the sleeve.
  const squeeze = needed > room ? room / needed : 1;
  let offset = 0;
  return perSide.map((weight, index) => {
    const thickness = plateFor(unit, weight).thickness * squeeze;
    const plate = {
      key: `${weight}-${index - perSide.indexOf(weight)}`,
      weight,
      offset,
      thickness,
    };
    offset += thickness;
    return plate;
  });
}

/** Plates just taken off, kept for a moment where they were so they can slide away. */
function usePlatesSlidingOff(perSide: readonly number[], plates: PlateOnBar[]): PlateOnBar[] {
  const [shown, setShown] = useState({ perSide, plates });
  const [leaving, setLeaving] = useState<PlateOnBar[]>([]);
  if (shown.perSide !== perSide) {
    const loaded = new Set(plates.map((plate) => plate.key));
    setShown({ perSide, plates });
    setLeaving([...leaving, ...shown.plates].filter((plate) => !loaded.has(plate.key)));
  }
  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = window.setTimeout(() => setLeaving([]), PLATE_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  return leaving;
}

/** The bar dips as weight goes on and lifts as it comes off. */
function useBarBounce(perSide: readonly number[]) {
  const bar = useRef<SVGSVGElement>(null);
  const weight = perSide.reduce((sum, plate) => sum + plate, 0);
  const before = useRef(weight);
  useEffect(() => {
    const change = weight - before.current;
    before.current = weight;
    if (change === 0 || motionReduced() || typeof bar.current?.animate !== 'function') return;
    bar.current.animate(
      [
        { transform: 'none' },
        { transform: `translateY(${change > 0 ? 4 : -3}px)` },
        { transform: 'none' },
      ],
      { duration: 340, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, [weight]);
  return bar;
}

/** The bar with each side's plates, heaviest nearest the collar. */
export function BarbellDiagram({
  barType,
  perSide,
  unit,
  onRemove,
}: {
  barType: BarType;
  perSide: readonly number[];
  unit: WeightUnit;
  onRemove?: (weight: number) => void;
}) {
  const loaded = platesOnBar(perSide, unit);
  const leaving = usePlatesSlidingOff(perSide, loaded);
  const [firstShown] = useState(perSide);
  const bar = useBarBounce(perSide);
  // One steady order, so no plate is moved in the page while it slides.
  const drawn = [
    ...loaded.map((plate) => ({ ...plate, leaving: false })),
    ...leaving.map((plate) => ({ ...plate, leaving: true })),
  ].sort(
    (left, right) =>
      right.weight - left.weight || left.key.localeCompare(right.key, 'en', { numeric: true }),
  );
  const description = perSide.length
    ? `${BAR_TYPES[barType].label} with ${perSide.map(formatNumber).join(', ')} ${unit} on each side`
    : `Empty ${BAR_TYPES[barType].label.toLowerCase()}`;

  return (
    <div className="plate-calculator-bar">
      <svg ref={bar} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={description}>
        <BarFrame barType={barType} />
        {([-1, 1] as const).map((side) => {
          const inner = side < 0 ? SLEEVE_START : WIDTH - SLEEVE_START;
          return (
            <g key={side}>
              <rect
                className="plate-calculator-collar"
                x={side < 0 ? inner - COLLAR : inner}
                y={MIDDLE - 13}
                width={COLLAR}
                height={26}
                rx={1.5}
              />
              <rect
                className="plate-calculator-sleeve"
                x={side < 0 ? SLEEVE_END : inner + COLLAR}
                y={MIDDLE - 7}
                width={SLEEVE_START - COLLAR - SLEEVE_END}
                height={14}
                rx={4}
              />
              {drawn.map(({ key, ...plate }) => (
                <DrawnPlate
                  key={key}
                  {...plate}
                  side={side}
                  collarEdge={inner + side * COLLAR}
                  unit={unit}
                  slidesOn={perSide !== firstShown}
                  onRemove={onRemove && (() => onRemove(plate.weight))}
                />
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DrawnPlate({
  weight,
  offset,
  thickness,
  leaving,
  side,
  collarEdge,
  unit,
  slidesOn,
  onRemove,
}: Omit<PlateOnBar, 'key'> & {
  leaving: boolean;
  side: -1 | 1;
  collarEdge: number;
  unit: WeightUnit;
  /** Added while the calculator is open, rather than already loaded when it opened. */
  slidesOn: boolean;
  onRemove?: () => void;
}) {
  const [entrance] = useState(slidesOn ? 'is-new' : '');
  const plate = plateFor(unit, weight);
  const label = formatNumber(weight);
  const x = side < 0 ? collarEdge - offset - thickness : collarEdge + offset;

  function removeOnKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onRemove?.();
  }

  return (
    <g
      className={`plate-calculator-plate ${leaving ? 'is-leaving' : entrance}`}
      style={{ transform: `translateX(${x}px)`, '--slide': `${side * SLIDE}px` } as CSSProperties}
      {...(onRemove &&
        !leaving && {
          role: 'button',
          tabIndex: side < 0 ? 0 : -1,
          'aria-label': `Remove a pair of ${label} ${unit} plates from the bar`,
          onClick: onRemove,
          onKeyDown: removeOnKey,
        })}
      aria-hidden={leaving || undefined}
    >
      <g>
        <rect
          x={0.5}
          y={MIDDLE - plate.height / 2}
          width={Math.max(1, thickness - 1)}
          height={plate.height}
          rx={2.5}
          fill={plate.colour}
          stroke={weight === 2.5 && unit === 'kg' ? 'rgb(255 255 255 / 45%)' : 'rgb(0 0 0 / 35%)'}
        />
        {thickness >= 10 && (
          <text
            x={thickness / 2}
            y={MIDDLE}
            fill={plate.ink}
            transform={`rotate(-90 ${thickness / 2} ${MIDDLE})`}
          >
            {label}
          </text>
        )}
      </g>
    </g>
  );
}

/** The part between the collars: straight, EZ-curved or a trap bar's hexagon frame. */
function BarFrame({ barType }: { barType: BarType }) {
  const left = SLEEVE_START;
  const right = WIDTH - SLEEVE_START;
  const centre = WIDTH / 2;
  if (barType === 'trap') {
    return (
      <g className="plate-calculator-frame">
        <path
          d={`M${left} ${MIDDLE}H${centre - 58}L${centre - 34} ${MIDDLE - 40}H${centre + 34}L${centre + 58} ${MIDDLE}H${right}M${centre - 58} ${MIDDLE}L${centre - 34} ${MIDDLE + 40}H${centre + 34}L${centre + 58} ${MIDDLE}`}
        />
        <path
          className="plate-calculator-handles"
          d={`M${centre - 26} ${MIDDLE - 18}V${MIDDLE + 18}M${centre + 26} ${MIDDLE - 18}V${MIDDLE + 18}`}
        />
      </g>
    );
  }
  if (barType === 'ez') {
    const bend = 9;
    return (
      <g className="plate-calculator-frame">
        <path
          d={`M${left} ${MIDDLE}H${centre - 46}L${centre - 36} ${MIDDLE - bend}L${centre - 22} ${MIDDLE + bend}L${centre - 10} ${MIDDLE}H${centre + 10}L${centre + 22} ${MIDDLE + bend}L${centre + 36} ${MIDDLE - bend}L${centre + 46} ${MIDDLE}H${right}`}
        />
      </g>
    );
  }
  return (
    <g className="plate-calculator-frame">
      <path d={`M${left} ${MIDDLE}H${right}`} />
      <path className="plate-calculator-knurl" d={`M${left + 14} ${MIDDLE}H${right - 14}`} />
    </g>
  );
}
