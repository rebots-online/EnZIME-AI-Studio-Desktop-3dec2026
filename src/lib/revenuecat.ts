import type {
  CustomerInfo,
  EntitlementInfo,
  Offering,
  Package,
  Purchases,
} from '@revenuecat/purchases-js';
import type { EntitlementTier, OfflineEntitlementLease } from '../types/enzime';

type PurchasesSdkModule = typeof import('@revenuecat/purchases-js');
let cachedSdkModulePromise: Promise<PurchasesSdkModule> | null = null;

function loadPurchasesSdk(): Promise<PurchasesSdkModule> {
  if (!cachedSdkModulePromise) {
    cachedSdkModulePromise = import('@revenuecat/purchases-js');
  }
  return cachedSdkModulePromise;
}

export interface BillingRuntimeConfig {
  mode: 'live' | 'preview';
  isLiveKey?: boolean;
  webBillingEnabled: boolean;
  webPublicApiKey: string | null;
  serverVerificationEnabled: boolean;
  webhookConfigured: boolean;
  entitlementIds: {
    proLite: string;
    localAi: string;
  };
  offeringId: string;
  webhookEndpointPath: string;
  leasePublicKeySpkiB64: string | null;
}

export interface BillingPackageOption {
  id: string;
  identifier: string;
  productId: string;
  title: string;
  subtitle: string;
  formattedPrice: string;
  periodLabel: string;
  badge?: string;
  isAnnual: boolean;
  isLiveRcPackage: boolean;
  rcPackage?: Package;
}

export interface SyncedEntitlementResult {
  ok: boolean;
  mode: 'live' | 'webhook_cache' | 'preview' | 'offline';
  verified: boolean;
  tier?: EntitlementTier;
  provider?: 'revenuecat_play' | 'revenuecat_web' | 'free';
  productId?: string | null;
  entitlementId?: string | null;
  store?: string | null;
  managementUrl?: string | null;
  willRenew?: boolean;
  isSandbox?: boolean;
  verifiedAtIso?: string;
  subscriptionExpiresAtIso?: string | null;
  graceExpiresAtIso?: string;
  hostedAiCreditsCents?: number;
  offlineLease?: OfflineEntitlementLease | null;
  message?: string;
  error?: string;
}

export const PREVIEW_FALLBACK_PACKAGES: BillingPackageOption[] = [
  {
    id: 'pro_prepper_lite_annual',
    identifier: '$rc_annual',
    productId: 'pro_prepper_lite_annual',
    title: 'Annual',
    subtitle: 'Full DynDon resizing, unlimited rich notes & curated off-grid packs',
    formattedPrice: '$44.99',
    periodLabel: 'per year ($3.75/mo)',
    badge: 'SAVE 25%',
    isAnnual: true,
    isLiveRcPackage: false,
  },
  {
    id: 'pro_prepper_lite_monthly',
    identifier: '$rc_monthly',
    productId: 'pro_prepper_lite_monthly',
    title: 'Monthly',
    subtitle: 'Cancel anytime — downloaded books & notes always stay yours offline',
    formattedPrice: '$4.99',
    periodLabel: 'per month',
    isAnnual: false,
    isLiveRcPackage: false,
  },
  {
    id: 'pro_prepper_lite_lifetime',
    identifier: '$rc_lifetime',
    productId: 'pro_prepper_lite_lifetime',
    title: 'Lifetime Field Pass',
    subtitle: 'One-time purchase — permanent Pro-Prepper Pro Lite tools offline',
    formattedPrice: '$99.99',
    periodLabel: 'one-time',
    badge: 'LIFETIME',
    isAnnual: true,
    isLiveRcPackage: false,
  },
];

