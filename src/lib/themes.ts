import {
  EnzimeThemeDefinition,
  ThemeColors,
  ThemeGeometry,
  ThemeMaterialId,
  ThemeTypography,
} from '../types/enzime';

export interface FontChoice {
  id: string;
  label: string;
  cssValue: string;
  category: 'sans' | 'serif' | 'display' | 'mono';
}

export const THEME_FONT_CHOICES: FontChoice[] = [
  { id: 'plus-jakarta', label: 'Plus Jakarta Sans', cssValue: '"Plus Jakarta Sans", sans-serif', category: 'sans' },
  { id: 'bricolage', label: 'Bricolage Grotesque', cssValue: '"Bricolage Grotesque", sans-serif', category: 'display' },
  { id: 'space-grotesk', label: 'Space Grotesk', cssValue: '"Space Grotesk", sans-serif', category: 'display' },
  { id: 'playfair', label: 'Playfair Display', cssValue: '"Playfair Display", Georgia, serif', category: 'serif' },
  { id: 'cinzel', label: 'Cinzel', cssValue: '"Cinzel", Georgia, serif', category: 'display' },
  { id: 'lora', label: 'Lora Editorial', cssValue: '"Lora", Georgia, serif', category: 'serif' },
  { id: 'crimson-pro', label: 'Crimson Pro', cssValue: '"Crimson Pro", Georgia, serif', category: 'serif' },
  { id: 'jetbrains-mono', label: 'JetBrains Mono', cssValue: '"JetBrains Mono", monospace', category: 'mono' },
];

export const MATERIAL_OPTIONS: Array<{
  id: ThemeMaterialId;
  label: string;
  summary: string;
}> = [
  { id: 'clean', label: 'Clean Flat', summary: 'Crisp hairline surfaces with zero clutter' },
  { id: 'parchment', label: 'Parchment Grain', summary: 'Warm organic paper fiber texture & ink rules' },
  { id: 'skeuomorphic', label: 'Skeuomorphic Bevel', summary: 'Tactile stitched bevels, embossed buttons & inset wells' },
  { id: 'neumorphic', label: 'Soft Neumorphic', summary: 'Sculpted extruded soft-UI shadows & pressed inputs' },
  { id: 'brutalist', label: 'Neo-Brutalist', summary: 'Sharp 0px corners, thick ink borders & hard offset shadows' },
  { id: 'glassmorphic', label: 'Frosted Glassmorphic', summary: 'Translucent frosted panels over deep ambient aurora' },
  { id: 'acrylic', label: 'Fluent Acrylic', summary: 'Layered translucent acrylic glass with subtle noise grain' },
  { id: 'kinetic', label: 'Kinetic Dynamic', summary: 'Energetic spring hover motion & luminous accent sweeps' },
];

