// Médias, lecture en temps réel et son.
import { S, emit, on, absStart, seek, toast } from './store.js';
import { renderTo, clearText, measure } from './render.js';

const images = new Map(), videos = new Map(), buffers = new Map(), loadedFonts = new Set();
export const mediaUrl = a => `/medias/${S.id}/${a.file}${S.mediaKey ? '?cle=' + S.mediaKey : ''}`;
let dirty = true; export const redraw = () => { dirty = true; }; export const isDirty = () => { const d = dirty; dirty = false; return d; };

function image(id) {
  const a = S.doc.assets[id]; if (!a) return null; const k = S.id + id; let m = images.get(k);
  if (!m) { m = new Image(); images.set(k, m); m.ready = new Promise(r => { m.onload = () => { m.ok = true; redraw(); r(); }; m.onerror = r; }); m.src = mediaUrl(a); }
  return m.ok ? m : null;
}
function videoEl(l) {
  const a = S.doc.assets[l.asset]; if (!a) return null; const k = S.id + l.id + l.asset; let v = videos.get(k);
  if (!v) { v = document.createElement('video'); v.src = mediaUrl(a); v.preload = 'auto'; v.playsInline = true; v.muted = false; videos.set(k, v); v.ready = new Promise(r => { v.onloadeddata = () => { redraw(); r(); }; v.onerror = r; }); v.onseeked = redraw; }
  return v;
}
export const env = {
  icons: null, boxes: {}, media: image,
  video(l, t) { const v = videoEl(l); if (!v) return null; if (env.exact) return v; t = Math.min(t, (v.duration || 1e9) - .05); v.seen = performance.now(); if (S.playing) { v.playbackRate = l.speed || 1; v.volume = l.muted ? 0 : Math.max(0, Math.min(1, l.volume ?? 1)); if (Math.abs(v.currentTime - t) > .25) v.currentTime = t; if (v.paused) v.play().catch(() => { }); } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - t) > .02 && !v.seeking) v.currentTime = t; } return v.readyState > 1 ? v : null; },
};
// Attend que tout soit prêt pour un rendu fidèle à l'instant t
export async function prepare(t) {
  await fontsReady(); const ps = []; for (const l of S.doc.layers) if (l.type === 'image' && l.asset) { image(l.asset); const m = images.get(S.id + l.asset); if (m) ps.push(m.ready); }
  if (t != null) for (const l of S.doc.layers) if (l.type === 'video' && l.asset) { const lt = t - absStart(l); if (lt < -.001 || lt > (l.dur ?? 1e9)) continue; const v = videoEl(l); if (!v) continue; ps.push((async () => { await v.ready; if (!v.paused) v.pause(); const T = Math.min((v.duration || 1e9) - .02, (l.trimIn || 0) + lt * (l.speed || 1)); if (Math.abs(v.currentTime - T) > .001) await new Promise(r => { const k = setTimeout(r, 3000); v.onseeked = () => { clearTimeout(k); v.onseeked = redraw; r(); }; v.currentTime = T; }); })()); }
  await Promise.all(ps);
}
export async function fontsReady(doc = S.doc) {
  for (const a of Object.values(S.doc.assets)) if (a.kind === 'font' && !loadedFonts.has(S.id + a.id)) { loadedFonts.add(S.id + a.id); try { document.fonts.add(await new FontFace(a.family, `url(${mediaUrl(a)})`).load()); clearText(); } catch { toast(`La police ${a.name} n’a pas pu être lue.`); } }
  const need = new Set(); for (const l of doc.layers) if (l.font) { need.add(`${l.italic ? 'italic ' : ''}${l.weight || 500} 40px "${l.font}"`); if (l.type === 'chart') need.add(`700 40px "${l.font}"`); }
  const before = document.fonts.size; await Promise.all([...need].map(f => Promise.all([document.fonts.load(f), document.fonts.load(f, 'ŒœĂ')]).catch(() => { }))); return before;
}
document.fonts.addEventListener('loadingdone', () => { clearText(); redraw(); });

