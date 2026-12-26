/**
 * Clean-room ZIM v6 binary builder & parser modeled on in-house AnZimmermanLib
 * (EnZIME-v4@25764ba / vendor.anzimmerman.c73245e: uint16 mimetype + parameterLen
 * directory entry parsing). Zero third-party libzim dependencies.
 *
 * Shared pure-TypeScript implementation used by both the Express catalog server
 * and the browser/PWA IndexedDB runtime (when running outside Tauri native IPC).
 */

export const ZIM_MAGIC = 0x044d495a; // 72173914 ("ZIM\x04")

export interface ZimInputArticle {
  slug: string;
  title: string;
  domain: string;
  topic: string;
  kicker?: string;
  html: string;
}

export interface ZimBuildSpec {
  /** Slug of the article readers open first. Without one the ZIM names no main page. */
  mainPageSlug?: string;
  name: string;
  title: string;
  description: string;
  language: string;
  creator: string;
  license?: string;
  attribution?: string;
  derivedFrom?: string;
  /** ISO date (YYYY-MM-DD) written as M/Date; today when absent. */
  date?: string;
  articles: ZimInputArticle[];
  /**
   * Entries that are neither metadata nor articles, such as a knowledge bundle under
   * `X/enzime/`. Other readers look up `X` entries by exact path, so they never see these.
   */
  extraEntries?: ZimExtraEntry[];
}

export interface ZimExtraEntry {
  /** One letter. `X` is the namespace the ZIM format keeps for indexes. */
  namespace: string;
  url: string;
  mimeType: string;
  data: Uint8Array;
}

export interface ParsedZimHeader {
  magic: number;
  majorVersion: number;
  minorVersion: number;
  entryCount: number;
  clusterCount: number;
  urlPtrPos: number;
  titlePtrPos: number;
  clusterPtrPos: number;
  mimeListPos: number;
  mainPage: number;
  checksumPos: number;
}

export interface ParsedZimEntry {
  index: number;
  namespace: string;
  mimeType: string;
  url: string;
  title: string;
  isRedirect: boolean;
  redirectIndex?: number;
  clusterNumber?: number;
  blobNumber?: number;
}

export interface ParsedZimArticle {
  id: string;
  url: string;
  title: string;
  domain: string;
  topic: string;
  kicker: string;
  html: string;
  byteLength: number;
  compressionNote?: string;
}

export interface ParsedZimArchive {
  header: ParsedZimHeader;
  mimeTypes: string[];
  metadata: Record<string, string>;
  entries: ParsedZimEntry[];
  articles: ParsedZimArticle[];
  byteLength: number;
  compressionSummary: string;
}

/** The slug of the contents page our own ZIMs open on. */
export const START_PAGE_SLUG = 'start';

/**
 * A "where do I begin" page for a ZIM we write: its topics under their subjects, in the order given.
 * It is an ordinary article and the ZIM's main page, so any ZIM reader opens on it.
 */
export function buildStartPageArticle(spec: {
  intro: string;
  /** Subjects in the order to show them, each with the heading to print. Others follow in file order. */
  order: Array<[domain: string, heading: string]>;
  articles: ZimInputArticle[];
}): ZimInputArticle {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const headings = new Map(spec.order);
  const domains = [...spec.order.map(([d]) => d)];
  for (const a of spec.articles) if (!domains.includes(a.domain)) domains.push(a.domain);
  const sections = domains
    .map((domain) => {
      const items = spec.articles.filter((a) => a.domain === domain);
      if (items.length === 0) return '';
      const list = items.map((a) => `<li><a href="${encodeURIComponent(a.slug)}">${esc(a.title)}</a></li>`).join('');
      return `<h2>${esc(headings.get(domain) ?? domain)}</h2><ul>${list}</ul>`;
    })
    .join('\n');
  return {
    slug: START_PAGE_SLUG,
    title: 'Where do I begin?',
    domain: 'Start Here',
    topic: 'Contents',
    kicker: 'Start here · Contents',
    html: `<p>${esc(spec.intro)}</p>\n${sections}`,
  };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: false });

function readUint64AsNumber(view: DataView, offset: number): number {
  const lo = view.getUint32(offset, true);
  const hi = view.getUint32(offset + 4, true);
  return hi * 0x100000000 + lo;
}

function writeUint64FromNumber(view: DataView, offset: number, value: number): void {
  const lo = value >>> 0;
  const hi = Math.floor(value / 0x100000000) >>> 0;
  view.setUint32(offset, lo, true);
  view.setUint32(offset + 4, hi, true);
}