export const BUILTIN_THEMES: EnzimeThemeDefinition[] = [
  /* ── Field set: calm default plus five characterful companions ──── */
  {
    id: 'daybreak',
    name: 'Daybreak',
    author: 'EnZIME Studio',
    description: 'Calm slate surfaces with one clear teal for actions. Quiet enough to read under stress.',
    category: 'reading',
    polarity: 'dark',
    material: 'clean',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#0F1418',
      surfaceLowest: '#0A0E11',
      surfaceLow: '#1A2228',
      surface: '#222D35',
      surfaceHigh: '#2B3842',
      text: '#EEF3F5',
      textMuted: '#A3B3BB',
      primary: '#5EE6D0',
      onPrimary: '#04241C',
      secondary: '#7AA8FF',
      tertiary: '#FFC47C',
      outline: '#7D8E98',
      outlineVariant: '#33424D',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 14,
      borderWidthPx: 1,
      shadowStrength: 16,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'tactical',
    name: 'Tactical',
    author: 'EnZIME Studio',
    description: 'Night-vision green on black with amber markers, monospaced type and scanlines, like a field display.',
    category: 'design',
    polarity: 'dark',
    material: 'acrylic',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#050A06',
      surfaceLowest: '#020503',
      surfaceLow: '#0B160D',
      surface: '#102014',
      surfaceHigh: '#172C1C',
      text: '#B6FFC2',
      textMuted: '#7FCF8E',
      primary: '#39FF6A',
      onPrimary: '#021205',
      secondary: '#FFB000',
      tertiary: '#FF4D3D',
      outline: '#4F9A5E',
      outlineVariant: '#1F4A2A',
    },
    typography: {
      displayFont: '"JetBrains Mono", monospace',
      bodyFont: '"JetBrains Mono", monospace',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 2,
      borderWidthPx: 1,
      shadowStrength: 10,
      blurPx: 16,
      textureOpacity: 0,
    },
  },
  {
    id: 'architect',
    name: 'Architect',
    author: 'EnZIME Studio',
    description: 'Blueprint navy with drafting-grid paper, square corners and ruled outlines.',
    category: 'design',
    polarity: 'dark',
    material: 'clean',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#0D2B52',
      surfaceLowest: '#0A2242',
      surfaceLow: '#123560',
      surface: '#183F70',
      surfaceHigh: '#1F4A80',
      text: '#EAF2FF',
      textMuted: '#A9C2E8',
      primary: '#FFC857',
      onPrimary: '#2A1A00',
      secondary: '#EAF2FF',
      tertiary: '#FF8A70',
      outline: '#7FA6DC',
      outlineVariant: '#2C548A',
    },
    typography: {
      displayFont: '"Space Grotesk", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 0,
      borderWidthPx: 2,
      shadowStrength: 0,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'starched',
    name: 'Starched Collar',
    author: 'EnZIME Studio',
    description: 'Formal navy and ivory with serif headings and thin rules. Dressed for the office.',
    category: 'reading',
    polarity: 'dark',
    material: 'clean',
    motion: 'reduced',
    isBuiltIn: true,
    colors: {
      background: '#0E1A2B',
      surfaceLowest: '#0A1320',
      surfaceLow: '#16263C',
      surface: '#1D3049',
      surfaceHigh: '#253B57',
      text: '#F3EEE3',
      textMuted: '#B8B2A4',
      primary: '#C9B37E',
      onPrimary: '#1A1405',
      secondary: '#F3EEE3',
      tertiary: '#E08A98',
      outline: '#8591A6',
      outlineVariant: '#3A4A62',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 4,
      borderWidthPx: 1,
      shadowStrength: 6,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'terra',
    name: 'Terra',
    author: 'EnZIME Studio',
    description: 'Warm clay, bark and leaf colours on paper grain, like a well-used field guide.',
    category: 'reading',
    polarity: 'dark',
    material: 'parchment',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#1C1611',
      surfaceLowest: '#130F0B',
      surfaceLow: '#2A211A',
      surface: '#342A21',
      surfaceHigh: '#40342A',
      text: '#F6EBDD',
      textMuted: '#C7B49E',
      primary: '#E8894A',
      onPrimary: '#2A1203',
      secondary: '#A8C66C',
      tertiary: '#E06A5A',
      outline: '#9A866F',
      outlineVariant: '#4A3B2E',
    },
    typography: {
      displayFont: '"Bricolage Grotesque", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 14,
      borderWidthPx: 1,
      shadowStrength: 18,
      blurPx: 0,
      textureOpacity: 18,
    },
  },
  {
    id: 'candy',
    name: 'Candy',
    author: 'EnZIME Studio',
    description: 'Glossy jewel colours on frosted glass, with gold for the main action.',
    category: 'design',
    polarity: 'dark',
    material: 'glassmorphic',
    motion: 'kinetic',
    isBuiltIn: true,
    colors: {
      background: '#1A0E45',
      surfaceLowest: '#120A2A',
      surfaceLow: '#2A1A66',
      surface: '#34217A',
      surfaceHigh: '#40298F',
      text: '#FFF8EC',
      textMuted: '#E2D9FF',
      primary: '#FFC933',
      onPrimary: '#3A1D00',
      secondary: '#FF5FA2',
      tertiary: '#2EE6A8',
      outline: '#A79AE0',
      outlineVariant: '#4A3A9A',
    },
    typography: {
      displayFont: '"Bricolage Grotesque", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 20,
      borderWidthPx: 1,
      shadowStrength: 40,
      blurPx: 18,
      textureOpacity: 0,
    },
  },
  /* ── Core & Reading ─────────────────────────────────────────────── */
  {
    id: 'midnight',
    name: 'Midnight Vault',
    author: 'EnZIME Studio',
    description: 'Low-glare obsidian navy surfaces with crisp cyan-teal accents built for long reading sessions.',
    category: 'reading',
    polarity: 'dark',
    material: 'clean',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#0E1220',
      surfaceLowest: '#090B13',
      surfaceLow: '#171C2C',
      surface: '#1E2438',
      surfaceHigh: '#252B42',
      text: '#F4F6FF',
      textMuted: '#B7BDD4',
      primary: '#5EFDF0',
      onPrimary: '#003733',
      secondary: '#BCC3FF',
      tertiary: '#FFC47C',
      outline: '#858CA8',
      outlineVariant: '#28304D',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 10,
      borderWidthPx: 1,
      shadowStrength: 20,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'daylight',
    name: 'Daylight Crisp',
    author: 'EnZIME Studio',
    description: 'High-legibility bright daylight surfaces with deep slate ink and calm emerald-teal accents.',
    category: 'reading',
    polarity: 'light',
    material: 'clean',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#F8FAFC',
      surfaceLowest: '#FFFFFF',
      surfaceLow: '#F1F5F9',
      surface: '#E8EEF5',
      surfaceHigh: '#DCE4EE',
      text: '#0F172A',
      textMuted: '#334155',
      primary: '#0F766E',
      onPrimary: '#FFFFFF',
      secondary: '#3730A3',
      tertiary: '#B45309',
      outline: '#64748B',
      outlineVariant: '#CBD5E1',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 10,
      borderWidthPx: 1,
      shadowStrength: 12,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'parchment',
    name: 'Archival Parchment',
    author: 'EnZIME Studio',
    description: 'Warm hand-pressed vellum texture, espresso calligraphy ink, rubric crimson & antique brass accents.',
    category: 'reading',
    polarity: 'light',
    material: 'parchment',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#F3E8D2',
      surfaceLowest: '#FAF3E3',
      surfaceLow: '#EDE0C4',
      surface: '#E5D4B3',
      surfaceHigh: '#DAC59D',
      text: '#261C12',
      textMuted: '#584735',
      primary: '#8C2D19',
      onPrimary: '#FFF8EC',
      secondary: '#2B4C59',
      tertiary: '#9A6300',
      outline: '#7A6751',
      outlineVariant: '#C7B28E',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Crimson Pro", Georgia, serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 6,
      borderWidthPx: 1,
      shadowStrength: 18,
      blurPx: 0,
      textureOpacity: 55,
    },
  },
  {
    id: 'night_red',
    name: 'Night Vision Red',
    author: 'EnZIME Studio',
    description: 'Low-lux cockpit & astronomy red spectrum designed to protect dark-adapted vision at night.',
    category: 'reading',
    polarity: 'dark',
    material: 'clean',
    motion: 'reduced',
    isBuiltIn: true,
    colors: {
      background: '#0B0607',
      surfaceLowest: '#060304',
      surfaceLow: '#14090B',
      surface: '#1D0D10',
      surfaceHigh: '#261216',
      text: '#FFE5E5',
      textMuted: '#D9A3A8',
      primary: '#FF6B6B',
      onPrimary: '#2A0505',
      secondary: '#FFB3B8',
      tertiary: '#FF9E64',
      outline: '#9E686F',
      outlineVariant: '#3D1D23',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 8,
      borderWidthPx: 1,
      shadowStrength: 10,
      blurPx: 0,
      textureOpacity: 0,
    },
  },

  /* ── Design Movements & Material Systems ────────────────────────── */
  {
    id: 'skeuomorphic',
    name: 'Tactile Skeuomorphic',
    author: 'EnZIME Studio',
    description: 'Physical leather-bound field manual aesthetic with beveled brass buttons, stitched seams & recessed wells.',
    category: 'design',
    polarity: 'light',
    material: 'skeuomorphic',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#DCD5C9',
      surfaceLowest: '#F3EFE7',
      surfaceLow: '#E8E2D7',
      surface: '#DDD6C8',
      surfaceHigh: '#CFC6B6',
      text: '#231F1A',
      textMuted: '#534A3F',
      primary: '#1E5B70',
      onPrimary: '#FFFFFF',
      secondary: '#6D4C2F',
      tertiary: '#9E4B18',
      outline: '#73685B',
      outlineVariant: '#B7AC9A',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 10,
      borderWidthPx: 1,
      shadowStrength: 45,
      blurPx: 0,
      textureOpacity: 30,
    },
  },
  {
    id: 'neumorphic',
    name: 'Soft Neumorphic',
    author: 'EnZIME Studio',
    description: 'Sculpted monochromatic studio clay with dual soft outer highlights, extruded buttons & carved inputs.',
    category: 'design',
    polarity: 'light',
    material: 'neumorphic',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#E3E8F0',
      surfaceLowest: '#DCE2EC',
      surfaceLow: '#E3E8F0',
      surface: '#E3E8F0',
      surfaceHigh: '#ECF0F6',
      text: '#1E293B',
      textMuted: '#475569',
      primary: '#2563EB',
      onPrimary: '#FFFFFF',
      secondary: '#4F46E5',
      tertiary: '#C2410C',
      outline: '#64748B',
      outlineVariant: '#CBD5E1',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 18,
      borderWidthPx: 0,
      shadowStrength: 65,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'kinetic',
    name: 'Kinetic Editorial',
    author: 'EnZIME Studio',
    description: 'High-contrast energetic typography with responsive spring hover physics and directional luminous sweeps.',
    category: 'design',
    polarity: 'dark',
    material: 'kinetic',
    motion: 'kinetic',
    isBuiltIn: true,
    colors: {
      background: '#09090B',
      surfaceLowest: '#050507',
      surfaceLow: '#111116',
      surface: '#181820',
      surfaceHigh: '#22222E',
      text: '#FAFAFA',
      textMuted: '#B4B4C2',
      primary: '#FF4D00',
      onPrimary: '#FFFFFF',
      secondary: '#38BDF8',
      tertiary: '#FACC15',
      outline: '#848499',
      outlineVariant: '#2B2B3A',
    },
    typography: {
      displayFont: '"Bricolage Grotesque", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 8,
      borderWidthPx: 1,
      shadowStrength: 32,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'brutalist',
    name: 'Neo-Brutalist',
    author: 'EnZIME Studio',
    description: 'Raw newsprint canvas, zero-radius architectural blocks, bold 2px ink borders & crisp hard-offset shadows.',
    category: 'design',
    polarity: 'light',
    material: 'brutalist',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#F4F1EA',
      surfaceLowest: '#FFFFFF',
      surfaceLow: '#FFFFFF',
      surface: '#EFECE3',
      surfaceHigh: '#FFDE59',
      text: '#0A0A0A',
      textMuted: '#2B2B2B',
      primary: '#E63900',
      onPrimary: '#FFFFFF',
      secondary: '#0047FF',
      tertiary: '#B45309',
      outline: '#171717',
      outlineVariant: '#0A0A0A',
    },
    typography: {
      displayFont: '"Space Grotesk", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 0,
      borderWidthPx: 2,
      shadowStrength: 100,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'glassmorphic',
    name: 'Frosted Glassmorphic',
    author: 'EnZIME Studio',
    description: 'Deep aurora twilight canvas viewed through luminous frosted-glass panels with specular hairline rims.',
    category: 'design',
    polarity: 'dark',
    material: 'glassmorphic',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#0C1326',
      surfaceLowest: '#091021',
      surfaceLow: '#14203C',
      surface: '#1A2A4D',
      surfaceHigh: '#243864',
      text: '#F5F9FF',
      textMuted: '#C5D4F0',
      primary: '#67E8F9',
      onPrimary: '#062834',
      secondary: '#C4B5FD',
      tertiary: '#FDBA74',
      outline: '#8EA5CE',
      outlineVariant: '#3A517D',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 16,
      borderWidthPx: 1,
      shadowStrength: 45,
      blurPx: 18,
      textureOpacity: 0,
    },
  },
  {
    id: 'acrylic',
    name: 'Fluent Acrylic',
    author: 'EnZIME Studio',
    description: 'Calm translucent acrylic panes with tactile micro-grain frost, soft elevation & crisp azure highlights.',
    category: 'design',
    polarity: 'light',
    material: 'acrylic',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#DCE6F4',
      surfaceLowest: '#F7FAFE',
      surfaceLow: '#EDF3FB',
      surface: '#E4EDF8',
      surfaceHigh: '#D8E5F5',
      text: '#0F1B2D',
      textMuted: '#3B4E6B',
      primary: '#0067C0',
      onPrimary: '#FFFFFF',
      secondary: '#4C5FD5',
      tertiary: '#B45309',
      outline: '#607494',
      outlineVariant: '#B7C8DF',
    },
    typography: {
      displayFont: '"Plus Jakarta Sans", sans-serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 12,
      borderWidthPx: 1,
      shadowStrength: 28,
      blurPx: 16,
      textureOpacity: 28,
    },
  },

  /* ── Seasonal & Holiday Themes ──────────────────────────────────── */
  {
    id: 'christmas',
    name: 'Winter Hearth (Christmas)',
    author: 'EnZIME Studio',
    description: 'Deep evergreen pine surfaces, candlelit holly crimson, warm brass gold & frosted snow typography.',
    category: 'seasonal',
    polarity: 'dark',
    material: 'parchment',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#0B1B15',
      surfaceLowest: '#07120E',
      surfaceLow: '#11261E',
      surface: '#173328',
      surfaceHigh: '#1F4234',
      text: '#F7F4EA',
      textMuted: '#C5D4CA',
      primary: '#E63946',
      onPrimary: '#FFFFFF',
      secondary: '#F2C14E',
      tertiary: '#F7B267',
      outline: '#8EA89A',
      outlineVariant: '#2A4E3F',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 12,
      borderWidthPx: 1,
      shadowStrength: 30,
      blurPx: 0,
      textureOpacity: 18,
    },
  },
  {
    id: 'easter',
    name: 'Spring Meadow (Easter)',
    author: 'EnZIME Studio',
    description: 'Sunlit botanical linen with spring sage, blossom lilac, buttercup & crisp deep garden ink.',
    category: 'seasonal',
    polarity: 'light',
    material: 'clean',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#FAF7F2',
      surfaceLowest: '#FFFFFF',
      surfaceLow: '#F4F0FA',
      surface: '#ECF5EE',
      surfaceHigh: '#FDEFF4',
      text: '#1F2933',
      textMuted: '#4B5563',
      primary: '#7C3AED',
      onPrimary: '#FFFFFF',
      secondary: '#15803D',
      tertiary: '#BE185D',
      outline: '#6B7280',
      outlineVariant: '#D9D2E9',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 14,
      borderWidthPx: 1,
      shadowStrength: 16,
      blurPx: 0,
      textureOpacity: 0,
    },
  },
  {
    id: 'halloween',
    name: 'Midnight Lantern (Halloween)',
    author: 'EnZIME Studio',
    description: 'Haunted velvet plum & obsidian surfaces lit by jack-o’-lantern ember orange & spectral sage.',
    category: 'seasonal',
    polarity: 'dark',
    material: 'glassmorphic',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#120C18',
      surfaceLowest: '#0A070F',
      surfaceLow: '#1C1326',
      surface: '#261A33',
      surfaceHigh: '#322244',
      text: '#FAF4FF',
      textMuted: '#CEBEDE',
      primary: '#FF7A1A',
      onPrimary: '#1E0A00',
      secondary: '#A3E635',
      tertiary: '#C084FC',
      outline: '#9C87B5',
      outlineVariant: '#402D57',
    },
    typography: {
      displayFont: '"Cinzel", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 10,
      borderWidthPx: 1,
      shadowStrength: 42,
      blurPx: 10,
      textureOpacity: 15,
    },
  },
  {
    id: 'autumn',
    name: 'Harvest Ember (Autumn)',
    author: 'EnZIME Studio',
    description: 'Roasted espresso & cedar surfaces warmed by maple amber, burnt sienna & golden wheat.',
    category: 'seasonal',
    polarity: 'dark',
    material: 'parchment',
    motion: 'subtle',
    isBuiltIn: true,
    colors: {
      background: '#1B130F',
      surfaceLowest: '#120C09',
      surfaceLow: '#261B15',
      surface: '#33241C',
      surfaceHigh: '#402E24',
      text: '#FBF3E8',
      textMuted: '#D7C2AE',
      primary: '#F59E0B',
      onPrimary: '#241200',
      secondary: '#FB923C',
      tertiary: '#F87171',
      outline: '#A58B76',
      outlineVariant: '#4E382B',
    },
    typography: {
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", sans-serif',
      editorialFont: '"Lora", Georgia, serif',
      monoFont: '"JetBrains Mono", monospace',
    },
    geometry: {
      radiusPx: 10,
      borderWidthPx: 1,
      shadowStrength: 24,
      blurPx: 0,
      textureOpacity: 24,
    },
  },
];

