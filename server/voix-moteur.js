// Synthèse vocale locale (modèle Supertonic 3), dans un fil séparé pour ne pas bloquer l'application.
import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';

const DIR = workerData.dir, ORT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vendor/ort'), file = (...p) => path.join(DIR, ...p), json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const ort = await import(pathToFileURL(path.join(ORT, 'ort.node.min.mjs')).href);
ort.env.wasm.wasmPaths = pathToFileURL(ORT).href + '/'; ort.env.wasm.numThreads = Math.max(1, Math.min(8, (os.availableParallelism?.() || os.cpus().length) - 1)); ort.env.logLevel = 'error';
const cfg = json(file('onnx/tts.json')), index = json(file('onnx/unicode_indexer.json')), RATE = cfg.ae.sample_rate, CHUNK = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor, DIM = cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor;
const load = n => ort.InferenceSession.create(new Uint8Array(fs.readFileSync(file('onnx', n + '.onnx'))), { graphOptimizationLevel: 'all' });
const [dp, enc, vec, voc] = [await load('duration_predictor'), await load('text_encoder'), await load('vector_estimator'), await load('vocoder')], styles = {};
const F = (a, d) => new ort.Tensor('float32', a, d), style = v => styles[v] ||= (s => ({ ttl: F(Float32Array.from(s.style_ttl.data.flat(3)), s.style_ttl.dims), dp: F(Float32Array.from(s.style_dp.data.flat(3)), s.style_dp.dims) }))(json(file('voice_styles', v + '.json')));

function clean(t) {
  t = t.normalize('NFKD').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, '').replace(/[–‑—]/g, '-').replace(/[“”«»]/g, '"').replace(/[‘’´`]/g, "'").replace(/[_[\]|/#→←*]/g, ' ').replace(/[♥☆♡©\\]/g, '').replace(/…/g, '...').replace(/\s+([,.!?;:'])/g, '$1').replace(/\s+/g, ' ').trim();
  return /[.!?;:,'")\]}]$/.test(t) ? t : t + '.';
}
const mask = (n, l = n) => { const a = new Float32Array(l); a.fill(1, 0, n); return F(a, [1, 1, l]); };
// Hasard reproductible : la même réplique donne toujours le même son
const gauss = seed => { let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(Math.max(1e-4, r()))) * Math.cos(2 * Math.PI * r()); };
async function infer(text, lang, voice, speed, steps, seed) {
  const s = `<${lang}>${clean(text)}</${lang}>`, ids = BigInt64Array.from([...Array(s.length)], (_, i) => BigInt(index[s.charCodeAt(i)] ?? -1)), n = s.length, st = style(voice), text_ids = new ort.Tensor('int64', ids, [1, n]), text_mask = mask(n);
  const dur = (await dp.run({ text_ids, style_dp: st.dp, text_mask })).duration.data[0] / speed, { text_emb } = await enc.run({ text_ids, style_ttl: st.ttl, text_mask });
  const L = Math.floor((Math.floor(dur * RATE) + CHUNK - 1) / CHUNK), g = gauss([...s + voice].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7 + seed * 977)); let x = Float32Array.from({ length: DIM * L }, g); const latent_mask = mask(L), total_step = F(new Float32Array([steps]), [1]);
  for (let i = 0; i < steps; i++) x = Float32Array.from((await vec.run({ noisy_latent: F(x, [1, DIM, L]), text_emb, style_ttl: st.ttl, latent_mask, text_mask, current_step: F(new Float32Array([i]), [1]), total_step })).denoised_latent.data);
  return Float32Array.from((await voc.run({ latent: F(x, [1, DIM, L]) })).wav_tts.data).subarray(0, Math.floor(dur * RATE));
}
// Phrase par phrase, sans les silences du début et de la fin ; une phrase avalée par le modèle est redemandée
function trim(w) { const n = RATE / 50 | 0, e = []; for (let i = 0; i + n <= w.length; i += n) { let q = 0; for (let j = i; j < i + n; j++) q += w[j] * w[j]; e.push(Math.sqrt(q / n)); } const top = Math.max(...e, 1e-6), on = e.map(v => v > Math.max(.004, top * .035)), a = on.indexOf(true), b = on.lastIndexOf(true); return a < 0 ? { wav: w.subarray(0, 0), voiced: 0 } : { wav: w.slice(Math.max(0, a - 1) * n, Math.min(w.length, (b + 3) * n)), voiced: on.filter(Boolean).length * n / RATE }; }
async function say(text, lang, voice, speed, steps) {
  const bits = (text.match(/[^.!?…]+[.!?…]*["»”]?\s*/g) || [text]).reduce((o, q) => { const l = o.at(-1); if (l != null && (l.length < 14 || q.trim().length < 4)) o[o.length - 1] = l + q; else o.push(q); return o; }, []).map(q => q.trim()).filter(q => /[\p{L}\p{N}]/u.test(q)), out = [];
  for (const q of bits) { let best = null; for (let i = 0; i < 4; i++) { const r = trim(await infer(q, lang, voice, speed, steps, i)); if (!best || r.voiced > best.voiced) best = r; if (r.voiced * speed > q.length * .036) break; } if (out.length) out.push(new Float32Array(RATE * .22 / speed | 0)); out.push(best.wav); }
  const all = new Float32Array(out.reduce((n, w) => n + w.length, 0)); let at = 0; for (const w of out) { all.set(w, at); at += w.length; } let top = 0; for (const v of all) top = Math.max(top, Math.abs(v)); if (top > .02) for (let i = 0; i < all.length; i++) all[i] *= .82 / top; return all;
}
parentPort.postMessage({ ready: true });
let queue = Promise.resolve();
parentPort.on('message', ({ id, text, lang = 'fr', voice = 'F1', speed = 1.05, pitch = 0, steps = 8 }) => { queue = queue.then(async () => {
  try { // la hauteur se règle en relisant le son plus ou moins vite, après l'avoir fait dire à l'allure inverse
    const k = 2 ** (pitch / 12), wav = await say(text, lang, voice, speed / k, steps); let out = wav; if (k !== 1) { out = new Float32Array(Math.floor(wav.length / k)); for (let i = 0; i < out.length; i++) { const p = i * k, j = Math.floor(p), f = p - j; out[i] = wav[j] * (1 - f) + (wav[j + 1] || 0) * f; } }
    parentPort.postMessage({ id, wav: out, rate: RATE }, [out.buffer]);
  } catch (e) { parentPort.postMessage({ id, error: e.message }); }
}); });
