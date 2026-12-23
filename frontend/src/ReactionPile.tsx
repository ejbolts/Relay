import { useEffect, useState, type CSSProperties } from 'react';
import {
  drawnReactionPile,
  reactionsLeaving,
  type PiledReaction,
  type ReactionChoice,
} from './friendFeedData';
import './reactionPile.css';

/** How long an emoji that left the pile stays to lift away. Matches `reactionPile.css`. */
const LEAVE_MS = 200;

/**
 * Reactions tucked behind one another in a row, the first in front. One that joins drops in and
 * the rest slide along; one that leaves lifts away. Decorative: the buttons over it say what it
 * shows.
 */
export function ReactionPile({
  reactions,
  dropIn = false,
}: {
  reactions: readonly ReactionChoice[];
  /** Whether the pile itself has just appeared, so its first emoji drops in too. */
  dropIn?: boolean;
}) {
  const key = reactions.map((item) => item.kind).join(' ');
  const [shown, setShown] = useState({ key, reactions });
  /** The emojis here since the pile opened, which only ever slide. Any other has dropped in. */
  const [settled, setSettled] = useState(dropIn ? [] : reactions.map((item) => item.kind));
  const [leaving, setLeaving] = useState<PiledReaction[]>([]);
  if (shown.key !== key) {
    setShown({ key, reactions });
    setSettled(settled.filter((kind) => reactions.some((item) => item.kind === kind)));
    setLeaving(reactionsLeaving(shown.reactions, reactions, leaving));
  }
  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = window.setTimeout(() => setLeaving([]), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  return (
    <span
      className="reaction-pile"
      style={{ '--behind': Math.max(0, reactions.length - 1) } as CSSProperties}
      aria-hidden="true"
    >
      {drawnReactionPile(reactions, leaving).map((item) => (
        <span
          key={item.kind}
          className={
            item.leaving ? 'is-leaving' : settled.includes(item.kind) ? undefined : 'is-joining'
          }
          style={{ '--place': item.place, zIndex: 9 - item.place } as CSSProperties}
        >
          {item.emoji}
        </span>
      ))}
    </span>
  );
}
