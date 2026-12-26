import DOMPurify from 'dompurify';
import { APP } from '../config/app';
import { pictorialHtml } from './pictorial';
import { ArticleLink,
  ArticleBlock,
  ZimArchive,
  ZimArticle,
} from '../types/enzime';
import {
  buildStartPageArticle,
  buildZimBinary,
  parseZimBinary,
  parseZimBlob,
  ParsedZimArchive,
  START_PAGE_SLUG,
  ZimInputArticle,
} from './zimBinary';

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
/** The plain target of a link inside a ZIM page, or null when it points outside the ZIM. */
export function zimLinkTarget(href: string, fromSlug?: string): string | null {
  const raw = href.trim();
  if (!raw || raw.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) return null;
  let path = raw.split('#')[0].split('?')[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the undecoded form: some ZIMs hold a bare percent sign in a name.
  }
  if (fromSlug !== undefined && !path.startsWith('/')) {
    // A relative link is read from the folder of the page it is written in.
    const parts = fromSlug.split('/').slice(0, -1);
    const pieces = path.split('/');
    pieces.forEach((piece, i) => {
      // An empty piece inside the path is part of the entry's name (`docs//guide`); the one a
      // closing slash leaves at the end is put back below.
      if (piece === '.' || (piece === '' && i === pieces.length - 1)) return;
      if (piece === '..') parts.pop();
      else parts.push(piece);
    });
    // A ZIM can hold both `guide` and `guide/`: the closing slash is part of the address.
    const joined = parts.join('/');
    return (joined && path.endsWith('/') ? `${joined}/` : joined) || null;
  }
  while (path.startsWith('./') || path.startsWith('../')) path = path.slice(path.indexOf('/') + 1);
  return path.replace(/^\/+/, '') || null;
}

/**
 * The articles a page links to, in reading order, each under the heading it sits below.
 * `resolve` turns a link target into an article of the same ZIM, or null when there is none.
 */
export function extractArticleLinks(
  rawHtml: string,
  resolve: (target: string, href: string) => { articleId: string; title: string } | null,
  fromSlug?: string
): ArticleLink[] {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const links: ArticleLink[] = [];
  const seen = new Set<string>();
  let group: string | undefined;
  for (const el of Array.from(doc.body.querySelectorAll('h1, h2, h3, a[href]'))) {
    if (el.tagName !== 'A') {
      group = (el.textContent ?? '').replace(/\s+/g, ' ').trim() || undefined;
      continue;
    }
    const href = el.getAttribute('href') ?? '';
    const target = zimLinkTarget(href);
    const fromHere = fromSlug !== undefined ? zimLinkTarget(href, fromSlug) : null;
    const hit = (fromHere ? resolve(fromHere, href) : null) ?? (target ? resolve(target, href) : null);
    if (!hit || seen.has(hit.articleId)) continue;
    seen.add(hit.articleId);
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    links.push({ articleId: hit.articleId, title: text || hit.title, group });
    if (links.length >= 400) break;
  }
  return links;
}

