/**
 * Thinking pysanky preview: three views of one ZIM (read, graph, flight) built on the
 * device from the ZIM's own articles. Preview only; nothing in the release build imports it.
 */
import { parseZimBinary } from '../../src/lib/zimBinary';
import { buildFieldManualZimBytes } from '../../src/data/fieldManualZim';
import { deriveGraph, hopsFrom, layout, EdgeKind, Vec3, DerivedGraph } from './graph';

type Mode = 'read' | 'graph' | 'fly';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const t0 = performance.now();
const zim = buildFieldManualZimBytes({ publisher: 'EnZIME preview', copyright: 'EnZIME preview' });
const archive = parseZimBinary(zim.bytes);
const articles = archive.articles.map((a) => ({ slug: a.url, title: a.title, domain: a.domain, topic: a.topic, html: a.html }));
const graph: DerivedGraph = deriveGraph(articles);
const kinds = new Set<EdgeKind>(['link', 'section', 'source', 'term']);
let structure = layout(graph, kinds, false);
let nearnessLayout = layout(graph, kinds, true);
const pos: Vec3[] = structure.map((p) => [...p] as Vec3);
const prepMs = performance.now() - t0;

let mode: Mode = 'graph';
let open = 0;
let target = -1;
let depth = 3;
let hops = hopsFrom(graph, open, kinds);

const canvas = $<HTMLCanvasElement>('scene');
const ctx = canvas.getContext('2d')!;
let W = 0, H = 0, DPR = 1;

// Camera: a position and three unit axes, so it can turn about any of them (six degrees of freedom).
const cam = { p: [0, 0, -520] as Vec3, r: [1, 0, 0] as Vec3, u: [0, 1, 0] as Vec3, f: [0, 0, 1] as Vec3, speed: 0, dist: 520 };
let autopilot = -1;
const trail: number[] = [];
let jump: { node: number; from: Vec3; lift: Vec3; start: number } | null = null;

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const turn = (v: Vec3, axis: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(axis, v), x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * d * (1 - c), v[1] * c + x[1] * s + axis[1] * d * (1 - c), v[2] * c + x[2] * s + axis[2] * d * (1 - c)];
};
function square() { cam.f = unit(cam.f); cam.r = unit(cross(cam.u, cam.f)); cam.u = cross(cam.f, cam.r); }
function yaw(a: number) { cam.f = turn(cam.f, cam.u, a); square(); }
function pitch(a: number) { cam.f = turn(cam.f, cam.r, a); cam.u = turn(cam.u, cam.r, a); square(); }
function roll(a: number) { cam.u = turn(cam.u, cam.f, a); square(); }

function project(p: Vec3): [number, number, number] | null {
  const d = sub(p, cam.p), z = dot(d, cam.f);
  if (z < 8) return null;
  const focal = Math.min(W, H) * 0.9;
  return [W / 2 + (dot(d, cam.r) * focal) / z, H / 2 - (dot(d, cam.u) * focal) / z, z];
}

const hue = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const colourOf = (i: number) => {
  const n = graph.nodes[i];
  if (n.kind === 'article') return `hsl(${hue(n.group)},78%,64%)`;
  if (n.kind === 'section') return `hsl(${hue(n.group)},40%,46%)`;
  return n.kind === 'term' ? '#8a93a8' : '#b9a36b';
};
const EDGE_COLOUR: Record<EdgeKind, string> = { link: '#7ee8fa', section: '#9aa4bd', source: '#d9b866', term: '#6f7890' };
// Depth narrows the graph view; the flight view always shows the whole space.
const visible = (i: number) => mode === 'fly' || depth >= 5 || (hops[i] >= 0 && hops[i] <= depth);

function nearnessTo(i: number): number | null {
  const a = graph.nodes[open].article, b = graph.nodes[i].article;
  return a === undefined || b === undefined ? null : graph.nearness[a][b];
}

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  const box = canvas.getBoundingClientRect();
  W = box.width; H = box.height;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}

