// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { SocialFeed } from './SocialFeed';
import { ToastProvider } from './Toast';
import { TrainedWithFaces, TrainedWithPill } from './TrainedWithPill';
import type { TrainedWith } from './trainTogether';
import type { TrackedWorkout } from './types';
import { UserContext } from './userContext';

const SAM: TrainedWith = {
  user_id: 'u-sam',
  display_name: 'Sam',
  username: 'sam',
  photo_url: '/api/photos/sam.jpg',
};
const PRIYA: TrainedWith = {
  user_id: 'u-priya',
  display_name: 'Priya',
  username: 'priya',
  photo_url: null,
};
const VIEWER: TrainedWith = {
  user_id: 'u-viewer',
  display_name: 'Alex',
  username: 'alex',
  photo_url: null,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('TrainedWithPill', () => {
  it('renders nothing when trainedWith is empty and count is 0', async () => {
    await act(async () =>
      root.render(<TrainedWithPill trainedWith={[]} trainedWithCount={0} viewerId="u-viewer" />),
    );
    expect(container.textContent).toBe('');
  });

  it('loads the small copy of a partner photo, at the width it is drawn', async () => {
    await act(async () =>
      root.render(<TrainedWithPill trainedWith={[SAM]} trainedWithCount={1} viewerId="u-viewer" />),
    );
    const photo = container.querySelector('img')!;
    expect(photo.getAttribute('src')).toBe('/api/photos/sam.jpg');
    expect(photo.srcset).toBe('/api/photos/sam.jpg?variant=small 192w, /api/photos/sam.jpg 512w');
    expect(photo.sizes).toBe('1.125rem');
  });

  it('renders partner photo, overlapping avatars, and exact shared wording', async () => {
    await act(async () =>
      root.render(
        <TrainedWithPill trainedWith={[SAM, PRIYA]} trainedWithCount={2} viewerId="u-viewer" />,
      ),
    );
    expect(container.textContent).toContain('with Sam & Priya');
    expect(container.querySelectorAll('.tt-avatar')).toHaveLength(2);
    expect(container.querySelector<HTMLImageElement>('.tt-avatar img')?.getAttribute('src')).toBe(
      '/api/photos/sam.jpg',
    );
  });

  it('renders You & partner when viewer is included, and counts hidden partners', async () => {
    await act(async () =>
      root.render(
        <TrainedWithPill trainedWith={[VIEWER, PRIYA]} trainedWithCount={2} viewerId="u-viewer" />,
      ),
    );
    expect(container.textContent).toContain('with You & Priya');

    await act(async () =>
      root.render(<TrainedWithPill trainedWith={[SAM]} trainedWithCount={2} viewerId="u-viewer" />),
    );
    expect(container.textContent).toContain('with Sam & 1 other');

    await act(async () =>
      root.render(<TrainedWithPill trainedWith={[]} trainedWithCount={2} viewerId="u-viewer" />),
    );
    expect(container.textContent).toContain('with 2 others');
  });

  it('renders inside a real SocialFeed card as faces only, with one visible and one hidden partner (finding 23)', async () => {
    const workout: TrackedWorkout = {
      id: 'feed-w1',
      name: 'Upper body',
      workout_date: '2026-11-28',
      category: 'upper',
      notes: null,
      duration_minutes: 45,
      start_time: null,
      end_time: null,
      is_sample: false,
      created_at: '2026-11-28T10:00:00Z',
      updated_at: '2026-11-28T10:00:00Z',
      trained_with: [SAM],
      trained_with_count: 2,
      movements: [],
      photos: [],
    };
    vi.spyOn(api.sharing, 'timeline').mockResolvedValue({
      items: [
        {
          member: {
            id: 'u-alex',
            display_name: 'Alex',
            profile_photo_url: null,
            is_you: false,
          },
          workout,
          reactions: { counts: [], yours: null, comment_count: 0 },
          record_count: 0,
        },
      ],
      has_more: false,
    });

    await act(async () =>
      root.render(
        <ToastProvider>
          <UserContext.Provider
            value={{
              user: {
                id: 'u-viewer',
                username: 'viewer',
                display_name: 'Viewer',
                is_admin: false,
              } as never,
              updateUser: vi.fn(),
              signOut: vi.fn(),
              accountDeleted: vi.fn(),
            }}
          >
            <SocialFeed
              active
              friends={[
                {
                  id: 'u-alex',
                  display_name: 'Alex',
                  profile_photo_url: null,
                  since: '2026-10-01',
                  latest: null,
                  recent_workout_count: 1,
                  training_dates: [],
                },
              ]}
              today="2026-11-28"
              onOpenProfile={vi.fn()}
              onOpenOwnProfile={vi.fn()}
              onOpenFind={vi.fn()}
              onChooseSharing={vi.fn()}
            />
          </UserContext.Provider>
        </ToastProvider>,
      ),
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));

    const card = container.querySelector('.feed-card article');
    expect(card).not.toBeNull();
    expect(card?.querySelector('.tt-with-pill')).toBeNull();
    const faces = card?.querySelector('.tt-with-faces');
    expect(faces?.getAttribute('aria-label')).toBe('Trained with Sam & 1 other');
    expect(faces?.getAttribute('title')).toBe('Trained with Sam & 1 other');
    expect(faces?.querySelector('img')?.getAttribute('src')).toBe('/api/photos/sam.jpg');
    expect(faces?.querySelector('.is-more')?.textContent).toBe('+1');
  });
});