/* ── Color & WCAG Contrast Math ────────────────────────────────────── */

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const full = clean.length >= 6 ? clean.slice(0, 6) : '000000';
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  const r = Math.round(r1 * (1 - w) + r2 * w);
  const g = Math.round(g1 * (1 - w) + g2 * w);
  const b = Math.round(b1 * (1 - w) + b2 * w);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickReadableOnColor(bgHex: string): string {
  const darkContrast = computeContrastRatio('#0B101B', bgHex);
  const lightContrast = computeContrastRatio('#FFFFFF', bgHex);
  return lightContrast >= darkContrast ? '#FFFFFF' : '#0B101B';
}

export function isValidHex(val: unknown): val is string {
  return typeof val === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim());
}

/* ── Readability floor ─────────────────────────────────────────────── */

/** Body text must reach 7:1 on the page; secondary text and button labels 4.5:1. */
export const BODY_TEXT_MIN_CONTRAST = 7;
export const LABEL_MIN_CONTRAST = 4.5;

function nudgeToContrast(fgHex: string, bgHex: string, minRatio: number): string {
  if (computeContrastRatio(fgHex, bgHex) >= minRatio) return fgHex;
  const towards = relativeLuminance(bgHex) < 0.4 ? '#FFFFFF' : '#000000';
  for (let step = 1; step <= 20; step += 1) {
    const candidate = mixHex(fgHex, towards, step * 0.05);
    if (computeContrastRatio(candidate, bgHex) >= minRatio) return candidate;
  }
  return towards;
}