// Egg launcher: tap fires, holding charges, holding too long overcharges and misfires.
const egg = { charging: false, since: 0, flying: false, from: [0, 0] as [number, number], to: -1, start: 0, misfire: false, burst: 0, burstAt: [0, 0] as [number, number] };
const chargeOf = () => (egg.charging ? (performance.now() - egg.since) / 1000 : 0);

function drawEgg(x: number, y: number, size: number, spin: number) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(spin);
  ctx.beginPath(); ctx.ellipse(0, 0, size * 0.72, size, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b3202a'; ctx.fill(); ctx.clip();
  const bands = ['#f4c430', '#111', '#fff', '#1f6f43', '#f4c430'];
  bands.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(-size, -size * 0.62 + k * size * 0.27, size * 2, size * 0.09); });
  ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, size * 0.06);
  ctx.beginPath();
  for (let k = -3; k <= 3; k++) { ctx.moveTo(k * size * 0.24, -size * 0.2); ctx.lineTo(k * size * 0.24 + size * 0.12, 0); ctx.lineTo(k * size * 0.24, size * 0.2); }
  ctx.stroke();
  ctx.restore();
}

function pickTarget() {
  if (mode !== 'fly') return;
  let best = -1, bestD = Math.min(W, H) * 0.16;
  graph.nodes.forEach((n, i) => {
    if (!visible(i) || i === open) return;
    const s = project(pos[i]); if (!s) return;
    const d = Math.hypot(s[0] - W / 2, s[1] - H / 2);
    if (d < bestD) { bestD = d; best = i; }
  });
  target = best;
}

