// Rendu d'une image du projet à l'instant t. Même code pour l'aperçu, le PNG, la vidéo et le SVG.
import { evalLayer, ease, clamp, lerp, rgba, mix, rng, fmtNumber, getLayer } from './core.js';
import { drawChart } from './charts.js';
import { drawCharacter, fullLook, whereAt, SIZE } from './people.js';
import { PROPS, HELD, drawProp } from './props.js';
import { drawDecor, lightFor } from './sets.js';

const R = Math.PI / 180;
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const inv = m => { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
export const pt = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const mscale = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

// ---------- tracés ----------
const cache = (max, make) => { const c = new Map(); return k => { let v = c.get(k); if (v === undefined) { if (c.size > max) c.clear(); c.set(k, v = make(k)); } return v; }; };
const p2d = cache(3000, d => new Path2D(d));
const svgPath = cache(800, d => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); return e; });
export const pathLen = cache(3000, d => { try { return svgPath(d).getTotalLength(); } catch { return 0; } });
export const pointAt = (d, l) => { const p = svgPath(d).getPointAtLength(l); return [p.x, p.y]; };
const subpaths = d => (/m/.test(d) ? [d] : d.match(/M[^M]*/g) || [d]);
const n2 = v => +v.toFixed(2);
export function rectD(x, y, w, h, r = 0) {
  let [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r]; const mx = Math.min(Math.abs(w), Math.abs(h)) / 2;
  [a, b, c, d] = [a, b, c, d].map(v => clamp(+v || 0, 0, mx));
  if (!a && !b && !c && !d) return `M${n2(x)} ${n2(y)}H${n2(x + w)}V${n2(y + h)}H${n2(x)}Z`;
  const A = (q, ex, ey) => q ? `A${n2(q)} ${n2(q)} 0 0 1 ${n2(ex)} ${n2(ey)}` : '';
  return `M${n2(x + a)} ${n2(y)}H${n2(x + w - b)}${A(b, x + w, y + b)}V${n2(y + h - c)}${A(c, x + w - c, y + h)}H${n2(x + d)}${A(d, x, y + h - d)}V${n2(y + a)}${A(a, x + a, y)}Z`;
}
export const ellipseD = (x, y, a, b) => `M${n2(x)} ${n2(y - b)}A${n2(a)} ${n2(b)} 0 1 1 ${n2(x)} ${n2(y + b)}A${n2(a)} ${n2(b)} 0 1 1 ${n2(x)} ${n2(y - b)}Z`;
function polyD(pts, r) {
  const n = pts.length; if (!r) return 'M' + pts.map(p => `${n2(p[0])} ${n2(p[1])}`).join('L') + 'Z';
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, la / 2, lc / 2);
    const s = [b[0] + (a[0] - b[0]) / la * k, b[1] + (a[1] - b[1]) / la * k], e = [b[0] + (c[0] - b[0]) / lc * k, b[1] + (c[1] - b[1]) / lc * k];
    d += `${i ? 'L' : 'M'}${n2(s[0])} ${n2(s[1])}Q${n2(b[0])} ${n2(b[1])} ${n2(e[0])} ${n2(e[1])}`;
  }
  return d + 'Z';
}
export function lineD(p, curve) {
  if (!curve || p.length < 3) return 'M' + p.map(q => `${n2(q[0])} ${n2(q[1])}`).join('L');
  let d = `M${n2(p[0][0])} ${n2(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += `C${n2(b[0] + (c[0] - a[0]) / 6)} ${n2(b[1] + (c[1] - a[1]) / 6)} ${n2(c[0] - (e[0] - b[0]) / 6)} ${n2(c[1] - (e[1] - b[1]) / 6)} ${n2(c[0])} ${n2(c[1])}`;
  }
  return d;
}
function shapeD(o) {
  const w = o.w, h = o.h;
  if (o.type === 'rect') return rectD(-w / 2, -h / 2, w, h, o.radius);
  if (o.type === 'ellipse') return ellipseD(0, 0, w / 2, h / 2);
  if (o.type === 'line') return lineD(o.points, o.curve);
  const n = Math.max(2, Math.round(o.sides || 5)), star = o.type === 'star', k = star ? n * 2 : n, pts = [];
  for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / k, r = star && i % 2 ? o.inner : 1; pts.push([Math.cos(a) * w / 2 * r, Math.sin(a) * h / 2 * r]); }
  return polyD(pts, o.radius);
}

// ---------- sorties graphiques ----------
const pool = []; let poolAt = 0;
function offscreen(w, h) {
  let c = pool[poolAt++]; if (!c) pool.push(c = document.createElement('canvas'));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); }
  return c;
}
export const cssFilter = f => !f ? '' : [['brightness', 1], ['contrast', 1], ['saturate', 1], ['grayscale', 0], ['sepia', 0], ['invert', 0]].filter(([k, d]) => f[k] != null && f[k] !== d).map(([k]) => `${k}(${f[k]})`).join(' ') + (f.hue ? ` hue-rotate(${f.hue}deg)` : '');

export class CanvasG {
  constructor(ctx, base) { this.ctx = ctx; this.m = base || [1, 0, 0, 1, 0, 0]; this.st = []; this.alpha = 1; this.base = this.m; }
  save() { this.ctx.save(); this.st.push([this.m, this.alpha]); }
  restore() { this.ctx.restore(); [this.m, this.alpha] = this.st.pop(); }
  tf(n) { this.m = mul(this.m, n); }
  sync() { this.ctx.setTransform(...this.m); this.ctx.globalAlpha = clamp(this.alpha); }
  paint(f, box) {
    if (!f || typeof f === 'string') return f || 'transparent';
    const [x, y, w, h] = box, st = f.stops || [[0, f.from || '#000'], [1, f.to || '#fff']]; let g;
    if (f.type === 'radial') g = this.ctx.createRadialGradient(x + w * (f.cx ?? .5), y + h * (f.cy ?? .5), 0, x + w * (f.cx ?? .5), y + h * (f.cy ?? .5), Math.max(w, h) * (f.r ?? .5) || 1);
    else if (f.type === 'conic') g = this.ctx.createConicGradient((f.angle || 0) * R, x + w / 2, y + h / 2);
    else { const a = (f.angle ?? 90) * R, c = Math.cos(a), s = Math.sin(a), l = (Math.abs(w * c) + Math.abs(h * s)) / 2, X = x + w / 2, Y = y + h / 2; g = this.ctx.createLinearGradient(X - c * l, Y - s * l, X + c * l, Y + s * l); }
    for (const [p, c] of st) try { g.addColorStop(clamp(+p), c); } catch { }
    return g;
  }
  path(d, o) {
    const x = this.ctx, p = p2d(d); this.sync(); if (o.alpha != null) x.globalAlpha *= clamp(o.alpha);
    if (o.fill) { x.fillStyle = this.paint(o.fill, o.box); x.fill(p, o.rule || 'nonzero'); }
    if (o.stroke && o.lw > 0) { x.strokeStyle = this.paint(o.stroke, o.box); x.lineWidth = o.lw; x.lineCap = o.cap || 'butt'; x.lineJoin = o.join || (o.cap === 'round' ? 'round' : 'miter'); x.setLineDash(o.dash || []); x.lineDashOffset = o.off || 0; x.stroke(p); x.setLineDash([]); }
  }
  text(s, X, Y, o) {
    const x = this.ctx; this.sync(); if (o.alpha != null) x.globalAlpha *= clamp(o.alpha);
    x.font = o.font; x.letterSpacing = (o.ls || 0) + 'px'; x.textAlign = o.align || 'left'; x.textBaseline = 'alphabetic';
    if (o.stroke && o.lw > 0) { x.strokeStyle = this.paint(o.stroke, o.box); x.lineWidth = o.lw; x.lineJoin = 'round'; x.strokeText(s, X, Y); }
    if (o.fill) { x.fillStyle = this.paint(o.fill, o.box); x.fillText(s, X, Y); }
  }
  image(img, s, d) { this.sync(); this.ctx.imageSmoothingQuality = 'high'; try { this.ctx.drawImage(img, ...s, ...d); } catch { } }
  clip(d) { this.sync(); this.ctx.clip(p2d(d)); }
  group(o, fn) {
    const { ctx } = this, w = ctx.canvas.width, h = ctx.canvas.height, k = mscale(this.m), mark = poolAt;
    const c = offscreen(w, h), g = new CanvasG(c.getContext('2d'), this.m); g.ctx.save(); fn(g); g.ctx.restore();
    if (o.matte) { const mc = offscreen(w, h), mg = new CanvasG(mc.getContext('2d'), this.m); o.matte(mg); const x = g.ctx; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = o.matteInvert ? 'destination-out' : 'destination-in'; x.drawImage(mc, 0, 0); x.restore(); }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = clamp(this.alpha * (o.alpha ?? 1));
    if (o.blend && o.blend !== 'normal') ctx.globalCompositeOperation = o.blend === 'add' ? 'lighter' : o.blend;
    let f = o.filter || ''; if (o.blur > .05) f += ` blur(${o.blur * k}px)`;
    for (const s of o.shadows || []) f += ` drop-shadow(${(s.x || 0) * k}px ${(s.y || 0) * k}px ${(s.blur ?? 20) * k / 2}px ${s.color || 'rgba(0,0,0,.35)'})`;
    if (f) ctx.filter = f; ctx.drawImage(c, 0, 0); ctx.restore(); poolAt = mark;
  }
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class SvgG {
  constructor(root) { this.r = root || { defs: [], n: 0 }; this.out = []; this.m = [1, 0, 0, 1, 0, 0]; this.alpha = 1; this.st = []; this.vector = true; }
  id() { return 'v' + (++this.r.n); }
  save() { this.st.push([this.m, this.alpha, this.out, this.cl]); this.cl = null; }
  restore() { const [m, a, out] = this.st.pop(); this.m = m; this.alpha = a; }
  tf(n) { this.m = mul(this.m, n); }
  at(o = {}) { const a = clamp(this.alpha * (o.alpha ?? 1)); return ` transform="matrix(${this.m.map(v => +v.toFixed(5))})"` + (a < 1 ? ` opacity="${+a.toFixed(4)}"` : ''); }
  paint(f, box) {
    if (!f) return 'none';
    if (typeof f === 'string') { const [r, g, b, a] = rgba(f); return a < 1 ? `rgba(${r},${g},${b},${a})` : f; }
    const id = this.id(), [x, y, w, h] = box, st = (f.stops || [[0, f.from || '#000'], [1, f.to || '#fff']]).map(([p, c]) => { const q = rgba(c); return `<stop offset="${p}" stop-color="rgb(${q.slice(0, 3)})" stop-opacity="${q[3]}"/>`; }).join('');
    if (f.type === 'radial') this.r.defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x + w * (f.cx ?? .5)}" cy="${y + h * (f.cy ?? .5)}" r="${Math.max(w, h) * (f.r ?? .5)}">${st}</radialGradient>`);
    else { const a = (f.angle ?? 90) * R, c = Math.cos(a), s = Math.sin(a), l = (Math.abs(w * c) + Math.abs(h * s)) / 2, X = x + w / 2, Y = y + h / 2; this.r.defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${X - c * l}" y1="${Y - s * l}" x2="${X + c * l}" y2="${Y + s * l}">${st}</linearGradient>`); }
    return `url(#${id})`;
  }
  path(d, o) { this.out.push(`<path d="${esc(d)}"${this.at(o)} fill="${this.paint(o.fill, o.box)}"${o.rule ? ` fill-rule="${o.rule}"` : ''}${o.stroke && o.lw > 0 ? ` stroke="${this.paint(o.stroke, o.box)}" stroke-width="${n2(o.lw)}" stroke-linecap="${o.cap || 'butt'}" stroke-linejoin="${o.cap === 'round' ? 'round' : 'miter'}"${o.dash?.length ? ` stroke-dasharray="${o.dash.map(n2)}" stroke-dashoffset="${n2(o.off || 0)}"` : ''}` : ''}/>`); }
  text(s, X, Y, o) {
    const m = o.font.match(/^(italic )?(\d+) ([\d.]+)px (.+)$/) || [, '', 400, 16, 'sans-serif'];
    this.out.push(`<text x="${n2(X)}" y="${n2(Y)}"${this.at(o)} font-family="${esc(m[4].replace(/"/g, "'"))}" font-size="${m[3]}" font-weight="${m[2]}"${m[1] ? ' font-style="italic"' : ''}${o.ls ? ` letter-spacing="${n2(o.ls)}"` : ''} text-anchor="${{ center: 'middle', right: 'end' }[o.align] || 'start'}" xml:space="preserve" fill="${this.paint(o.fill, o.box)}"${o.stroke && o.lw > 0 ? ` stroke="${this.paint(o.stroke, o.box)}" stroke-width="${o.lw}" paint-order="stroke"` : ''}>${esc(s)}</text>`);
  }
  image(img, s, d) { const c = document.createElement('canvas'), k = Math.min(1, 2400 / Math.max(s[2], s[3])); c.width = Math.max(1, s[2] * k); c.height = Math.max(1, s[3] * k); c.getContext('2d').drawImage(img, ...s, 0, 0, c.width, c.height); this.out.push(`<image${this.at()} x="${n2(d[0])}" y="${n2(d[1])}" width="${n2(d[2])}" height="${n2(d[3])}" preserveAspectRatio="none" href="${c.toDataURL('image/png')}"/>`); }
  clip(d) { // le détourage vaut jusqu'à restore() : on l'exprime par un groupe imbriqué
    const id = this.id(); this.r.defs.push(`<clipPath id="${id}"><path d="${esc(d)}" transform="matrix(${this.m})"/></clipPath>`);
    const parent = this.out, depth = this.st.length, mine = []; this.out = mine; const pop = this.restore.bind(this), self = this;
    this.restore = function () { if (self.st.length === depth) { self.out = parent; parent.push(`<g clip-path="url(#${id})">${mine.join('')}</g>`); self.restore = pop; } pop(); };
  }
  group(o, fn) {
    const g = new SvgG(this.r); g.m = this.m; g.alpha = 1; g.save(); fn(g); g.restore(); const k = mscale(this.m); let st = '', at = '';
    let f = o.filter || ''; if (o.blur > .05) f += ` blur(${n2(o.blur * k)}px)`; for (const s of o.shadows || []) f += ` drop-shadow(${n2((s.x || 0) * k)}px ${n2((s.y || 0) * k)}px ${n2((s.blur ?? 20) * k / 2)}px ${s.color || 'rgba(0,0,0,.35)'})`;
    if (f) st += `filter:${f.trim()};`; if (o.blend && o.blend !== 'normal') st += `mix-blend-mode:${o.blend};`;
    const a = clamp(this.alpha * (o.alpha ?? 1)); if (a < 1) at += ` opacity="${+a.toFixed(4)}"`;
    if (o.matte) { const mg = new SvgG(this.r); mg.m = this.m; o.matte(mg); const id = this.id(); this.r.defs.push(`<mask id="${id}" style="mask-type:alpha">${mg.out.join('')}</mask>`); at += ` mask="url(#${id})"`; }
    this.out.push(`<g${st ? ` style="${esc(st)}"` : ''}${at}>${g.out.join('')}</g>`);
  }
}

