// Cœur partagé par le serveur et l'éditeur : modèle du document, opérations, courbes, évaluation.

export const TYPES = {
  text: 'Texte', counter: 'Compteur', rect: 'Rectangle', ellipse: 'Ellipse', polygon: 'Polygone', star: 'Étoile',
  line: 'Ligne', path: 'Tracé', icon: 'Icône', chart: 'Graphique', image: 'Image', video: 'Vidéo', audio: 'Son',
  pattern: 'Motif', group: 'Groupe', character: 'Personnage', decor: 'Décor', prop: 'Objet',
};
export const CHARTS = { column: 'Colonnes', bar: 'Barres', line: 'Courbe', area: 'Aire', donut: 'Anneau', pie: 'Camembert', progress: 'Jauge', radial: 'Jauge ronde', pictogram: 'Pictogrammes' };
export const PATTERNS = { dots: 'Points', grid: 'Grille', lines: 'Rayures', waves: 'Vagues', particles: 'Particules', confetti: 'Confettis', burst: 'Rayons', grain: 'Grain' };
export const ENTERS = {
  none: 'Aucune', fade: 'Fondu', up: 'Monte', down: 'Descend', left: 'Vers la gauche', right: 'Vers la droite', pop: 'Pop', zoom: 'Zoom avant',
  zoomOut: 'Zoom arrière', spin: 'Rotation', flip: 'Retournement', drop: 'Chute', elastic: 'Élastique', blur: 'Flou', wipe: 'Balayage', wipeUp: 'Balayage haut',
  iris: 'Iris', mask: 'Sous masque', typewriter: 'Machine à écrire', draw: 'Dessin du trait', roll: 'Roulis',
};
export const LOOPS = { none: 'Aucune', float: 'Flotte', pulse: 'Pulse', spin: 'Tourne', wiggle: 'Tremble', sway: 'Balance', blink: 'Clignote', beat: 'Battement' };
export const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'darken', 'lighten', 'color-dodge', 'color-burn', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
export const FORMATS = {
  'Paysage 16:9': [1920, 1080], 'Vertical 9:16': [1080, 1920], 'Carré 1:1': [1080, 1080], 'Portrait 4:5': [1080, 1350],
  'Affiche A4': [1240, 1754], 'Bannière 3:1': [1500, 500], '4K 16:9': [3840, 2160],
};
export const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

// ---------- courbes ----------
const c1 = 1.70158, c3 = c1 + 1;
const bounce = p => p < 1 / 2.75 ? 7.5625 * p * p : p < 2 / 2.75 ? 7.5625 * (p -= 1.5 / 2.75) * p + .75 : p < 2.5 / 2.75 ? 7.5625 * (p -= 2.25 / 2.75) * p + .9375 : 7.5625 * (p -= 2.625 / 2.75) * p + .984375;
export const EASES = {
  linear: p => p, in: p => p * p * p, out: p => 1 - (1 - p) ** 3, inOut: p => p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2,
  inQuad: p => p * p, outQuad: p => 1 - (1 - p) ** 2, inOutQuad: p => p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2,
  inExpo: p => p <= 0 ? 0 : 2 ** (10 * p - 10), outExpo: p => p >= 1 ? 1 : 1 - 2 ** (-10 * p),
  inOutExpo: p => p <= 0 ? 0 : p >= 1 ? 1 : p < .5 ? 2 ** (20 * p - 10) / 2 : (2 - 2 ** (-20 * p + 10)) / 2,
  inBack: p => c3 * p * p * p - c1 * p * p, outBack: p => 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2,
  outElastic: p => p <= 0 ? 0 : p >= 1 ? 1 : 2 ** (-10 * p) * Math.sin((p * 10 - .75) * 2 * Math.PI / 3) + 1,
  outBounce: bounce, spring: p => p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(9 * p), hold: p => p >= 1 ? 1 : 0,
};
export const EASE_NAMES = {
  linear: 'Linéaire', in: 'Accélère', out: 'Ralentit', inOut: 'Doux', inExpo: 'Accélère fort', outExpo: 'Ralentit fort', inOutExpo: 'Doux fort',
  inBack: 'Recul', outBack: 'Dépasse', outElastic: 'Élastique', outBounce: 'Rebond', spring: 'Ressort', hold: 'Palier',
  inQuad: 'Accélère léger', outQuad: 'Ralentit léger', inOutQuad: 'Doux léger',
};
function bezier(x1, y1, x2, y2, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  let a = 0, b = 1, t = x;
  for (let i = 0; i < 22; i++) { const v = 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3; if (v < x) a = t; else b = t; t = (a + b) / 2; }
  return 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
}
export function ease(e, p) {
  if (Array.isArray(e) && e.length === 4) return bezier(...e, p);
  return (EASES[e] || EASES.inOut)(p);
}
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, p) => a + (b - a) * p;

