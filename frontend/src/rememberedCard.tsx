import {
  isValidElement,
  memo,
  useInsertionEffect,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import { localDate } from './utils';

/** How far into values to look; anything deeper counts as a change. */
const MAX_DEPTH = 8;

type Props = Record<string, unknown>;
type Handler = (...args: unknown[]) => unknown;

const isHandler = (name: string, value: unknown): value is Handler =>
  /^on[A-Z]/.test(name) && typeof value === 'function';

function isPlainObject(value: unknown): value is Props {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

function sameFields(before: Props, next: Props, depth: number): boolean {
  const names = Object.keys(next);
  return (
    names.length === Object.keys(before).length &&
    names.every((name) => name in before && sameValue(before[name], next[name], depth))
  );
}

/** Whether both show the same. When in doubt it says no: drawing once too often is harmless. */
function sameValue(before: unknown, next: unknown, depth: number): boolean {
  if (Object.is(before, next)) return true;
  if (depth === 0) return false;
  if (isValidElement<Props>(before) || isValidElement<Props>(next)) {
    return (
      isValidElement<Props>(before) &&
      isValidElement<Props>(next) &&
      before.type === next.type &&
      before.key === next.key &&
      sameFields(before.props, next.props, depth - 1)
    );
  }
  if (Array.isArray(before) && Array.isArray(next)) {
    return (
      before.length === next.length &&
      before.every((item, index) => sameValue(item, next[index], depth - 1))
    );
  }
  if (before instanceof Map && next instanceof Map) {
    return (
      before.size === next.size &&
      [...next].every(
        ([key, item]) => before.has(key) && sameValue(before.get(key), item, depth - 1),
      )
    );
  }
  return isPlainObject(before) && isPlainObject(next) && sameFields(before, next, depth - 1);
}

/**
 * A card that is drawn again only when something it shows has changed, so that ticking a set
 * draws one exercise instead of all of them.
 *
 * It needs no list of what the card shows: every prop is compared, also one that is added later.
 * Handlers (`onSomething`) are the exception. The logger makes new ones on every draw, so the card
 * keeps one of each that always calls the latest. The card may also use today's date.
 */
export function remembered<P extends object>(Card: ComponentType<P>): ComponentType<P> {
  const Kept = memo(
    function Kept({ shown }: { shown: Props; today: string }) {
      return <Card {...(shown as P)} />;
    },
    (before, next) =>
      before.today === next.today && sameFields(before.shown, next.shown, MAX_DEPTH),
  );

  return function Remembered(props: P) {
    const latest = useRef(props as Props);
    // Before any layout effect of the card, so that those call the latest handler too.
    useInsertionEffect(() => {
      latest.current = props as Props;
    });
    const [handlers] = useState(() => new Map<string, Handler>());
    const shown: Props = {};
    for (const [name, value] of Object.entries(props)) {
      if (!isHandler(name, value)) {
        shown[name] = value;
        continue;
      }
      let handler = handlers.get(name);
      if (!handler) {
        handler = (...args) => (latest.current[name] as Handler | undefined)?.(...args);
        handlers.set(name, handler);
      }
      shown[name] = handler;
    }
    return <Kept shown={shown} today={localDate()} />;
  };
}
