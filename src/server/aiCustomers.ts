/**
 * What a customer owns, read from RevenueCat (API v2): payments toward hosted
 * AI, the on-device purchase and the updates subscription. RevenueCat decides;
 * nothing the app claims is used.
 */
import type { PaidPurchase } from './aiLedger.ts';
import { setting } from './env.ts';

export interface CustomerHoldings {
  /** The id asked about and the ids RevenueCat keeps for the same customer. */
  customerIds: string[];
  credits: PaidPurchase[];
  onDevice: { purchasedAtIso: string | null; updates: boolean };
}

export class CustomerError extends Error {}

interface Page<T> {
  items: T[];
  next_page: string | null;
}
interface Entitlements {
  items?: { lookup_key?: string }[];
}
interface Purchase {
  id: string;
  customer_id: string;
  product_id: string;
  purchased_at: number;
  revenue_in_usd: { gross: number } | null;
  status: string;
  environment: string;
  entitlements?: Entitlements;
}
interface Subscription {
  gives_access: boolean;
  environment: string;
  entitlements?: Entitlements;
}
interface Offering {
  lookup_key: string;
  packages?: { items?: { products?: { items?: { product?: { id?: string } }[] } }[] };
}

const TIMEOUT_MS = 12_000;
const PRODUCTS_FRESH_MS = 10 * 60 * 1000;
let creditProducts: { ids: Set<string>; atMs: number } | null = null;

export function customersConfigured(): boolean {
  return Boolean(setting('REVENUECAT_PROJECT_ID') && setting('REVENUECAT_V2_SECRET_KEY'));
}

async function everyPage<T>(first: string): Promise<T[]> {
  const base = new URL(setting('REVENUECAT_API_URL') || 'https://api.revenuecat.com/v2');
  const out: T[] = [];
  // `next_page` is a path that already carries the API version.
  let next: string | null = `${base.pathname.replace(/\/+$/, '')}${first}`;
  while (next) {
    let resp: Response;
    try {
      resp = await fetch(new URL(next, base.origin), {
        headers: { Authorization: `Bearer ${setting('REVENUECAT_V2_SECRET_KEY')}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new CustomerError('RevenueCat could not be reached');
    }
    if (resp.status === 404) return out;
    if (!resp.ok) throw new CustomerError(`RevenueCat answered HTTP ${resp.status}`);
    const page = (await resp.json()) as Page<T>;
    out.push(...page.items);
    next = page.next_page;
  }
  return out;
}

const project = () => `/projects/${encodeURIComponent(setting('REVENUECAT_PROJECT_ID'))}`;

/** RevenueCat's ids of the products sold in the credits offering. */
async function creditProductIds(): Promise<Set<string>> {
  if (creditProducts && Date.now() - creditProducts.atMs < PRODUCTS_FRESH_MS) return creditProducts.ids;
  const offerings = await everyPage<Offering>(
    `${project()}/offerings?limit=100&expand=items.package&expand=items.package.product`
  );
  const ids = new Set<string>();
  for (const offering of offerings) {
    if (offering.lookup_key !== setting('REVENUECAT_OFFERING_CREDITS')) continue;
    for (const pack of offering.packages?.items ?? []) {
      for (const entry of pack.products?.items ?? []) if (entry.product?.id) ids.add(entry.product.id);
    }
  }
  creditProducts = { ids, atMs: Date.now() };
  return ids;
}

const grants = (held: { entitlements?: Entitlements }, lookupKey: string): boolean =>
  Boolean(lookupKey) && Boolean(held.entitlements?.items?.some((e) => e.lookup_key === lookupKey));

export async function readHoldings(appUserId: string): Promise<CustomerHoldings> {
  const customer = `${project()}/customers/${encodeURIComponent(appUserId)}`;
  const [products, purchases, subscriptions] = await Promise.all([
    creditProductIds(),
    everyPage<Purchase>(`${customer}/purchases?limit=100`),
    everyPage<Subscription>(`${customer}/subscriptions?limit=100`),
  ]);
  // A test purchase moves no money, so it buys nothing unless the operator says so.
  const counts = (held: { environment: string }) =>
    held.environment === 'production' || setting('APP_HOSTED_AI_ACCEPT_TEST_PURCHASES') === 'true';
  const real = purchases.filter(counts);
  const localAi = real
    .filter((p) => p.status === 'owned' && grants(p, setting('REVENUECAT_ENTITLEMENT_LOCAL_AI')))
    .map((p) => p.purchased_at);
  return {
    customerIds: [...new Set([appUserId, ...real.map((p) => p.customer_id)])],
    credits: real
      .filter((p) => products.has(p.product_id))
      .map((p) => ({
        purchaseId: p.id,
        grossUsd: Number(p.revenue_in_usd?.gross ?? 0) || 0,
        owned: p.status === 'owned',
      })),
    onDevice: {
      purchasedAtIso: localAi.length > 0 ? new Date(Math.max(...localAi)).toISOString() : null,
      updates: subscriptions.some(
        (s) => counts(s) && s.gives_access && grants(s, setting('REVENUECAT_ENTITLEMENT_LOCAL_AI_UPDATES'))
      ),
    },
  };
}
