import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import type { AppNoticeRows } from '../../../../frontend/src/notificationInbox';
import { pollIntervalMs } from '../../../../frontend/src/pollCadence';
import type { PasswordResetRequest, UsernameReminderRequest } from '../../../../frontend/src/types';
import { onAdminRequestsChanged } from '../../data/adminRequestsSignal';
import { apiGet } from '../../data/api';
import { useOpeningSettled } from '../../data/openingPhase';
import { usePresenceSocketOpen } from '../../data/presenceSocketState';
import { needsSocketCatchUp } from '../../data/socketCatchUp';
import { useUser } from '../../session/SessionProvider';
import { useReleaseNotice } from './useReleaseNotice';
import { useWeeklyReview } from './useWeeklyReview';

const NO_REQUESTS: PasswordResetRequest[] = [];

const ADMIN_REQUESTS = ['admin-requests'] as const;

/**
 * People waiting for an administrator, read from once Home has opened. The presence socket says
 * when either list changes, so while it is open the bell on screen only checks every ten minutes,
 * for requests that expire.
 */
function useAdminRequests<T>(path: string, admin: boolean, focused: boolean) {
  const settled = useOpeningSettled();
  const enabled = admin && settled;
  const socketOpen = usePresenceSocketOpen();
  return useQuery({
    queryKey: [...ADMIN_REQUESTS, path],
    queryFn: ({ signal }) => apiGet<T[]>(path, signal),
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled && focused ? pollIntervalMs('admin_requests', socketOpen) : false,
  });
}

/** Reads both lists again when the socket says they changed, or after it reconnects. */
function useAdminRequestsSignal(enabled: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    return onAdminRequestsChanged((reason) => {
      // Lists read moments ago, as the app opened or came back, are already current.
      const now = Date.now();
      void client.invalidateQueries(
        {
          queryKey: ADMIN_REQUESTS,
          predicate: (query) => reason === 'message' || needsSocketCatchUp(query, now),
        },
        { cancelRefetch: false },
      );
    });
  }, [client, enabled]);
}

/**
 * The bell's notices from the app itself: the running release, last week's review while it's
 * available and, for administrators, password reset and username requests until they're handled.
 */
export function useBellNotices(): { rows: AppNoticeRows; readRelease: () => void } {
  const admin = useUser().is_admin === true;
  const focused = useIsFocused();
  useAdminRequestsSignal(admin);
  const release = useReleaseNotice();
  const review = useWeeklyReview();
  const resets = useAdminRequests<PasswordResetRequest>(
    '/api/admin/password-reset-requests',
    admin,
    focused,
  );
  const usernames = useAdminRequests<UsernameReminderRequest>(
    '/api/admin/username-reminder-requests',
    admin,
    focused,
  );
  return {
    rows: {
      release: release.release ?? undefined,
      releaseUnread: release.noticeUnread,
      weeklyReview: review.notice,
      resetRequests: (admin && resets.data) || NO_REQUESTS,
      usernameRequests: (admin && usernames.data) || NO_REQUESTS,
    },
    readRelease: release.readNotice,
  };
}
