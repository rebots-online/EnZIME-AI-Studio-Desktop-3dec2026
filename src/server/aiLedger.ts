/**
 * What each customer has paid for hosted AI and what they have used, in one
 * SQLite file under APP_SERVER_DATA_DIR. Money is whole millionths of a US
 * dollar. The file holds key ids, never a key.
 *
 * RevenueCat can move a purchase between customer ids (sign-in, restore), so
 * several ids can share one account; credit and spend belong to the account.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface PaidPurchase {
  purchaseId: string;
  grossUsd: number;
  owned: boolean;
}

export interface LiveKey {
  provider: string;
  /** Null while a key is being created: its label finds it if the server stopped half way. */
  keyId: string | null;
  label: string;
  limitMicros: number;
  usedMicros: number;
  expiresAtMs: number;
}

const MICROS = 1_000_000;
export const toMicros = (usd: number): number => Math.round(usd * MICROS);
export const toUsd = (micros: number): number => micros / MICROS;

export class AiLedger {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT, spent_micros INTEGER NOT NULL DEFAULT 0, issued INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS customers (customer_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS purchases (
        purchase_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, credit_micros INTEGER NOT NULL, owned INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS live_keys (
        account_id INTEGER PRIMARY KEY, provider TEXT NOT NULL, key_id TEXT, label TEXT NOT NULL,
        limit_micros INTEGER NOT NULL, used_micros INTEGER NOT NULL DEFAULT 0, expires_at_ms INTEGER NOT NULL);
    `);
  }

  close(): void {
    this.db.close();
  }

  private atomically<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = work();
      this.db.exec('COMMIT');
      return out;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** Every account these customer ids and purchases already belong to. */
  accountsOf(customerIds: string[], purchaseIds: string[]): number[] {
    const found = new Set<number>();
    const byCustomer = this.db.prepare('SELECT account_id AS id FROM customers WHERE customer_id = ?');
    const byPurchase = this.db.prepare('SELECT account_id AS id FROM purchases WHERE purchase_id = ?');
    for (const id of customerIds) {
      const row = byCustomer.get(id) as { id: number } | undefined;
      if (row) found.add(row.id);
    }
    for (const id of purchaseIds) {
      const row = byPurchase.get(id) as { id: number } | undefined;
      if (row) found.add(row.id);
    }
    return [...found].sort((a, b) => a - b);
  }

  /**
   * Record what RevenueCat says this customer paid. The share in force when a
   * purchase is first seen stays with it. Returns the one account they all
   * belong to; accounts that turn out to be the same customer are joined.
   */
  record(customerIds: string[], purchases: PaidPurchase[], share: number): number {
    return this.atomically(() => {
      const known = this.accountsOf(customerIds, purchases.map((p) => p.purchaseId));
      const account =
        known[0] ?? Number(this.db.prepare('INSERT INTO accounts DEFAULT VALUES').run().lastInsertRowid);
      for (const other of known.slice(1)) {
        this.db
          .prepare('UPDATE accounts SET spent_micros = spent_micros + (SELECT spent_micros FROM accounts WHERE id = ?) WHERE id = ?')
          .run(other, account);
        this.db.prepare('UPDATE customers SET account_id = ? WHERE account_id = ?').run(account, other);
        this.db.prepare('UPDATE purchases SET account_id = ? WHERE account_id = ?').run(account, other);
        this.db.prepare('DELETE FROM accounts WHERE id = ?').run(other);
      }
      const putCustomer = this.db.prepare(
        'INSERT INTO customers (customer_id, account_id) VALUES (?, ?) ON CONFLICT(customer_id) DO UPDATE SET account_id = excluded.account_id'
      );
      for (const id of customerIds) putCustomer.run(id, account);
      const putPurchase = this.db.prepare(
        'INSERT INTO purchases (purchase_id, account_id, credit_micros, owned) VALUES (?, ?, ?, ?) ON CONFLICT(purchase_id) DO UPDATE SET owned = excluded.owned'
      );
      for (const p of purchases) {
        putPurchase.run(p.purchaseId, account, toMicros(Math.max(0, p.grossUsd) * share), p.owned ? 1 : 0);
      }
      return account;
    });
  }

  creditMicros(account: number): number {
    const row = this.db
      .prepare('SELECT COALESCE(SUM(credit_micros), 0) AS n FROM purchases WHERE account_id = ? AND owned = 1')
      .get(account) as { n: number };
    return row.n;
  }

  spentMicros(account: number): number {
    const row = this.db.prepare('SELECT spent_micros AS n FROM accounts WHERE id = ?').get(account) as { n: number } | undefined;
    return row?.n ?? 0;
  }

  liveKey(account: number): LiveKey | null {
    const row = this.db
      .prepare(
        'SELECT provider, key_id AS keyId, label, limit_micros AS limitMicros, used_micros AS usedMicros, expires_at_ms AS expiresAtMs FROM live_keys WHERE account_id = ?'
      )
      .get(account) as unknown as LiveKey | undefined;
    return row ?? null;
  }

  /** Written before the provider is asked for a key, so an interrupted request leaves a trace. */
  beginKey(account: number, provider: string, limitMicros: number, expiresAtMs: number): string {
    return this.atomically(() => {
      this.db.prepare('UPDATE accounts SET issued = issued + 1 WHERE id = ?').run(account);
      const { issued } = this.db.prepare('SELECT issued FROM accounts WHERE id = ?').get(account) as { issued: number };
      const label = `customer-${account}-${issued}`;
      this.db
        .prepare('INSERT INTO live_keys (account_id, provider, key_id, label, limit_micros, expires_at_ms) VALUES (?, ?, NULL, ?, ?, ?)')
        .run(account, provider, label, limitMicros, expiresAtMs);
      return label;
    });
  }

  finishKey(account: number, keyId: string): void {
    this.db.prepare('UPDATE live_keys SET key_id = ? WHERE account_id = ?').run(keyId, account);
  }

  /** The latest usage the provider reported; it is spent once the key is settled. */
  noteUsage(account: number, usedMicros: number): void {
    this.db
      .prepare('UPDATE live_keys SET used_micros = MAX(used_micros, ?) WHERE account_id = ?')
      .run(usedMicros, account);
  }

  /** Move the key's usage into the account's spend and forget the key. */
  settle(account: number): void {
    this.atomically(() => {
      this.db
        .prepare(
          'UPDATE accounts SET spent_micros = spent_micros + COALESCE((SELECT used_micros FROM live_keys WHERE account_id = ?), 0) WHERE id = ?'
        )
        .run(account, account);
      this.db.prepare('DELETE FROM live_keys WHERE account_id = ?').run(account);
    });
  }

  accountsExpiringBefore(ms: number): number[] {
    return (this.db.prepare('SELECT account_id AS id FROM live_keys WHERE expires_at_ms < ?').all(ms) as { id: number }[]).map(
      (r) => r.id
    );
  }
}
