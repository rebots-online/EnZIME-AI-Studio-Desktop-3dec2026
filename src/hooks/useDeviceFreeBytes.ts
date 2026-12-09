import { useEffect, useState } from 'react';

/**
 * Free storage the browser reports for this app, in bytes, or null when the device does not say.
 * Re-reads when `refreshKey` changes (for example after a book is added or removed).
 */
export function useDeviceFreeBytes(refreshKey: unknown = 0): number | null {
  const [freeBytes, setFreeBytes] = useState<number | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return;
    let cancelled = false;
    navigator.storage
      .estimate()
      .then((estimate) => {
        const free = Math.max(0, (estimate.quota ?? 0) - (estimate.usage ?? 0));
        if (!cancelled && free > 0) setFreeBytes(free);
      })
      .catch(() => {
        // The device declined to report storage; callers show a plain fallback.
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return freeBytes;
}