function frame(now: number) {
  const goal = mode === 'fly' ? nearnessLayout : structure;
  for (let i = 0; i < pos.length; i++) for (let k = 0; k < 3; k++) pos[i][k] += (goal[i][k] - pos[i][k]) * 0.08;

  if (mode === 'graph') {
    cam.dist += (Math.max(160, cam.dist) - cam.dist) * 0.2;
    const want = sub(pos[open], [cam.f[0] * cam.dist, cam.f[1] * cam.dist, cam.f[2] * cam.dist]);
    cam.p = add(cam.p, sub(want, cam.p), 0.15);
  } else if (mode === 'fly') {
    if (autopilot >= 0) {
      // Hyperspace jump: one continuous move that pulls out until start and destination are both in view, then closes in.
      if (!jump || jump.node !== autopilot) jump = { node: autopilot, from: [...cam.p] as Vec3, lift: [...cam.u] as Vec3, start: now };
      const end = pos[autopilot], span = sub(end, jump.from), far = Math.hypot(span[0], span[1], span[2]);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const k = still ? 1 : Math.min(1, (now - jump.start) / Math.min(2200, 700 + far * 1.6));
      const e = k * k * (3 - 2 * k), stop = add(end, unit(span), -120);
      cam.p = add(add(jump.from, sub(stop, jump.from), e), jump.lift, Math.sin(Math.PI * e) * far * 0.55);
      cam.f = unit(add(cam.f, sub(unit(sub(end, cam.p)), cam.f), still ? 1 : 0.14)); square();
      cam.speed = 0;
      if (k >= 1) { autopilot = -1; jump = null; }
    } else jump = null;
    cam.p = add(cam.p, cam.f, cam.speed);
    cam.speed *= 0.94;
    pickTarget();
  }

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#07090f'; ctx.fillRect(0, 0, W, H);
  const screen = pos.map((p, i) => (visible(i) ? project(p) : null));

  ctx.lineWidth = 1;
  for (const e of graph.edges) {
    if (!kinds.has(e.kind)) continue;
    const a = screen[e.a], b = screen[e.b];
    if (!a || !b) continue;
    const lit = e.a === open || e.b === open || e.a === target || e.b === target;
    ctx.globalAlpha = lit ? 0.9 : 0.22;
    ctx.strokeStyle = EDGE_COLOUR[e.kind];
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const order = screen.map((s, i) => [s ? s[2] : -1, i]).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0]);
  ctx.textAlign = 'center';
  for (const [z, i] of order) {
    const s = screen[i]!, n = graph.nodes[i];
    const base = n.kind === 'article' ? 9 : n.kind === 'section' ? 16 : 6;
    const r = Math.max(2, (base * Math.min(W, H) * 0.9) / z / 2.2);
    ctx.beginPath(); ctx.arc(s[0], s[1], r, 0, Math.PI * 2);
    ctx.fillStyle = colourOf(i); ctx.globalAlpha = n.kind === 'article' ? 1 : 0.7; ctx.fill(); ctx.globalAlpha = 1;
    if (i === open) { ctx.strokeStyle = '#ff5a36'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s[0], s[1], r + 5, 0, Math.PI * 2); ctx.stroke(); }
    if (i === target) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s[0], s[1], r + 9, 0, Math.PI * 2); ctx.stroke(); }
    if (r > 3.2 || i === open || i === target) {
      const size = Math.max(10, Math.min(15, r * 1.3));
      ctx.font = `${n.kind === 'section' ? '600 ' : ''}${size}px system-ui, sans-serif`;
      ctx.fillStyle = i === open || i === target ? '#fff' : 'rgba(220,226,240,.82)';
      const label = n.title.length > 30 && i !== open && i !== target ? `${n.title.slice(0, 28)}…` : n.title;
      ctx.fillText(label, s[0], s[1] + r + size + 2);
    }
  }

  if (mode === 'fly') {
    const charge = chargeOf(), over = charge > 1.8;
    const cx = W / 2, cy = H / 2, ring = 26 + Math.min(1.8, charge) * 10;
    const jx = over ? (Math.random() - 0.5) * 14 : 0, jy = over ? (Math.random() - 0.5) * 14 : 0;
    ctx.strokeStyle = over ? `hsl(${Math.random() * 360},100%,60%)` : charge > 0 ? `hsl(${90 - Math.min(1, charge) * 90},90%,58%)` : 'rgba(255,255,255,.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx + jx, cy + jy, ring, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(cx + jx + dx * (ring - 8), cy + jy + dy * (ring - 8)); ctx.lineTo(cx + jx + dx * (ring + 8), cy + jy + dy * (ring + 8)); }
    ctx.stroke();
    if (charge > 0) {
      ctx.beginPath(); ctx.arc(cx + jx, cy + jy, ring + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, charge / 1.8)); ctx.stroke();
      drawEgg(W / 2, H - 70, 16 + Math.min(1.8, charge) * 5, over ? (Math.random() - 0.5) * 0.6 : 0);
    }
    if (over) {
      for (let k = 0; k < 7; k++) { ctx.fillStyle = `hsla(${Math.random() * 360},100%,60%,.7)`; ctx.fillRect(Math.random() * W, Math.random() * H, 20 + Math.random() * 120, 1 + Math.random() * 4); }
      ctx.fillStyle = '#ff5a5a'; ctx.font = '600 13px ui-monospace, monospace';
      ctx.fillText(Math.random() > 0.5 ? '⚠ OVERCHARGE' : '█▓▒ T4RG3T_L0$T', cx, cy - ring - 14);
    }
    if (egg.flying) {
      const k = Math.min(1, (now - egg.start) / 520), end = screen[egg.to] ?? project(pos[egg.to]);
      const ex = end ? end[0] : W / 2, ey = end ? end[1] : H / 2;
      const x = egg.from[0] + (ex - egg.from[0]) * k, y = egg.from[1] + (ey - egg.from[1]) * k - Math.sin(k * Math.PI) * 60;
      drawEgg(x, y, 18 * (1 - k * 0.6), k * 9);
      if (k >= 1) { egg.flying = false; egg.burst = now; egg.burstAt = [ex, ey]; openNode(egg.to, true); }
    }
    if (now - egg.burst < 450) {
      const k = (now - egg.burst) / 450;
      for (let s = 0; s < 14; s++) {
        const a = (s / 14) * Math.PI * 2;
        ctx.fillStyle = ['#f4c430', '#b3202a', '#fff', '#1f6f43'][s % 4]; ctx.globalAlpha = 1 - k;
        ctx.fillRect(egg.burstAt[0] + Math.cos(a) * k * 70, egg.burstAt[1] + Math.sin(a) * k * 70, 5, 5);
      }
      ctx.globalAlpha = 1;
    }
  }
  if (mode === 'fly') { drawWayArrows(); drawMiniMap(); }
  drawHud();
  requestAnimationFrame(frame);
}

