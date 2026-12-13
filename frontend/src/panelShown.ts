import { createContext, useContext } from 'react';

/** Whether every cached tab panel around a component is the one on screen. */
export const PanelShown = createContext(true);

export function usePanelShown() {
  return useContext(PanelShown);
}
