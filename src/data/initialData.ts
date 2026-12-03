import {
  AnchoredNote,
  CatalogCollection,
  DynDonTopic,
  EnzimePreferences,
  StorageLocation,
  ZimArchive,
  ZimArticle,
} from '../types/enzime';

export const INITIAL_ARCHIVES: ZimArchive[] = [
  {
    id: 'en_med_2026-08.zim',
    title: 'Wikipedia · Medical & First Aid',
    shortLabel: 'Medical',
    filename: 'en_med_2026-08.zim',
    sizeGib: 4.2,
    originalSizeGib: 4.2,
    articleCount: 48120,
    language: 'en',
    statusBadge: 'VERIFIED',
    description:
      'Complete emergency medicine, triage, pharmacology, and field wound care reference with offline diagrams.',
    lastOpenedLabel: 'Last opened 14m ago',
    lastOpenedRank: 1,
    retentionPercent: 100,
    checksumSha256: '8f4c19a2d0b7e411a5c93f0b61e2081f73c2a4d190b7e28a',
  },
  {
    id: 'faa_flying_excerpt_2026.zim',
    title: 'FAA Aviation & Navigation Handbook',
    shortLabel: 'Aviation',
    filename: 'faa_flying_excerpt_2026.zim',
    sizeGib: 1.8,
    originalSizeGib: 5.6,
    articleCount: 1420,
    language: 'en',
    statusBadge: 'VERIFIED',
    description:
      'Principles of flight, instruments, weather theory, and cross-country navigation scoped via Dynamic Archive Download.',
    lastOpenedLabel: 'Last opened yesterday',
    lastOpenedRank: 2,
    retentionPercent: 68,
    checksumSha256: '4a71c3b8e9205d14b3c091a8d2e74410f92b6c318a55d7e2',
  },
  {
    id: 'en_wiki_dyndon_68pct.zim',
    title: 'Wikipedia · Compact Core',
    shortLabel: 'Wiki Core',
    filename: 'en_wiki_dyndon_68pct.zim',
    sizeGib: 8.2,
    originalSizeGib: 12.1,
    articleCount: 194000,
    language: 'en',
    statusBadge: '68% SCALED',
    description:
      'Balanced-coverage edition across science, engineering, agriculture, and water systems.',
    lastOpenedLabel: 'Last opened 3 days ago',
    lastOpenedRank: 3,
    retentionPercent: 68,
    checksumSha256: 'c29e801b44f72198a6d33e109b88c5f12a7e4d90c3b1a8e4',
  },
];

