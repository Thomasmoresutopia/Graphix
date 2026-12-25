// Canevas : affichage, sélection et manipulation directe.
import { S, on, emit, $, h, commit, select, setOp, live, absStart, localTime, toast } from './store.js';
import { getLayer, descendants, uid, clamp } from './core.js';
import { env, tick, isDirty, redraw, renderTo } from './player.js';
import { pt, inv, mul, layoutText } from './render.js';

const stage = $('#stage'), view = $('#view'), over = $('#over'), ox = over.getContext('2d'); let Z = 1, X = 0, Y = 0, fit = true, dpr = 1, inGroup = null, guides = [], drag = null, marquee = null, hover = null;
export function layoutStage() {
  const w = stage.clientWidth, H = stage.clientHeight, d = S.doc; dpr = Math.min(2, devicePixelRatio || 1);
  if (fit) { Z = Math.max(.02, Math.min((w - 72) / d.width, (H - 56) / d.height)); X = (w - d.width * Z) / 2; Y = (H - d.height * Z) / 2; }
  view.style.width = d.width * Z + 'px'; view.style.height = d.height * Z + 'px'; view.style.transform = `translate(${X}px,${Y}px)`; over.width = w * dpr; over.height = H * dpr; redraw();
}
export function zoomTo(z, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) { z = clamp(z, .03, 8); X = cx - (cx - X) * z / Z; Y = cy - (cy - Y) * z / Z; Z = z; fit = false; layoutStage(); }
export const zoomFit = () => { fit = true; layoutStage(); }; export const getZoom = () => Z;
new ResizeObserver(layoutStage).observe(stage);
const toDoc = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left - X) / Z, (e.clientY - r.top - Y) / Z]; };
const scr = p => [p[0] * Z + X, p[1] * Z + Y];

// Crayon : chaque trait devient un tracé lissé, que l'on peut animer et régler comme le reste
let pen = null; export const pencilOn = () => !!pen;
export function pencil(on = !pen) { pen = on ? { pts: null, ids: [] } : null; stage.classList.toggle('pen', !!pen); over.style.cursor = pen ? 'crosshair' : 'default'; if (pen) { select([]); hover = null; toast('Dessinez sur la scène. Échap pour finir.'); } redraw(); }
const penLook = () => { const d = S.doc, bg = typeof d.background === 'string' ? d.background : '', last = getLayer(d, pen?.ids.at(-1)); return { stroke: last?.stroke || (d.palette || []).find(c => c !== bg) || '#257de0', strokeWidth: last?.strokeWidth || Math.max(3, Math.round(Math.min(d.width, d.height) / 108)) }; };
export function smooth(p, tol) { // simplification puis courbes passant par le milieu des points
  const far = (a, b) => { let m = 0, k = 0; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], L = Math.hypot(dx, dy); for (let i = a + 1; i < b; i++) { const q = L < 1e-6 ? Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]) : Math.abs(dy * (p[i][0] - p[a][0]) - dx * (p[i][1] - p[a][1])) / L; if (q > m) { m = q; k = i; } } return [m, k]; }, keep = new Set([0, p.length - 1]), todo = [[0, p.length - 1]];
  while (todo.length) { const [a, b] = todo.pop(), [m, k] = far(a, b); if (m > tol) { keep.add(k); todo.push([a, k], [k, b]); } } return [...keep].sort((a, b) => a - b).map(i => p[i]);
}
function penEnd() {
  let raw = pen.pts; pen.pts = null; if (!raw) return; for (let k = 0; k < 2; k++) raw = raw.map((p, i) => i && i < raw.length - 1 ? [(raw[i - 1][0] + 2 * p[0] + raw[i + 1][0]) / 4, (raw[i - 1][1] + 2 * p[1] + raw[i + 1][1]) / 4] : p); const look = penLook(), n = v => Math.round(v * 10) / 10, q = smooth(raw, .8 / Z), xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0), r = q.map(([x, y]) => [x - x0, y - y0]), at = i => r[Math.max(0, Math.min(r.length - 1, i))], len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, tan = i => { const a = at(i - 1), b = at(i), c = at(i + 1), L = len(a, b) + len(b, c); return [(c[0] - a[0]) / L, (c[1] - a[1]) / L]; };
  let d = `M${n(r[0][0])} ${n(r[0][1])}`; if (r.length < 2) d += 'l.1 0'; for (let i = 0; i < r.length - 1; i++) { const a = at(i), b = at(i + 1), k = len(a, b) / 3, u = tan(i), v = tan(i + 1); d += `C${[a[0] + u[0] * k, a[1] + u[1] * k, b[0] - v[0] * k, b[1] - v[1] * k, b[0], b[1]].map(n).join(' ')}`; }
  const id = uid('p'), t = Math.min(S.time, Math.max(0, S.doc.duration - 1)); pen.ids.push(id); commit([{ op: 'add', layer: { id, type: 'path', name: 'Dessin', start: t < .1 ? 0 : +t.toFixed(2), d, viewBox: [0, 0, n(w), n(h)], w: n(w), h: n(h), x: n(x0 + w / 2), y: n(y0 + h / 2), ...look, cap: 'round' } }], { label: 'Dessiner' });
}

