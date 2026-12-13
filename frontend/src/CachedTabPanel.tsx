import type { ReactNode } from 'react';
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
  return (
    <PanelShown.Provider value={parentShown && active}>
      <div
        className="cached-tab-panel"
        hidden={!active}
        inert={inert}
        aria-hidden={inert || undefined}
      >
        {children}
      </div>
    </PanelShown.Provider>
  );
}
