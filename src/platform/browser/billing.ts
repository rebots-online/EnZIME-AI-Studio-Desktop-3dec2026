/**
 * Browser billing: RevenueCat's web SDK, with the server's `/api/billing`
 * addresses for the signed offline lease when a server is present.
 */
import type { Offering } from '@revenuecat/purchases-js';
import type { BillingPackage, BillingPort, EntitlementSync, PurchaseOutcome } from '../ports';
import {
  BillingPackageOption,
  executeRevenueCatPurchase,
  fetchBillingRuntimeConfig,
  identifyRevenueCatUser,
  loadBillingOfferings,
  presentRevenueCatPaywall,
  syncCustomerEntitlement,
  trackCustomPaywallShown,
} from './revenuecat';

const OFF_SENTENCE =
  'Buying is switched off in this build, so nothing was charged and nothing changed.';

/** What the last `offerings` call returned, kept so a purchase can find its store package. */
let lastPackages: BillingPackageOption[] = [];
let lastOffering: Offering | null = null;
let lastCreditOffering: Offering | null = null;

function toPortPackage(option: BillingPackageOption): BillingPackage {
  return {
    identifier: option.identifier,
    productId: option.productId,
    title: option.title,
    subtitle: option.subtitle,
    formattedPrice: option.formattedPrice,
    periodLabel: option.periodLabel,
    isAnnual: option.isAnnual,
    badge: option.badge,
  };
}

export const browserBilling: BillingPort = {
  async config() {
    const cfg = await fetchBillingRuntimeConfig();
    return {
      mode: cfg.webBillingEnabled || cfg.serverVerificationEnabled ? 'live' : 'preview',
      entitlementIds: cfg.entitlementIds,
      offeringId: cfg.offeringId,
      hasHostedPaywall: Boolean(lastOffering?.hasPaywall),
      liveKey: cfg.isLiveKey,
    };
  },

  async offerings(appUserId) {
    const loaded = await loadBillingOfferings(appUserId);
    lastPackages = [...loaded.packages, ...loaded.creditPackages];
    lastOffering = loaded.offering;
    lastCreditOffering = loaded.creditOffering;
    return {
      packages: loaded.packages.map(toPortPackage),
      creditPackages: loaded.creditPackages.map(toPortPackage),
      hasHostedPaywall: loaded.hasDashboardPaywall,
      hasCreditsPaywall: Boolean(loaded.creditOffering?.hasPaywall),
      error: loaded.error,
    };
  },

  async purchase(appUserId, packageIdentifier, customerEmail): Promise<PurchaseOutcome> {
    const cfg = await fetchBillingRuntimeConfig();
    if (!cfg.webBillingEnabled) return { ok: false, error: OFF_SENTENCE };
    const pkg = lastPackages.find((option) => option.identifier === packageIdentifier);
    if (!pkg?.isLiveRcPackage || !pkg.rcPackage) {
      return { ok: false, error: 'That plan is not on sale in this build, so nothing was charged.' };
    }
    return executeRevenueCatPurchase({ appUserId, pkg, customerEmail });
  },

  async restore(appUserId) {
    return browserBilling.syncEntitlement(appUserId);
  },

  async syncEntitlement(appUserId): Promise<EntitlementSync> {
    const cfg = await fetchBillingRuntimeConfig();
    if (!cfg.webBillingEnabled && !cfg.serverVerificationEnabled) {
      return { ok: false, mode: 'preview', verified: false, error: OFF_SENTENCE };
    }
    return syncCustomerEntitlement(appUserId);
  },

  identify(newAppUserId) {
    return identifyRevenueCatUser(newAppUserId);
  },

  trackPaywallShown(appUserId, placement) {
    const offering = placement === 'ai_credits_cross_sell' ? lastCreditOffering : lastOffering;
    trackCustomPaywallShown(appUserId, offering, `enzime_${placement}`).catch(() => {
      // Telling the store a screen was shown never holds the screen up.
    });
  },
};

export function presentBrowserPaywall(
  appUserId: string,
  opts?: { which?: 'plans' | 'credits'; htmlTarget?: HTMLElement; customerEmail?: string }
): Promise<PurchaseOutcome> {
  return presentRevenueCatPaywall({
    appUserId,
    offering: opts?.which === 'credits' ? lastCreditOffering : lastOffering,
    htmlTarget: opts?.htmlTarget,
    customerEmail: opts?.customerEmail,
  });
}
