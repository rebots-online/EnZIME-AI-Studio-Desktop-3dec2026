#!/usr/bin/env node
/**
 * Idempotent RevenueCat API v2 project provisioner for EnZIME.
 *
 * Reads credentials strictly from environment variables:
 *   REVENUECAT_V2_SECRET_KEY  - RevenueCat API v2 secret key with project_configuration:*:read/write
 *   REVENUECAT_PROJECT_ID     - Target RevenueCat project ID (e.g. proj1ab2c3d4)
 *
 * Usage:
 *   npm run revenuecat:provision
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

if (process.argv.includes('--price-plan')) {
  const prices = [];
  for (const [plan, product] of [['MONTHLY', 'pro_lite:monthly'], ['ANNUAL', 'pro_lite:annual'], ['LIFETIME', 'pro_lite_lifetime']]) {
    const key = 'APP_PRICE_PRO_LITE_' + plan + '_CAD';
    const amount = process.env[key]?.trim();
    if (!amount) continue;
    if (!/^(0|[1-9]\\d{0,6})(\\.\\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      console.error('Invalid positive CAD amount for ' + key);
      process.exit(1);
    }
    const [whole, fraction = ''] = amount.split('.');
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    prices.push({ store_identifier: product, currency: 'CAD', country: 'CA', amount_micros: cents * 10000 });
  }
  process.stdout.write(JSON.stringify({ prices }, null, 2) + '\\n');
  process.exit(0);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BLUEPRINT_PATH = path.resolve(__dirname, '..', 'revenuecat-blueprint.json');
const API_BASE = 'https://api.revenuecat.com/v2';

const v2Key = (process.env.REVENUECAT_V2_SECRET_KEY || '').trim();
const projectId = (process.env.REVENUECAT_PROJECT_ID || '').trim();

if (!v2Key || !projectId) {
  console.error(
    'Missing required environment variables: REVENUECAT_V2_SECRET_KEY and REVENUECAT_PROJECT_ID.'
  );
  console.error(
    'Create a RevenueCat project in https://app.revenuecat.com, generate an API v2 secret key with project_configuration write scopes, and set both env vars before running npm run revenuecat:provision.'
  );
  process.exit(1);
}

if (!/^[a-zA-Z0-9_-]{4,64}$/.test(projectId)) {
  console.error('Invalid REVENUECAT_PROJECT_ID format.');
  process.exit(1);
}

const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8'));

async function rcRequest(method, relPath, body) {
  const url = `${API_BASE}${relPath}`;
  const resp = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${v2Key}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await resp.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }

  if (!resp.ok) {
    const errMsg = json?.message || json?.error || `HTTP ${resp.status}`;
    throw new Error(`${method} ${relPath} failed (${resp.status}): ${errMsg}`);
  }
  return json;
}

async function listAll(relPath) {
  const res = await rcRequest('GET', relPath);
  return Array.isArray(res?.items) ? res.items : [];
}

async function run() {
  console.log(`Provisioning RevenueCat project ${projectId} from revenuecat-blueprint.json...`);

  // 1. Inspect existing apps & products in project
  const apps = await listAll(`/projects/${encodeURIComponent(projectId)}/apps`);
  const products = await listAll(`/projects/${encodeURIComponent(projectId)}/products`);
  const productsByStoreId = new Map();
  for (const prod of products) {
    const list = productsByStoreId.get(prod.store_identifier) || [];
    list.push(prod);
    productsByStoreId.set(prod.store_identifier, list);
  }
  console.log(`Found ${apps.length} app(s) and ${products.length} existing product(s).`);

  // 2. Ensure Entitlements exist & attach matching products
  const existingEntitlements = await listAll(
    `/projects/${encodeURIComponent(projectId)}/entitlements`
  );
  const entByKey = new Map(existingEntitlements.map((e) => [e.lookup_key, e]));

  for (const entSpec of blueprint.entitlements) {
    let ent = entByKey.get(entSpec.lookup_key);
    if (!ent) {
      ent = await rcRequest('POST', `/projects/${encodeURIComponent(projectId)}/entitlements`, {
        lookup_key: entSpec.lookup_key,
        display_name: entSpec.display_name,
      });
      entByKey.set(ent.lookup_key, ent);
      console.log(`+ Created entitlement: ${ent.lookup_key} (${ent.id})`);
    } else {
      console.log(`= Entitlement exists: ${ent.lookup_key} (${ent.id})`);
    }

    const matchingProductIds = blueprint.products
      .filter((p) => Array.isArray(p.entitlements) && p.entitlements.includes(entSpec.lookup_key))
      .flatMap((p) => (productsByStoreId.get(p.store_identifier) || []).map((x) => x.id));

    if (matchingProductIds.length > 0) {
      await rcRequest(
        'POST',
        `/projects/${encodeURIComponent(projectId)}/entitlements/${encodeURIComponent(ent.id)}/actions/attach_products`,
        { product_ids: matchingProductIds }
      );
      console.log(
        `  -> Attached ${matchingProductIds.length} product(s) to entitlement ${ent.lookup_key}`
      );
    }
  }

  // 3. Ensure Offerings, Packages & Product attachments
  const existingOfferings = await listAll(`/projects/${encodeURIComponent(projectId)}/offerings`);
  const offeringByKey = new Map(existingOfferings.map((o) => [o.lookup_key, o]));

  for (const offSpec of blueprint.offerings) {
    let offering = offeringByKey.get(offSpec.lookup_key);
    if (!offering) {
      offering = await rcRequest('POST', `/projects/${encodeURIComponent(projectId)}/offerings`, {
        lookup_key: offSpec.lookup_key,
        display_name: offSpec.display_name,
        metadata: offSpec.metadata || {},
      });
      offeringByKey.set(offering.lookup_key, offering);
      console.log(`+ Created offering: ${offering.lookup_key} (${offering.id})`);
    } else {
      console.log(`= Offering exists: ${offering.lookup_key} (${offering.id})`);
    }

    if (offSpec.is_current && !offering.is_current) {
      await rcRequest(
        'POST',
        `/projects/${encodeURIComponent(projectId)}/offerings/${encodeURIComponent(offering.id)}`,
        { is_current: true }
      );
      console.log(`  -> Set offering "${offering.lookup_key}" as Current`);
    }

    const existingPackages = await listAll(
      `/projects/${encodeURIComponent(projectId)}/offerings/${encodeURIComponent(offering.id)}/packages`
    );
    const pkgByKey = new Map(existingPackages.map((p) => [p.lookup_key, p]));

    for (const pkgSpec of offSpec.packages) {
      let pkg = pkgByKey.get(pkgSpec.lookup_key);
      if (!pkg) {
        pkg = await rcRequest(
          'POST',
          `/projects/${encodeURIComponent(projectId)}/offerings/${encodeURIComponent(offering.id)}/packages`,
          {
            lookup_key: pkgSpec.lookup_key,
            display_name: pkgSpec.display_name,
            position: pkgSpec.position,
          }
        );
        pkgByKey.set(pkg.lookup_key, pkg);
        console.log(`  + Created package: ${pkg.lookup_key} (${pkg.id})`);
      } else {
        console.log(`  = Package exists: ${pkg.lookup_key} (${pkg.id})`);
      }

      const pkgProducts = (pkgSpec.product_store_identifiers || []).flatMap((storeId) =>
        (productsByStoreId.get(storeId) || []).map((prod) => ({
          product_id: prod.id,
          eligibility_criteria: 'all',
        }))
      );

      if (pkgProducts.length > 0) {
        await rcRequest(
          'POST',
          `/projects/${encodeURIComponent(projectId)}/packages/${encodeURIComponent(pkg.id)}/actions/attach_products`,
          { products: pkgProducts }
        );
        console.log(`    -> Attached ${pkgProducts.length} product(s) to package ${pkg.lookup_key}`);
      }
    }
  }

  console.log('\nRevenueCat project provisioning complete.');
  console.log(
    'Next: In RevenueCat Dashboard, attach a Web Billing Paywall template to the "default" offering (optional — EnZIME automatically renders it via presentPaywall or uses its built-in paywall) and configure the webhook URL to https://<your-app-url>/api/billing/webhook.'
  );
}

run().catch((err) => {
  console.error('RevenueCat provisioning failed:', err.message);
  process.exit(1);
});
