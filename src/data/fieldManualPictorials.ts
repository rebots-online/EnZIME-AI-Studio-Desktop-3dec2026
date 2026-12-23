/**
 * Pictorials for the household survival manual: short animations stored as keyframes
 * (see src/lib/pictorial.ts). Original drawings. Shapes that keep an id from one keyframe
 * to the next slide between their places; lines take the text colour of the page.
 */
import { pictorialHtml, PictorialFrame } from '../lib/pictorial';

const DANGER = '#dc2626';
const SAFE = '#16a34a';
const FLASH = '#f59e0b';

const frame = (name: string, body: string): PictorialFrame => ({
  name,
  svg: `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg" role="img" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
});

const line = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  `<line id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;

/** A figure standing with its feet at (x, ground). */
function standing(x: number, ground: number, s = 1): string {
  const u = (n: number) => Math.round(n * s * 10) / 10;
  return [
    `<circle id="p-head" cx="${x}" cy="${ground - u(34)}" r="${u(5)}"/>`,
    line('p-body', x, ground - u(29), x, ground - u(12)),
    line('p-arms', x - u(6), ground - u(22), x + u(6), ground - u(22)),
    line('p-leg1', x, ground - u(12), x - u(5), ground),
    line('p-leg2', x, ground - u(12), x + u(5), ground),
  ].join('');
}

/** The same figure lying face down, head to the left, centred near (x, ground). */
function lying(x: number, ground: number): string {
  return [
    `<circle id="p-head" cx="${x - 16}" cy="${ground - 5}" r="5"/>`,
    line('p-body', x - 11, ground - 4, x + 6, ground - 4),
    line('p-arms', x - 20, ground - 11, x - 10, ground - 9),
    line('p-leg1', x + 6, ground - 4, x + 19, ground - 5),
    line('p-leg2', x + 6, ground - 4, x + 19, ground - 2),
  ].join('');
}

// ── Take cover, then get inside ─────────────────────────────────────────────────────────
const street = [
  line('ground', 10, 150, 310, 150),
  '<rect x="72" y="130" width="9" height="20" fill="currentColor"/>',
  '<rect x="220" y="62" width="82" height="88"/>',
  '<rect x="228" y="124" width="16" height="26"/>',
  '<rect x="232" y="74" width="14" height="14"/><rect x="276" y="74" width="14" height="14"/>',
].join('');
const flash = (r: number, opacity: number) =>
  `<circle id="flash" cx="30" cy="34" r="${r}" opacity="${opacity}" fill="${FLASH}" stroke="none"/>`;
const shelterSpot = (opacity: number) =>
  `<rect id="spot" x="250" y="100" width="34" height="50" opacity="${opacity}" fill="${SAFE}" stroke="none"/>`;

const takeCover = pictorialHtml('Take cover from the blast, wait for the shockwave to pass, then get inside a building within minutes.', [
  frame('Flash: drop face down behind cover', street + flash(24, 1) + shelterSpot(0) + lying(106, 150)),
  frame(
    'Stay down until the shockwave has passed',
    street +
      flash(8, 0.3) +
      shelterSpot(0) +
      lying(106, 150) +
      '<path d="M128 146 Q142 110 128 74"/><path d="M152 146 Q166 110 152 74"/><path d="M176 146 Q190 110 176 74"/>'
  ),
  frame('Go to the nearest building at once', street + flash(0, 0) + shelterSpot(0) + standing(206, 150)),
  frame('Move to the middle of the building or the basement', street + flash(0, 0) + shelterSpot(0.25) + standing(267, 150)),
]);

// ── Where to shelter in a building ──────────────────────────────────────────────────────
const fallout = [
  [24, 22], [58, 40], [92, 18], [44, 70], [80, 88], [20, 104], [272, 26], [296, 60], [266, 92], [300, 110], [150, 12], [214, 16],
]
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="${DANGER}" stroke="none"/>`)
  .join('');
const block = [
  line('ground-l', 10, 135, 110, 135),
  line('ground-r', 250, 135, 310, 135),
  '<rect x="110" y="30" width="140" height="105"/>',
  '<line x1="110" y1="65" x2="250" y2="65"/><line x1="110" y1="100" x2="250" y2="100"/>',
  '<rect x="110" y="135" width="140" height="37" stroke-dasharray="5 4"/>',
  '<rect x="28" y="120" width="44" height="13" rx="4"/><circle cx="38" cy="135" r="4"/><circle cx="62" cy="135" r="4"/>',
  fallout,
].join('');
const zone = (x: number, y: number, width: number, height: number, opacity: number) =>
  `<rect id="zone" x="${x}" y="${y}" width="${width}" height="${height}" opacity="${opacity}" fill="${SAFE}" stroke="none"/>`;

const whereToShelter = pictorialHtml('The deeper inside a building you are, the more of it stands between you and the fallout outside.', [
  frame('Outdoors or in a car: not safe', block + zone(110, 30, 140, 105, 0) + standing(90, 135, 0.7)),
  frame('Indoors is safer. Keep away from windows and outside walls', block + zone(110, 30, 140, 105, 0.15) + standing(128, 135, 0.7)),
  frame('The middle of the building is better', block + zone(152, 30, 56, 105, 0.3) + standing(180, 100, 0.7)),
  frame('A basement is best', block + zone(110, 135, 140, 37, 0.3) + standing(180, 170, 0.7)),
]);

// ── Generator placement ─────────────────────────────────────────────────────────────────
const yard = [
  line('ground', 10, 150, 310, 150),
  '<rect x="20" y="72" width="80" height="78"/><path d="M14 72 L60 44 L106 72"/>',
  '<rect x="40" y="92" width="20" height="20"/>',
  '<path d="M100 96 H150 V150"/>',
].join('');
const generator = (x: number) =>
  `<rect id="gen" x="${x}" y="134" width="24" height="16" fill="currentColor"/>` +
  line('gen-handle', x + 4, 128, x + 20, 128);
const measure = (x2: number, opacity: number) =>
  `<line id="measure" x1="150" y1="166" x2="${x2}" y2="166" opacity="${opacity}" stroke-dasharray="3 4"/>`;
const label = (x: number, y: number, text: string) =>
  `<text x="${x}" y="${y}" font-size="11" text-anchor="middle" fill="currentColor" stroke="none">${text}</text>`;

const generatorPlacement = pictorialHtml('A generator runs outdoors only, at least 20 feet from windows, doors and attached garages.', [
  frame(
    'Never in a house, garage, basement or shed, even with the door open',
    yard + measure(150, 0) + generator(113) + `<path d="M106 122 L144 156 M144 122 L106 156" stroke="${DANGER}" stroke-width="3"/>`
  ),
  frame('Take it outside', yard + measure(178, 0) + generator(178)),
  frame(
    'At least 20 feet from windows, doors and attached garages',
    yard + measure(270, 1) + generator(270) + label(210, 178, '20 ft')
  ),
  frame(
    'Run a heavy-duty cord in, and keep a carbon monoxide alarm on every level',
    yard +
      measure(270, 1) +
      generator(270) +
      label(210, 178, '20 ft') +
      '<path d="M270 140 Q210 128 150 142" stroke-width="1.5"/>' +
      `<circle cx="50" cy="82" r="5" fill="${SAFE}" stroke="none"/>` +
      label(60, 128, 'CO alarm')
  ),
]);

export const PICTORIALS = { takeCover, whereToShelter, generatorPlacement };
