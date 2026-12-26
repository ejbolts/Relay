import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

/** How far the list moves, in pixels, before details lying over it are put away. */
const PUT_AWAY_AFTER = 8;

/** How long after a choice, in milliseconds, a tap on the details is the second half of a double
 * tap on the list: they may have come under the finger, with their buttons. */
const DOUBLE_TAP = 500;

const tileOf = (event: { target: EventTarget }) =>
  (event.target as Element).closest('.border-tile');

/** The details' own height, however much of it fits while they lie over the list. */
function exactHeight(card: HTMLElement | null) {
  const content = card?.firstElementChild as HTMLElement | null | undefined;
  if (!content) return 0;
  // The used height, with its fraction: offsetHeight rounds, a rectangle shrinks as the popup opens.
  return parseFloat(getComputedStyle(content).height) || content.offsetHeight;
}

/** Their height on the page, a whole number of pixels (see --details-fill). */
const heightOf = (card: HTMLElement | null) => Math.ceil(exactHeight(card));

/** How far the list starts below the top of the scroll. */
const startOf = (list: HTMLElement, box: HTMLElement) =>
  list.getBoundingClientRect().top - box.getBoundingClientRect().top;

/** The scroll position last seen, the one the details were called at, and their height. */
interface Place {
  position: number;
  calledAt: number;
  height: number;
}

/** Details over the list, or out of view above it, change height without moving the list. */
function keepPlace(box: HTMLElement, card: HTMLElement | null, list: HTMLElement, place: Place) {
  const height = heightOf(card);
  const grown = height - place.height;
  place.height = height;
  box.style.setProperty('--details-height', `${height}px`);
  box.style.setProperty('--details-fill', `${height - exactHeight(card)}px`);
  box.style.setProperty('--details-room', `${box.clientHeight}px`);
  if (!grown || !(box.classList.contains('is-called') || startOf(list, box) <= 0)) return;
  // From the last position seen: a shorter page may already have cut the scroll short.
  box.scrollTop = place.position + grown;
  place.calledAt += box.scrollTop - place.position;
  place.position = box.scrollTop;
}

/**
 * The chosen border or badge above its list, in one scroll, so the list can have the whole height.
 * Choosing something further down brings the details down over the list, which stays where it is;
 * moving the list puts them away again.
 */
export function CollectionScroll({
  above,
  details,
  children,
}: {
  /** Anything that belongs over the details, such as the pinned badges. */
  above?: ReactNode;
  details: ReactNode;
  /** The list, in tiles with the class `border-tile`. */
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const place = useRef<Place>({ position: 0, calledAt: 0, height: 0 });
  const chosenAt = useRef(-Infinity);
  const [over, setOver] = useState<'called' | 'leaving' | null>(null);
  const shown = Boolean(details);

  useLayoutEffect(() => keepPlace(scroller.current!, card.current, list.current!, place.current));
  useLayoutEffect(() => {
    const box = scroller.current!;
    const content = card.current?.firstElementChild;
    if (!content || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      keepPlace(box, card.current, list.current!, place.current),
    );
    observer.observe(content);
    observer.observe(box);
    return () => observer.disconnect();
  }, [shown]);

  function choose(event: MouseEvent) {
    if (!tileOf(event)) return;
    if (card.current) card.current.scrollTop = 0;
    chosenAt.current = performance.now();
    // With the details in their own place and in view, there is nothing to bring. Positions may
    // come with a fraction.
    if (startOf(list.current!, scroller.current!) + 1 > heightOf(card.current)) return;
    place.current.position = place.current.calledAt = scroller.current!.scrollTop;
    setOver('called');
  }

  /** The details take no taps until they are at rest under a choice. */
  function guard(event: MouseEvent) {
    const moving = card.current?.getAnimations?.().length;
    if (!moving && event.timeStamp - chosenAt.current > DOUBLE_TAP) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function putAway() {
    setOver((now) => (now === 'called' ? 'leaving' : now));
  }

  return (
    <div
      ref={scroller}
      className={`border-scroll${over ? ` is-${over}` : ''}`}
      onScroll={(event) => {
        place.current.position = event.currentTarget.scrollTop;
        const moved = Math.abs(place.current.position - place.current.calledAt);
        if (over === 'called' && moved > PUT_AWAY_AFTER) putAway();
      }}
    >
      {above}
      {shown && (
        <div
          ref={card}
          className="border-details"
          onClickCapture={guard}
          onAnimationEnd={(event) => {
            if (event.target === card.current) setOver((now) => (now === 'leaving' ? null : now));
          }}
        >
          {details}
        </div>
      )}
      <div
        ref={list}
        className="border-groups"
        onClick={choose}
        // Moving on by keyboard: the next tile must not end up under the details.
        onFocus={(event: FocusEvent) => {
          if (tileOf(event)?.matches(':focus-visible')) putAway();
        }}
      >
        {children}
      </div>
    </div>
  );
}
