import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { GoogleGenAI, Type } from '@google/genai';
import { buildZimBinary, ZimBuildSpec } from './src/lib/zimBinary.ts';
import { createRevenueCatRouter } from './src/server/revenuecat.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const HOSTED_SYNTHESIS_ENABLED = process.env.APP_ENABLE_HOSTED_AI === 'true';
const HOSTED_MODEL = process.env.APP_HOSTED_AI_MODEL || 'gemini-4-hydrogen';
const HOSTED_COST_PLUS_MULTIPLIER = Math.max(
  1.15,
  Number(process.env.APP_HOSTED_AI_COST_PLUS_MULTIPLIER || 1.35)
);

// Upstream provider rates (USD per 1M tokens) used for transparent full cost-plus billing
const MODEL_TOKEN_RATES_USD_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-4-hydrogen': { input: 0.3, output: 2.5 },
  'gemini-3.1-flash-lite': { input: 0.1, output: 0.4 },
};

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

/**
 * Curated EnZIME Library catalog entries backed by real binary ZIM v6
 * archives built on demand with real SHA-256 checksums (AnZimmermanLib compatible).
 */
interface EnzimeCatalogPack {
  id: string;
  filename: string;
  title: string;
  shortLabel: string;
  language: 'en' | 'es';
  tier: 'free' | 'pro_lite';
  publisher: string;
  description: string;
  domains: string[];
  spec: ZimBuildSpec;
}

const ENZIME_LIBRARY_PACKS: EnzimeCatalogPack[] = [
  {
    id: 'enzime-starter-field',
    filename: 'enzime_field_starter_2026.zim',
    title: 'EnZIME Field Starter · Trauma, Hydration & Water',
    shortLabel: 'Field Starter',
    language: 'en',
    tier: 'free',
    publisher: 'EnZIME Library',
    description:
      'Bundled offline reference covering field wound irrigation, oral rehydration therapy, and slow-sand water purification.',
    domains: ['Emergency Medicine', 'Water & Sanitation'],
    spec: {
      name: 'enzime_field_starter_2026',
      title: 'EnZIME Field Starter · Trauma, Hydration & Water',
      description: 'Offline starter pack for trauma lavage, ORS hydration, and biosand water systems.',
      language: 'en',
      creator: 'EnZIME Library',
      articles: [
        {
          slug: 'field-wound-irrigation',
          title: 'Field wound irrigation & dressing',
          domain: 'Emergency Medicine',
          topic: 'Wound Care & Lavage',
          kicker: 'Emergency Medicine · Field Reference',
          html: `
            <p>High-volume, low-pressure irrigation is the single most effective step in reducing bacterial load and preventing infection in acute soft-tissue wounds when sterile clinical facilities are unavailable.</p>
            <h2>1. Solution selection &amp; volume</h2>
            <p>Potable drinking water is clinically equivalent to sterile normal saline for initial irrigation of uncomplicated lacerations. Use at least 150–500 mL per centimeter of wound length, delivered via an 18- or 19-gauge catheter tip to achieve 5–8 psi without driving debris deeper into tissue planes.</p>
            <div data-block-type="caution" data-label="Clinical caution">Avoid concentrated hydrogen peroxide or full-strength povidone-iodine inside open tissue beds; both damage fibroblasts and delay epithelialization.</div>
          `,
        },
        {
          slug: 'oral-rehydration-therapy',
          title: 'Oral rehydration therapy & field mixing',
          domain: 'Emergency Medicine',
          topic: 'Hydration & Shock',
          kicker: 'Emergency Medicine · Hydration Protocol',
          html: `
            <p>Sodium-glucose cotransport in the small intestine remains intact during secretory diarrhea and restores intravascular volume safely across mild to moderate dehydration without intravenous access.</p>
            <h2>1. Standardized field ratio</h2>
            <p>Dissolve 6 level teaspoons of sugar (25 g) and 1/2 level teaspoon of salt (2.9 g) in exactly 1.0 liter of clean drinking water. Stir until completely clear before sipping in 5–10 mL aliquots every few minutes.</p>
            <div data-block-type="caution" data-label="Osmotic safety check">Excess salt concentration draws fluid back into the gut lumen and worsens hypernatremia — tasting the solution should never exceed the saltiness of tears.</div>
          `,
        },
        {
          slug: 'biosand-water-filtration',
          title: 'Slow sand & biosand water filtration',
          domain: 'Water & Sanitation',
          topic: 'Biological Filtration',
          kicker: 'Water & Sanitation · Appropriate Tech',
          html: `
            <p>Unlike mechanical cartridge filters, a biosand filter relies primarily on the schmutzdecke biological layer — a living biofilm of protozoa, bacteria, and algae in the top 2 cm of fine sand — to consume pathogens.</p>
            <h2>1. Standing water depth &amp; media grading</h2>
            <p>Maintain a standing water depth of exactly 4 to 5 cm above the sand bed during pause periods so dissolved oxygen diffuses downward to keep aerobic microbes alive. A diffuser plate prevents pour turbulence from disturbing the biofilm.</p>
            <div data-block-type="caution" data-label="Post-filtration disinfection">Biosand beds remove 90–99% of bacteria and protozoa but achieve lower log-reduction for enteric viruses — always follow filtration with solar disinfection (SODIS), boiling, or free chlorine when viral loads are suspected.</div>
          `,
        },
      ],
    },
  },
  {
    id: 'enzime-prepper-power-comms',
    filename: 'enzime_offgrid_power_comms_2026.zim',
    title: 'EnZIME Pro-Prepper · Off-Grid Power, Solar & Radio',
    shortLabel: 'Power & Radio',
    language: 'en',
    tier: 'free',
    publisher: 'EnZIME Curated Pack',
    description:
      'Field troubleshooting for LiFePO4 battery banks, MPPT solar charge controllers, and VHF/HF emergency radio antennas.',
    domains: ['Off-Grid Power', 'Emergency Comms'],
    spec: {
      name: 'enzime_offgrid_power_comms_2026',
      title: 'EnZIME Pro-Prepper · Off-Grid Power, Solar & Radio',
      description: 'Solar MPPT sizing, LiFePO4 cold-weather protection, and dipole radio deployment.',
      language: 'en',
      creator: 'EnZIME Curated Pack',
      articles: [
        {
          slug: 'lifepo4-cold-charging',
          title: 'LiFePO4 battery cold-temperature protection',
          domain: 'Off-Grid Power',
          topic: 'Battery Banks',
          kicker: 'Off-Grid Power · Energy Storage',
          html: `
            <p>Lithium iron phosphate (LiFePO4) cells can safely discharge down to -20 C, but charging below 0 C causes permanent lithium plating on the anode and rapid capacity loss.</p>
            <h2>1. Field thermal management</h2>
            <p>Configure the BMS low-temperature charge cutoff at 2 C with a 5 C recovery hysteresis. Insulate battery enclosures with closed-cell foam and route a thermostatically switched 12 V silicone warming pad powered from the solar array before bulk charging begins.</p>
            <div data-block-type="caution" data-label="Electrical safety">Never bypass a cold-tripped BMS by applying an unregulated alternator feed; internal cell shorts can develop after repeated sub-freezing charge cycles.</div>
          `,
        },
        {
          slug: 'vhf-emergency-dipole',
          title: 'Field expedient VHF half-wave dipole antenna',
          domain: 'Emergency Comms',
          topic: 'VHF / UHF Antennas',
          kicker: 'Emergency Comms · Radio Systems',
          html: `
            <p>When a handheld transceiver rubber-duck antenna cannot reach a ridge repeater, elevating a cut-wire half-wave dipole 4 meters into a tree branch can improve effective radiated signal by 6 to 10 dB.</p>
            <h2>1. Cutting formula for 2-meter band</h2>
            <p>Use total length L (feet) = 468 / frequency (MHz). For 146.52 MHz national simplex calling frequency, cut two equal legs of 19.2 inches (48.7 cm) from stranded copper wire, solder to RG-58 coax center and shield, and orient vertically for FM repeater polarization.</p>
            <div data-block-type="caution" data-label="RF safety">Keep antenna elements at least 3 meters clear of overhead power lines and verify SWR below 2:1 before transmitting at high power.</div>
          `,
        },
      ],
    },
  },
  {
    id: 'enzime-aviation-nav',
    filename: 'enzime_aviation_nav_2026.zim',
    title: 'EnZIME Aviation · Instruments, Weather & Dead Reckoning',
    shortLabel: 'Aviation Nav',
    language: 'en',
    tier: 'free',
    publisher: 'EnZIME Library',
    description:
      'FAA-derived flight instrument failure modes, pitot-static icing diagnostics, and compass turning errors for offline cockpit study.',
    domains: ['Aviation & Navigation', 'Weather Theory'],
    spec: {
      name: 'enzime_aviation_nav_2026',
      title: 'EnZIME Aviation · Instruments, Weather & Dead Reckoning',
      description: 'Pitot-static blockages, alternate static errors, and convective weather avoidance.',
      language: 'en',
      creator: 'EnZIME Library',
      articles: [
        {
          slug: 'pitot-static-icing',
          title: 'Pitot-static blockages & instrument interpretation',
          domain: 'Aviation & Navigation',
          topic: 'Flight Instruments',
          kicker: 'FAA-H-8083-25C · Flight Instruments',
          html: `
            <p>The airspeed indicator measures dynamic pressure (ram minus static) by comparing ram air pressure from the pitot tube against ambient static pressure from the static port.</p>
            <h2>1. Ram &amp; drain hole obstruction</h2>
            <p>If both the pitot inlet and drain hole freeze shut, trapped pressure causes the airspeed indicator to act like an altimeter — reading higher as the aircraft climbs while descending yields an erroneously low airspeed reading.</p>
            <div data-block-type="caution" data-label="Alternate static source error">Opening the alternate static valve causes the altimeter to read slightly higher and VSI to show a momentary climb due to lower cabin pressure inside unpressurized aircraft.</div>
          `,
        },
        {
          slug: 'mountain-wave-turbulence',
          title: 'Mountain wave & lee-side turbulence avoidance',
          domain: 'Weather Theory',
          topic: 'Mountain Meteorology',
          kicker: 'Weather Theory · Mountain Flying',
          html: `
            <p>Strong stable airflow perpendicular to a mountain ridge exceeding 25 knots generates standing lenticular waves and severe rotor turbulence on the downwind lee slope.</p>
            <h2>1. Ridge crossing procedure</h2>
            <p>Approach mountain ridges at a 45-degree angle with at least 2,000 feet of vertical clearance above the crest so you can turn immediately toward lower terrain if encountering sustained downdrafts exceeding climb capability.</p>
            <div data-block-type="caution" data-label="Rotor hazard">Roll clouds beneath lenticular formations mark violent horizontal shear and extreme turbulence — remain well clear even when air appears smooth above.</div>
          `,
        },
      ],
    },
  },
  {
    id: 'enzime-med-es',
    filename: 'enzime_medicina_campo_es_2026.zim',
    title: 'EnZIME Medicina de Campo · Triaje e Hidratación (ES)',
    shortLabel: 'Medicina ES',
    language: 'es',
    tier: 'free',
    publisher: 'EnZIME Library',
    description:
      'Referencia médica sin conexión en español sobre irrigación de heridas y rehidratación oral en campo.',
    domains: ['Emergency Medicine'],
    spec: {
      name: 'enzime_medicina_campo_es_2026',
      title: 'EnZIME Medicina de Campo · Triaje e Hidratación (ES)',
      description: 'Guías prácticas de irrigación y sales de rehidratación oral sin conexión.',
      language: 'es',
      creator: 'EnZIME Library',
      articles: [
        {
          slug: 'rehidratacion-oral-es',
          title: 'Terapia de rehidratación oral en campo',
          domain: 'Emergency Medicine',
          topic: 'Hydration & Shock',
          kicker: 'Medicina de Emergencia · Hidratación',
          html: `
            <p>La solución de rehidratación oral restablece el volumen intravascular de forma segura en deshidratación leve a moderada aprovechando el cotransporte sodio-glucosa intestinal.</p>
            <h2>1. Proporción estándar por litro</h2>
            <p>Disuelva 6 cucharaditas rasas de azúcar y media cucharadita rasa de sal en 1.0 litro de agua potable limpia. Administre en sorbos pequeños cada pocos minutos.</p>
            <div data-block-type="caution" data-label="Control osmótico">El sabor nunca debe superar la salinidad de las lágrimas; el exceso de sal agrava la pérdida de líquidos.</div>
          `,
        },
      ],
    },
  },
];

