/**
 * Billing helpers every screen may use on every target: no store SDK, no network.
 */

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
  | 'lifetime_cross_sell'
  | 'ai_credits_cross_sell'
  | 'zim_author_studio'
  | 'settings_account';

const APP_USER_ID_RE = /^[a-zA-Z0-9._:@$-]{3,128}$/;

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

/** What the screens need to know about the store on this device. */
export interface BillingRuntimeConfig {
  /** `live` when plans can be bought here; `preview` when buying is switched off. */
  mode: 'live' | 'preview';
  /** True when plans can be bought on this device. */
  buyingEnabled: boolean;
  /** True when a purchase charges real money; false in a store sandbox. */
  isLiveKey?: boolean;
  entitlementIds: { proLite: string; localAi: string };
  offeringId: string;
}

/** One plan as the Pro Lite screen lists it. Every field comes from the store. */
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
}
