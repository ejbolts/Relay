import { useDeferredValue, type ReactNode } from 'react';
import { PanelShown, usePanelShown } from './panelShown';

export function CachedTabPanel({
  active,
  children,
  inert,
}: {
  active: boolean;
  children: ReactNode;
  inert?: boolean;
}) {
  const parentShown = usePanelShown();
  // A visible screen always gets fresh props. Clearing the deferred copy while visible
  // also lets the screen we're leaving process its deactivation in the same commit.
  const hiddenChildren = useDeferredValue(active ? null : children);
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