/** Moves a fill colour away from the words drawn on it until they read. The words keep their colour. */
export function nudgeFillToContrast(fillHex: string, wordsHex: string, minRatio: number): string {
  if (computeContrastRatio(wordsHex, fillHex) >= minRatio) return fillHex;
  const towards = relativeLuminance(wordsHex) > relativeLuminance(fillHex) ? '#000000' : '#FFFFFF';
  for (let step = 1; step <= 20; step += 1) {
    const candidate = mixHex(fillHex, towards, step * 0.05);
    if (computeContrastRatio(wordsHex, candidate) >= minRatio) return candidate;
  }
  return towards;
}

/**
 * Returns the same palette with any text colour that falls below the floor moved just far enough
 * to be readable. Palettes that already pass come back unchanged, so a theme keeps its character.
 */
export function ensureReadableColors(colors: ThemeColors): ThemeColors {
  const text = nudgeToContrast(colors.text, colors.background, BODY_TEXT_MIN_CONTRAST);
  // Every layer a label can sit on. A colour used for words has to read on all of them.
  const layers = [colors.background, colors.surfaceLowest, colors.surfaceLow, colors.surface, colors.surfaceHigh];
  const readableOnLayers = (hex: string) =>
    layers.reduce((current, layer) => nudgeToContrast(current, layer, LABEL_MIN_CONTRAST), hex);
  const textMuted = readableOnLayers(colors.textMuted);
  // The outline colour is also used for small captions and units, so it gets the same floor.
  const outline = readableOnLayers(colors.outline);
  // Accent colours double as link and icon colours.
  const primary = readableOnLayers(colors.primary);
  const secondary = readableOnLayers(colors.secondary);
  const tertiary = readableOnLayers(colors.tertiary);
  const onPrimary =
    computeContrastRatio(colors.onPrimary, primary) >= LABEL_MIN_CONTRAST
      ? colors.onPrimary
      : computeContrastRatio('#FFFFFF', primary) >= computeContrastRatio('#000000', primary)
      ? '#FFFFFF'
      : '#000000';
  const next: ThemeColors = { ...colors, text, textMuted, outline, primary, secondary, tertiary, onPrimary };
  const unchanged = (Object.keys(next) as Array<keyof ThemeColors>).every((key) => next[key] === colors[key]);
  return unchanged ? colors : next;
}

/* ── Picker groups: themes sorted by what a person would reach for them for ── */

export interface ThemeUseGroup {
  id: string;
  label: string;
  themeIds: string[];
}

export const THEME_USE_GROUPS: ThemeUseGroup[] = [
  { id: 'everyday', label: 'Everyday', themeIds: ['daybreak', 'daylight', 'midnight', 'terra'] },
  { id: 'night-field', label: 'Night and field', themeIds: ['tactical', 'night_red'] },
  { id: 'long-reading', label: 'Long reading', themeIds: ['parchment', 'starched', 'kinetic'] },
  { id: 'touch-glass', label: 'Touch and glass', themeIds: ['skeuomorphic', 'neumorphic', 'glassmorphic', 'acrylic'] },
  { id: 'loud', label: 'Loud', themeIds: ['candy', 'brutalist', 'architect'] },
  { id: 'seasons', label: 'Seasons', themeIds: ['christmas', 'easter', 'halloween', 'autumn'] },
];

/** One plain-word line per built-in theme, shown under its name in pickers. */
export const THEME_TAGLINES: Record<string, string> = {
  daybreak: 'Calm and clear',
  daylight: 'Bright and plain',
  midnight: 'Dark and quiet',
  terra: 'Warm field guide',
  tactical: 'Night-vision display',
  night_red: 'Red light for dark rooms',
  parchment: 'Old paper',
  starched: 'Formal serif',
  kinetic: 'Magazine type',
  skeuomorphic: 'Buttons you can feel',
  neumorphic: 'Soft and pillowy',
  glassmorphic: 'Frosted glass',
  acrylic: 'Clear glass',
  candy: 'Glossy and playful',
  brutalist: 'Hard edges',
  architect: 'Blueprint grid',
  christmas: 'Winter',
  easter: 'Spring',
  halloween: 'October',
  autumn: 'Autumn',
};

/** Groups every theme for a picker. Themes a person made or imported come last under "Yours". */
export function groupThemesByUse(
  themes: EnzimeThemeDefinition[]
): Array<{ id: string; label: string; items: EnzimeThemeDefinition[] }> {
  const byId = new Map(themes.map((theme) => [theme.id, theme]));
  const placed = new Set<string>();
  const groups = THEME_USE_GROUPS.map((group) => {
    const items = group.themeIds
      .map((id) => byId.get(id))
      .filter((theme): theme is EnzimeThemeDefinition => Boolean(theme));
    items.forEach((theme) => placed.add(theme.id));
    return { id: group.id, label: group.label, items };
  });
  const rest = themes.filter((theme) => !placed.has(theme.id));
  if (rest.length > 0) groups.push({ id: 'yours', label: 'Yours', items: rest });
  return groups.filter((group) => group.items.length > 0);
}

