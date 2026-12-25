import { useEffect, useId, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';
import './exerciseMerge.css';
import { leavesMenu } from './menuDismiss';
import { useBackLayer } from './overlayBack';

export interface ExerciseAddAction {
  label: string;
  icon: IconName;
  run: () => void;
}

/** The exercise library's + button: logging cardio, importing it, or adding an exercise. */
export function ExerciseAddMenu({ actions }: { actions: ExerciseAddAction[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const menuId = useId();
  const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const outside = (event: Event) => {
      if (leavesMenu(root.current, event)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  useBackLayer(open, () => setOpen(false), trigger);

  return (
    <span
      ref={root}
      className="exercise-options exercise-add-menu"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
          return;
        }
        if (!open || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const buttons = items();
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="exercise-library-add"
        aria-label="Add"
        title="Add"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="plus" />
      </button>
      {open && (
        <span
          ref={menu}
          id={menuId}
          className="app-menu exercise-options-menu"
          role="menu"
          aria-label="Add"
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                action.run();
              }}
            >
              <Icon name={action.icon} />
              {action.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
