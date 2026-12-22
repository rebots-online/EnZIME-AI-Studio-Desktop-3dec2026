#!/usr/bin/env node
/**
 * Local stand-ins for RevenueCat (API v2), OpenRouter and Venice, for running
 * the hosted assistant end to end without a live key or a payment.
 *
 *   node scripts/ai-standins.mjs 8791
 *
 * Point the server at it (environment, never a committed file):
 *   REVENUECAT_API_URL=http://127.0.0.1:8791/rc/v2   REVENUECAT_PROJECT_ID=proj_local
 *   APP_HOSTED_AI_BASE_URL=http://127.0.0.1:8791/openrouter   (or /venice)
 * and any value for the two secrets. `POST /control` changes what they answer:
 *   { "purchase": { "customer": "...", "id": "...", "usd": 10, "product": "prod_credits" } }
 *   { "refund": "purchase id" }  { "subscription": { "customer": "...", "entitlement": "..." } }
 *   { "alias": { "from": "...", "to": "..." } }  { "spend": { "last": true, "usd": 1.5 } }
 *   { "fail": "remove" | "usage" | "create" | null }  { "expireKeys": true }
 * `GET /control` returns every key and every question received.
 */
import http from 'node:http';

const port = Number(process.argv[2] ?? 8791);
const state = { purchases: [], subscriptions: [], aliases: {}, keys: [], questions: [], fail: null };
let made = 0;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': '*',
};
const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...cors });
  res.end(JSON.stringify(body));
};
const read = async (req) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  return text ? JSON.parse(text) : {};
};
const canonical = (id) => state.aliases[id] ?? id;
const list = (items) => ({ object: 'list', items, next_page: null });

const productEntitlements = {
  prod_local_ai: [{ lookup_key: process.env.REVENUECAT_ENTITLEMENT_LOCAL_AI ?? 'pro_plus_local_ai' }],
};

function control(body) {
  if (body.purchase) {
    const { customer, id, usd, product = 'prod_credits', at = Date.now(), environment = 'production' } = body.purchase;
    state.purchases.push({ customer, id, usd, product, at, environment, status: 'owned' });
  }
  if (body.refund) state.purchases.find((p) => p.id === body.refund).status = 'refunded';
  if (body.subscription) state.subscriptions.push(body.subscription);
  if (body.alias) state.aliases[body.alias.from] = body.alias.to;
  if (body.spend) state.keys.filter((k) => !k.removed).at(-1).usage += body.spend.usd;
  if (body.expireKeys) for (const k of state.keys) k.expiresAt = new Date(Date.now() - 1000).toISOString();
  if ('fail' in body) state.fail = body.fail;
}

function revenuecat(res, route) {
  if (route.endsWith('/offerings')) {
    return send(res, 200, list([
      { lookup_key: process.env.REVENUECAT_OFFERING_CREDITS ?? 'ai_credits',
        packages: list([{ products: list([{ product: { id: 'prod_credits' } }]) }]) },
      { lookup_key: 'default', packages: list([{ products: list([{ product: { id: 'prod_plan' } }]) }]) },
    ]));
  }
  const [, customer, what] = route.match(/\/customers\/([^/]+)\/(\w+)$/) ?? [];
  const id = canonical(decodeURIComponent(customer ?? ''));
  if (what === 'purchases') {
    const mine = state.purchases.filter((p) => canonical(p.customer) === id);
    if (mine.length === 0) return send(res, 404, { type: 'resource_missing' });
    return send(res, 200, list(mine.map((p) => ({
      id: p.id, customer_id: id, original_customer_id: p.customer, product_id: p.product, purchased_at: p.at,
      revenue_in_usd: { currency: 'USD', gross: p.usd }, quantity: 1, status: p.status, environment: p.environment,
      entitlements: list(productEntitlements[p.product] ?? []),
    }))));
  }
  if (what === 'subscriptions') {
    return send(res, 200, list(state.subscriptions.filter((s) => canonical(s.customer) === id).map((s) => ({
      gives_access: true, environment: 'production', entitlements: list([{ lookup_key: s.entitlement }]),
    }))));
  }
  return send(res, 404, {});
}