// ---------- texte ----------
const mctx = (() => { let c; return () => c || (c = document.createElement('canvas').getContext('2d')); })();
export const fontStr = (o, size = o.size) => `${o.italic ? 'italic ' : ''}${o.weight || 400} ${+(+size).toFixed(3)}px "${o.font}", sans-serif`;
const seg = globalThis.Intl?.Segmenter ? new Intl.Segmenter('fr', { granularity: 'grapheme' }) : null;
const graphemes = s => seg ? [...seg.segment(s)].map(x => x.segment) : [...s];
export function measure(s, font, ls = 0) { const x = mctx(); x.font = font; x.letterSpacing = ls + 'px'; return x.measureText(s); }
const layouts = new Map();
export const clearText = () => layouts.clear();
export function layoutText(o, str) {
  const font = fontStr(o), ls = (o.tracking || 0) * o.size, key = [str, font, ls, o.w, o.lineHeight, o.align, !!o.accent, o.upper].join('|');
  let L = layouts.get(key); if (L) return L; if (layouts.size > 600) layouts.clear();
  if (o.upper) str = str.toLocaleUpperCase('fr');
  const chars = []; let on = false;
  for (const c of graphemes(str)) { if (o.accent && c === '*') { on = !on; continue; } chars.push([c, on]); }
  const width = a => a.length ? measure(a.map(c => c[0]).join(''), font, ls).width - ls : 0, rows = []; let row = [], word = [];
  const flushWord = () => { if (o.w > 0 && row.length && word.length && width([...row, ...word]) > o.w) { while (row.length && row.at(-1)[0] === ' ') row.pop(); rows.push(row); row = []; } row.push(...word); word = []; };
  for (const c of chars) { if (c[0] === '\n') { flushWord(); rows.push(row); row = []; } else if (c[0] === ' ') { flushWord(); row.push(c); } else word.push(c); }
  flushWord(); rows.push(row);
  const fm = measure('Hg', font), asc = fm.fontBoundingBoxAscent, desc = fm.fontBoundingBoxDescent, lh = o.size * (o.lineHeight || 1.1), widths = rows.map(width), W = o.w > 0 ? o.w : Math.max(1, ...widths), H = rows.length * lh;
  const pieces = []; let ci = 0, wi = 0;
  rows.forEach((r, li) => {
    const x0 = o.align === 'left' ? -W / 2 : o.align === 'right' ? W / 2 - widths[li] : -widths[li] / 2, y = -H / 2 + li * lh + lh / 2 + (asc - desc) / 2;
    let pre = ''; r.forEach((c, i) => { const x = x0 + (i ? measure(pre, font, ls).width : 0); pre += c[0]; if (c[0] === ' ') { if (i && r[i - 1][0] !== ' ') wi++; return; } pieces.push({ s: c[0], x, y, w: measure(c[0], font, ls).width - ls, acc: c[1], ci: ci++, wi, li }); }); wi++;
  });
  L = { font, ls, W, H, lh, pieces, asc, desc, rows: rows.map((r, li) => ({ w: widths[li], x: o.align === 'left' ? -W / 2 : o.align === 'right' ? W / 2 - widths[li] : -widths[li] / 2, y: -H / 2 + li * lh })), chars: ci, words: wi, runs: {} };
  layouts.set(key, L); return L;
}
// Regroupe les lettres en morceaux tracés d'un seul geste (garde les approches de paire)
function runs(L, by) {
  if (L.runs[by]) return L.runs[by]; const out = []; let cur;
  for (const p of L.pieces) {
    const u = by === 'char' ? p.ci : by === 'word' ? p.wi : p.li;
    if (cur && cur.u === u && cur.acc === p.acc && cur.li === p.li && by !== 'char') { cur.s += (cur.wi !== p.wi ? ' ' : '') + p.s; cur.w = p.x + p.w - cur.x; cur.wi = p.wi; }
    else out.push(cur = { ...p, u });
  }
  return L.runs[by] = out;
}

