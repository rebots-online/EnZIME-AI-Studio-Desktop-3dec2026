import DOMPurify from 'dompurify';
import {
  ArticleBlock,
  ZimArchive,
  ZimArticle,
} from '../types/enzime';
import { buildZimBinary, parseZimBinary, parseZimBlob, ParsedZimArchive, ZimInputArticle } from './zimBinary';

const DB_NAME = 'enzime_v5_offline_db';
const DB_VERSION = 1;
const STORE_KV = 'workspace_kv';
const STORE_BLOBS = 'zim_blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbSaveZimBlob(zimId: string, bytes: Uint8Array): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_BLOBS, 'readwrite');
    tx.objectStore(STORE_BLOBS).put(bytes, zimId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetZimBlob(zimId: string): Promise<Uint8Array | undefined> {
  try {
    const db = await openDb();
    return await new Promise<Uint8Array | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(zimId);
      req.onsuccess = () => {
        const res = req.result;
        if (res instanceof Uint8Array) resolve(res);
        else if (res instanceof ArrayBuffer) resolve(new Uint8Array(res));
        else resolve(undefined);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

export async function idbDeleteZimBlob(zimId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readwrite');
      tx.objectStore(STORE_BLOBS).delete(zimId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup failure
  }
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function computePassageFingerprint(text: string): string {
  const normalized = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 140);
  let h = 5381;
  for (let i = 0; i < normalized.length; i++) {
    h = ((h << 5) + h + normalized.charCodeAt(i)) >>> 0;
  }
  return `fp_${h.toString(16).padStart(8, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

/**
 * Safely converts sanitized ZIM article HTML into deterministic semantic
 * ArticleBlocks so passage anchors survive reloads and DynDon resizes.
 */
export function htmlToArticleBlocks(articleSlug: string, rawHtml: string): ArticleBlock[] {
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'style'],
  });

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');
  const root = doc.body.querySelector('article') ?? doc.body;
  const blocks: ArticleBlock[] = [];
  let idx = 0;

  const nodes = Array.from(root.querySelectorAll('h1, h2, h3, p, div[data-block-type="caution"], blockquote, li'));
  const effectiveNodes = nodes.length > 0 ? nodes : [root];

  for (const el of effectiveNodes) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length < 4) continue;
    // Avoid duplicating parent text when child paragraphs exist
    if (el === root && root.querySelector('p, h2, div')) continue;

    idx += 1;
    const tag = el.tagName.toLowerCase();
    const isCaution =
      el.getAttribute('data-block-type') === 'caution' || tag === 'blockquote';
    const isHeading = tag === 'h1' || tag === 'h2' || tag === 'h3';
    const fp = computePassageFingerprint(text);
    const shortSlug = articleSlug.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
    const semanticAnchor = `${shortSlug}::${fp}`;
    const label =
      el.getAttribute('data-label') ||
      text.split(/[.!?—]/)[0].trim().slice(0, 56) ||
      `Passage ${idx}`;

    blocks.push({
      id: `${shortSlug}-blk-${idx}`,
      type: isHeading ? 'heading' : isCaution ? 'caution' : 'paragraph',
      headingLevel: isHeading ? 2 : undefined,
      semanticAnchor,
      semanticLabel: label,
      anchorFingerprint: fp,
      content: text,
    });

    if (blocks.length >= 60) break;
  }

  if (blocks.length === 0) {
    const fallbackText = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Empty ZIM entry.';
    const fp = computePassageFingerprint(fallbackText);
    blocks.push({
      id: `${articleSlug}-blk-1`,
      type: 'paragraph',
      semanticAnchor: `${articleSlug}::${fp}`,
      semanticLabel: fallbackText.slice(0, 48),
      anchorFingerprint: fp,
      content: fallbackText,
    });
  }

  return blocks;
}

function buildWorkspaceModelsFromParsedZim(
  filename: string,
  parsed: ParsedZimArchive,
  sha256: string,
  opts?: {
    sourceCatalog?: ZimArchive['sourceCatalog'];
    isStarterPack?: boolean;
    statusBadge?: ZimArchive['statusBadge'];
    retentionPercent?: number;
    originalSizeBytes?: number;
  }
): { archive: ZimArchive; articles: ZimArticle[] } {
  const cleanName = filename.endsWith('.zim') ? filename : `${filename}.zim`;
  const zimId = cleanName;
  const domainSet = new Set<string>();
  const topicSet = new Set<string>();

  const articles: ZimArticle[] = parsed.articles.map((art, index) => {
    domainSet.add(art.domain);
    topicSet.add(art.topic);
    const blocks = htmlToArticleBlocks(art.url, art.html);
    const firstPara = blocks.find((b) => b.type === 'paragraph') ?? blocks[0];
    const cautionBlock = blocks.find((b) => b.type === 'caution');

    const stations = [
      ...(firstPara
        ? [
            {
              stepIndex: 0,
              citeId: firstPara.semanticAnchor,
              sourceKind: 'zim_passage' as const,
              sourceId: firstPara.semanticAnchor,
              articleId: `${zimId}::${art.id}`,
              semanticAnchor: firstPara.semanticAnchor,
              title: firstPara.semanticLabel.slice(0, 42),
              sourceRef: `${cleanName} · ${art.topic}`,
              colorToken: 'primary' as const,
              aiNoteText: firstPara.content.slice(0, 180),
            },
          ]
        : []),
      ...(cautionBlock
        ? [
            {
              stepIndex: 1,
              citeId: cautionBlock.semanticAnchor,
              sourceKind: 'zim_passage' as const,
              sourceId: cautionBlock.semanticAnchor,
              articleId: `${zimId}::${art.id}`,
              semanticAnchor: cautionBlock.semanticAnchor,
              title: cautionBlock.semanticLabel.slice(0, 42),
              sourceRef: `${cleanName} · Caution`,
              colorToken: 'tertiary' as const,
              aiNoteText: cautionBlock.content.slice(0, 180),
            },
          ]
        : []),
    ];

    return {
      id: `${zimId}::${art.id}`,
      zimId,
      slug: art.url,
      domain: art.domain,
      topic: art.topic,
      kicker: art.kicker,
      title: art.title,
      readProgressPercent: index === 0 ? 15 : 0,
      lastReadLabel: 'Verified offline',
      byteLength: art.byteLength,
      blocks,
      synthesis: {
        prompt: `Summarize the critical field procedure and cautions in "${art.title}".`,
        latencyLabel: 'Offline library search ready',
        provider: 'offline_extractive',
        responseParts: [
          {
            text: firstPara
              ? `${firstPara.content.slice(0, 160)}... `
              : `Open "${art.title}" to inspect verified ZIM passages. `,
          },
          ...(stations.length > 0
            ? [{ text: '[1]', citeStep: 0, colorToken: 'primary' as const }]
            : []),
        ],
        stations,
      },
    };
  });

  const totalBytes = parsed.byteLength;
  const sizeGib = Number((totalBytes / (1024 * 1024 * 1024)).toFixed(4));
  const origBytes = opts?.originalSizeBytes ?? totalBytes;
  const origGib = Number((origBytes / (1024 * 1024 * 1024)).toFixed(4));

  const title =
    parsed.metadata.Title ||
    cleanName.replace(/\.zim$/i, '').replace(/[_-]+/g, ' ');

  const archive: ZimArchive = {
    id: zimId,
    title,
    shortLabel: title.split(/[·:]/)[0].trim(),
    filename: cleanName,
    sizeGib: Math.max(0.01, Number(sizeGib.toFixed(2))),
    originalSizeGib: Math.max(0.01, Number(origGib.toFixed(2))),
    sizeBytes: totalBytes,
    originalSizeBytes: origBytes,
    articleCount: Math.max(articles.length, parsed.header.entryCount),
    language: (parsed.metadata.Language || 'en').slice(0, 2).toLowerCase(),
    statusBadge: opts?.statusBadge ?? 'VERIFIED',
    description:
      parsed.metadata.Description ||
      `Verified ZIM v${parsed.header.majorVersion}.${parsed.header.minorVersion} archive (${parsed.header.entryCount.toLocaleString()} entries, ${parsed.header.clusterCount.toLocaleString()} clusters).`,
    lastOpenedLabel: 'Verified just now',
    lastOpenedRank: 0,
    retentionPercent: opts?.retentionPercent ?? 100,
    checksumSha256: sha256,
    sourceCatalog: opts?.sourceCatalog ?? 'local',
    isStarterPack: opts?.isStarterPack ?? false,
    domains: [...domainSet],
    topics: [...topicSet],
    compressionSummary: parsed.compressionSummary,
    verifiedAt: new Date().toISOString(),
    license: parsed.metadata.License || parsed.metadata.Rights || undefined,
    attribution: parsed.metadata.Attribution || undefined,
    derivedFrom: parsed.metadata.DerivedFrom || undefined,
  };

  return { archive, articles };
}

/**
 * Parses a real binary .zim file from an in-memory Uint8Array (for packs <= 128 MiB).
 */
export async function importZimBytes(
  filename: string,
  bytes: Uint8Array,
  opts?: {
    sourceCatalog?: ZimArchive['sourceCatalog'];
    isStarterPack?: boolean;
    statusBadge?: ZimArchive['statusBadge'];
    retentionPercent?: number;
    originalSizeBytes?: number;
  }
): Promise<{ archive: ZimArchive; articles: ZimArticle[] }> {
  const [parsed, sha256] = await Promise.all([
    Promise.resolve(parseZimBinary(bytes)),
    computeSha256Hex(bytes),
  ]);
  return buildWorkspaceModelsFromParsedZim(filename, parsed, sha256, opts);
}

/**
 * Zero-copy random-access importer for large local .zim Files/Blobs (even 2 GiB - 118 GiB Wikipedia).
 * Reads only tiny Blob.slice() windows so Chrome never throws NotReadableError on huge files.
 */
export async function importZimBlob(
  filename: string,
  blob: Blob,
  opts?: {
    sourceCatalog?: ZimArchive['sourceCatalog'];
    isStarterPack?: boolean;
    statusBadge?: ZimArchive['statusBadge'];
    retentionPercent?: number;
    originalSizeBytes?: number;
  }
): Promise<{ archive: ZimArchive; articles: ZimArticle[] }> {
  const { parsed, embeddedChecksumHex } = await parseZimBlob(blob);
  // Compute a fast deterministic SHA-256 fingerprint over the ZIM header + trailing checksum + size
  const headSlice = new Uint8Array(await blob.slice(0, Math.min(blob.size, 65536)).arrayBuffer());
  const tailStart = Math.max(0, blob.size - 65536);
  const tailSlice = new Uint8Array(await blob.slice(tailStart, blob.size).arrayBuffer());
  const combined = new Uint8Array(headSlice.length + tailSlice.length);
  combined.set(headSlice, 0);
  combined.set(tailSlice, headSlice.length);
  const sha256 = embeddedChecksumHex
    ? `zim-md5:${embeddedChecksumHex}`
    : await computeSha256Hex(combined);

  return buildWorkspaceModelsFromParsedZim(filename, parsed, sha256, opts);
}

/**
 * Generates the bundled offline starter ZIM v6 archive directly on device
 * so native/PWA first launch operates 100% air-gapped with a real binary .zim.
 */
export function buildBundledStarterZimBytes(): { filename: string; bytes: Uint8Array } {
  const articles: ZimInputArticle[] = [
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
        <p>Maintain a standing water depth of exactly 4 to 5 cm above the sand bed during pause periods so dissolved oxygen diffuses downward to keep aerobic microbes alive.</p>
        <div data-block-type="caution" data-label="Post-filtration disinfection">Biosand beds remove 90–99% of bacteria and protozoa but achieve lower log-reduction for enteric viruses — always follow filtration with solar disinfection (SODIS), boiling, or free chlorine when viral loads are suspected.</div>
      `,
    },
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
      domain: 'Aviation & Navigation',
      topic: 'Weather Theory',
      kicker: 'Aviation & Navigation · Weather Theory',
      html: `
        <p>Strong stable airflow perpendicular to a mountain ridge exceeding 25 knots generates standing lenticular waves and severe rotor turbulence on the downwind lee slope.</p>
        <h2>1. Ridge crossing procedure</h2>
        <p>Approach mountain ridges at a 45-degree angle with at least 2,000 feet of vertical clearance above the crest so you can turn immediately toward lower terrain if encountering sustained downdrafts.</p>
        <div data-block-type="caution" data-label="Rotor hazard">Roll clouds beneath lenticular formations mark violent horizontal shear and extreme turbulence — remain well clear even when air appears smooth above.</div>
      `,
    },
    {
      slug: 'solar-mppt-sizing',
      title: 'Off-grid solar MPPT & LiFePO4 cold protection',
      domain: 'Off-Grid Power',
      topic: 'Solar & Battery Banks',
      kicker: 'Off-Grid Power · Field Electrical',
      html: `
        <p>LiFePO4 cells discharge safely down to -20 C, but charging below 0 C causes permanent lithium plating on the anode. Set BMS low-temperature charge cutoff to 2 C with a 5 C recovery hysteresis.</p>
        <h2>1. Panel array voltage margin</h2>
        <p>Size open-circuit panel voltage (Voc) with a 1.25x cold-temperature safety factor so freezing winter mornings never exceed the MPPT controller input voltage ceiling.</p>
        <div data-block-type="caution" data-label="Electrical safety">Never bypass a cold-tripped BMS with an unregulated alternator or generator charger.</div>
      `,
    },
  ];

  const bytes = buildZimBinary({
    name: 'enzime_field_starter_2026',
    title: 'EnZIME Field Starter · Medical, Water, Aviation & Power',
    description:
      'Bundled clean-room ZIM v6 starter archive (AnZimmermanLib compatible) covering Emergency Medicine, Water & Sanitation, Aviation & Navigation, and Off-Grid Power.',
    language: 'en',
    creator: 'EnZIME Bundled Starter',
    license: 'CC-BY-SA-4.0',
    attribution: 'EnZIME Field Starter Contributors (CC BY-SA 4.0)',
    articles,
  });

  return { filename: 'enzime_field_starter_2026.zim', bytes };
}

/**
 * Repacks an installed binary ZIM archive (or multiple stitched archives) keeping
 * only selected domains & topics, producing a brand-new verified ZIM v6 binary
 * with exact measurable byte recovery.
 */
export function repackZimBySelection(params: {
  outputName: string;
  outputTitle: string;
  sourceArticles: ZimArticle[];
  keepDomains: Set<string>;
  keepTopicKeys: Set<string>;
  topicRetentionMap?: Record<string, number>;
  distributionMode?: 'uniform' | 'weighted';
  mediaDetailPolicy: 'diagrams-compress-photos' | 'full' | 'diagrams-only';
  license?: string;
  attribution?: string;
  derivedFrom?: string;
}): {
  bytes: Uint8Array;
  retainedArticles: ZimArticle[];
  excludedArticles: ZimArticle[];
} {
  const retainedArticles: ZimArticle[] = [];
  const excludedArticles: ZimArticle[] = [];

  // Group articles by topic so multi-article topics scale proportionally by article count AND block depth
  const articlesByTopic = new Map<string, ZimArticle[]>();
  for (const art of params.sourceArticles) {
    const topicKey = `${art.domain}::${art.topic}`;
    const list = articlesByTopic.get(topicKey) ?? [];
    list.push(art);
    articlesByTopic.set(topicKey, list);
  }

  for (const [topicKey, topicArts] of articlesByTopic.entries()) {
    const domain = topicArts[0]?.domain ?? '';
    const mapPct = params.topicRetentionMap?.[topicKey];
    const effectivePct =
      mapPct !== undefined
        ? mapPct
        : params.keepDomains.has(domain) && params.keepTopicKeys.has(topicKey)
        ? 100
        : 0;

    if (effectivePct <= 0) {
      excludedArticles.push(...topicArts);
      continue;
    }

    const keepCount =
      effectivePct >= 95
        ? topicArts.length
        : Math.max(1, Math.round((effectivePct / 100) * topicArts.length));

    retainedArticles.push(...topicArts.slice(0, keepCount));
    if (keepCount < topicArts.length) {
      excludedArticles.push(...topicArts.slice(keepCount));
    }
  }

  const inputArticles: ZimInputArticle[] = retainedArticles.map((art) => {
    const topicKey = `${art.domain}::${art.topic}`;
    const retentionPct = params.topicRetentionMap?.[topicKey] ?? 100;

    const filteredBlocks = art.blocks.filter(
      (b) => !(params.mediaDetailPolicy === 'diagrams-only' && b.type === 'diagram')
    );

    let depthBlocks = filteredBlocks;
    if (retentionPct < 90 && filteredBlocks.length > 1) {
      if (retentionPct < 35) {
        // Quick-Ref tier: lead paragraph + safety cautions
        const lead = filteredBlocks.find((b) => b.type === 'paragraph') ?? filteredBlocks[0];
        const cautions = filteredBlocks.filter((b) => b.type === 'caution');
        depthBlocks = [lead, ...cautions.filter((c) => c.id !== lead.id)];
      } else if (retentionPct < 65) {
        // Core Summaries tier: first half of sections + all safety cautions
        const targetLen = Math.max(2, Math.ceil(filteredBlocks.length * 0.55));
        const head = filteredBlocks.slice(0, targetLen);
        const extraCautions = filteredBlocks
          .slice(targetLen)
          .filter((b) => b.type === 'caution');
        depthBlocks = [...head, ...extraCautions];
      } else {
        // Standard tier: ~75% of blocks + all safety cautions
        const targetLen = Math.max(2, Math.ceil(filteredBlocks.length * 0.78));
        const head = filteredBlocks.slice(0, targetLen);
        const extraCautions = filteredBlocks
          .slice(targetLen)
          .filter((b) => b.type === 'caution');
        depthBlocks = [...head, ...extraCautions];
      }
    }

    const htmlBlocks = depthBlocks
      .map((b) => {
        if (b.type === 'heading') return `<h2>${b.content}</h2>`;
        if (b.type === 'caution') {
          return `<div data-block-type="caution" data-label="${b.semanticLabel.replace(/"/g, '&quot;')}">${b.content}</div>`;
        }
        return `<p>${b.content}</p>`;
      })
      .join('\n');

    return {
      slug: art.slug || art.id.split('::').pop() || art.id,
      title: art.title,
      domain: art.domain,
      topic: art.topic,
      kicker: art.kicker,
      html: htmlBlocks,
    };
  });

  const modeLabel =
    params.distributionMode === 'weighted'
      ? 'weighted by topic priority'
      : params.distributionMode === 'uniform'
      ? 'uniformly distributed'
      : 'custom selection';

  const bytes = buildZimBinary({
    name: params.outputName.replace(/\.zim$/i, ''),
    title: params.outputTitle,
    description: `DynDon ${modeLabel} ZIM edition (${retainedArticles.length} retained articles across ${params.keepDomains.size} domain(s), policy: ${params.mediaDetailPolicy}).`,
    language: 'en',
    creator: 'EnZIME DynDon Planner',
    license: params.license,
    attribution: params.attribution,
    derivedFrom: params.derivedFrom,
    articles: inputArticles,
  });

  return { bytes, retainedArticles, excludedArticles };
}
