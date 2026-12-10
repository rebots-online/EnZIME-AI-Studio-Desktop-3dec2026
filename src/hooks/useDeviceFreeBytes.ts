import { useEffect, useState } from 'react';
import { platform } from '../platform';

/**
 * Free storage where books are kept, in bytes, or null when the device does not say.
 * Re-reads when `refreshKey` changes (for example after a book is added or removed).
 */
export function useDeviceFreeBytes(refreshKey: unknown = 0): number | null {
  const [freeBytes, setFreeBytes] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    platform.space
      .freeBytes()
      .then((free) => {
        if (!cancelled && free && free > 0) setFreeBytes(free);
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
