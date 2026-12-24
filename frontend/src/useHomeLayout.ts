import { useTipActions } from './Tips';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { takeFirstLayout } from './firstHome';
import {
  defaultHomeLayout,
  homeLayoutDraft,
  isHomeSectionId,
  mergedCalendarLayout,
} from './homeLayout';
import { useUserSession } from './userContext';

export function useHomeLayout(active = true) {
  const { learn } = useTipActions();
  const { user } = useUserSession();
  const [layout, setLayout] = useState(defaultHomeLayout);
  const [loaded, setLoaded] = useState(!user);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(defaultHomeLayout);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  // Leaving Home mid-edit keeps the draft and picks the edit up again on return.
  const [paused, setPaused] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const focusAfterEdit = useRef(false);

  useEffect(() => {
    if (editing) focusAfterEdit.current = true;
    else if (!saving && !paused && focusAfterEdit.current) {
      editButton.current?.focus();
      focusAfterEdit.current = false;
    }
  }, [editing, saving, paused]);

  useEffect(() => {
    // A save under way finishes the edit itself.
    if (!active && editing && !saving) {
      setEditing(false);
      setDragging(false);
      setPaused(true);
    } else if (active && paused) {
      setPaused(false);
      setEditing(true);
    }
  }, [active, editing, paused, saving]);

  // The account, not the object describing it: that is replaced when the server confirms a
  // session the app had already opened, which is no reason to read the layout again.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let answered = false;
    setLoaded(false);
    setLoadError(false);
    // This device's copy shows first, so the cards do not rearrange once Home is up. Editing
    // still waits for the server's answer, so an older layout is never saved over a newer one.
    void api.saved
      .homeLayout()
      .then((copy) => {
        if (!cancelled && !answered && copy) setLayout(mergedCalendarLayout(copy));
      })
      .catch(() => undefined);
    void (takeFirstLayout() ?? api.getHomeLayout())
      .then((stored) => {
        answered = true;
        if (!cancelled) {
          const saved = mergedCalendarLayout(stored);
          const defaults = defaultHomeLayout();
          const order = saved.order.filter(isHomeSectionId);
          const hidden = saved.hidden.filter(isHomeSectionId);
          if (
            order.join() !== defaults.order.join() ||
            [...hidden].sort().join() !== [...defaults.hidden].sort().join() ||
            Object.keys(saved.widths ?? {}).length > 0
          )
            learn('home');
          setLayout(saved);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, attempt, learn]);

  function edit() {
    setDraft(homeLayoutDraft(layout));
    setError(null);
    setMessage('');
    setEditing(true);
  }

  function cancel() {
    setError(null);
    setMessage('Changes cancelled.');
    finish();
  }

  function finish() {
    setEditing(false);
    setDragging(false);
  }

  async function save() {
    if (saving || dragging) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api.saveHomeLayout(draft);
      learn('home');
      setLayout(mergedCalendarLayout(saved));
      setMessage('Home layout saved.');
      finish();
    } catch {
      setError(
        'Could not save your layout. Your changes are still here. Use the pencil or green tick to try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return {
    layout,
    loaded,
    loadError,
    editing,
    draft,
    /** Whether there is anything to lose by leaving without saving. */
    changed: editing && JSON.stringify(draft) !== JSON.stringify(homeLayoutDraft(layout)),
    saving,
    dragging,
    setDragging,
    error,
    message,
    editButton,
    retry: () => setAttempt((value) => value + 1),
    edit,
    cancel,
    // The Today pencil saves the draft when tapped again. Cancel remains in the bottom bar.
    toggleEditing: () => {
      if (saving || dragging) return;
      if (editing) void save();
      else edit();
    },
    change: setDraft,
    reset: () => {
      setDraft(defaultHomeLayout());
      setError(null);
      setMessage('Default layout restored. Tap the green tick to keep it.');
    },
    save,
  };
}