// ---------- animations d'entrée, de sortie et de boucle ----------
const STAG = { char: .03, word: .08, line: .12, child: .1 };
function fxAt(preset, p, sign, d, ex) { // p : 0 absent → 1 en place
  const q = 1 - p, f = { op: clamp(p * 1.6) };
  switch (preset) {
    case 'fade': f.op = clamp(p); break;
    case 'up': f.dy = d * q * sign; break; case 'down': f.dy = -d * q * sign; break;
    case 'left': f.dx = d * q * sign; break; case 'right': f.dx = -d * q * sign; break;
    case 'pop': f.s = Math.max(0, p); f.op = clamp(p * 4); break;
    case 'zoom': f.s = .6 + .4 * p; break; case 'zoomOut': f.s = 1.5 - .5 * p; break;
    case 'spin': f.rot = -180 * q * sign; f.s = Math.max(0, p); break;
    case 'flip': f.sx = Math.max(.001, p); f.op = 1; break;
    case 'drop': f.dy = -ex.far * q; f.op = 1; break;
    case 'elastic': f.s = Math.max(0, p); f.op = clamp(p * 5); break;
    case 'blur': f.blur = 28 * Math.max(0, q) * ex.k; f.op = clamp(p); f.s = 1 + .08 * q; break;
    case 'roll': f.dx = -d * 1.6 * q * sign; f.rot = -120 * q * sign; break;
    case 'wipe': f.clip = ['x', p, sign]; f.op = 1; break; case 'wipeUp': f.clip = ['y', p, sign]; f.op = 1; break;
    case 'iris': f.clip = ['o', p]; f.op = 1; break;
    case 'mask': f.clip = ['m', p]; f.dyr = 1.05 * q * sign; f.op = p > .001 ? 1 : 0; break;
    case 'typewriter': f.op = p > .5 ? 1 : 0; break;
    case 'draw': f.trim = clamp(p); f.op = p > .001 ? 1 : 0; break;
    default: f.op = 1;
  }
  return f;
}
const DEFEASE = { pop: 'outBack', drop: 'outBounce', elastic: 'outElastic', wipe: 'inOut', wipeUp: 'inOut', iris: 'inOut', mask: 'outExpo', draw: 'inOut', typewriter: 'linear', spin: 'outBack' };
const DEFDUR = { drop: .9, elastic: 1.1, draw: 1.2, typewriter: .04, mask: .8 };
export const enterDur = a => a?.dur ?? DEFDUR[a?.preset] ?? .6;
function phase(l, lt, dur, i, n, ex) { // effet combiné entrée + sortie pour l'unité i
  let r = null; const add = f => { if (!r) { r = f; return; } for (const k in f) r[k] = k === 'op' || k === 's' || k === 'sx' ? (r[k] ?? 1) * f[k] : k === 'clip' || k === 'trim' ? f[k] : (r[k] || 0) + f[k]; };
  const e = l.enter, x = l.exit;
  const st = a => a.stagger ?? (a.preset === 'typewriter' ? .045 : STAG[a.by] ?? 0);
  const ord = a => a.from === 'end' ? n - 1 - i : a.from === 'center' ? Math.abs(i - (n - 1) / 2) : a.from === 'random' ? Math.floor(rng(i + 7)() * n) : i;
  if (e?.preset && e.preset !== 'none') {
    const D = Math.max(.001, enterDur(e)), q = (lt - (e.delay || 0) - (e.by && e.by !== 'all' ? ord(e) * st(e) : 0)) / D;
    if (q < 1) add(q <= 0 ? { ...fxAt(e.preset, 0, 1, e.distance ?? ex.d, ex), op: 0 } : fxAt(e.preset, ease(e.ease || DEFEASE[e.preset] || 'out', q), 1, e.distance ?? ex.d, ex));
  }
  if (x?.preset && x.preset !== 'none') {
    const D = Math.max(.001, enterDur(x)), s = x.by && x.by !== 'all' ? st(x) : 0, q = (lt - (dur - D - s * (n - 1) - (x.delay || 0)) - s * ord(x)) / D;
    if (q > 0) add(q >= 1 ? { op: 0 } : fxAt(x.preset, 1 - ease(x.ease || (x.preset === 'typewriter' ? 'linear' : 'in'), q), -1, x.distance ?? ex.d, ex));
  }
  return r;
}
const noise = (s, t) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), v = k => rng(s * 991 + k)() * 2 - 1; return lerp(v(i), v(i + 1), u); };
function loopFx(l, t, k, seed) {
  const a = l.loop; if (!a?.preset || a.preset === 'none') return null; const sp = a.speed ?? 1, w = Math.sin(t * sp * Math.PI * 2 / 3 + (a.phase || 0) * 2 * Math.PI), m = a.amount ?? a.amp;
  switch (a.preset) {
    case 'float': return { dy: w * (m ?? 14) * k }; case 'pulse': return { s: 1 + w * (m ?? .05) }; case 'sway': return { rot: w * (m ?? 6) };
    case 'spin': return { rot: t * sp * (m ?? 60) }; case 'blink': return { op: (t * sp) % 1 < .5 ? 1 : 0 };
    case 'beat': { const q = (t * sp * 2) % 1; return { s: 1 + (m ?? .12) * Math.exp(-6 * q) }; }
    case 'wiggle': { const z = t * sp * 4, g = (m ?? 10) * k; return { dx: noise(seed, z) * g, dy: noise(seed + 50, z) * g, rot: noise(seed + 90, z) * (m ?? 10) * .3 }; }
  }
}
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 9973; };
const compose = (dx, dy, rot, sx, sy, skew = 0) => { const c = Math.cos(rot * R), s = Math.sin(rot * R), k = Math.tan(skew * R); return [c * sx, s * sx, (-s + c * k) * sy, (c + s * k) * sy, dx, dy]; };
function clipD(c, w, h, x0 = -w / 2, y0 = -h / 2, pad = 0) {
  const p = clamp(c[1]);
  if (c[0] === 'x') return rectD(c[2] < 0 ? x0 - pad + (w + 2 * pad) * (1 - p) : x0 - pad, y0 - pad, Math.max(.01, (w + 2 * pad) * p), h + 2 * pad);
  if (c[0] === 'y') return rectD(x0 - pad, c[2] < 0 ? y0 - pad : y0 - pad + (h + 2 * pad) * (1 - p), w + 2 * pad, Math.max(.01, (h + 2 * pad) * p));
  if (c[0] === 'o') { const r = Math.max(.01, Math.hypot(w, h) / 2 * p + pad * p); return ellipseD(x0 + w / 2, y0 + h / 2, r, r); }
  return rectD(x0 - w * .02, y0, w * 1.04, h);
}

