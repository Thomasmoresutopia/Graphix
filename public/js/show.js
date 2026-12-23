// Lecteur de présentation : joue le projet étape par étape. Sert à l'éditeur, à la vue de l'orateur et au fichier autonome.
import { steps, clamp } from './core.js';
import { renderTo, clearText } from './render.js';

export class Show {
  constructor({ doc, canvas, url, icons = {}, sound = true, onchange = () => { }, maxScale = 2 }) {
    Object.assign(this, { doc, canvas, url, sound, onchange, maxScale }); this.steps = steps(doc); this.i = 0; this.t = 0; this.playing = false; this.auto = false; this.black = false; this.rate = 1; this.dirty = true; this.img = new Map(); this.vid = new Map(); this.aud = new Map(); this.base = new Map();
    this.env = { icons, boxes: {}, hold: 0, media: id => { const m = this.img.get(id); return m?.naturalWidth ? m : null; }, video: (l, t) => this.video(l, t) };
  }
  async load() {
    const d = this.doc, ps = []; for (const a of Object.values(d.assets || {})) {
      if (a.kind === 'font') ps.push(new FontFace(a.family, `url(${this.url(a)})`).load().then(f => document.fonts.add(f)).catch(() => { }));
      if (a.kind === 'image' && d.layers.some(l => l.asset === a.id)) { const m = new Image(); this.img.set(a.id, m); ps.push(new Promise(r => { m.onload = m.onerror = () => { this.dirty = true; r(); }; m.src = this.url(a); })); }
    }
    for (const l of d.layers) { if (l.hidden || !l.asset || !d.assets[l.asset]) continue; const mk = (tag, map) => { const v = document.createElement(tag); v.src = this.url(d.assets[l.asset]); v.preload = 'auto'; v.playsInline = true; v.muted = !this.sound || !!l.muted; map.set(l.id, v); return v; }; if (l.type === 'video') { const v = mk('video', this.vid); ps.push(new Promise(r => { v.onloadeddata = v.onerror = () => { this.dirty = true; r(); }; setTimeout(r, 6000); })); } if (l.type === 'audio' && this.sound) mk('audio', this.aud); }
    for (const l of d.layers) if (l.font) ps.push(...[l.weight || 500, 700].map(w => document.fonts.load(`${l.italic ? 'italic ' : ''}${w} 40px "${l.font}"`, 'Aéœ1').catch(() => { }))); await Promise.all(ps); clearText(); this.dirty = true; return this;
  }
  start() { this.on = true; let last = performance.now(); const f = now => { if (!this.on) return; requestAnimationFrame(f); this.tick(Math.min(.1, (now - last) / 1000)); last = now; }; requestAnimationFrame(f); return this; }
  stop() { this.on = false; for (const m of [...this.vid.values(), ...this.aud.values()]) { m.pause(); m.removeAttribute('src'); m.load(); } }
  tick(dt) {
    if (this.playing) { const end = this.auto ? this.doc.duration : this.steps[this.i].t; this.t += dt; if (this.auto) { const k = this.steps.findIndex(s => s.t >= this.t - 1e-6); if (k >= 0 && k !== this.i) { this.i = k; this.onchange(); } if (this.t >= end) { this.t = 0; this.env.hold = 0; this.base.clear(); } } else if (this.t >= end - 1e-6) { this.t = end; this.playing = false; this.onchange(); } } else this.env.hold += dt;
    this.audio(); this.draw();
  }
  draw() { // à l'arrêt, seuls les fonds animés, boucles et vidéos bougent encore
    if (this.black) { const x = this.canvas.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, this.canvas.width, this.canvas.height); return; } if (!this.playing && !this.dirty && !this.alive()) return; this.dirty = false;
    const d = this.doc, r = this.canvas.getBoundingClientRect(), k = clamp(r.width * (devicePixelRatio || 1) / d.width, .05, this.maxScale); this.seen = new Set(); this.env.boxes = {}; renderTo(this.canvas, d, Math.min(this.t, d.duration - 1e-3), this.env, Math.min(k, 3840 / Math.max(d.width, d.height))); for (const [id, v] of this.vid) if (!this.seen.has(id)) { if (!v.paused) v.pause(); this.base.delete(id); }
  }
  alive() { const now = this.t; return this._al?.t === now ? this._al.v : (this._al = { t: now, v: this.doc.layers.some(l => !l.hidden && ((l.loop && l.loop.preset !== 'none') || (l.type === 'pattern' && l.speed !== 0) || l.type === 'video')) }).v; }
  video(l, t) { const v = this.vid.get(l.id); if (!v) return null; this.seen.add(l.id); if (!this.base.has(l.id)) { this.base.set(l.id, this.env.hold); v.currentTime = Math.min(t, (v.duration || 1e9) - .05); } v.playbackRate = l.speed || 1; v.volume = clamp(l.volume ?? 1); const want = t + (this.env.hold - this.base.get(l.id)); if (v.paused && !v.ended && this.on) v.play().catch(() => { }); if (this.playing && Math.abs(v.currentTime - want) > .6 && !v.seeking && want < (v.duration || 1e9)) v.currentTime = want; return v.readyState > 1 ? v : null; }
  at(l) { let s = l.start || 0, p = l; while (p.parent && (p = this.doc.layers.find(q => q.id === p.parent))) s += p.start || 0; return s; }
  audio() { this.when ||= new Map(this.doc.layers.filter(l => this.aud.has(l.id)).map(l => [l.id, this.at(l)])); const talking = this.doc.layers.some(l => l.who && this.when.has(l.id) && this.t > this.when.get(l.id) - .2 && this.t < this.when.get(l.id) + l.dur + .3); this.duck = (this.duck ?? 1) + ((talking ? .45 : 1) - (this.duck ?? 1)) * .1; for (const l of this.doc.layers) { const a = this.aud.get(l.id); if (!a) continue; const lt = this.t - this.when.get(l.id), dur = l.dur ?? this.doc.duration, last = this.when.get(l.id) + dur >= this.doc.duration - .05, inside = lt >= 0 && (lt < dur || last && this.doc.kind !== 'film') && (this.playing || this.doc.kind !== 'film'); if (!inside) { if (!a.paused) a.pause(); a.live = false; continue; } if (!a.live) { a.live = true; a.loop = !!l.repeat || dur > 3 && last; try { a.currentTime = (l.trimIn || 0) + lt; } catch { } a.play().catch(() => { a.live = false; }); } a.volume = clamp((l.volume ?? 1) * (l.fadeIn ? clamp(lt / l.fadeIn) : 1) * (l.fadeOut ? clamp((dur - lt) / l.fadeOut) : 1) * (/^son-musique/.test(l.asset) ? this.duck : 1)) * (this.black ? 0 : 1); } }
  // --- commandes
  play() { this.playing = true; this.onchange(); }
  next() { if (this.black) return this.toggleBlack(); if (this.playing && !this.auto) { this.t = this.steps[this.i].t; this.playing = false; this.dirty = true; this.onchange(); return true; } if (this.i >= this.steps.length - 1) { this.onchange(); return false; } this.i++; this.play(); return true; }
  prev() { if (this.black) return this.toggleBlack(); this.goto(this.playing ? this.i - 1 : this.i - 1); }
  goto(i, animate = false) { this.i = clamp(Math.round(i), 0, this.steps.length - 1); this.t = animate ? (this.steps[this.i - 1]?.t ?? 0) : this.steps[this.i].t; this.playing = animate; this.dirty = true; this.base.clear(); for (const a of this.aud.values()) a.live = false; this.onchange(); }
  toggleBlack() { this.black = !this.black; this.dirty = true; this.onchange(); }
  toggleAuto() { this.auto = !this.auto; if (this.auto) this.playing = true; this.onchange(); }
}

