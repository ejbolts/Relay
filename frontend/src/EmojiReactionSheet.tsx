import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EMOJI_GROUPS } from './emojiCatalog';
import {
  EMOJI_ROWS,
  emojiResultRows,
  parseRecentEmojis,
  quickEmojis,
  recentEmojisKey,
  searchEmojis,
  withRecentEmoji,
  type EmojiEntry,
} from './emojiPicker';
import { reactionChoice, reactionKey } from './friendFeedData';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import type { WorkoutReactionKind } from './types';
import { useUserSession } from './userContext';
import './emojiReactionSheet.css';

/** Emojis side by side on a phone, for laying out a short list of results. */
const RESULTS_ACROSS = 7;

function loadRecent(userId: string | null): string[] {
  if (userId === null) return [];
  try {
    return parseRecentEmojis(
      JSON.parse(window.localStorage.getItem(recentEmojisKey(userId)) ?? 'null'),
    );
  } catch {
    return [];
  }
}

function saveRecent(userId: string | null, emoji: string) {
  if (userId === null) return;
  try {
    window.localStorage.setItem(
      recentEmojisKey(userId),
      JSON.stringify(withRecentEmoji(loadRecent(userId), emoji)),
    );
  } catch {
    // The row keeps the app's own reactions if browser storage is unavailable.
  }
}

/** How much of the page's foot the on-screen keyboard covers, so the sheet can sit above it. */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const visible = viewport.offsetTop + viewport.height;
      const covered = Math.round(document.documentElement.clientHeight - visible);
      // Anything smaller is a browser bar or a pinch zoom, not a keyboard.
      setInset(covered > 120 && viewport.scale === 1 ? covered : 0);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
}

const rowsStyle = (rows: number) => ({ '--emoji-rows': rows }) as CSSProperties;

/** A mouse wheel turns sideways over a row that only scrolls sideways, until it reaches an end. */
function wheelSideways(event: WheelEvent) {
  const row = event.currentTarget as HTMLElement;
  if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  const before = row.scrollLeft;
  // Firefox can count in lines rather than pixels.
  row.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 24 : 1);
  if (row.scrollLeft !== before) event.preventDefault();
}

/**
 * Any emoji as a reaction, to a workout or a comment, laid out like a phone's own keyboard: the
 * ones used most recently on top, five rows that scroll sideways, and the categories to jump
 * between below. Search finds one by name, or takes an emoji typed from the keyboard. Choosing
 * your current reaction again, or Remove, takes it away.
 */
export default function EmojiReactionSheet({
  subject,
  yours,
  busy = false,
  error,
  onChoose,
  onClose,
}: {
  /** Whose workout or comment it is, such as "Alex’s Leg day". */
  subject: string;
  yours: WorkoutReactionKind | null;
  busy?: boolean;
  error?: string | null;
  /** The chosen reaction's saved key; `null` removes yours. */
  onChoose: (reaction: WorkoutReactionKind | null) => void;
  onClose: () => void;
}) {
  const userId = useUserSession().user?.id ?? null;
  // Read once, so the row doesn't reorder under a finger while a choice is being saved.
  const [quick] = useState(() => quickEmojis(loadRecent(userId)));
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(0);
  const keyboard = useKeyboardInset();
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sections = useRef<Array<HTMLElement | null>>([]);
  const searching = query.trim().length > 0;
  const results = searching ? searchEmojis(query) : [];
  const current = reactionChoice(yours);

  useEffect(() => {
    // React's own wheel handlers can't stop the page behind from scrolling too.
    const row = scroller.current;
    row?.addEventListener('wheel', wheelSideways, { passive: false });
    return () => row?.removeEventListener('wheel', wheelSideways);
  }, []);

  function choose(emoji: string) {
    const key = reactionKey(emoji);
    if (key === yours) return onChoose(null);
    saveRecent(userId, emoji);
    onChoose(key);
  }

  function emojiButton([emoji, name]: EmojiEntry) {
    const key = reactionKey(emoji);
    return (
      <button
        key={emoji}
        type="button"
        aria-label={name}
        title={name}
        aria-pressed={key === yours}
        disabled={busy}
        onClick={() => choose(emoji)}
      >
        {emoji}
      </button>
    );
  }

  function showGroup(index: number) {
    setGroup(index);
    const section = sections.current[index];
    const start = sections.current[0]?.offsetLeft ?? 0;
    if (section && scroller.current) scroller.current.scrollLeft = section.offsetLeft - start;
  }

  function followScroll() {
    if (searching) return;
    const left = (scroller.current?.scrollLeft ?? 0) + (sections.current[0]?.offsetLeft ?? 0) + 8;
    let index = 0;
    sections.current.forEach((section, position) => {
      if (section && section.offsetLeft <= left) index = position;
    });
    setGroup(index);
  }

  return (
    <PopupDialog
      variant="sheet"
      titleLead="React to"
      title={subject}
      className="emoji-reaction-sheet"
      style={{ '--emoji-keyboard': `${keyboard}px` } as CSSProperties}
      onClose={onClose}
      actions={
        current && (
          <button
            type="button"
            className="emoji-reaction-remove"
            disabled={busy}
            onClick={() => onChoose(null)}
          >
            <span aria-hidden="true">{current.emoji}</span> Remove reaction
          </button>
        )
      }
    >
      <div className="emoji-reaction-body" aria-busy={busy}>
        <label className="emoji-reaction-search">
          <Icon name="search" />
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Search emoji"
            placeholder="Search emoji"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                input.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          )}
        </label>
        <div className="emoji-reaction-panel">
          {!searching && (
            <section className="emoji-reaction-quick" aria-label={quick.title}>
              <h3>{quick.title}</h3>
              <div className="emoji-reaction-grid">{quick.emojis.map(emojiButton)}</div>
            </section>
          )}
          <div ref={scroller} className="emoji-reaction-scroll" onScroll={followScroll}>
            {searching ? (
              results.length ? (
                <div
                  className="emoji-reaction-grid"
                  role="group"
                  aria-label="Search results"
                  style={rowsStyle(emojiResultRows(results.length, RESULTS_ACROSS))}
                >
                  {results.map(emojiButton)}
                </div>
              ) : (
                <p className="emoji-reaction-empty" role="status">
                  No emoji found
                </p>
              )
            ) : (
              EMOJI_GROUPS.map((item, index) => (
                <section
                  key={item.name}
                  ref={(element) => {
                    sections.current[index] = element;
                  }}
                  aria-label={item.name}
                >
                  <h3>{item.name}</h3>
                  <div className="emoji-reaction-grid" style={rowsStyle(EMOJI_ROWS)}>
                    {item.emojis.map(emojiButton)}
                  </div>
                </section>
              ))
            )}
          </div>
          {!searching && (
            <div className="emoji-reaction-tabs" role="group" aria-label="Emoji categories">
              {EMOJI_GROUPS.map((item, index) => (
                <button
                  key={item.name}
                  type="button"
                  aria-label={item.name}
                  title={item.name}
                  aria-current={index === group ? 'true' : undefined}
                  onClick={() => showGroup(index)}
                >
                  {item.icon}
                </button>
              ))}
            </div>
          )}
        </div>
        {error && (
          <p className="inline-error emoji-reaction-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </PopupDialog>
  );
}