export function htmlToArticleBlocks(articleSlug: string, rawHtml: string): ArticleBlock[] {
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true, svg: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'style'],
  });

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');
  const root = doc.body.querySelector('article') ?? doc.body;
  const blocks: ArticleBlock[] = [];
  let idx = 0;

  const nodes = Array.from(
    root.querySelectorAll('h1, h2, h3, p, div[data-block-type="caution"], blockquote, li, figure[data-block-type="pictorial"]')
  );
  const effectiveNodes = nodes.length > 0 ? nodes : [root];

  for (const el of effectiveNodes) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text.length < 4) continue;
    // Avoid duplicating parent text when child paragraphs exist
    if (el === root && root.querySelector('p, h2, div')) continue;

    idx += 1;
    const tag = el.tagName.toLowerCase();
    if (tag === 'figure') {
      const frames = Array.from(el.querySelectorAll('svg[data-keyframe]')).map((svg) => ({
        name: svg.getAttribute('data-keyframe') ?? '',
        svg: svg.outerHTML,
      }));
      const caption = (el.querySelector('figcaption')?.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (frames.length === 0 || !caption) continue;
      const figureSlug = articleSlug.replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
      const figureFp = computePassageFingerprint(caption);
      blocks.push({
        id: `${figureSlug}-blk-${idx}`,
        type: 'diagram',
        semanticAnchor: `${figureSlug}::${figureFp}`,
        semanticLabel: caption.slice(0, 56),
        anchorFingerprint: figureFp,
        content: caption,
        diagramCaption: caption,
        pictorialFrames: frames,
      });
      continue;
    }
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
      readProgressPercent: 0,
      lastReadLabel: 'Not opened yet',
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

  // The page the ZIM names as its first: the header's main page, or the newer W/mainPage redirect.
  const namedMain =
    parsed.entries.find((e) => e.index === parsed.header.mainPage) ??
    parsed.entries.find((e) => e.namespace === 'W' && e.url === 'mainPage');
  let mainEntry = namedMain;
  for (let hop = 0; hop < 4 && mainEntry?.isRedirect && mainEntry.redirectIndex !== undefined; hop++) {
    const next = mainEntry.redirectIndex;
    mainEntry = parsed.entries.find((e) => e.index === next);
  }
  const mainArticle = mainEntry ? articles.find((a) => a.slug === mainEntry.url) : undefined;
  if (mainArticle) {
    const bySlug = new Map(articles.map((a) => [a.slug ?? '', a] as const));
    // A link may name a redirect; it leads to the article the redirect ends at.
    const byIndex = new Map(parsed.entries.map((e) => [e.index, e] as const));
    for (const alias of parsed.entries) {
      if (!alias.isRedirect || (alias.namespace !== 'C' && alias.namespace !== 'A') || bySlug.has(alias.url)) continue;
      let end: (typeof parsed.entries)[number] | undefined = alias;
      for (let hop = 0; hop < 4 && end?.isRedirect && end.redirectIndex !== undefined; hop++) {
        end = byIndex.get(end.redirectIndex);
      }
      const dest = end && !end.isRedirect ? bySlug.get(end.url) : undefined;
      if (dest) bySlug.set(alias.url, dest);
    }
    const mainHtml = parsed.articles.find((a) => a.url === mainArticle.slug)?.html ?? '';
    mainArticle.links = extractArticleLinks(mainHtml, (target) => {
      const hit = bySlug.get(target) ?? bySlug.get(target.replace(/^[AC]\//, ''));
      return hit && hit.id !== mainArticle.id ? { articleId: hit.id, title: hit.title } : null;
    }, mainArticle.slug);
  }

  const totalBytes = parsed.byteLength;
  const sizeGib = Number((totalBytes / (1024 * 1024 * 1024)).toFixed(4));
  const origBytes = opts?.originalSizeBytes ?? totalBytes;
  const origGib = Number((origBytes / (1024 * 1024 * 1024)).toFixed(4));

  const title =
    parsed.metadata.Title ||
    cleanName.replace(/\.zim$/i, '').replace(/[_-]+/g, ' ');

  // How many articles there are to choose from: the ZIM's own count of its pages, or what was
  // read when every entry was looked at and the limit on articles read was not reached.
  // The Counter lists `type=count` pairs; a type may carry its own `;` and `=` (text/html; charset=utf-8).
  let counted = NaN;
  let from = 0;
  const pairEnd = /=(\d+)(?:;|$)/g;
  const counter = parsed.metadata.Counter ?? '';
  for (let m = pairEnd.exec(counter); m; m = pairEnd.exec(counter)) {
    if (counter.slice(from, m.index).trim().toLowerCase().startsWith('text/html')) {
      counted = (Number.isFinite(counted) ? counted : 0) + Number(m[1]);
    }
    from = pairEnd.lastIndex;
  }
  const readable =
    Number.isFinite(counted) && counted > 0
      ? Math.max(counted, articles.length)
      : parsed.entries.length >= parsed.header.entryCount && articles.length < 250
        ? articles.length
        : undefined;

  const archive: ZimArchive = {
    id: zimId,
    mainArticleId: mainArticle?.id,
    title,
    shortLabel: title.split(/[·:]/)[0].trim(),
    filename: cleanName,
    sizeGib: Math.max(0.01, Number(sizeGib.toFixed(2))),
    originalSizeGib: Math.max(0.01, Number(origGib.toFixed(2))),
    sizeBytes: totalBytes,
    originalSizeBytes: origBytes,
    articleCount: Math.max(articles.length, parsed.header.entryCount),
    readableArticleCount: readable,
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
        <p>Clean drinking water can be used to irrigate an uncomplicated cut when sterile saline is not available. Use plenty of it, delivered as a steady low-pressure stream that rinses debris out without driving it deeper.</p>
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
        <p>The home recipe UNICEF publishes: 6 level teaspoons of sugar and half a level teaspoon of salt in 1 litre of clean drinking water. Stir until clear and give it in small sips every few minutes. Use ready-made oral rehydration salts when you have them.</p>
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
        <p>Keep a shallow layer of standing water over the sand during pause periods, at the depth the filter's design calls for, so oxygen reaches the living layer and keeps it alive.</p>
        <div data-block-type="caution" data-label="Post-filtration disinfection">A biosand filter removes most bacteria and protozoa but fewer viruses, so follow it with boiling, solar disinfection (SODIS) or chlorine when viruses may be present.</div>
      `,
    },
    {
      slug: 'pitot-static-icing',
      title: 'Pitot-static blockages & instrument interpretation',
      domain: 'Aviation & Navigation',
      topic: 'Flight Instruments',
      kicker: 'Aviation & Navigation · Flight Instruments',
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

  articles.unshift(
    buildStartPageArticle({
      intro:
        'Pick what you need now. The subjects are in order of urgency, with what keeps someone alive first.',
      order: [
        ['Emergency Medicine', 'Injuries and illness'],
        ['Water & Sanitation', 'Safe water'],
        ['Off-Grid Power', 'Power'],
        ['Aviation & Navigation', 'Flying and navigation'],
      ],
      articles,
    })
  );

  const bytes = buildZimBinary({
    mainPageSlug: START_PAGE_SLUG,
    name: 'enzime_field_starter_2026',
    title: `${APP.shortName} Field Starter · Medical, Water, Aviation & Power`,
    description:
      'A starter ZIM that comes with the app, covering Emergency Medicine, Water & Sanitation, Aviation & Navigation, and Off-Grid Power.',
    language: 'en',
    creator: APP.publisher,
    license: 'All rights reserved',
    attribution: APP.copyright,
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
        if (b.type === 'diagram' && b.pictorialFrames) return pictorialHtml(b.content, b.pictorialFrames);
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