export type PaywallPlacement =
  | 'topbar_upgrade'
  | 'home_vault_upsell'
  | 'catalog_pre_dyndon'
  | 'catalog_pro_pack'
  | 'dyndon_planner'
  | 'reader_rich_notes'
  | 'notes_backup_cross_sell'
  | 'excerpt_studio_upsell'
  | 'library_stitch_upsell'
  | 'storage_sd_cross_sell'
  | 'zim_author_studio'
  | 'lifetime_cross_sell'
  | 'ai_credits_cross_sell'
  | 'settings_account';

export const PREVIEW_AI_CREDIT_PACKAGES: BillingPackageOption[] = [
  {
    id: 'credits_5',
    identifier: 'credits_5',
    productId: 'enzime_ai_credits_5',
    title: '$5 Hosted AI Credit Pack',
    subtitle: 'Prepaid zero-subsidy balance (~40–80 cited research queries). Never expires.',
    formattedPrice: '$5.00',
    periodLabel: 'one-time pack',
    isAnnual: false,
    isLiveRcPackage: false,
  },
  {
    id: 'credits_20',
    identifier: 'credits_20',
    productId: 'enzime_ai_credits_20',
    title: '$20 Hosted AI Credit Pack',
    subtitle: 'Prepaid zero-subsidy balance (~160–320 cited research queries). Never expires.',
    formattedPrice: '$20.00',
    periodLabel: 'one-time pack',
    badge: 'POPULAR',
    isAnnual: false,
    isLiveRcPackage: false,
  },
];

const APP_USER_ID_RE = /^[a-zA-Z0-9._:@$-]{3,128}$/;
const GRACE_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

let cachedConfig: BillingRuntimeConfig | null = null;
let configuredApiKey: string | null = null;
let configuredUserId: string | null = null;

export function isValidAppUserId(raw: string): boolean {
  const trimmed = raw.trim();
  return APP_USER_ID_RE.test(trimmed) && !trimmed.includes('..');
}

