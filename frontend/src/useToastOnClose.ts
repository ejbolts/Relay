import { useEffect, useRef } from 'react';
import { useToast } from './Toast';

/**
 * A short message for when the calling popup has closed. Over the popup, a toast would cover its
 * title and close button. The last message set is the one shown.
 */
export function useToastOnClose() {
  const { show } = useToast();
  const message = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (message.current) show(message.current);
    },
    [show],
  );
  return message;
}