// ---------- calques ----------
function stroked(g, d, o, trim, box) {
  const T = (o.trimEnd ?? 1) * (trim ?? 1), s = clamp(o.trimStart || 0), e = clamp(T), partial = s > 0 || e < 1 || o.trimOffset;
  const st = { stroke: o.stroke, lw: o.strokeWidth ?? 0, cap: o.cap, box };
  if (o.fill) g.path(d, { fill: o.fill, box, rule: o.fillRule, alpha: trim != null && o.stroke ? clamp((trim - .5) * 2) : trim });
  if (!o.stroke || !(o.strokeWidth > 0)) return;
  if (!partial) { g.path(d, { ...st, dash: o.dash }); return; }
  if (e <= s) return;
  for (const q of subpaths(d)) { const L = pathLen(q); if (L) g.path(q, { ...st, dash: [(e - s) * L, L + 1], off: -(s + (o.trimOffset || 0)) * L }); }
}
function drawText(g, o, l, lt, dur, env, k) {
  const str = o.type === 'counter' ? fmtNumber(o.keys?.value ? o.value : lerp(o.from, o.to, o.progress != null ? o.progress : ease(o.countEase, clamp((lt - (l.enter?.delay || 0)) / Math.max(.01, o.countDur)))), o) : o.text;
  const L = layoutText(o, str), box = [-L.W / 2, -L.H / 2, L.W, L.H], units = u => u === 'char' ? L.chars : u === 'word' ? L.words : L.rows.length;
  if (o.box) { // cartouche
    const b = o.box, px = b.padX ?? b.pad ?? o.size * .35, py = b.padY ?? b.pad ?? o.size * .2;
    if (b.perLine) L.rows.forEach(r => g.path(rectD(r.x - px, r.y - py / 2, r.w + 2 * px, L.lh + py, b.radius || 0), { fill: b.fill || '#fff', box }));
    else g.path(rectD(box[0] - px, box[1] - py, L.W + 2 * px, L.H + 2 * py, b.radius || 0), { fill: b.fill || '#fff', stroke: b.stroke, lw: b.strokeWidth || 0, box });
  }
  const st = p => ({ font: L.font, ls: L.ls, fill: p.acc && o.accentFill ? o.accentFill : o.fill, stroke: o.stroke, lw: o.stroke ? o.strokeWidth ?? 4 : 0, box });
  const eb = perUnit(l.enter), xb = perUnit(l.exit), by = [eb, xb].includes('char') ? 'char' : [eb, xb].includes('word') ? 'word' : 'line';
  if (!eb && !xb) { for (const p of runs(L, 'line')) g.text(p.s, p.x, p.y, st(p)); return L; }
  const half = (key, u) => ({ enter: key === 'enter' ? { ...l.enter, by: u } : null, exit: key === 'exit' ? { ...l.exit, by: u } : null });
  for (const p of runs(L, by)) {
    const f = {}; const ex = { d: o.size * .7, far: o.size * 6, k };
    for (const [key, u] of [['enter', eb], ['exit', xb]]) if (u) { const r = phase(half(key, u), lt, dur, u === 'char' ? p.ci : u === 'word' ? p.wi : p.li, units(u), ex); if (r) for (const a in r) f[a] = a === 'op' || a === 's' ? (f[a] ?? 1) * r[a] : r[a]; }
    if (f.op === 0) continue;
    const cx = p.x + p.w / 2, cy = p.y - o.size * .34; g.save();
    if (f.clip) { const top = p.y - L.asc, c = f.clip; g.clip(clipD(c, p.w + o.size * .1, L.asc + L.desc, p.x - o.size * .05, top)); }
    if (f.dx || f.dy || f.dyr || f.rot || f.s != null || f.sx != null) g.tf(mul(compose(cx + (f.dx || 0), cy + (f.dy || 0) + (f.dyr || 0) * (L.asc + L.desc), f.rot || 0, (f.s ?? 1) * (f.sx ?? 1), f.s ?? 1), [1, 0, 0, 1, -cx, -cy]));
    const s = { ...st(p), alpha: f.op ?? 1 };
    if (f.blur > .3) g.group({ blur: f.blur * o.size / 120 }, q => q.text(p.s, p.x, p.y, s)); else g.text(p.s, p.x, p.y, s);
    g.restore();
  }
  return L;
}
const perUnit = a => a?.preset && a.preset !== 'none' ? (['char', 'word', 'line'].includes(a.by) ? a.by : a.preset === 'typewriter' ? 'char' : a.preset === 'mask' ? 'line' : null) : null;

