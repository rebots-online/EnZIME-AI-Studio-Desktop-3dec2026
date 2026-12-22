/**
 * `POST /api/ai/access`: what a customer owns. `POST /api/ai/key`: their own
 * hosted AI key. Both take `{ appUserId }`, the RevenueCat customer id.
 */
import path from 'node:path';
import express from 'express';
import type { Request, Response, Router } from 'express';
import { customersConfigured, readHoldings } from './aiCustomers.ts';
import { AiKeyService, SWEEP_MS } from './aiKeys.ts';
import { AiLedger } from './aiLedger.ts';
import { configuredProvider } from './aiProviders.ts';
import { setting } from './env.ts';

const APP_USER_ID = /^[a-zA-Z0-9._:@$+-]{3,128}$/;
const KEYS_PER_WINDOW = 12;
const WINDOW_MS = 10 * 60 * 1000;

const positive = (key: string): number | null => {
  const n = Number(setting(key));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Null when any value hosted AI needs is missing; the app then offers no hosted answers. */
function configuredService(): AiKeyService | null {
  const provider = configuredProvider();
  const share = positive('APP_HOSTED_AI_SPEND_SHARE');
  const ttlHours = positive('APP_HOSTED_AI_KEY_TTL_HOURS');
  const model = setting('APP_HOSTED_AI_MODEL');
  const dataDir = setting('APP_SERVER_DATA_DIR');
  if (setting('APP_ENABLE_HOSTED_AI') !== 'true' || !customersConfigured() || !provider || !share || share > 1 || !ttlHours || !model || !dataDir) {
    return null;
  }
  const ledger = new AiLedger(path.join(path.resolve(dataDir), 'hosted-ai.db'));
  return new AiKeyService(ledger, provider, { share, ttlHours, model });
}

export function createAiRouter(): Router {
  const router = express.Router();
  const service = configuredService();
  const recent = new Map<string, number[]>();

  if (service) {
    const timer = setInterval(() => void service.sweep(), SWEEP_MS);
    timer.unref();
  }

  // Installed apps call from their own origin. No cookie is read, so any origin may ask.
  router.use((req: Request, res: Response, next) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
    });
    if (req.method === 'OPTIONS') res.sendStatus(204);
    else next();
  });

  const handle =
    (work: (appUserId: string, res: Response) => Promise<void>) => async (req: Request, res: Response) => {
      const appUserId = typeof req.body?.appUserId === 'string' ? req.body.appUserId.trim() : '';
      if (!APP_USER_ID.test(appUserId)) {
        res.status(400).json({ error: 'bad_account' });
        return;
      }
      if (!customersConfigured()) {
        res.status(503).json({ error: 'not_configured' });
        return;
      }
      try {
        await work(appUserId, res);
      } catch (err) {
        console.error('Hosted AI:', err instanceof Error ? err.message : err);
        res.status(502).json({ error: 'try_again' });
      }
    };

  router.post(
    '/access',
    handle(async (appUserId, res) => {
      const holdings = await readHoldings(appUserId);
      res.json({ hosted: service ? await service.credit(holdings) : null, onDevice: holdings.onDevice });
    })
  );

  router.post(
    '/key',
    handle(async (appUserId, res) => {
      if (!service) {
        res.status(503).json({ error: 'not_configured' });
        return;
      }
      const now = Date.now();
      const times = (recent.get(appUserId) ?? []).filter((t) => now - t < WINDOW_MS);
      if (times.length >= KEYS_PER_WINDOW) {
        res.status(429).json({ error: 'too_many' });
        return;
      }
      recent.set(appUserId, [...times, now]);
      const issued = await service.issue(appUserId);
      if (issued) res.json(issued);
      else res.status(402).json({ error: 'no_credit' });
    })
  );

  return router;
}
