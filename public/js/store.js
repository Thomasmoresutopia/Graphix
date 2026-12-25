// État de l'éditeur et synchronisation avec le serveur local.
import { applyOp, newDoc, evalLayer, getLayer, uid } from './core.js';
import { expand } from './scenes.js';
import { WEB_OPS, expandWeb } from './web.js';
export const CLIENT = uid('w');
export const S = { doc: newDoc(), id: '', rev: 0, sel: [], time: 0, playing: false, hist: {}, settings: {}, agents: [], templates: [], busy: false, icons: null };
const subs = {};
export const on = (ev, fn) => (subs[ev] ||= []).push(fn);
export const emit = (ev, d) => (subs[ev] || []).forEach(f => f(d));
export const $ = (s, r = document) => r.querySelector(s);
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v == null || v === false) continue; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else if (k === 'value' || k === 'checked' || k === 'selected') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
export const icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); for (const d of S.icons?.[n]?.[0] || []) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); } return s; };

const MACROS = new Set(['shot', 'cast', 'beat', 'music', 'voiced']);
export async function post(url, data = {}) {
  const r = await fetch(url, { method: 'POST', body: JSON.stringify({ ...data, client: CLIENT }) }), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Le moteur ne répond pas'); return j;
}
let chain = Promise.resolve(), pending = new Map(), flushT;
// Applique tout de suite à l'écran, puis envoie au serveur (glissers regroupés).
export function commit(ops, { label = 'Modification', merge = null, live = false } = {}) {
  const w = [], flat = []; for (const op of ops) for (const o of WEB_OPS.has(op.op) ? expandWeb(S.doc, op, S.brand) : MACROS.has(op.op) || (op.op === 'doc' && op.refit) ? expand(S.doc, op, S.brand) : [op]) { applyOp(S.doc, o, w); flat.push(o); } ops = flat; if (w.length) console.warn(w); emit('doc', { local: true });
  const send = () => { chain = chain.then(() => post('/api/ops', { ops, label, merge })).catch(e => { toast(e.message); resync(); }); };
  if (!live) { flush(); send(); return; }
  for (const op of ops) { const k = op.op + (op.id || ''); const p = pending.get(k); if (p && op.set) p.op = { ...op, set: deep(p.op.set, op.set) }; else pending.set(k, { op, label, merge }); }
  flushT ||= setTimeout(flush, 60);
}
const deep = (a, b) => { const o = { ...a, ...b }; for (const k of ['keys', 'enter', 'exit', 'loop', 'shadow', 'filter', 'box', 'glow']) if (a[k] && b[k] && typeof a[k] === 'object' && typeof b[k] === 'object') o[k] = { ...a[k], ...b[k] }; return o; };
export function flush() { clearTimeout(flushT); flushT = null; if (!pending.size) return; const l = [...pending.values()]; pending = new Map(); chain = chain.then(() => post('/api/ops', { ops: l.map(x => x.op), label: l[0].label, merge: l[0].merge })).catch(e => toast(e.message)); }
export async function resync() { const s = await fetch('/api/state').then(r => r.json()); take(s, s.id !== S.id ? 'open' : 'sync'); }
export function take(s, why) { S.doc = s.doc; S.rev = s.rev; const sw = s.id !== S.id || why === 'open'; S.id = s.id; S.hist = { undo: s.undo, redo: s.redo }; S.sel = sw ? [] : S.sel.filter(i => getLayer(S.doc, i)); if (sw) { S.time = 0; emit('open'); } emit('doc', { why }); emit('sel'); }
export const history = async dir => { flush(); await chain; const r = await post('/api/history', { dir }); if (!r.label) toast(dir === 'undo' ? 'Rien à annuler' : 'Rien à rétablir'); };

export function select(ids, remote) { S.sel = ids.filter(i => getLayer(S.doc, i)); emit('sel'); if (!remote) sendView(); }
let vt; export function sendView() { clearTimeout(vt); vt = setTimeout(() => post('/api/view', { selection: S.sel, time: S.time, page: S.page, el: S.el?.id }).catch(() => { }), 120); }
export function seek(t, keep) { S.time = Math.max(0, Math.min(S.doc.duration, t)); emit('time', { seek: true }); if (!keep) sendView(); }

// Début absolu d'un calque (les groupes décalent leurs enfants)
export function absStart(l) { let t = 0; for (let i = 0; l && i < 20; i++) { t += l.start || 0; l = l.parent && getLayer(S.doc, l.parent); } return t; }
export const localTime = l => S.time - absStart(l);
export const live = l => evalLayer(l, localTime(l));
// Modifie une propriété ; si elle est animée, pose une image clé à la tête de lecture.
export function setOp(l, prop, v) {
  const k = l.keys?.[prop]; if (!k?.length) return { op: 'update', id: l.id, set: { [prop]: v } };
  const t = +Math.max(0, localTime(l)).toFixed(3), i = k.findIndex(q => Math.abs(q.t - t) < .02), n = i >= 0 ? k.map((q, j) => j === i ? { ...q, v } : q) : [...k, { t, v, ease: 'inOut' }];
  return { op: 'update', id: l.id, set: { keys: { [prop]: n } } };
}
export function toast(msg, action, ms = 4500) { const t = h('div', { class: 'toast' }, h('span', {}, msg)); if (action) t.append(h('button', { onclick: () => { action[1](); t.remove(); } }, action[0])); $('#toasts').append(t); setTimeout(() => t.remove(), action ? 9000 : ms); return t; }

export function connect(handlers) {
  const es = new EventSource('/api/events?id=' + CLIENT + (S.me ? '&nom=' + encodeURIComponent(S.me) : '')); let down;
  es.addEventListener('hello', e => { const d = JSON.parse(e.data); down?.remove(); down = null; if (d.rev !== S.rev || d.id !== S.id) resync(); });
  es.onerror = () => { down ||= toast('Le moteur de Graphix est arrêté. Relancez l’application, cette page se reconnectera.', null, 1e9); };
  es.addEventListener('ops', e => { const d = JSON.parse(e.data); S.hist = { undo: d.undo, redo: d.redo }; if (d.rev !== S.rev + 1) { S.rev = d.rev; if (!pending.size) return resync(); } S.rev = d.rev; if (d.origin !== CLIENT) { for (const op of d.ops) applyOp(S.doc, op); S.sel = S.sel.filter(i => getLayer(S.doc, i)); emit('doc', { origin: d.origin }); } else emit('hist'); });
  es.addEventListener('doc', e => { const d = JSON.parse(e.data); take(d, d.why); });
  for (const k in handlers) es.addEventListener(k, e => handlers[k](JSON.parse(e.data)));
}
export const say = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
