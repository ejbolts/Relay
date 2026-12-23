R='/home/user/wt/no-false-empty/frontend/src/'
def edit(p,pairs):
    s=open(R+p,encoding='utf-8').read()
    for a,b in pairs:
        assert s.count(a)==1,(p,s.count(a),a[:90]); s=s.replace(a,b)
    open(R+p,'w',encoding='utf-8').write(s)
s=open(R+'CardioScreen.tsx',encoding='utf-8').read()
i=s.index("  if (!overview) return view === 'week' ? null : <LoadingState />;")
j=s.index("  const sharing = cardioSharing && (")
s=s[:i]+"""  if (view === 'week') {
    const strip = overview && cardioWeekStrip(overview, today);
    if (!strip && (overview || !hasCardio)) return null;
    return (
      <CardioWeekStripCard
        strip={strip}
        failed={error !== null}
        onLog={onLog}
        onTrend={onTrend}
      />
    );
  }
  if (!overview) return <LoadingState />;
  const week = overview.current_week;
  const zonesSet = Boolean(overview.cardio_preferences?.heart_rate_zones.length);

"""+s[j:]
s=s.replace("""  onLog,
  onTrend,
  onClose,
  onShare,
}: {""","""  hasCardio = false,
  onLog,
  onTrend,
  onClose,
  onShare,
}: {""",1)
s=s.replace("""  /** The week strip's Log cardio and Cardio trend. */
""","""  /** The account is known to have cardio, so the week strip is there while its figures load. */
  hasCardio?: boolean;
  /** The week strip's Log cardio and Cardio trend. */
""",1)
open(R+'CardioScreen.tsx','w',encoding='utf-8').write(s)
open(R+'CardioWeekStripCard.tsx','w',encoding='utf-8').write("""import type { CardioWeekStrip } from './cardioLibrary';
import { Icon } from './Icon';
import { PendingValue } from './PendingValue';

/**
 * "Cardio this week" at the top of Sessions. Without its figures it already stands in full, so
 * the calendar below does not move when they arrive.
 */
export function CardioWeekStripCard({
  strip,
  failed = false,
  onLog,
  onTrend,
}: {
  /** Null while the figures load, or when they could not be. */
  strip: CardioWeekStrip | null;
  failed?: boolean;
  onLog?: () => void;
  onTrend?: () => void;
}) {
  const goal = strip?.zone2;
  return (
    <section className="pulse-card cardio-week-strip" aria-labelledby="cardio-week-strip-title">
      <div className="cardio-week-strip-head">
        <div>
          <h2 id="cardio-week-strip-title">Cardio this week</h2>
          <p className="cardio-week-strip-value">
            <strong className="num">
              {strip ? strip.minutes : <PendingValue failed={failed} />}
            </strong>{' '}
            <small>
              min
              {strip && ` · ${strip.sessions} ${strip.sessions === 1 ? 'session' : 'sessions'}`}
            </small>
          </p>
        </div>
        <button type="button" className="pulse-button primary small" onClick={onLog}>
          <Icon name="plus" />
          Log cardio
        </button>
      </div>
      {(goal || !strip) && (
        <div className="cardio-week-strip-goal">
          <span>Zone 2</span>
          <b className="num">
            {goal ? (
              `${strip.zonesSet ? goal.completed_minutes : '–'} / ${goal.goal_minutes} min`
            ) : (
              <PendingValue wide failed={failed} />
            )}
          </b>
          {goal && strip.zonesSet && (
            <span
              className={`cardio-week-strip-meter${goal.complete ? ' complete' : ''}`}
              role="meter"
              aria-label="Zone 2 minutes this week"
              aria-valuemin={0}
              aria-valuemax={goal.goal_minutes}
              aria-valuenow={Math.min(goal.completed_minutes, goal.goal_minutes)}
            >
              <i
                style={{
                  width: `${Math.min(100, (goal.completed_minutes / Math.max(goal.goal_minutes, 1)) * 100)}%`,
                }}
              />
            </span>
          )}
        </div>
      )}
      <button type="button" className="cardio-week-strip-trend" onClick={onTrend}>
        Cardio trend
        <Icon name="chevron-right" />
      </button>
    </section>
  );
}
""")
edit('lazyScreens.tsx',[("""/** Cardio's week at the top of Sessions: part of that screen, so it has no outline of its own. */
export const CardioWeekStrip = lazyComponent(
  () => import('./CardioScreen').then((module) => module.CardioScreen),
  { ...panel, soon: true },
);""","""/** Cardio's week at the top of Sessions: in its place at once for an account known to have one. */
export const CardioWeekStrip = lazyComponent(
  () => import('./CardioScreen').then((module) => module.CardioScreen),
  {
    ...panel,
    placeholder: ({ hasCardio, onLog, onTrend }) =>
      hasCardio && <CardioWeekStripCard strip={null} onLog={onLog} onTrend={onTrend} />,
    soon: true,
  },
);"""),
("import { readFriendConnectionsAhead }","import { CardioWeekStripCard } from './CardioWeekStripCard';\nimport { readFriendConnectionsAhead }"),
("""  () => import('./HistoryScreen').then((module) => module.HistoryScreen),
  { ...screen, soon: true },""","""  () => import('./HistoryScreen').then((module) => module.HistoryScreen),
  { ...screen, placeholder: () => <ScreenSkeleton screen="training" />, soon: true },"""),
("""  () => import('./BodyCompositionScreen').then((module) => module.BodyCompositionScreen),
  screen,""","""  () => import('./BodyCompositionScreen').then((module) => module.BodyCompositionScreen),
  { ...screen, placeholder: () => <ScreenSkeleton screen="body" /> },"""),
])
edit('HistoryScreen.tsx',[("""            <CardioWeekStrip
              view="week"
""","""            <CardioWeekStrip
              view="week"
              hasCardio={hasCardio}
"""),
("""  /** Each increase opens the cardio trend page, where heart-rate zones are edited. */
""","""  /** The account has logged cardio, so Sessions keeps the place of its cardio week. */
  hasCardio?: boolean;
  /** Each increase opens the cardio trend page, where heart-rate zones are edited. */
"""),
("""  cardioTrendRequest = 0,
""","""  hasCardio = false,
  cardioTrendRequest = 0,
""")])
edit('App.tsx',[("""                historySummary={shownDashboard?.history ?? null}
                olderHistory={olderHistoryProps}
                activeWorkout""","""                historySummary={shownDashboard?.history ?? null}
                hasCardio={(shownDashboard?.total_cardio_sessions ?? 0) > 0}
                olderHistory={olderHistoryProps}
                activeWorkout"""),
("            tab !== 'admin' && <TodaySkeleton />}","""            tab !== 'admin' && (
              <ScreenSkeleton
                screen={
                  sectionFromTab !== null ? 'training' : tab === 'body' ? 'body' : undefined
                }
              />
            )}"""),
("import { LoadingState } from './LoadingState';","import { ScreenSkeleton } from './lazyFallbacks';\nimport { LoadingState } from './LoadingState';")])
edit('lazyFallbacks.tsx',[("""/** A screen's outline while its file downloads, the first time it opens before it was fetched. */
export function ScreenSkeleton() {""","""const card = <div className="pulse-card skeleton-card skeleton-card-tall" aria-hidden="true" />;
/** A row of tabs or buttons under a title. */
const controls = <span className="skeleton-block skeleton-controls" aria-hidden="true" />;
const OUTLINES = {
  training: { title: 'Training', body: controls },
  body: {
    title: 'Body',
    body: (
      <>
        <span className="skeleton-block skeleton-figures" aria-hidden="true" />
        {controls}
      </>
    ),
  },
};

/**
 * A screen's outline while its data loads or its file downloads. Training and Body show their
 * own title and controls, so the screen that follows stays in place.
 */
export function ScreenSkeleton({ screen }: { screen?: keyof typeof OUTLINES }) {
  const outline = screen && OUTLINES[screen];"""),
("""      <div className="page-header" aria-hidden="true">
        <div>
          <span className="skeleton-block skeleton-eyebrow" />
          <span className="skeleton-block skeleton-title" />
        </div>
      </div>
      <div className="pulse-card skeleton-card skeleton-card-tall" aria-hidden="true" />
""","""      <div className="page-header">
        <div>
          <span className="skeleton-block skeleton-eyebrow" aria-hidden="true" />
          {outline ? (
            <h1>{outline.title}</h1>
          ) : (
            <span className="skeleton-block skeleton-title" aria-hidden="true" />
          )}
        </div>
      </div>
      {outline?.body}
      {card}
""")])