export function sanitizeExternalHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function fetchBillingRuntimeConfig(force = false): Promise<BillingRuntimeConfig> {
  if (cachedConfig && !force) return cachedConfig;

  const fallback: BillingRuntimeConfig = {
    mode: 'preview',
    webBillingEnabled: false,
    webPublicApiKey: null,
    serverVerificationEnabled: false,
    webhookConfigured: false,
    entitlementIds: {
      proLite: 'pro_lite',
      localAi: 'pro_plus_local_ai',
    },
    offeringId: 'default',
    webhookEndpointPath: '/api/billing/webhook',
    leasePublicKeySpkiB64: null,
  };

  try {
    const resp = await fetch('/api/billing/config', {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      cachedConfig = fallback;
      return fallback;
    }
    const data = (await resp.json()) as Partial<BillingRuntimeConfig>;
    cachedConfig = {
      ...fallback,
      ...data,
      entitlementIds: {
        proLite: data.entitlementIds?.proLite || 'pro_lite',
        localAi: data.entitlementIds?.localAi || 'pro_plus_local_ai',
      },
    };
    return cachedConfig;
  } catch {
    cachedConfig = fallback;
    return fallback;
  }
}

export async function ensureRevenueCatConfigured(
  appUserId: string
): Promise<{ instance: Purchases | null; config: BillingRuntimeConfig }> {
  const config = await fetchBillingRuntimeConfig();
  const apiKey = config.webPublicApiKey;
  if (!apiKey) {
    return { instance: null, config };
  }

  try {
    const { Purchases } = await loadPurchasesSdk();
    if (Purchases.isConfigured()) {
      const instance = Purchases.getSharedInstance();
      if (configuredApiKey === apiKey) {
        if (configuredUserId && configuredUserId !== appUserId) {
          await instance.changeUser(appUserId);
          configuredUserId = appUserId;
        }
        return { instance, config };
      }
      instance.close();
    }

    const instance = Purchases.configure({
      apiKey,
      appUserId,
    });
    configuredApiKey = apiKey;
    configuredUserId = appUserId;
    return { instance, config };
  } catch (err) {
    console.warn('RevenueCat Web SDK initialization warning:', err);
    return { instance: null, config };
  }
}

function mapPackagePeriodLabel(pkg: Package): { periodLabel: string; isAnnual: boolean; badge?: string } {
  switch (pkg.packageType) {
    case '$rc_annual':
      return { periodLabel: 'per year', isAnnual: true, badge: 'BEST VALUE' };
    case '$rc_monthly':
      return { periodLabel: 'per month', isAnnual: false };
    case '$rc_six_month':
      return { periodLabel: 'every 6 months', isAnnual: false };
    case '$rc_three_month':
      return { periodLabel: 'every 3 months', isAnnual: false };
    case '$rc_weekly':
      return { periodLabel: 'per week', isAnnual: false };
    case '$rc_lifetime':
      return { periodLabel: 'one-time lifetime', isAnnual: true, badge: 'LIFETIME' };
    default: {
      const dur = pkg.product.normalPeriodDuration;
      if (dur === 'P1Y') return { periodLabel: 'per year', isAnnual: true, badge: 'BEST VALUE' };
      if (dur === 'P1M') return { periodLabel: 'per month', isAnnual: false };
      return { periodLabel: 'subscription', isAnnual: false };
    }
  }
}

export async function loadBillingOfferings(appUserId: string): Promise<{
  packages: BillingPackageOption[];
  offering: Offering | null;
  creditPackages: BillingPackageOption[];
  creditOffering: Offering | null;
  hasDashboardPaywall: boolean;
  isLive: boolean;
  config: BillingRuntimeConfig;
  error?: string;
}> {
  const { instance, config } = await ensureRevenueCatConfigured(appUserId);
  if (!instance) {
    return {
      packages: PREVIEW_FALLBACK_PACKAGES,
      offering: null,
      creditPackages: PREVIEW_AI_CREDIT_PACKAGES,
      creditOffering: null,
      hasDashboardPaywall: false,
      isLive: false,
      config,
    };
  }

  const mapRcPackage = (pkg: Package): BillingPackageOption => {
    const { periodLabel, isAnnual, badge } = mapPackagePeriodLabel(pkg);
    const formattedPrice =
      pkg.product.price?.formattedPrice || pkg.product.currentPrice?.formattedPrice || '$4.99';
    return {
      id: pkg.identifier,
      identifier: pkg.identifier,
      productId: pkg.product.identifier,
      title: pkg.product.title || (isAnnual ? 'Pro-Prepper Pro Lite · Annual' : 'Pro-Prepper Pro Lite'),
      subtitle:
        pkg.product.description ||
        'Unlimited DynDon archive resizing, rich annotations & curated Pro-Prepper packs',
      formattedPrice,
      periodLabel,
      badge,
      isAnnual,
      isLiveRcPackage: true,
      rcPackage: pkg,
    };
  };

  try {
    const offerings = await instance.getOfferings();
    const targetOffering =
      (config.offeringId && offerings.all[config.offeringId]) || offerings.current;
    const creditOffering = offerings.all['ai_credits'] ?? null;
    const creditPackages =
      creditOffering && creditOffering.availablePackages.length > 0
        ? creditOffering.availablePackages.map((pkg) => ({
            ...mapRcPackage(pkg),
            periodLabel: 'one-time pack',
          }))
        : PREVIEW_AI_CREDIT_PACKAGES;

    if (!targetOffering || targetOffering.availablePackages.length === 0) {
      return {
        packages: PREVIEW_FALLBACK_PACKAGES,
        offering: targetOffering ?? null,
        creditPackages,
        creditOffering,
        hasDashboardPaywall: Boolean(targetOffering?.hasPaywall),
        isLive: true,
        config,
        error:
          'No packages are attached to the active RevenueCat offering yet. Run npm run revenuecat:provision or attach products to the "default" offering in your RevenueCat Dashboard.',
      };
    }

    const mapped: BillingPackageOption[] = targetOffering.availablePackages.map(mapRcPackage);

    // Put Annual first, Monthly second, Lifetime third for clean paywall hierarchy
    const rankPkg = (p: BillingPackageOption) =>
      p.identifier === '$rc_annual' ? 0 : p.identifier === '$rc_monthly' ? 1 : p.identifier === '$rc_lifetime' ? 2 : 3;
    mapped.sort((a, b) => rankPkg(a) - rankPkg(b));

    return {
      packages: mapped,
      offering: targetOffering,
      creditPackages,
      creditOffering,
      hasDashboardPaywall: Boolean(targetOffering.hasPaywall),
      isLive: true,
      config,
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Unable to fetch live RevenueCat offerings right now.';
    return {
      packages: PREVIEW_FALLBACK_PACKAGES,
      offering: null,
      creditPackages: PREVIEW_AI_CREDIT_PACKAGES,
      creditOffering: null,
      hasDashboardPaywall: false,
      isLive: true,
      config,
      error: msg,
    };
  }
}

export async function trackCustomPaywallShown(
  appUserId: string,
  offering: Offering | null,
  paywallId = 'enzime_pro_lite_paywall'
): Promise<void> {
  const { instance } = await ensureRevenueCatConfigured(appUserId);
  if (!instance) return;
  try {
    instance.trackCustomPaywallImpression({
      paywallId,
      ...(offering ? { offering } : {}),
    });
  } catch {
    // Non-blocking analytics call
  }
}

export async function presentRevenueCatPaywall(params: {
  appUserId: string;
  offering?: Offering | null;
  htmlTarget?: HTMLElement;
  customerEmail?: string;
}): Promise<
  | { ok: true; cancelled?: false; result: SyncedEntitlementResult }
  | { ok: false; cancelled?: boolean; error: string }
> {
  const { instance, config } = await ensureRevenueCatConfigured(params.appUserId);
  if (!instance) {
    return {
      ok: false,
      error: 'RevenueCat Web Billing is not configured yet.',
    };
  }

  try {
    const cleanEmail = params.customerEmail?.trim() || undefined;
    const paywallResult = await instance.presentPaywall({
      ...(params.offering ? { offering: params.offering } : {}),
      ...(params.htmlTarget ? { htmlTarget: params.htmlTarget } : {}),
      ...(cleanEmail ? { customerEmail: cleanEmail } : {}),
    });

    const sdkMapped = mapCustomerInfoToResult(paywallResult.customerInfo, config);
    const serverSynced = await syncSubscriberFromServer(params.appUserId);
    if (serverSynced.verified) {
      return {
        ok: true,
        result: {
          ...serverSynced,
          managementUrl: serverSynced.managementUrl || sdkMapped.managementUrl || null,
        },
      };
    }

    return { ok: true, result: sdkMapped };
  } catch (err) {
    const maybeErr = err as { errorCode?: number; message?: string } | null;
    if (maybeErr && maybeErr.errorCode === 1) {
      return { ok: false, cancelled: true, error: 'Paywall closed.' };
    }
    const msg =
      err instanceof Error ? err.message : 'Unable to present the RevenueCat Paywall right now.';
    return { ok: false, error: msg };
  }
}

function mapCustomerInfoToResult(
  info: CustomerInfo,
  config: BillingRuntimeConfig
): SyncedEntitlementResult {
  const active = info.entitlements.active ?? {};
  const now = new Date();
  const graceExpiresAtIso = new Date(now.getTime() + GRACE_PERIOD_MS).toISOString();

  const localAiAliases = [config.entitlementIds.localAi, 'pro_plus_local_ai', 'local_ai'];
  const proLiteAliases = [config.entitlementIds.proLite, 'pro_lite', 'pro_prepper_lite', 'pro'];

  let resolvedTier: EntitlementTier = 'free';
  let matchedEntitlement: EntitlementInfo | null = null;

  for (const key of localAiAliases) {
    if (active[key]?.isActive) {
      resolvedTier = 'pro_plus_local_ai';
      matchedEntitlement = active[key];
      break;
    }
  }

  if (!matchedEntitlement) {
    for (const key of proLiteAliases) {
      if (active[key]?.isActive) {
        resolvedTier = 'pro_lite';
        matchedEntitlement = active[key];
        break;
      }
    }
  }

  if (!matchedEntitlement) {
    const firstActive = Object.values(active).find((e) => e.isActive);
    if (firstActive) {
      resolvedTier = 'pro_lite';
      matchedEntitlement = firstActive;
    }
  }

  const store = matchedEntitlement?.store ? String(matchedEntitlement.store) : null;
  const provider: 'revenuecat_play' | 'revenuecat_web' | 'free' =
    resolvedTier === 'free'
      ? 'free'
      : store === 'play_store' || store === 'amazon'
      ? 'revenuecat_play'
      : 'revenuecat_web';

  return {
    ok: true,
    mode: 'live',
    verified: true,
    tier: resolvedTier,
    provider,
    productId: matchedEntitlement?.productIdentifier ?? null,
    entitlementId: matchedEntitlement?.identifier ?? null,
    store,
    managementUrl: sanitizeExternalHttpsUrl(info.managementURL),
    willRenew: matchedEntitlement?.willRenew ?? false,
    isSandbox: matchedEntitlement?.isSandbox ?? false,
    verifiedAtIso: now.toISOString(),
    subscriptionExpiresAtIso: matchedEntitlement?.expirationDate
      ? matchedEntitlement.expirationDate.toISOString()
      : null,
    graceExpiresAtIso,
  };
}

export async function syncSubscriberFromServer(appUserId: string): Promise<SyncedEntitlementResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      mode: 'offline',
      verified: false,
      error: 'You are currently offline. Your existing offline lease remains active.',
    };
  }

  try {
    const resp = await fetch('/api/billing/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ appUserId }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      mode?: 'live' | 'webhook_cache' | 'preview';
      verified?: boolean;
      message?: string;
      error?: string;
      subscriber?: {
        tier: EntitlementTier;
        provider: 'revenuecat_play' | 'revenuecat_web' | 'free';
        productId?: string | null;
        entitlementId?: string | null;
        store?: string | null;
        managementUrl?: string | null;
        willRenew?: boolean;
        isSandbox?: boolean;
        verifiedAtIso?: string;
        subscriptionExpiresAtIso?: string | null;
        graceExpiresAtIso?: string;
        hostedAiCreditsCents?: number;
      };
      lease?: OfflineEntitlementLease;
    };

    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        mode: 'live',
        verified: false,
        error: data.error || `Entitlement sync failed (HTTP ${resp.status}).`,
      };
    }

    if (!data.verified || !data.subscriber) {
      return {
        ok: true,
        mode: data.mode || 'preview',
        verified: false,
        message: data.message,
      };
    }

    return {
      ok: true,
      mode: data.mode || 'live',
      verified: true,
      tier: data.subscriber.tier,
      provider: data.subscriber.provider,
      productId: data.subscriber.productId ?? null,
      entitlementId: data.subscriber.entitlementId ?? null,
      store: data.subscriber.store ?? null,
      managementUrl: sanitizeExternalHttpsUrl(data.subscriber.managementUrl),
      willRenew: Boolean(data.subscriber.willRenew),
      isSandbox: Boolean(data.subscriber.isSandbox),
      verifiedAtIso: data.subscriber.verifiedAtIso ?? new Date().toISOString(),
      subscriptionExpiresAtIso: data.subscriber.subscriptionExpiresAtIso ?? null,
      graceExpiresAtIso: data.subscriber.graceExpiresAtIso,
      hostedAiCreditsCents: data.subscriber.hostedAiCreditsCents,
      offlineLease: data.lease ?? null,
    };
  } catch {
    return {
      ok: false,
      mode: 'offline',
      verified: false,
      error: 'Could not reach the billing server. Your offline library remains available.',
    };
  }
}

