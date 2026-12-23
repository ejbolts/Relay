// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { api } from './api';
import { defaultHomeLayout, toggleHomeSectionWidth, type HomeLayout } from './homeLayout';
import { useHomeLayout } from './useHomeLayout';
import { AppTabBar } from './AppTabBar';
import { HomeLayoutSections } from './HomeLayoutSections';
import { HOME_SECTIONS, OPTIONAL_HOME_SECTIONS, type HomeSectionId } from './homeLayout';
import { homeSectionSettings, updateHomeSectionSettings } from './homeLayout';

vi.mock('./api', () => ({
  api: {
    getHomeLayout: vi.fn(),
    saveHomeLayout: vi.fn(),
    // This device has no saved copy of the layout in these tests.
    saved: { homeLayout: vi.fn().mockResolvedValue(null) },
  },
}));
vi.mock('./userContext', () => {
  const session = { user: { id: 'sample-user' } };
  return { useUserSession: () => session };
});

let root: Root;
let container: HTMLDivElement;
let home: ReturnType<typeof useHomeLayout>;
const saved: HomeLayout = {
  ...defaultHomeLayout(),
  hidden: [...OPTIONAL_HOME_SECTIONS],
  widths: { 'combined-check-in': 'compact', workouts: 'full' },
  settings: {
    ...defaultHomeLayout().settings!,
    check_in: { mode: 'combined' },
    zone2: { zone: 4, style: 'ring' },
    training_block: { style: 'timeline' },
  },
};

function Harness({ active }: { active: boolean }) {
  home = useHomeLayout(active);
  return <p>{home.editing ? 'Editing Home' : 'Viewing Home'}</p>;
}

function EditorHarness() {
  home = useHomeLayout();
  return (
    <>
      <button
        ref={home.editButton}
        onClick={home.toggleEditing}
        disabled={home.saving || home.dragging}
      >
        Edit Home layout
      </button>
      <HomeLayoutSections
        layout={home.editing ? home.draft : home.layout}
        sections={
          Object.fromEntries(HOME_SECTIONS.map(({ id }) => [id, <p key={id}>{id}</p>])) as Record<
            HomeSectionId,
            React.ReactNode
          >
        }
        edit={
          home.editing
            ? { onChange: home.change, saving: home.saving, onDraggingChange: home.setDragging }
            : undefined
        }
        onStartEditing={home.edit}
      />
      <AppTabBar
        active="dashboard"
        workoutStartedAt={null}
        onSelect={vi.fn()}
        onStart={vi.fn()}
        homeLayout={home}
      />
    </>
  );
}

