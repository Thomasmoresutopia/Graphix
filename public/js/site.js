// Le plan de travail des pages : l'aperçu réel dans un cadre d'appareil, et la barre des pages à la place de la timeline.
import { S, on, emit, $, h, icon, commit, post, toast } from './store.js';
import { compose, SCREENS, WEB, slug, setIcons, setStyles, find } from './web.js';
import { INSPECT } from './inspect.js';
import { mediaUrl } from './player.js';

const host = h('div', { id: 'site', hidden: true }), bar = h('section', { id: 'pagebar', hidden: true, 'aria-label': 'Pages' }); $('#stage').append(host); $('#timeline').after(bar);
export const isWeb = () => S.doc.kind === 'web'; export const page = () => S.doc.pages?.find(p => p.id === S.page) || S.doc.pages?.[0];
let cur = null, shown = '', scroll = 0, scale = 1, live = false, all = false, waits = new Map(), rid = 0;
const assetUrl = id => { const a = S.doc.assets[id]; return a ? mediaUrl(a) : ''; }, FONTS = '@import url(/fonts/fonts.css);';
const own = () => Object.values(S.doc.assets).filter(a => a.kind === 'font').map(a => `@font-face{font-family:"${a.family}";src:url(${mediaUrl(a)})}`).join('');
export const html = (p, o = {}) => compose(S.doc, p, { brand: S.brand, asset: assetUrl, fonts: FONTS + own(), ...o });
const size = () => { const s = SCREENS[S.doc.screen] || SCREENS.desktop; return s; };
export const tell = m => cur?.contentWindow?.postMessage(m, '*');
export const askPage = (what, ms = 4000) => new Promise((ok, ko) => { const id = ++rid; waits.set(id, ok); tell({ do: what, rid: id }); setTimeout(() => { if (waits.delete(id)) ko(new Error('La page n’a pas répondu.')); }, ms); });