export const INITIAL_ARTICLES: ZimArticle[] = [
  {
    id: 'field-wound-irrigation',
    zimId: 'en_med_2026-08.zim',
    kicker: 'Emergency Medicine · Field Reference',
    title: 'Field wound irrigation & dressing',
    readProgressPercent: 64,
    lastReadLabel: '14m ago',
    blocks: [
      {
        id: 'blk-1',
        type: 'paragraph',
        semanticAnchor: 'sec-1-intro',
        semanticLabel: 'High-volume, low-pressure irrigation',
        content:
          'High-volume, low-pressure irrigation is the single most effective step in reducing bacterial load and preventing infection in acute soft-tissue wounds when sterile clinical facilities are unavailable.',
      },
      {
        id: 'blk-2',
        type: 'heading',
        headingLevel: 2,
        semanticAnchor: 'sec-1-heading',
        semanticLabel: '1. Solution selection & volume',
        content: '1. Solution selection & volume',
      },
      {
        id: 'blk-3',
        type: 'paragraph',
        semanticAnchor: 'sec-1-solution',
        semanticLabel: '18- or 19-gauge catheter tip (5–8 psi)',
        content:
          '{{cite-1}} for initial irrigation of uncomplicated lacerations. Use at least 150–500 mL per centimeter of wound length, {{cite-2}} without driving debris deeper into tissue planes.',
        citations: [
          {
            citeId: 'cite-1',
            text: 'Potable drinking water is clinically equivalent to sterile normal saline',
          },
          {
            citeId: 'cite-2',
            text: 'delivered via an 18- or 19-gauge catheter tip to achieve 5–8 psi',
          },
        ],
      },
      {
        id: 'blk-4',
        type: 'diagram',
        semanticAnchor: 'sec-1-diagram',
        semanticLabel: 'Syringe hydraulic pressure diagram',
        content: 'Hydraulic Irrigation Jet Profile (5–8 PSI Envelope)',
        diagramCaption:
          '60 mL syringe + 18G angiocatheter held 2 cm perpendicular to wound bed yields ~6.2 psi laminar shear.',
      },
      {
        id: 'blk-5',
        type: 'caution',
        semanticAnchor: 'sec-1-caution',
        semanticLabel: 'Clinical caution',
        content:
          '{{cite-3}}; both damage fibroblasts and delay epithelialization.',
        citations: [
          {
            citeId: 'cite-3',
            text: 'Avoid concentrated hydrogen peroxide or full-strength povidone-iodine inside open tissue beds',
          },
        ],
      },
    ],
    synthesis: {
      prompt: 'What can I substitute if I only have boiled stream water and a 60 mL syringe?',
      latencyLabel: '1.8s · 14.2 tok/s',
      responseParts: [
        { text: 'Cooled boiled water meets potable irrigation standards ' },
        { text: '[1]', citeStep: 0, colorToken: 'primary' },
        { text: '. Pair your 60 mL syringe with an 18-gauge tip to maintain 5–8 psi ' },
        { text: '[2]', citeStep: 1, colorToken: 'secondary' },
        { text: ', and avoid peroxide or iodine inside the wound bed ' },
        { text: '[3]', citeStep: 2, colorToken: 'tertiary' },
        { text: '.' },
      ],
      stations: [
        {
          stepIndex: 0,
          citeId: 'cite-1',
          title: 'Potable water equivalence',
          sourceRef: 'en_med §1.1 · Primary line',
          colorToken: 'primary',
          aiNoteText:
            'Cooled boiled stream water (rolling boil >= 1 min) equals potable standard for initial lavage.',
        },
        {
          stepIndex: 1,
          citeId: 'cite-2',
          title: '18G catheter tip & 5–8 psi',
          sourceRef: 'en_med §1.2 · Flow calc',
          colorToken: 'secondary',
          aiNoteText:
            'Cooled boiled water + 60 mL syringe (18G tip) achieves 5–8 psi without peroxide/iodine.',
        },
        {
          stepIndex: 2,
          citeId: 'cite-3',
          title: 'Avoid peroxide / iodine',
          sourceRef: 'Clinical caution · Safety',
          colorToken: 'tertiary',
          aiNoteText:
            'Skip full-strength antiseptics inside open tissue to protect fibroblast proliferation.',
        },
      ],
    },
  },
  {
    id: 'acute-dehydration-ors',
    zimId: 'en_med_2026-08.zim',
    kicker: 'Emergency Medicine · Hydration Protocol',
    title: 'Oral rehydration therapy & field mixing',
    readProgressPercent: 42,
    lastReadLabel: '2h ago',
    blocks: [
      {
        id: 'ors-1',
        type: 'paragraph',
        semanticAnchor: 'ors-intro',
        semanticLabel: 'WHO reduced-osmolarity standard',
        content:
          '{{cite-1}} restores intravascular volume safely across mild to moderate dehydration without intravenous access.',
        citations: [
          {
            citeId: 'cite-1',
            text: 'Sodium-glucose cotransport in the small intestine remains intact during secretory diarrhea',
          },
        ],
      },
      {
        id: 'ors-2',
        type: 'heading',
        headingLevel: 2,
        semanticAnchor: 'ors-ratio',
        semanticLabel: '1. Standardized field ratio',
        content: '1. Standardized field ratio',
      },
      {
        id: 'ors-3',
        type: 'paragraph',
        semanticAnchor: 'ors-mix',
        semanticLabel: '1 liter clean water mixing formula',
        content:
          'Dissolve {{cite-2}} in exactly 1.0 liter of clean drinking water. Stir until completely clear before sipping in 5–10 mL aliquots every few minutes.',
        citations: [
          {
            citeId: 'cite-2',
            text: '6 level teaspoons of sugar (25 g) and 1/2 level teaspoon of salt (2.9 g)',
          },
        ],
      },
      {
        id: 'ors-4',
        type: 'caution',
        semanticAnchor: 'ors-caution',
        semanticLabel: 'Osmotic safety check',
        content:
          '{{cite-3}} — tasting the solution should never exceed the saltiness of tears.',
        citations: [
          {
            citeId: 'cite-3',
            text: 'Excess salt concentration draws fluid back into the gut lumen and worsens hypernatremia',
          },
        ],
      },
    ],
    synthesis: {
      prompt: 'How do I verify the homemade ORS mixture is not overly concentrated?',
      latencyLabel: '1.4s · 15.6 tok/s',
      responseParts: [
        { text: 'Cotransport relies on balanced sodium-glucose ratios ' },
        { text: '[1]', citeStep: 0, colorToken: 'primary' },
        { text: ': use 6 tsp sugar + 0.5 tsp salt per liter ' },
        { text: '[2]', citeStep: 1, colorToken: 'secondary' },
        { text: ' and verify taste is no saltier than tears ' },
        { text: '[3]', citeStep: 2, colorToken: 'tertiary' },
        { text: '.' },
      ],
      stations: [
        {
          stepIndex: 0,
          citeId: 'cite-1',
          title: 'Sodium-glucose cotransport',
          sourceRef: 'en_med §4.1 · Physiology',
          colorToken: 'primary',
          aiNoteText: 'Glucose-coupled sodium absorption pulls water passively across mucosa.',
        },
        {
          stepIndex: 1,
          citeId: 'cite-2',
          title: '6 tsp sugar / 0.5 tsp salt',
          sourceRef: 'en_med §4.2 · Mixing',
          colorToken: 'secondary',
          aiNoteText: 'Measure level spoons per 1.0 L clean water; discard after 24h unrefrigerated.',
        },
        {
          stepIndex: 2,
          citeId: 'cite-3',
          title: 'Tears-saltiness threshold',
          sourceRef: 'Osmotic caution · Safety',
          colorToken: 'tertiary',
          aiNoteText: 'Over-salted solution causes osmotic fluid loss; dilute immediately if harsh.',
        },
      ],
    },
  },
  {
    id: 'pitot-static-icing',
    zimId: 'faa_flying_excerpt_2026.zim',
    kicker: 'FAA-H-8083-25C · Flight Instruments',
    title: 'Pitot-static blockages & instrument interpretation',
    readProgressPercent: 80,
    lastReadLabel: 'Yesterday',
    blocks: [
      {
        id: 'faa-1',
        type: 'paragraph',
        semanticAnchor: 'faa-intro',
        semanticLabel: 'Airspeed indicator pressure differential',
        content:
          '{{cite-1}} by comparing ram air pressure from the pitot tube against ambient static pressure from the static port.',
        citations: [
          {
            citeId: 'cite-1',
            text: 'The airspeed indicator measures dynamic pressure (ram minus static)',
          },
        ],
      },
      {
        id: 'faa-2',
        type: 'heading',
        headingLevel: 2,
        semanticAnchor: 'faa-icing',
        semanticLabel: '1. Ram & drain hole obstruction',
        content: '1. Ram & drain hole obstruction',
      },
      {
        id: 'faa-3',
        type: 'paragraph',
        semanticAnchor: 'faa-behavior',
        semanticLabel: 'Blocked pitot tube altimeter behavior',
        content:
          'If both the pitot inlet and drain hole freeze shut, trapped pressure causes {{cite-2}} while descending yields an erroneously low airspeed reading.',
        citations: [
          {
            citeId: 'cite-2',
            text: 'the airspeed indicator to act like an altimeter — reading higher as the aircraft climbs',
          },
        ],
      },
      {
        id: 'faa-4',
        type: 'caution',
        semanticAnchor: 'faa-caution',
        semanticLabel: 'Alternate static source error',
        content:
          '{{cite-3}} due to lower cabin pressure inside unpressurized aircraft.',
        citations: [
          {
            citeId: 'cite-3',
            text: 'Opening the alternate static valve causes the altimeter to read slightly higher and VSI to show a momentary climb',
          },
        ],
      },
    ],
    synthesis: {
      prompt: 'Why does indicated airspeed rise during a climb when the pitot tube is iced shut?',
      latencyLabel: '1.2s · 16.0 tok/s',
      responseParts: [
        { text: 'Airspeed compares ram and static pressure ' },
        { text: '[1]', citeStep: 0, colorToken: 'primary' },
        { text: '; with trapped ram air, falling ambient static pressure makes ASI climb like an altimeter ' },
        { text: '[2]', citeStep: 1, colorToken: 'secondary' },
        { text: '. If switching to alternate static, expect slight positive altimeter bias ' },
        { text: '[3]', citeStep: 2, colorToken: 'tertiary' },
        { text: '.' },
      ],
      stations: [
        {
          stepIndex: 0,
          citeId: 'cite-1',
          title: 'Dynamic pressure differential',
          sourceRef: 'FAA §8.2 · Pitot-Static',
          colorToken: 'primary',
          aiNoteText: 'ASI = Total (ram) pressure minus Static pressure.',
        },
        {
          stepIndex: 1,
          citeId: 'cite-2',
          title: 'Trapped ram pressure climb bias',
          sourceRef: 'FAA §8.3 · Icing failure',
          colorToken: 'secondary',
          aiNoteText: 'Trapped ram + dropping static = artificially rising indicated airspeed in climb.',
        },
        {
          stepIndex: 2,
          citeId: 'cite-3',
          title: 'Alternate static cabin suction',
          sourceRef: 'FAA §8.4 · Alternate valve',
          colorToken: 'tertiary',
          aiNoteText: 'Venturi effect lowers cabin pressure slightly; altimeter reads higher.',
        },
      ],
    },
  },
  {
    id: 'biosand-water-filtration',
    zimId: 'en_wiki_dyndon_68pct.zim',
    kicker: 'Appropriate Technology · Water Systems',
    title: 'Slow sand & biosand water filtration',
    readProgressPercent: 52,
    lastReadLabel: '3 days ago',
    blocks: [
      {
        id: 'bio-1',
        type: 'paragraph',
        semanticAnchor: 'bio-intro',
        semanticLabel: 'Schmutzdecke biological layer',
        content:
          'Unlike mechanical cartridge filters, {{cite-1}} — a living biofilm of protozoa, bacteria, and algae in the top 2 cm of fine sand.',
        citations: [
          {
            citeId: 'cite-1',
            text: 'a biosand filter relies primarily on the schmutzdecke biological layer to consume pathogens',
          },
        ],
      },
      {
        id: 'bio-2',
        type: 'heading',
        headingLevel: 2,
        semanticAnchor: 'bio-layers',
        semanticLabel: '1. Standing water depth & media grading',
        content: '1. Standing water depth & media grading',
      },
      {
        id: 'bio-3',
        type: 'paragraph',
        semanticAnchor: 'bio-depth',
        semanticLabel: '5 cm standing water rule',
        content:
          'Maintain {{cite-2}} above the sand surface during pause periods so dissolved oxygen diffuses downward to keep aerobic microbes alive.',
        citations: [
          {
            citeId: 'bio-2',
            text: 'a standing water depth of exactly 4 to 5 cm above the sand bed',
          },
        ],
      },
      {
        id: 'bio-4',
        type: 'caution',
        semanticAnchor: 'bio-caution',
        semanticLabel: 'Post-filtration disinfection',
        content:
          '{{cite-3}} — always follow filtration with solar disinfection (SODIS), boiling, or free chlorine when viral loads are suspected.',
        citations: [
          {
            citeId: 'cite-3',
            text: 'Biosand beds remove 90–99% of bacteria and protozoa but achieve lower log-reduction for enteric viruses',
          },
        ],
      },
    ],
    synthesis: {
      prompt: 'How deep should standing water remain over the sand bed between pours?',
      latencyLabel: '1.5s · 14.9 tok/s',
      responseParts: [
        { text: 'The active pathogen-consuming schmutzdecke ' },
        { text: '[1]', citeStep: 0, colorToken: 'primary' },
        { text: ' requires 4–5 cm of standing water for oxygen diffusion ' },
        { text: '[2]', citeStep: 1, colorToken: 'secondary' },
        { text: ', plus secondary viral disinfection ' },
        { text: '[3]', citeStep: 2, colorToken: 'tertiary' },
        { text: '.' },
      ],
      stations: [
        {
          stepIndex: 0,
          citeId: 'cite-1',
          title: 'Schmutzdecke biological layer',
          sourceRef: 'Wiki Core · Water §2.1',
          colorToken: 'primary',
          aiNoteText: 'Takes 2–3 weeks of intermittent dosing to mature fully.',
        },
        {
          stepIndex: 1,
          citeId: 'cite-2',
          title: '4–5 cm standing water depth',
          sourceRef: 'Wiki Core · Water §2.3',
          colorToken: 'secondary',
          aiNoteText: 'Too deep starves O2; dry top kills the biofilm.',
        },
        {
          stepIndex: 2,
          citeId: 'cite-3',
          title: 'Viral disinfection pairing',
          sourceRef: 'Water safety caution',
          colorToken: 'tertiary',
          aiNoteText: 'Pair effluent with chlorine or boiling for complete viral clearance.',
        },
      ],
    },
  },
];

