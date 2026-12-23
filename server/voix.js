// Les voix des personnages : installées une fois sur l'ordinateur, puis tout se passe ici, sans connexion.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { unspoken } from '../public/js/film.js';

const FROM = 'https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/';
const FILES = [ // nom, taille, empreinte
  ['LICENSE', 15007, '0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f'],
  ['onnx/duration_predictor.onnx', 3700147, 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db'],
  ['onnx/text_encoder.onnx', 36416150, 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff'],
  ['onnx/tts.json', 8253, '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09'],
  ['onnx/unicode_indexer.json', 277676, '9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f'],
  ['onnx/vector_estimator.onnx', 256534781, '883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c'],
  ['onnx/vocoder.onnx', 101424195, '085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba'],
  ['voice_styles/F1.json', 292046, 'bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2'],
  ['voice_styles/F2.json', 292423, '7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6'],
  ['voice_styles/F3.json', 290794, '12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab'],
  ['voice_styles/F4.json', 291808, 'c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b'],
  ['voice_styles/F5.json', 291479, '45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d'],
  ['voice_styles/M1.json', 291748, 'e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b'],
  ['voice_styles/M2.json', 292055, 'b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50'],
  ['voice_styles/M3.json', 290198, 'ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b'],
  ['voice_styles/M4.json', 291522, 'ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303'],
  ['voice_styles/M5.json', 291469, 'dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2'],
];
const TOTAL = FILES.reduce((n, f) => n + f[1], 0), NEEDS = TOTAL * 1.1;
const WORDS = { fr: 'le la les un une des est et je tu il elle nous vous que qui pas dans pour avec sur mais bonjour merci oui ça ce au du mon ma', en: 'the a an is are and i you he she we they that not in for with on but hello thanks yes this to of my it', es: 'el la los las un una es y yo tú él ella nosotros que no en para con pero hola gracias sí esto de mi muy', de: 'der die das ein eine ist und ich du er sie wir ihr nicht in für mit auf aber hallo danke ja dies zu von mein', it: 'il lo la gli un una è e io tu lui lei noi che non in per con ma ciao grazie sì questo di mio sono', pt: 'o a os as um uma é e eu você ele ela nós que não em para com mas olá obrigado sim isto de meu' };
export function langOf(text, d = 'fr') { // langue d'une réplique, d'après ses mots les plus courants
  if (/[\u3040-\u30ff]/.test(text)) return 'ja'; if (/[\uac00-\ud7af]/.test(text)) return 'ko'; if (/[\u0600-\u06ff]/.test(text)) return 'ar'; if (/[\u0400-\u04ff]/.test(text)) return 'ru'; if (/[\u0900-\u097f]/.test(text)) return 'hi';
  const w = text.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean); let best = d, top = 0; for (const [k, l] of Object.entries(WORDS)) { const s = new Set(l.split(' ')), n = w.filter(x => s.has(x)).length + (k === d ? .6 : 0); if (n > top) { top = n; best = k; } } return best;
}
export const levels = (w, rate) => { const n = Math.round(rate / 25), out = []; let top = 1e-6; for (let i = 0; i < w.length; i += n) { let e = 0; const m = Math.min(n, w.length - i); for (let j = 0; j < m; j++) e += w[i + j] ** 2; const v = Math.sqrt(e / m); out.push(v); top = Math.max(top, v); } return out.map(v => Math.min(9, Math.round(v / top * 11))).join(''); };
function wav(w, rate) { const b = Buffer.alloc(44 + w.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + w.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(w.length * 2, 40); for (let i = 0; i < w.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, w[i])) * 32767), 44 + i * 2); return b; }