async function click(label: string) {
  await act(async () =>
    container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click(),
  );
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
  vi.mocked(api.getHomeLayout).mockResolvedValue(saved);
  vi.mocked(api.saveHomeLayout).mockImplementation(async (layout) => layout);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('account Home layout drafts', () => {
  it('saves independent activity windows and discards cancelled changes', async () => {
    await act(async () => root.render(<Harness active />));
    await act(async () => home.edit());
    await act(async () =>
      home.change(updateHomeSectionSettings(home.draft, 'workouts', { weeks: 4 })),
    );
    await act(async () =>
      home.change(updateHomeSectionSettings(home.draft, 'cardio_sessions', { weeks: 12 })),
    );
    expect(homeSectionSettings(home.layout, 'workouts')).toEqual({ weeks: 8 });
    await act(async () => home.save());
    expect(api.saveHomeLayout).toHaveBeenLastCalledWith(home.layout);
    expect(homeSectionSettings(home.layout, 'workouts')).toEqual({ weeks: 4 });
    expect(homeSectionSettings(home.layout, 'cardio_sessions')).toEqual({ weeks: 12 });
    await act(async () => home.edit());
    await act(async () =>
      home.change(updateHomeSectionSettings(home.draft, 'workouts', { weeks: 12 })),
    );
    await act(async () => home.cancel());
    await act(async () => home.edit());
    expect(homeSectionSettings(home.draft, 'workouts')).toEqual({ weeks: 4 });
    expect(homeSectionSettings(home.draft, 'cardio_sessions')).toEqual({ weeks: 12 });
    expect(api.saveHomeLayout).toHaveBeenCalledTimes(1);
  });

  it('keeps unsaved edits when leaving the cached Today tab and resumes them on return', async () => {
    await act(async () => root.render(<Harness active />));
    await act(async () => home.edit());
    expect(home.draft.widths).toEqual(saved.widths);
    expect(home.draft.widths).not.toBe(saved.widths);
    await act(async () => home.change(toggleHomeSectionWidth(home.draft, 'combined-check-in', 3)));
    expect(home.draft.widths?.['combined-check-in']).toBe('full');

    // Away from Home, the bottom bar goes back to the tabs.
    await act(async () => root.render(<Harness active={false} />));
    expect(container.textContent).toBe('Viewing Home');
    expect(home.editing).toBe(false);
    await act(async () => root.render(<Harness active />));
    expect(container.textContent).toBe('Editing Home');
    expect(home.draft.widths?.['combined-check-in']).toBe('full');
    expect(home.layout).toEqual(saved);
    expect(api.saveHomeLayout).not.toHaveBeenCalled();

    await act(async () => home.cancel());
    await act(async () => home.edit());
    expect(home.draft.widths).toEqual(saved.widths);
  });

  it('saves widths with order and visibility and cancel keeps the saved sizes', async () => {
    await act(async () => root.render(<Harness active />));
    await act(async () => home.edit());
    await act(async () => home.change(toggleHomeSectionWidth(home.draft, 'records', 6)));
    await act(async () => home.save());
    expect(api.saveHomeLayout).toHaveBeenCalledWith({
      ...saved,
      widths: { ...saved.widths, records: 'compact' },
    });
    expect(home.editing).toBe(false);
    await act(async () => home.edit());
    await act(async () => home.change(defaultHomeLayout()));
    await act(async () => home.cancel());
    await act(async () => home.edit());
    expect(home.draft.widths).toEqual({ ...saved.widths, records: 'compact' });
  });

  it('uses the bottom controls to save, reset as a draft, and cancel without losing the saved layout', async () => {
    await act(async () => root.render(<EditorHarness />));
    await act(async () => home.editButton.current!.click());
    expect(container.querySelector('.app-tab-navigation')?.hasAttribute('inert')).toBe(true);
    expect(container.querySelector('.app-tab-layout')?.hasAttribute('inert')).toBe(false);
    expect(container.querySelector('.home-layout-toolbar')).toBeNull();
    await click('Hide Workouts');
    await click('Save layout');
    expect(api.saveHomeLayout).toHaveBeenCalledWith({
      ...saved,
      hidden: [...saved.hidden, 'workouts'],
    });
    expect(home.editing).toBe(false);
    expect(document.activeElement).toBe(home.editButton.current);

    await act(async () => home.editButton.current!.click());
    await click('Reset layout');
    expect(home.draft).toEqual(defaultHomeLayout());
    expect(home.editing).toBe(true);
    expect(api.saveHomeLayout).toHaveBeenCalledTimes(1);
    await click('Cancel layout changes');
    expect(home.layout.hidden).toEqual([...saved.hidden, 'workouts']);
    expect(container.querySelector('.app-tab-navigation')?.hasAttribute('inert')).toBe(false);

    await act(async () => home.editButton.current!.click());
    await click('Reset layout');
    await click('Save layout');
    expect(api.saveHomeLayout).toHaveBeenLastCalledWith(defaultHomeLayout());
    expect(home.layout).toEqual(defaultHomeLayout());
  });

  it('puts a section added from Add sections after the first card and brings it into view', async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    onTestFinished(() => {
      Element.prototype.scrollIntoView = original;
    });
    await act(async () => root.render(<EditorHarness />));
    await act(async () => home.editButton.current!.click());
    await click('Add Body goal');
    const order = home.draft.order.filter((id) => !home.draft.hidden.includes(id));
    expect(order.slice(0, 2)).toEqual(['next-workout', 'body-goal']);
    const card = container.querySelector('[data-home-section="body-goal"]')!;
    expect(card.classList).toContain('is-added');
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
    expect(scrollIntoView.mock.contexts[0]).toBe(card);
  });

  it('starts an edit at Add sections from Add cards at the end of Home', async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    onTestFinished(() => {
      Element.prototype.scrollIntoView = original;
    });
    await act(async () => root.render(<EditorHarness />));
    const addCards = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === 'Add cards',
    )!;
    await act(async () => addCards.click());
    expect(home.editing).toBe(true);
    const tray = container.querySelector<HTMLDetailsElement>('.home-layout-add')!;
    expect(tray.open).toBe(true);
    expect(scrollIntoView.mock.contexts).toContain(tray);
    expect(document.activeElement).toBe(tray.querySelector('summary'));
    expect(container.textContent).not.toContain('Add cards');
    // Editing from the pencil leaves the list closed.
    await click('Cancel layout changes');
    await act(async () => home.editButton.current!.click());
    expect(container.querySelector<HTMLDetailsElement>('.home-layout-add')!.open).toBe(false);
  });

  it('saves editing from the Today pencil instead of cancelling the draft', async () => {
    await act(async () => root.render(<EditorHarness />));
    await act(async () => home.editButton.current!.click());
    expect(home.editing).toBe(true);
    await click('Hide Workouts');
    await act(async () => home.editButton.current!.click());
    expect(home.editing).toBe(false);
    expect(home.message).toBe('Home layout saved.');
    expect(home.layout).toEqual({ ...saved, hidden: [...saved.hidden, 'workouts'] });
    expect(api.saveHomeLayout).toHaveBeenCalledWith({
      ...saved,
      hidden: [...saved.hidden, 'workouts'],
    });
    expect(container.querySelector('.app-tab-navigation')?.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(home.editButton.current);
  });

  it('locks the bottom controls while saving and retains the draft and retry action after failure', async () => {
    let rejectSave!: (reason: Error) => void;
    vi.mocked(api.saveHomeLayout).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectSave = reject;
        }),
    );
    await act(async () => root.render(<EditorHarness />));
    await act(async () => home.editButton.current!.click());
    await click('Hide Workouts');
    await act(async () => home.editButton.current!.click());
    expect(home.editButton.current!.disabled).toBe(true);
    expect(
      [...container.querySelectorAll<HTMLButtonElement>('.app-tab-layout button')].every(
        (button) => button.disabled,
      ),
    ).toBe(true);
    await act(async () => rejectSave(new Error('offline')));
    expect(home.editing).toBe(true);
    expect(home.draft.hidden).toEqual([...saved.hidden, 'workouts']);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Use the pencil or green tick to try again',
    );
    await act(async () => home.editButton.current!.click());
    expect(home.editing).toBe(false);
    expect(home.layout.hidden).toEqual([...saved.hidden, 'workouts']);
  });
});
