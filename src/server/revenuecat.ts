import crypto from 'crypto';
import express, { Request, Response, Router } from 'express';
import type { EntitlementTier } from '../types/enzime.ts';

export interface SignedEntitlementLeasePayload {
  schema: 'enzime.entitlement.v1';
  appUserId: string;
  tier: EntitlementTier;
  provider: 'revenuecat_play' | 'revenuecat_web' | 'free';
  productId: string | null;
  entitlementId: string | null;
  store: string | null;
  isSandbox: boolean;
  willRenew: boolean;
  issuedAtIso: string;
  subscriptionExpiresAtIso: string | null;
  graceExpiresAtIso: string;
  hostedAiCreditsCents: number;
}

export interface SignedEntitlementLease {
  payload: string;
  signature: string;
  algorithm: 'Ed25519';
  verifiedByServer: boolean;
  issuedAtIso: string;
}

interface WebhookSubscriberRecord {
  appUserId: string;
  tier: EntitlementTier;
  provider: 'revenuecat_play' | 'revenuecat_web' | 'free';
  productId: string | null;
  entitlementId: string | null;
  store: string | null;
  isSandbox: boolean;
  willRenew: boolean;
  subscriptionExpiresAtIso: string | null;
  hostedAiCreditsCents: number;
  lastEventType: string;
  updatedAtIso: string;
}

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const APP_USER_ID_RE = /^[a-zA-Z0-9._:@$-]{3,128}$/;
// Accepts official RevenueCat Web Billing public keys (live rcb_, strp_, pddl_ and sandbox rcb_sb_, test_)
// Explicitly rejects secret keys (sk_, dk_) so server secrets can never leak to browsers.
const PUBLIC_WEB_KEY_RE = /^(rcb_|rcb_sb_|strp_|pddl_|test_)[a-zA-Z0-9_-]{8,128}$/;
const GRACE_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PROCESSED_WEBHOOK_IDS = 5000;

const CREDIT_PACK_CENTS_BY_PRODUCT: Record<string, number> = {
  enzime_ai_credits_5: 500,
  enzime_ai_credits_10: 1000,
  enzime_ai_credits_20: 2000,
  hosted_ai_credits_500: 500,
  hosted_ai_credits_2000: 2000,
};

function getEntitlementConfig() {
  const proLiteId = (process.env.REVENUECAT_ENTITLEMENT_PRO_LITE || 'pro_lite').trim();
  const localAiId = (process.env.REVENUECAT_ENTITLEMENT_LOCAL_AI || 'pro_plus_local_ai').trim();
  const offeringId = (process.env.REVENUECAT_OFFERING_ID || 'default').trim();
  return { proLiteId, localAiId, offeringId };
}

function getServerSecretKey(): string {
  return (
    process.env.REVENUECAT_SECRET_KEY ||
    process.env.REVENUECAT_API_KEY ||
    ''
  ).trim();
}

function getSafeWebPublicKey(): string | null {
  const raw = (
    process.env.REVENUECAT_WEB_PUBLIC_KEY ||
    process.env.REVENUECAT_PUBLIC_KEY ||
    process.env.VITE_REVENUECAT_WEB_PUBLIC_KEY ||
    process.env.VITE_REVENUECAT_PUBLIC_KEY ||
    ''
  ).trim();
  if (!raw) return null;
  // Never expose a secret or developer key (sk_..., dk_...) to browser clients
  if (raw.startsWith('sk_') || raw.startsWith('dk_') || !PUBLIC_WEB_KEY_RE.test(raw)) {
    return null;
  }
  return raw;
}

function isLiveWebPublicKey(key: string | null): boolean {
  if (!key) return false;
  return !key.startsWith('rcb_sb_') && !key.startsWith('test_');
}

function validateAppUserId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!APP_USER_ID_RE.test(trimmed)) return null;
  if (trimmed.includes('..')) return null;
  return trimmed;
}

