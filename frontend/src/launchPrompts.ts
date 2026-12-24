/**
 * The one rule for everything that opens by itself: whose turn it is, and where, when and after
 * what it may open. What a person opens themselves never asks here; it always opens.
 *
 * A visit runs from opening the app to closing it, or to coming back to it on another day.
 */
export type LaunchPrompt =
  /** A new account's quick tour, then its import step. */
  | 'onboarding'
  /** Borders and badges earned by something done in this visit. */
  | 'earned-reward'
  | 'release'
  | 'home-guide'
  | 'weekly-review'
  /** Borders and badges that were already waiting when the app was opened. */
  | 'reward'
  /** Asks to turn rest alerts on, just after a workout was started. */
  | 'rest-alerts';

interface PromptRule {
  place: 'home' | 'workout';
  /** One of these opens per visit, and none once a control has been used: then it is in the way. */
  oncePerVisit: boolean;
  /** Needs to know what the account's other devices have shown, so nothing is shown twice. */
  asksAccount: boolean;
  /** How long the screen must have been left alone first: no finger on it, no scrolling. */
  stillMs: number;
}

const opening: PromptRule = {
  place: 'home',
  oncePerVisit: true,
  asksAccount: false,
  stillMs: 600,
};

/** In the order they take their turn. */
const PROMPT_RULES: Record<LaunchPrompt, PromptRule> = {
  onboarding: { ...opening, oncePerVisit: false },
  // The answer to a workout just finished, so it follows the finish pop-up closely.
  'earned-reward': { ...opening, oncePerVisit: false, stillMs: 250 },
  release: { ...opening, asksAccount: true },
  'home-guide': opening,
  'weekly-review': { ...opening, asksAccount: true },
  reward: opening,
  'rest-alerts': { ...opening, place: 'workout' },
};

/** What the rule goes by: this visit so far, and the screen as it is now. */
export interface PromptMoment {
  /** Home with its current figures, not being edited; the live workout; or anywhere else. */
  place: 'home' | 'workout' | null;
  /** A message or another popup is already up. */
  covered: boolean;
  /** A workout is in progress, on screen or not. */
  workoutRunning: boolean;
  /** Whether the account has said, in good time, what its other devices have shown. */
  account: 'asking' | 'answered' | 'late';
  /** What has already opened by itself in this visit. */
  opened: LaunchPrompt | null;
  /** A control was used since the visit began or, in a workout, since it was started. */
  used: boolean;
}

/** Which of the waiting prompts may open now, or null while each has to wait. */
export function nextLaunchPrompt(
  waiting: Partial<Record<LaunchPrompt, boolean>>,
  moment: PromptMoment,
): LaunchPrompt | null {
  if (moment.covered) return null;
  for (const prompt of Object.keys(PROMPT_RULES) as LaunchPrompt[]) {
    if (!waiting[prompt]) continue;
    const rule = PROMPT_RULES[prompt];
    if (rule.place !== moment.place) continue;
    if (rule.place === 'home' && moment.workoutRunning) continue;
    if (rule.oncePerVisit) {
      if (moment.opened || moment.used) continue;
      // Until the account has answered, nobody knows whose turn it is.
      if (moment.account === 'asking') return null;
      // Seen elsewhere or not? Unknown, so it waits for the next visit; the bell has it already.
      if (rule.asksAccount && moment.account === 'late') continue;
    }
    return prompt;
  }
  return null;
}

/** Whether an open prompt stays in view: one that belongs on Home is put aside in a workout. */
export function promptStays(prompt: LaunchPrompt, place: PromptMoment['place']): boolean {
  return place !== 'workout' || PROMPT_RULES[prompt].place === 'workout';
}

/** How much longer `prompt` waits, given how long the screen has been left alone. */
export function promptWaitMs(prompt: LaunchPrompt, stillForMs: number): number {
  return Math.max(0, PROMPT_RULES[prompt].stillMs - stillForMs);
}