/* ── Theme Resolution & Live DOM Application ────────────────────────── */

const POLARITY_COMPANION_COLORS: Record<string, Partial<ThemeColors> | undefined> = {
  // Light variants for the field set (each is natively dark)
  'daybreak:light': {
    background: '#F5F8F9',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#EDF2F4',
    surface: '#E4EBEE',
    surfaceHigh: '#D8E1E6',
    text: '#12202A',
    textMuted: '#4D616D',
    primary: '#0E7C6B',
    onPrimary: '#FFFFFF',
    secondary: '#3B6FE0',
    tertiary: '#B45309',
    outline: '#5F7380',
    outlineVariant: '#D5DEE3',
  },
  'tactical:light': {
    background: '#E9E6D6',
    surfaceLowest: '#F4F1E2',
    surfaceLow: '#DFDCC9',
    surface: '#D5D2BD',
    surfaceHigh: '#C9C6AF',
    text: '#1B2416',
    textMuted: '#3F4B36',
    primary: '#2F5D22',
    onPrimary: '#F1FFE9',
    secondary: '#8F3200',
    tertiary: '#A3200F',
    outline: '#5C6A50',
    outlineVariant: '#B9B79F',
  },
  'architect:light': {
    background: '#FAFAF7',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#F1F1EC',
    surface: '#E8E8E1',
    surfaceHigh: '#DDDDD4',
    text: '#14213D',
    textMuted: '#4B5A78',
    primary: '#14213D',
    onPrimary: '#FAFAF7',
    secondary: '#C2410C',
    tertiary: '#1D4ED8',
    outline: '#4B5A78',
    outlineVariant: '#C9CCD6',
  },
  'starched:light': {
    background: '#FBF8F1',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#F3EFE5',
    surface: '#EAE5D8',
    surfaceHigh: '#DFD9C9',
    text: '#14213A',
    textMuted: '#56607A',
    primary: '#14213A',
    onPrimary: '#FBF8F1',
    secondary: '#7A1F2B',
    tertiary: '#8A6D1F',
    outline: '#6B7388',
    outlineVariant: '#C9C2B2',
  },
  'terra:light': {
    background: '#F6EFE4',
    surfaceLowest: '#FFFAF2',
    surfaceLow: '#EEE4D5',
    surface: '#E5D9C7',
    surfaceHigh: '#DACBB5',
    text: '#2B1D12',
    textMuted: '#6A5646',
    primary: '#9A3F10',
    onPrimary: '#FFFFFF',
    secondary: '#5E7A1E',
    tertiary: '#A3200F',
    outline: '#7D6A58',
    outlineVariant: '#D9C7B0',
  },
  'candy:light': {
    background: '#F6ECFF',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#EFE2FF',
    surface: '#E7D6FF',
    surfaceHigh: '#DCC6FF',
    text: '#2A1458',
    textMuted: '#4A3A7A',
    primary: '#6A1FC4',
    onPrimary: '#FFFFFF',
    secondary: '#C2247A',
    tertiary: '#0E8A66',
    outline: '#7A68A8',
    outlineVariant: '#D4C2F2',
  },
  // Dark variants for natively Light built-in themes
  'daylight:dark': BUILTIN_THEMES.find((t) => t.id === 'midnight')?.colors,
  'parchment:dark': {
    background: '#1C1611',
    surfaceLowest: '#130F0B',
    surfaceLow: '#251D16',
    surface: '#2F251C',
    surfaceHigh: '#3A2E23',
    text: '#F3E8D2',
    textMuted: '#CEBEA4',
    primary: '#E8835C',
    onPrimary: '#240B03',
    secondary: '#7FB3C4',
    tertiary: '#E6B85C',
    outline: '#9C8A72',
    outlineVariant: '#4A3C2E',
  },
  'skeuomorphic:dark': {
    background: '#1E1B18',
    surfaceLowest: '#141210',
    surfaceLow: '#28241F',
    surface: '#322D27',
    surfaceHigh: '#3D3730',
    text: '#F2ECE2',
    textMuted: '#C7BDB0',
    primary: '#66C2D9',
    onPrimary: '#07242C',
    secondary: '#D4A879',
    tertiary: '#F09A63',
    outline: '#9A8F82',
    outlineVariant: '#4A4239',
  },
  'neumorphic:dark': {
    background: '#222732',
    surfaceLowest: '#1B2029',
    surfaceLow: '#222732',
    surface: '#222732',
    surfaceHigh: '#2A303E',
    text: '#EEF2FA',
    textMuted: '#B2BDD2',
    primary: '#60A5FA',
    onPrimary: '#081B38',
    secondary: '#A5B4FC',
    tertiary: '#FDBA74',
    outline: '#8895AE',
    outlineVariant: '#333B4D',
  },
  'brutalist:dark': {
    background: '#111111',
    surfaceLowest: '#080808',
    surfaceLow: '#191919',
    surface: '#222222',
    surfaceHigh: '#2E2E2E',
    text: '#F5F2EB',
    textMuted: '#D1CEC7',
    primary: '#FF5722',
    onPrimary: '#FFFFFF',
    secondary: '#60A5FA',
    tertiary: '#FFDE59',
    outline: '#BDB9B0',
    outlineVariant: '#F5F2EB',
  },
  'acrylic:dark': {
    background: '#111926',
    surfaceLowest: '#0B111B',
    surfaceLow: '#182334',
    surface: '#1E2C42',
    surfaceHigh: '#273854',
    text: '#F1F6FD',
    textMuted: '#B8C7DE',
    primary: '#60CDFF',
    onPrimary: '#042233',
    secondary: '#A5B4FC',
    tertiary: '#FBBF24',
    outline: '#8498B8',
    outlineVariant: '#334869',
  },
  'easter:dark': {
    background: '#181421',
    surfaceLowest: '#100D17',
    surfaceLow: '#221C2E',
    surface: '#2B243B',
    surfaceHigh: '#362D4A',
    text: '#F8F4FF',
    textMuted: '#CEC3DE',
    primary: '#C4B5FD',
    onPrimary: '#1E0E3D',
    secondary: '#86EFAC',
    tertiary: '#F9A8D4',
    outline: '#9C8EB3',
    outlineVariant: '#44385C',
  },

  // Light variants for natively Dark built-in themes
  'midnight:light': BUILTIN_THEMES.find((t) => t.id === 'daylight')?.colors,
  'night_red:light': {
    background: '#FFF5F5',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#FDE8E8',
    surface: '#FAD5D5',
    surfaceHigh: '#F5C0C0',
    text: '#2B090C',
    textMuted: '#69252B',
    primary: '#B91C1C',
    onPrimary: '#FFFFFF',
    secondary: '#9F1239',
    tertiary: '#C2410C',
    outline: '#8F484F',
    outlineVariant: '#E5B2B6',
  },
  'kinetic:light': {
    background: '#F7F7F5',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#EFEFEB',
    surface: '#E6E6E0',
    surfaceHigh: '#DADAD2',
    text: '#09090B',
    textMuted: '#3F3F46',
    primary: '#D93B00',
    onPrimary: '#FFFFFF',
    secondary: '#0369A1',
    tertiary: '#A16207',
    outline: '#52525B',
    outlineVariant: '#D4D4D8',
  },
  'glassmorphic:light': {
    background: '#E2ECFA',
    surfaceLowest: '#F8FBFF',
    surfaceLow: '#EFF5FD',
    surface: '#E6EFFB',
    surfaceHigh: '#D9E7F8',
    text: '#0F1B33',
    textMuted: '#364A6E',
    primary: '#0284C7',
    onPrimary: '#FFFFFF',
    secondary: '#6D28D9',
    tertiary: '#C2410C',
    outline: '#5E7499',
    outlineVariant: '#B8CBE4',
  },
  'christmas:light': {
    background: '#F6F4EC',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#EDF2EE',
    surface: '#E2EBE4',
    surfaceHigh: '#D5E3D8',
    text: '#10261C',
    textMuted: '#365244',
    primary: '#B91C1C',
    onPrimary: '#FFFFFF',
    secondary: '#14532D',
    tertiary: '#9A6300',
    outline: '#5C7466',
    outlineVariant: '#BFD0C4',
  },
  'halloween:light': {
    background: '#FBF5EE',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#F3EAEF',
    surface: '#EBE0E7',
    surfaceHigh: '#E0D2DC',
    text: '#1F1129',
    textMuted: '#4D385C',
    primary: '#C2410C',
    onPrimary: '#FFFFFF',
    secondary: '#6B21A8',
    tertiary: '#3F6212',
    outline: '#735E82',
    outlineVariant: '#CFC0D9',
  },
  'autumn:light': {
    background: '#FAF2E8',
    surfaceLowest: '#FFFFFF',
    surfaceLow: '#F2E5D5',
    surface: '#E9D7C2',
    surfaceHigh: '#DFC7AC',
    text: '#26170E',
    textMuted: '#5C4030',
    primary: '#B45309',
    onPrimary: '#FFFFFF',
    secondary: '#9A3412',
    tertiary: '#991B1B',
    outline: '#856754',
    outlineVariant: '#D4BFA8',
  },
};

