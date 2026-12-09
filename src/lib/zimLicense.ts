/**
 * ZIM License Provenance, Derivative Compatibility Resolver & De Novo License Picker.
 *
 * Ensures EnZIME inspects `M/License` / `M/Rights` metadata on edited, repacked, stitched,
 * or excerpted ZIM archives, computes a legally compatible derivative license (enforcing
 * Share-Alike propagation and flagging incompatible combinations), and prompts users to
 * declare an explicit redistribution license for de novo ZIM archives.
 */

export type ZimLicenseId =
  | 'CC-BY-SA-4.0'
  | 'CC-BY-4.0'
  | 'CC0-1.0'
  | 'CC-BY-NC-SA-4.0'
  | 'PROPRIETARY'
  | 'CUSTOM';

export interface ZimLicenseOption {
  id: ZimLicenseId;
  spdx: string;
  label: string;
  shortLabel: string;
  redistributionNote: string;
  shareAlike: boolean;
  nonCommercial: boolean;
  url: string;
}

export const DE_NOVO_LICENSE_OPTIONS: ZimLicenseOption[] = [
  {
    id: 'CC-BY-SA-4.0',
    spdx: 'CC-BY-SA-4.0',
    label: 'Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)',
    shortLabel: 'CC BY-SA 4.0',
    redistributionNote:
      'Allows redistribution and adaptation (compatible with Wikipedia/Wikimedia) if derivatives credit you and share under the same license.',
    shareAlike: true,
    nonCommercial: false,
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    id: 'CC-BY-4.0',
    spdx: 'CC-BY-4.0',
    label: 'Creative Commons Attribution 4.0 (CC BY 4.0)',
    shortLabel: 'CC BY 4.0',
    redistributionNote:
      'Allows broad offline redistribution and adaptation with attribution to the author.',
    shareAlike: false,
    nonCommercial: false,
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    id: 'CC0-1.0',
    spdx: 'CC0-1.0',
    label: 'CC0 1.0 Public Domain Dedication',
    shortLabel: 'CC0 Public Domain',
    redistributionNote:
      'Waives copyright to the fullest extent permitted by law for unrestricted redistribution.',
    shareAlike: false,
    nonCommercial: false,
    url: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  {
    id: 'CC-BY-NC-SA-4.0',
    spdx: 'CC-BY-NC-SA-4.0',
    label: 'Creative Commons Attribution-NonCommercial-ShareAlike 4.0',
    shortLabel: 'CC BY-NC-SA 4.0',
    redistributionNote:
      'Permits non-commercial redistribution & adaptation under the same license; incompatible with commercial CC BY-SA pools.',
    shareAlike: true,
    nonCommercial: true,
    url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  },
  {
    id: 'PROPRIETARY',
    spdx: 'LicenseRef-Proprietary-All-Rights-Reserved',
    label: 'Proprietary — All Rights Reserved (Private / Restricted Redistribution)',
    shortLabel: 'All Rights Reserved',
    redistributionNote:
      'Retains all rights for private team manuals, internal SOPs, or paid field publications.',
    shareAlike: false,
    nonCommercial: false,
    url: '',
  },
];

export interface DetectedSourceLicense {
  zimId: string;
  title: string;
  rawLicense: string;
  normalized: ZimLicenseId;
  attribution: string;
}

export interface DerivativeLicenseResolution {
  sourceLicenses: DetectedSourceLicense[];
  resolvedId: ZimLicenseId;
  resolvedSpdx: string;
  resolvedLabel: string;
  attributionChain: string;
  compatible: boolean;
  warning?: string;
  explanation: string;
}

export function normalizeLicenseString(raw: string | undefined, hintText = ''): ZimLicenseId {
  const combined = `${raw ?? ''} ${hintText}`.toLowerCase();
  if (combined.includes('by-nc-sa') || combined.includes('noncommercial-sharealike')) {
    return 'CC-BY-NC-SA-4.0';
  }
  if (
    combined.includes('by-sa') ||
    combined.includes('sharealike') ||
    combined.includes('wikipedia') ||
    combined.includes('wikimedia') ||
    combined.includes('wikimed') ||
    combined.includes('wiktionary') ||
    combined.includes('wikivoyage')
  ) {
    return 'CC-BY-SA-4.0';
  }
  if (combined.includes('cc0') || combined.includes('public domain') || combined.includes('gutenberg')) {
    return 'CC0-1.0';
  }
  if (combined.includes('cc-by') || combined.includes('cc by') || combined.includes('attribution')) {
    return 'CC-BY-4.0';
  }
  if (combined.includes('all rights reserved') || combined.includes('proprietary')) {
    return 'PROPRIETARY';
  }
  return 'CC-BY-SA-4.0';
}

export function getLicenseOption(id: ZimLicenseId): ZimLicenseOption {
  return (
    DE_NOVO_LICENSE_OPTIONS.find((opt) => opt.id === id) ??
    DE_NOVO_LICENSE_OPTIONS[0]
  );
}

/**
 * Inspects one or more source ZIM archives and computes the legally compatible
 * derivative license + attribution chain to write into `M/License` and `M/Attribution`.
 */
export function resolveDerivativeLicense(
  sources: Array<{
    id: string;
    title: string;
    filename?: string;
    publisher?: string;
    license?: string;
  }>
): DerivativeLicenseResolution {
  if (sources.length === 0) {
    const def = getLicenseOption('CC-BY-SA-4.0');
    return {
      sourceLicenses: [],
      resolvedId: def.id,
      resolvedSpdx: def.spdx,
      resolvedLabel: def.label,
      attributionChain: '',
      compatible: true,
      explanation: 'No source archive selected; select a de novo redistribution license before exporting.',
    };
  }

  const detected: DetectedSourceLicense[] = sources.map((src) => {
    const normalized = normalizeLicenseString(
      src.license,
      `${src.title} ${src.filename ?? ''} ${src.publisher ?? ''}`
    );
    const opt = getLicenseOption(normalized);
    return {
      zimId: src.id,
      title: src.title,
      rawLicense: src.license || opt.shortLabel,
      normalized,
      attribution: `${src.title}${src.publisher ? ` (${src.publisher})` : ''} [${opt.shortLabel}]`,
    };
  });

  const ids = new Set(detected.map((d) => d.normalized));
  const attributionChain = `Derived from: ${detected.map((d) => d.attribution).join('; ')}`;

  // Detect incompatible combinations:
  // 1. Proprietary mixed with Share-Alike (CC-BY-SA or CC-BY-NC-SA)
  if (ids.has('PROPRIETARY') && (ids.has('CC-BY-SA-4.0') || ids.has('CC-BY-NC-SA-4.0'))) {
    const sa = getLicenseOption(ids.has('CC-BY-NC-SA-4.0') ? 'CC-BY-NC-SA-4.0' : 'CC-BY-SA-4.0');
    return {
      sourceLicenses: detected,
      resolvedId: sa.id,
      resolvedSpdx: sa.spdx,
      resolvedLabel: sa.label,
      attributionChain,
      compatible: false,
      warning:
        'License conflict: combining All-Rights-Reserved material with a Share-Alike source cannot be redistributed under Proprietary terms. Keep them as separate ZIM files or release the combined derivative under the Share-Alike license.',
      explanation: `Share-Alike propagation requires ${sa.shortLabel} if combined; separate archives recommended.`,
    };
  }

  // 2. CC-BY-SA-4.0 mixed with CC-BY-NC-SA-4.0 (one-way / non-commercial conflict)
  if (ids.has('CC-BY-SA-4.0') && ids.has('CC-BY-NC-SA-4.0')) {
    const nc = getLicenseOption('CC-BY-NC-SA-4.0');
    return {
      sourceLicenses: detected,
      resolvedId: nc.id,
      resolvedSpdx: nc.spdx,
      resolvedLabel: nc.label,
      attributionChain,
      compatible: false,
      warning:
        'License conflict: CC BY-SA 4.0 and CC BY-NC-SA 4.0 have mutually incompatible Share-Alike clauses for redistribution. Keep these books separate or restrict use to personal offline reference.',
      explanation: 'Incompatible Share-Alike clauses detected across selected source archives.',
    };
  }

  // 3. Compatible resolution hierarchy (strictest copyleft/attribution wins)
  let resolvedId: ZimLicenseId = 'CC0-1.0';
  let explanation = 'All source archives are Public Domain (CC0 1.0).';

  if (ids.has('CC-BY-NC-SA-4.0')) {
    resolvedId = 'CC-BY-NC-SA-4.0';
    explanation = 'Propagated CC BY-NC-SA 4.0 Share-Alike license & attribution from source archive.';
  } else if (ids.has('CC-BY-SA-4.0')) {
    resolvedId = 'CC-BY-SA-4.0';
    explanation =
      'Propagated CC BY-SA 4.0 Share-Alike license & full source attribution to derivative M/License metadata.';
  } else if (ids.has('PROPRIETARY')) {
    resolvedId = 'PROPRIETARY';
    explanation = 'Preserved Proprietary — All Rights Reserved notice from source archive.';
  } else if (ids.has('CC-BY-4.0')) {
    resolvedId = 'CC-BY-4.0';
    explanation = 'Preserved CC BY 4.0 attribution requirement in derivative M/License metadata.';
  }

  const opt = getLicenseOption(resolvedId);
  return {
    sourceLicenses: detected,
    resolvedId: opt.id,
    resolvedSpdx: opt.spdx,
    resolvedLabel: opt.label,
    attributionChain,
    compatible: true,
    explanation,
  };
}
