// Graphiques animés. Repère local centré : le dessin occupe [-w/2, w/2] × [-h/2, h/2].
import { ease, clamp, lerp, fmtNumber, luminance, rgba } from './core.js';
import { rectD, ellipseD, lineD, pathLen, pointAt, measure } from './render.js';

const n2 = v => +v.toFixed(2);
const TAU = Math.PI * 2;
function arcD(R, r, a0, a1) { // secteur ou anneau, angles depuis midi
  a1 = Math.min(a1, a0 + TAU - 1e-4); const P = (q, a) => `${n2(Math.sin(a) * q)} ${n2(-Math.cos(a) * q)}`, big = a1 - a0 > Math.PI ? 1 : 0;
  return r > 0 ? `M${P(R, a0)}A${n2(R)} ${n2(R)} 0 ${big} 1 ${P(R, a1)}L${P(r, a1)}A${n2(r)} ${n2(r)} 0 ${big} 0 ${P(r, a0)}Z` : `M0 0L${P(R, a0)}A${n2(R)} ${n2(R)} 0 ${big} 1 ${P(R, a1)}Z`;
}
function niceMax(v) { if (v <= 0) return 1; const e = 10 ** Math.floor(Math.log10(v)), m = v / e; return (m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 3 ? 3 : m <= 4 ? 4 : m <= 5 ? 5 : m <= 6 ? 6 : m <= 8 ? 8 : 10) * e; }