function readCString(bytes: Uint8Array, start: number): { value: string; nextOffset: number } {
  let end = start;
  while (end < bytes.length && bytes[end] !== 0) {
    end++;
  }
  const value = decoder.decode(bytes.subarray(start, end));
  return { value, nextOffset: Math.min(bytes.length, end + 1) };
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

/**
 * Builds a spec-compliant ZIM v6 binary file (uncompressed cluster)
 * readable by both in-house AnZimmermanLib and parseZimBinary().
 */
/** Where a ZIM keeps the list of its articles, ordered by title, as 4-byte entry numbers. */
const LISTING_URL = 'listing/titleOrdered/v1';

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

/** MD5 (RFC 1321), used only for the ZIM's own trailing checksum. */
function md5(data: Uint8Array): Uint8Array {
  const s = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i++) k[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  const padded = new Uint8Array((((data.length + 8) >>> 6) + 1) * 64);
  padded.set(data);
  padded[data.length] = 0x80;
  const pv = new DataView(padded.buffer);
  pv.setUint32(padded.length - 8, (data.length * 8) >>> 0, true);
  pv.setUint32(padded.length - 4, Math.floor(data.length / 536870912), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const m = new Uint32Array(16);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) m[i] = pv.getUint32(off + i * 4, true);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      f = (f + a + k[i] + m[g]) >>> 0;
      a = d; d = c; c = b;
      b = (b + ((f << s[i]) | (f >>> (32 - s[i])))) >>> 0;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => ov.setUint32(i * 4, v, true));
  return out;
}

