import { PopupDialog } from './PopupDialog';
import type { PrDetail } from './workoutPr';

/** What a live set's PR badge opens: the set's estimated 1RM and bodyweight, and the best it beat. */
export function PrDetailDialog({ detail, onClose }: { detail: PrDetail; onClose: () => void }) {
  return (
    <PopupDialog title={detail.title} size="compact" className="pr-detail-dialog" onClose={onClose}>
      <p className="pr-detail-set">{detail.subtitle}</p>
      <dl className="pr-detail-rows">
        {detail.rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            {row.value && (
              <dd>
                {row.value}
                {row.detail && <small>{row.detail}</small>}
                {row.when && <small>{row.when}</small>}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </PopupDialog>
  );
}