function frame() {
  requestAnimationFrame(frame); tick(); if (!S.playing && !isDirty()) return; isDirty(); if (env.exact) return;
  env.boxes = {}; try { renderTo(view, S.doc, S.time, env, Math.min(2, Z * dpr, 2600 / Math.max(S.doc.width, S.doc.height))); } catch (e) { console.error(e); } overlay();
}
export const start = () => { layoutStage(); requestAnimationFrame(frame); };
const corners = b => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(p => pt(b.m, ...p));
function overlay() {
  ox.setTransform(dpr, 0, 0, dpr, 0, 0); ox.clearRect(0, 0, over.width, over.height); if (S.playing) return; const css = getComputedStyle(document.documentElement).getPropertyValue('--sel'); ox.strokeStyle = css; ox.lineWidth = 1.5;
  const box = b => { const c = corners(b).map(scr); ox.beginPath(); c.forEach((p, i) => i ? ox.lineTo(...p) : ox.moveTo(...p)); ox.closePath(); ox.stroke(); return c; };
  if (hover && !S.sel.includes(hover) && env.boxes[hover] && !drag) { ox.globalAlpha = .55; box(env.boxes[hover]); ox.globalAlpha = 1; }
  for (const id of S.sel) { const b = env.boxes[id]; if (b) box(b); const l = getLayer(S.doc, id); if (l?.keys?.x || l?.keys?.y || l?.along) path(l); }
  if (S.sel.length === 1 && env.boxes[S.sel[0]] && !getLayer(S.doc, S.sel[0])?.locked) for (const k of handles(S.sel[0])) { ox.fillStyle = k.k === 'rot' ? css : '#fff'; ox.beginPath(); k.k === 'rot' || k.k.length === 2 ? ox.arc(k.p[0], k.p[1], 4.5, 0, 7) : ox.rect(k.p[0] - 3.5, k.p[1] - 3.5, 7, 7); ox.fill(); ox.stroke(); }
  ox.strokeStyle = '#ff3ea5'; ox.lineWidth = 1; for (const [a, v] of guides) { ox.beginPath(); if (a === 'x') { ox.moveTo(v * Z + X, Y); ox.lineTo(v * Z + X, Y + S.doc.height * Z); } else { ox.moveTo(X, v * Z + Y); ox.lineTo(X + S.doc.width * Z, v * Z + Y); } ox.stroke(); }
  if (pen?.pts) { const k = penLook(); ox.strokeStyle = k.stroke; ox.lineWidth = k.strokeWidth * Z; ox.lineCap = ox.lineJoin = 'round'; ox.beginPath(); pen.pts.map(scr).forEach((p, i) => i ? ox.lineTo(...p) : ox.moveTo(...p)); ox.stroke(); }
  if (marquee) { ox.strokeStyle = css; ox.fillStyle = css; const [a, b] = marquee.map(scr); ox.globalAlpha = .12; ox.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ox.globalAlpha = 1; ox.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
}
function path(l) { // trajectoire en pointillés
  if (l.parent || S.doc.camera || l.type === 'character') return; const pts = []; if (l.along) pts.push(...l.along.points); else { const ks = [...(l.keys.x || []), ...(l.keys.y || [])].map(k => k.t); const a = Math.min(...ks), b = Math.max(...ks); for (let i = 0; i <= 40; i++) { const o = liveAt(l, a + (b - a) * i / 40); pts.push([o.x, o.y]); } } ox.save(); ox.setLineDash([4, 4]); ox.beginPath(); pts.forEach((p, i) => i ? ox.lineTo(...scr(p)) : ox.moveTo(...scr(p))); ox.stroke(); ox.restore();
}
import { evalLayer } from './core.js'; const liveAt = (l, t) => evalLayer(l, t);

function handles(id) {
  const b = env.boxes[id], l = getLayer(S.doc, id); if (!b || !l || l.shot) return []; const P = (u, v) => scr(pt(b.m, b.x + b.w * u, b.y + b.h * v)), L = [['nw', 0, 0], ['ne', 1, 0], ['se', 1, 1], ['sw', 0, 1]], sides = ['text', 'counter'].includes(l.type) ? [['w', 0, .5], ['e', 1, .5]] : ['character', 'prop', 'group', 'line', 'counter'].includes(l.type) ? [] : [['n', .5, 0], ['e', 1, .5], ['s', .5, 1], ['w', 0, .5]];
  const r = [...L, ...sides].map(([k, u, v]) => ({ k, u, v, p: P(u, v) })), t = P(.5, 0), c = P(.5, .5), d = Math.hypot(t[0] - c[0], t[1] - c[1]) || 1, up = d > 2 ? [(t[0] - c[0]) / d, (t[1] - c[1]) / d] : [0, -1]; r.push({ k: 'rot', p: [t[0] + up[0] * 24, t[1] + up[1] * 24] }); return r;
}
const topOf = id => { let l = getLayer(S.doc, id); while (l?.parent && l.parent !== inGroup && !(getLayer(S.doc, l.parent)?.shot && l.type !== 'decor')) l = getLayer(S.doc, l.parent); return l?.id; };
function hit(p, deep) {
  for (let i = S.doc.layers.length - 1; i >= 0; i--) { const l = S.doc.layers[i], b = env.boxes[l.id]; if (!b || l.locked || l.type === 'group' || b.op < .02) continue; const pad = 5 / Z / Math.max(.05, Math.hypot(b.m[0], b.m[1])), q = pt(inv(b.m), ...p); if (q[0] < b.x - pad || q[1] < b.y - pad || q[0] > b.x + b.w + pad || q[1] > b.y + b.h + pad) continue; if (l.type === 'ellipse' && ((q[0] - b.x - b.w / 2) / (b.w / 2 + pad)) ** 2 + ((q[1] - b.y - b.h / 2) / (b.h / 2 + pad)) ** 2 > 1) continue; const full = b.w >= S.doc.width && b.h >= S.doc.height && ['pattern', 'rect', 'image', 'video'].includes(l.type); const id = deep ? l.id : topOf(l.id); if (full && !S.sel.includes(id) && !deep) { continue; } return id; }
  return null;
}
over.addEventListener('dblclick', e => { if (pen) return; const id = hit(toDoc(e), true), l = getLayer(S.doc, id); if (!l) { inGroup = null; return; } if (l.parent && !S.sel.includes(id)) { inGroup = l.parent; select([id]); return; } if (l.type === 'text') editText(l); });
over.addEventListener('pointermove', e => { if (pen?.pts) { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = toDoc(q), l = pen.pts.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) * Z > 1.5) pen.pts.push(p); } redraw(); return; } if (drag || pen) return; const r = stage.getBoundingClientRect(), m = [e.clientX - r.left, e.clientY - r.top], k = S.sel.length === 1 && handles(S.sel[0]).find(k => Math.hypot(k.p[0] - m[0], k.p[1] - m[1]) < 9), id = k ? null : hit(toDoc(e)); over.style.cursor = k ? (k.k === 'rot' ? 'grab' : { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' }[k.k]) : id ? 'move' : 'default'; if (id !== hover) { hover = id; redraw(); } });
over.addEventListener('pointerdown', e => {
  $('#inline')?.blur(); stage.focus(); const r = stage.getBoundingClientRect(), m = [e.clientX - r.left, e.clientY - r.top], p = toDoc(e); over.setPointerCapture(e.pointerId);
  if (e.button === 1 || e.altKey && e.button === 0 && !hit(p)) { drag = { pan: [X - m[0], Y - m[1]] }; fit = false; return; } if (e.button) return;
  if (pen) { pen.pts = [p]; redraw(); return; }
  const k = S.sel.length === 1 && !getLayer(S.doc, S.sel[0])?.locked && handles(S.sel[0]).find(k => Math.hypot(k.p[0] - m[0], k.p[1] - m[1]) < 9), key = 'turn-' + uid('d');
  if (k) { const l = getLayer(S.doc, S.sel[0]), o = live(l), b = env.boxes[l.id], c = pt(b.m, b.x + b.w / 2, b.y + b.h / 2); drag = { k, l: structuredClone(l), o, b: { ...b }, c, p, key, par: parentM(l) }; return; }
  let id = hit(p); if (!id) { inGroup = null; if (!e.shiftKey) select([]); drag = { mq: p }; return; }
  if (e.shiftKey) { select(S.sel.includes(id) ? S.sel.filter(i => i !== id) : [...S.sel, id]); return; } if (!S.sel.includes(id)) select([id]);
  if (e.altKey) duplicate(false); drag = { move: S.sel.map(i => getLayer(S.doc, i)).filter(l => !l.locked && !l.shot).map(l => ({ l, o: live(l), im: inv(parentM(l)) })), p, key, sn: snaps(S.sel), bb: bbox(S.sel) };
});
function parentM(l) { const b = env.boxes[l.id]; if (b?.pm) return b.pm; if (l.parent && env.boxes[l.parent]) return env.boxes[l.parent].m; if (!b) return [1, 0, 0, 1, 0, 0]; if (!S.doc.camera) return [1, 0, 0, 1, 0, 0]; const o = live(l), c = Math.cos(o.rotation * Math.PI / 180), s = Math.sin(o.rotation * Math.PI / 180), M = [c * o.scale * o.scaleX, s * o.scale * o.scaleX, -s * o.scale * o.scaleY, c * o.scale * o.scaleY, o.x, o.y]; return mul(b.m, inv(M)); }
const bbox = ids => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const i of ids) if (env.boxes[i]) for (const p of corners(env.boxes[i])) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };
function snaps(ids) { const W = S.doc.width, H = S.doc.height, xs = [0, W / 2, W], ys = [0, H / 2, H], skip = new Set(ids.flatMap(i => [i, ...descendants(S.doc, i)])); for (const l of S.doc.layers) if (!skip.has(l.id) && env.boxes[l.id] && !l.parent) { const [a, b, c, d] = bbox([l.id]); xs.push(a, (a + c) / 2, c); ys.push(b, (b + d) / 2, d); } return [xs, ys]; }
over.addEventListener('pointermove', e => {
  if (!drag) return; const r = stage.getBoundingClientRect(), p = toDoc(e);
  if (drag.pan) { X = drag.pan[0] + e.clientX - r.left; Y = drag.pan[1] + e.clientY - r.top; layoutStage(); return; }
  if (drag.mq) { marquee = [drag.mq, p]; const a = [Math.min(p[0], drag.mq[0]), Math.min(p[1], drag.mq[1])], b = [Math.max(p[0], drag.mq[0]), Math.max(p[1], drag.mq[1])]; if ((b[0] - a[0]) * Z > 4) { const ids = S.doc.layers.filter(l => !l.locked && !l.parent && env.boxes[l.id]).filter(l => { const q = bbox([l.id]); return q[0] >= a[0] && q[1] >= a[1] && q[2] <= b[0] && q[3] <= b[1]; }).map(l => l.id); if (ids.join() !== S.sel.join()) select(ids); } redraw(); return; }
  let dx = p[0] - drag.p[0], dy = p[1] - drag.p[1]; const round = v => Math.round(v * 10) / 10;
  if (drag.move) {
    if (!drag.moved && Math.hypot(dx, dy) * Z < 3) return; drag.moved = true; if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; guides = [];
    if (!e.ctrlKey && !e.metaKey) { const B = drag.bb, T = 6 / Z, sn = (vals, list, d) => { let best = null; for (const v of vals) for (const s of list) { const q = s - (v + d); if (Math.abs(q) < T && (!best || Math.abs(q) < Math.abs(best[0]))) best = [q, s]; } return best; }; const sx = sn([B[0], (B[0] + B[2]) / 2, B[2]], drag.sn[0], dx), sy = sn([B[1], (B[1] + B[3]) / 2, B[3]], drag.sn[1], dy); if (sx) { dx += sx[0]; guides.push(['x', sx[1]]); } if (sy) { dy += sy[0]; guides.push(['y', sy[1]]); } }
    commit(drag.move.map(({ l, o, im }) => { const q = [im[0] * dx + im[2] * dy, im[1] * dx + im[3] * dy], a = setOp(getLayer(S.doc, l.id), 'x', round(o.x + q[0])), b = setOp(getLayer(S.doc, l.id), 'y', round(o.y + q[1])); return { op: 'update', id: l.id, set: { ...a.set, ...b.set, ...(a.set.keys || b.set.keys ? { keys: { ...a.set.keys, ...b.set.keys } } : {}) } }; }), { label: 'Déplacer', merge: drag.key, live: true }); return;
  }
  const { k, l, o, b, c } = drag, cur = getLayer(S.doc, l.id); if (!cur) return; let set = {};
  const put = (prop, v) => { const q = setOp(cur, prop, v).set; if (q.keys) set.keys = { ...set.keys, ...q.keys }; else Object.assign(set, q); };
  if (k.k === 'rot') { let a = Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(drag.p[1] - c[1], drag.p[0] - c[0]); let v = o.rotation + a * 180 / Math.PI; if (e.shiftKey) v = Math.round(v / 15) * 15; put('rotation', round(((v + 540) % 360) - 180)); }
  else {
    const im = inv(b.m), q0 = pt(im, ...drag.p), q = pt(im, ...p), sx = k.u === .5 ? 0 : k.u ? 1 : -1, sy = k.v === .5 ? 0 : k.v ? 1 : -1; let nw = Math.max(4, b.w + (q[0] - q0[0]) * sx * (e.altKey ? 2 : 1)), nh = Math.max(4, b.h + (q[1] - q0[1]) * sy * (e.altKey ? 2 : 1)); const corner = k.k.length === 2, txt = ['text', 'counter'].includes(l.type), prop = corner && (txt || ['group', 'line', 'chart', 'icon', 'image', 'video', 'path'].includes(l.type) !== e.shiftKey);
    let f = prop || txt ? Math.max(nw / b.w, nh / b.h) : 1; if (corner && (prop || txt)) { f = Math.abs(nw / b.w - 1) > Math.abs(nh / b.h - 1) ? nw / b.w : nh / b.h; nw = b.w * f; nh = b.h * f; }
    if (txt && corner) { put('size', Math.max(4, round(o.size * f))); if (o.w) put('w', round(o.w * f)); if (l.box?.pad) set.box = { pad: l.box.pad * f }; } else if (txt) { put('w', round(nw)); nh = b.h; } else if (['group', 'line'].includes(l.type)) put('scale', +(o.scale * f).toFixed(4)); else { if (sx || prop) put('w', round(nw)); if (sy || prop) put('h', round(nh)); if (l.type === 'chart' && corner) put('size', round(o.size * f)); }
    if (!e.altKey && !['group', 'line'].includes(l.type)) { const ax = sx * (nw - b.w) / 2, ay = sy * (nh - b.h) / 2, m = mul(inv(drag.par), b.m), d = [m[0] * ax + m[2] * ay, m[1] * ax + m[3] * ay]; put('x', round(o.x + d[0])); put('y', round(o.y + d[1])); }
  }
  commit([{ op: 'update', id: l.id, set }], { label: k.k === 'rot' ? 'Pivoter' : 'Redimensionner', merge: drag.key, live: true });
});
const end = () => { if (pen?.pts) penEnd(); drag = null; marquee = null; guides = []; redraw(); }; over.addEventListener('pointerup', end); over.addEventListener('pointercancel', end);
over.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoomTo(Z * Math.exp(-e.deltaY * .0022 * (e.deltaMode ? 20 : 1)), e.clientX - r.left, e.clientY - r.top); else { fit = false; X -= e.shiftKey ? e.deltaY : e.deltaX; Y -= e.shiftKey ? 0 : e.deltaY; layoutStage(); } }, { passive: false });
over.addEventListener('contextmenu', e => { e.preventDefault(); const id = hit(toDoc(e)); if (id && !S.sel.includes(id)) select([id]); emit('context', { x: e.clientX, y: e.clientY }); });

