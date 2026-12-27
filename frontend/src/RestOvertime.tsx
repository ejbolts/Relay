import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { OutlineRipple } from './OutlineRipple';
import { restOvertimeLabel } from './restComplete';

// Shown on the workout and, while it is minimised, on the tab bar, which opens with the app.

/**
 * The bell icon, ringing in short bursts, and a pulse from the edge of the button that holds it
 * (both still when motion is reduced).
 */
export function RingingBell() {
  return (
    <>
      <OutlineRipple />
      <span className="ringing-bell" aria-hidden="true">
        <Icon name="bell" />
      </span>
    </>
  );
}

/** Time since the rest ended, such as "+0:12", updated every second. */
export function RestOvertime({ endedAt, className }: { endedAt: number; className?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <strong className={className}>{restOvertimeLabel(endedAt, now)}</strong>;
}
