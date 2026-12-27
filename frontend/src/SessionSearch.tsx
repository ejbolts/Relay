import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import { api, isConnectionFailure } from './api';
import type { HistoryWorkoutCard } from './HistoryWorkoutCard';
import { loadedDays, withRestOfDays } from './historyWindow';
import { Icon } from './Icon';
import { LIST_PAGE_SIZE } from './pagination';
import { PaginationControls } from './PaginationControls';
import { PopupDialog } from './PopupDialog';
import {
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LETTERS,
  notePiece,
  searchCount,
  searchLoadedSessions,
  searchWords,
  wordRanges,
  type SessionSearchMatch,
  type SessionSearchResult,
} from './workoutSearch';
import {
  addDays,
  groupWorkoutsByWeek,
  shortDate,
  weekGroupLabel,
  weekGroupSummary,
  weekStartFor,
  workoutDisplayName,
} from './trainingSummary';
import { useWeightUnit } from './trainingPreferencesContext';
import type { Exercise, TrackedWorkout, WorkoutTypeColors } from './types';
import type { SessionSearchRequest, SessionSearchView } from './useSessionSearch';
import { formatMinutesDuration } from './utils';
import { mixedWorkoutName } from './workoutCategory';
import { effectiveWorkoutType } from './workoutTypes';
import { useWorkoutTypes } from './workoutTypesContext';
import './sessionSearch.css';

/** How long typing rests before the server is asked. */
const TYPING_PAUSE_MS = 400;
/** How long an answer may take before the sessions saved here are searched instead. */
const ANSWER_TIMEOUT_MS = 15_000;
/** Without a connection, how long until the server is quietly asked again. */
const OFFLINE_RETRY_MS = 10_000;
/** The places listed under a result; the rest are counted. */
const MATCHES_SHOWN = 3;

type FoundCard = Pick<
  ComponentProps<typeof HistoryWorkoutCard>,
  'open' | 'summaryRef' | 'targetExerciseId' | 'targetMovementId' | 'targetExerciseRef' | 'onToggle'
>;

const sameWords = (first: string, second: string) =>
  searchWords(first).join(' ') === searchWords(second).join(' ');
const dateWithYear = (date: string) => `${shortDate(date)} ${date.slice(0, 4)}`;

function Marked({ text, words }: { text: string; words: string[] }) {
  let at = 0;
  return (
    <>
      {wordRanges(text, words).map(([start, end]) => {
        const before = text.slice(at, start);
        at = end;
        return (
          <Fragment key={start}>
            {before}
            <mark>{text.slice(start, end)}</mark>
          </Fragment>
        );
      })}
      {text.slice(at)}
    </>
  );
}

function MatchLine({ match, words }: { match: SessionSearchMatch; words: string[] }) {
  return (
    <span className="session-search-match">
      {match.exercise_name && <Marked text={match.exercise_name} words={words} />}
      {match.other_name && !match.note && (
        <>
          {' (also '}
          <Marked text={match.other_name} words={words} />)
        </>
      )}
      {match.note && (
        <>
          {match.exercise_name ? ': ' : ''}
          <q>
            <Marked text={notePiece(match.note, words)} words={words} />
          </q>
        </>
      )}
    </span>
  );
}

/**
 * Asks again by itself after a try without a connection, now and then and when the device is
 * online. Each such try is a new `failed`, so the next one waits its turn after it.
 */
function useOfflineRetry(failed: object | null, setRetries: Dispatch<SetStateAction<number>>) {
  useEffect(() => {
    if (!failed) return;
    const retry = () => setRetries((current) => current + 1);
    const pause = window.setTimeout(retry, OFFLINE_RETRY_MS);
    window.addEventListener('online', retry);
    return () => {
      window.clearTimeout(pause);
      window.removeEventListener('online', retry);
    };
  }, [failed, setRetries]);
}