export function drawChart(g, o, l, lt, doc, env) {
  const w = o.w, h = o.h, L = -w / 2, T = -h / 2, S = o.series?.length ? o.series : [{ name: '', values: [] }], labels = o.labels || [], n = Math.max(labels.length, ...S.map(s => s.values.length));
  if (!n) return;
  const pal = doc.palette?.length ? doc.palette : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'], multi = S.length > 1, kind = o.chart;
  const parts = ['donut', 'pie'].includes(kind), delay = l.enter?.delay || 0;
  const P = i => o.keys?.progress || o.progress != null ? ease('linear', clamp((o.progress ?? 1) * (1 + n * .12) - i * .12)) : ease(o.growEase || 'outExpo', clamp((lt - delay - i * (o.growStagger ?? .08)) / Math.max(.01, o.growDur || 1)));
  const col = (si, i) => o.highlight != null && !parts && !multi ? (i === o.highlight || labels[i] === o.highlight ? (o.colors?.[0] || o.fill || pal[0]) : o.muted + '59') : o.colors?.[(multi && !parts ? si : i)] || (S[si].color) || (multi || !parts ? o.colors?.[0] && !multi ? o.colors[0] : (multi ? pal[si % pal.length] : o.fill || pal[0]) : pal[i % pal.length]);
  const F = (size, wt = 500) => `${wt} ${+size.toFixed(2)}px "${o.font}", sans-serif`, fs = o.size, ink = o.ink, muted = o.muted;
  const val = v => fmtNumber(v, o), tx = (s, x, y, a = 'center', c = ink, size = fs, wt = 500, alpha = 1) => g.text(s, x, y, { font: F(size, wt), fill: c, align: a, alpha });
  const tw = (s, size = fs, wt = 500) => measure(s, F(size, wt)).width;
  const onFill = c => typeof c === 'string' && luminance(c) > .42 ? '#0b0b0b' : '#ffffff';
  const fit = (s, max, size = fs) => { s = String(s ?? ''); if (tw(s, size) <= max) return s; while (s.length > 1 && tw(s + '…', size) > max) s = s.slice(0, -1); return s.trimEnd() + '…'; };

  let top = T;
  if ((multi && !parts) && o.legend !== false && S.some(s => s.name)) { // légende au-dessus du tracé
    let x = L; for (let i = 0; i < S.length; i++) { const p = clamp(P(0) * 2); g.path(rectD(x, top + fs * .22, fs * .62, fs * .62, fs * .14), { fill: col(i, 0), alpha: p }); tx(S[i].name, x + fs * .9, top + fs * .82, 'left', ink, fs * .86, 500, p); x += fs * 2 + tw(S[i].name, fs * .86); } top += fs * 1.9;
  }
  const all = S.flatMap(s => s.values), max = o.max ?? (o.showGrid || ['line', 'area'].includes(kind) ? niceMax(Math.max(0, ...all)) : Math.max(0, ...all) || 1), min = o.min ?? Math.min(0, ...all), box = [L, T, w, h];

  if (['column', 'line', 'area'].includes(kind)) {
    const bot = h / 2 - (o.showLabels ? fs * 1.7 : 0), isC = kind === 'column', headroom = o.showValues ? fs * 1.35 : fs * .3, y0 = top + headroom, gl = o.showGrid ? Math.max(...[0, .25, .5, .75, 1].map(q => tw(val(lerp(min, max, q)), fs * .8))) + fs * .6 : 0, X0 = L + gl, W = w - gl;
    const Y = v => lerp(bot, y0, (v - min) / (max - min || 1)), zero = Y(Math.max(min, 0));
    if (o.showGrid) for (const q of [.25, .5, .75, 1]) { const v = lerp(min, max, q), a = clamp(P(0) * 2); g.path(`M${n2(X0)} ${n2(Y(v))}H${n2(X0 + W)}`, { stroke: muted, lw: Math.max(1, fs / 24), alpha: .28 * a }); tx(val(v), X0 - fs * .5, Y(v) + fs * .28, 'right', muted, fs * .8, 500, a); }
    if (isC) {
      const slot = W / n, bw = slot * (1 - o.gap), each = bw / S.length, sp = S.length > 1 ? Math.max(2, fs * .08) : 0;
      for (let i = 0; i < n; i++) {
        const cx = X0 + slot * (i + .5), p = P(i);
        S.forEach((s, si) => {
          const v = s.values[i] ?? 0, x = cx - bw / 2 + each * si + sp / 2, y = lerp(zero, Y(v), p), hh = Math.abs(y - zero), r = Math.min(o.radius || 0, hh), up = v >= 0;
          if (hh > .1) g.path(rectD(x, Math.min(y, zero), each - sp, hh, up ? [r, r, 0, 0] : [0, 0, r, r]), { fill: col(si, i), box: [x, Math.min(y, zero), each, hh] });
          if (o.showValues && tw(val(v), fs, 700) <= Math.max(slot / S.length * 1.15, each)) tx(val(v * Math.min(1, p)), x + (each - sp) / 2, up ? y - fs * .4 : y + fs * 1.05, 'center', ink, fs, 700, clamp(p * 3));
        });
        if (o.showLabels) tx(fit(labels[i], slot * .96), cx, h / 2 - fs * .3, 'center', muted, fs, 500, clamp(p * 3));
      }
      g.path(`M${n2(X0)} ${n2(zero)}H${n2(X0 + W * clamp(P(0) * 1.5))}`, { stroke: ink, lw: Math.max(1, fs / 16), alpha: .55 });
    } else {
      const last = S.map(s => tw(val(s.values.at(-1) ?? 0), fs, 700)), rp = o.showValues ? Math.max(...last) + fs * .7 : fs * .3, X = i => X0 + fs * .4 + (W - rp - fs * .4) * (n < 2 ? .5 : i / (n - 1)), p = P(0), lw = o.strokeWidth ?? Math.max(3, fs / 5);
      const step = Math.max(1, Math.ceil(Math.max(...labels.map(x => tw(String(x)))) * 1.25 / ((W - rp) / Math.max(1, n - 1)))); let ends = [];
      g.path(`M${n2(X0)} ${n2(zero)}H${n2(X0 + W * clamp(p * 1.5))}`, { stroke: ink, lw: Math.max(1, fs / 16), alpha: .4 });
      S.forEach((s, si) => {
        const pts = s.values.map((v, i) => [X(i), Y(v)]); if (!pts.length) return; const d = pts.length > 1 ? lineD(pts, o.curve) : `M${pts[0]}l.01 0`, len = pathLen(d), c = col(si, 0), P2 = pointAt(d, len * p);
        if (kind === 'area') { g.save(); g.clip(rectD(X0, T - fs, P2[0] - X0 + .01, h + 2 * fs)); g.path(d + `L${n2(pts.at(-1)[0])} ${n2(zero)}L${n2(pts[0][0])} ${n2(zero)}Z`, { fill: c, alpha: multi ? .28 : .22 }); g.restore(); }
        g.path(d, { stroke: c, lw, cap: 'round', dash: p < 1 ? [len * p, len + 9] : null });
        const r = lw * 1.5; if (p > 0) { g.path(ellipseD(P2[0], P2[1], r * 1.35, r * 1.35), { fill: typeof doc.background === 'string' ? doc.background : '#fff' }); g.path(ellipseD(P2[0], P2[1], r, r), { fill: c }); }
        if (o.showValues) { const fi = p * (n - 1), i = Math.min(n - 2, Math.floor(fi)); ends.push({ y: P2[1], x: P2[0], v: n > 1 ? lerp(s.values[i] ?? 0, s.values[i + 1] ?? 0, fi - i) : s.values[0] }); }
      });
      ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + fs * 1.05);
      for (const e of ends) tx(val(e.v), e.x + fs * .6, e.y + fs * .34, 'left', ink, fs, 700, clamp(p * 4));
      if (o.showLabels) for (let i = 0; i < n; i += step) tx(String(labels[i] ?? ''), X(i), h / 2 - fs * .3, i === 0 && n > 1 ? 'left' : i === n - 1 && !o.showValues ? 'right' : 'center', muted, fs, 500, clamp(p * (n - 1) - i + 1));
    }
  } else if (kind === 'bar') {
    const lw = o.showLabels ? Math.min(w * .42, Math.max(...labels.map(x => tw(String(x))), 0) + fs * .7) : 0, vw = o.showValues ? Math.max(...all.map(v => tw(val(v), fs, 700))) + fs * .6 : 0, X0 = L + lw, W = w - lw - vw, slot = (h / 2 - top) / n, bh = slot * (1 - o.gap), each = bh / S.length, sp = S.length > 1 ? Math.max(2, fs * .08) : 0;
    for (let i = 0; i < n; i++) {
      const cy = top + slot * (i + .5), p = P(i); if (o.showLabels) tx(fit(labels[i], lw - fs * .5), X0 - fs * .6, cy + fs * .34, 'right', muted, fs, 500, clamp(p * 3));
      S.forEach((s, si) => { const v = Math.max(0, s.values[i] ?? 0), bw = W * v / (max || 1) * p, y = cy - bh / 2 + each * si + sp / 2, r = Math.min(o.radius || 0, bw); if (bw > .1) g.path(rectD(X0, y, bw, each - sp, [0, r, r, 0]), { fill: col(si, i), box: [X0, y, bw, each] }); if (o.showValues) tx(val(v * Math.min(1, p)), X0 + bw + fs * .4, y + (each - sp) / 2 + fs * .34, 'left', ink, fs, 700, clamp(p * 3)); });
    }
  } else if (parts) {
    const vs = S[0].values.map(v => Math.max(0, v)), sum = vs.reduce((a, b) => a + b, 0) || 1, leg = o.legend !== false && labels.length, lw = leg && w > h * 1.25 ? Math.max(...labels.map((x, i) => tw(String(x)) + tw(val(vs[i] || 0), fs, 700))) + fs * 2.6 : 0, lh = leg && !lw ? fs * 1.6 * n : 0;
    const R = Math.max(10, Math.min(w - lw, h - lh) / 2), cx = lw ? L + R : 0, cy = lw ? 0 : T + R, r = kind === 'donut' ? R * (1 - (o.thickness ?? .32)) : 0, p = P(0); let a = 0;
    g.save(); g.tf([1, 0, 0, 1, cx, cy]);
    vs.forEach((v, i) => { const a1 = a + v / sum * TAU * p, gap = vs.length > 1 ? 2.2 / R : 0; if (a1 - a > gap) g.path(arcD(R, r, a + gap / 2, a1 - gap / 2), { fill: col(0, i), box: [-R, -R, 2 * R, 2 * R] }); if (!leg && o.showLabels && p > .7 && v / sum > .06) { const m = (a + a1) / 2, q = r ? (R + r) / 2 : R * .64; tx(String(labels[i] ?? ''), Math.sin(m) * q, -Math.cos(m) * q + fs * .3, 'center', onFill(col(0, i)), fs, 600, clamp((p - .7) * 4)); } a = a1; });
    if (kind === 'donut' && o.center !== '') { const s = o.center ?? val(sum * p); let z = Math.min(R * .5, fs * 3); while (z > 8 && tw(String(s), z, 700) > r * 1.6) z *= .92; tx(String(s), 0, z * .35, 'center', ink, z, 700, clamp(p * 3)); }
    g.restore();
    if (leg) for (let i = 0; i < n; i++) { const q = clamp((p - i * .06) * 2.5), x = lw ? L + 2 * R + fs * 1.2 : L + Math.max(0, w / 2 - R), y = lw ? (i - (n - 1) / 2) * fs * 1.7 : T + 2 * R + fs * 1.6 * (i + .75), xr = lw ? w / 2 : -x; g.path(rectD(x, y - fs * .31, fs * .62, fs * .62, fs * .14), { fill: col(0, i), alpha: q }); tx(String(labels[i] ?? ''), x + fs, y + fs * .34, 'left', ink, fs, 500, q); if (o.showValues) tx(val(vs[i] || 0), xr, y + fs * .34, 'right', ink, fs, 700, q); }
  } else if (kind === 'progress') {
    const slot = h / n, tot = o.total ?? o.max ?? 100; for (let i = 0; i < n; i++) { const v = S[0].values[i] ?? 0, p = P(i), hasT = o.showLabels || o.showValues, y = T + slot * i, bh = Math.max(4, Math.min(o.thickness ?? fs * .7, slot - (hasT ? fs * 1.7 : 0))), by = y + (hasT ? fs * 1.45 : (slot - bh) / 2), q = clamp(v / tot) * p, r = o.radius ? bh / 2 : 0; if (o.showLabels) tx(String(labels[i] ?? ''), L, y + fs * .95, 'left', ink, fs, 500, clamp(p * 3)); if (o.showValues) tx(val(v * Math.min(1, p)), w / 2, y + fs * .95, 'right', ink, fs, 700, clamp(p * 3)); g.path(rectD(L, by, w, bh, r), { fill: muted, alpha: .2 }); if (q > 0) g.path(rectD(L, by, Math.max(w * q, 2 * r), bh, r), { fill: col(0, i), box: [L, by, w * q, bh] }); }
  } else if (kind === 'radial') {
    const v = S[0].values[0] ?? 0, tot = o.total ?? o.max ?? 100, p = P(0), R = Math.min(w, h - (o.showLabels && labels[0] ? fs * 1.8 : 0)) / 2, th = R * (o.thickness ?? .2), cy = o.showLabels && labels[0] ? -fs * .9 : 0, q = clamp(v / tot) * p, rr = R - th / 2; g.save(); g.tf([1, 0, 0, 1, 0, cy]); g.path(ellipseD(0, 0, rr, rr), { stroke: muted, lw: th, alpha: .2 });
    if (q > 0) { const d = `M0 ${n2(-rr)}A${n2(rr)} ${n2(rr)} 0 0 1 0 ${n2(rr)}A${n2(rr)} ${n2(rr)} 0 0 1 0 ${n2(-rr)}`, len = TAU * rr; g.path(d, { stroke: col(0, 0), lw: th, cap: 'round', dash: q < 1 ? [len * q, len] : null, box: [-R, -R, 2 * R, 2 * R] }); }
    if (o.showValues) { let z = R * .62; const s = val(v * Math.min(1, p)); while (z > 8 && tw(val(v), z, 700) > (R - th) * 1.65) z *= .92; tx(s, 0, z * .35, 'center', ink, z, 700, clamp(p * 3)); } g.restore(); if (o.showLabels && labels[0]) tx(fit(labels[0], w), 0, cy + R + fs * 1.4, 'center', muted, fs, 500, clamp(p * 3));
  } else if (kind === 'pictogram') {
    const v = S[0].values[0] ?? 0, tot = Math.min(400, o.total ?? 10), rows = Math.ceil(tot / (o.columns || Math.ceil(Math.sqrt(tot * w / h)))), cols = o.columns || Math.ceil(tot / rows), z = Math.min(w / cols, h / rows), ds = env.icons?.[o.icon || 'user']?.[0], k = z * .78 / 24, X = i => (i % cols - (cols - 1) / 2) * z, Y = i => (Math.floor(i / cols) - (rows - 1) / 2) * z;
    for (let i = 0; i < tot; i++) { const on = i < v, p = P(i * Math.min(1, 14 / tot)); if (p <= 0) continue; g.save(); g.tf([k * p, 0, 0, k * p, X(i), Y(i)]); g.tf([1, 0, 0, 1, -12, -12]); for (const d of ds || [ellipseD(12, 12, 10, 10)]) g.path(d, { stroke: on ? col(0, 0) : muted, lw: on ? 2.6 : 1.8, cap: 'round', alpha: on ? 1 : .4 }); g.restore(); }
  }
}