const frameKind = k => ({ phone: 'phone', android: 'phone droid', tablet: 'tablet', laptop: 'laptop', desktop: 'browser', paper: 'paper', mail: 'paper' })[k] || 'browser';
export function layout() {
  if (!isWeb()) return; const [W, H] = size(), w = host.clientWidth, H0 = host.clientHeight, k = S.doc.screen, pad = /phone|android|tablet/.test(k) ? 22 : 0; if (!w) return;
  if (all) { const z = Math.min(.42, (H0 - 90) / H); for (const d of host.querySelectorAll('.mini')) { d.style.width = W * z + 'px'; d.style.height = H * z + 'px'; d.firstChild.style.cssText = `width:${W}px;height:${H}px;transform:scale(${z})`; } return; }
  const fits = /desktop|laptop/.test(k) ? Math.min(1, (w - 56) / W) : Math.min(1, (H0 - 40 - pad * 2) / H, (w - 40) / W); scale = /paper|mail/.test(k) ? Math.min(1.1, (w - 60) / W) : fits; const box = host.querySelector('.dv'); if (!box) return; const hh = /desktop|laptop|paper|mail/.test(k) ? (H0 - (/paper|mail/.test(k) ? 28 : 74)) / scale : H;
  box.className = 'dv ' + frameKind(k); box.style.width = W * scale + 'px'; box.style.height = hh * scale + 'px'; for (const f of box.querySelectorAll('iframe')) f.style.cssText = `width:${W}px;height:${hh}px;transform:scale(${scale})`;
}
new ResizeObserver(layout).observe(host);
// Le nouveau cadre se charge derrière l'ancien et le remplace quand il est prêt : aucun clignotement
let nextF = null; function load() {
  const p = page(); if (!p) return; let box = host.querySelector('.dv'); if (!box) { host.replaceChildren(box = h('div', { class: 'dv' })); cur = null; }
  nextF?.remove(); const f = h('iframe', { title: p.name, sandbox: 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox' }), keep = scroll; f.style.opacity = 0; f.srcdoc = html(p, { edit: INSPECT, still: !live }); nextF = f; box.append(f); layout(); f.style.opacity = 0;
  f.swap = () => { if (nextF !== f) return; nextF = null; const old = cur; cur = f; f.style.opacity = 1; tell({ do: 'scroll', y: keep }); setTimeout(() => old?.remove(), 60); tell({ do: 'live', on: live }); if (S.el && !live) tell({ do: 'sel', id: S.el.id }); pins(); }; setTimeout(() => f.swap(), 3000);
}
const sig = () => { const d = S.doc, p = page(); return JSON.stringify([p?.id, p?.html, p?.css, p?.head, p?.own, d.look, d.tweaks, d.web, d.screen, S.brand, d.name, Object.keys(d.assets).length]); };
export function refresh(force) {
  const w = isWeb(); document.body.classList.toggle('web', w); host.hidden = bar.hidden = !w; if (!w) { host.replaceChildren(); cur = nextF = null; shown = ''; S.el = null; return; } if (!page()) return; S.page = page().id; drawBar();
  if (all) { overview(); return; } const k = sig(); if (k === shown && !force && cur) { pins(); return; } shown = k; if (S.el && !find(page().html, S.el.id)) { S.el = null; emit('sel'); } load();
}
function overview() { const l = S.doc.pages; host.classList.add('all'); cur = null; host.replaceChildren(h('div', { class: 'minis' }, l.map(p => { const f = h('iframe', { title: p.name, sandbox: 'allow-scripts', tabindex: -1 }); f.srcdoc = html(p, { still: true }); return h('div', { class: 'cellp' }, h('button', { class: 'mini ' + frameKind(S.doc.screen), title: 'Ouvrir ' + p.name, onclick: () => { all = false; go(p.id); } }, f), h('span', {}, p.name)); }))); layout(); shown = ''; }
export function go(id, keep) { const p = S.doc.pages.find(p => p.id === id); if (!p) { toast('Cette page n’existe pas encore.'); return; } if (!keep) all = false; host.classList.toggle('all', all); S.page = p.id; S.el = null; scroll = 0; shown = ''; emit('sel'); refresh(); post('/api/view', { page: p.id, selection: [], time: 0 }).catch(() => { }); }
export function setLive(v) { live = v; S.el = null; emit('sel'); if (cur) { shown = ''; refresh(true); } else drawBar(); }
export function pins() { tell({ do: 'pins', list: live ? [] : (S.doc.comments || []).filter(c => !c.done && c.page === S.page && c.on).map(({ id, on, text }) => ({ id, on, text })) }); }

// ---------- barre des pages ----------
function drawBar() {
  const seg = [['desktop', 'monitor'], ['laptop', 'laptop'], ['tablet', 'tablet'], ['phone', 'smartphone'], ...(S.doc.web === 'app' ? [['android', 'smartphone-nfc']] : []), ...(S.doc.web === 'doc' ? [['paper', 'file-text']] : []), ...(S.doc.web === 'mail' ? [['mail', 'mail']] : [])];
  bar.replaceChildren(h('div', { class: 'seg' }, seg.map(([k, i]) => h('button', { class: S.doc.screen === k ? 'on' : '', title: SCREENS[k][2], onclick: () => commit([{ op: 'doc', set: { screen: k } }], { label: 'Écran' }) }, icon(i)))),
    h('div', { class: 'pages', role: 'tablist' }, (S.doc.pages || []).map(p => h('button', { role: 'tab', class: p.id === S.page && !all ? 'on' : '', 'aria-selected': p.id === S.page, onclick: () => go(p.id), ondblclick: e => rename(p, e.currentTarget), oncontextmenu: e => { e.preventDefault(); emit('pagemenu', { p, x: e.clientX, y: e.clientY }); } }, p.name)), h('button', { class: 'ic', title: 'Ajouter une page', onclick: () => addPage() }, icon('plus'))),
    h('button', { class: 'sec' + (all ? ' on' : ''), onclick: () => { all = !all; host.classList.toggle('all', all); if (!all) host.replaceChildren(); shown = ''; refresh(); }, title: 'Voir toutes les pages côte à côte' }, icon('layout-grid'), 'Vue d’ensemble'),
    h('button', { class: live ? 'pri' : 'sec', 'aria-pressed': live, onclick: () => { all = false; host.classList.remove('all'); setLive(!live); }, title: live ? 'Revenir aux modifications (Échap)' : 'Utiliser la page comme un visiteur' }, icon(live ? 'pencil' : 'mouse-pointer-click'), live ? 'Modifier' : 'Essayer'));
}
const uniq = n => { let k = slug(n), i = 2; while (S.doc.pages.some(p => p.id === k)) k = slug(n) + '-' + i++; return k; };
export function addPage(copy) { const n = copy ? copy.name + ' (copie)' : `Page ${S.doc.pages.length + 1}`, id = uniq(n), from = copy || page(), op = copy ? { op: 'setpage', page: { ...structuredClone(copy), id, name: n } } : { op: 'page', id, name: n, blocks: S.doc.web === 'mail' ? [{ type: 'text', title: n, text: 'Votre texte.' }] : [{ type: 'text', title: n, text: 'Décrivez cette page à l’agent, ou ajoutez des blocs avec la touche A.' }] }; commit([op], { label: 'Nouvelle page' }); if (!copy && from && !from.own) shareChrome(from, id); go(id); }
function shareChrome(from, id) { // la nouvelle page reprend le menu et le pied de page de la page ouverte
  const d = new DOMParser().parseFromString(from.html, 'text/html'), p = S.doc.pages.find(p => p.id === id), a = [...d.body.children].filter(e => e.matches('header.nav,nav.side')).map(e => e.outerHTML).join('\n'), z = [...d.body.children].filter(e => e.matches('footer,nav.tabbar')).map(e => e.outerHTML).join('\n'); if (a || z) commit([{ op: 'page', id, name: p.name, html: a + p.html + z }], { label: 'Nouvelle page' });
}
function rename(p, b) { const i = h('input', { type: 'text', value: p.name, style: { width: '130px' } }); let done; const end = v => { if (done) return; done = 1; if (v && v !== p.name) commit([{ op: 'page', id: p.id, name: v }], { label: 'Renommer la page' }); else drawBar(); }; i.onblur = () => end(i.value.trim()); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') end(); }; b.replaceWith(i); i.focus(); i.select(); }
export const pageMenu = p => [['Renommer', () => { const b = [...bar.querySelectorAll('.pages button')].find(b => b.textContent === p.name); if (b) rename(p, b); }, '', 'pencil'], ['Dupliquer', () => addPage(p), '', 'copy-plus'], ['Mettre en premier', () => commit([{ op: 'pages', id: p.id, index: 0 }], { label: 'Ordre des pages' }), '', 'arrow-left'], S.doc.pages.length > 1 && ['Supprimer la page', () => { commit([{ op: 'page', id: p.id, remove: true }], { label: 'Supprimer la page' }); }, '', 'trash']].filter(Boolean);

// ---------- ce que la page rapporte ----------
export const edit = (o, opt = {}) => S.el && commit([{ op: 'el', page: S.page, id: S.el.id, ...o }], { label: 'Modifier', ...opt });
let styleT; export function style(css, last) { // en direct pendant qu'on règle, puis enregistré une seule fois
  if (!S.el) return; tell({ do: 'style', id: S.el.id, style: css }); S.el.wait = { ...S.el.wait, ...css }; clearTimeout(styleT); const el = S.el, pg = S.page, done = () => { const w = el.wait; el.wait = null; if (!w) return; commit([{ op: 'el', page: pg, id: el.id, style: w }], { label: 'Apparence' }); shown = sig(); }; last ? done() : styleT = setTimeout(done, 350);
}
addEventListener('message', e => {
  const m = e.data; if (!m?.graphix) return; const mine = cur && e.source === cur.contentWindow; if (m.ready) { if (nextF && e.source === nextF.contentWindow) nextF.swap(); return; } if (!mine) return;
  if ('sel' in m) { S.el = m.sel && /^[\w-]+$/.test(m.sel) ? { id: m.sel, page: S.page, info: m.info } : null; emit('sel'); post('/api/view', { selection: [], time: 0, page: S.page, el: S.el?.id }).catch(() => { }); }
  if (m.text && typeof m.html === 'string') { commit([{ op: 'el', page: S.page, id: String(m.text), html: tidy(m.html) }], { label: 'Texte' }); shown = sig(); }
  if (m.go) go(slug(m.go)); if (m.live === false) setLive(false); if (m.scroll != null) scroll = +m.scroll || 0; if (m.check) { waits.get(m.check)?.(Array.isArray(m.list) ? m.list : []); waits.delete(m.check); } if (m.size) { waits.get(m.size)?.({ w: +m.w, h: +m.h }); waits.delete(m.size); }
  if (m.menu) { const r = cur.getBoundingClientRect(); emit('elmenu', { x: r.left + m.menu[0] * scale, y: r.top + m.menu[1] * scale }); } if (m.media) emit('pickmedia', { id: String(m.media) }); if (m.pin) emit('pin', { id: String(m.pin) });
  if (m.key) dispatchEvent(new KeyboardEvent('keydown', { ...m.key, bubbles: true }));
});
function tidy(s) { const t = document.createElement('template'); t.innerHTML = s; for (const e of t.content.querySelectorAll('script,iframe,object')) e.remove(); for (const e of t.content.querySelectorAll('*')) for (const a of [...e.attributes]) if (/^on|^contenteditable$/i.test(a.name)) e.removeAttribute(a.name); return t.innerHTML; }

// Mesure la hauteur d'une page à une largeur donnée, dans un cadre caché
export function measure(p, w, h0 = 900, what = 'size') { return new Promise((ok, ko) => { const f = h('iframe', { sandbox: 'allow-scripts', style: { position: 'fixed', left: '-20000px', top: 0, width: w + 'px', height: h0 + 'px', border: 0 } }), id = ++rid, end = v => { clearTimeout(t); removeEventListener('message', got); f.remove(); v ? ok(v) : ko(new Error('La page n’a pas pu être mesurée.')); }, t = setTimeout(() => end(null), 9000), got = e => { const m = e.data; if (e.source !== f.contentWindow || !m?.graphix) return; if (m.ready) setTimeout(() => f.contentWindow.postMessage({ do: what, rid: id }, '*'), 350); if (m.size === id) end({ w: m.w, h: m.h }); if (m.check === id) end(m.list || []); }; addEventListener('message', got); f.srcdoc = html(p, { edit: INSPECT, still: true }); document.body.append(f); }); }
on('doc', () => refresh()); on('open', () => { scroll = 0; live = all = false; host.classList.remove('all'); host.replaceChildren(); cur = nextF = null; shown = ''; S.page = null; S.el = null; });
export { WEB, SCREENS, setIcons, setStyles };