function timingSafeStringMatch(actual: string, expected: string): boolean {
  const actualHash = crypto.createHash('sha256').update(actual, 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(actualHash, expectedHash);
}

function verifyWebhookAuthorization(authHeader: string | undefined, configuredAuth: string): boolean {
  if (!authHeader || !configuredAuth) return false;
  const trimmedHeader = authHeader.trim();
  const trimmedExpected = configuredAuth.trim();
  if (timingSafeStringMatch(trimmedHeader, trimmedExpected)) {
    return true;
  }
  // Support configuring either the bare token or "Bearer <token>"
  if (!trimmedExpected.toLowerCase().startsWith('bearer ')) {
    return timingSafeStringMatch(trimmedHeader, `Bearer ${trimmedExpected}`);
  }
  return false;
}

function verifyWebhookHmacSignature(
  signatureHeader: string | undefined,
  rawBody: Buffer | undefined,
  signingSecret: string
): boolean {
  if (!signatureHeader || !rawBody || !signingSecret) return false;
  const parts = new Map<string, string>();
  for (const seg of signatureHeader.split(',')) {
    const idx = seg.indexOf('=');
    if (idx > 0) {
      parts.set(seg.slice(0, idx).trim(), seg.slice(idx + 1).trim());
    }
  }
  const timestamp = parts.get('t');
  const v1 = parts.get('v1');
  if (!timestamp || !v1 || !/^\d+$/.test(timestamp)) return false;

  const tsSec = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsSec) > 300) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expectedHex = crypto
    .createHmac('sha256', signingSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  return timingSafeStringMatch(v1.toLowerCase(), expectedHex.toLowerCase());
}

function mapStoreToProvider(store?: string | null): 'revenuecat_play' | 'revenuecat_web' | 'free' {
  const s = (store || '').toLowerCase();
  if (!s) return 'free';
  if (s === 'play_store' || s === 'google_play' || s === 'amazon') {
    return 'revenuecat_play';
  }
  return 'revenuecat_web';
}

