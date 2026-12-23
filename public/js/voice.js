// Écoute : reconnaissance vocale du navigateur (Chrome, Edge), en continu ou en maintenant V.
import { S, on, $, toast } from './store.js';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition, bar = $('#voicebar'), mic = $('#mic'), box = $('#prompt'), vine = $('#vine');
let rec = null, want = false, hold = false, done = new Set(), handler = null, quick = null, level = 0, stream = null, an = null, speaking = false, local = false, fails = 0, typed = '';
export const supported = !!SR; export const setHandler = (f, q) => { handler = f; quick = q; };

export async function offline(install) { // reconnaissance sur l'appareil, sans envoyer la voix à l'extérieur
  if (!SR?.available) return 'absent'; const o = { langs: [S.settings.voiceLang || 'fr-FR'], processLocally: true };
  try { let a = await SR.available(o); if (install && a !== 'available' && a !== 'unavailable') { await SR.install(o); a = await SR.available(o); } local = a === 'available'; return a; } catch { return 'absent'; }
}
function begin() {
  if (rec || !SR) return; rec = new SR(); rec.lang = S.settings.voiceLang || 'fr-FR'; rec.continuous = true; rec.interimResults = true; if (local && 'processLocally' in rec) rec.processLocally = true; done = new Set(); const me = rec, began = Date.now(); let timer;
  rec.onresult = e => {
    if (speaking) return; let interim = ''; fails = 0;
    for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i], t = r[0].transcript.trim(); if (done.has(i)) continue; if (r.isFinal) { clearTimeout(timer); done.add(i); show(''); if (t) handler(t); } else { interim += (interim ? ' ' : '') + t; clearTimeout(timer); const k = i; if (quick(t)) timer = setTimeout(() => { if (!done.has(k)) { done.add(k); show(''); handler(t); } }, 380); } }
    if (interim) show(interim);
  };
  rec.onerror = e => { if (e.error === 'no-speech' || e.error === 'aborted') return; const M = { 'not-allowed': 'Le micro est bloqué. Autorisez-le dans les réglages du site de votre navigateur, puis réessayez.', 'service-not-allowed': 'La reconnaissance vocale est désactivée dans ce navigateur.', 'audio-capture': 'Aucun micro détecté.', network: 'La reconnaissance vocale a besoin d’Internet. « Agent et voix » permet d’installer la version hors ligne.', 'language-not-supported': 'Cette langue n’est pas prise en charge pour la voix.' }; if (++fails > 2 || e.error !== 'network') { stop(); toast(M[e.error] || 'Écoute interrompue : ' + e.error); } };
  rec.onend = () => { if (rec === me) rec = null; clearTimeout(timer); if (want && !speaking) setTimeout(begin, Date.now() - began < 800 ? 700 : 60); else if (!want) ui(); };
  try { rec.start(); } catch { rec = null; }
}
function show(t) { if (t && !box.classList.contains('interim')) typed = box.value; box.classList.toggle('interim', !!t); box.value = t || typed; if (!t) typed = ''; box.dispatchEvent(new Event('grow')); }
const ui = () => { mic.setAttribute('aria-pressed', want); bar.classList.toggle('live', want); mic.title = want ? 'Arrêter l’écoute' : 'Écoute continue (ou maintenez V pour parler)'; };
export async function start() { if (!SR) { toast('La commande vocale demande Chrome ou Edge. Ouvrez Volubile dans l’un des deux.'); return; } want = true; fails = 0; ui(); begin(); meter(); }
export function stop() { want = false; hold = false; show(''); try { rec?.stop(); } catch { } stream?.getTracks().forEach(t => t.stop()); stream = null; an = null; ui(); }
export const toggle = () => want ? stop() : start(); export const listening = () => want;
export const holdStart = () => { if (!want) { hold = true; start(); } }; export const holdEnd = () => { if (hold) { hold = false; want = false; try { rec?.stop(); } catch { } stream?.getTracks().forEach(t => t.stop()); stream = null; an = null; ui(); } };
async function meter() { try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } }); if (!want) { stream.getTracks().forEach(t => t.stop()); return; } const c = new AudioContext(), s = c.createMediaStreamSource(stream); an = c.createAnalyser(); an.fftSize = 512; s.connect(an); } catch { an = null; } }
// Réponse parlée ; on n'écoute pas pendant ce temps pour ne pas s'entendre soi-même
export function speak(t) { if (!S.settings.speak || !t || !window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(t.slice(0, 400)); u.lang = S.settings.voiceLang || 'fr-FR'; u.rate = 1.08; speaking = true; try { rec?.abort(); } catch { } u.onend = u.onerror = () => { speaking = false; if (want) begin(); }; speechSynthesis.cancel(); speechSynthesis.speak(u); }

// La liane : un fil au repos, deux brins qui s'enroulent quand on parle ou que l'agent travaille
let wake = 0, still = ''; const x = vine.getContext('2d'), buf = new Uint8Array(256), calm = matchMedia('(prefers-reduced-motion: reduce)');
(function draw(t) {
  requestAnimationFrame(draw); const work = S.busy || S.working, on = want || work; wake += ((on ? 1 : 0) - wake) * .12; if (!on && wake < .01) { level = 0; wake = 0; if (still === vine.clientWidth + document.documentElement.dataset.theme) return; still = vine.clientWidth + document.documentElement.dataset.theme; } else still = ''; const w = vine.clientWidth, h = vine.clientHeight, r = devicePixelRatio || 1; if (vine.width !== Math.round(w * r)) { vine.width = w * r; vine.height = h * r; } let v = 0; if (an) { an.getByteTimeDomainData(buf); for (const b of buf) v = Math.max(v, Math.abs(b - 128) / 128); } else if (work) v = .25 + .1 * Math.sin(t / 300); level += (Math.min(1, v * 2.2) - level) * .25;
  x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); const cs = getComputedStyle(document.documentElement), T = calm.matches ? 0 : t / 420, A = Math.min(h / 2 - 2, (1.5 + level * 13) * wake), q = (h / 2 - 2) / 8; x.lineCap = 'round'; for (const k of wake ? [0, 1] : [0]) { x.strokeStyle = cs.getPropertyValue(!wake ? '--line' : work && !want ? '--sel' : '--voice'); x.globalAlpha = k ? .5 : 1; x.lineWidth = k ? 1.4 : 2; x.beginPath(); for (let i = 1; i <= w - 1; i += 4) { const e = Math.sin((i - 1) / (w - 2) * Math.PI) ** .5, y = h / 2 + Math.sin(i / 26 + T + k * Math.PI) * A * q * e; i === 1 ? x.moveTo(i, y) : x.lineTo(i, y); } x.stroke(); } x.globalAlpha = 1;
})(0);
on('open', () => { typed = ''; });