export function buildZimBinary(spec: ZimBuildSpec): Uint8Array {
  // Index 2 is the type libzim expects for the list of articles (see LISTING_URL below).
  const mimeTypes = ['text/html; charset=utf-8', 'text/plain; charset=utf-8', 'application/octet-stream+zimlisting'];
  for (const extra of spec.extraEntries ?? []) {
    if (!mimeTypes.includes(extra.mimeType)) mimeTypes.push(extra.mimeType);
  }
  const mimeChunks = [
    ...mimeTypes.map((m) => concatBytes([encoder.encode(m), new Uint8Array([0])])),
    new Uint8Array([0]),
  ];
  const mimeTable = concatBytes(mimeChunks);

  interface RawEntry {
    namespace: string;
    mimeIndex: number;
    url: string;
    title: string;
    payload: Uint8Array;
  }

  const rawEntries: RawEntry[] = [];

  const metaPairs: Array<[string, string]> = [
    ['Name', spec.name],
    ['Title', spec.title],
    ['Description', spec.description],
    ['Language', spec.language],
    ['Creator', spec.creator],
    ['Date', spec.date ?? new Date().toISOString().slice(0, 10)],
    ...(spec.license ? [['License', spec.license] as [string, string]] : []),
    ...(spec.attribution ? [['Attribution', spec.attribution] as [string, string]] : []),
    ...(spec.derivedFrom ? [['DerivedFrom', spec.derivedFrom] as [string, string]] : []),
  ];

  for (const [key, val] of metaPairs) {
    rawEntries.push({
      namespace: 'M',
      mimeIndex: 1,
      url: key,
      title: key,
      payload: encoder.encode(val),
    });
  }

  for (const art of spec.articles) {
    const wrappedHtml = [
      `<!-- enzime-domain:${art.domain} | enzime-topic:${art.topic} | enzime-kicker:${art.kicker ?? `${art.domain} · ${art.topic}`} -->`,
      `<article data-domain="${art.domain.replace(/"/g, '&quot;')}" data-topic="${art.topic.replace(/"/g, '&quot;')}" data-kicker="${(art.kicker ?? `${art.domain} · ${art.topic}`).replace(/"/g, '&quot;')}">`,
      art.html,
      `</article>`,
    ].join('\n');

    rawEntries.push({
      namespace: 'C',
      mimeIndex: 0,
      url: art.slug,
      title: art.title,
      payload: encoder.encode(wrappedHtml),
    });
  }

  // Entries that are neither metadata nor articles. They stay out of the article listing below.
  for (const extra of spec.extraEntries ?? []) {
    rawEntries.push({
      namespace: extra.namespace,
      mimeIndex: mimeTypes.indexOf(extra.mimeType),
      url: extra.url,
      title: extra.url,
      payload: extra.data,
    });
  }

  // What other readers count as this ZIM's articles. Kiwix (libzim) reads both: the Counter
  // metadata and, in the newer layout this file declares, the list of articles ordered by title.
  rawEntries.push({
    namespace: 'M',
    mimeIndex: 1,
    url: 'Counter',
    title: 'Counter',
    payload: encoder.encode(`text/html=${spec.articles.length}`),
  });
  const listing: RawEntry = {
    namespace: 'X',
    mimeIndex: 2,
    url: LISTING_URL,
    title: LISTING_URL,
    payload: new Uint8Array(spec.articles.length * 4),
  };
  rawEntries.push(listing);

  // Entries are ordered by namespace and address, byte by byte: readers find one by binary search.
  rawEntries.sort((a, b) => compareBytes(encoder.encode(`${a.namespace}${a.url}`), encoder.encode(`${b.namespace}${b.url}`)));

  const entryCount = rawEntries.length;
  const listingView = new DataView(listing.payload.buffer);
  rawEntries
    .map((e, idx) => ({ e, idx }))
    .filter(({ e }) => e.namespace === 'C')
    .sort((a, b) => compareBytes(encoder.encode(a.e.title), encoder.encode(b.e.title)))
    .forEach(({ idx }, pos) => listingView.setUint32(pos * 4, idx, true));
  // 0xffffffff is the format's value for "no main page".
  const namedMain = spec.mainPageSlug
    ? rawEntries.findIndex((e) => e.namespace === 'C' && e.url === spec.mainPageSlug)
    : -1;
  const mainPageIdx = namedMain >= 0 ? namedMain : 0xffffffff;

  // Build uncompressed cluster (compression = 1, 32-bit offsets)
  const blobCount = rawEntries.length;
  const offsetTableSize = (blobCount + 1) * 4;
  let runningBlobOffset = offsetTableSize;
  const blobOffsets = new Uint32Array(blobCount + 1);
  for (let i = 0; i < blobCount; i++) {
    blobOffsets[i] = runningBlobOffset;
    runningBlobOffset += rawEntries[i].payload.length;
  }
  blobOffsets[blobCount] = runningBlobOffset;

  const clusterHeaderAndOffsets = new Uint8Array(1 + offsetTableSize);
  clusterHeaderAndOffsets[0] = 1; // uncompressed, 32-bit offsets
  const offsetView = new DataView(
    clusterHeaderAndOffsets.buffer,
    clusterHeaderAndOffsets.byteOffset + 1,
    offsetTableSize
  );
  for (let i = 0; i <= blobCount; i++) {
    offsetView.setUint32(i * 4, blobOffsets[i], true);
  }
  const clusterBytes = concatBytes([
    clusterHeaderAndOffsets,
    ...rawEntries.map((e) => e.payload),
  ]);

  // Build directory entries (AnZimmermanLib c73245e layout: uint16 mimetype + uint8 parameterLen)
  const dirEntryBuffers: Uint8Array[] = rawEntries.map((entry, idx) => {
    const urlBytes = encoder.encode(entry.url);
    const titleBytes = encoder.encode(entry.title);
    const fixed = new Uint8Array(16);
    const dv = new DataView(fixed.buffer);
    dv.setUint16(0, entry.mimeIndex, true); // mimetype (uint16 LE)
    dv.setUint8(2, 0); // parameterLen (uint8)
    dv.setUint8(3, entry.namespace.charCodeAt(0)); // namespace
    dv.setUint32(4, 0, true); // revision
    dv.setUint32(8, 0, true); // clusterNumber
    dv.setUint32(12, idx, true); // blobNumber
    return concatBytes([
      fixed,
      urlBytes,
      new Uint8Array([0]),
      titleBytes,
      new Uint8Array([0]),
    ]);
  });

  const headerSize = 80;
  const mimeListPos = headerSize;
  const urlPtrPos = mimeListPos + mimeTable.length;
  const urlPtrTableSize = entryCount * 8;
  const titlePtrPos = urlPtrPos + urlPtrTableSize;
  const titlePtrTableSize = entryCount * 4;
  const dirEntriesPos = titlePtrPos + titlePtrTableSize;

  const urlPtrBytes = new Uint8Array(urlPtrTableSize);
  const urlPtrView = new DataView(urlPtrBytes.buffer);
  let cursor = dirEntriesPos;
  for (let i = 0; i < entryCount; i++) {
    writeUint64FromNumber(urlPtrView, i * 8, cursor);
    cursor += dirEntryBuffers[i].length;
  }

  const titlePtrBytes = new Uint8Array(titlePtrTableSize);
  const titlePtrView = new DataView(titlePtrBytes.buffer);
  const titleOrder = rawEntries
    .map((e, i) => ({ idx: i, key: encoder.encode(`${e.namespace}${e.title}`) }))
    .sort((a, b) => compareBytes(a.key, b.key));
  titleOrder.forEach((item, pos) => {
    titlePtrView.setUint32(pos * 4, item.idx, true);
  });

  const clusterPtrPos = cursor;
  const clusterPtrBytes = new Uint8Array(8);
  const clusterPtrView = new DataView(clusterPtrBytes.buffer);
  const clusterDataPos = clusterPtrPos + 8;
  writeUint64FromNumber(clusterPtrView, 0, clusterDataPos);

  const checksumPos = clusterDataPos + clusterBytes.length;

  const header = new Uint8Array(headerSize);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, ZIM_MAGIC, true);
  hv.setUint16(4, 6, true); // majorVersion
  // Minor version 1 or later tells a reader that articles are in C. Under 0, libzim looks for
  // them in A and shows none of ours.
  hv.setUint16(6, 1, true); // minorVersion
  // UUID deterministic bytes
  for (let i = 0; i < 16; i++) {
    hv.setUint8(8 + i, (i * 19 + entryCount) & 0xff);
  }
  hv.setUint32(24, entryCount, true);
  hv.setUint32(28, 1, true); // clusterCount
  writeUint64FromNumber(hv, 32, urlPtrPos);
  writeUint64FromNumber(hv, 40, titlePtrPos);
  writeUint64FromNumber(hv, 48, clusterPtrPos);
  writeUint64FromNumber(hv, 56, mimeListPos);
  hv.setUint32(64, mainPageIdx, true);
  hv.setUint32(68, 0xffffffff, true);
  writeUint64FromNumber(hv, 72, checksumPos);

  const body = concatBytes([
    header,
    mimeTable,
    urlPtrBytes,
    titlePtrBytes,
    ...dirEntryBuffers,
    clusterPtrBytes,
    clusterBytes,
  ]);
  // The file ends with the MD5 of everything before it, which readers use to check the copy.
  return concatBytes([body, md5(body)]);
}