const find = (id) => state.keys.find((k) => k.id === id && !k.removed);
function newKey(label, limit, expiresAt) {
  made += 1;
  const key = { id: `key${made}`, secret: `sk-local-${made}`, label, limit, expiresAt, usage: 0, removed: false };
  state.keys.push(key);
  return key;
}
const gone = (res) => send(res, 404, { error: { message: 'No such key' } });
const broken = (res) => send(res, 500, { error: { message: 'stand-in failure' } });

async function keys(req, res, kind, url) {
  const id = url.pathname.split('/')[3] ?? url.searchParams.get('id');
  const body = req.method === 'POST' ? await read(req) : {};
  if (req.method === 'POST') {
    if (state.fail === 'create') return broken(res);
    if (kind === 'openrouter') {
      const k = newKey(body.name, body.limit, body.expires_at);
      return send(res, 201, { key: k.secret, data: { hash: k.id, name: k.label, usage: 0, limit: k.limit } });
    }
    const k = newKey(body.description, body.consumptionLimit.usd, body.expiresAt);
    return send(res, 200, { success: true, data: { id: k.id, apiKey: k.secret } });
  }
  if (req.method === 'DELETE') {
    if (state.fail === 'remove') return broken(res);
    const k = find(id);
    if (!k) return gone(res);
    k.removed = true;
    return send(res, 200, { deleted: true, success: true });
  }
  if (!id) {
    const live = state.keys.filter((k) => !k.removed);
    return send(res, 200, { data: live.map((k) => ({ hash: k.id, id: k.id, name: k.label, description: k.label })) });
  }
  if (state.fail === 'usage') return broken(res);
  const k = find(id);
  if (!k) return gone(res);
  return send(res, 200, {
    data: { hash: k.id, id: k.id, usage: k.usage, limit: k.limit, currentPeriodUsage: { usd: String(k.usage) } },
  });
}

/** Answers from the numbered sources it is given, so the whole path from question to citation is exercised. */
function answerFor(messages) {
  const prompt = messages.at(-1).content;
  const sources = [...prompt.matchAll(/^\[(\d+)\] (.*)\n([\s\S]*?)(?=\n\n|$)/gm)];
  if (sources.length === 0) return 'NOT_IN_SOURCES';
  return sources
    .slice(0, 3)
    .map(([, n, , text]) => `${text.replace(/\s+/g, ' ').slice(0, 140)} [${n}].`)
    .concat('A made-up claim [99].')
    .join('\n');
}

async function chat(req, res) {
  const secret = (req.headers.authorization ?? '').replace('Bearer ', '');
  const key = state.keys.find((k) => k.secret === secret);
  const body = await read(req);
  state.questions.push({ secret, origin: req.headers.origin ?? null, model: body.model, messages: body.messages });
  if (!key || key.removed || Date.parse(key.expiresAt) < Date.now()) return send(res, 401, { error: { code: 401, message: 'Invalid key' } });
  if (key.usage >= key.limit) return send(res, 402, { error: { code: 402, message: 'Key limit reached' } });
  key.usage += 0.01;
  res.writeHead(200, { 'Content-Type': 'text/event-stream', ...cors });
  for (const piece of answerFor(body.messages).match(/[\s\S]{1,24}/g)) {
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
    await new Promise((r) => setTimeout(r, 15));
  }
  res.write('data: [DONE]\n\n');
  res.end();
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (url.pathname === '/control') {
      if (req.method === 'POST') control(await read(req));
      return send(res, 200, { keys: state.keys, questions: state.questions });
    }
    if (url.pathname.startsWith('/rc/v2/')) return revenuecat(res, url.pathname);
    if (url.pathname.endsWith('/chat/completions')) return chat(req, res);
    if (url.pathname.startsWith('/openrouter/keys')) return keys(req, res, 'openrouter', url);
    if (url.pathname.startsWith('/venice/api_keys')) return keys(req, res, 'venice', url);
    return send(res, 404, {});
  })
  .listen(port, '127.0.0.1', () => console.log(`stand-ins on http://127.0.0.1:${port}`));