function drawPattern(g, o, t, doc) {
  const w = o.w, h = o.h, c = o.colors?.length ? o.colors : [o.fill], T = t * (o.speed ?? 1), r = rng(o.seed || 1), box = [-w / 2, -h / 2, w, h], gap = Math.max(4, o.gap), s = o.size, n = clamp(Math.round(o.amount), 0, 1500);
  g.save(); g.clip(rectD(...box));
  if (o.pattern === 'dots') { const by = {}; for (let y = -h / 2 + gap / 2, j = 0; y < h / 2; y += gap, j++) for (let x = -w / 2 + gap / 2, i = 0; x < w / 2; x += gap, i++) { const k = o.speed ? .75 + .25 * Math.sin(T * 1.6 + (i + j) * .5) : 1; const q = c[(i + j) % c.length]; by[q] = (by[q] || '') + ellipseD(x, y, s / 2 * k, s / 2 * k); } for (const q in by) g.path(by[q], { fill: q === '[object Object]' ? o.fill : q, box }); }
  else if (o.pattern === 'grid') { let d = ''; const off = (T * 20) % gap; for (let x = -w / 2 + off; x <= w / 2; x += gap) d += `M${n2(x)} ${-h / 2}V${h / 2}`; for (let y = -h / 2 + off; y <= h / 2; y += gap) d += `M${-w / 2} ${n2(y)}H${w / 2}`; if (d) g.path(d, { stroke: c[0], lw: Math.max(.5, s / 5), box }); }
  else if (o.pattern === 'lines') { const D = Math.hypot(w, h), off = (T * 40) % (gap * c.length); g.tf(compose(0, 0, 45, 1, 1)); for (let x = -D / 2 - gap * c.length + off, i = 0; x < D / 2; x += gap, i++) g.path(rectD(x, -D / 2, Math.min(s, gap), D), { fill: c[i % c.length], box }); }
  else if (o.pattern === 'waves') { const m = Math.max(1, Math.round(n / 12)); for (let i = 0; i < m; i++) { const y0 = lerp(-h * .1, h * .4, i / m), A = gap * .6, pts = []; for (let x = -w / 2 - 20; x <= w / 2 + 40; x += 40) pts.push([x, y0 + Math.sin(x / (gap * 3) + T * (.8 + i * .2) + i) * A]); g.path(lineD(pts, true) + `L${w / 2 + 40} ${h / 2 + 9}L${-w / 2 - 20} ${h / 2 + 9}Z`, { fill: c[i % c.length], alpha: c.length > 1 ? 1 : .35, box }); } }
  else if (o.pattern === 'burst') { const m = Math.max(3, Math.round(n / 3)), D = Math.hypot(w, h); g.tf(compose(0, 0, T * 12, 1, 1)); for (let i = 0; i < m; i++) { const a = i / m * 2 * Math.PI, b = a + Math.PI / m; g.path(`M0 0L${n2(Math.cos(a) * D)} ${n2(Math.sin(a) * D)}L${n2(Math.cos(b) * D)} ${n2(Math.sin(b) * D)}Z`, { fill: c[i % c.length], box }); } }
  else if (o.pattern === 'particles') for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, v = .3 + r(), z = s * (.3 + r()), q = r() * 6.3, Y = ((y - T * v * 40) % (h + 80) + h + 80) % (h + 80) - 40; g.path(ellipseD(x - w / 2 + Math.sin(T * v + q) * 20, Y - h / 2, z / 2, z / 2), { fill: c[i % c.length], alpha: .35 + .65 * Math.abs(Math.sin(T * v * .7 + q)), box }); }
  else if (o.pattern === 'confetti') for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h * 1.3, v = 140 + r() * 220, q = r() * 6.3, z = s * (.8 + r()), Y = -h * 1.3 + y + T * v; if (Y > h || Y < -60) continue; g.save(); g.tf(compose(x - w / 2 + Math.sin(T * 2 + q) * 30, Y - h / 2 + 0, (q * 57 + T * 160 * (r() - .3)), 1, Math.cos(T * 5 + q))); g.path(rectD(-z / 2, -z / 4, z, z / 2), { fill: c[i % c.length], box }); g.restore(); }
  else if (o.pattern === 'grain') { const S = 256, key = Math.floor(T * 12) % 8, tile = grain(key); for (let y = -h / 2; y < h / 2; y += S) for (let x = -w / 2; x < w / 2; x += S) g.image(tile, [0, 0, S, S], [x, y, S, S]); }
  g.restore();
}
const grain = cache(8, k => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), d = x.createImageData(256, 256), r = rng(k + 1); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 38; } x.putImageData(d, 0, 0); return c; });