export function adaptThemePolarity(
  theme: EnzimeThemeDefinition,
  targetPolarity: 'auto' | 'light' | 'dark' = 'auto'
): EnzimeThemeDefinition {
  if (targetPolarity === 'auto' || theme.polarity === targetPolarity) {
    return theme;
  }

  const companion = POLARITY_COMPANION_COLORS[`${theme.id}:${targetPolarity}`];
  if (companion) {
    const merged: ThemeColors = { ...theme.colors, ...companion };
    merged.onPrimary = pickReadableOnColor(merged.primary);
    return {
      ...theme,
      polarity: targetPolarity,
      colors: merged,
    };
  }

  // Algorithmic WCAG-safe polarity adaptation for any custom/imported theme
  const toDark = targetPolarity === 'dark';
  const baseBg = toDark ? '#111520' : '#F6F8FB';
  const primaryAdjusted = toDark
    ? computeContrastRatio(theme.colors.primary, baseBg) >= 4.5
      ? theme.colors.primary
      : mixHex(theme.colors.primary, '#FFFFFF', 0.42)
    : computeContrastRatio(theme.colors.primary, baseBg) >= 4.5
    ? theme.colors.primary
    : mixHex(theme.colors.primary, '#000000', 0.42);
  const secondaryAdjusted = toDark
    ? mixHex(theme.colors.secondary, '#FFFFFF', 0.35)
    : mixHex(theme.colors.secondary, '#000000', 0.35);
  const tertiaryAdjusted = toDark
    ? mixHex(theme.colors.tertiary, '#FFFFFF', 0.3)
    : mixHex(theme.colors.tertiary, '#000000', 0.35);

  const colors: ThemeColors = toDark
    ? {
        background: '#111520',
        surfaceLowest: '#0A0D14',
        surfaceLow: '#181E2E',
        surface: '#20273B',
        surfaceHigh: '#29324A',
        text: '#F3F6FF',
        textMuted: '#BAC3D9',
        primary: primaryAdjusted,
        onPrimary: pickReadableOnColor(primaryAdjusted),
        secondary: secondaryAdjusted,
        tertiary: tertiaryAdjusted,
        outline: '#8893AD',
        outlineVariant: '#313B56',
      }
    : {
        background: '#F6F8FB',
        surfaceLowest: '#FFFFFF',
        surfaceLow: '#EDF1F7',
        surface: '#E4EAF2',
        surfaceHigh: '#D8E1EC',
        text: '#0F172A',
        textMuted: '#3B4A62',
        primary: primaryAdjusted,
        onPrimary: pickReadableOnColor(primaryAdjusted),
        secondary: secondaryAdjusted,
        tertiary: tertiaryAdjusted,
        outline: '#64748B',
        outlineVariant: '#CBD5E1',
      };

  return {
    ...theme,
    polarity: targetPolarity,
    colors,
  };
}

export function resolveThemeById(
  themeId: string,
  customThemes: EnzimeThemeDefinition[] = [],
  polarityOverride: 'auto' | 'light' | 'dark' = 'auto'
): EnzimeThemeDefinition {
  // Backwards compatibility for legacy 'sepia' id
  const normalizedId = themeId === 'sepia' ? 'parchment' : themeId;
  const base =
    customThemes.find((t) => t.id === normalizedId) ??
    BUILTIN_THEMES.find((t) => t.id === normalizedId) ??
    BUILTIN_THEMES[0];
  const adapted = adaptThemePolarity(base, polarityOverride);
  const colors = ensureReadableColors(adapted.colors);
  return colors === adapted.colors ? adapted : { ...adapted, colors };
}