export const INITIAL_NOTES: AnchoredNote[] = [
  {
    id: 'note-initial-1',
    zimId: 'en_med_2026-08.zim',
    articleId: 'field-wound-irrigation',
    articleTitle: 'Field wound irrigation & dressing',
    semanticAnchor: 'sec-1-solution',
    semanticLabel: '18- or 19-gauge catheter tip',
    badges: ['Sketch', 'Voice 0:18'],
    kind: 'type',
    htmlContent:
      'Field kit note: 60 mL syringe + 18G IV catheter = ~6 psi; keep tip 2 cm from wound bed.',
    voiceDuration: '0:18',
    updatedAt: '14m ago',
  },
  {
    id: 'note-initial-2',
    zimId: 'faa_flying_excerpt_2026.zim',
    articleId: 'pitot-static-icing',
    articleTitle: 'Pitot-static blockages & instrument interpretation',
    semanticAnchor: 'faa-behavior',
    semanticLabel: 'Blocked pitot tube altimeter behavior',
    badges: ['Text'],
    kind: 'type',
    htmlContent:
      'Checklist drill: if ASI climbs unexpectedly during pitch-up in visible moisture, enable pitot heat immediately.',
    updatedAt: 'Yesterday',
  },
  {
    id: 'note-initial-3',
    zimId: 'en_wiki_dyndon_68pct.zim',
    articleId: 'biosand-water-filtration',
    articleTitle: 'Slow sand & biosand water filtration',
    semanticAnchor: 'bio-depth',
    semanticLabel: '5 cm standing water rule',
    badges: ['Text'],
    kind: 'type',
    htmlContent:
      'Diffuser plate prevents pour turbulence from disturbing top 2 cm biofilm.',
    updatedAt: '3 days ago',
  },
];