function drawMedia(g, o, img, iw, ih) {
  const w = o.w, h = o.h; if (o.radius) g.clip(rectD(-w / 2, -h / 2, w, h, o.radius));
  if (!img || !iw) { g.path(rectD(-w / 2, -h / 2, w, h), { fill: 'rgba(128,128,128,.25)' }); return; }
  if (o.fit === 'contain') { const k = Math.min(w / iw, h / ih); g.image(img, [0, 0, iw, ih], [-iw * k / 2, -ih * k / 2, iw * k, ih * k]); return; }
  if (o.fit === 'fill') { g.image(img, [0, 0, iw, ih], [-w / 2, -h / 2, w, h]); return; }
  const k = Math.max(w / iw, h / ih) * Math.max(1, o.zoom || 1), sw = w / k, sh = h / k; g.image(img, [(iw - sw) * clamp(.5 + (o.panX || 0) / 2), (ih - sh) * clamp(.5 + (o.panY || 0) / 2), sw, sh], [-w / 2, -h / 2, w, h]);
}

export function renderFrame(g, doc, t, env = {}) {
  poolAt = 0; const W = doc.width, H = doc.height, k = Math.min(W, H) / 1080, kids = new Map(), mattes = new Set();
  for (const l of doc.layers) { const p = l.parent || ''; kids.has(p) ? kids.get(p).push(l) : kids.set(p, [l]); if (l.matte) mattes.add(l.matte); }
  if (!env.transparent && doc.background) g.path(rectD(0, 0, W, H), { fill: doc.background, box: [0, 0, W, H] });
  const boxes = env.boxes || (env.boxes = {});
  const cam = doc.camera ? evalLayer({ x: W / 2, y: H / 2, zoom: 1, ...doc.camera }, t) : null;

  const decorOf = l => (kids.get(l.parent || '') || []).find(q => q.type === 'decor');
  const local = (l, lt, ex, fx) => { // matrice du calque + effets
    const o = evalLayer(l, lt); let x = o.x, y = o.y, rot = o.rotation || 0;
    if (l.along?.points?.length > 1) {
      const a = l.along, d = lineD(a.points, a.curve !== false), L = pathLen(d), q = ease(a.ease || 'inOut', clamp((lt - (a.delay || 0)) / Math.max(.01, a.dur || 2))) * L; [x, y] = pointAt(d, q);
      if (a.orient) { const A = pointAt(d, Math.max(0, q - 1)), B = pointAt(d, Math.min(L, q + 1)); rot += Math.atan2(B[1] - A[1], B[0] - A[0]) / R; }
    }
    for (const f of fx) if (f) { x += f.dx || 0; y += f.dy || 0; rot += f.rot || 0; }
    let sx = o.scale * o.scaleX, sy = o.scale * o.scaleY; for (const f of fx) if (f) { sx *= (f.s ?? 1) * (f.sx ?? 1); sy *= f.s ?? 1; }
    return [o, compose(x, y, rot, sx, sy, o.skewX)];
  };

  const layer = (g, l, pt0, pdur, extra, asMatte, pcam) => {
    if ((l.hidden && !asMatte) || l.type === 'audio' || (l.sub && doc.subtitles === false)) return;
    const lt = pt0 - (l.start || 0), dur = l.dur ?? pdur; if (lt < -1e-6 || lt > dur + 1e-6 || (lt >= dur - 1e-6 && (l.start || 0) + dur < pdur - 1e-3)) return;
    const seed = hash(l.id), ex = { d: 110 * k, far: H * .9, k }, uE = l.type === 'text' || l.type === 'counter' ? perUnit(l.enter) : null, uX = l.type === 'text' || l.type === 'counter' ? perUnit(l.exit) : null, isG = l.type === 'group', ch = isG ? (kids.get(l.id) || []).filter(c => !mattes.has(c.id)) : [];
    const whole = { enter: uE || (isG && l.enter?.by === 'child') ? null : l.enter && { ...l.enter, by: null }, exit: uX || (isG && l.exit?.by === 'child') ? null : l.exit && { ...l.exit, by: null } };
    const ph = phase(whole, lt, dur, 0, 1, ex), lp = loopFx(l, lt + (env.hold || 0), k, seed), fx = [ph, lp, extra], [o, M] = local(l, lt, ex, fx);
    if (l.camLocal) return;
    let op = clamp(o.opacity); for (const f of fx) if (f?.op != null) op *= clamp(f.op);
    g.save();
    if (cam && !l.parent && !asMatte) { const dp = l.depth ?? 1, z = Math.max(.01, 1 + (cam.zoom - 1) * dp); g.tf(mul(compose(W / 2, H / 2, -(cam.rotation || 0) * dp, z, z), [1, 0, 0, 1, -(W / 2 + (cam.x - W / 2) * dp), -(H / 2 + (cam.y - H / 2) * dp)])); }
    if (pcam && !asMatte && l.depth !== 0) { const dp = l.depth ?? 1, far = dp < .1 ? dp : 1, z = Math.max(.01, 1 + (pcam.zoom - 1) * far); g.tf(mul(compose(0, 0, -(pcam.rotation || 0) * far, z, z), [1, 0, 0, 1, -pcam.x * dp, -pcam.y * far])); } // caméra du plan
    const pm = env.unit ? mul(env.unit, g.m) : g.m; g.tf(M); const m0 = env.unit ? mul(env.unit, g.m) : g.m; let w = o.w || 0, h = o.h || 0, bx = -w / 2, by = -h / 2;
    if (l.type === 'text' || l.type === 'counter') { const L = layoutText(o, l.type === 'counter' ? fmtNumber(o.to, o) : o.text); w = L.W; h = L.H; bx = -w / 2; by = -h / 2; }
    if (l.type === 'line') { const xs = o.points.map(p => p[0]), ys = o.points.map(p => p[1]); bx = Math.min(...xs); by = Math.min(...ys); w = Math.max(...xs) - bx; h = Math.max(...ys) - by; }
    if (l.type === 'character') { const [ax, ay] = whereAt(l, lt); h = o.h; w = h * (l.look?.legs === 4 ? .9 : .42); bx = ax - w / 2; by = ay - h; }
    if (l.type === 'prop') { const p = PROPS[l.prop] || PROPS.ball; h = o.h; w = h * p[2] / p[1]; bx = -w / 2; by = -h; }
    if (l.shot) { bx = -W / 2; by = -H / 2; w = W; h = H; } else if (isG) { // le cadre d'un groupe est celui de ses enfants
      const im = inv(m0); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const probe = { ...env, boxes: {} };
      for (const c of ch) { const [co, cm] = local(c, clamp(lt - (c.start || 0), 0, c.dur ?? dur), ex, []); let cw = co.w || 0, chh = co.h || 0; if (c.type === 'text' || c.type === 'counter') { const L = layoutText(co, c.type === 'counter' ? fmtNumber(co.to, co) : co.text); cw = L.W; chh = L.H; } if (c.type === 'group') { cw = chh = 200; } if (c.type === 'line') { cw = 2 * Math.max(...co.points.map(p => Math.abs(p[0]))); chh = 2 * Math.max(...co.points.map(p => Math.abs(p[1]))); } for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = pt(cm, a * cw / 2, b * chh / 2); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } }
      if (x1 < x0) x0 = y0 = -50, x1 = y1 = 50; bx = x0; by = y0; w = x1 - x0; h = y1 - y0;
    }
    if (!asMatte) boxes[l.id] = { m: m0, pm, x: bx, y: by, w, h, op };
    if (op <= .001 || env.editing === l.id) { g.restore(); return; }
    const clips = fx.filter(f => f?.clip).map(f => f.clip), trims = fx.filter(f => f?.trim != null), trim = trims.length ? trims[0].trim : undefined, dyr = fx.find(f => f?.dyr)?.dyr;
    let blur = (o.blur || 0) + fx.reduce((s, f) => s + (f?.blur || 0), 0);
    const body = g => {
      for (const c of clips) g.clip(clipD(c, w || 1, h || 1, bx, by, c[0] === 'm' ? 0 : (o.strokeWidth || 0) + 2));
      if (dyr) g.tf([1, 0, 0, 1, 0, dyr * h]);
      const box = [bx, by, w, h];
      switch (l.type) {
        case 'text': case 'counter': drawText(g, o, l, lt, dur, env, k); break;
        case 'rect': case 'ellipse': case 'polygon': case 'star': stroked(g, shapeD(o), o, trim, box); break;
        case 'line': {
          const d = shapeD(o); stroked(g, d, { ...o, fill: null }, trim, box); const e = clamp((o.trimEnd ?? 1) * (trim ?? 1)), L = pathLen(d);
          const head = (at, dir) => { const s = Math.min(o.strokeWidth * 3.2, L * e), A = pointAt(d, at), B = pointAt(d, clamp(at - dir * Math.max(1, s * .6), 0, L)); if (s < 1) return; g.save(); g.tf(compose(A[0], A[1], Math.atan2(A[1] - B[1], A[0] - B[0]) / R, 1, 1)); g.path(`M${n2(s * .75)} 0L${n2(-s * .55)} ${n2(s * .72)}L${n2(-s * .2)} 0L${n2(-s * .55)} ${n2(-s * .72)}Z`, { fill: o.stroke, stroke: o.stroke, lw: o.strokeWidth * .3, cap: 'round', box }); g.restore(); };
          if (L && o.arrowEnd && e > .01) head(L * e, 1); if (L && o.arrowStart && e > .01) head(L * clamp(o.trimStart || 0), -1); break;
        }
        case 'path': case 'icon': {
          const vb = l.type === 'icon' ? [0, 0, 24, 24] : Array.isArray(o.viewBox) ? o.viewBox : String(o.viewBox).split(/[ ,]+/).map(Number), z = Math.min(w / (vb[2] || 1), h / (vb[3] || 1));
          g.save(); g.tf([z, 0, 0, z, -(vb[0] + vb[2] / 2) * z, -(vb[1] + vb[3] / 2) * z]); const ds = l.type === 'icon' ? env.icons?.[o.icon]?.[0] || env.icons?.['circle-question-mark']?.[0] || ['M12 2a10 10 0 1 0 .01 0z'] : [o.d], so = { ...o, cap: o.cap || 'round', strokeWidth: l.type === 'icon' ? o.strokeWidth : (o.strokeWidth || 0) / z };
          for (const d of ds) stroked(g, d, l.type === 'icon' && !l.fill ? { ...so, fill: null } : so, trim, [vb[0], vb[1], vb[2], vb[3]]); g.restore(); break;
        }
        case 'image': { const a = env.media?.(l.asset); g.save(); drawMedia(g, o, a, a?.naturalWidth || a?.width, a?.naturalHeight || a?.height); g.restore(); break; }
        case 'video': { const v = env.video?.(l, Math.max(0, (o.trimIn || 0) + lt * (o.speed || 1))); g.save(); drawMedia(g, o, v, v?.videoWidth || v?.width, v?.videoHeight || v?.height); g.restore(); break; }
        case 'pattern': drawPattern(g, o, lt + (env.hold || 0), doc); break;
        case 'chart': drawChart(g, o, l, lt, doc, env); break;
        case 'decor': drawDecor(g, o, lt + (env.hold || 0)); break;
        case 'prop': { const p = PROPS[l.prop]; if (!p) break; const k = o.h / p[1]; g.save(); g.tf([l.flip ? -k : k, 0, 0, k, 0, 0]); const d = decorOf(l); drawProp(g, l.prop, { ...o, light: d && lightFor(d.set, d.time, d.weather), night: l.night ?? d?.time === 'night' }, lt + (env.hold || 0)); g.restore(); break; }
        case 'character': {
          const c = l.cast && doc.cast?.find(q => q.id === l.cast), look = fullLook({ ...c?.look, ...l.look }, l.cast || l.id), d = decorOf(l), light = d && lightFor(d.set, d.time, d.weather), v = l.cast && (kids.get(l.parent || '') || []).find(q => q.type === 'audio' && q.who === l.cast && !q.hidden && pt0 > (q.start || 0) - .12 && pt0 < (q.start || 0) + q.dur + .12), z = 1000 / 170 / SIZE(look);
          drawCharacter(g, { ...l, h: o.h, id: l.cast || l.id }, lt + (env.hold || 0), { look, light, say: v && { text: v.text, dur: v.dur, env: v.env, t: pt0 - (v.start || 0) }, prop: n => { const q = PROPS[n]; if (!q) return; const s = z * (HELD[n] || 1); g.save(); g.tf([s, 0, 0, s, 0, q[1] < 30 ? q[1] * s * .5 : 12]); drawProp(g, n, { light }, lt); g.restore(); } }); break;
        }
        case 'group': {
          const cm = l.camera ? evalLayer({ x: 0, y: 0, zoom: 1, ...l.camera }, lt) : null, vis = ch; vis.forEach((c, i) => { const bc = l.enter?.by === 'child' || l.exit?.by === 'child' ? phase({ enter: l.enter?.by === 'child' ? l.enter : null, exit: l.exit?.by === 'child' ? l.exit : null }, lt, dur, i, vis.length, ex) : null; layer(g, c, lt, dur, bc, false, cm); });
        }
      }
    };
    const shadows = [l.shadow && { y: 12, ...l.shadow }, l.glow && { x: 0, y: 0, blur: l.glow.blur ?? 40, color: l.glow.color || '#fff' }].filter(Boolean), filter = cssFilter(l.filter), ml = l.matte && getLayer(doc, l.matte);
    const multi = ['group', 'chart', 'line', 'icon', 'path', 'pattern', 'character', 'decor', 'prop'].includes(l.type) || (o.fill && o.stroke) || o.box;
    if (shadows.length || filter || blur > .05 || ml || (o.blend && o.blend !== 'normal') || (op < 1 && multi)) {
      const base = g.m, im = inv(M);
      g.group({ alpha: op, blend: o.blend, blur, filter, shadows, matteInvert: l.matteInvert, matte: ml ? mg => { mg.m = mul(base, im); layer(mg, ml, pt0, pdur, null, true); } : null }, body);
    } else { g.alpha *= op; body(g); }
    g.restore();
  };
  for (const l of kids.get('') || []) if (!mattes.has(l.id)) layer(g, l, t, doc.duration, null);
}

// Dessine dans un canvas à l'échelle voulue
export function renderTo(canvas, doc, t, env, scale = 1) {
  const w = Math.max(1, Math.round(doc.width * scale)), h = Math.max(1, Math.round(doc.height * scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const x = canvas.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, w, h);
  const sx = w / doc.width, sy = h / doc.height; env.unit = [1 / sx, 0, 0, 1 / sy, 0, 0];
  x.save(); renderFrame(new CanvasG(x, [sx, 0, 0, sy, 0, 0]), doc, t, env); x.restore();
}