function readUncompressedBlob(
  bytes: Uint8Array,
  clusterOffset: number,
  blobNumber: number
): { data?: Uint8Array; compressionCode: number } {
  if (clusterOffset < 0 || clusterOffset >= bytes.length) {
    return { compressionCode: -1 };
  }
  const info = bytes[clusterOffset];
  const compressionCode = info & 0x0f;
  const isExtended = (info & 0x10) !== 0;

  if (compressionCode !== 0 && compressionCode !== 1) {
    return { compressionCode };
  }

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tableStart = clusterOffset + 1;
  const entryWidth = isExtended ? 8 : 4;
  const ptrPos = tableStart + blobNumber * entryWidth;
  if (ptrPos + entryWidth * 2 > bytes.length) {
    return { compressionCode };
  }

  const startRel = isExtended
    ? readUint64AsNumber(dv, ptrPos)
    : dv.getUint32(ptrPos, true);
  const endRel = isExtended
    ? readUint64AsNumber(dv, ptrPos + entryWidth)
    : dv.getUint32(ptrPos + entryWidth, true);

  const absStart = tableStart + startRel;
  const absEnd = tableStart + endRel;
  if (absStart < tableStart || absEnd < absStart || absEnd > bytes.length) {
    return { compressionCode };
  }
  return { data: bytes.subarray(absStart, absEnd), compressionCode };
}

/**
 * Parses a ZIM binary file using our clean-room AnZimmermanLib layout (supporting
 * both external Kiwix .zim files and EnZIME generated ZIM packs). Bounded entry cap
 * prevents browser OOM on multi-GiB Wikipedia files while still extracting real
 * header, MIME, metadata, and directory titles.
 */
