import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { refillStart, rememberStart, type StartedRows } from './startRefill';
import * as after from './useExerciseInHand';
import * as before from './zz_before';
const { useHeldWhileTyping, useStartRefill } = location.hash === '#before' ? before : after;
const items: any[] = ['bench', 'press'].map((id) => ({ exercise: { id } }));
const fill = (weight: number) => (w: any[]) => w.map(({ exercise }) => ({ key: exercise.id, exercise, isComplete: false, sets: [{ key: 'row', weight_kg: weight }] })) as any[];
const W = window as any; W.ticked = [];
function Card(p: any) {
  const { value, focus } = useHeldWhileTyping(p.history, p.onHold); const weight = p.movement.sets[0].weight_kg;
  return <article {...focus} id={p.movement.key} style={{ height: 160 }}><output>{`${value}/${weight}`}</output><input aria-label="w" style={{ width: 60 }} />
    <button className="t" style={{ width: 80, height: 60, touchAction: 'manipulation' }} onClick={() => W.ticked.push(weight)}><span>Tick</span></button></article>;
}
function App() {
  const [history, setHistory] = useState(60); W.show = (h: number) => flushSync(() => setHistory(h));
  const [started] = useState<StartedRows>(() => new WeakMap());
  const [movements, setMovements] = useState(() => { const d = fill(60)(items); rememberStart(started, items, d); return d; });
  const hold = useStartRefill(history, null, (inHand: any) => setMovements((c) => refillStart(c, started, fill(history) as any, inHand)));
  return <div style={{ height: 3000 }}>{movements.map((m) => <Card key={m.key} movement={m} history={history} onHold={(h: boolean) => hold(m.key, h)} />)}</div>;
}
createRoot(document.getElementById('root')!).render(<App />);
