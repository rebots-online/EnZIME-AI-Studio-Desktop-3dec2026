/**
 * Writes DOCS/THEMES/<id>/design.md for every built-in theme, straight from
 * the theme data in src/lib/themes.ts. Run: npx tsx scripts/generate-theme-docs.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUILTIN_THEMES,
  MATERIAL_OPTIONS,
  THEME_TAGLINES,
  THEME_USE_GROUPS,
  computeContrastRatio as cr,
  resolveThemeById,
} from '../src/lib/themes';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'DOCS', 'THEMES');

interface Notes {
  feel: string;
  signature: string[];
  grain: string[];
}

const NOTES: Record<string, Notes> = {
  daybreak: {
    feel: 'The one a stranger meets first. Slate surfaces, a single teal for anything you can press, nothing competing with the text. It should feel like a well-kept tool drawer.',
    signature: ['One accent colour. Teal means "you can act here" and nothing else.', 'Flat surfaces separated by a hairline, never by a heavy shadow.', 'Generous line height in the Reader; the article is the screen.'],
    grain: ['Decoration is spent only where it helps someone find the next action.', 'A second accent appears only for cautions in article text.'],
  },
  tactical: {
    feel: 'A night-vision field display: phosphor green on near-black, amber for anything that needs a second look, a monospace interface, faint scanlines. It reads like equipment.',
    signature: ['Uppercase, letter-spaced headings and button labels.', 'Scanline overlay on the page backdrop, glow on outlines.', 'Frosted glass panels (backdrop blur) so the scanlines show through.', 'Amber is reserved for cautions and for the offline line.'],
    grain: ['Numbers are tabular and always carry their unit.', 'Glow stays on borders; body text stays crisp so it survives a cracked screen.'],
  },
  architect: {
    feel: 'A drafting table. Blueprint grid behind everything, ruled outlines, measured spacing, labels like the title block on a drawing.',
    signature: ['24px grid on the page backdrop.', 'Ruled, squared-off outlines on every card.', 'Mono captions for sizes and counts, as dimension lines.'],
    grain: ['Everything aligns to the grid; an element that floats off it looks broken here.', 'Colour is sparse: line, paper and one ink.'],
  },
  starched: {
    feel: 'A pressed shirt. Navy and ivory, a formal serif, wide margins. For people who want the app to look like a reference work on a lawyer\'s shelf.',
    signature: ['Serif for headings and article text alike.', 'Thin rules above and below section headings in place of boxes.', 'Small caps feel for kickers; no rounded pills.'],
    grain: ['Restraint is the decoration. One weight change does the work of a colour.', 'Buttons are plain rectangles with a clear label.'],
  },
  terra: {
    feel: 'A field guide that has been outdoors. Clay, moss and sand, warm paper surfaces, rounded but not soft.',
    signature: ['Earth palette: clay for actions, moss for confirmation, sand for surfaces.', 'Slightly warm text colour so long reading does not glare.', 'Chunky, thumb-sized controls.'],
    grain: ['Reads well in daylight, so light mode gets as much care as dark.', 'Texture is felt in colour, not in noise images.'],
  },
  candy: {
    feel: 'The playful one, on purpose. Glossy jewel colours, glass panels, glowing backdrop. It rewards a tap. Selectable, never the first thing a stranger meets.',
    signature: ['Jewel-glow gradient backdrop.', 'Glossy highlight across primary buttons.', 'Strong frosted glass (backdrop blur) on cards and the tab bar.', 'Springy press feedback.'],
    grain: ['The gloss lives on controls; article text stays flat and fully readable.', 'Alerts and safety steps drop the sparkle entirely.'],
  },
  midnight: {
    feel: 'Dark and quiet. The earlier house look, kept for people who like a deep vault of a screen at night.',
    signature: ['Deep navy-slate surfaces with a cool accent.', 'Low-contrast dividers, high-contrast text.'],
    grain: ['Nothing glows. The darkness is the comfort.'],
  },
  daylight: {
    feel: 'Bright and plain, for a sunlit table or a cheap panel outdoors.',
    signature: ['White and near-white surfaces, dark ink text.', 'Accent used for actions only.'],
    grain: ['Borders carry the structure because shadows wash out in sun.'],
  },
  parchment: {
    feel: 'Old paper. Warm grain, ink-coloured rules, an editorial serif. For hours of reading.',
    signature: ['Paper-fibre texture on surfaces.', 'Ink rules instead of card outlines.', 'Serif article text with a wide measure.'],
    grain: ['Texture never sits under small text.', 'Highlights look like real marker ink on paper.'],
  },
  night_red: {
    feel: 'Red on black to keep your eyes adapted to the dark. Built for a tent, a cockpit, a blackout.',
    signature: ['Red-only palette; no blue or white light anywhere.', 'Dim surfaces, even dimmer dividers.'],
    grain: ['If a colour would cost night vision, it is left out, including in icons and highlights.', 'Light mode exists for completeness; dark is the reason this theme exists.'],
  },
  skeuomorphic: {
    feel: 'Buttons you can feel. Bevels, stitched edges, inset wells. A piece of kit with real switches.',
    signature: ['Raised, embossed buttons that sink when pressed.', 'Inset wells for inputs and progress tracks.'],
    grain: ['Depth says what is pressable. Flat things are for reading.'],
  },
  neumorphic: {
    feel: 'Soft and pillowy. Controls extruded from the surface they sit on.',
    signature: ['Twin soft shadows (light and dark) on every raised element.', 'Pressed state inverts the shadow.'],
    grain: ['Soft shapes, hard text: labels are always at full contrast, since the surfaces are not.'],
  },
  brutalist: {
    feel: 'Hard edges. Zero radius, thick ink borders, offset block shadows. Loud and honest.',
    signature: ['0px corners everywhere.', 'Thick borders and a hard offset shadow on cards and buttons.', 'Big, heavy headings.'],
    grain: ['No gradients, no blur. If it looks polished, it is off-theme.'],
  },
  glassmorphic: {
    feel: 'Frosted glass panels over a deep aurora.',
    signature: ['Translucent panels with backdrop blur.', 'Ambient colour wash behind the page.', 'Light hairline on panel edges.'],
    grain: ['Text never sits on bare aurora; it always has a frosted panel under it.'],
  },
  acrylic: {
    feel: 'Clear layered glass with a fine grain, in the Fluent manner.',
    signature: ['Layered translucent surfaces with subtle noise.', 'Depth by layering, not by shadow weight.'],
    grain: ['Each layer is a step lighter or darker, so stacking stays legible.'],
  },
  kinetic: {
    feel: 'Magazine type in motion. Big display headings, spring hovers, accent sweeps.',
    signature: ['Oversized display type for headings.', 'Spring motion on hover and press; luminous accent sweep on primary actions.'],
    grain: ['Motion answers a touch; nothing moves on its own.', 'With reduced-motion set on the device, it holds still and keeps the type.'],
  },
  christmas: {
    feel: 'Winter by the hearth. Evergreen, berry and warm light.',
    signature: ['Evergreen surfaces with a berry accent.', 'Warm, candle-toned highlights.'],
    grain: ['Seasonal by colour only: no snowfall over text, no novelty icons in safety content.'],
  },
  easter: {
    feel: 'Spring meadow. Fresh greens and soft pastels.',
    signature: ['Pastel surfaces with a fresh green accent.', 'Light, airy spacing.'],
    grain: ['Pastel surfaces, dark ink: pale text on pale ground is never used.'],
  },
  halloween: {
    feel: 'October lantern light. Pumpkin on deep violet-black.',
    signature: ['Lantern-orange accent on near-black.', 'A hint of violet in surfaces.'],
    grain: ['Moody, still readable: every label clears the contrast floor.'],
  },
  autumn: {
    feel: 'Harvest embers. Rust, amber and bark.',
    signature: ['Rust and amber accents on bark-brown surfaces.', 'Warm text colour.'],
    grain: ['Warmth comes from hue; contrast stays as high as the plain themes.'],
  },
};

const fmt = (n: number) => n.toFixed(1);
const fontName = (css: string) => css.split(',')[0].replace(/"/g, '').trim();

function colourTable(id: string, mode: 'light' | 'dark'): string {
  const c = resolveThemeById(id, [], mode).colors;
  const rows: Array<[string, string, string]> = [
    ['Page background', c.background, ''],
    ['Surface, lowest', c.surfaceLowest, ''],
    ['Surface, low (cards)', c.surfaceLow, ''],
    ['Surface', c.surface, ''],
    ['Surface, high', c.surfaceHigh, ''],
    ['Text', c.text, `${fmt(cr(c.text, c.background))}:1 on page`],
    ['Secondary text', c.textMuted, `${fmt(cr(c.textMuted, c.background))}:1 on page, ${fmt(cr(c.textMuted, c.surfaceHigh))}:1 on high surface`],
    ['Primary (actions)', c.primary, `${fmt(cr(c.primary, c.background))}:1 as text on page`],
    ['Label on primary', c.onPrimary, `${fmt(cr(c.onPrimary, c.primary))}:1 on primary`],
    ['Secondary accent', c.secondary, `${fmt(cr(c.secondary, c.background))}:1 on page`],
    ['Tertiary accent (cautions)', c.tertiary, `${fmt(cr(c.tertiary, c.background))}:1 on page`],
    ['Outline', c.outline, ''],
    ['Outline, quiet', c.outlineVariant, ''],
  ];
  return ['| Role | Colour | Contrast |', '| --- | --- | --- |', ...rows.map(([r, h, k]) => `| ${r} | \`${h}\` | ${k} |`)].join('\n');
}

const SCREENS = `## How it sits on each screen

The layout is the same in every theme; only colour, type and material change.

| Screen | Phone (under 768px) | Tablet (768 to 1023px) | Desktop (1024px and up) |
| --- | --- | --- | --- |
| Shell | Top bar, four-tab bar at the bottom: Home, Library, Read, Storage | Same as phone, wider gutters | Side rail with every destination, top bar with theme switch |
| Home | Single column: resume card, then destinations | Two-column destination grid | Four-column destination grid |
| Library | Single column, two equal buttons at the top | Single column, buttons in a row | Books on the left (8 of 12), DynDon and add-books on the right |
| Reader | Article edge to edge with no card, notes underneath | Article in a card, notes underneath | Article (7 of 12) beside notes (5 of 12) |
| Notes | One note per row | Notes in a grid | Notes in a grid |
| DynDon | Steps stacked, one per card | Steps stacked | Controls on the left, forecast on the right |

Touch targets are at least 44px on phone and tablet.`;

for (const theme of BUILTIN_THEMES) {
  const notes = NOTES[theme.id];
  if (!notes) throw new Error(`No design notes written for theme "${theme.id}"`);
  const group = THEME_USE_GROUPS.find((g) => g.themeIds.includes(theme.id));
  const material = MATERIAL_OPTIONS.find((m) => m.id === theme.material);
  const g = theme.geometry;
  const t = theme.typography;
  const md = `# ${theme.name}

*${THEME_TAGLINES[theme.id] ?? theme.description}* · Picker group: **${group?.label ?? 'Ungrouped'}** · id \`${theme.id}\`

${notes.feel}

## What makes it this theme

${notes.signature.map((s) => `- ${s}`).join('\n')}

## Its grain

${notes.grain.map((s) => `- ${s}`).join('\n')}

## Material and motion

- Material: **${material?.label ?? theme.material}**. ${material?.summary ?? ''}
- Motion: **${theme.motion}**.
- Corner radius ${g.radiusPx}px, border ${g.borderWidthPx}px, shadow strength ${g.shadowStrength}/100, backdrop blur ${g.blurPx}px, texture ${g.textureOpacity}/100.
- Drawn dark first: ${theme.polarity === 'dark' ? 'yes' : 'no, light first'}. The other mode is a designed companion, not an inversion.

## Type

| Use | Typeface |
| --- | --- |
| Headings | ${fontName(t.displayFont)} |
| Interface text | ${fontName(t.bodyFont)} |
| Article text | ${fontName(t.editorialFont)} |
| Numbers and sizes | ${fontName(t.monoFont)} |

## Colour, dark

${colourTable(theme.id, 'dark')}

## Colour, light

${colourTable(theme.id, 'light')}

Text is at least 7:1 on the page; secondary text, accents used as text and button labels are at least 4.5:1. The values above are what the app actually paints after that floor is applied.

${SCREENS}

## Where it lives in code

- Definition: \`src/lib/themes.ts\`, entry \`${theme.id}\` in \`BUILTIN_THEMES\`; companion colours under \`${theme.id}:light\` / \`${theme.id}:dark\`.
- Backdrop and material CSS: \`src/index.css\`, selectors \`html[data-theme="${theme.id}"]\` and \`html[data-material="${theme.material}"]\`.
- This file is generated by \`scripts/generate-theme-docs.ts\`. Change the theme or the notes there, then run it again.
`;
  const file = join(outDir, theme.id, 'design.md');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, md);
}

const index = `# Themes

Twenty themes, each in light and dark, all on one layout. One \`design.md\` per theme.

${THEME_USE_GROUPS.map(
  (grp) =>
    `## ${grp.label}\n\n${grp.themeIds
      .map((id) => {
        const th = BUILTIN_THEMES.find((x) => x.id === id);
        return th ? `- [${th.name}](${id}/design.md): ${THEME_TAGLINES[id] ?? ''}` : '';
      })
      .filter(Boolean)
      .join('\n')}`
).join('\n\n')}
`;
writeFileSync(join(outDir, 'README.md'), index);
console.log(`Wrote ${BUILTIN_THEMES.length} design.md files to DOCS/THEMES`);