export function editText(l) {
  const b = env.boxes[l.id]; if (!b) return; const o = live(l), k = Math.hypot(b.m[0], b.m[1]), L = layoutText(o, o.text), ta = h('textarea', { id: 'inline', spellcheck: 'false' }), p = scr(pt(b.m, b.x, b.y));
  ta.value = l.text; Object.assign(ta.style, { left: p[0] + 'px', top: p[1] + 'px', width: Math.max(b.w + o.size * .6, 60) + 'px', height: b.h + o.size * .2 + 'px', transform: `scale(${k * Z}) rotate(${Math.atan2(b.m[1], b.m[0])}rad)`, font: L.font, lineHeight: L.lh + 'px', letterSpacing: L.ls + 'px', textAlign: o.align, color: typeof o.fill === 'string' ? o.fill : 'inherit', textTransform: o.upper ? 'uppercase' : 'none' });
  const was = l.text, key = 'turn-' + uid('t'); stage.append(ta); ta.focus(); ta.select(); env.editing = l.id; redraw();
  ta.oninput = () => { ta.style.height = ta.scrollHeight + 'px'; }; ta.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { ta.value = was; ta.blur(); } if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ta.blur(); };
  ta.onblur = () => { const v = ta.value; ta.remove(); env.editing = null; redraw(); if (v !== was) commit([{ op: 'update', id: l.id, set: { text: v } }], { label: 'Texte', merge: key }); };
}
export function duplicate(shift = true) { const map = new Map(), ops = []; const all = new Set(S.sel.flatMap(i => [i, ...descendants(S.doc, i)])); for (const l of S.doc.layers) if (all.has(l.id)) map.set(l.id, uid(l.type[0])); for (const l of S.doc.layers) if (map.has(l.id)) { const c = structuredClone(l); c.id = map.get(l.id); if (map.has(l.parent)) c.parent = map.get(l.parent); else if (shift) { c.x += 30; c.y += 30; } if (map.has(l.matte)) c.matte = map.get(l.matte); ops.push({ op: 'add', layer: c }); } if (!ops.length) return; const n = S.sel.map(i => map.get(i)); commit(ops, { label: 'Dupliquer' }); select(n); }
let clip = null; export const copy = () => { const all = new Set(S.sel.flatMap(i => [i, ...descendants(S.doc, i)])); clip = S.doc.layers.filter(l => all.has(l.id)).map(l => structuredClone(l)); return clip.length; };
export function paste() { if (!clip?.length) return; const map = new Map(clip.map(l => [l.id, uid(l.type[0])])); commit(clip.map(l => ({ op: 'add', layer: { ...structuredClone(l), id: map.get(l.id), parent: map.get(l.parent) || (getLayer(S.doc, l.parent) ? l.parent : undefined), matte: map.get(l.matte) || l.matte } })), { label: 'Coller' }); select([...map.values()].filter(i => !map.has(getLayer(S.doc, i)?.parent) && ![...map.values()].includes(getLayer(S.doc, i)?.parent))); }
export function groupSel() { const ls = S.sel.map(i => getLayer(S.doc, i)).filter(l => l && !l.parent); if (ls.length < 1) return; const [a, b, c, d] = bbox(S.sel), cx = isFinite(a) && a < c ? Math.round((a + c) / 2) : S.doc.width / 2, cy = isFinite(b) && b < d ? Math.round((b + d) / 2) : S.doc.height / 2, st = Math.min(...ls.map(l => l.start)), en = Math.max(...ls.map(l => l.start + l.dur)), id = uid('g'), shift = (l, p, v) => ({ [p]: l[p] - v, ...(l.keys?.[p] ? { keys: { ...l.keys, [p]: l.keys[p].map(k => ({ ...k, v: k.v - v })) } } : {}) });
  commit([{ op: 'add', index: Math.max(...ls.map(l => S.doc.layers.indexOf(l))) + 1, layer: { id, type: 'group', x: cx, y: cy, start: st, dur: en - st } }, ...ls.map(l => { const X = shift(l, 'x', cx), Yy = shift(l, 'y', cy); return { op: 'update', id: l.id, set: { parent: id, start: l.start - st, ...X, ...Yy, ...(X.keys || Yy.keys ? { keys: { ...(X.keys || {}), ...(Yy.keys ? { y: Yy.keys.y } : {}) } } : {}) } }; })], { label: 'Grouper' }); select([id]); }