// ---------- son ----------
let ac, nodes = [], t0 = 0, p0 = 0;
export async function buffer(a) { const k = S.id + a.id; if (!buffers.has(k)) { ac ||= new AudioContext(); buffers.set(k, fetch(mediaUrl(a)).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).catch(() => null)); } return buffers.get(k); }
const talk = doc => { const m = []; for (const l of doc.layers) if (l.type === 'audio' && l.who && l.asset) { const a = absStart(l); m.push([a, a + (l.dur || 0)]); } m.sort((a, b) => a[0] - b[0]); const o = []; for (const q of m) { const l = o.at(-1); if (l && q[0] - l[1] < .9) l[1] = Math.max(l[1], q[1]); else o.push([...q]); } return o; };
const audible = () => S.doc.layers.filter(l => l.type === 'audio' && l.asset && !l.hidden && S.doc.assets[l.asset]);
export function schedule(ctx, dest, l, buf, from) { // from : instant du projet qui correspond à ctx.currentTime
  const st = absStart(l), en = Math.min(st + (l.dur ?? S.doc.duration), S.doc.duration); if (en <= from) return null; const now = ctx.currentTime, off = Math.max(0, from - st), at = now + Math.max(0, st - from), len = en - Math.max(st, from), g = ctx.createGain(), s = ctx.createBufferSource(), v = l.volume ?? 1, T = x => Math.max(now, now + x - from);
  s.buffer = buf; s.playbackRate.value = l.speed || 1; g.gain.setValueAtTime(l.fadeIn && off < l.fadeIn ? v * off / l.fadeIn : v, at); if (l.fadeIn && off < l.fadeIn) g.gain.linearRampToValueAtTime(v, T(st + l.fadeIn)); if (l.fadeOut) { g.gain.setValueAtTime(v, Math.max(at, T(en - l.fadeOut))); g.gain.linearRampToValueAtTime(0, T(en)); }
  if (l.repeat) s.loop = true; let out = g; if (/^son-musique/.test(l.asset)) { // la musique s'efface sous les voix
    out = ctx.createGain(); g.connect(out); out.gain.setValueAtTime(1, now); for (const [a, b] of talk(S.doc)) { if (b + .5 < from || a > en) continue; out.gain.setValueAtTime(a - .3 < from ? .45 : 1, T(a - .3)); out.gain.linearRampToValueAtTime(.45, Math.max(T(a), T(a - .3) + .01)); out.gain.setValueAtTime(.45, Math.max(T(b), T(a) + .02)); out.gain.linearRampToValueAtTime(1, Math.max(T(b + .5), T(a) + .03)); }
  }
  s.connect(g); out.connect(dest); s.start(at, (l.trimIn || 0) + off * (l.speed || 1)); s.stop(at + len); return s;
}
export async function mixdown(rate = 48000) {
  const ls = [...audible(), ...S.doc.layers.filter(l => l.type === 'video' && l.asset && !l.hidden && !l.muted && l.volume !== 0)]; if (!ls.length) return null;
  const o = new OfflineAudioContext(2, Math.ceil(S.doc.duration * rate), rate); let n = 0; for (const l of ls) { const b = S.doc.assets[l.asset] && await buffer(S.doc.assets[l.asset]); if (b && schedule(o, o.destination, l, b, 0)) n++; } if (!n) return null; const out = await o.startRendering(); let top = 0; for (let c = 0; c < out.numberOfChannels; c++) for (const v of out.getChannelData(c)) top = Math.max(top, Math.abs(v)); if (top > .97) for (let c = 0; c < out.numberOfChannels; c++) { const a = out.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] *= .97 / top; } return out;
}
export async function play(from) {
  if (from != null) seek(from); if (S.time >= S.doc.duration - .02) S.time = 0; await fontsReady(); stopAudio(); const ls = audible(); const bufs = await Promise.all(ls.map(l => buffer(S.doc.assets[l.asset])));
  p0 = S.time; t0 = performance.now(); if (ls.length) { await ac.resume(); t0 = performance.now(); ls.forEach((l, i) => { if (bufs[i]) nodes.push(schedule(ac, ac.destination, l, bufs[i], p0)); }); } S.playing = true; emit('play');
}
const stopAudio = () => { for (const n of nodes) try { n?.stop(); } catch { } nodes = []; };
export function pause() { if (!S.playing) return; S.playing = false; stopAudio(); for (const v of videos.values()) v.pause(); emit('play'); seek(S.time); }
export const toggle = () => S.playing ? pause() : play();
on('time', d => { if (d?.seek && S.playing) { p0 = S.time; t0 = performance.now(); if (audible().length) play(); } redraw(); });
export function tick() { if (!S.playing) return; const t = p0 + (performance.now() - t0) / 1000; if (t >= S.doc.duration) { S.time = 0; p0 = 0; t0 = performance.now(); if (audible().length) play(); emit('time', {}); return; } S.time = t; emit('time', {}); for (const v of videos.values()) if (!v.paused && performance.now() - v.seen > 200) v.pause(); }
on('doc', () => { fontsReady(); redraw(); }); on('open', () => { pause(); env.boxes = {}; });
export { renderTo };