export function applyThemeToDocument(
  theme: EnzimeThemeDefinition,
  readerFontSizePx = 17
): void {
  const root = document.documentElement;
  const c = theme.colors;
  const isDark = theme.polarity === 'dark';

  root.dataset.theme = theme.id;
  root.dataset.material = theme.material;
  root.dataset.polarity = theme.polarity;
  root.dataset.motion = theme.motion;

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // Primary & derived containers
  const primaryContainerBase = isDark ? mixHex(c.primary, c.background, 0.14) : c.primary;
  const onPrimaryContainer = pickReadableOnColor(primaryContainerBase);
  // A mid-tone fill can leave both black and white labels just short, so the fill gives way.
  const primaryContainer = nudgeFillToContrast(primaryContainerBase, onPrimaryContainer, LABEL_MIN_CONTRAST);
  // Tinted fills carry accent-coloured labels, so each fill is moved until those labels read on it.
  const fillFor = (fill: string, ...words: string[]) =>
    words.reduce((current, word) => nudgeFillToContrast(current, word, LABEL_MIN_CONTRAST), fill);
  const secondaryContainer = fillFor(
    isDark ? mixHex(c.secondary, c.background, 0.78) : mixHex(c.secondary, '#FFFFFF', 0.84),
    c.primary,
    c.secondary,
    c.textMuted
  );
  const onSecondaryContainer = nudgeToContrast(
    isDark ? mixHex(c.secondary, '#FFFFFF', 0.65) : mixHex(c.secondary, '#000000', 0.45),
    secondaryContainer,
    LABEL_MIN_CONTRAST
  );
  const tertiaryContainer = fillFor(
    isDark ? mixHex(c.tertiary, c.background, 0.76) : mixHex(c.tertiary, '#FFFFFF', 0.84),
    c.tertiary,
    c.textMuted
  );
  const onTertiaryContainer = nudgeToContrast(
    isDark ? mixHex(c.tertiary, '#FFFFFF', 0.6) : mixHex(c.tertiary, '#000000', 0.45),
    tertiaryContainer,
    LABEL_MIN_CONTRAST
  );
  const successContainer = fillFor(
    isDark ? mixHex(c.primary, c.background, 0.82) : mixHex(c.primary, '#FFFFFF', 0.86),
    c.primary
  );
  const onSuccessContainer = nudgeToContrast(
    isDark ? c.text : mixHex(c.primary, '#000000', 0.45),
    successContainer,
    LABEL_MIN_CONTRAST
  );

  const isTranslucent = theme.material === 'glassmorphic' || theme.material === 'acrylic';
  const surfaceLowVal = isTranslucent
    ? hexToRgba(c.surfaceLow, isDark ? 0.62 : 0.72)
    : c.surfaceLow;
  const surfaceVal = isTranslucent
    ? hexToRgba(c.surface, isDark ? 0.56 : 0.66)
    : c.surface;
  const surfaceHighVal = isTranslucent
    ? hexToRgba(c.surfaceHigh, isDark ? 0.72 : 0.8)
    : c.surfaceHigh;

  const vars: Record<string, string> = {
    '--color-background': c.background,
    '--color-on-background': c.text,
    '--color-surface': c.background,
    '--color-on-surface': c.text,
    '--color-surface-dim': c.surfaceLowest,
    '--color-surface-bright': c.surfaceHigh,
    '--color-surface-container-lowest': c.surfaceLowest,
    '--color-surface-container-low': surfaceLowVal,
    '--color-surface-container': surfaceVal,
    '--color-surface-container-high': surfaceHighVal,
    '--color-surface-container-highest': c.surfaceHigh,
    '--color-on-surface-variant': c.textMuted,
    '--color-outline': c.outline,
    '--color-outline-variant': c.outlineVariant,
    '--color-primary': c.primary,
    '--color-on-primary': c.onPrimary,
    '--color-primary-container': primaryContainer,
    '--color-on-primary-container': onPrimaryContainer,
    '--color-secondary': c.secondary,
    '--color-on-secondary': pickReadableOnColor(c.secondary),
    '--color-secondary-container': secondaryContainer,
    '--color-on-secondary-container': onSecondaryContainer,
    '--color-tertiary': c.tertiary,
    '--color-on-tertiary': pickReadableOnColor(c.tertiary),
    '--color-tertiary-container': tertiaryContainer,
    '--color-on-tertiary-container': onTertiaryContainer,
    '--color-success': c.primary,
    '--color-on-success': c.onPrimary,
    '--color-success-container': successContainer,
    '--color-on-success-container': onSuccessContainer,
    '--color-inverse-surface': c.text,
    '--color-inverse-on-surface': c.background,
    '--color-inverse-primary': c.primary,

    // RGB helpers for glow/karaoke/glass effects
    '--theme-primary-glow': hexToRgba(c.primary, isDark ? 0.45 : 0.34),
    '--theme-primary-soft': hexToRgba(c.primary, isDark ? 0.2 : 0.16),
    '--theme-secondary-glow': hexToRgba(c.secondary, isDark ? 0.32 : 0.22),
    '--theme-tertiary-glow': hexToRgba(c.tertiary, isDark ? 0.32 : 0.22),
    '--theme-neu-light': isDark ? hexToRgba('#FFFFFF', 0.08) : hexToRgba('#FFFFFF', 0.86),
    '--theme-neu-dark': isDark ? hexToRgba('#000000', 0.55) : hexToRgba('#8A9BB3', 0.42),
    '--theme-brutal-shadow': c.text,

    // Typography
    '--font-display': theme.typography.displayFont,
    '--font-headline': theme.typography.displayFont,
    '--font-title': theme.typography.displayFont,
    '--font-body': theme.typography.bodyFont,
    '--font-label': theme.typography.bodyFont,
    '--font-editorial': theme.typography.editorialFont,
    '--font-mono': theme.typography.monoFont,

    // Geometry & Material parameters
    '--theme-radius': `${theme.geometry.radiusPx}px`,
    '--theme-radius-sm': `${Math.max(0, Math.round(theme.geometry.radiusPx * 0.5))}px`,
    '--theme-radius-lg': `${Math.round(theme.geometry.radiusPx * 1.35)}px`,
    '--theme-border-width': `${theme.geometry.borderWidthPx}px`,
    '--theme-blur': `${theme.geometry.blurPx}px`,
    '--theme-texture-opacity': `${(theme.geometry.textureOpacity / 100).toFixed(2)}`,
    '--theme-shadow-alpha': `${((theme.geometry.shadowStrength / 100) * (isDark ? 0.45 : 0.22)).toFixed(2)}`,

    // Font sizing
    '--reader-font-size': `${Math.max(13, Math.min(24, readerFontSizePx))}px`,
    '--ui-font-scale': Math.max(0.88, Math.min(1.22, 1 + (readerFontSizePx - 17) * 0.03)).toFixed(3),
  };

  for (const [key, val] of Object.entries(vars)) {
    root.style.setProperty(key, val);
  }

  // Update PWA browser theme-color meta tag
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', c.background);
  }
}

/* ── Shareable, Exportable & Importable Theme Codecs ────────────────── */

export interface ExportedThemeEnvelope {
  format: 'enzime-theme';
  version: 1;
  theme: Omit<EnzimeThemeDefinition, 'isBuiltIn'>;
}

export function buildExportEnvelope(theme: EnzimeThemeDefinition): ExportedThemeEnvelope {
  const { isBuiltIn: _ignore, ...clean } = theme;
  return {
    format: 'enzime-theme',
    version: 1,
    theme: {
      ...clean,
      category: clean.category === 'custom' ? 'custom' : clean.category,
    },
  };
}

export function exportThemeToJsonString(theme: EnzimeThemeDefinition): string {
  return JSON.stringify(buildExportEnvelope(theme), null, 2);
}