/** Finds a past session by its name, an exercise or a word in its notes, over the session list. */
export function SessionSearch({
  view,
  onChange,
  workouts,
  exercises,
  loadedFrom,
  deletingWorkoutId,
  categoryColors,
  weekStartDay,
  today,
  renderCard,
  returnFocus,
  onClose,
}: {
  /** What it opens with: nothing yet, or the search that a result was opened from. */
  view: SessionSearchView;
  onChange: (view: SessionSearchView) => void;
  workouts: TrackedWorkout[];
  exercises: Exercise[];
  /** The first day whose sessions are all loaded here; null when every session is. */
  loadedFrom: string | null;
  /** The session that goes once its Undo has passed. */
  deletingWorkoutId: string | null;
  categoryColors: WorkoutTypeColors;
  weekStartDay: number;
  today: string;
  /** The session list's own card. */
  renderCard: (workout: TrackedWorkout, found: FoundCard) => ReactNode;
  /** The button that opens it, also when it came back from another screen. */
  returnFocus?: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const { types } = useWorkoutTypes();
  const [query, setQuery] = useState(view.query);
  const [asked, setAsked] = useState<SessionSearchRequest>(
    view.outcome?.asked ?? { query: view.query, page: 1 },
  );
  const [outcome, setOutcome] = useState(view.outcome);
  const [found, setFound] = useState(view.found);
  const scroll = useRef(view.scroll);
  const field = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** The session deleted from here, and the words that found it. */
  const [deleted, setDeleted] = useState<{ id: string; query: string } | null>(null);
  if (found && found.id === deletingWorkoutId) {
    setFound(null);
    setDeleted({ id: found.id, query: asked.query });
  }

  useEffect(() => {
    onChange({ query, outcome, found, scroll: scroll.current });
  }, [found, onChange, outcome, query]);

  useEffect(() => {
    if (sameWords(query, asked.query)) return;
    const pause = window.setTimeout(() => setAsked({ query, page: 1 }), TYPING_PAUSE_MS);
    return () => window.clearTimeout(pause);
  }, [asked, query]);

  const [retries, setRetries] = useState(0);
  // Asks again after an edit or a delete, which replace the workouts list.
  useEffect(() => {
    if (!searchWords(asked.query).length) return;
    let wanted = true;
    const request = new AbortController();
    const timeout = window.setTimeout(() => request.abort(), ANSWER_TIMEOUT_MS);
    api
      .searchWorkouts(asked.query, asked.page, request.signal)
      .then((answer) => {
        // An answer to older words, or to a search that was closed, is dropped.
        if (!wanted) return;
        const pages = Math.max(1, Math.ceil(answer.total / answer.page_size));
        if (asked.page > pages) setAsked({ query: asked.query, page: pages });
        else setOutcome({ asked, answer });
      })
      .catch((reason: unknown) => {
        if (!wanted) return;
        setOutcome((current) =>
          current?.asked === asked && current.answer
            ? current
            : isConnectionFailure(reason)
              ? { asked, offline: true }
              : {
                  asked,
                  error: reason instanceof Error ? reason.message : 'Could not search.',
                },
        );
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      wanted = false;
      window.clearTimeout(timeout);
      request.abort();
    };
  }, [asked, workouts, retries]);

  const tryAgain = () => setAsked(({ page }) => ({ query, page }));
  const offline = outcome?.offline ?? false;
  useOfflineRetry(offline ? outcome : null, setRetries);

  // Back from a session: the results are where they were.
  const lastFound = useRef(found);
  useLayoutEffect(() => {
    const id = found ? null : lastFound.current?.id;
    lastFound.current = found;
    const dialog = content.current?.closest('dialog');
    if (!id || !dialog) return;
    dialog.scrollTo?.({ top: scroll.current, behavior: 'instant' });
    // A deleted session has no result to go back to.
    const result = [...dialog.querySelectorAll<HTMLElement>('[data-session]')].find(
      (item) => item.dataset.session === id,
    );
    (result ?? dialog).focus({ preventScroll: true });
  }, [found]);

  const typedWords = searchWords(query);
  const searching =
    typedWords.length > 0 && !(outcome?.asked === asked && sameWords(query, asked.query));
  const words = useMemo(() => searchWords(outcome?.asked.query ?? ''), [outcome]);
  const saved = useMemo(
    () => (offline ? searchLoadedSessions(workouts, words) : []),
    [offline, words, workouts],
  );
  const pageSize = outcome?.answer?.page_size ?? LIST_PAGE_SIZE;
  const askedPage = outcome?.asked.page ?? 1;
  const page = offline
    ? Math.min(askedPage, Math.max(1, Math.ceil(saved.length / pageSize)))
    : askedPage;
  const onPage = offline
    ? saved.slice((page - 1) * pageSize, page * pageSize)
    : (outcome?.answer?.results ?? []);
  const results = onPage.filter((result) => result.id !== deletingWorkoutId);
  // The server still counts a deleted session, on every page, until its Undo has passed.
  const uncounted =
    results.length < onPage.length ||
    (!offline &&
      deleted !== null &&
      deleted.id === deletingWorkoutId &&
      sameWords(deleted.query, outcome?.asked.query ?? ''));
  const total = (offline ? saved.length : (outcome?.answer?.total ?? 0)) - (uncounted ? 1 : 0);
  // The page before takes the place of one whose only session was deleted.
  if (page > 1 && onPage.length > 0 && !results.length && outcome?.asked === asked)
    setAsked({ query: asked.query, page: page - 1 });

  const sessionName = (result: SessionSearchResult) =>
    mixedWorkoutName(
      workoutDisplayName({
        name: result.name,
        category: result.category,
        workout_type: types.find((type) => type.id === result.workout_type_id),
      }),
      result.exercise_ids.flatMap((id) => exercises.find((exercise) => exercise.id === id) ?? []),
    );

  function status(): string {
    if (!typedWords.length)
      return query.trim() ? `Type at least ${MIN_SEARCH_LETTERS} letters.` : '';
    if (searching) return 'Searching…';
    if (outcome?.error) return outcome.error;
    const count = total ? searchCount(total) : `No sessions match “${asked.query.trim()}”.`;
    if (!offline) return count;
    const scope = loadedFrom
      ? `sessions saved on this device since ${dateWithYear(loadedFrom)}`
      : 'sessions saved on this device';
    return `Search needs a connection. Only ${scope} were searched: ${total ? total.toLocaleString('en-GB') : 'none'} found.`;
  }

  return (
    <PopupDialog
      variant="screen"
      className="session-search"
      title={found ? sessionName(found) : 'Search sessions'}
      onBack={found ? () => setFound(null) : undefined}
      returnFocus={returnFocus}
      onClose={onClose}
    >
      {found && (
        <FoundSession
          key={found.id}
          found={found}
          workouts={workouts}
          loadedFrom={loadedFrom}
          deletingWorkoutId={deletingWorkoutId}
          weekStartDay={weekStartDay}
          today={today}
          renderCard={renderCard}
        />
      )}
      <div ref={content} className="session-search-content" hidden={found !== null}>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (!sameWords(query, asked.query)) setAsked({ query, page: 1 });
            // The keyboard makes room for the results.
            field.current?.blur();
          }}
        >
          <label className="session-search-field">
            <Icon name="search" />
            <input
              ref={field}
              type="search"
              autoFocus={!view.query}
              autoComplete="off"
              enterKeyHint="search"
              maxLength={MAX_SEARCH_LENGTH}
              aria-label="Search sessions, exercises and notes"
              placeholder="Session, exercise or note"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  field.current?.focus();
                }}
              >
                <Icon name="close" />
              </button>
            )}
          </label>
        </form>
        <p className="session-search-status" role="status">
          {status()}
        </p>
        {!query.trim() && (
          <p className="session-search-hint">
            Find a past session by its name, an exercise or a word in your notes.
          </p>
        )}
        {typedWords.length > 0 && !searching && (offline || outcome?.error) && (
          <button type="button" className="pulse-button secondary" onClick={tryAgain}>
            Try again
          </button>
        )}
        {typedWords.length > 0 && results.length > 0 && (
          <div
            ref={list}
            className="history-screen session-search-results"
            aria-busy={searching || undefined}
          >
            <ul className="history-week-list" aria-label="Sessions found">
              {results.map((result) => (
                <li key={result.id}>
                  <button
                    type="button"
                    className="history-card-summary"
                    data-session={result.id}
                    onClick={(event) => {
                      scroll.current = event.currentTarget.closest('dialog')?.scrollTop ?? 0;
                      setFound(result);
                    }}
                  >
                    <i
                      style={{
                        background: result.workout_type_id
                          ? effectiveWorkoutType(result, types).color
                          : categoryColors[result.category],
                      }}
                      aria-hidden="true"
                    />
                    <span className="history-card-copy">
                      <strong>
                        <Marked text={sessionName(result)} words={words} />
                        {result.is_sample && <em className="sample-tag">Sample</em>}
                      </strong>
                      <small>
                        {[
                          dateWithYear(result.workout_date),
                          result.duration_minutes
                            ? formatMinutesDuration(result.duration_minutes)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                      {result.matches.slice(0, MATCHES_SHOWN).map((match) => (
                        <MatchLine
                          key={match.movement_id ?? 'session'}
                          match={match}
                          words={words}
                        />
                      ))}
                      {result.matches.length > MATCHES_SHOWN && (
                        <span className="session-search-match">
                          and {result.matches.length - MATCHES_SHOWN} more
                        </span>
                      )}
                    </span>
                    <span className="history-card-chevron" aria-hidden="true">
                      <Icon name="chevron-right" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <PaginationControls
              currentPage={page}
              totalPages={Math.ceil(total / pageSize)}
              onPageChange={(next) => {
                const turned = { query: asked.query, page: next };
                setAsked(turned);
                // The saved sessions' pages are here already.
                if (offline) setOutcome({ asked: turned, offline });
              }}
              label="search results"
              busy={searching}
              scrollTarget={list}
            />
          </div>
        )}
      </div>
    </PopupDialog>
  );
}

/** A found session in its week of the session list, open at the exercise that was found. */
function FoundSession({
  found,
  workouts,
  loadedFrom,
  deletingWorkoutId,
  weekStartDay,
  today,
  renderCard,
}: {
  found: SessionSearchResult;
  workouts: TrackedWorkout[];
  loadedFrom: string | null;
  deletingWorkoutId: string | null;
  weekStartDay: number;
  today: string;
  renderCard: (workout: TrackedWorkout, found: FoundCard) => ReactNode;
}) {
  const weightUnit = useWeightUnit();
  const start = weekStartFor(found.workout_date, weekStartDay);
  const end = addDays(start, 6);
  const loaded = loadedDays(workouts, start, end, loadedFrom);
  // A session that is here opens at once. The week around it can still miss its first days.
  const here = loaded.workouts.some((workout) => workout.id === found.id);
  const complete = here && loaded.whole;
  const [read, setRead] = useState<{
    workouts?: TrackedWorkout[];
    offline?: boolean;
    error?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (complete) return;
    let wanted = true;
    api
      .listOlderHistory(start, end)
      .then((week) => {
        if (wanted) setRead({ workouts: week.workouts });
      })
      .catch((reason: unknown) => {
        if (!wanted) return;
        setRead((current) =>
          current?.workouts
            ? current
            : isConnectionFailure(reason)
              ? { offline: true }
              : {
                  error: reason instanceof Error ? reason.message : 'Could not load this session.',
                },
        );
      });
    return () => {
      wanted = false;
    };
  }, [attempt, complete, end, start, workouts]);
  useOfflineRetry(read?.offline ? read : null, setAttempt);

  const partial = here && !complete && !read?.workouts;
  const week = (
    complete || partial
      ? loaded.workouts
      : read?.workouts && withRestOfDays(loaded.workouts, read.workouts)
  )?.filter((workout) => workout.id !== deletingWorkoutId);
  const [openId, setOpenId] = useState<string | null>(found.id);
  // Words in the session's own notes show at its top; otherwise at the first exercise with them.
  const [target, setTarget] = useState(found.matches[0]?.movement_id ?? null);
  const summary = useRef<HTMLButtonElement>(null);
  const exercise = useRef<HTMLDivElement>(null);
  const revealed = useRef(false);
  const ready = week !== undefined;
  useEffect(() => {
    const place = exercise.current ?? summary.current;
    if (!ready || revealed.current || !place) return;
    // Two frames, so the dialog has opened and the card has its height.
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        revealed.current = true;
        place.focus({ preventScroll: true });
        place.scrollIntoView({
          behavior: 'instant',
          block: place === exercise.current ? 'center' : 'start',
        });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [ready]);

  const reading = (loading: string, offline: string, error?: string) => (
    <>
      <p className="session-search-status" role="status">
        {read?.offline ? offline : (error ?? loading)}
      </p>
      {read && (
        <button
          type="button"
          className="pulse-button secondary"
          onClick={() => {
            setRead(null);
            setAttempt((current) => current + 1);
          }}
        >
          Try again
        </button>
      )}
    </>
  );
  if (!week)
    return (
      <div className="session-search-content">
        {reading(
          'Loading session…',
          'This session is not saved on this device. Opening it needs a connection.',
          read?.error,
        )}
      </div>
    );
  return (
    <div className="session-search-content history-screen">
      {!week.some((workout) => workout.id === found.id) && (
        <p className="session-search-status" role="status">
          This session is no longer in your history.
        </p>
      )}
      {groupWorkoutsByWeek(week, weekStartDay).map((group) => {
        const label = weekGroupLabel(group.weekStart, today, weekStartDay);
        return (
          <section className="history-week" key={group.weekStart} aria-label={label}>
            <header className="history-week-header">
              <h3>{label}</h3>
              {/* Totals of a part would read as the whole week's. */}
              {!partial && <span className="num">{weekGroupSummary(group, weightUnit)}</span>}
            </header>
            <div className="history-week-list">
              {group.workouts.map((workout) =>
                renderCard(workout, {
                  open: openId === workout.id,
                  summaryRef: workout.id === found.id ? summary : null,
                  targetExerciseId: null,
                  targetMovementId: target,
                  targetExerciseRef: exercise,
                  onToggle: () => {
                    setTarget(null);
                    setOpenId((current) => (current === workout.id ? null : workout.id));
                  },
                }),
              )}
            </div>
          </section>
        );
      })}
      {partial &&
        reading(
          'Loading the rest of this week…',
          'Only part of this week is saved on this device. The rest needs a connection.',
          read?.error && 'Could not load the rest of this week.',
        )}
    </div>
  );
}