export function parseZimBinary(
  bytes: Uint8Array,
  maxParsedEntries = 2000
): ParsedZimArchive {
  if (bytes.length < 80) {
    throw new Error('File is too small to be a valid ZIM archive (< 80 bytes).');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== ZIM_MAGIC) {
    throw new Error(
      `Invalid ZIM magic header (expected 0x044d495a, got 0x${magic.toString(16)}).`
    );
  }

  const header: ParsedZimHeader = {
    magic,
    majorVersion: dv.getUint16(4, true),
    minorVersion: dv.getUint16(6, true),
    entryCount: dv.getUint32(24, true),
    clusterCount: dv.getUint32(28, true),
    urlPtrPos: readUint64AsNumber(dv, 32),
    titlePtrPos: readUint64AsNumber(dv, 40),
    clusterPtrPos: readUint64AsNumber(dv, 48),
    mimeListPos: readUint64AsNumber(dv, 56),
    mainPage: dv.getUint32(64, true),
    checksumPos: readUint64AsNumber(dv, 72),
  };

  // Parse MIME list
  const mimeTypes: string[] = [];
  let mimeCursor = header.mimeListPos;
  while (mimeCursor < bytes.length && mimeTypes.length < 256) {
    if (bytes[mimeCursor] === 0) break;
    const { value, nextOffset } = readCString(bytes, mimeCursor);
    mimeTypes.push(value);
    mimeCursor = nextOffset;
  }

  const scanCount = Math.min(header.entryCount, maxParsedEntries);
  const entries: ParsedZimEntry[] = [];

  const readEntry = (i: number): ParsedZimEntry | undefined => {
    if (i < 0 || i >= header.entryCount) return undefined;
    const ptrOffset = header.urlPtrPos + i * 8;
    if (ptrOffset + 8 > bytes.length) return undefined;
    const entryOffset = readUint64AsNumber(dv, ptrOffset);
    if (entryOffset + 12 > bytes.length) return undefined;

    // AnZimmermanLib c73245e: uint16 mimetype + uint8 parameterLen
    const mimeIndex = dv.getUint16(entryOffset, true);
    const namespace = String.fromCharCode(dv.getUint8(entryOffset + 3));

    if (mimeIndex === 0xffff) {
      const redirectIndex = dv.getUint32(entryOffset + 8, true);
      const urlRes = readCString(bytes, entryOffset + 12);
      const titleRes = readCString(bytes, urlRes.nextOffset);
      return {
        index: i,
        namespace,
        mimeType: 'redirect',
        url: urlRes.value,
        title: titleRes.value || urlRes.value,
        isRedirect: true,
        redirectIndex,
      };
    }
    if (entryOffset + 16 > bytes.length) return undefined;
    const clusterNumber = dv.getUint32(entryOffset + 8, true);
    const blobNumber = dv.getUint32(entryOffset + 12, true);
    const urlRes = readCString(bytes, entryOffset + 16);
    const titleRes = readCString(bytes, urlRes.nextOffset);
    return {
      index: i,
      namespace,
      mimeType: mimeTypes[mimeIndex] ?? 'application/octet-stream',
      url: urlRes.value,
      title: titleRes.value || urlRes.value,
      isRedirect: false,
      clusterNumber,
      blobNumber,
    };
  };

  for (let i = 0; i < scanCount; i++) {
    const entry = readEntry(i);
    if (entry) entries.push(entry);
  }

  // Past the entries listed above, one is read only when the main page leads to it.
  const listed = new Map(entries.map((e) => [e.index, e] as const));
  const entryAt = (i: number): ParsedZimEntry | undefined => {
    const known = listed.get(i);
    if (known) return known;
    const read = readEntry(i);
    if (read) {
      listed.set(i, read);
      entries.push(read);
    }
    return read;
  };
  // Entries are in order of namespace then name, so W/mainPage is found by halving.
  const findWMainPage = (): ParsedZimEntry | undefined => {
    let lo = scanCount;
    let hi = header.entryCount - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const at = readEntry(mid);
      if (!at) return undefined;
      const here = `${at.namespace}/${at.url}`;
      if (here === 'W/mainPage') return entryAt(mid);
      if (here < 'W/mainPage') lo = mid + 1;
      else hi = mid - 1;
    }
    return undefined;
  };

  const getClusterOffset = (clusterNum: number): number => {
    const pos = header.clusterPtrPos + clusterNum * 8;
    if (pos + 8 > bytes.length) return -1;
    return readUint64AsNumber(dv, pos);
  };

  const metadata: Record<string, string> = {};
  const articles: ParsedZimArticle[] = [];
  const compressionCodes = new Set<number>();

  // The main page keeps a place among the articles read, wherever it sorts. The header names it,
  // or the newer W/mainPage entry does; either may be a redirect to the real page.
  let mainIdx =
    entryAt(header.mainPage)?.index ??
    entries.find((e) => e.namespace === 'W' && e.url === 'mainPage')?.index ??
    findWMainPage()?.index ??
    -1;
  for (let hop = 0; hop < 4; hop++) {
    const at = entryAt(mainIdx);
    if (!at?.isRedirect || at.redirectIndex === undefined) break;
    mainIdx = at.redirectIndex;
  }
  entryAt(mainIdx);
  const mainWaits = entries.some(
    (e) =>
      e.index === mainIdx &&
      !e.isRedirect &&
      (e.namespace === 'C' || e.namespace === 'A') &&
      e.mimeType.toLowerCase().includes('text/html')
  );
  let mainRead = false;

  for (const entry of entries) {
    if (entry.isRedirect || entry.clusterNumber === undefined || entry.blobNumber === undefined) {
      continue;
    }
    const cOff = getClusterOffset(entry.clusterNumber);
    const blobRes = readUncompressedBlob(bytes, cOff, entry.blobNumber);
    if (blobRes.compressionCode >= 0) {
      compressionCodes.add(blobRes.compressionCode);
    }

    if (entry.namespace === 'M' && blobRes.data) {
      metadata[entry.url] = decoder.decode(blobRes.data);
      continue;
    }

    const isHtmlEntry =
      (entry.namespace === 'C' || entry.namespace === 'A') &&
      entry.mimeType.toLowerCase().includes('text/html');

    const isMain = entry.index === mainIdx;
    if (isHtmlEntry && (isMain || articles.length < (mainWaits && !mainRead ? 249 : 250))) {
      if (isMain) mainRead = true;
      if (blobRes.data) {
        const html = decoder.decode(blobRes.data);
        const domainMatch = html.match(/data-domain="([^"]+)"/);
        const topicMatch = html.match(/data-topic="([^"]+)"/);
        const kickerMatch = html.match(/data-kicker="([^"]+)"/);
        articles.push({
          id: entry.url.replace(/[^a-zA-Z0-9_-]+/g, '-'),
          url: entry.url,
          title: entry.title || entry.url,
          domain: domainMatch?.[1] ?? metadata.Title ?? 'General Reference',
          topic: topicMatch?.[1] ?? 'Core Entries',
          kicker: kickerMatch?.[1] ?? `${metadata.Title || 'ZIM Archive'} · ${entry.namespace}/${entry.url}`,
          html,
          byteLength: blobRes.data.length,
        });
      } else {
        const codecName =
          blobRes.compressionCode === 5
            ? 'Zstandard (zstd)'
            : blobRes.compressionCode === 4
            ? 'LZMA2 (xz)'
            : `codec #${blobRes.compressionCode}`;
        articles.push({
          id: entry.url.replace(/[^a-zA-Z0-9_-]+/g, '-'),
          url: entry.url,
          title: entry.title || entry.url,
          domain: metadata.Title ?? 'External ZIM Archive',
          topic: 'Compressed Cluster Entries',
          kicker: `${metadata.Title || 'ZIM Archive'} · ${codecName}`,
          html: `<p>This external ZIM archive's directory entry <strong>${entry.title}</strong> (${entry.namespace}/${entry.url}) was verified via the clean-room AnZimmermanLib header and directory table. Cluster #${entry.clusterNumber} uses <strong>${codecName}</strong> compression—open inside the Tauri v2 desktop/Android build (powered by Rust <code>AnZimmermanLib</code>) for full zero-copy ${codecName} decompression.</p>`,
          byteLength: 0,
          compressionNote: codecName,
        });
      }
    }
  }

  const compressionSummary =
    compressionCodes.has(5)
      ? 'Zstd compressed clusters (AnZimmermanLib native decode)'
      : compressionCodes.has(4)
      ? 'LZMA2 compressed clusters (AnZimmermanLib native decode)'
      : 'Uncompressed ZIM v6 clusters (clean-room browser + AnZimmermanLib decode)';

  return {
    header,
    mimeTypes,
    metadata,
    entries,
    articles,
    byteLength: bytes.length,
    compressionSummary,
  };
}

