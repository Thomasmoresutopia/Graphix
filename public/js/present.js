// Présentation plein écran depuis l'éditeur, et liaison avec la fenêtre de l'orateur.
import { S, $, h, toast, flush, seek } from './store.js';
import { Show, controls } from './show.js';
import { mediaUrl, pause } from './player.js';

let cur = null; export const presenting = () => !!cur;
const net = new BroadcastChannel('volubile-presentation');
const state = () => cur && net.postMessage({ type: 'state', i: cur.show.i, t: cur.show.t, playing: cur.show.playing, black: cur.show.black, auto: cur.show.auto, began: cur.began });
net.onmessage = ({ data }) => { if (!cur) return; if (data.type === 'hello') { net.postMessage({ type: 'doc', doc: cur.doc, id: S.id }); state(); } else if (data.type === 'cmd') command(data.cmd, data.arg); };
function command(c, a) { const s = cur?.show; if (!s) return; if (c === 'next') s.next(); if (c === 'prev') s.prev(); if (c === 'goto') s.goto(a, true); if (c === 'black') s.toggleBlack(); if (c === 'auto') s.toggleAuto(); if (c === 'exit') stop(); }
// Ordres de l'orateur à la voix. Pendant une présentation, tout le reste est ignoré : rien ne part chez l'agent.
export function spoken(t) { const s = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.!?]/g, '').trim(); if (/^(la )?(suite|suivant|suivante|page suivante|diapo suivante|etape suivante|on continue)$/.test(s)) command('next'); else if (/^(precedent|precedente|page precedente|retour|reviens en arriere|etape precedente)$/.test(s)) command('prev'); else if (/^ecran noir$/.test(s)) command('black'); else if (/^(fin de la presentation|quitte la presentation|arrete la presentation)$/.test(s)) command('exit'); const m = s.match(/^(?:va a |page |etape )+(\d+)$/); if (m) command('goto', +m[1] - 1); }
export const quick = t => /^(suivant|suivante|page suivante|précédent|page précédente|écran noir)[.!]?$/i.test(t.trim());

export async function present({ from = 0, notes = false } = {}) {
  if (cur) return; pause(); flush(); const doc = structuredClone(S.doc), canvas = h('canvas'), count = h('div', { class: 'count' }), el = h('div', { id: 'show', style: { background: typeof doc.background === 'string' ? doc.background : '#000' } }, canvas, count); canvas.style.aspectRatio = `${doc.width}/${doc.height}`; document.body.append(el);
  const fit = () => { const k = Math.min(innerWidth / doc.width, innerHeight / doc.height); canvas.style.width = doc.width * k + 'px'; canvas.style.height = doc.height * k + 'px'; show.dirty = true; }; let ct;
  const show = new Show({ doc, canvas, url: mediaUrl, icons: S.icons, onchange: () => { state(); count.textContent = `${show.i + 1} / ${show.steps.length}`; count.classList.add('on'); clearTimeout(ct); ct = setTimeout(() => count.classList.remove('on'), 1200); } });
  cur = { show, el, doc, began: Date.now() }; addEventListener('resize', fit); fit(); if (notes) openNotes(); else try { await el.requestFullscreen({ navigationUI: 'hide' }); } catch { }
  const off = controls(el, show, { exit: stop, extra: k => { if (k === 'o' || k === 'O') openNotes(); if (k === 'f' || k === 'F') document.fullscreenElement ? (cur.notes = true, document.exitFullscreen()) : el.requestFullscreen().catch(() => { }); } }), full = () => { if (!document.fullscreenElement && cur && !cur.notes) stop(); }; document.addEventListener('fullscreenchange', full);
  cur.end = () => { off(); removeEventListener('resize', fit); document.removeEventListener('fullscreenchange', full); clearTimeout(ct); }; await show.load(); if (!cur) return; show.goto(from, true); show.start(); net.postMessage({ type: 'doc', doc, id: S.id });
}
export function openNotes() { if (cur) cur.notes = true; const w = window.open('/orateur.html', 'volubile-orateur', 'width=1180,height=720'); if (!w) toast('La fenêtre de l’orateur a été bloquée par le navigateur.'); }
export function stop() { if (!cur) return; const c = cur; cur = null; net.postMessage({ type: 'end' }); c.end?.(); const t = c.show.t; c.show.stop(); if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); c.el.remove(); seek(Math.min(t, S.doc.duration)); }