// Cache built EnZIME ZIM binaries + real SHA-256 digests in memory
const builtEnzimeCache = new Map<string, { bytes: Buffer; sha256: string }>();

function getBuiltEnzimePack(pack: EnzimeCatalogPack): { bytes: Buffer; sha256: string } {
  const existing = builtEnzimeCache.get(pack.id);
  if (existing) return existing;
  const uint8 = buildZimBinary(pack.spec);
  const bytes = Buffer.from(uint8);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const entry = { bytes, sha256 };
  builtEnzimeCache.set(pack.id, entry);
  return entry;
}

const ALLOWED_KIWIX_HOSTS = new Set([
  'library.kiwix.org',
  'download.kiwix.org',
  'mirrors.dotsrc.org',
  'mirror.download.kiwix.org',
]);

function isAllowedKiwixHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_KIWIX_HOSTS.has(host) || host.endsWith('.kiwix.org');
  } catch {
    return false;
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1].trim()) : '';
}

interface ParsedKiwixEntry {
  id: string;
  title: string;
  filename: string;
  description: string;
  language: string;
  rawLanguage: string;
  bookName: string;
  flavour: string;
  mediaBadge: string;
  articleCount: number;
  updated: string;
  publisher: string;
  category: string;
  acquisitionUrl: string;
  advertisedSizeBytes: number;
  featured?: boolean;
}

function classifyKiwixMediaBadge(flavour: string, tags: string, filename: string): string {
  const f = flavour.toLowerCase();
  const t = tags.toLowerCase();
  const fn = filename.toLowerCase();
  if (f === 'mini' || fn.includes('_mini_')) return 'Text-only · Compact summaries';
  if (f === 'nopic' || fn.includes('_nopic_') || t.includes('_pictures:no')) {
    return 'Text-only · Full articles';
  }
  if (t.includes('_videos:yes')) return 'With images & media';
  if (f === 'maxi' || fn.includes('_maxi_') || t.includes('_pictures:yes')) {
    return 'With images & media';
  }
  return 'Standard edition';
}

function formatWikipediaTitle(
  baseTitle: string,
  bookName: string,
  flavour: string,
  tags: string
): string {
  const f = flavour.toLowerCase();
  const hasVideos = tags.toLowerCase().includes('_videos:yes');
  if (bookName === 'wikipedia_en_all') {
    if (f === 'nopic') return 'Wikipedia (English) — Text-only (Full articles)';
    if (f === 'maxi') {
      return hasVideos
        ? 'Wikipedia (English) — Full with images & media'
        : 'Wikipedia (English) — Full with images & media';
    }
    if (f === 'mini') return 'Wikipedia (English) — Text-only (Compact summaries)';
  }
  if (bookName === 'wikipedia_en_top') {
    if (f === 'nopic') return 'Best of Wikipedia (English · Top 100k) — Text-only';
    if (f === 'maxi') return 'Best of Wikipedia (English · Top 100k) — With images & media';
    if (f === 'mini') return 'Best of Wikipedia (English · Top 100k) — Compact text-only';
  }
  return baseTitle;
}

function parseKiwixOpdsXml(xml: string): { total?: number; entries: ParsedKiwixEntry[] } {
  if (/<!DOCTYPE/i.test(xml)) {
    throw new Error('Rejected catalog XML containing DTD declaration.');
  }
  const totalMatch = xml.match(/<totalResults[^>]*>(\d+)<\/totalResults>/i);
  const total = totalMatch ? Number(totalMatch[1]) : undefined;

  const entryMatches = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const entries = entryMatches
    .map((block) => {
      const id = extractXmlTag(block, 'id');
      const rawTitle = extractXmlTag(block, 'title');
      const summary = extractXmlTag(block, 'summary');
      const rawLanguage = (extractXmlTag(block, 'language') || 'eng').toLowerCase().trim();
      const updated = extractXmlTag(block, 'updated');
      const bookName = extractXmlTag(block, 'name');
      const flavour = extractXmlTag(block, 'flavour').toLowerCase();
      const tags = extractXmlTag(block, 'tags');
      const articleCount = Number(extractXmlTag(block, 'articleCount') || 0) || 0;
      const authorBlock = block.match(/<author>[\s\S]*?<\/author>/i)?.[0] ?? '';
      const publisher = extractXmlTag(authorBlock, 'name') || 'Kiwix';
      const category = extractXmlTag(block, 'category') || 'encyclopedia';
      const acqLinkMatch = block.match(
        /<link[^>]+rel="http:\/\/opds-spec\.org\/acquisition\/open-access"[^>]*>/i
      );
      const hrefMatch = acqLinkMatch?.[0].match(/href="([^"]+)"/i);
      const lengthMatch = acqLinkMatch?.[0].match(/length="(\d+)"/i);
      const acquisitionUrl = hrefMatch ? decodeXmlEntities(hrefMatch[1]) : '';
      const advertisedSizeBytes = lengthMatch ? Number(lengthMatch[1]) : 0;

      if (!id || !rawTitle || !acquisitionUrl || !isAllowedKiwixHttpsUrl(acquisitionUrl)) {
        return null;
      }

      const rawFilename =
        acquisitionUrl
          .split('/')
          .pop()
          ?.replace(/\.meta4$/i, '') || `${id}.zim`;

      const mediaBadge = classifyKiwixMediaBadge(flavour, tags, rawFilename);
      const title = formatWikipediaTitle(rawTitle, bookName, flavour, tags);
      const primaryLang = rawLanguage.split(',')[0].trim();

      return {
        id,
        title,
        filename: rawFilename,
        description: summary || 'Verified ZIM archive from Kiwix Library.',
        language: primaryLang.slice(0, 2).toLowerCase(),
        rawLanguage,
        bookName,
        flavour,
        mediaBadge,
        articleCount,
        updated,
        publisher,
        category,
        acquisitionUrl,
        advertisedSizeBytes,
      };
    })
    .filter((item): item is ParsedKiwixEntry => Boolean(item));

  return { total, entries };
}

async function fetchKiwixFeed(url: string): Promise<{ total?: number; entries: ParsedKiwixEntry[] }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'EnZIME-v5-Catalog/5.0' },
    });
    if (!response.ok) {
      throw new Error(`Kiwix Library returned HTTP ${response.status}`);
    }
    const xml = await response.text();
    if (xml.length > 4 * 1024 * 1024) {
      throw new Error('Kiwix Library response exceeded safety ceiling.');
    }
    return parseKiwixOpdsXml(xml);
  } finally {
    clearTimeout(timeout);
  }
}

const NON_LATIN_SCRIPT_RE =
  /[\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0600-\u06FF\u0590-\u05FF\u0900-\u097F\u0E00-\u0E7F]/;