export function downloadThemeJsonFile(theme: EnzimeThemeDefinition): void {
  const json = exportThemeToJsonString(theme);
  const slug =
    theme.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-theme';
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.enzime-theme.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeThemeShareCode(theme: EnzimeThemeDefinition): string {
  const envelope = buildExportEnvelope(theme);
  return `ENZIME-THEME-V1:${toBase64Url(JSON.stringify(envelope))}`;
}

export function buildThemeShareUrl(theme: EnzimeThemeDefinition): string {
  const payload = toBase64Url(JSON.stringify(buildExportEnvelope(theme)));
  const url = new URL(window.location.href);
  url.searchParams.set('theme', payload);
  return url.toString();
}

function sanitizeFontValue(font: unknown, fallback: string): string {
  if (typeof font !== 'string') return fallback;
  const trimmed = font.trim();
  // Only allow safe font-family characters (no semicolons, braces, or url())
  if (!trimmed || /[;{}<>]|url\s*\(/i.test(trimmed)) return fallback;
  return trimmed.slice(0, 100);
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeImportedTheme(raw: unknown): EnzimeThemeDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const candidate =
    obj.format === 'enzime-theme' && obj.theme && typeof obj.theme === 'object'
      ? (obj.theme as Record<string, unknown>)
      : obj;

  const base = BUILTIN_THEMES[0];
  const rawColors = (candidate.colors ?? {}) as Partial<ThemeColors>;
  const rawTypo = (candidate.typography ?? {}) as Partial<ThemeTypography>;
  const rawGeo = (candidate.geometry ?? {}) as Partial<ThemeGeometry>;

  const validMaterials: ThemeMaterialId[] = [
    'clean',
    'parchment',
    'skeuomorphic',
    'neumorphic',
    'brutalist',
    'glassmorphic',
    'acrylic',
    'kinetic',
  ];

  const name =
    typeof candidate.name === 'string' && candidate.name.trim().length > 0
      ? candidate.name.trim().slice(0, 48)
      : 'Imported Theme';

  const polarity = candidate.polarity === 'light' ? 'light' : 'dark';
  const material = validMaterials.includes(candidate.material as ThemeMaterialId)
    ? (candidate.material as ThemeMaterialId)
    : 'clean';
  const motion =
    candidate.motion === 'kinetic' || candidate.motion === 'reduced'
      ? candidate.motion
      : 'subtle';

  const colors: ThemeColors = {
    background: isValidHex(rawColors.background) ? rawColors.background : base.colors.background,
    surfaceLowest: isValidHex(rawColors.surfaceLowest) ? rawColors.surfaceLowest : base.colors.surfaceLowest,
    surfaceLow: isValidHex(rawColors.surfaceLow) ? rawColors.surfaceLow : base.colors.surfaceLow,
    surface: isValidHex(rawColors.surface) ? rawColors.surface : base.colors.surface,
    surfaceHigh: isValidHex(rawColors.surfaceHigh) ? rawColors.surfaceHigh : base.colors.surfaceHigh,
    text: isValidHex(rawColors.text) ? rawColors.text : base.colors.text,
    textMuted: isValidHex(rawColors.textMuted) ? rawColors.textMuted : base.colors.textMuted,
    primary: isValidHex(rawColors.primary) ? rawColors.primary : base.colors.primary,
    onPrimary: isValidHex(rawColors.onPrimary)
      ? rawColors.onPrimary
      : pickReadableOnColor(isValidHex(rawColors.primary) ? rawColors.primary : base.colors.primary),
    secondary: isValidHex(rawColors.secondary) ? rawColors.secondary : base.colors.secondary,
    tertiary: isValidHex(rawColors.tertiary) ? rawColors.tertiary : base.colors.tertiary,
    outline: isValidHex(rawColors.outline) ? rawColors.outline : base.colors.outline,
    outlineVariant: isValidHex(rawColors.outlineVariant) ? rawColors.outlineVariant : base.colors.outlineVariant,
  };

  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    author:
      typeof candidate.author === 'string' && candidate.author.trim()
        ? candidate.author.trim().slice(0, 48)
        : 'Shared Community Theme',
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description.trim().slice(0, 160)
        : 'Custom imported EnZIME theme.',
    category: 'custom',
    polarity,
    material,
    motion,
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
    colors,
    typography: {
      displayFont: sanitizeFontValue(rawTypo.displayFont, base.typography.displayFont),
      bodyFont: sanitizeFontValue(rawTypo.bodyFont, base.typography.bodyFont),
      editorialFont: sanitizeFontValue(rawTypo.editorialFont, base.typography.editorialFont),
      monoFont: sanitizeFontValue(rawTypo.monoFont, base.typography.monoFont),
    },
    geometry: {
      radiusPx: clampNum(rawGeo.radiusPx, 0, 24, 10),
      borderWidthPx: clampNum(rawGeo.borderWidthPx, 0, 3, 1),
      shadowStrength: clampNum(rawGeo.shadowStrength, 0, 100, 20),
      blurPx: clampNum(rawGeo.blurPx, 0, 28, 0),
      textureOpacity: clampNum(rawGeo.textureOpacity, 0, 100, 0),
    },
  };
}

export function decodeThemeInput(rawInput: string): {
  ok: boolean;
  theme?: EnzimeThemeDefinition;
  error?: string;
} {
  const text = rawInput.trim();
  if (!text) return { ok: false, error: 'Paste a theme JSON, share code, or share link first.' };

  try {
    // 1. Share URL with ?theme=...
    if (text.includes('theme=')) {
      const match = text.match(/[?&]theme=([A-Za-z0-9_-]+)/);
      if (match?.[1]) {
        const parsed = JSON.parse(fromBase64Url(match[1]));
        const theme = sanitizeImportedTheme(parsed);
        if (theme) return { ok: true, theme };
      }
    }

    // 2. ENZIME-THEME-V1:... share code
    if (text.startsWith('ENZIME-THEME-V1:')) {
      const payload = text.slice('ENZIME-THEME-V1:'.length).trim();
      const parsed = JSON.parse(fromBase64Url(payload));
      const theme = sanitizeImportedTheme(parsed);
      if (theme) return { ok: true, theme };
    }

    // 3. Raw JSON
    if (text.startsWith('{')) {
      const parsed = JSON.parse(text);
      const theme = sanitizeImportedTheme(parsed);
      if (theme) return { ok: true, theme };
    }

    // 4. Raw base64url payload directly (e.g. from URL search param)
    const parsed = JSON.parse(fromBase64Url(text));
    const theme = sanitizeImportedTheme(parsed);
    if (theme) return { ok: true, theme };

    return { ok: false, error: 'Unrecognized theme format. Use an EnZIME theme JSON or share code.' };
  } catch {
    return { ok: false, error: 'Could not decode theme data. Check that the JSON or share code is complete.' };
  }
}

export function cloneThemeForEditing(base: EnzimeThemeDefinition, customName?: string): EnzimeThemeDefinition {
  return {
    ...base,
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: customName || `${base.name} (Custom)`,
    author: 'You',
    category: 'custom',
    isBuiltIn: false,
    createdAt: new Date().toISOString(),
    colors: { ...base.colors },
    typography: { ...base.typography },
    geometry: { ...base.geometry },
  };
}
