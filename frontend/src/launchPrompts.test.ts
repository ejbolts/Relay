import { describe, expect, it } from 'vitest';
import {
  nextLaunchPrompt,
  promptStays,
  promptWaitMs,
  type LaunchPrompt,
  type PromptMoment,
} from './launchPrompts';

/** Home has just opened, nothing is in the way and nothing has been touched. */
const home: PromptMoment = {
  place: 'home',
  covered: false,
  workoutRunning: false,
  account: 'answered',
  opened: null,
  used: false,
};
const next = (prompts: LaunchPrompt[], moment: Partial<PromptMoment> = {}) =>
  nextLaunchPrompt(Object.fromEntries(prompts.map((prompt) => [prompt, true])), {
    ...home,
    ...moment,
  });

const atOpening = ['release', 'home-guide', 'weekly-review', 'reward'] as const;
const onHome = ['onboarding', 'earned-reward', ...atOpening] as const;

describe('nextLaunchPrompt', () => {
  it('has nothing to open when nothing waits', () => {
    expect(next([])).toBeNull();
    expect(nextLaunchPrompt({ release: false, 'weekly-review': false }, home)).toBeNull();
  });

  it('gives turns in a fixed order, whatever became ready first', () => {
    expect(next(['reward', 'weekly-review', 'home-guide', 'release', 'onboarding'])).toBe(
      'onboarding',
    );
    expect(next(['reward', 'weekly-review', 'home-guide', 'release'])).toBe('release');
    expect(next(['reward', 'weekly-review'])).toBe('weekly-review');
    expect(next(['reward'])).toBe('reward');
  });

  it.each(onHome)('opens %s on Home only, never over a workout', (prompt) => {
    expect(next([prompt])).toBe(prompt);
    // Training, Social, the split editor, Settings; and Home while it loads or is edited.
    expect(next([prompt], { place: null })).toBeNull();
    expect(next([prompt], { place: 'workout' })).toBeNull();
    // A running workout that was put aside to look at Home.
    expect(next([prompt], { workoutRunning: true })).toBeNull();
    expect(next([prompt], { covered: true })).toBeNull();
  });

  it.each(atOpening)('opens %s once per visit, and not after a control was used', (prompt) => {
    expect(next([prompt], { used: true })).toBeNull();
    expect(next([prompt], { opened: 'weekly-review' })).toBeNull();
    expect(next([prompt], { opened: 'earned-reward' })).toBeNull();
  });

  it.each(['release', 'weekly-review'] as const)(
    'keeps %s for another visit when it may have been seen elsewhere',
    (prompt) => {
      expect(next([prompt], { account: 'asking' })).toBeNull();
      expect(next([prompt], { account: 'late' })).toBeNull();
      expect(next([prompt, 'reward'], { account: 'late' })).toBe('reward');
    },
  );

  it('lets nothing jump the queue while the account is still being asked', () => {
    expect(next(['reward'], { account: 'asking' })).toBeNull();
    expect(next(['home-guide'], { account: 'asking' })).toBeNull();
    expect(next(['onboarding'], { account: 'asking' })).toBe('onboarding');
  });

  it('never holds back what a workout just finished has earned', () => {
    const later = { opened: 'weekly-review', used: true, account: 'late' } as const;
    expect(next(['earned-reward', 'weekly-review'], later)).toBe('earned-reward');
    expect(next(['reward'], later)).toBeNull();
  });

  it('starts a new account on its tour however it got to Home', () => {
    expect(next(['onboarding', 'release'], { used: true })).toBe('onboarding');
    // Its import step follows the tour in the same visit.
    expect(next(['onboarding'], { opened: 'onboarding', used: true })).toBe('onboarding');
  });

  it('asks about rest alerts in the workout, unless it has been touched since', () => {
    const workout = { place: 'workout', workoutRunning: true } as const;
    expect(next(['rest-alerts', 'weekly-review'], workout)).toBe('rest-alerts');
    expect(next(['rest-alerts'], { ...workout, used: true })).toBeNull();
    expect(next(['rest-alerts'], { ...workout, opened: 'release' })).toBeNull();
    expect(next(['rest-alerts'])).toBeNull();
  });
});

describe('an open prompt', () => {
  it('stays on every screen but the workout, where it is put aside', () => {
    expect(promptStays('onboarding', null)).toBe(true);
    expect(promptStays('earned-reward', 'home')).toBe(true);
    expect(promptStays('weekly-review', 'workout')).toBe(false);
    expect(promptStays('rest-alerts', 'workout')).toBe(true);
  });
});

describe('promptWaitMs', () => {
  it('waits until the screen has been left alone, less long for a reward just earned', () => {
    expect(promptWaitMs('weekly-review', 0)).toBe(600);
    expect(promptWaitMs('weekly-review', 450)).toBe(150);
    expect(promptWaitMs('weekly-review', 5000)).toBe(0);
    expect(promptWaitMs('earned-reward', 0)).toBe(250);
  });
});