function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// Ed25519 keypair for signing 30-day offline entitlement leases
function initSigningKeyPair(): {
  privateKey: crypto.KeyObject;
  publicKey: crypto.KeyObject;
  publicKeySpkiB64: string;
} {
  const envPem = process.env.ENZIME_ENTITLEMENT_ED25519_PRIVATE_KEY?.trim();
  if (envPem) {
    try {
      const normalized = envPem.replace(/\\n/g, '\n');
      const privateKey = crypto.createPrivateKey(normalized);
      const publicKey = crypto.createPublicKey(privateKey);
      const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
      return { privateKey, publicKey, publicKeySpkiB64: spkiDer.toString('base64') };
    } catch {
      // Fall back to ephemeral in-memory keypair if PEM is invalid
    }
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  return { privateKey, publicKey, publicKeySpkiB64: spkiDer.toString('base64') };
}

const signingKeys = initSigningKeyPair();
const webhookLedger = new Map<string, WebhookSubscriberRecord>();
const processedWebhookEventIds = new Set<string>();

function signLeasePayload(payloadObj: SignedEntitlementLeasePayload): SignedEntitlementLease {
  const payload = JSON.stringify(payloadObj);
  const signature = crypto
    .sign(null, Buffer.from(payload, 'utf8'), signingKeys.privateKey)
    .toString('base64');
  return {
    payload,
    signature,
    algorithm: 'Ed25519',
    verifiedByServer: true,
    issuedAtIso: payloadObj.issuedAtIso,
  };
}

function verifyLeaseSignature(payload: string, signatureB64: string): boolean {
  try {
    const sigBuf = Buffer.from(signatureB64, 'base64');
    return crypto.verify(null, Buffer.from(payload, 'utf8'), signingKeys.publicKey, sigBuf);
  } catch {
    return false;
  }
}

interface RcSubscriberEntitlement {
  expires_date?: string | null;
  grace_period_expires_date?: string | null;
  product_identifier?: string;
  purchase_date?: string;
}

interface RcSubscriberSubscription {
  expires_date?: string | null;
  store?: string;
  is_sandbox?: boolean;
  unsubscribe_detected_at?: string | null;
  billing_issues_detected_at?: string | null;
  period_type?: string;
}

interface RcSubscriberResponse {
  subscriber?: {
    original_app_user_id?: string;
    management_url?: string | null;
    entitlements?: Record<string, RcSubscriberEntitlement>;
    subscriptions?: Record<string, RcSubscriberSubscription>;
    non_subscriptions?: Record<
      string,
      Array<{ id?: string; purchase_date?: string; store?: string; is_sandbox?: boolean }>
    >;
  };
}

function isEntitlementEntryActive(entry: RcSubscriberEntitlement | undefined, nowMs: number): boolean {
  if (!entry) return false;
  if (entry.expires_date === null || entry.expires_date === undefined) return true;
  const expMs = Date.parse(entry.expires_date);
  if (Number.isFinite(expMs) && expMs > nowMs) return true;
  if (entry.grace_period_expires_date) {
    const graceMs = Date.parse(entry.grace_period_expires_date);
    if (Number.isFinite(graceMs) && graceMs > nowMs) return true;
  }
  return false;
}

function resolveTierFromEntitlementMap(
  entitlements: Record<string, RcSubscriberEntitlement>,
  nowMs: number
): { tier: EntitlementTier; entitlementId: string | null; entry: RcSubscriberEntitlement | null } {
  const { proLiteId, localAiId } = getEntitlementConfig();

  const localAiAliases = [localAiId, 'pro_plus_local_ai', 'local_ai'];
  for (const key of localAiAliases) {
    if (isEntitlementEntryActive(entitlements[key], nowMs)) {
      return { tier: 'pro_plus_local_ai', entitlementId: key, entry: entitlements[key] };
    }
  }

  const proLiteAliases = [proLiteId, 'pro_lite', 'pro_prepper_lite', 'pro'];
  for (const key of proLiteAliases) {
    if (isEntitlementEntryActive(entitlements[key], nowMs)) {
      return { tier: 'pro_lite', entitlementId: key, entry: entitlements[key] };
    }
  }

  // Fallback: if any entitlement is active in the RevenueCat project, grant pro_lite
  for (const [key, entry] of Object.entries(entitlements)) {
    if (isEntitlementEntryActive(entry, nowMs)) {
      return { tier: 'pro_lite', entitlementId: key, entry };
    }
  }

  return { tier: 'free', entitlementId: null, entry: null };
}

function computeCreditsFromNonSubscriptions(
  nonSubs: RcSubscriberResponse['subscriber'] extends infer S
    ? S extends { non_subscriptions?: infer N }
      ? N
      : undefined
    : undefined
): number {
  if (!nonSubs || typeof nonSubs !== 'object') return 0;
  let total = 0;
  for (const [productId, txs] of Object.entries(nonSubs)) {
    const centsEach = CREDIT_PACK_CENTS_BY_PRODUCT[productId];
    if (centsEach && Array.isArray(txs)) {
      total += centsEach * txs.length;
    }
  }
  return total;
}

export function createRevenueCatRouter(): Router {
  const router = express.Router();

  // 1. Public billing configuration (never exposes server secrets)
  router.get('/config', (_req: Request, res: Response) => {
    const webPublicApiKey = getSafeWebPublicKey();
    const serverVerificationEnabled = Boolean(getServerSecretKey());
    const webhookConfigured = Boolean(process.env.REVENUECAT_WEBHOOK_AUTH?.trim());
    const { proLiteId, localAiId, offeringId } = getEntitlementConfig();

    res.json({
      ok: true,
      mode: webPublicApiKey || serverVerificationEnabled ? 'live' : 'preview',
      isLiveKey: isLiveWebPublicKey(webPublicApiKey),
      webBillingEnabled: Boolean(webPublicApiKey),
      webPublicApiKey,
      serverVerificationEnabled,
      webhookConfigured,
      entitlementIds: {
        proLite: proLiteId,
        localAi: localAiId,
      },
      offeringId,
      webhookEndpointPath: '/api/billing/webhook',
      leasePublicKeySpkiB64: signingKeys.publicKeySpkiB64,
    });
  });

  // 2. Authoritative server-side RevenueCat subscriber sync + Ed25519 offline lease minting
  router.post('/sync', async (req: Request, res: Response) => {
    const appUserId = validateAppUserId(req.body?.appUserId);
    if (!appUserId) {
      res.status(400).json({
        ok: false,
        error: 'Invalid appUserId. Use 3–128 characters (letters, numbers, ., _, :, @, $, -).',
      });
      return;
    }

    const secretKey = getServerSecretKey();
    const now = new Date();
    const nowMs = now.getTime();
    const graceExpiresAtIso = new Date(nowMs + GRACE_PERIOD_MS).toISOString();
    const cachedWebhook = webhookLedger.get(appUserId) ?? null;

    if (!secretKey) {
      // Server secret not configured yet: if a verified webhook updated this user, reflect it;
      // otherwise inform client cleanly without granting unverified privileges.
      if (cachedWebhook) {
        const isWebhookExpired =
          cachedWebhook.subscriptionExpiresAtIso !== null &&
          Date.parse(cachedWebhook.subscriptionExpiresAtIso) <= nowMs;
        const effectiveTier: EntitlementTier = isWebhookExpired ? 'free' : cachedWebhook.tier;
        const leasePayload: SignedEntitlementLeasePayload = {
          schema: 'enzime.entitlement.v1',
          appUserId,
          tier: effectiveTier,
          provider: effectiveTier === 'free' ? 'free' : cachedWebhook.provider,
          productId: cachedWebhook.productId,
          entitlementId: cachedWebhook.entitlementId,
          store: cachedWebhook.store,
          isSandbox: cachedWebhook.isSandbox,
          willRenew: cachedWebhook.willRenew,
          issuedAtIso: now.toISOString(),
          subscriptionExpiresAtIso: cachedWebhook.subscriptionExpiresAtIso,
          graceExpiresAtIso,
          hostedAiCreditsCents: cachedWebhook.hostedAiCreditsCents,
        };
        res.json({
          ok: true,
          mode: 'webhook_cache',
          verified: true,
          subscriber: {
            appUserId,
            tier: effectiveTier,
            provider: leasePayload.provider,
            productId: leasePayload.productId,
            entitlementId: leasePayload.entitlementId,
            store: leasePayload.store,
            isSandbox: leasePayload.isSandbox,
            willRenew: leasePayload.willRenew,
            managementUrl: null,
            verifiedAtIso: now.toISOString(),
            subscriptionExpiresAtIso: leasePayload.subscriptionExpiresAtIso,
            graceExpiresAtIso,
            hostedAiCreditsCents: leasePayload.hostedAiCreditsCents,
          },
          lease: signLeasePayload(leasePayload),
        });
        return;
      }

      res.json({
        ok: true,
        mode: 'preview',
        verified: false,
        message:
          'RevenueCat server secret is not configured yet. Add REVENUECAT_SECRET_KEY in Settings -> Secrets for live REST verification.',
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const upstream = await fetch(
        `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            Accept: 'application/json',
            'X-Platform': 'web',
          },
          signal: controller.signal,
        }
      );

      if (!upstream.ok) {
        res.status(upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status).json({
          ok: false,
          error:
            upstream.status === 401 || upstream.status === 403
              ? 'RevenueCat rejected the configured server API key. Check REVENUECAT_SECRET_KEY.'
              : `RevenueCat subscriber sync failed (HTTP ${upstream.status}).`,
        });
        return;
      }

      const data = (await upstream.json()) as RcSubscriberResponse;
      const subscriber = data.subscriber;
      const entitlements = subscriber?.entitlements ?? {};
      const subscriptions = subscriber?.subscriptions ?? {};

      const resolved = resolveTierFromEntitlementMap(entitlements, nowMs);
      const productId = resolved.entry?.product_identifier ?? null;
      const subInfo = productId ? subscriptions[productId] : undefined;
      const store = subInfo?.store ?? null;
      const provider =
        resolved.tier === 'free' ? 'free' : mapStoreToProvider(store || 'rc_billing');
      const isSandbox = Boolean(subInfo?.is_sandbox);
      const willRenew =
        resolved.tier !== 'free' &&
        !subInfo?.unsubscribe_detected_at &&
        resolved.entry?.expires_date !== null;
      const subscriptionExpiresAtIso = resolved.entry?.expires_date ?? null;
      const managementUrl = sanitizeHttpsUrl(subscriber?.management_url);

      const apiCreditCents = computeCreditsFromNonSubscriptions(subscriber?.non_subscriptions);
      const webhookCreditCents = cachedWebhook?.hostedAiCreditsCents ?? 0;
      const hostedAiCreditsCents = Math.max(apiCreditCents, webhookCreditCents);

      const leasePayload: SignedEntitlementLeasePayload = {
        schema: 'enzime.entitlement.v1',
        appUserId,
        tier: resolved.tier,
        provider,
        productId,
        entitlementId: resolved.entitlementId,
        store,
        isSandbox,
        willRenew,
        issuedAtIso: now.toISOString(),
        subscriptionExpiresAtIso,
        graceExpiresAtIso,
        hostedAiCreditsCents,
      };

      res.json({
        ok: true,
        mode: 'live',
        verified: true,
        subscriber: {
          appUserId,
          originalAppUserId: subscriber?.original_app_user_id ?? appUserId,
          tier: resolved.tier,
          provider,
          productId,
          entitlementId: resolved.entitlementId,
          store,
          isSandbox,
          willRenew,
          managementUrl,
          verifiedAtIso: now.toISOString(),
          subscriptionExpiresAtIso,
          graceExpiresAtIso,
          hostedAiCreditsCents,
        },
        lease: signLeasePayload(leasePayload),
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'RevenueCat verification timed out. Existing offline lease remains active.'
          : 'Could not reach RevenueCat right now. Your offline library and grace lease remain active.';
      res.status(502).json({ ok: false, error: msg });
    } finally {
      clearTimeout(timeout);
    }
  });

  // 3. RevenueCat Webhook receiver (strict fail-closed Authorization + optional HMAC-SHA256)
  router.post('/webhook', (req: RawBodyRequest, res: Response) => {
    const configuredAuth = process.env.REVENUECAT_WEBHOOK_AUTH?.trim();
    if (!configuredAuth) {
      res.status(503).json({
        ok: false,
        error: 'Webhook receiver is disabled until REVENUECAT_WEBHOOK_AUTH is configured.',
      });
      return;
    }

    if (!verifyWebhookAuthorization(req.header('authorization'), configuredAuth)) {
      res.status(401).json({ ok: false, error: 'Unauthorized webhook request.' });
      return;
    }

    const signingSecret = process.env.REVENUECAT_WEBHOOK_SIGNING_SECRET?.trim();
    if (signingSecret) {
      const sigOk = verifyWebhookHmacSignature(
        req.header('x-revenuecat-webhook-signature'),
        req.rawBody,
        signingSecret
      );
      if (!sigOk) {
        res.status(401).json({ ok: false, error: 'Invalid webhook HMAC signature.' });
        return;
      }
    }

    const event = req.body?.event as
      | {
          id?: string;
          type?: string;
          app_user_id?: string;
          original_app_user_id?: string;
          aliases?: string[];
          entitlement_ids?: string[] | null;
          entitlement_id?: string | null;
          product_id?: string | null;
          store?: string | null;
          environment?: string | null;
          expiration_at_ms?: number | null;
        }
      | undefined;

    if (!event || typeof event !== 'object' || typeof event.type !== 'string') {
      res.status(400).json({ ok: false, error: 'Malformed RevenueCat webhook payload.' });
      return;
    }

    const eventId = typeof event.id === 'string' && event.id.trim() ? event.id.trim() : null;
    if (eventId && processedWebhookEventIds.has(eventId)) {
      res.status(200).json({ ok: true, duplicate: true, received: eventId });
      return;
    }

    const eventType = event.type.toUpperCase();
    if (eventType === 'TEST') {
      res.status(200).json({ ok: true, received: eventId ?? 'test', type: 'TEST' });
      return;
    }

    const candidateUserIds = new Set<string>();
    const primaryUid = validateAppUserId(event.app_user_id);
    if (primaryUid) candidateUserIds.add(primaryUid);
    const origUid = validateAppUserId(event.original_app_user_id);
    if (origUid) candidateUserIds.add(origUid);
    if (Array.isArray(event.aliases)) {
      for (const alias of event.aliases.slice(0, 12)) {
        const validAlias = validateAppUserId(alias);
        if (validAlias) candidateUserIds.add(validAlias);
      }
    }

    if (candidateUserIds.size === 0) {
      res.status(400).json({ ok: false, error: 'Webhook missing valid app_user_id.' });
      return;
    }

    const { proLiteId, localAiId } = getEntitlementConfig();
    const entIds = [
      ...(Array.isArray(event.entitlement_ids) ? event.entitlement_ids : []),
      ...(event.entitlement_id ? [event.entitlement_id] : []),
    ].filter((x): x is string => typeof x === 'string');

    const productId = typeof event.product_id === 'string' ? event.product_id : null;
    const store = typeof event.store === 'string' ? event.store : null;
    const isSandbox = String(event.environment || '').toUpperCase() === 'SANDBOX';
    const expirationIso =
      typeof event.expiration_at_ms === 'number' && Number.isFinite(event.expiration_at_ms)
        ? new Date(event.expiration_at_ms).toISOString()
        : null;

    const nowIso = new Date().toISOString();

    for (const uid of candidateUserIds) {
      const prev = webhookLedger.get(uid);
      let nextTier: EntitlementTier = prev?.tier ?? 'free';
      let nextWillRenew = prev?.willRenew ?? false;
      let nextCredits = prev?.hostedAiCreditsCents ?? 0;

      if (
        eventType === 'INITIAL_PURCHASE' ||
        eventType === 'RENEWAL' ||
        eventType === 'UNCANCELLATION' ||
        eventType === 'PRODUCT_CHANGE'
      ) {
        if (entIds.includes(localAiId) || entIds.includes('pro_plus_local_ai')) {
          nextTier = 'pro_plus_local_ai';
        } else if (
          entIds.includes(proLiteId) ||
          entIds.includes('pro_lite') ||
          entIds.includes('pro_prepper_lite') ||
          entIds.length > 0
        ) {
          nextTier = 'pro_lite';
        }
        nextWillRenew = true;
      } else if (eventType === 'CANCELLATION' || eventType === 'BILLING_ISSUE') {
        nextWillRenew = false;
      } else if (eventType === 'EXPIRATION') {
        nextTier = 'free';
        nextWillRenew = false;
      } else if (eventType === 'NON_RENEWING_PURCHASE' && productId) {
        const added = CREDIT_PACK_CENTS_BY_PRODUCT[productId] ?? 0;
        if (added > 0) {
          nextCredits += added;
        } else if (entIds.length > 0) {
          nextTier = entIds.includes(localAiId) ? 'pro_plus_local_ai' : 'pro_lite';
        }
      }

      webhookLedger.set(uid, {
        appUserId: uid,
        tier: nextTier,
        provider: nextTier === 'free' ? 'free' : mapStoreToProvider(store || 'rc_billing'),
        productId: productId ?? prev?.productId ?? null,
        entitlementId: entIds[0] ?? prev?.entitlementId ?? null,
        store: store ?? prev?.store ?? null,
        isSandbox,
        willRenew: nextWillRenew,
        subscriptionExpiresAtIso: expirationIso ?? prev?.subscriptionExpiresAtIso ?? null,
        hostedAiCreditsCents: nextCredits,
        lastEventType: eventType,
        updatedAtIso: nowIso,
      });
    }

    if (eventId) {
      if (processedWebhookEventIds.size >= MAX_PROCESSED_WEBHOOK_IDS) {
        const oldest = processedWebhookEventIds.values().next().value;
        if (oldest) processedWebhookEventIds.delete(oldest);
      }
      processedWebhookEventIds.add(eventId);
    }

    res.status(200).json({
      ok: true,
      received: eventId ?? 'ok',
      type: eventType,
      updatedUsers: candidateUserIds.size,
    });
  });

  // 4. Verify a signed Ed25519 offline entitlement lease
  router.post('/verify-lease', (req: Request, res: Response) => {
    const payload = typeof req.body?.payload === 'string' ? req.body.payload : '';
    const signature = typeof req.body?.signature === 'string' ? req.body.signature : '';

    if (!payload || !signature || payload.length > 4096 || signature.length > 512) {
      res.status(400).json({ ok: false, valid: false, error: 'Missing or oversized lease payload.' });
      return;
    }

    const signatureValid = verifyLeaseSignature(payload, signature);
    if (!signatureValid) {
      res.status(200).json({ ok: true, valid: false, reason: 'Invalid Ed25519 signature.' });
      return;
    }

    try {
      const parsed = JSON.parse(payload) as SignedEntitlementLeasePayload;
      const graceExpired = Date.now() > Date.parse(parsed.graceExpiresAtIso);
      res.json({
        ok: true,
        valid: !graceExpired,
        graceExpired,
        lease: parsed,
      });
    } catch {
      res.status(400).json({ ok: false, valid: false, error: 'Malformed lease JSON.' });
    }
  });

  return router;
}