function matchesStrictLanguage(entry: ParsedKiwixEntry, lang: string): boolean {
  if (!lang || lang === 'all') return true;
  const parts = entry.rawLanguage
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (lang === 'en') {
    // Strictly English-only: reject multilingual (_mul_), non-English subdomains (ru., ja., etc.), and non-Latin titles
    if (parts.length !== 1) return false;
    if (parts[0] !== 'eng' && parts[0] !== 'en') return false;
    if (
      entry.filename.includes('_mul_') ||
      entry.bookName.includes('_mul_') ||
      /^(?!en\.)[a-z]{2,3}\.(stackoverflow|wikipedia|wiktionary|wikibooks|wikiquote|wikisource|wikivoyage|wikiversity)\b/i.test(
        entry.bookName
      )
    ) {
      return false;
    }
    if (NON_LATIN_SCRIPT_RE.test(entry.title)) {
      return false;
    }
    return true;
  }
  if (lang === 'es') {
    if (parts.length !== 1) return false;
    return parts[0] === 'spa' || parts[0] === 'es';
  }
  return parts.includes(lang);
}

function parseMetalinkXml(xml: string) {
  if (/<!DOCTYPE/i.test(xml)) {
    throw new Error('Rejected Metalink XML containing DTD declaration.');
  }
  const nameMatch = xml.match(/<file[^>]+name="([^"]+)"/i);
  const sizeMatch = xml.match(/<size>(\d+)<\/size>/i);
  const hashMatches = [...xml.matchAll(/<hash[^>]+type="([^"]+)"[^>]*>([a-fA-F0-9]+)<\/hash>/gi)];
  // Match actual download mirror <url ...>https://...zim</url> inside <file> (avoiding <publisher><url>https://kiwix.org</url>)
  const urlTagMatches = [...xml.matchAll(/<url([^>]*)>(https:\/\/[^<]+)<\/url>/gi)];

  const digests = hashMatches.map((m) => ({
    algorithm: m[1].toLowerCase(),
    hex: m[2].toLowerCase(),
  }));

  const parsedUrls = urlTagMatches
    .map((m) => {
      const attrs = m[1] || '';
      const rawUrl = decodeXmlEntities(m[2].trim());
      const prioMatch = attrs.match(/priority="(\d+)"/i);
      const priority = prioMatch ? Number(prioMatch[1]) : 999;
      return { url: rawUrl, priority };
    })
    .filter(({ url }) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
        return /\.zim(\?.*)?$/i.test(parsed.pathname);
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.priority - b.priority);

  const mirrors = [...new Set(parsedUrls.map((p) => p.url))].slice(0, 8);

  return {
    fileName: nameMatch ? decodeXmlEntities(nameMatch[1]) : 'archive.zim',
    sizeBytes: sizeMatch ? Number(sizeMatch[1]) : 0,
    digests,
    mirrors,
  };
}