/** Arrows at the screen edge that point to sections out of view, so there is always a way to head. */
function drawWayArrows() {
  ctx.font = '600 12px system-ui, sans-serif';
  graph.nodes.forEach((n, i) => {
    if (n.kind !== 'section') return;
    const d = sub(pos[i], cam.p), z = dot(d, cam.f);
    let x = dot(d, cam.r), y = -dot(d, cam.u);
    const s = z > 8 ? project(pos[i]) : null;
    if (s && s[0] > 30 && s[0] < W - 30 && s[1] > 30 && s[1] < H - 30) return;
    const l = Math.hypot(x, y) || 1; x /= l; y /= l;
    const k = Math.min((W / 2 - 26) / Math.abs(x || 1e-6), (H / 2 - 26) / Math.abs(y || 1e-6));
    const ax = W / 2 + x * k, ay = H / 2 + y * k;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(y, x));
    ctx.fillStyle = colourOf(i); ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(230,234,244,.9)';
    ctx.textAlign = x > 0.4 ? 'right' : x < -0.4 ? 'left' : 'center';
    ctx.fillText(`${n.title} ${Math.round(Math.hypot(d[0], d[1], d[2]))}`, ax - x * 16, ay - y * 16 + 4);
  });
  ctx.textAlign = 'center';
}

