import { useDeferredValue, useRef, type ReactNode } from 'react';
import { PanelShown, usePanelShown } from './panelShown';
import { sameScreen } from './sameScreen';

export function CachedTabPanel({
  active,
  children,
  inert,
  quietWhileHidden = false,
}: {
  active: boolean;
  children: ReactNode;
  inert?: boolean;
  /** While hidden, only re-renders for changed data, not for the new handlers of every update. */
  quietWhileHidden?: boolean;
}) {
  const parentShown = usePanelShown();
  // A visible screen always gets fresh props. Clearing the deferred copy while visible
  // also lets the screen we're leaving process its deactivation in the same commit.
  const kept = useRef(children);
  if (active || !quietWhileHidden || !sameScreen(kept.current, children)) kept.current = children;
  const hiddenChildren = useDeferredValue(active ? null : kept.current);
  return (
    <PanelShown.Provider value={parentShown && active}>
      <div
        className="cached-tab-panel"
        hidden={!active}
        inert={inert}
        aria-hidden={inert || undefined}
      >
        {active ? children : (hiddenChildren ?? children)}
      </div>
    </PanelShown.Provider>
  );
}