export const INITIAL_DYNDON_TOPICS: DynDonTopic[] = [
  {
    id: 'principles-of-flight',
    zimId: 'faa_flying_excerpt_2026.zim',
    name: 'Principles of Flight',
    gib: 1.2,
    checked: true,
  },
  {
    id: 'flight-controls',
    zimId: 'faa_flying_excerpt_2026.zim',
    name: 'Flight Controls & Instruments',
    gib: 1.6,
    checked: true,
  },
  {
    id: 'weather-theory',
    zimId: 'faa_flying_excerpt_2026.zim',
    name: 'Weather Theory',
    gib: 1.9,
    checked: true,
  },
  {
    id: 'cross-country-nav',
    zimId: 'faa_flying_excerpt_2026.zim',
    name: 'Cross-Country Navigation',
    gib: 1.3,
    checked: true,
  },
  {
    id: 'historical-airframes',
    zimId: 'faa_flying_excerpt_2026.zim',
    name: 'Historical Airframes Archive',
    gib: 5.6,
    checked: false,
  },
];

export const INITIAL_STORAGE_LOCATIONS: StorageLocation[] = [
  {
    id: 'loc-ssd',
    name: 'Internal NVMe Storage',
    mountPath: '/var/lib/enzime/archives',
    kind: 'Internal SSD',
    totalGib: 32.0,
    usedGib: 14.2,
    isActive: true,
  },
  {
    id: 'loc-sd',
    name: 'Field Pack microSD',
    mountPath: '/mnt/sdcard/enzime_zim',
    kind: 'microSD Card',
    totalGib: 64.0,
    usedGib: 18.4,
    isActive: false,
  },
  {
    id: 'loc-usb',
    name: 'Expedition Vault USB-C',
    mountPath: '/media/expedition/zims',
    kind: 'USB-C Archive Drive',
    totalGib: 128.0,
    usedGib: 46.0,
    isActive: false,
  },
];