/** A small map of the whole space seen from above, with where you are and which way you face. */
function drawMiniMap() {
  const size = Math.min(132, W * 0.3), x0 = W - size - 10, y0 = 10;
  let reach = 1;
  for (const p of nearnessLayout) reach = Math.max(reach, Math.abs(p[0]), Math.abs(p[2]));
  reach = Math.max(reach, Math.abs(cam.p[0]), Math.abs(cam.p[2])) * 1.08;
  const mx = (v: number) => x0 + size / 2 + (v / reach) * (size / 2), my = (v: number) => y0 + size / 2 - (v / reach) * (size / 2);
  ctx.fillStyle = 'rgba(16,20,29,.86)'; ctx.strokeStyle = '#232a3a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.rect(x0, y0, size, size); ctx.fill(); ctx.stroke();
  graph.nodes.forEach((n, i) => {
    if (n.kind === 'term' || n.kind === 'source') return;
    ctx.fillStyle = i === open ? '#ff5a36' : colourOf(i);
    ctx.beginPath(); ctx.arc(mx(pos[i][0]), my(pos[i][2]), n.kind === 'section' ? 4 : i === open ? 3.5 : 2, 0, Math.PI * 2); ctx.fill();
  });
  const cx = mx(cam.p[0]), cy = my(cam.p[2]), a = Math.atan2(-cam.f[2], cam.f[0]);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 34, -0.5, 0.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

let hudKey = '';
function drawHud() {
  const shown = graph.nodes.filter((_, i) => visible(i)).length;
  const key = `${mode}|${open}|${target}|${depth}|${[...kinds].join()}`;
  if (key === hudKey) return;
  hudKey = key;
  const lines: string[] = [];
  if (mode === 'fly' && target >= 0) {
    const n = graph.nodes[target], near = nearnessTo(target);
    lines.push(`<b>Target</b> ${escapeHtml(n.title)}`);
    lines.push(near === null ? `Kind: ${n.kind}` : `Wording nearness to open article: <b>${near.toFixed(2)}</b>`);
    lines.push(hops[target] < 0 ? 'No path over the edges switched on' : `Hops from open article: <b>${hops[target]}</b>`);
    const why = graph.edges.filter((e) => (e.a === target && e.b === open) || (e.b === target && e.a === open)).map((e) => e.relation);
    if (why.length) lines.push(escapeHtml(why[0]));
  } else if (mode === 'fly') {
    lines.push('Ring on a node, hold Egg, let go.');
  }
  $('hud').innerHTML = lines.join('<br>');
  $('hud').style.display = lines.length ? '' : 'none';
  $('count').textContent = `${shown} of ${graph.nodes.length} nodes · ${graph.edges.filter((e) => kinds.has(e.kind)).length} connections · built on this device in ${prepMs.toFixed(0)} ms, no embeddings`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function showArticle() {
  const n = graph.nodes[open];
  const body = $('article');
  if (n.article !== undefined) {
    const a = articles[n.article];
    const ranked = [...graph.nearness[n.article]].map((v, j) => ({ v, j })).filter((x) => x.j !== n.article).sort((x, y) => y.v - x.v).slice(0, 4);
    body.innerHTML = `<p class="kicker">${escapeHtml(a.domain)} · ${escapeHtml(a.topic)}</p><h1>${escapeHtml(a.title)}</h1>${a.html}<h2>Nearest by wording</h2><ul class="near">${ranked
      .map((x) => `<li><button data-open="${x.j}">${escapeHtml(articles[x.j].title)}</button> <span>${x.v.toFixed(2)}</span></li>`).join('')}</ul>`;
  } else {
    const members = graph.edges.filter((e) => e.b === open || e.a === open).map((e) => (e.a === open ? e.b : e.a));
    body.innerHTML = `<p class="kicker">${n.kind === 'section' ? 'Section' : n.kind === 'term' ? 'Shared term' : 'Shared source'}</p><h1>${escapeHtml(n.title)}</h1><ul class="near">${members
      .map((j) => `<li><button data-open="${j}">${escapeHtml(graph.nodes[j].title)}</button></li>`).join('')}</ul>`;
  }
  body.scrollTop = 0;
}

function openNode(i: number, flyThere = false, remember = true) {
  if (remember && i !== open) trail.push(open);
  open = i; target = -1;
  hops = hopsFrom(graph, open, kinds);
  if (flyThere && mode === 'fly') autopilot = i;
  showArticle();
  hudKey = '';
}

function setMode(next: Mode) {
  mode = next;
  document.body.dataset.mode = next;
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode-button]')) b.setAttribute('aria-pressed', String(b.dataset.modeButton === next));
  if (next === 'fly') { cam.p = sub(pos[open], [cam.f[0] * 260, cam.f[1] * 260, cam.f[2] * 260]); cam.speed = 0; autopilot = -1; }
  if (next === 'graph') cam.dist = 520;
  hudKey = '';
  requestAnimationFrame(resize);
}

function nodeAt(x: number, y: number): number {
  let best = -1, bestD = 26;
  pos.forEach((p, i) => {
    if (!visible(i)) return;
    const s = project(p); if (!s) return;
    const d = Math.hypot(s[0] - x, s[1] - y);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

// Pointer: one finger or the mouse turns the view, two fingers or the wheel move along it.
const touches = new Map<number, [number, number]>();
let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', (e) => {
  const was = touches.get(e.pointerId); if (!was) return;
  const dx = e.clientX - was[0], dy = e.clientY - was[1];
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) {
    const [a, b] = [...touches.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) { if (mode === 'fly') cam.speed += (gap - pinch) * 0.08; else cam.dist = Math.max(160, cam.dist - (gap - pinch) * 2); }
    pinch = gap; moved = 99; return;
  }
  moved += Math.abs(dx) + Math.abs(dy);
  autopilot = -1;
  yaw(dx * 0.005); pitch(dy * 0.005);
});
const lift = (e: PointerEvent) => {
  const had = touches.delete(e.pointerId);
  if (had && moved < 6) {
    const box = canvas.getBoundingClientRect(), hit = nodeAt(e.clientX - box.left, e.clientY - box.top);
    if (hit >= 0) openNode(hit, true);
  }
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', (e) => touches.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (mode === 'fly') { cam.speed += -e.deltaY * 0.02; autopilot = -1; } else cam.dist = Math.max(160, cam.dist + e.deltaY * 0.6);
}, { passive: false });

