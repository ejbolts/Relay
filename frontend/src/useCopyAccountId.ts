import { useToast } from './Toast';

/**
 * Copies an account UUID with a toast. Where the clipboard is refused, it selects `shown` (the
 * element showing the UUID) so the person can copy it themselves. Resolves true once copied.
 */
export function useCopyAccountId() {
  const toast = useToast();
  return async function copy(accountId: string, shown: HTMLElement | null): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(accountId);
      toast.show('UUID copied.');
      return true;
    } catch {
      if (shown) {
        const range = document.createRange();
        range.selectNodeContents(shown);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      toast.show('UUID selected. Use your device’s copy action.');
      return false;
    }
  };
}
