/**
 * Hosted AI for one customer: how much of their payment is left, and a key of
 * their own to spend it with. The key goes straight to their app and the app
 * talks to the provider itself; no question ever passes through this server.
 *
 * One live key per account at any time. The old key is stopped and its usage
 * counted before a new one is made, so the same credit cannot be spent twice.
 */
import { AiLedger, toMicros, toUsd } from './aiLedger.ts';
import { readHoldings } from './aiCustomers.ts';
import type { CustomerHoldings } from './aiCustomers.ts';
import type { KeyProvider } from './aiProviders.ts';

/** Below one US cent there is nothing useful left to issue. */
const SMALLEST_KEY_MICROS = 10_000;
export const SWEEP_MS = 5 * 60 * 1000;

export class AiKeyService {
  private readonly ledger: AiLedger;
  private readonly provider: KeyProvider;
  private readonly share: number;
  private readonly ttlMs: number;
  private readonly model: string;
  /** Work on accounts runs one at a time; a customer never races themselves. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(ledger: AiLedger, provider: KeyProvider, terms: { share: number; ttlHours: number; model: string }) {
    this.ledger = ledger;
    this.provider = provider;
    this.share = terms.share;
    this.ttlMs = terms.ttlHours * 60 * 60 * 1000;
    this.model = terms.model;
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Stop the account's key and count what it used. Throws when the provider cannot confirm either. */
  private async settle(account: number): Promise<void> {
    const live = this.ledger.liveKey(account);
    if (!live) return;
    if (live.provider !== this.provider.id) {
      // The operator changed provider: the old key runs out on its own, so its full life is waited for.
      if (live.expiresAtMs > Date.now()) throw new Error('A key from the previous AI provider is still live');
      this.ledger.settle(account);
      return;
    }
    const keyId = live.keyId ?? (await this.provider.findByLabel(live.label));
    if (keyId) {
      await this.noteUsage(account, keyId);
      if (!(await this.provider.remove(keyId))) throw new Error('The previous key could not be stopped');
    }
    this.ledger.settle(account);
  }

  private async noteUsage(account: number, keyId: string): Promise<void> {
    const usage = await this.provider.usage(keyId);
    if (usage) this.ledger.noteUsage(account, toMicros(usage.usedUsd));
  }

  /** The customer's account, or null for someone who has never paid for hosted AI. */
  private async open(holdings: CustomerHoldings): Promise<number | null> {
    const known = this.ledger.accountsOf(holdings.customerIds, holdings.credits.map((c) => c.purchaseId));
    if (known.length === 0 && holdings.credits.length === 0) return null;
    // Two accounts that turn out to be one customer are joined only once neither has a live key.
    if (known.length > 1) for (const account of known) await this.settle(account);
    return this.ledger.record(holdings.customerIds, holdings.credits, this.share);
  }

  private remaining(account: number): number {
    return this.ledger.creditMicros(account) - this.ledger.spentMicros(account) - (this.ledger.liveKey(account)?.usedMicros ?? 0);
  }

  /** Hosted credit paid for and left. A refund stops a key that could outspend what is still paid. */
  credit(holdings: CustomerHoldings) {
    return this.inTurn(async () => {
      const account = await this.open(holdings);
      if (account === null) return { creditUsd: 0, leftUsd: 0 };
      const live = this.ledger.liveKey(account);
      const paid = this.ledger.creditMicros(account);
      if (live && this.ledger.spentMicros(account) + live.limitMicros > paid) await this.settle(account);
      else if (live?.keyId && live.provider === this.provider.id) await this.noteUsage(account, live.keyId);
      return { creditUsd: toUsd(paid), leftUsd: toUsd(Math.max(0, this.remaining(account))) };
    });
  }

  async issue(appUserId: string) {
    const holdings = await readHoldings(appUserId);
    return this.inTurn(async () => {
      const account = await this.open(holdings);
      if (account === null) return null;
      await this.settle(account);
      const left = this.remaining(account);
      if (left < SMALLEST_KEY_MICROS) return null;
      const expiresAt = new Date(Math.floor((Date.now() + this.ttlMs) / 1000) * 1000);
      const label = this.ledger.beginKey(account, this.provider.id, left, expiresAt.getTime());
      const made = await this.provider.create(label, toUsd(left), expiresAt);
      this.ledger.finishKey(account, made.keyId);
      return {
        key: made.key,
        provider: this.provider.id,
        baseUrl: this.provider.baseUrl,
        model: this.model,
        limitUsd: toUsd(left),
        expiresAtIso: expiresAt.toISOString(),
      };
    });
  }

  /** Count and stop keys shortly before the provider lets them expire, while their usage can still be read. */
  sweep(): Promise<void> {
    return this.inTurn(async () => {
      for (const account of this.ledger.accountsExpiringBefore(Date.now() + SWEEP_MS + 60_000)) {
        try {
          await this.settle(account);
        } catch (err) {
          console.error('Hosted AI key sweep:', err instanceof Error ? err.message : err);
        }
      }
    });
  }
}