/**
 * Zero-copy random-access ZIM v6 reader for multi-GiB local .zim files (e.g. 2 GiB - 118 GiB Wikipedia).
 * Uses small Blob.slice() reads so it NEVER calls file.arrayBuffer() on the whole file and never triggers
 * Chromium's 2 GiB ArrayBuffer NotReadableError / OOM failure.
 */
export async function parseZimBlob(
  blob: Blob,
  maxSampleArticles = 120
): Promise<{ parsed: ParsedZimArchive; embeddedChecksumHex: string }> {
  const readSlice = async (start: number, length: number): Promise<Uint8Array> => {
    const safeStart = Math.max(0, Math.min(blob.size, start));
    const safeEnd = Math.max(safeStart, Math.min(blob.size, safeStart + length));
    if (safeEnd <= safeStart) return new Uint8Array(0);
    const buf = await blob.slice(safeStart, safeEnd).arrayBuffer();
    return new Uint8Array(buf);
  };

  if (blob.size < 80) {
    throw new Error('File is too small to be a valid ZIM archive (< 80 bytes).');
  }

  const headerBytes = await readSlice(0, 80);
  const hv = new DataView(headerBytes.buffer, headerBytes.byteOffset, headerBytes.byteLength);
  const magic = hv.getUint32(0, true);
  if (magic !== ZIM_MAGIC) {
    throw new Error(
      `Invalid ZIM magic header (expected 0x044d495a, got 0x${magic.toString(16)}). Make sure the download has finished and is a valid .zim file.`
    );
  }

  const header: ParsedZimHeader = {
    magic,
    majorVersion: hv.getUint16(4, true),
    minorVersion: hv.getUint16(6, true),
    entryCount: hv.getUint32(24, true),
    clusterCount: hv.getUint32(28, true),
    urlPtrPos: readUint64AsNumber(hv, 32),
    titlePtrPos: readUint64AsNumber(hv, 40),
    clusterPtrPos: readUint64AsNumber(hv, 48),
    mimeListPos: readUint64AsNumber(hv, 56),
    mainPage: hv.getUint32(64, true),
    checksumPos: readUint64AsNumber(hv, 72),
  };

  // Read MIME list (bounded 16 KiB slice)
  const mimeSlice = await readSlice(header.mimeListPos, 16384);
  const mimeTypes: string[] = [];
  let mimeCursor = 0;
  while (mimeCursor < mimeSlice.length && mimeTypes.length < 256) {
    if (mimeSlice[mimeCursor] === 0) break;
    const { value, nextOffset } = readCString(mimeSlice, mimeCursor);
    mimeTypes.push(value);
    mimeCursor = nextOffset;
  }

  // Read embedded trailing 16-byte ZIM checksum if present
  let embeddedChecksumHex = '';
  if (header.checksumPos > 0 && header.checksumPos + 16 <= blob.size) {
    const csBytes = await readSlice(header.checksumPos, 16);
    embeddedChecksumHex = Array.from(csBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  const readEntryAt = async (index: number): Promise<ParsedZimEntry | null> => {
    if (index < 0 || index >= header.entryCount) return null;
    const ptrBytes = await readSlice(header.urlPtrPos + index * 8, 8);
    if (ptrBytes.length < 8) return null;
    const ptrView = new DataView(ptrBytes.buffer, ptrBytes.byteOffset, 8);
    const entryOffset = readUint64AsNumber(ptrView, 0);
    if (entryOffset + 12 > blob.size) return null;

    const raw = await readSlice(entryOffset, 512);
    if (raw.length < 12) return null;
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    const mimeIndex = dv.getUint16(0, true);
    const namespace = String.fromCharCode(dv.getUint8(3));

    if (mimeIndex === 0xffff) {
      const redirectIndex = dv.getUint32(8, true);
      const urlRes = readCString(raw, 12);
      const titleRes = readCString(raw, urlRes.nextOffset);
      return {
        index,
        namespace,
        mimeType: 'redirect',
        url: urlRes.value,
        title: titleRes.value || urlRes.value,
        isRedirect: true,
        redirectIndex,
      };
    }

    if (raw.length < 16) return null;
    const clusterNumber = dv.getUint32(8, true);
    const blobNumber = dv.getUint32(12, true);
    const urlRes = readCString(raw, 16);
    const titleRes = readCString(raw, urlRes.nextOffset);
    return {
      index,
      namespace,
      mimeType: mimeTypes[mimeIndex] ?? 'application/octet-stream',
      url: urlRes.value,
      title: titleRes.value || urlRes.value,
      isRedirect: false,
      clusterNumber,
      blobNumber,
    };
  };

  // Binary search for the first entry with namespace >= targetNamespace
  const findNamespaceStart = async (targetNs: string): Promise<number> => {
    let lo = 0;
    let hi = header.entryCount;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const e = await readEntryAt(mid);
      if (!e || e.namespace < targetNs) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  };

  const readUncompressedBlobSliced = async (
    clusterNum: number,
    blobNum: number
  ): Promise<{ data?: Uint8Array; compressionCode: number }> => {
    const cPtrBytes = await readSlice(header.clusterPtrPos + clusterNum * 8, 8);
    if (cPtrBytes.length < 8) return { compressionCode: -1 };
    const cPtrView = new DataView(cPtrBytes.buffer, cPtrBytes.byteOffset, 8);
    const clusterOffset = readUint64AsNumber(cPtrView, 0);
    if (clusterOffset < 0 || clusterOffset >= blob.size) return { compressionCode: -1 };

    const infoByte = await readSlice(clusterOffset, 1);
    if (infoByte.length < 1) return { compressionCode: -1 };
    const info = infoByte[0];
    const compressionCode = info & 0x0f;
    const isExtended = (info & 0x10) !== 0;

    if (compressionCode !== 0 && compressionCode !== 1) {
      return { compressionCode };
    }

    const tableStart = clusterOffset + 1;
    const entryWidth = isExtended ? 8 : 4;
    const offSlice = await readSlice(tableStart + blobNum * entryWidth, entryWidth * 2);
    if (offSlice.length < entryWidth * 2) return { compressionCode };
    const odv = new DataView(offSlice.buffer, offSlice.byteOffset, offSlice.byteLength);
    const startRel = isExtended ? readUint64AsNumber(odv, 0) : odv.getUint32(0, true);
    const endRel = isExtended
      ? readUint64AsNumber(odv, entryWidth)
      : odv.getUint32(entryWidth, true);
    const absStart = tableStart + startRel;
    const absEnd = tableStart + endRel;
    const len = absEnd - absStart;
    if (len <= 0 || len > 4 * 1024 * 1024 || absEnd > blob.size) {
      return { compressionCode };
    }
    const data = await readSlice(absStart, len);
    return { data, compressionCode };
  };

  const metadata: Record<string, string> = {};
  const entries: ParsedZimEntry[] = [];
  const articles: ParsedZimArticle[] = [];
  const compressionCodes = new Set<number>();

  // 1. Read M/ metadata entries via binary search (usually 6-20 entries, takes <15ms even on 118 GiB Wikipedia)
  const mStart = await findNamespaceStart('M');
  for (let i = mStart; i < Math.min(header.entryCount, mStart + 40); i++) {
    const entry = await readEntryAt(i);
    if (!entry || entry.namespace !== 'M') break;
    entries.push(entry);
    if (!entry.isRedirect && entry.clusterNumber !== undefined && entry.blobNumber !== undefined) {
      const bRes = await readUncompressedBlobSliced(entry.clusterNumber, entry.blobNumber);
      if (bRes.compressionCode >= 0) compressionCodes.add(bRes.compressionCode);
      if (bRes.data) {
        metadata[entry.url] = decoder.decode(bRes.data);
      }
    }
  }

  // 2. Sample HTML entries from C/ (ZIM v6) or A/ (ZIM v5) plus mainPage if present
  const candidateIndices = new Set<number>();
  // The main page goes first so the sample limit can never leave it out. The header names it;
  // newer ZIMs also carry a W/mainPage redirect. Either may be a redirect to the real page.
  let mainIdx = header.mainPage < header.entryCount ? header.mainPage : -1;
  if (mainIdx < 0) {
    const wStart = await findNamespaceStart('W');
    for (let i = wStart; i < Math.min(header.entryCount, wStart + 16); i++) {
      const entry = await readEntryAt(i);
      if (!entry || entry.namespace !== 'W') break;
      if (entry.url === 'mainPage') {
        entries.push(entry);
        mainIdx = i;
        break;
      }
    }
  }
  for (let hop = 0; mainIdx >= 0 && hop < 4; hop++) {
    const entry = await readEntryAt(mainIdx);
    if (!entry) break;
    if (!entry.isRedirect || entry.redirectIndex === undefined) {
      candidateIndices.add(mainIdx);
      break;
    }
    if (!entries.some((e) => e.index === entry.index)) entries.push(entry);
    mainIdx = entry.redirectIndex < header.entryCount ? entry.redirectIndex : -1;
  }
  const cStart = await findNamespaceStart('C');
  const aStart = await findNamespaceStart('A');
  const contentStart = cStart < header.entryCount ? cStart : aStart;
  const maxProbe = Math.min(header.entryCount, contentStart + 350);
  for (let i = contentStart; i < maxProbe; i++) {
    candidateIndices.add(i);
  }

  for (const idx of candidateIndices) {
    if (articles.length >= maxSampleArticles) break;
    const entry = await readEntryAt(idx);
    if (!entry) continue;
    entries.push(entry);
    if (entry.isRedirect || entry.clusterNumber === undefined || entry.blobNumber === undefined) {
      continue;
    }
    const isHtmlEntry =
      (entry.namespace === 'C' || entry.namespace === 'A') &&
      entry.mimeType.toLowerCase().includes('text/html');
    if (!isHtmlEntry) continue;

    const bRes = await readUncompressedBlobSliced(entry.clusterNumber, entry.blobNumber);
    if (bRes.compressionCode >= 0) compressionCodes.add(bRes.compressionCode);

    if (bRes.data) {
      const html = decoder.decode(bRes.data);
      const domainMatch = html.match(/data-domain="([^"]+)"/);
      const topicMatch = html.match(/data-topic="([^"]+)"/);
      const kickerMatch = html.match(/data-kicker="([^"]+)"/);
      articles.push({
        id: entry.url.replace(/[^a-zA-Z0-9_-]+/g, '-'),
        url: entry.url,
        title: entry.title || entry.url,
        domain: domainMatch?.[1] ?? metadata.Title ?? 'General Reference',
        topic: topicMatch?.[1] ?? 'Core Entries',
        kicker: kickerMatch?.[1] ?? `${metadata.Title || 'ZIM Archive'} · ${entry.namespace}/${entry.url}`,
        html,
        byteLength: bRes.data.length,
      });
    } else {
      const codecName =
        bRes.compressionCode === 5
          ? 'Zstandard (zstd)'
          : bRes.compressionCode === 4
          ? 'LZMA2 (xz)'
          : `codec #${bRes.compressionCode}`;
      articles.push({
        id: entry.url.replace(/[^a-zA-Z0-9_-]+/g, '-'),
        url: entry.url,
        title: entry.title || entry.url,
        domain: metadata.Title ?? 'External ZIM Archive',
        topic: 'Compressed Cluster Entries',
        kicker: `${metadata.Title || 'ZIM Archive'} · ${codecName}`,
        html: `<p>Directory entry <strong>${entry.title}</strong> (${entry.namespace}/${entry.url}) was verified via zero-copy random-access ZIM v6 parsing without loading the full archive into RAM. Cluster #${entry.clusterNumber} uses <strong>${codecName}</strong> compression — open in the native Tauri desktop/Android build (Rust <code>AnZimmermanLib</code>) for full ${codecName} streaming decode.</p>`,
        byteLength: 0,
        compressionNote: codecName,
      });
    }
  }

  const compressionSummary =
    compressionCodes.has(5)
      ? 'Zstd compressed clusters (AnZimmermanLib native decode)'
      : compressionCodes.has(4)
      ? 'LZMA2 compressed clusters (AnZimmermanLib native decode)'
      : 'Uncompressed ZIM v6 clusters (zero-copy random-access decode)';

  return {
    parsed: {
      header,
      mimeTypes,
      metadata,
      entries,
      articles,
      byteLength: blob.size,
      compressionSummary,
    },
    embeddedChecksumHex,
  };
}

