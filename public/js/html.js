// Lecture et retouche d'une page HTML sans navigateur : le serveur et l'éditeur s'en servent de la même façon.
// Chaque élément porte un repère data-g ; une retouche ne réécrit que lui, le reste de la page ne bouge pas.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']), RAW = new Set(['script', 'style', 'textarea', 'title']);
const SELF_CLOSE = { li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], p: ['p'], tr: ['tr', 'td', 'th'], td: ['td', 'th'], th: ['td', 'th'], option: ['option'], thead: [], tbody: ['thead', 'tbody', 'tr', 'td', 'th'], tfoot: ['tbody', 'tr', 'td', 'th'] };
const TAG = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:\s+|\/(?!>)|"[^"]*"|'[^']*'|[^\s"'>/=]+|=)*)(\/?)>/g;
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const unesc = s => String(s).replace(/&(#x?[\da-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, k) => { if (k[0] !== '#') return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }[k.toLowerCase()] ?? m; const n = /x/i.test(k[1]) ? parseInt(k.slice(2), 16) : +k.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; });

export function attrs(s) { const o = {}; for (const m of String(s).matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) o[m[1].toLowerCase()] ??= unesc(m[2] ?? m[3] ?? m[4] ?? ''); return o; }
const write = o => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => v === '' || v === true ? ' ' + k : ` ${k}="${esc(v)}"`).join('');

// La liste des éléments, dans l'ordre de la page, avec leur place exacte dans le texte
export function tree(html) {
  const out = [], st = []; let m; TAG.lastIndex = 0;
  const shut = (n, at, end) => { n.closeStart = at; n.end = end; };
  while ((m = TAG.exec(html))) {
    const [all, slash, name, raw, self] = m; if (!name) continue; const tag = name.toLowerCase(), at = m.index, to = at + all.length;
    if (slash) { let i = st.length - 1; while (i >= 0 && st[i].tag !== tag) i--; if (i < 0) continue; while (st.length > i + 1) shut(st.pop(), at, at); shut(st.pop(), at, to); continue; }
    const kills = SELF_CLOSE[tag]; if (kills) while (st.length && kills.includes(st.at(-1).tag)) shut(st.pop(), at, at);
    const n = { tag, at, openEnd: to, raw, parent: st.at(-1) || null, svg: tag === 'svg' || !!st.at(-1)?.svg && st.at(-1).tag !== 'foreignobject' }; out.push(n);
    if (VOID.has(tag) || (self && n.svg)) { shut(n, to, to); continue; }
    if (RAW.has(tag)) { const e = new RegExp(`</${tag}\\s*>`, 'ig'); e.lastIndex = to; const c = e.exec(html); shut(n, c ? c.index : html.length, c ? c.index + c[0].length : html.length); TAG.lastIndex = n.end; continue; }
    st.push(n);
  }
  while (st.length) shut(st.pop(), html.length, html.length); return out;
}
const gid = n => (/\sdata-g\s*=\s*"([\w-]+)"/.exec(' ' + n.raw) || [])[1] || null;
const idle = n => ['script', 'style', 'link', 'meta', 'title', 'br', 'template', 'noscript'].includes(n.tag) || (n.svg && n.tag !== 'svg');
let seq = 0; const fresh = used => { let k; do k = 'e' + (Math.floor(Math.random() * 46000) + (seq++ % 600)).toString(36); while (used.has(k)); used.add(k); return k; };

// Donne un repère à chaque élément qui n'en a pas ; un repère en double (copie) est remplacé
export function mark(html, used = new Set()) {
  let out = '', p = 0; for (const n of tree(html)) { if (idle(n)) continue; const g = gid(n); if (g && !used.has(g)) { used.add(g); continue; } const k = fresh(used), a = n.at + 1 + n.tag.length; out += html.slice(p, a) + ` data-g="${k}"` + (g ? n.raw.replace(/\sdata-g\s*=\s*"[\w-]*"/, '') : n.raw); p = a + n.raw.length; } return out + html.slice(p);
}
export const ids = html => new Set(tree(html).map(gid).filter(Boolean));
export const find = (html, id) => tree(html).find(n => gid(n) === id) || null;
export const inner = (html, n) => html.slice(n.openEnd, n.closeStart);
export const textOf = html => unesc(html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(?:p|h\d|li|div|tr|section)>/gi, '\n').replace(TAG, ' ')).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
export const styleMap = s => Object.fromEntries(String(s || '').split(/;(?![^(]*\))/).map(x => { const i = x.indexOf(':'); return i < 0 ? null : [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; }).filter(x => x && x[0] && x[1]));
const kebab = k => k.startsWith('--') ? k : k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

function retag(html, n, change) { const a = attrs(n.raw); change(a); return html.slice(0, n.at) + `<${n.tag}${write(a)}${/\/>$/.test(html.slice(n.at, n.openEnd)) ? '/' : ''}>` + html.slice(n.openEnd); }
// Une retouche sur un élément. Renvoie la nouvelle page, ou null si l'élément n'existe plus.
export function editEl(html, id, o) {
  const n = find(html, id); if (!n) return null; const used = ids(html);
  if (o.remove) return html.slice(0, n.at) + html.slice(n.end);
  if (o.duplicate) return html.slice(0, n.end) + mark(html.slice(n.at, n.end), used) + html.slice(n.end);
  if (o.replace != null) { for (const g of ids(html.slice(n.at, n.end))) used.delete(g); return html.slice(0, n.at) + mark(String(o.replace), used) + html.slice(n.end); }
  if (o.before != null) return html.slice(0, n.at) + mark(String(o.before), used) + html.slice(n.at);
  if (o.after != null) return html.slice(0, n.end) + mark(String(o.after), used) + html.slice(n.end);
  if (o.append != null) return html.slice(0, n.closeStart) + mark(String(o.append), used) + html.slice(n.closeStart);
  if (o.move) { // échange l'élément avec son voisin
    const l = tree(html).filter(x => x.parent?.at === n.parent?.at && !idle(x)), i = l.findIndex(x => x.at === n.at), k = l[i + (o.move === 'up' ? -1 : 1)]; if (!k) return html; const [a, b] = o.move === 'up' ? [k, n] : [n, k]; return html.slice(0, a.at) + html.slice(b.at, b.end) + html.slice(a.end, b.at) + html.slice(a.at, a.end) + html.slice(b.end);
  }
  if (o.to != null) { const t = find(html, o.to); if (!t || (t.at >= n.at && t.end <= n.end)) return html; const piece = html.slice(n.at, n.end), at = o.side === 'before' ? t.at : t.end; return at <= n.at ? html.slice(0, at) + piece + html.slice(at, n.at) + html.slice(n.end) : html.slice(0, n.at) + html.slice(n.end, at) + piece + html.slice(at); }
  let h = html; const again = () => find(h, id);
  if (o.text != null || o.html != null) { const q = again(); h = h.slice(0, q.openEnd) + (o.html != null ? mark(String(o.html), new Set([...used].filter(g => !ids(inner(h, q)).has(g)))) : esc(o.text).replace(/\n/g, '<br>')) + h.slice(q.closeStart); }
  if (o.tag && /^[a-z][a-z0-9]*$/.test(o.tag)) { const q = again(), c = h.slice(q.closeStart, q.end); h = h.slice(0, q.at) + `<${o.tag}${q.raw}>` + h.slice(q.openEnd, q.closeStart) + (c ? `</${o.tag}>` : '') + h.slice(q.end); }
  if (o.style || o.attrs || o.cls) h = retag(h, again(), a => {
    if (o.style) { const s = typeof o.style === 'string' ? styleMap(o.style) : o.style, m = styleMap(a.style); for (const [k, v] of Object.entries(s)) v == null || v === '' ? delete m[kebab(k)] : m[kebab(k)] = String(v); const t = Object.entries(m).map(([k, v]) => `${k}:${v}`).join(';'); t ? a.style = t : delete a.style; }
    for (const [k, v] of Object.entries(o.attrs || {})) if (k !== 'data-g') v == null ? delete a[k.toLowerCase()] : a[k.toLowerCase()] = String(v);
    if (o.cls) { const c = new Set((a.class || '').split(/\s+/).filter(Boolean)); for (const x of String(o.cls).split(/\s+/)) x[0] === '-' ? c.delete(x.slice(1)) : x && c.add(x); c.size ? a.class = [...c].join(' ') : delete a.class; }
  });
  return h;
}

// Un document complet devient une page de Graphix : l'habillage d'un côté, le contenu de l'autre
export function split(src) {
  const s = String(src).replace(/^\uFEFF/, ''), t = tree(s), body = t.find(n => n.tag === 'body'), head = t.find(n => n.tag === 'head'), whole = /<!doctype|<html|<head|<body/i.test(s); if (!whole) return { html: s };
  const hs = head ? inner(s, head) : '', css = [], keep = []; for (const n of t.filter(n => head ? n.at >= head.openEnd && n.end <= head.closeStart + 1 : ['style', 'link'].includes(n.tag) && (!body || n.at < body.at))) { if (n.tag === 'style') css.push(inner(s, n)); else if (n.tag === 'link' && /stylesheet|preconnect/i.test(attrs(n.raw).rel || '')) keep.push(s.slice(n.at, n.end)); else if (n.tag === 'script') keep.push(s.slice(n.at, n.end)); }
  const ti = t.find(n => n.tag === 'title' && !n.svg), ht = t.find(n => n.tag === 'html'), ba = body ? attrs(body.raw) : {}, ha = ht ? attrs(ht.raw) : {}; let html = body ? inner(s, body) : s.replace(hs, '').replace(/<\/?(?:html|head|!doctype)[^>]*>/gi, ''); 
  return { html, css: css.join('\n'), head: keep.join('\n'), title: ti ? unesc(inner(s, ti)).trim() : '', body: { class: ba.class, style: ba.style, id: ba.id }, root: { class: ha.class, style: ha.style, theme: ha['data-theme'] }, own: true };
}