// Clavier, clic, télécommande et balayage du doigt : les mêmes gestes partout.
export function controls(el, show, { exit = () => { }, extra = () => { } } = {}) {
  let num = '', hide, sx = null; const ac = new AbortController(), o = { signal: ac.signal }, wake = () => { el.style.cursor = ''; clearTimeout(hide); hide = setTimeout(() => { el.style.cursor = 'none'; }, 1800); };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; e.stopImmediatePropagation(); if (k.length > 1 && /^(F\d+|Shift|Tab)$/.test(k) && k !== 'F5') return; if (k === 'F5') return e.preventDefault(); if (/^\d$/.test(k)) { num += k; return; }
    if (k === 'Enter' && num) show.goto(+num - 1, true); else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); if (!e.repeat) show.next(); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); show.prev(); } else if (k === 'Home') show.goto(0, true); else if (k === 'End') show.goto(1e6); else if ('bB.'.includes(k)) show.toggleBlack(); else if (k === 'a' || k === 'A') show.toggleAuto(); else if (k === 'Escape') exit(); else extra(k); num = '';
  }, { ...o, capture: true });
  el.addEventListener('pointerdown', e => { sx = e.clientX; }, o); el.addEventListener('pointerup', e => { if (sx == null || e.button > 0) return; const dx = e.clientX - sx; sx = null; dx > 60 ? show.prev() : show.next(); }, o); el.addEventListener('contextmenu', e => { e.preventDefault(); show.prev(); }, o); el.addEventListener('pointermove', wake, o); wake();
  return () => { ac.abort(); clearTimeout(hide); el.style.cursor = ''; };
}