export class Voices {
  constructor(app) { this.app = app; this.dir = path.join(app.home, 'voix'); this.ready = this.whole(); this.jobs = new Map(); this.n = 0; setTimeout(() => this.film(), 1500).unref(); }
  whole() { return FILES.every(([f, n]) => fs.statSync(path.join(this.dir, f), { throwIfNoEntry: false })?.size === n); }
  status() { return { ready: this.ready, size: TOTAL, installing: this.p ?? null, error: this.error || null, saying: this.saying || null, waiting: this.app.doc ? unspoken(this.app.doc).length : 0 }; }
  tell() { this.app.emit('voix', this.status()); }
  async install() {
    if (this.ready || this.p != null) return; this.p = 0; this.error = null; this.tell(); let got = 0, last = 0; this.stopper = new AbortController();
    try {
      fs.mkdirSync(this.dir, { recursive: true }); const free = fs.statfsSync?.(this.dir); if (free && free.bavail * free.bsize < NEEDS) throw new Error('Il manque de la place sur le disque : il faut environ 420 Mo libres.');
      for (const [f, size, sum] of FILES) {
        const to = path.join(this.dir, f), part = to + '.part'; fs.mkdirSync(path.dirname(to), { recursive: true }); if (fs.statSync(to, { throwIfNoEntry: false })?.size === size) { got += size; continue; }
        const h = crypto.createHash('sha256'); let have = fs.statSync(part, { throwIfNoEntry: false })?.size || 0; if (have >= size) have = 0; const r = await fetch(FROM + f, { signal: this.stopper.signal, headers: have ? { range: `bytes=${have}-` } : {} }); if (!r.ok) throw new Error(`Téléchargement refusé (${r.status}).`); if (r.status !== 206) have = 0; else for await (const c of fs.createReadStream(part, { end: have - 1 })) h.update(c);
        const fd = fs.openSync(part, have ? 'a' : 'w'); got += have; try { for await (const c of r.body) { fs.writeSync(fd, c); h.update(c); got += c.length; if (Date.now() - last > 300) { last = Date.now(); this.p = got / TOTAL; this.tell(); } } } finally { fs.closeSync(fd); }
        if (h.digest('hex') !== sum) { fs.rmSync(part); throw new Error('Un fichier est arrivé abîmé. Relancez l’installation.'); } fs.renameSync(part, to);
      } this.ready = this.whole();
    } catch (e) { this.error = e.name === 'AbortError' ? null : /fetch failed|terminated/.test(e.message) ? 'La connexion a été coupée. Relancez : le téléchargement reprendra où il en était.' : e.message; } this.p = null; this.tell(); this.film();
  }
  cancel() { this.stopper?.abort(); }
  engine() { return this.w ||= new Promise((ok, ko) => { const w = new Worker(new URL('./voix-moteur.js', import.meta.url), { workerData: { dir: this.dir } }), die = e => { this.w = null; for (const j of this.jobs.values()) j[1](e); this.jobs.clear(); ko(e); }; w.unref(); w.on('error', die); w.on('exit', () => die(new Error('Le moteur de voix s’est arrêté.'))); w.on('message', m => { if (m.ready) return ok(w); const j = this.jobs.get(m.id); this.jobs.delete(m.id); if (j) m.error ? j[1](new Error(m.error)) : j[0](m); }); }); }
  async say(text, { voice = 'F1', speed = 1, pitch = 1, lang } = {}) {
    clearTimeout(this.idle); const w = await this.engine(), id = ++this.n; lang ||= langOf(text, (this.app.settings.voiceLang || 'fr').slice(0, 2)); const m = await new Promise((ok, ko) => { this.jobs.set(id, [ok, ko]); w.postMessage({ id, text, lang, voice, speed: 1.05 * speed, pitch: 12 * Math.log2(pitch) }); });
    this.idle = setTimeout(() => { this.w?.then(w => w.terminate()).catch(() => { }); }, 180000); this.idle.unref(); return { wav: wav(m.wav, m.rate), dur: +(m.wav.length / m.rate).toFixed(2), env: levels(m.wav, m.rate) };
  }
  // Fait dire toutes les répliques qui n'ont pas encore de voix, plan par plan
  async film() { // l'IA locale a besoin de tout le processeur : les voix attendent qu'elle ait fini
    const wait = () => this.app.agents.busy && this.app.settings.agent === 'local'; if (!this.ready || this.busy || wait()) return; this.busy = true; const app = this.app, bad = new Set(); let done = 0;
    try {
      for (; ;) {
        const all = unspoken(app.doc).filter(q => !bad.has(q.id + q.text)), q0 = all[0]; if (!q0 || wait()) break; const pid = app.id, mine = all.filter(q => q.id === q0.id), got = [];
        for (const q of mine) {
          if (wait()) break;
          this.saying = { done, total: done + all.length - got.length }; this.tell(); const key = crypto.createHash('sha1').update([q.text, q.voice, q.pitch, q.speed].join('|')).digest('hex').slice(0, 12), known = app.doc.assets['voix-' + key]; let v = known && { asset: known.id, dur: known.dur, env: known.env };
          if (!v) try { const s = await this.say(q.text, q); if (app.id !== pid) break; const a = { id: 'voix-' + key, name: q.text.slice(0, 40), kind: 'audio', file: `voix-${key}.wav`, dur: s.dur, env: s.env }; app.putAsset(a, s.wav); v = { asset: a.id, dur: s.dur, env: s.env }; } catch (e) { bad.add(q.id + q.text); this.error = 'Une réplique n’a pas pu être dite : ' + e.message; continue; }
          got.push({ text: q.text, i: q.i, voice: v }); done++;
        } if (app.id !== pid) { done = 0; continue; } if (got.length) app.quiet([{ op: 'voiced', id: q0.id, lines: got }]);
      }
    } catch (e) { this.error = e.message; } finally { this.busy = false; this.saying = null; this.tell(); }
  }
}