const held = new Set<string>();
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  if (e.code === 'Space' && mode === 'fly' && !e.repeat && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); startCharge(); }
  held.add(e.code);
});
addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === 'Space' && mode === 'fly') release(); });
setInterval(() => {
  if (mode !== 'fly' && mode !== 'graph') return;
  if (held.has('KeyW') || held.has('ArrowUp')) mode === 'fly' ? (cam.speed += 0.6) : pitch(-0.03);
  if (held.has('KeyS') || held.has('ArrowDown')) mode === 'fly' ? (cam.speed -= 0.6) : pitch(0.03);
  if (held.has('KeyA') || held.has('ArrowLeft')) yaw(-0.03);
  if (held.has('KeyD') || held.has('ArrowRight')) yaw(0.03);
  if (held.has('KeyQ')) roll(0.03);
  if (held.has('KeyE')) roll(-0.03);
}, 16);

function startCharge() { if (!egg.flying) { egg.charging = true; egg.since = performance.now(); } }
function release() {
  if (!egg.charging) return;
  const charge = chargeOf();
  egg.charging = false;
  const candidates = graph.nodes.map((_, i) => i).filter((i) => visible(i) && i !== open);
  const misfire = charge > 1.8;
  const to = misfire ? candidates[Math.floor(Math.random() * candidates.length)] : target;
  if (to === undefined || to < 0) return;
  Object.assign(egg, { flying: true, from: [W / 2, H - 70], to, start: performance.now(), misfire });
}
const eggButton = $('egg');
eggButton.addEventListener('pointerdown', (e) => { e.preventDefault(); eggButton.setPointerCapture(e.pointerId); startCharge(); });
eggButton.addEventListener('pointerup', release);
eggButton.addEventListener('pointercancel', () => (egg.charging = false));
const thrust = $('thrust');
let thrusting = 0;
thrust.addEventListener('pointerdown', (e) => { e.preventDefault(); thrust.setPointerCapture(e.pointerId); autopilot = -1; thrusting = window.setInterval(() => (cam.speed += 0.5), 16); });
for (const ev of ['pointerup', 'pointercancel']) thrust.addEventListener(ev, () => clearInterval(thrusting));

$('level').addEventListener('click', () => { cam.u = [0, 1, 0]; cam.f = unit([cam.f[0], cam.f[1] * 0.2, cam.f[2]]); square(); });
$('back').addEventListener('click', () => { const was = trail.pop(); if (was !== undefined) openNode(was, true, false); });
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode-button]')) b.addEventListener('click', () => setMode(b.dataset.modeButton as Mode));
const depthInput = $<HTMLInputElement>('depth');
depthInput.addEventListener('input', () => { depth = Number(depthInput.value); $('depth-value').textContent = depth >= 5 ? 'All' : String(depth); hudKey = ''; });
for (const box of document.querySelectorAll<HTMLInputElement>('[data-kind]')) {
  box.addEventListener('change', () => {
    const kind = box.dataset.kind as EdgeKind;
    box.checked ? kinds.add(kind) : kinds.delete(kind);
    structure = layout(graph, kinds, false); nearnessLayout = layout(graph, kinds, true);
    hops = hopsFrom(graph, open, kinds); hudKey = '';
  });
}
$('article').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');
  if (b) { openNode(Number(b.dataset.open), true); return; }
  // A link inside the article's own HTML points at another article of the ZIM: open it here.
  const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
  if (!link) return;
  const href = link.getAttribute('href') ?? '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return;
  e.preventDefault();
  let target = href.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '';
  try { target = decodeURIComponent(target); } catch { /* keep as written */ }
  const j = articles.findIndex((a) => a.slug === target);
  if (j >= 0) openNode(j, true);
});
const search = $<HTMLInputElement>('search');
search.addEventListener('input', () => {
  const q = search.value.trim().toLowerCase();
  if (q.length < 2) return;
  const hit = graph.nodes.findIndex((n) => n.title.toLowerCase().includes(q));
  if (hit >= 0) openNode(hit, true);
});

const linkCount = graph.edges.filter((e) => e.kind === 'link').length;
$('link-count').textContent = `(${linkCount} in this ZIM)`;
addEventListener('resize', resize);
resize();
openNode(Math.max(0, articles.findIndex((a) => a.slug === 'nuclear-first-minutes')));
setMode('graph');
requestAnimationFrame(frame);