// ---------- couleurs ----------
const NAMED = { white: '#ffffff', black: '#000000', red: '#ff0000', transparent: '#00000000', none: '#00000000' };
export function rgba(c) {
  if (typeof c !== 'string') return [0, 0, 0, 1];
  c = NAMED[c] || c.trim();
  if (c[0] === '#') {
    let h = c.slice(1); if (h.length < 6) h = [...h].map(x => x + x).join('');
    const n = i => parseInt(h.slice(i, i + 2), 16) || 0;
    return [n(0), n(2), n(4), h.length > 6 ? n(6) / 255 : 1];
  }
  const m = c.match(/[\d.]+%?/g) || [];
  if (/^rgb/.test(c)) return [+m[0] || 0, +m[1] || 0, +m[2] || 0, m[3] == null ? 1 : m[3].endsWith('%') ? parseFloat(m[3]) / 100 : +m[3]];
  if (/^hsl/.test(c)) {
    const h = parseFloat(m[0]) / 30, s = parseFloat(m[1]) / 100, l = parseFloat(m[2]) / 100, a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4), m[3] == null ? 1 : parseFloat(m[3])];
  }
  return [0, 0, 0, 1];
}
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const gam = v => Math.round(255 * clamp(v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
function lab([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
export function mix(a, b, p) {
  const A = rgba(a), B = rgba(b);
  // une couleur transparente ne doit pas salir la teinte de l'autre
  const x = lab(A[3] === 0 ? B : A), y = lab(B[3] === 0 ? A : B), L = lerp(x[0], y[0], p), U = lerp(x[1], y[1], p), V = lerp(x[2], y[2], p);
  const l = (L + .3963377774 * U + .2158037573 * V) ** 3, m = (L - .1055613458 * U - .0638541728 * V) ** 3, s = (L - .0894841775 * U - 1.291485548 * V) ** 3;
  return `rgba(${gam(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s)},${gam(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s)},${gam(-.0041960863 * l - .7034186147 * m + 1.707614701 * s)},${+lerp(A[3], B[3], p).toFixed(4)})`;
}
export const luminance = c => { const [r, g, b] = rgba(c); return .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b); };

// ---------- document ----------
export const uid = (p = 'c') => p + Math.random().toString(36).slice(2, 8);
export const newDoc = (o = {}) => ({ version: 1, name: 'Sans titre', width: 1920, height: 1080, fps: 30, duration: 6, background: '#f3f1ea', palette: PALETTE.slice(0, 5), assets: {}, layers: [], ...o });

export const BASE = { x: 0, y: 0, rotation: 0, scale: 1, scaleX: 1, scaleY: 1, opacity: 1, blend: 'normal', skewX: 0, blur: 0 };
export const DEFAULTS = {
  text: { text: 'Titre', font: 'Bricolage Grotesque', size: 120, weight: 700, italic: false, align: 'center', lineHeight: 1.08, tracking: -.01, fill: '#191919', w: 0 },
  counter: { from: 0, to: 100, decimals: 0, prefix: '', suffix: '', countDur: 1.6, countEase: 'outExpo', separator: ' ', decimal: ',', font: 'Bricolage Grotesque', size: 180, weight: 700, align: 'center', lineHeight: 1, tracking: -.02, fill: '#191919', w: 0 },
  rect: { w: 400, h: 260, radius: 0, fill: '#257de0' },
  ellipse: { w: 300, h: 300, fill: '#f47230' },
  polygon: { w: 300, h: 300, sides: 6, radius: 0, fill: '#00b894' },
  star: { w: 320, h: 320, sides: 5, inner: .48, radius: 0, fill: '#f2a600' },
  line: { points: [[-250, 0], [250, 0]], curve: false, stroke: '#191919', strokeWidth: 8, arrowStart: false, arrowEnd: false, cap: 'round' },
  path: { d: 'M0 50 C 20 0 80 0 100 50', viewBox: [0, 0, 100, 100], w: 400, h: 400, stroke: '#191919', strokeWidth: 8, cap: 'round' },
  icon: { icon: 'star', w: 200, h: 200, stroke: '#191919', strokeWidth: 2 },
  chart: { chart: 'column', w: 1000, h: 560, labels: ['A', 'B', 'C', 'D'], series: [{ name: 'Série 1', values: [40, 65, 52, 88] }], font: 'Figtree', size: 30, ink: '#191919', muted: '#666666', showValues: true, showLabels: true, showGrid: false, legend: true, decimals: 0, prefix: '', suffix: '', gap: .35, radius: 4, growDur: 1, growStagger: .08, growEase: 'outExpo' },
  image: { w: 600, h: 400, fit: 'cover', radius: 0 },
  video: { w: 960, h: 540, fit: 'cover', radius: 0, trimIn: 0, speed: 1, volume: 1 },
  audio: { volume: 1, trimIn: 0, fadeIn: 0, fadeOut: 0 },
  pattern: { pattern: 'dots', w: 0, h: 0, fill: '#191919', gap: 60, amount: 60, size: 10, speed: 1, seed: 1 },
  group: {},
  character: { h: 540, mood: 'neutral', face: 1 },
  decor: { set: 'forest', time: 'day', weather: 'none', seed: 1, w: 0, h: 0 },
  prop: { prop: 'tree', h: 300 },
};
const ANIMATABLE_COLOR = ['fill', 'stroke', 'accentFill', 'ink'];
export const ANIMATABLE = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotation', 'opacity', 'skewX', 'blur', 'w', 'h', 'radius', 'size', 'tracking', 'strokeWidth', 'trimStart', 'trimEnd', 'trimOffset', 'progress', 'inner', 'volume', 'lineHeight', 'value', 'amount', 'gap', 'zoom', ...ANIMATABLE_COLOR];
const COMMON = ['id', 'type', 'name', 'start', 'dur', 'parent', 'hidden', 'locked', 'depth', 'matte', 'matteInvert', 'shadow', 'glow', 'enter', 'exit', 'loop', 'keys', 'along', 'fill', 'stroke', 'strokeWidth', 'strokeOver', 'cap', 'dash', 'trimStart', 'trimEnd', 'trimOffset', 'progress', 'filter', 'asset', 'motionBlur', 'note', ...Object.keys(BASE)];
const EXTRA = { text: ['accent', 'accentFill', 'upper', 'box'], counter: ['value', 'box', 'suffixSize'], chart: ['max', 'min', 'data', 'colors', 'highlight', 'columns', 'icon', 'thickness', 'total', 'center'], path: ['fillRule'], pattern: ['colors'], video: ['muted'], image: ['zoom', 'panX', 'panY'], character: ['cast', 'look', 'acts', 'noShadow'], decor: ['plane', 'color'], prop: ['color', 'flip', 'open', 'fire', 'snow', 'night'], group: ['shot', 'camera'], audio: ['who', 'text', 'env', 'repeat', 'beat'] };
EXTRA.text.push('sub'); EXTRA.chart.push('source'); EXTRA.counter.push('source');
const NUM = new Set([...ANIMATABLE.filter(k => !ANIMATABLE_COLOR.includes(k)), 'start', 'dur', 'from', 'to', 'decimals', 'countDur', 'weight', 'trimIn', 'speed', 'fadeIn', 'fadeOut', 'depth', 'sides', 'growDur', 'growStagger', 'seed']);

export function knownProps(type) { return new Set([...COMMON, ...Object.keys(DEFAULTS[type] || {}), ...(EXTRA[type] || [])]); }

// Remet en forme un calque venu d'un agent ; warnings lui dit ce qui a été ignoré ou corrigé.
function clean(type, p, warnings, doc) {
  const known = knownProps(type), out = {};
  for (let [k, v] of Object.entries(p)) {
    if (k === '__proto__' || k === 'constructor') continue;
    if (!known.has(k)) { warnings?.push(`propriété inconnue ignorée : ${type}.${k}`); continue; }
    if (k === 'radius' && Array.isArray(v)) v = v.slice(0, 4).map(n => +n || 0);
    else if (NUM.has(k) && v !== null) {
      const n = typeof v === 'string' ? parseFloat(v) : v;
      if (typeof n !== 'number' || !isFinite(n)) { warnings?.push(`${k} doit être un nombre, reçu ${JSON.stringify(v)}`); continue; }
      v = n;
    }
    if (k === 'enter' || k === 'exit' || k === 'loop') {
      if (typeof v === 'string') v = { preset: v };
      const set = k === 'loop' ? LOOPS : ENTERS;
      if (v && v.preset && !set[v.preset]) { warnings?.push(`${k}.preset inconnu « ${v.preset} ». Valeurs : ${Object.keys(set).join(', ')}`); continue; }
    }
    if (k === 'keys' && v) v = cleanKeys(v, warnings);
    if (k === 'asset' && v && doc && !doc.assets[v] && !/^son-/.test(v)) warnings?.push(`média introuvable : ${v}`);
    out[k] = v;
  }
  if (type === 'chart') {
    if (Array.isArray(out.data)) {
      out.labels = out.data.map(d => String(d.label ?? ''));
      out.series = [{ name: '', values: out.data.map(d => +d.value || 0) }];
      if (out.data.some(d => d.color)) out.colors = out.data.map((d, i) => d.color || PALETTE[i % 8]);
      delete out.data;
    }
    if (out.series && !Array.isArray(out.series)) { warnings?.push('series doit être une liste [{name,values}]'); delete out.series; }
    if (out.series) out.series = out.series.map(s => ({ ...s, values: (s.values || []).map(v => +v || 0) }));
    if (out.chart && !CHARTS[out.chart]) { warnings?.push(`type de graphique inconnu « ${out.chart} ». Valeurs : ${Object.keys(CHARTS).join(', ')}`); delete out.chart; }
  }
  if (out.points && !(Array.isArray(out.points) && out.points.length > 1 && out.points.every(q => Array.isArray(q) && q.length > 1))) { warnings?.push('points doit être [[x,y],[x,y],…]'); delete out.points; }
  if (out.pattern && !PATTERNS[out.pattern]) { warnings?.push(`motif inconnu. Valeurs : ${Object.keys(PATTERNS).join(', ')}`); delete out.pattern; }
  if (out.camera?.keys) out.camera = { ...out.camera, keys: cleanKeys(out.camera.keys, warnings) };
  if (out.dur != null) out.dur = Math.max(.05, out.dur);
  if (typeof out.text !== 'undefined' && out.text !== null) out.text = String(out.text);
  return out;
}
function cleanKeys(keys, warnings) {
  const o = {};
  for (const [prop, list] of Object.entries(keys)) {
    if (list === null) { o[prop] = null; continue; }
    if (!ANIMATABLE.includes(prop)) { warnings?.push(`propriété non animable : ${prop}. Animables : ${ANIMATABLE.join(', ')}`); continue; }
    if (!Array.isArray(list)) { warnings?.push(`keys.${prop} doit être une liste [{t,v,ease}]`); continue; }
    const color = ANIMATABLE_COLOR.includes(prop);
    o[prop] = list.map(k => Array.isArray(k) ? { t: k[0], v: k[1], ease: k[2] } : k)
      .filter(k => k && isFinite(k.t) && (color ? typeof k.v === 'string' : isFinite(k.v)))
      .map(k => ({ t: +k.t, v: color ? k.v : +k.v, ...(k.ease ? { ease: k.ease } : {}) })).sort((a, b) => a.t - b.t);
    if (o[prop].length !== list.length) warnings?.push(`keys.${prop} : des images clés invalides ont été ignorées`);
    if (!o[prop].length) o[prop] = null;
  }
  return o;
}

// Fusion : null efface la propriété ; enter/exit/loop/keys/shadow… se fusionnent sur un niveau.
const DEEP = new Set(['keys', 'enter', 'exit', 'loop', 'shadow', 'glow', 'filter', 'box', 'along']);
function merge(target, p) {
  for (const [k, v] of Object.entries(p)) {
    if (v === null) delete target[k];
    else if (DEEP.has(k) && typeof v === 'object' && target[k] && typeof target[k] === 'object') {
      target[k] = { ...target[k] };
      for (const [a, b] of Object.entries(v)) b === null ? delete target[k][a] : target[k][a] = b;
      if (!Object.keys(target[k]).length) delete target[k];
    } else if (DEEP.has(k) && typeof v === 'object') {
      const o = {}; for (const [a, b] of Object.entries(v)) if (b !== null) o[a] = b;
      if (Object.keys(o).length) target[k] = o;
    } else target[k] = v;
  }
}

export const getLayer = (doc, id) => doc.layers.find(l => l.id === id);
export function descendants(doc, id) {
  const out = [], seen = new Set([id]);
  for (const st = [id]; st.length;) { const p = st.pop(); for (const l of doc.layers) if (l.parent === p && !seen.has(l.id)) { seen.add(l.id); out.push(l.id); st.push(l.id); } }
  return out;
}

export function applyOp(doc, op, warnings) {
  switch (op.op) {
    case 'doc': {
      const s = op.set || {};
      for (const k of ['name', 'background', 'palette', 'camera', 'guides', 'theme', 'cast', 'kind', 'subtitles', 'web', 'screen', 'look', 'tweaks', 'sources', 'lang']) if (k in s) s[k] === null ? delete doc[k] : doc[k] = s[k];
      const od = doc.duration;
      const num = (k, a, b) => { if (k in s) { const n = +s[k]; if (isFinite(n)) doc[k] = clamp(n, a, b); } };
      const ow = doc.width, oh = doc.height;
      num('width', 16, 7680); num('height', 16, 7680); num('fps', 1, 120); num('duration', .1, 3600);
      doc.width = Math.round(doc.width / 2) * 2; doc.height = Math.round(doc.height / 2) * 2;
      if ('steps' in s) { const l = cleanSteps(s.steps, doc.duration, warnings); l.length ? doc.steps = l : delete doc.steps; }
      else if (doc.steps && od !== doc.duration) doc.steps = cleanSteps(doc.steps.map(q => Math.abs(q.t - od) < .05 ? { ...q, t: doc.duration } : q), doc.duration);
      if (doc.camera?.keys) doc.camera.keys = cleanKeys(doc.camera.keys, warnings);
      if (op.refit && (ow !== doc.width || oh !== doc.height)) refit(doc, ow, oh);
      return;
    }
    case 'add': {
      const src = op.layer || {};
      let type = src.type;
      if (!TYPES[type]) { warnings?.push(`type de calque inconnu « ${type} ». Valeurs : ${Object.keys(TYPES).join(', ')}`); return; }
      let id = /^[\w-]{1,60}$/.test(src.id || '') ? src.id : uid();
      if (getLayer(doc, id)) { const n = uid(id + '-'); warnings?.push(`l'identifiant « ${id} » existait déjà, le calque s'appelle « ${n} »`); id = n; }
      const l = { id, type, name: src.name || '', x: src.parent ? 0 : doc.width / 2, y: src.parent ? 0 : doc.height / 2, start: 0, ...structuredClone(DEFAULTS[type]) };
      if (['pattern', 'video', 'decor'].includes(type)) { l.w = doc.width; l.h = doc.height; }
      if (type === 'path' && src.fill && !src.stroke) delete l.stroke;
      merge(l, clean(type, src, warnings, doc)); l.id = id;
      if (l.dur == null) { const g = l.parent && getLayer(doc, l.parent); l.dur = Math.max(.1, +((g?.type === 'group' ? g.dur : doc.duration) - l.start).toFixed(3)); }
      if (l.parent && getLayer(doc, l.parent)?.type !== 'group') { warnings?.push(`parent « ${l.parent} » n'est pas un groupe existant (créez le groupe avant ses enfants)`); delete l.parent; }
      const i = op.index == null ? doc.layers.length : clamp(op.index | 0, 0, doc.layers.length);
      doc.layers.splice(i, 0, l); op.layer = structuredClone(l); op.index = i;
      return id;
    }
    case 'update': {
      const l = getLayer(doc, op.id); if (!l) { warnings?.push(`calque introuvable : ${op.id}`); return; }
      const p = { ...op.set }; delete p.id; delete p.type;
      const c = clean(l.type, p, warnings, doc);
      if (c.parent) {
        if (c.parent === l.id || descendants(doc, l.id).includes(c.parent) || getLayer(doc, c.parent)?.type !== 'group') { warnings?.push(`parent invalide : ${c.parent}`); delete c.parent; }
      }
      merge(l, c); return l.id;
    }
    case 'remove': {
      const ids = new Set([op.id, ...descendants(doc, op.id)]), n = doc.layers.length;
      doc.layers = doc.layers.filter(l => !ids.has(l.id));
      if (n === doc.layers.length) warnings?.push(`calque introuvable : ${op.id}`);
      return;
    }
    case 'move': {
      const i = doc.layers.findIndex(l => l.id === op.id); if (i < 0) { warnings?.push(`calque introuvable : ${op.id}`); return; }
      const [l] = doc.layers.splice(i, 1);
      const to = op.to === 'front' ? doc.layers.length : op.to === 'back' ? 0 : op.to === 'forward' ? i + 1 : op.to === 'backward' ? i - 1 : +op.to || 0;
      doc.layers.splice(clamp(to, 0, doc.layers.length), 0, l); return;
    }
    case 'setpage': { // une page web entière ; les retouches fines passent par web.js, qui en fait un remplacement
      const l = doc.pages ||= [], i = l.findIndex(p => p.id === (op.remove || op.page?.id)); if (op.remove) { if (i >= 0) l.splice(i, 1); return; }
      const p = op.page; if (typeof p?.html !== 'string' || !/^[\w-]{1,60}$/.test(p.id || '')) { warnings?.push('page invalide'); return; } if (i >= 0) l.splice(i, 1); l.splice(clamp(op.index ?? (i >= 0 ? i : l.length), 0, l.length), 0, p); return;
    }
    case 'comment': { // une remarque épinglée sur un calque ou un élément de page
      const l = doc.comments ||= []; if (op.remove) { doc.comments = l.filter(c => c.id !== op.id); return; } const c = l.find(c => c.id === op.id); if (c) { for (const k of ['text', 'done', 'answer']) if (op[k] !== undefined) c[k] = op[k]; return; }
      if (!op.text) { warnings?.push(`commentaire introuvable : ${op.id}`); return; } l.push({ id: op.id ||= uid('c'), text: String(op.text).slice(0, 2000), who: String(op.who || '').slice(0, 40), at: op.at || Date.now(), ...(op.on ? { on: op.on } : {}), ...(op.page ? { page: op.page } : {}), ...(op.time != null ? { time: op.time } : {}), ...(op.x != null ? { x: op.x, y: op.y } : {}) }); return;
    }
    case 'asset': doc.assets[op.asset.id] = op.asset; return;
    case 'replace': { for (const k of Object.keys(doc)) delete doc[k]; Object.assign(doc, structuredClone(op.doc)); return; }
    default: warnings?.push(`opération inconnue : ${op.op}`);
  }
}

// ---------- étapes de présentation ----------
// Une étape est un instant où la présentation s'arrête en attendant un clic. Sans étape posée à la main, chaque scène en est une.
function cleanSteps(list, max, warnings) {
  if (list == null) return []; if (!Array.isArray(list)) { warnings?.push('steps doit être une liste [{t,note}]'); return []; } const out = [];
  for (const q of list.map(q => typeof q === 'object' && q ? q : { t: q }).filter(q => isFinite(q.t) && q.t !== null).map(q => ({ t: +clamp(+q.t, 0, max).toFixed(3), ...(q.name ? { name: String(q.name).slice(0, 120) } : {}), ...(q.note ? { note: String(q.note).slice(0, 8000) } : {}) })).sort((a, b) => a.t - b.t)) {
    const p = out.at(-1); if (p && q.t - p.t < .05) out[out.length - 1] = { ...p, ...q }; else out.push(q);
  }
  return out;
}
export const isBlank = doc => doc.kind !== 'web' && !doc.layers.some(l => !(l.depth === 0 && l.locked)); // rien d'autre que le logo de la charte
export const scenes = doc => doc.layers.filter(l => l.type === 'group' && !l.parent && !l.hidden && (l.shot || l.dur < doc.duration * .95)).sort((a, b) => a.start - b.start);
export function steps(doc) {
  if (doc.kind === 'film' && !doc.steps?.length) return [{ t: doc.duration, auto: true }]; // un film se joue d'une traite
  if (doc.steps?.length) { const g = scenes(doc); return doc.steps.map(q => { const l = !q.note && g.findLast(l => l.start <= q.t); return { ...(l?.note && l.start + l.dur >= q.t ? { note: l.note } : {}), ...q, t: Math.min(q.t, doc.duration) }; }); }
  const g = scenes(doc); if (g.length < 2) return [{ t: doc.duration, auto: true }]; const out = [];
  g.forEach((l, i) => { const n = g[i + 1], x = l.exit?.preset && l.exit.preset !== 'none' ? (l.exit.dur ?? .6) + (l.exit.delay || 0) : 0, t = Math.min(l.start + l.dur - x, n ? n.start : 1e9, doc.duration) - (x || n ? .02 : 0); if (t > (out.at(-1)?.t ?? 0) + .1) out.push({ t: +t.toFixed(3), name: l.name || '', ...(l.note ? { note: l.note } : {}), id: l.id, auto: true }); });
  if (out.length && doc.duration - out.at(-1).t < .1) out.at(-1).t = doc.duration; return out.length ? out : [{ t: doc.duration, auto: true }];
}

// ---------- charte de l'entreprise ----------
const toHex = c => '#' + rgba(c).slice(0, 3).map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export const hexMix = (a, b, p) => toHex(mix(a, b, p));
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export const readable = (c, ...on) => on.sort((a, b) => contrast(c, b) - contrast(c, a))[0]; // la plus lisible des couleurs proposées sur c
// Le thème d'un modèle, repris de la charte si elle existe
export function theme(brand, d) {
  if (!brand?.colors?.length) return { ...d, soft: d.soft || hexMix(d.ink, d.bg, .38), on: c => readable(c, d.ink, d.bg, '#ffffff', '#111111') };
  const bg = brand.background || '#ffffff', ink = contrast(brand.ink || '#191919', bg) > 4 ? brand.ink || '#191919' : readable(bg, '#ffffff', '#151515'), cs = brand.colors, c = [0, 1, 2, 3].map(i => cs[i % cs.length]);
  return { bg, ink, c, title: brand.titleFont || d.title, text: brand.textFont || d.text, weight: brand.titleFont ? 700 : d.weight, tracking: brand.titleFont ? -.015 : d.tracking, soft: hexMix(ink, bg, .38), on: q => readable(q, ink, bg, '#ffffff', '#111111') };
}
// Repeint un projet existant : le fond, les textes, puis les teintes vives dans l'ordre de la palette.
export function brandOps(doc, brand) {
  const T = theme(brand, { bg: '#ffffff', ink: '#191919', c: doc.palette || PALETTE }), solid = c => typeof c === 'string' && rgba(c)[3] > 0, chroma = c => { const [r, g, b] = rgba(c); return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; }, bg0 = solid(doc.background) ? toHex(doc.background) : '#ffffff', map = new Map([[bg0, T.bg]]), vivid = [], P = ['fill', 'stroke', 'accentFill', 'ink', 'muted'];
  const see = c => { if (typeof c !== 'string' || !solid(c)) return; const h = toHex(c); if (map.has(h)) return; if (chroma(h) > .18 && contrast(h, bg0) < 12) { if (!vivid.includes(h)) vivid.push(h); } else { const p = clamp((contrast(h, bg0) - 1) / (contrast(readable(bg0, '#ffffff', '#000000'), bg0) * .72 - 1)); map.set(h, hexMix(T.bg, T.ink, p < .08 ? 0 : p)); } };
  const walk = (v, fn) => typeof v === 'string' ? fn(v) : v?.stops ? { ...v, stops: v.stops.map(([a, c]) => [a, fn(c)]) } : v;
  for (const l of doc.layers) { for (const k of P) walk(l[k], c => (see(c), c)); l.colors?.forEach(see); if (l.box) walk(l.box.fill, c => (see(c), c)); for (const k of P) l.keys?.[k]?.forEach(q => see(q.v)); }
  const order = (doc.palette || []).filter(solid).map(toHex); vivid.sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99); vivid.forEach((h, i) => map.set(h, brand.colors[i % brand.colors.length]));
  const to = c => { if (typeof c !== 'string' || !solid(c)) return c; const a = rgba(c)[3], n = map.get(toHex(c)) || c; return a < 1 ? toHex(n) + Math.round(a * 255).toString(16).padStart(2, '0') : n; }, ops = [{ op: 'doc', set: { ...(solid(doc.background) ? { background: T.bg } : {}), palette: [...brand.colors] } }];
  const big = Math.max(0, ...doc.layers.filter(l => l.type === 'text').map(l => l.size * (l.scale ?? 1)));
  for (const l of doc.layers) {
    const set = {}; for (const k of P) if (l[k] != null) { const v = walk(l[k], to); if (v !== l[k]) set[k] = v; } if (l.colors) set.colors = l.colors.map(to); if (l.box?.fill) set.box = { fill: walk(l.box.fill, to) };
    if (l.keys) for (const k of P) if (l.keys[k]) (set.keys ||= {})[k] = l.keys[k].map(q => ({ ...q, v: to(q.v) }));
    if (l.font) { const t = l.type === 'counter' || (l.type === 'text' && l.size * (l.scale ?? 1) > big * .55), f = t ? brand.titleFont : brand.textFont || brand.titleFont; if (f && f !== l.font) set.font = f; }
    if (l.type === 'text' && l.box?.fill && typeof set.box?.fill === 'string') { const f = set.fill || l.fill; if (solid(f) && contrast(f, set.box.fill) < 3) set.fill = readable(set.box.fill, T.ink, T.bg, '#ffffff', '#111111'); }
    else if (l.type === 'text' && !l.parent && solid(doc.background)) { const f = set.fill || l.fill; if (solid(f) && contrast(f, T.bg) < 2.2) set.fill = T.ink; }
    if (Object.keys(set).length) ops.push({ op: 'update', id: l.id, set });
  }
  return ops;
}

// Dit en quelques mots ce que font des opérations, pour la ligne de l'agent
export function describe(doc, ops = []) {
  const n = k => ops.filter(o => o?.op === k), add = n('add'), up = n('update'), rm = n('remove'), nm = o => { const l = o.layer || getLayer(doc, o.id); return l && TYPES[l.type] ? `« ${String(label(l) || TYPES[l.type]).replace(/\*/g, '').slice(0, 28)} »` : 'un élément'; }, out = [];
  if (add.length) { const g = add.filter(o => o.layer?.type === 'group').length; out.push(g > 1 ? `construit ${g} scènes` : add.length === 1 ? `ajoute ${nm(add[0])}` : `place ${add.length} éléments`); }
  if (up.length) { const ids = new Set(up.map(o => o.id)); out.push(ids.size === 1 ? `ajuste ${nm(up[0])}` : `ajuste ${ids.size} éléments`); }
  if (rm.length) out.push(rm.length === 1 ? 'retire un élément' : `retire ${rm.length} éléments`);
  if (!out.length && n('doc').length) { const s = Object.assign({}, ...n('doc').map(o => o.set)); out.push(s.steps ? 'règle les étapes' : s.background !== undefined ? 'change le fond' : s.width ? 'change le format' : s.camera ? 'règle la caméra' : 'règle le projet'); } if (!out.length && n('move').length) out.push('change l’ordre des calques'); return out.slice(0, 2).join(' et ');
}

// Changement de format : on garde la composition centrée et on la met à l'échelle.
function refit(doc, ow, oh) {
  const k = Math.min(doc.width / ow, doc.height / oh);
  const sc = (l, p, f) => { if (l[p] != null) l[p] = f(l[p]); if (l.keys?.[p]) l.keys[p] = l.keys[p].map(q => ({ ...q, v: f(q.v) })); };
  for (const l of doc.layers) {
    if (l.parent) continue;
    if (l.scale == null) l.scale = 1;
    const full = (l.w >= ow * .98 && l.h >= oh * .98) && !['text', 'counter', 'chart'].includes(l.type);
    if (full) { sc(l, 'w', v => v * doc.width / ow); sc(l, 'h', v => v * doc.height / oh); }
    else sc(l, 'scale', v => +(v * k).toFixed(4));
    sc(l, 'x', v => Math.round(doc.width / 2 + (v - ow / 2) * (full ? doc.width / ow : k)));
    sc(l, 'y', v => Math.round(doc.height / 2 + (v - oh / 2) * (full ? doc.height / oh : k)));
  }
}

// ---------- évaluation ----------
export function sample(keys, t) {
  if (!keys.length) return 0;
  if (t <= keys[0].t) return keys[0].v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t < b.t) { const p = ease(a.ease || 'inOut', (t - a.t) / (b.t - a.t || 1)); return typeof a.v === 'string' ? mix(a.v, b.v, clamp(p)) : lerp(a.v, b.v, p); }
  }
  return keys[keys.length - 1].v;
}
export function evalLayer(l, lt) {
  const o = { ...BASE, ...l };
  if (l.keys) for (const k in l.keys) if (l.keys[k]?.length) o[k] = sample(l.keys[k], lt);
  return o;
}
export function fmtNumber(v, l) {
  const s = Math.abs(v).toFixed(clamp(l.decimals || 0, 0, 8)).split('.');
  s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, l.separator ?? ' ');
  return (v < 0 && +Math.abs(v).toFixed(l.decimals || 0) !== 0 ? '−' : '') + (l.prefix || '') + s.join(l.decimal ?? ',') + (l.suffix || '');
}
export function rng(seed) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const label = l => l.name || (l.type === 'text' ? l.text.replace(/\n/g, ' ').slice(0, 40) : l.type === 'chart' ? CHARTS[l.chart] : TYPES[l.type]);

