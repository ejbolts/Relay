import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { PanelShown, usePanelShown } from './panelShown';
import {
  SETTINGS_GROUP_LABELS,
  SettingsNavigationContext,
  type SettingsGroupId,
} from './settingsNavigation';
import { SettingsSearch } from './SettingsSearch';
import './settingsHub.css';

export interface SettingsGroup {
  id: SettingsGroupId;
  icon: IconName;
  /** Shown on the wide overview cards only. */
  description: string;
  content: ReactNode;
}

/** Keep panels mounted so browsing settings never discards an unfinished form. */
export function SettingsHub({
  active,
  groups,
  includeAccount,
  accountName,
  onOpenProfile,
  revealData,
  revealHelp,
  selected,
  onSelect,
}: {
  active: boolean;
  groups: SettingsGroup[];
  includeAccount: boolean;
  accountName?: string;
  onOpenProfile: () => void;
  revealData: boolean;
  revealHelp?: boolean;
  selected: SettingsGroupId | null;
  /** `inPlace` when the app chose the page, so that Back does not stop at what was there. */
  onSelect: (group: SettingsGroupId, inPlace?: boolean) => void;
}) {
  const navigation = useContext(SettingsNavigationContext);
  const shown = usePanelShown();
  const previousSelection = useRef(selected);
  const hub = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const overviewButtons = useRef(new Map<SettingsGroupId, HTMLButtonElement>());
  const handled = useRef(0);
  const group = groups.find((entry) => entry.id === selected);

  useEffect(() => {
    const request = navigation?.request;
    if (!active || !request || handled.current === request.serial) return;
    if (request.destination.page !== 'settings' || !request.destination.group) return;
    handled.current = request.serial;
    onSelect(request.destination.group, true);
  }, [active, navigation?.request, onSelect]);

  useEffect(() => {
    if (revealData) onSelect('data', true);
  }, [revealData, onSelect]);

  useEffect(() => {
    if (revealHelp) onSelect('help', true);
  }, [revealHelp, onSelect]);

  useEffect(() => {
    const previous = previousSelection.current;
    previousSelection.current = selected;
    if (selected !== null || previous === null) return;
    const frame = requestAnimationFrame(() => overviewButtons.current.get(previous)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  function choose(id: SettingsGroupId) {
    onSelect(id);
    // Search handles its own destination focus; category navigation focuses the panel title and
    // shows the page from its search field on.
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      hub.current
        ?.querySelector('.settings-search')
        ?.scrollIntoView({ behavior: 'instant', block: 'start' });
    });
  }

  return (
    <div className={`settings-hub${group ? ' has-selection' : ''}`} ref={hub}>
      {includeAccount && (
        <button type="button" className="settings-profile-link" onClick={onOpenProfile}>
          <Icon name="user" />
          <span>
            <strong>{accountName}</strong>
            <small>Edit your profile</small>
          </span>
          <Icon name="chevron-right" />
        </button>
      )}
      <SettingsSearch includeProfile={includeAccount} />

      <div className="settings-overview" hidden={!!group}>
        <h3 className="settings-overview-heading">Browse settings</h3>
        <nav className="settings-category-grid" aria-label="Browse settings">
          {groups.map((entry) => (
            <button
              type="button"
              className="settings-category-card"
              key={entry.id}
              onClick={() => choose(entry.id)}
              ref={(element) => {
                if (element) overviewButtons.current.set(entry.id, element);
                else overviewButtons.current.delete(entry.id);
              }}
            >
              <span className="settings-category-icon">
                <Icon name={entry.icon} />
              </span>
              <span className="settings-category-copy">
                <strong>{SETTINGS_GROUP_LABELS[entry.id]}</strong>
                <span>{entry.description}</span>
              </span>
              <Icon name="chevron-right" />
            </button>
          ))}
        </nav>
      </div>

      <div className="settings-workspace" hidden={!group}>
        <nav className="settings-section-nav" aria-label="Settings sections">
          <div className="settings-section-links">
            {groups.map((entry) => (
              <button
                type="button"
                key={entry.id}
                aria-current={selected === entry.id ? 'page' : undefined}
                onClick={() => choose(entry.id)}
              >
                <Icon name={entry.icon} />
                {SETTINGS_GROUP_LABELS[entry.id]}
              </button>
            ))}
          </div>
        </nav>
        <div className="settings-section-content">
          {/* The screen's header shows the name; this one is read out and takes the focus. */}
          <header className="settings-section-heading sr-only">
            <h2 ref={heading} tabIndex={-1}>
              {group ? SETTINGS_GROUP_LABELS[group.id] : ''}
            </h2>
          </header>
          {groups.map((entry) => (
            <PanelShown.Provider key={entry.id} value={shown && selected === entry.id}>
              <div data-settings-group={entry.id} hidden={selected !== entry.id}>
                {entry.content}
              </div>
            </PanelShown.Provider>
          ))}
        </div>
      </div>
    </div>
  );
}