async function startServer() {
  const app = express();
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.use('/api/billing', createRevenueCatRouter());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hostedSynthesisEnabled: HOSTED_SYNTHESIS_ENABLED,
      hostedModel: HOSTED_MODEL,
      hostedBillingPolicy: 'prepaid_cost_plus',
      hostedCostPlusMultiplier: HOSTED_COST_PLUS_MULTIPLIER,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      revenueCatWebConfigured: Boolean(
        process.env.VITE_REVENUECAT_PUBLIC_KEY || process.env.REVENUECAT_WEB_PUBLIC_KEY || process.env.VITE_REVENUECAT_WEB_PUBLIC_KEY
      ),
      revenueCatServerConfigured: Boolean(process.env.REVENUECAT_SECRET_KEY),
      v4Pin: '25764bae0a9d52d53dd94c9681bdc4ea9e7291bf',
    });
  });

  // EnZIME Library Catalog (real verifiable ZIM binaries built to AnZimmermanLib v6 layout)
  app.get('/api/catalog/enzime', (_req, res) => {
    const items = ENZIME_LIBRARY_PACKS.map((pack) => {
      const built = getBuiltEnzimePack(pack);
      return {
        id: pack.id,
        source: 'enzime' as const,
        filename: pack.filename,
        title: pack.title,
        shortLabel: pack.shortLabel,
        language: pack.language,
        tier: pack.tier,
        publisher: pack.publisher,
        description: pack.description,
        domains: pack.domains,
        sizeBytes: built.bytes.length,
        articleCount: pack.spec.articles.length,
        sha256: built.sha256,
        downloadUrl: `/api/catalog/download?source=enzime&id=${encodeURIComponent(pack.id)}`,
      };
    });
    res.json({ source: 'enzime', items });
  });

  // Kiwix Library Catalog Proxy (strict primary language filtering + featured English Wikipedia + Prepper category)
  app.get('/api/catalog/kiwix', async (req, res) => {
    try {
      const q = String(req.query.q ?? '').trim().slice(0, 120);
      const lang = String(req.query.lang ?? 'en').trim().slice(0, 8);
      const media = String(req.query.media ?? 'all').trim().toLowerCase();
      const category = String(req.query.category ?? 'default').trim().toLowerCase();
      const start = Math.max(0, Math.min(1000, Number(req.query.start ?? 0) || 0));
      const count = Math.max(1, Math.min(25, Number(req.query.count ?? 18) || 18));

      const opdsLang = lang === 'en' ? 'eng' : lang === 'es' ? 'spa' : lang;
      const langParam = opdsLang && opdsLang !== 'all' ? `&lang=${encodeURIComponent(opdsLang)}` : '';

      const featuredEntries: ParsedKiwixEntry[] = [];
      let generalFeed: { total?: number; entries: ParsedKiwixEntry[] } = { total: 0, entries: [] };

      const curatedCategoryUrls: Record<string, string[]> = {
        prepper: [
          `https://library.kiwix.org/catalog/v2/entries?q=post-disaster${langParam}&count=6`,
          `https://library.kiwix.org/catalog/v2/entries?q=ready.gov${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?name=wikipedia_en_medicine&lang=eng&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=food%20for%20preppers${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=appropedia${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=survival${langParam}&count=6`,
          `https://library.kiwix.org/catalog/v2/entries?q=prepper${langParam}&count=6`,
        ],
        family: [
          `https://library.kiwix.org/catalog/v2/entries?q=vikidia${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=khan%20academy${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=phet${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=ted%20kids${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=ted-ed${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=storytelling${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=wikibooks${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=wikiversity${langParam}&count=4`,
        ],
        entertainment: [
          `https://library.kiwix.org/catalog/v2/entries?q=gutenberg${langParam}&count=5`,
          `https://library.kiwix.org/catalog/v2/entries?q=boardgames${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=board%20card%20games${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=chess${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=puzzling${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=wikisource${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=music%20theory${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=ted%20music${langParam}&count=4`,
        ],
        homestead: [
          `https://library.kiwix.org/catalog/v2/entries?q=food%20for%20preppers${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=public%20domain%20recipes${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=cooking${langParam}&count=5`,
          `https://library.kiwix.org/catalog/v2/entries?q=gardening${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=ifixit${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=home%20improvement${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=woodworking${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=pets${langParam}&count=4`,
          `https://library.kiwix.org/catalog/v2/entries?q=appropedia${langParam}&count=4`,
        ],
      };

      if (curatedCategoryUrls[category] && !q) {
        const settled = await Promise.allSettled(
          curatedCategoryUrls[category].map((u) => fetchKiwixFeed(u))
        );
        for (const r of settled) {
          if (r.status === 'fulfilled') {
            for (const entry of r.value.entries) {
              if (matchesStrictLanguage(entry, lang)) {
                featuredEntries.push({ ...entry, featured: true });
              }
            }
          }
        }
      } else {
        const generalUrl = new URL('https://library.kiwix.org/catalog/v2/entries');
        if (q) generalUrl.searchParams.set('q', q);
        if (opdsLang && opdsLang !== 'all') generalUrl.searchParams.set('lang', opdsLang);
        generalUrl.searchParams.set('start', String(start));
        // Request extra entries so strict single-language filtering still yields a rich page
        generalUrl.searchParams.set('count', String(Math.min(40, count + 18)));

        const includeFeaturedEnglishWiki =
          (lang === 'en' || lang === 'all') &&
          start === 0 &&
          (!q || /^wiki/i.test(q));

        if (includeFeaturedEnglishWiki) {
          const [wikiAllRes, wikiTopRes, wikiMedRes, disasterRes, generalRes] =
            await Promise.allSettled([
              fetchKiwixFeed(
                'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_all&count=6'
              ),
              fetchKiwixFeed(
                'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_top&count=6'
              ),
              fetchKiwixFeed(
                'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_medicine&count=3'
              ),
              fetchKiwixFeed(
                'https://library.kiwix.org/catalog/v2/entries?lang=eng&q=post-disaster&count=3'
              ),
              fetchKiwixFeed(generalUrl.toString()),
            ]);

          const wikiAll = wikiAllRes.status === 'fulfilled' ? wikiAllRes.value.entries : [];
          const wikiTop = wikiTopRes.status === 'fulfilled' ? wikiTopRes.value.entries : [];
          const wikiMed = wikiMedRes.status === 'fulfilled' ? wikiMedRes.value.entries : [];
          const disaster = disasterRes.status === 'fulfilled' ? disasterRes.value.entries : [];
          generalFeed =
            generalRes.status === 'fulfilled' ? generalRes.value : { total: 0, entries: [] };

          // Explicit priority order: English Wikipedia Text-Only (nopic), With Images & Media (maxi), Compact Text (mini), then Top 100k variants, then WikiMed & Post-Disaster
          const flavourRank = (f: string) =>
            f === 'nopic' ? 0 : f === 'maxi' ? 1 : f === 'mini' ? 2 : 3;

          wikiAll.sort((a, b) => flavourRank(a.flavour) - flavourRank(b.flavour));
          wikiTop.sort((a, b) => flavourRank(a.flavour) - flavourRank(b.flavour));
          wikiMed.sort((a, b) => flavourRank(a.flavour) - flavourRank(b.flavour));

          for (const e of [...wikiAll, ...wikiTop]) {
            featuredEntries.push({ ...e, featured: true });
          }
          for (const e of [...wikiMed.slice(0, 2), ...disaster.filter((d) => matchesStrictLanguage(d, lang)).slice(0, 2)]) {
            featuredEntries.push(e);
          }
        } else {
          generalFeed = await fetchKiwixFeed(generalUrl.toString());
        }
      }

      const seen = new Set<string>();
      const combined: ParsedKiwixEntry[] = [];

      for (const entry of featuredEntries) {
        if (!seen.has(entry.id)) {
          seen.add(entry.id);
          combined.push(entry);
        }
      }

      for (const entry of generalFeed.entries) {
        if (seen.has(entry.id)) continue;
        if (!matchesStrictLanguage(entry, lang)) continue;
        seen.add(entry.id);
        combined.push(entry);
      }

      const filteredByMedia = combined.filter((entry) => {
        if (media === 'text') {
          return (
            entry.flavour === 'mini' ||
            entry.flavour === 'nopic' ||
            entry.mediaBadge.toLowerCase().includes('text-only')
          );
        }
        if (media === 'images') {
          return (
            entry.flavour === 'maxi' ||
            entry.mediaBadge.toLowerCase().includes('images')
          );
        }
        return true;
      });

      res.json({
        source: 'kiwix',
        category,
        total: generalFeed.total ?? filteredByMedia.length,
        entries: filteredByMedia.slice(0, count),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach Kiwix Library right now.';
      res.status(502).json({ error: message });
    }
  });

  // Kiwix Metalink (.meta4) Resolver (strictly allowlisted to *.kiwix.org HTTPS)
  app.get('/api/catalog/kiwix/resolve', async (req, res) => {
    try {
      const rawUrl = String(req.query.url ?? '').trim();
      if (!rawUrl || !isAllowedKiwixHttpsUrl(rawUrl)) {
        res.status(400).json({ error: 'Acquisition URL must be an allowlisted Kiwix HTTPS URL.' });
        return;
      }

      if (!rawUrl.endsWith('.meta4')) {
        res.json({
          fileName: rawUrl.split('/').pop() || 'archive.zim',
          sizeBytes: 0,
          digests: [],
          mirrors: [rawUrl],
        });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(rawUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'EnZIME-v5-Catalog/5.0' },
      });
      clearTimeout(timeout);

      if (!response.ok) {
        res.status(502).json({ error: `Metalink fetch failed (HTTP ${response.status})` });
        return;
      }

      const xml = await response.text();
      res.json(parseMetalinkXml(xml));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to resolve Kiwix Metalink';
      res.status(502).json({ error: message });
    }
  });

  // Pre-Download DynDon Depth Planner for Kiwix / Wikipedia archives
  // Queries official Kiwix OPDS depth tiers (all_maxi -> all_nopic -> all_mini -> top_maxi -> top_nopic -> top_mini + subject packs)
  // so users can tailor Wikipedia & Kiwix depth to their exact available space BEFORE downloading a single byte.
  app.get('/api/catalog/kiwix/dyndon-plan', async (req, res) => {
    try {
      const filename = String(req.query.filename ?? '').trim().toLowerCase();
      const title = String(req.query.title ?? '').trim();
      const lang = String(req.query.lang ?? 'en').trim().toLowerCase();
      const budgetBytes = Math.max(0, Number(req.query.budgetBytes ?? 0) || 0);
      const media = String(req.query.media ?? 'auto').trim().toLowerCase(); // auto | text | images
      const mode = String(req.query.mode ?? 'uniform').trim().toLowerCase(); // uniform | weighted

      const opdsLang = lang === 'en' ? 'eng' : lang === 'es' ? 'spa' : lang;
      const langParam = opdsLang && opdsLang !== 'all' ? `&lang=${encodeURIComponent(opdsLang)}` : '';

      const isEnglishWiki =
        (filename.startsWith('wikipedia_en_') || /^wikipedia\s*\(english\)/i.test(title)) &&
        (lang === 'en' || lang === 'all' || filename.includes('_en_'));

      const feedUrls: string[] = [];
      let familyLabel = title || filename || 'Kiwix Archive';

      if (isEnglishWiki) {
        familyLabel = 'Wikipedia (English)';
        feedUrls.push(
          'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_all&count=8',
          'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_top&count=8',
          'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_simple_all&count=6'
        );
      } else {
        // Derive base book name without flavour/date suffix (e.g. wikipedia_es_all_maxi_2025-05.zim -> wikipedia_es_all)
        const baseMatch = filename
          .replace(/\.zim$/i, '')
          .replace(/_\d{4}-\d{2}$/, '')
          .replace(/_(maxi|nopic|mini|novid)$/, '');
        if (baseMatch) {
          feedUrls.push(
            `https://library.kiwix.org/catalog/v2/entries?name=${encodeURIComponent(baseMatch)}${langParam}&count=8`
          );
        }
        // If it's another language Wikipedia (e.g. wikipedia_es_all), also fetch its _top variant
        const wikiLangMatch = baseMatch.match(/^wikipedia_([a-z]{2,3})_(all|top)$/);
        if (wikiLangMatch) {
          const wLang = wikiLangMatch[1];
          familyLabel = `Wikipedia (${wLang.toUpperCase()})`;
          feedUrls.push(
            `https://library.kiwix.org/catalog/v2/entries?name=wikipedia_${wLang}_all${langParam}&count=6`,
            `https://library.kiwix.org/catalog/v2/entries?name=wikipedia_${wLang}_top${langParam}&count=6`
          );
        }
      }

      const priorityFeedUrls: string[] =
        mode === 'weighted' && isEnglishWiki
          ? [
              'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_medicine&count=4',
              'https://library.kiwix.org/catalog/v2/entries?lang=eng&q=post-disaster&count=3',
              'https://library.kiwix.org/catalog/v2/entries?lang=eng&name=wikipedia_en_chemistry&count=2',
            ]
          : [];

      const [mainSettled, prioSettled] = await Promise.all([
        Promise.allSettled(feedUrls.map((u) => fetchKiwixFeed(u))),
        Promise.allSettled(priorityFeedUrls.map((u) => fetchKiwixFeed(u))),
      ]);

      const seen = new Set<string>();
      const rawTiers: ParsedKiwixEntry[] = [];
      for (const r of mainSettled) {
        if (r.status === 'fulfilled') {
          for (const entry of r.value.entries) {
            if (!seen.has(entry.filename) && matchesStrictLanguage(entry, lang)) {
              seen.add(entry.filename);
              rawTiers.push(entry);
            }
          }
        }
      }

      const classifyDepth = (e: ParsedKiwixEntry): { depthRank: number; depthLabel: string; coverageSummary: string } => {
        const fn = e.filename.toLowerCase();
        const fl = e.flavour.toLowerCase();
        if (fn.includes('_all_') && fl === 'maxi') {
          return {
            depthRank: 100,
            depthLabel: '100% Full Depth · Images & Media',
            coverageSummary: 'Every article with full-resolution images, diagrams, and math.',
          };
        }
        if (fn.includes('_all_') && fl === 'nopic') {
          return {
            depthRank: 85,
            depthLabel: 'Full Articles · Text-Only (No Images)',
            coverageSummary: '100% of full article bodies; strips photos to cut storage ~58%.',
          };
        }
        if (fn.includes('_all_') && fl === 'mini') {
          return {
            depthRank: 65,
            depthLabel: 'Full Index · Compact Summaries',
            coverageSummary: 'All article titles with lead intros & infoboxes at ~12% the size.',
          };
        }
        if (fn.includes('_top_') && fl === 'maxi') {
          return {
            depthRank: 55,
            depthLabel: 'Top 100k Articles · Images & Media',
            coverageSummary: '100,000 highest-priority articles with images and illustrations.',
          };
        }
        if (fn.includes('_top_') && fl === 'nopic') {
          return {
            depthRank: 45,
            depthLabel: 'Top 100k Articles · Text-Only',
            coverageSummary: '100,000 essential articles in full text without images.',
          };
        }
        if (fn.includes('_top_') && fl === 'mini') {
          return {
            depthRank: 30,
            depthLabel: 'Top 100k Articles · Compact Summaries',
            coverageSummary: 'Ultra-compact essential reference summaries for small storage.',
          };
        }
        if (fn.includes('_simple_')) {
          return {
            depthRank: fl === 'maxi' ? 38 : fl === 'nopic' ? 28 : 20,
            depthLabel: `Simple English · ${fl === 'maxi' ? 'With Images' : fl === 'nopic' ? 'Text-Only' : 'Compact'}`,
            coverageSummary: 'Plain-language encyclopedia edition optimized for tight space.',
          };
        }
        if (fl === 'maxi') {
          return {
            depthRank: 90,
            depthLabel: 'Full Edition · Images & Media',
            coverageSummary: 'Complete edition including images and media.',
          };
        }
        if (fl === 'nopic') {
          return {
            depthRank: 70,
            depthLabel: 'Text-Only Edition (No Images)',
            coverageSummary: 'Full article text with images removed to save space.',
          };
        }
        if (fl === 'mini') {
          return {
            depthRank: 40,
            depthLabel: 'Compact Summary Edition',
            coverageSummary: 'Lead summaries and key facts for minimal storage footprint.',
          };
        }
        return {
          depthRank: 80,
          depthLabel: e.mediaBadge || 'Standard Edition',
          coverageSummary: 'Official Kiwix archive edition.',
        };
      };

      const tiers = rawTiers
        .map((e) => {
          const meta = classifyDepth(e);
          const fitsBudget = budgetBytes <= 0 || e.advertisedSizeBytes <= budgetBytes;
          const matchesMedia =
            media === 'auto'
              ? true
              : media === 'text'
              ? e.flavour === 'nopic' || e.flavour === 'mini'
              : e.flavour === 'maxi';
          return {
            id: e.id,
            title: e.title,
            filename: e.filename,
            language: e.language,
            publisher: e.publisher,
            description: e.description,
            acquisitionUrl: e.acquisitionUrl,
            sizeBytes: e.advertisedSizeBytes,
            articleCount: e.articleCount,
            flavour: e.flavour,
            mediaBadge: e.mediaBadge,
            depthRank: meta.depthRank,
            depthLabel: meta.depthLabel,
            coverageSummary: meta.coverageSummary,
            fitsBudget,
            matchesMedia,
          };
        })
        .sort((a, b) => b.depthRank - a.depthRank || b.sizeBytes - a.sizeBytes);

      // Pick the highest-depth edition that fits within budgetBytes and respects media policy
      const fittingPreferred = tiers.filter((t) => t.fitsBudget && t.matchesMedia);
      const fittingAny = tiers.filter((t) => t.fitsBudget);
      const recommended =
        fittingPreferred[0] ?? fittingAny[0] ?? tiers[tiers.length - 1] ?? null;

      // In weighted mode, collect priority subject packs (e.g. WikiMed) that fit in remaining space
      const priorityCompanions: Array<{
        id: string;
        title: string;
        filename: string;
        language: string;
        publisher: string;
        description: string;
        acquisitionUrl: string;
        sizeBytes: number;
        articleCount: number;
        flavour: string;
        mediaBadge: string;
        priorityRole: string;
      }> = [];

      if (mode === 'weighted') {
        const pSeen = new Set<string>();
        const remainingForCompanion =
          budgetBytes > 0 && recommended && recommended.fitsBudget
            ? Math.max(0, budgetBytes - recommended.sizeBytes)
            : budgetBytes;
        for (const r of prioSettled) {
          if (r.status === 'fulfilled') {
            for (const entry of r.value.entries) {
              if (pSeen.has(entry.filename) || !matchesStrictLanguage(entry, lang)) continue;
              if (media === 'text' && entry.flavour === 'maxi') continue;
              pSeen.add(entry.filename);
              const fitsAlongside =
                budgetBytes <= 0 ||
                entry.advertisedSizeBytes <= remainingForCompanion ||
                entry.advertisedSizeBytes <= budgetBytes;
              if (fitsAlongside) {
                priorityCompanions.push({
                  id: entry.id,
                  title: entry.title,
                  filename: entry.filename,
                  language: entry.language,
                  publisher: entry.publisher,
                  description: entry.description,
                  acquisitionUrl: entry.acquisitionUrl,
                  sizeBytes: entry.advertisedSizeBytes,
                  articleCount: entry.articleCount,
                  flavour: entry.flavour,
                  mediaBadge: entry.mediaBadge,
                  priorityRole: entry.filename.includes('medicine')
                    ? '100% Medical Depth Priority'
                    : entry.filename.includes('disaster')
                    ? '100% Disaster & Survival Priority'
                    : '100% Science Reference Priority',
                });
              }
            }
          }
        }
      }

      res.json({
        family: familyLabel,
        budgetBytes,
        mode,
        media,
        tiers,
        recommendedFilename: recommended?.filename ?? null,
        priorityCompanions: priorityCompanions.slice(0, 4),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to plan DynDon depth tiers right now.';
      res.status(502).json({ error: message });
    }
  });

  // Real On-the-Fly HTTP Range ZIM v6 Cluster-Remapping Stream (Pre-Download DynDon)
  // Uses HTTP Range requests against the remote Kiwix mirror to read ONLY the 80-byte ZIM header,
  // MIME list, selected directory entries, and selected clusters — remapping clusterNumber indices
  // on the fly into a valid, compact ZIM v6 archive that fits targetBytes WITHOUT ever downloading
  // the full 49-118 GiB source archive.
  app.get('/api/catalog/kiwix/dyndon-stream', async (req, res) => {
    try {
      const rawUrl = String(req.query.url ?? '').trim();
      const targetBytes = Math.max(
        2 * 1024 * 1024,
        Math.min(2 * 1024 * 1024 * 1024, Number(req.query.targetBytes ?? 25 * 1024 * 1024) || 25 * 1024 * 1024)
      );
      const mode = String(req.query.mode ?? 'uniform').trim().toLowerCase(); // uniform | weighted
      const dryRun = String(req.query.preview ?? '') === '1';

      if (!rawUrl || !isAllowedKiwixHttpsUrl(rawUrl)) {
        res.status(400).json({ error: 'Only allowlisted Kiwix HTTPS URLs support on-the-fly DynDon remapping.' });
        return;
      }

      // 1. Resolve .meta4 metalink to real HTTPS .zim mirror(s)
      let mirrorUrls: string[] = [rawUrl];
      let sourceFilename = rawUrl.split('/').pop()?.replace(/\.meta4$/i, '') || 'archive.zim';
      let remoteTotalBytes = 0;

      if (rawUrl.endsWith('.meta4')) {
        const metaResp = await fetch(rawUrl, { headers: { 'User-Agent': 'EnZIME-v5-DynDon/5.0' } });
        if (!metaResp.ok) {
          res.status(502).json({ error: `Could not reach Kiwix mirror list (HTTP ${metaResp.status}).` });
          return;
        }
        const meta = parseMetalinkXml(await metaResp.text());
        if (meta.mirrors.length === 0) {
          res.status(502).json({ error: 'No HTTPS .zim mirror found in Kiwix metalink.' });
          return;
        }
        mirrorUrls = meta.mirrors;
        sourceFilename = meta.fileName || sourceFilename;
        remoteTotalBytes = meta.sizeBytes || 0;
      }

      // Find first mirror responding with HTTP 206 Partial Content and valid ZIM magic 0x044d495a
      // Fetch bytes 0-4095 in ONE request to capture both the 80-byte ZIM header and the MIME list.
      let activeMirrorIdx = -1;
      let initialChunk: Uint8Array | null = null;
      const candidateMirrors = mirrorUrls.slice(0, 6);

      for (let i = 0; i < candidateMirrors.length; i++) {
        const candidate = candidateMirrors[i];
        try {
          const probe = await fetch(candidate, {
            headers: {
              Range: 'bytes=0-4095',
              'User-Agent': 'EnZIME-v5-DynDon/5.0',
            },
          });
          if (probe.status !== 206 && probe.status !== 200) continue;
          const bytes = new Uint8Array(await probe.arrayBuffer());
          if (bytes.length < 80) continue;
          const dv = new DataView(bytes.buffer, bytes.byteOffset, 80);
          if (dv.getUint32(0, true) !== 0x044d495a) continue;

          activeMirrorIdx = i;
          initialChunk = bytes;
          const cr = probe.headers.get('content-range');
          const totalMatch = cr?.match(/\/(\d+)$/);
          if (totalMatch) {
            remoteTotalBytes = Number(totalMatch[1]);
          }
          break;
        } catch {
          continue;
        }
      }

      if (activeMirrorIdx < 0 || !initialChunk) {
        res.status(502).json({
          error: 'Remote mirror did not return HTTP 206 Range ZIM header for on-the-fly cluster remapping.',
        });
        return;
      }

      let activeMirror = candidateMirrors[activeMirrorIdx];
      const headerBuf = initialChunk.subarray(0, 80);

      // Resilient HTTP Range fetcher with automatic mirror failover on 429 / 5xx
      const fetchRange = async (start: number, endInclusive: number): Promise<Uint8Array> => {
        const safeStart = Math.max(0, start);
        const safeEnd =
          remoteTotalBytes > 0 ? Math.min(remoteTotalBytes - 1, endInclusive) : endInclusive;
        let lastErr = 'Mirror Range read failed';
        for (let attempt = 0; attempt < candidateMirrors.length; attempt++) {
          const idx = (activeMirrorIdx + attempt) % candidateMirrors.length;
          const url = candidateMirrors[idx];
          try {
            const r = await fetch(url, {
              headers: {
                Range: `bytes=${safeStart}-${safeEnd}`,
                'User-Agent': 'EnZIME-v5-DynDon/5.0',
              },
            });
            if (r.status === 206 || r.status === 200) {
              activeMirrorIdx = idx;
              activeMirror = url;
              return new Uint8Array(await r.arrayBuffer());
            }
            lastErr = `Mirror Range read failed (${r.status}) at ${safeStart}-${safeEnd}`;
          } catch (e) {
            lastErr = e instanceof Error ? e.message : lastErr;
          }
        }
        throw new Error(lastErr);
      };

      const readU64 = (dv: DataView, off: number) =>
        dv.getUint32(off + 4, true) * 0x100000000 + dv.getUint32(off, true);
      const writeU64 = (dv: DataView, off: number, val: number) => {
        dv.setUint32(off, val >>> 0, true);
        dv.setUint32(off + 4, Math.floor(val / 0x100000000) >>> 0, true);
      };

      const hv = new DataView(headerBuf.buffer, headerBuf.byteOffset, 80);
      const majorVersion = hv.getUint16(4, true);
      const minorVersion = hv.getUint16(6, true);
      const entryCount = hv.getUint32(24, true);
      const clusterCount = hv.getUint32(28, true);
      const urlPtrPos = readU64(hv, 32);
      const clusterPtrPos = readU64(hv, 48);
      const mimeListPos = readU64(hv, 56);
      const mainPage = hv.getUint32(64, true);
      const checksumPos = readU64(hv, 72);

      // 2. Parse MIME table directly from initialChunk (0 extra requests when mimeListPos < 3584)
      const mimeProbe =
        mimeListPos + 256 < initialChunk.length
          ? initialChunk.subarray(mimeListPos)
          : await fetchRange(mimeListPos, mimeListPos + 8191);
      let mimeEnd = 0;
      const mimeTypes: string[] = [];
      const td = new TextDecoder('utf-8', { fatal: false });
      while (mimeEnd < mimeProbe.length && mimeTypes.length < 256) {
        if (mimeProbe[mimeEnd] === 0) {
          mimeEnd += 1; // include terminating empty string NUL
          break;
        }
        let nextNul = mimeEnd;
        while (nextNul < mimeProbe.length && mimeProbe[nextNul] !== 0) nextNul++;
        mimeTypes.push(td.decode(mimeProbe.subarray(mimeEnd, nextNul)));
        mimeEnd = nextNul + 1;
      }
      const mimeTableBytes = mimeProbe.subarray(0, Math.max(1, mimeEnd));

      interface RemoteDirEntry {
        index: number;
        namespace: string;
        mimeIndex: number;
        parameterLen: number;
        revision: number;
        oldCluster: number;
        blobNumber: number;
        url: string;
        title: string;
        rawTail: Uint8Array; // url\0title\0params
      }

      // 3. Batched windowed directory reader (ONLY 2 Range requests per 128-entry window — zero 429 burst!)
      const readDirWindow = async (startIdx: number, count: number): Promise<RemoteDirEntry[]> => {
        const clampedStart = Math.max(0, Math.min(entryCount, startIdx));
        const clampedCount = Math.min(count, Math.max(0, entryCount - clampedStart));
        if (clampedCount <= 0) return [];

        const ptrBuf = await fetchRange(
          urlPtrPos + clampedStart * 8,
          urlPtrPos + (clampedStart + clampedCount) * 8 - 1
        );
        const actualCount = Math.min(clampedCount, Math.floor(ptrBuf.length / 8));
        if (actualCount <= 0) return [];

        const ptrDv = new DataView(ptrBuf.buffer, ptrBuf.byteOffset, ptrBuf.byteLength);
        const offsets: number[] = [];
        let minOff = Number.MAX_SAFE_INTEGER;
        let maxOff = 0;
        for (let i = 0; i < actualCount; i++) {
          const off = readU64(ptrDv, i * 8);
          offsets.push(off);
          if (off < minOff) minOff = off;
          if (off > maxOff) maxOff = off;
        }

        // Guard against wildly non-contiguous directory pointers by capping contiguous slice at 256 KiB
        const sliceEnd = Math.min(maxOff + 384, minOff + 262144);
        const dirBlock = await fetchRange(minOff, sliceEnd - 1);
        const out: RemoteDirEntry[] = [];

        for (let i = 0; i < actualCount; i++) {
          const rel = offsets[i] - minOff;
          if (rel < 0 || rel + 18 > dirBlock.length) continue;
          const dv = new DataView(dirBlock.buffer, dirBlock.byteOffset + rel, dirBlock.length - rel);
          const mimeIndex = dv.getUint16(0, true);
          if (mimeIndex === 0xffff) continue; // skip redirects
          const parameterLen = dv.getUint8(2);
          const namespace = String.fromCharCode(dv.getUint8(3));
          const revision = dv.getUint32(4, true);
          const oldCluster = dv.getUint32(8, true);
          const blobNumber = dv.getUint32(12, true);

          let uEnd = rel + 16;
          const maxScan = Math.min(dirBlock.length, rel + 512);
          while (uEnd < maxScan && dirBlock[uEnd] !== 0) uEnd++;
          if (uEnd >= maxScan) continue;
          const url = td.decode(dirBlock.subarray(rel + 16, uEnd));

          let tStart = uEnd + 1;
          let tEnd = tStart;
          while (tEnd < maxScan && dirBlock[tEnd] !== 0) tEnd++;
          if (tEnd >= maxScan) continue;
          const title = td.decode(dirBlock.subarray(tStart, tEnd)) || url;

          const tailEnd = Math.min(dirBlock.length, tEnd + 1 + parameterLen);
          const rawTail = dirBlock.slice(rel + 16, tailEnd);

          out.push({
            index: clampedStart + i,
            namespace,
            mimeIndex,
            parameterLen,
            revision,
            oldCluster,
            blobNumber,
            url,
            title,
            rawTail,
          });
        }
        return out;
      };

      const keptEntries: RemoteDirEntry[] = [];
      const seenIdx = new Set<number>();
      const addEntries = (list: RemoteDirEntry[]) => {
        for (const e of list) {
          if (!seenIdx.has(e.index)) {
            seenIdx.add(e.index);
            keptEntries.push(e);
          }
        }
      };

      // Read tail window (captures M/ metadata + mainPage in ZIM v6) + 3 content windows (sequential, zero 429s)
      const tailStart = Math.max(0, entryCount - 96);
      addEntries(await readDirWindow(tailStart, 96));

      if (mainPage < tailStart && mainPage < entryCount) {
        addEntries(await readDirWindow(mainPage, 8));
      }

      const contentPool = Math.max(1, tailStart);
      const windowFractions = mode === 'uniform' ? [0.08, 0.45, 0.82] : [0.02, 0.14, 0.3];
      for (const frac of windowFractions) {
        const startIdx = Math.min(Math.max(0, Math.floor(contentPool * frac)), Math.max(0, entryCount - 1));
        addEntries(await readDirWindow(startIdx, 128));
      }

      // 4. Resolve exact remote byte spans [start, end) for all unique clusters using ONE bulk clusterPtrPos read!
      const uniqueClusters: number[] = [];
      const clusterSet = new Set<number>();
      for (const e of keptEntries) {
        if (e.oldCluster < clusterCount && !clusterSet.has(e.oldCluster)) {
          clusterSet.add(e.oldCluster);
          uniqueClusters.push(e.oldCluster);
        }
      }

      interface ClusterSpan {
        oldCluster: number;
        start: number;
        end: number;
        size: number;
        isMetadata: boolean;
      }

      const metaClusterSet = new Set(
        keptEntries.filter((e) => e.namespace === 'M').map((e) => e.oldCluster)
      );

      const clusterTableBytes = clusterCount * 8;
      const validSpans: ClusterSpan[] = [];

      if (clusterTableBytes > 0 && clusterTableBytes <= 8 * 1024 * 1024) {
        // Fetch the ENTIRE clusterPtrPos table in ONE single HTTP Range request (~1.4 MiB for all of Wikipedia!)
        const fullClusterPtrBuf = await fetchRange(clusterPtrPos, clusterPtrPos + clusterTableBytes - 1);
        const cpDv = new DataView(
          fullClusterPtrBuf.buffer,
          fullClusterPtrBuf.byteOffset,
          fullClusterPtrBuf.byteLength
        );
        for (const oldCluster of uniqueClusters) {
          const byteOff = oldCluster * 8;
          if (byteOff + 8 > fullClusterPtrBuf.length) continue;
          const start = readU64(cpDv, byteOff);
          const end =
            oldCluster + 1 < clusterCount && byteOff + 16 <= fullClusterPtrBuf.length
              ? readU64(cpDv, byteOff + 8)
              : checksumPos || remoteTotalBytes;
          const size = Math.max(0, end - start);
          if (size > 0 && size <= 64 * 1024 * 1024) {
            validSpans.push({
              oldCluster,
              start,
              end,
              size,
              isMetadata: metaClusterSet.has(oldCluster),
            });
          }
        }
      } else {
        // Fallback sequential lookup for extraordinarily huge >1M-cluster archives
        for (const oldCluster of uniqueClusters.slice(0, 48)) {
          const ptrOff = clusterPtrPos + oldCluster * 8;
          const isLast = oldCluster + 1 >= clusterCount;
          const bytes = await fetchRange(ptrOff, ptrOff + (isLast ? 7 : 15));
          if (bytes.length < 8) continue;
          const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          const start = readU64(dv, 0);
          const end = !isLast && bytes.length >= 16 ? readU64(dv, 8) : checksumPos || remoteTotalBytes;
          const size = Math.max(0, end - start);
          if (size > 0 && size <= 64 * 1024 * 1024) {
            validSpans.push({
              oldCluster,
              start,
              end,
              size,
              isMetadata: metaClusterSet.has(oldCluster),
            });
          }
        }
      }

      validSpans.sort((a, b) => Number(b.isMetadata) - Number(a.isMetadata) || a.oldCluster - b.oldCluster);

      // Admit clusters up to targetBytes (metadata clusters always first, then content clusters)
      const admittedSpans: ClusterSpan[] = [];
      let clusterBytesTotal = 0;
      const overheadEstimate = 512 * 1024;
      const clusterBudget = Math.max(1024 * 1024, targetBytes - overheadEstimate);

      for (const span of validSpans) {
        if (span.isMetadata || clusterBytesTotal + span.size <= clusterBudget || admittedSpans.length < 2) {
          admittedSpans.push(span);
          clusterBytesTotal += span.size;
        }
      }

      const clusterRemap = new Map<number, number>();
      admittedSpans.forEach((s, newIdx) => clusterRemap.set(s.oldCluster, newIdx));

      // Filter entries to admitted clusters & sort by ZIM v6 namespace/url invariant
      const finalEntries = keptEntries
        .filter((e) => clusterRemap.has(e.oldCluster))
        .sort((a, b) => `${a.namespace}/${a.url}`.localeCompare(`${b.namespace}/${b.url}`));

      const outFilename = sourceFilename.replace(
        /\.zim$/i,
        `_dyndon_${Math.max(1, Math.round((clusterBytesTotal + 8192) / (1024 * 1024)))}mb.zim`
      );

      if (dryRun) {
        res.json({
          ok: true,
          mirror: activeMirror,
          sourceFilename,
          outFilename,
          originalBytes: remoteTotalBytes,
          originalEntries: entryCount,
          originalClusters: clusterCount,
          remappedBytes: clusterBytesTotal + 8192 + finalEntries.length * 96,
          remappedEntries: finalEntries.length,
          remappedClusters: admittedSpans.length,
          mode,
          targetBytes,
        });
        return;
      }

      // 5. Rebuild ZIM v6 Header + MIME list + Remapped Pointer Tables + Rewritten Directory Entries
      const dirBuffers: Uint8Array[] = finalEntries.map((e) => {
        const fixed = new Uint8Array(16);
        const dv = new DataView(fixed.buffer);
        dv.setUint16(0, e.mimeIndex, true);
        dv.setUint8(2, e.parameterLen);
        dv.setUint8(3, e.namespace.charCodeAt(0));
        dv.setUint32(4, e.revision, true);
        dv.setUint32(8, clusterRemap.get(e.oldCluster)!, true); // <-- REMAPPED CLUSTER INDEX!
        dv.setUint32(12, e.blobNumber, true);
        const out = new Uint8Array(16 + e.rawTail.length);
        out.set(fixed, 0);
        out.set(e.rawTail, 16);
        return out;
      });

      const newEntryCount = finalEntries.length;
      const newClusterCount = admittedSpans.length;
      const newMimeListPos = 80;
      const newUrlPtrPos = newMimeListPos + mimeTableBytes.length;
      const newTitlePtrPos = newUrlPtrPos + newEntryCount * 8;
      const newDirStart = newTitlePtrPos + newEntryCount * 4;

      const urlPtrBuf = new Uint8Array(newEntryCount * 8);
      const urlPtrDv = new DataView(urlPtrBuf.buffer);
      let cursor = newDirStart;
      for (let i = 0; i < newEntryCount; i++) {
        writeU64(urlPtrDv, i * 8, cursor);
        cursor += dirBuffers[i].length;
      }

      const titlePtrBuf = new Uint8Array(newEntryCount * 4);
      const titlePtrDv = new DataView(titlePtrBuf.buffer);
      const titleSorted = finalEntries
        .map((e, i) => ({ i, key: `${e.namespace}/${e.title.toLowerCase()}` }))
        .sort((a, b) => a.key.localeCompare(b.key));
      titleSorted.forEach((item, pos) => titlePtrDv.setUint32(pos * 4, item.i, true));

      const newClusterPtrPos = cursor;
      const clusterPtrBuf = new Uint8Array(newClusterCount * 8);
      const clusterPtrDv = new DataView(clusterPtrBuf.buffer);
      let clusterCursor = newClusterPtrPos + newClusterCount * 8;
      for (let i = 0; i < newClusterCount; i++) {
        writeU64(clusterPtrDv, i * 8, clusterCursor);
        clusterCursor += admittedSpans[i].size;
      }

      const newChecksumPos = clusterCursor;
      const totalOutputBytes = newChecksumPos + 16;

      const newMainPage = Math.max(
        0,
        finalEntries.findIndex((e) => e.index === mainPage || e.namespace === 'C' || e.namespace === 'A')
      );

      const newHeader = new Uint8Array(80);
      newHeader.set(headerBuf, 0); // preserve UUID & flags
      const nhv = new DataView(newHeader.buffer);
      nhv.setUint32(0, 0x044d495a, true);
      nhv.setUint16(4, majorVersion, true);
      nhv.setUint16(6, minorVersion, true);
      nhv.setUint32(24, newEntryCount, true);
      nhv.setUint32(28, newClusterCount, true);
      writeU64(nhv, 32, newUrlPtrPos);
      writeU64(nhv, 40, newTitlePtrPos);
      writeU64(nhv, 48, newClusterPtrPos);
      writeU64(nhv, 56, newMimeListPos);
      nhv.setUint32(64, newMainPage, true);
      nhv.setUint32(68, 0xffffffff, true);
      writeU64(nhv, 72, newChecksumPos);

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(totalOutputBytes));
      res.setHeader('Content-Disposition', `attachment; filename="${outFilename}"`);
      res.setHeader('X-Enzime-Dyndon-Original-Bytes', String(remoteTotalBytes));
      res.setHeader('X-Enzime-Dyndon-Remapped-Bytes', String(totalOutputBytes));
      res.setHeader('X-Enzime-Dyndon-Clusters-Original', String(clusterCount));
      res.setHeader('X-Enzime-Dyndon-Clusters-Kept', String(newClusterCount));
      res.setHeader('X-Enzime-Dyndon-Entries-Kept', String(newEntryCount));

      // Write prefix tables & hash with MD5 for ZIM trailing 16-byte checksum
      const md5 = crypto.createHash('md5');
      const writePart = (chunk: Uint8Array) => {
        md5.update(chunk);
        res.write(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
      };

      writePart(newHeader);
      writePart(mimeTableBytes);
      writePart(urlPtrBuf);
      writePart(titlePtrBuf);
      for (const dbuf of dirBuffers) writePart(dbuf);
      writePart(clusterPtrBuf);

      // 6. Stream ONLY the admitted clusters on-the-fly from remote Kiwix mirror via HTTP Range!
      for (const span of admittedSpans) {
        if (res.writableEnded || req.destroyed) break;
        const clusterData = await fetchRange(span.start, span.end - 1);
        if (clusterData.length === span.size) {
          writePart(clusterData);
        } else {
          // Pad/trim strictly to promised cluster size so Content-Length & clusterPtrPos stay exact
          const exact = new Uint8Array(span.size);
          exact.set(clusterData.subarray(0, Math.min(clusterData.length, span.size)), 0);
          writePart(exact);
        }
      }

      if (!res.writableEnded) {
        const footerMd5 = md5.digest();
        res.end(footerMd5);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'On-the-fly DynDon cluster remapping failed.';
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  // Unified streaming ZIM binary download endpoint (EnZIME packs + Kiwix mirrors of any size)
  app.get('/api/catalog/download', async (req, res) => {
    try {
      const source = String(req.query.source ?? 'enzime');
      if (source === 'enzime') {
        const id = String(req.query.id ?? '');
        const pack = ENZIME_LIBRARY_PACKS.find((p) => p.id === id);
        if (!pack) {
          res.status(404).json({ error: 'Requested EnZIME archive pack not found.' });
          return;
        }

        const rawDepth = Number(req.query.depthPct ?? 100);
        const depthPct = Number.isFinite(rawDepth) ? Math.max(25, Math.min(100, Math.round(rawDepth))) : 100;
        const priorityDomains = String(req.query.priorityDomains ?? '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

        if (depthPct < 100) {
          // Real server-side Pre-Download DynDon trimming: keep headings & safety cautions, trim body paragraphs to target depth
          const tailoredArticles = pack.spec.articles.map((art) => {
            const isPriority = priorityDomains.some(
              (d) => art.domain.toLowerCase().includes(d) || art.topic.toLowerCase().includes(d)
            );
            if (isPriority) return art;
            const paraMatches = [...art.html.matchAll(/<p[^>]*>[\s\S]*?<\/p>/gi)];
            const cautionMatches = [...art.html.matchAll(/<div[^>]+data-block-type="caution"[^>]*>[\s\S]*?<\/div>/gi)];
            const headingMatches = [...art.html.matchAll(/<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>/gi)];
            const keepParaCount = Math.max(1, Math.ceil((paraMatches.length * depthPct) / 100));
            const trimmedHtml = [
              ...paraMatches.slice(0, keepParaCount).map((m) => m[0]),
              ...(depthPct >= 55 ? headingMatches.slice(0, 1).map((m) => m[0]) : []),
              ...cautionMatches.map((m) => m[0]),
            ].join('\n');
            return { ...art, html: trimmedHtml || art.html };
          });

          const tailoredName = `${pack.spec.name}_dyndon_${depthPct}pct`;
          const tailoredFilename = `${tailoredName}.zim`;
          const tailoredBytes = buildZimBinary({
            ...pack.spec,
            name: tailoredName,
            title: `${pack.spec.title} (DynDon ${depthPct}%)`,
            articles: tailoredArticles,
          });
          const tailoredSha = crypto.createHash('sha256').update(tailoredBytes).digest('hex');
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Length', String(tailoredBytes.length));
          res.setHeader('Content-Disposition', `attachment; filename="${tailoredFilename}"`);
          res.setHeader('X-Enzime-Sha256', tailoredSha);
          res.send(Buffer.from(tailoredBytes));
          return;
        }

        const built = getBuiltEnzimePack(pack);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', String(built.bytes.length));
        res.setHeader('Content-Disposition', `attachment; filename="${pack.filename}"`);
        res.setHeader('X-Enzime-Sha256', built.sha256);
        res.send(built.bytes);
        return;
      }

      if (source === 'kiwix') {
        const rawUrl = String(req.query.url ?? '').trim();
        if (!rawUrl || !isAllowedKiwixHttpsUrl(rawUrl)) {
          res.status(400).json({ error: 'Only allowlisted Kiwix HTTPS URLs can be downloaded.' });
          return;
        }

        let targetUrl = rawUrl;
        let expectedSha256 = '';
        let fileName = rawUrl.split('/').pop()?.replace(/\.meta4$/i, '') || 'archive.zim';
        let metaSizeBytes = 0;

        if (rawUrl.endsWith('.meta4')) {
          const metaResp = await fetch(rawUrl, { headers: { 'User-Agent': 'EnZIME-v5-Catalog/5.0' } });
          if (!metaResp.ok) {
            res.status(502).json({ error: `Could not reach Kiwix mirror list (${metaResp.status}).` });
            return;
          }
          const meta = parseMetalinkXml(await metaResp.text());
          const firstAllowed = meta.mirrors.find((m) => isAllowedKiwixHttpsUrl(m)) || meta.mirrors[0];
          if (!firstAllowed) {
            res.status(502).json({ error: 'No HTTPS download mirror was available for this book.' });
            return;
          }
          targetUrl = firstAllowed;
          fileName = meta.fileName || fileName;
          metaSizeBytes = meta.sizeBytes || 0;
          expectedSha256 = meta.digests.find((d) => d.algorithm === 'sha-256')?.hex ?? '';
        }

        // Browser backup download mode: hand off directly to browser's native download manager
        if (String(req.query.redirect ?? '') === '1') {
          try {
            const parsedTarget = new URL(targetUrl);
            if (parsedTarget.protocol === 'https:' && !parsedTarget.username && !parsedTarget.password) {
              res.redirect(302, targetUrl);
              return;
            }
          } catch {
            // fall through to streaming
          }
        }

        const abortController = new AbortController();
        req.on('close', () => {
          if (!res.writableEnded) {
            abortController.abort();
          }
        });

        const upstream = await fetch(targetUrl, {
          headers: { 'User-Agent': 'EnZIME-v5-Catalog/5.0' },
          signal: abortController.signal,
        });
        if (!upstream.ok || !upstream.body) {
          res.status(502).json({ error: `Kiwix mirror returned HTTP ${upstream.status}.` });
          return;
        }

        const contentLen = upstream.headers.get('content-length') || (metaSizeBytes > 0 ? String(metaSizeBytes) : '');
        const safeFilename = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
        if (contentLen) res.setHeader('Content-Length', contentLen);
        if (expectedSha256) res.setHeader('X-Enzime-Expected-Sha256', expectedSha256);
        res.setHeader(
          'Access-Control-Expose-Headers',
          'Content-Length, X-Enzime-Expected-Sha256, X-Enzime-Sha256'
        );

        const nodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream);
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).json({ error: 'Download stream was interrupted.' });
          } else if (!res.writableEnded) {
            res.end();
          }
        });
        nodeStream.pipe(res);
        return;
      }

      res.status(400).json({ error: 'Unsupported catalog source.' });
    } catch (err) {
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Download failed';
        res.status(502).json({ error: message });
      }
    }
  });

  // Hosted Gemini Synthesis Proxy (roughed in; disconnected by default for v1.0 GA)
  app.post('/api/synthesis', async (req, res) => {
    const startedAt = Date.now();
    try {
      if (!HOSTED_SYNTHESIS_ENABLED) {
        res.status(503).json({
          error:
            'Synthesis chatbot is disconnected for v1.0 GA (roughed in behind APP_ENABLE_HOSTED_AI=true for post-v1.0 metered release).',
          disabledForV1: true,
          modelId: HOSTED_MODEL,
        });
        return;
      }

      if (!ai || !process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Hosted synthesis is not configured: GEMINI_API_KEY is missing in Settings > Secrets.',
          modelId: HOSTED_MODEL,
        });
        return;
      }

      const body = req.body as {
        question?: string;
        requestedModel?: string;
        entitlementTier?: string;
        prepaidCreditsCents?: number;
        passages?: Array<{
          citeId: string;
          zimId: string;
          articleId: string;
          articleTitle: string;
          semanticAnchor: string;
          semanticLabel: string;
          text: string;
        }>;
        personalNotes?: Array<{
          noteId: string;
          zimId: string;
          articleId: string;
          articleTitle: string;
          semanticAnchor: string;
          semanticLabel: string;
          content: string;
        }>;
      };

      const prepaidCreditsCents = Number(body.prepaidCreditsCents ?? 0);
      if (!Number.isFinite(prepaidCreditsCents) || prepaidCreditsCents <= 0) {
        res.status(402).json({
          error:
            'Hosted inference requires prepaid full cost-plus AI credits (zero subsidized tokens on Free or Pro Lite). Top up Hosted AI Credits or use Offline Extractive Index.',
          modelId: HOSTED_MODEL,
        });
        return;
      }

      const question = String(body.question ?? '').trim();
      if (!question || question.length > 800) {
        res.status(400).json({ error: 'Please provide a question between 1 and 800 characters.' });
        return;
      }

      const passages = Array.isArray(body.passages) ? body.passages.slice(0, 12) : [];
      const personalNotes = Array.isArray(body.personalNotes) ? body.personalNotes.slice(0, 12) : [];

      if (passages.length === 0 && personalNotes.length === 0) {
        res.status(400).json({
          error: 'No mounted ZIM passages or personal notes were supplied for grounded synthesis.',
        });
        return;
      }

      const allowedModels = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
      const modelToUse =
        body.requestedModel && allowedModels.has(body.requestedModel)
          ? body.requestedModel
          : HOSTED_MODEL;

      const contextLines: string[] = [
        '### ZIM ARCHIVE PASSAGES',
        ...passages.map(
          (p) =>
            `- [PASSAGE id="${p.citeId}" zim="${p.zimId}" articleId="${p.articleId}" anchor="${p.semanticAnchor}" title="${p.articleTitle}" label="${p.semanticLabel}"]: ${p.text.slice(0, 700)}`
        ),
        '',
        '### USER PERSONAL ANCHORED NOTES',
        ...personalNotes.map(
          (n) =>
            `- [NOTE id="${n.noteId}" zim="${n.zimId}" articleId="${n.articleId}" anchor="${n.semanticAnchor}" article="${n.articleTitle}" label="${n.semanticLabel}"]: ${n.content.slice(0, 500)}`
        ),
      ];

      const prompt = [
        `User Question: ${question}`,
        '',
        'Grounded Sources:',
        ...contextLines,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: modelToUse,
        contents: prompt,
        config: {
          systemInstruction:
            'You are EnZIME Field Synthesis. Answer strictly from the provided ZIM ARCHIVE PASSAGES and USER PERSONAL ANCHORED NOTES. Never invent facts not in the sources. When both a ZIM passage and a personal note are relevant, explicitly synthesize and cite BOTH. Return concise field-ready guidance in JSON matching the schema. Each station must reference an exact sourceId from the provided PASSAGE id or NOTE id.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description: 'Concise field answer with bracketed [1], [2] citation markers matching stations order.',
              },
              stations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sourceKind: {
                      type: Type.STRING,
                      description: 'Must be exactly "zim_passage" or "personal_note".',
                    },
                    sourceId: {
                      type: Type.STRING,
                      description: 'Exact PASSAGE id or NOTE id from the provided context.',
                    },
                    articleId: {
                      type: Type.STRING,
                      description: 'Exact articleId of the cited source.',
                    },
                    semanticAnchor: {
                      type: Type.STRING,
                      description: 'Exact semanticAnchor of the cited source.',
                    },
                    title: {
                      type: Type.STRING,
                      description: 'Short citation label (4-8 words).',
                    },
                    sourceRef: {
                      type: Type.STRING,
                      description: 'Compact citation reference (e.g. "en_med · Field wound irrigation" or "Personal note · Field kit").',
                    },
                    aiNoteText: {
                      type: Type.STRING,
                      description: 'One concise takeaway sentence suitable for anchoring back as a note.',
                    },
                  },
                },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: {
        answer: string;
        stations: Array<{
          sourceKind: string;
          sourceId: string;
          articleId: string;
          semanticAnchor: string;
          title: string;
          sourceRef: string;
          aiNoteText: string;
        }>;
      };

      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: 'Model returned malformed JSON synthesis response.',
          modelId: modelToUse,
        });
        return;
      }

      const latencyMs = Date.now() - startedAt;
      const stations = (parsed.stations ?? []).slice(0, 6).map((st, idx) => {
        const isNote = st.sourceKind === 'personal_note';
        const matchedNote = personalNotes.find((n) => n.noteId === st.sourceId);
        const matchedPassage = passages.find((p) => p.citeId === st.sourceId);
        return {
          stepIndex: idx,
          citeId: isNote ? `note-${matchedNote?.noteId ?? st.sourceId}` : matchedPassage?.citeId ?? st.sourceId,
          sourceKind: isNote ? ('personal_note' as const) : ('zim_passage' as const),
          sourceId: isNote ? matchedNote?.noteId ?? st.sourceId : matchedPassage?.citeId ?? st.sourceId,
          articleId: isNote
            ? matchedNote?.articleId ?? st.articleId
            : matchedPassage?.articleId ?? st.articleId,
          semanticAnchor: isNote
            ? matchedNote?.semanticAnchor ?? st.semanticAnchor
            : matchedPassage?.semanticAnchor ?? st.semanticAnchor,
          title: st.title || (isNote ? 'Personal Field Note' : 'ZIM Reference Passage'),
          sourceRef:
            st.sourceRef ||
            (isNote
              ? `Personal Note · ${matchedNote?.semanticLabel ?? 'Saved annotation'}`
              : `${matchedPassage?.zimId ?? 'ZIM'} · ${matchedPassage?.semanticLabel ?? 'Passage'}`),
          colorToken: isNote
            ? ('tertiary' as const)
            : idx % 2 === 0
            ? ('primary' as const)
            : ('secondary' as const),
          aiNoteText: st.aiNoteText || parsed.answer,
        };
      });

      const usage = response.usageMetadata;
      const inputTokens = usage?.promptTokenCount ?? Math.ceil(prompt.length / 4);
      const outputTokens = usage?.candidatesTokenCount ?? Math.ceil(rawText.length / 4);
      const totalTokens = usage?.totalTokenCount ?? inputTokens + outputTokens;
      const rate = MODEL_TOKEN_RATES_USD_PER_1M[modelToUse] ?? { input: 0.3, output: 2.5 };
      const upstreamCostUsd =
        (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
      // Full cost-plus billing (upstream tokens * multiplier + $0.001 gateway/payment floor)
      const billedCostUsd = Math.max(0.001, upstreamCostUsd * HOSTED_COST_PLUS_MULTIPLIER);
      const billedCents = Number((billedCostUsd * 100).toFixed(4));

      res.json({
        modelId: modelToUse,
        latencyMs,
        provider: 'hosted_gemini',
        answer: parsed.answer || 'No grounded answer could be synthesized from the supplied sources.',
        stations,
        billing: {
          inputTokens,
          outputTokens,
          totalTokens,
          upstreamCostUsd: Number(upstreamCostUsd.toFixed(6)),
          costPlusMultiplier: HOSTED_COST_PLUS_MULTIPLIER,
          billedCostUsd: Number(billedCostUsd.toFixed(6)),
          billedCents,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Hosted synthesis request failed';
      res.status(500).json({ error: message, modelId: HOSTED_MODEL });
    }
  });

  const httpServer = http.createServer(app);

  // Mount Vite dev middleware or production static dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist-web');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`EnZIME v5 server listening on http://0.0.0.0:${PORT} (hosted model: ${HOSTED_MODEL})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EnZIME server:', err);
  process.exit(1);
});