export async function syncCustomerEntitlement(appUserId: string): Promise<SyncedEntitlementResult> {
  const { instance, config } = await ensureRevenueCatConfigured(appUserId);

  let sdkResult: SyncedEntitlementResult | null = null;
  if (instance) {
    try {
      const customerInfo = await instance.getCustomerInfo();
      sdkResult = mapCustomerInfoToResult(customerInfo, config);
    } catch (err) {
      console.warn('RevenueCat getCustomerInfo warning:', err);
    }
  }

  const serverResult = await syncSubscriberFromServer(appUserId);

  if (serverResult.verified) {
    return {
      ...serverResult,
      managementUrl: serverResult.managementUrl || sdkResult?.managementUrl || null,
    };
  }

  if (sdkResult?.verified) {
    return sdkResult;
  }

  return serverResult;
}

export async function executeRevenueCatPurchase(params: {
  appUserId: string;
  pkg: BillingPackageOption;
  customerEmail?: string;
}): Promise<
  | { ok: true; cancelled?: false; result: SyncedEntitlementResult }
  | { ok: false; cancelled?: boolean; error: string }
> {
  const { instance, config } = await ensureRevenueCatConfigured(params.appUserId);
  if (!instance || !params.pkg.rcPackage) {
    return {
      ok: false,
      error: 'Live RevenueCat Web Billing is not configured in this environment yet.',
    };
  }

  try {
    const cleanEmail = params.customerEmail?.trim() || undefined;
    const purchaseResult = await instance.purchase({
      rcPackage: params.pkg.rcPackage,
      ...(cleanEmail ? { customerEmail: cleanEmail } : {}),
    });

    const sdkMapped = mapCustomerInfoToResult(purchaseResult.customerInfo, config);
    // Mint a server-verified Ed25519 offline grace lease if server secret is configured
    const serverSynced = await syncSubscriberFromServer(params.appUserId);

    if (serverSynced.verified) {
      return {
        ok: true,
        result: {
          ...serverSynced,
          managementUrl: serverSynced.managementUrl || sdkMapped.managementUrl || null,
        },
      };
    }

    return { ok: true, result: sdkMapped };
  } catch (err) {
    const maybeErr = err as { errorCode?: number; message?: string } | null;
    // ErrorCode.UserCancelledError === 1 in @revenuecat/purchases-js
    if (maybeErr && maybeErr.errorCode === 1) {
      return { ok: false, cancelled: true, error: 'Checkout was cancelled.' };
    }
    const msg =
      err instanceof Error ? err.message : 'Checkout could not be completed. Please try again.';
    return { ok: false, error: msg };
  }
}

export async function identifyRevenueCatUser(
  newAppUserId: string
): Promise<SyncedEntitlementResult> {
  const trimmed = newAppUserId.trim();
  if (!isValidAppUserId(trimmed)) {
    return {
      ok: false,
      mode: 'live',
      verified: false,
      error: 'Account ID must be 3–128 characters (letters, numbers, email symbols, _, -, :).',
    };
  }

  const { instance, config } = await ensureRevenueCatConfigured(trimmed);
  let sdkResult: SyncedEntitlementResult | null = null;
  if (instance) {
    try {
      const info = await instance.changeUser(trimmed);
      configuredUserId = trimmed;
      sdkResult = mapCustomerInfoToResult(info, config);
    } catch (err) {
      console.warn('RevenueCat changeUser warning:', err);
    }
  }

  const serverResult = await syncSubscriberFromServer(trimmed);
  if (serverResult.verified) {
    return {
      ...serverResult,
      managementUrl: serverResult.managementUrl || sdkResult?.managementUrl || null,
    };
  }
  if (sdkResult?.verified) {
    return sdkResult;
  }
  return serverResult;
}