export function ungroup() { const g = getLayer(S.doc, S.sel[0]); if (g?.type !== 'group') return; const kids = S.doc.layers.filter(l => l.parent === g.id), r = (g.rotation || 0) * Math.PI / 180, s = g.scale ?? 1; commit([...kids.map(l => ({ op: 'update', id: l.id, set: { parent: g.parent || null, x: +(g.x + (l.x * Math.cos(r) - l.y * Math.sin(r)) * s).toFixed(2), y: +(g.y + (l.x * Math.sin(r) + l.y * Math.cos(r)) * s).toFixed(2), scale: (l.scale ?? 1) * s, rotation: (l.rotation || 0) + (g.rotation || 0), start: l.start + g.start } })), { op: 'remove', id: g.id }], { label: 'Dissocier' }); select(kids.map(l => l.id)); }
export function align(k) { const W = S.doc.width, H = S.doc.height, m = Math.round(Math.min(W, H) * .07), many = S.sel.length > 1, R = many ? bbox(S.sel) : ['left', 'right', 'top', 'bottom'].includes(k) ? [m, m, W - m, H - m] : [0, 0, W, H]; const ops = []; for (const id of S.sel) { const l = getLayer(S.doc, id), b = env.boxes[id]; if (!b) continue; const q = bbox([id]), o = live(l); let dx = 0, dy = 0; if (k === 'left') dx = R[0] - q[0]; if (k === 'right') dx = R[2] - q[2]; if (k === 'cx') dx = (R[0] + R[2] - q[0] - q[2]) / 2; if (k === 'top') dy = R[1] - q[1]; if (k === 'bottom') dy = R[3] - q[3]; if (k === 'cy') dy = (R[1] + R[3] - q[1] - q[3]) / 2; if (dx) ops.push(setOp(l, 'x', Math.round(o.x + dx))); if (dy) ops.push(setOp(l, 'y', Math.round(o.y + dy))); } if (ops.length) commit(ops, { label: 'Aligner' }); }
on('sel', () => { redraw(); if (!S.sel.some(i => getLayer(S.doc, i)?.parent)) inGroup = null; }); let size = ''; on('doc', () => { const s = S.doc.width + 'x' + S.doc.height; if (s !== size) { size = s; fit = true; layoutStage(); } }); on('open', () => { fit = true; inGroup = null; layoutStage(); }); on('play', redraw);
