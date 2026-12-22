/**
 * What the assistant sells through Google Play: credit for online answers, and
 * the on-device assistant. Titles and prices come from the store as they are.
 */
import { invoke } from '@tauri-apps/api/core';
import type { AssistantOffer, AssistantStorePort } from '../ports';

interface StorePackage {
  identifier: string;
  productId: string;
  title: string;
  description: string;
  formattedPrice: string;
  periodIso?: string;
}

const OFFERINGS: Array<{ kind: AssistantOffer['kind']; offeringId: string }> = [
  { kind: 'credit', offeringId: import.meta.env.REVENUECAT_OFFERING_CREDITS },
  { kind: 'on_device', offeringId: import.meta.env.REVENUECAT_OFFERING_LOCAL_AI },
];

const PERIODS: Record<string, string> = { P1Y: 'per year', P1M: 'per month', P6M: 'every 6 months', P3M: 'every 3 months' };

/** Offers Play has on sale. One that is missing or can't be reached is left out. */
export async function playOffers(appUserId: string): Promise<AssistantOffer[]> {
  await invoke('store_configure', { appUserId });
  const lists = await Promise.all(
    OFFERINGS.map(async ({ kind, offeringId }) => {
      const offering = await invoke<{ packages: StorePackage[] }>('store_offerings', { offeringId }).catch(() => null);
      return (offering?.packages ?? []).map(
        (pkg): AssistantOffer => ({
          kind,
          identifier: pkg.identifier,
          title: pkg.title,
          subtitle: pkg.description,
          formattedPrice: pkg.formattedPrice,
          periodLabel: pkg.periodIso ? (PERIODS[pkg.periodIso] ?? 'subscription') : 'once',
        })
      );
    })
  );
  return lists.flat();
}

export const buyPlayOffer: AssistantStorePort['buy'] = async (appUserId, offer) => {
  try {
    await invoke('store_configure', { appUserId });
    await invoke('store_purchase', {
      offeringId: OFFERINGS.find((o) => o.kind === offer.kind)!.offeringId,
      packageId: offer.identifier,
    });
    return { ok: true };
  } catch (raw) {
    const text = String(raw);
    if (text.startsWith('store_cancelled')) return { ok: false, cancelled: true, error: 'Closed without buying. Nothing was charged.' };
    if (text.startsWith('store_unavailable')) return { ok: false, error: 'Google Play did not offer this. Nothing was charged.' };
    return { ok: false, error: 'Payment status is unknown. Check Google Play before trying again.' };
  }
};
