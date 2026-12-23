import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import { reorderDropIndex } from './reorderDrop';
import './exerciseReorder.css';

interface ReorderRow {
  key: string;
  exercise: { name: string };
}

interface RowDrag {
  key: string;
  pointerId: number;
  startY: number;
  from: number;
  /** One row's height plus the gap, so a drag of one pitch moves a place. */
  pitch: number;
  dy: number;
  target: number;
}

/**
 * The workout's exercises, one compact row each, to rearrange in one go: drag a row by its handle,
 * and the rows between make room. The handle's arrow keys move a row a place at a time. Each drop
 * reorders the workout straight away. `focusKey` marks the exercise whose menu opened it.
 */
export function ExerciseReorderSheet({
  movements,
  focusKey,
  onMove,
  onClose,
}: {
  movements: ReorderRow[];
  focusKey: string | null;
  onMove: (movementKey: string, targetKey: string) => void;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDragState] = useState<RowDrag | null>(null);
  // The drag as the pointer last left it, so a release in the same batch as a move drops there.
  const dragRef = useRef<RowDrag | null>(null);
  const setDrag = (next: RowDrag | null) => {
    dragRef.current = next;
    setDragState(next);
  };
  const [announcement, setAnnouncement] = useState('');
  // Moving a row with the keyboard moves its handle in the page; focus follows it.
  const [refocusKey, setRefocusKey] = useState<string | null>(null);

  useEffect(() => {
    if (!refocusKey) return;
    [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[data-reorder-key]') ?? [])]
      .find((handle) => handle.dataset.reorderKey === refocusKey)
      ?.focus();
    setRefocusKey(null);
  }, [refocusKey]);

  function move(movementKey: string, from: number, to: number) {
    const target = movements[to];
    if (!target || from === to) return;
    onMove(movementKey, target.key);
    setAnnouncement(
      `${movements[from].exercise.name} moved to place ${to + 1} of ${movements.length}.`,
    );
  }

  function begin(event: ReactPointerEvent<HTMLButtonElement>, key: string, from: number) {
    if (!event.isPrimary || event.button !== 0 || dragRef.current) return;
    const rows = listRef.current?.children;
    const first = rows?.[0]?.getBoundingClientRect();
    const second = rows?.[1]?.getBoundingClientRect();
    if (!first || !second) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      key,
      pointerId: event.pointerId,
      startY: event.clientY,
      from,
      pitch: second.top - first.top,
      dy: 0,
      target: from,
    });
  }

  function follow(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dy = event.clientY - drag.startY;
    setDrag({
      ...drag,
      dy,
      target: reorderDropIndex(drag.from, dy, drag.pitch, movements.length),
    });
  }

  function drop(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    // Moved and settled in the same render, so the rows don't animate back from their shift.
    setDrag(null);
    move(drag.key, drag.from, drag.target);
  }

  function shift(index: number): number {
    if (!drag || index === drag.from) return 0;
    if (drag.from < index && index <= drag.target) return -drag.pitch;
    if (drag.target <= index && index < drag.from) return drag.pitch;
    return 0;
  }

  return (
    <PopupDialog
      variant="sheet"
      title="Reorder exercises"
      className="exercise-reorder"
      onClose={onClose}
    >
      <ol
        ref={listRef}
        className={`exercise-reorder-list${drag ? ' is-dragging' : ''}`}
        aria-label="Exercises in this workout"
      >
        {movements.map((movement, index) => {
          const dragged = drag?.key === movement.key;
          const offset = dragged ? drag.dy : shift(index);
          return (
            <li
              key={movement.key}
              className={`exercise-reorder-row${movement.key === focusKey ? ' is-focus' : ''}${
                dragged ? ' is-dragged' : ''
              }`}
              style={offset ? { transform: `translateY(${offset}px)` } : undefined}
            >
              <span className="exercise-reorder-name">{movement.exercise.name}</span>
              <button
                type="button"
                className="exercise-reorder-handle"
                data-reorder-key={movement.key}
                aria-label={`Move ${movement.exercise.name}, place ${index + 1} of ${
                  movements.length
                }`}
                title="Drag, or use the arrow keys"
                onPointerDown={(event) => begin(event, movement.key, index)}
                onPointerMove={follow}
                onPointerUp={drop}
                onPointerCancel={() => setDrag(null)}
                onLostPointerCapture={(event) => {
                  if (dragRef.current?.pointerId === event.pointerId) setDrag(null);
                }}
                onContextMenu={(event) => event.preventDefault()}
                onKeyDown={(event) => {
                  const to =
                    event.key === 'ArrowUp'
                      ? index - 1
                      : event.key === 'ArrowDown'
                        ? index + 1
                        : -1;
                  if (to < 0 || to >= movements.length) return;
                  event.preventDefault();
                  move(movement.key, index, to);
                  setRefocusKey(movement.key);
                }}
              >
                <Icon name="grip" />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </PopupDialog>
  );
}