describe('TrainedWithFaces', () => {
  it('renders nothing for a workout trained alone', async () => {
    await act(async () =>
      root.render(<TrainedWithFaces trainedWith={[]} trainedWithCount={0} viewerId="u-viewer" />),
    );
    expect(container.innerHTML).toBe('');
  });

  it('shows just the partner’s plain profile picture, named and titled for who it was', async () => {
    await act(async () =>
      root.render(
        <TrainedWithFaces trainedWith={[SAM]} trainedWithCount={1} viewerId="u-viewer" />,
      ),
    );
    const faces = container.querySelector('[role="img"]');
    expect(faces?.getAttribute('aria-label')).toBe('Trained with Sam');
    expect(faces?.getAttribute('title')).toBe('Trained with Sam');
    expect(faces?.textContent).toBe('');
    expect(faces?.querySelectorAll('.tt-with-face')).toHaveLength(1);
    expect(faces?.querySelector('img')?.getAttribute('src')).toBe('/api/photos/sam.jpg');
    // No ringed Train together avatar and no pill.
    expect(container.querySelector('.tt-avatar, .tt-with-pill')).toBeNull();
  });

  it('stacks up to three faces, an initial when there is no photo, and counts the rest', async () => {
    const DEV: TrainedWith = { ...PRIYA, user_id: 'u-dev', display_name: 'Dev', username: 'dev' };
    const KAI: TrainedWith = { ...PRIYA, user_id: 'u-kai', display_name: 'Kai', username: 'kai' };
    await act(async () =>
      root.render(
        <TrainedWithFaces
          trainedWith={[VIEWER, PRIYA, DEV, KAI]}
          trainedWithCount={5}
          viewerId="u-viewer"
        />,
      ),
    );
    const faces = container.querySelector('[role="img"]');
    expect(faces?.getAttribute('aria-label')).toBe('Trained with You, Priya, Dev, Kai & 1 other');
    const shown = [...(faces?.querySelectorAll('.tt-with-face') ?? [])].map((el) => el.textContent);
    expect(shown).toEqual(['A', 'P', 'D', '+2']);
  });

  it('shows a count face when no partner is visible to the viewer', async () => {
    await act(async () =>
      root.render(<TrainedWithFaces trainedWith={[]} trainedWithCount={2} viewerId="u-viewer" />),
    );
    const faces = container.querySelector('[role="img"]');
    expect(faces?.getAttribute('aria-label')).toBe('Trained with 2 others');
    expect(faces?.textContent).toBe('+2');
  });
});