export const CATALOG_COLLECTIONS: CatalogCollection[] = [
  {
    id: 'cat-es-med',
    filename: 'es_med_2026-08.zim',
    title: 'Wikipedia · Medicina y Primeros Auxilios (ES)',
    language: 'es',
    sizeGib: 3.4,
    articleCount: 36400,
    description:
      'Referencia médica completa en español con guías de triaje, farmacología y atención de trauma sin conexión.',
  },
  {
    id: 'cat-ifixit',
    filename: 'ifixit_field_repair_2026.zim',
    title: 'iFixit · Field Hardware & Solar Repair Manuals',
    language: 'en',
    sizeGib: 2.1,
    articleCount: 18950,
    description:
      'Step-by-step teardown, inverter, battery pack, and radio transceiver repair guides with exploded diagrams.',
  },
  {
    id: 'cat-gutenberg',
    filename: 'gutenberg_essentials_en_2026.zim',
    title: 'Project Gutenberg · Essential Engineering & Classics',
    language: 'en',
    sizeGib: 1.6,
    articleCount: 12400,
    description:
      'Foundational mechanical engineering, botany, surveying, and public-domain literature indexed for offline search.',
  },
  {
    id: 'cat-appropedia',
    filename: 'appropedia_resilience_2026.zim',
    title: 'Appropedia · Off-Grid Sanitation, Solar & Permaculture',
    language: 'en',
    sizeGib: 0.9,
    articleCount: 6820,
    description:
      'Community-verified blueprints for rainwater harvesting, micro-hydro, composting, and emergency shelter.',
  },
];

export const INITIAL_PREFERENCES: EnzimePreferences = {
  deviceBudgetGib: 16.0,
  totalDriveGib: 32.0,
  readerFontSizePx: 17,
  readerMeasure: 'standard',
  localAiModel: 'EnZIME-Llama-3.2-3B-Q4_K_M',
  localAiEnabled: true,
  diagramZoomPercent: 115,
  mediaDetailPolicy: 'diagrams-compress-photos',
  autoVerifyChecksums: true,
};
