// IA locale : Volubile parle directement à Ollama, LM Studio, llama.cpp, Jan, vLLM ou à un serveur de l'entreprise.
// Le modèle ne fait que répondre en JSON ; la mise en page, l'animation et les vérifications restent ici. Un petit modèle suffit donc.
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { DEFAULTS, describe, steps, scenes, label, isBlank } from '../public/js/core.js';
import { LAYOUTS, THEMES, arrange } from '../public/js/scenes.js';

const KNOWN = [{ key: 'ollama', name: 'Ollama', url: 'http://127.0.0.1:11434' }, { key: 'lmstudio', name: 'LM Studio', url: 'http://127.0.0.1:1234' }, { key: 'llamacpp', name: 'llama.cpp', url: 'http://127.0.0.1:8080' }, { key: 'jan', name: 'Jan', url: 'http://127.0.0.1:1337' }, { key: 'vllm', name: 'vLLM', url: 'http://127.0.0.1:8000' }];
const gb = os.totalmem() / 2 ** 30;
export const ADVICE = gb > 40 ? { model: 'gemma4:26b', size: 19 } : gb > 22 ? { model: 'qwen3.5:9b', size: 7.6 } : { model: 'qwen3.5:4b', size: 4 };

function call(base, path, { body, key, timeout = 0, onData, signal } = {}) { // http natif : fetch abandonne après 5 minutes sans réponse, trop court pour un modèle lent
  return new Promise((ok, ko) => {
    const u = new URL(base.replace(/\/+$/, '') + path), data = body && JSON.stringify(body), req = (u.protocol === 'https:' ? https : http).request(u, { method: data ? 'POST' : 'GET', signal, headers: { accept: 'application/json', ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...(key ? { authorization: 'Bearer ' + key } : {}) } }, res => {
      res.setEncoding('utf8'); let s = ''; const good = res.statusCode < 300; res.on('data', d => { good && onData ? onData(d) : s += d; if (s.length > 8e6) req.destroy(new Error('Réponse trop longue')); }); res.on('end', () => { if (!good) { let m = s; try { const j = JSON.parse(s); m = j.error?.message || j.error || j.message || s; } catch { } const e = new Error(String(m).slice(0, 300) || `Erreur ${res.statusCode}`); e.status = res.statusCode; return ko(e); } if (onData) return ok(); try { ok(JSON.parse(s)); } catch { ko(new Error('Réponse illisible')); } }); res.on('error', ko);
    }); if (timeout) req.setTimeout(timeout, () => req.destroy(new Error('Pas de réponse'))); req.on('error', ko); if (data) req.write(data); req.end();
  });
}

const txt = { type: 'string' }, bits = { type: 'array', items: { type: 'object', properties: { title: txt, text: txt, value: txt, label: txt, items: { type: 'array', items: txt } } } };
const SCENE = { type: 'object', properties: { op: { type: 'string', enum: ['scene'] }, layout: { type: 'string', enum: Object.keys(LAYOUTS) }, chart: { type: 'string', enum: ['column', 'bar', 'line', 'area', 'donut', 'pie', 'progress'] }, title: txt, value: txt, text: txt, items: bits, data: { type: 'array', items: { type: 'object', properties: { label: txt, value: { type: 'number' } }, required: ['label', 'value'] } }, suffix: txt, author: txt, tone: { type: 'string', enum: ['accent', 'dark'] }, note: txt, replace: txt, asset: txt }, required: ['op', 'layout', 'title'] };
const SCHEMA = { type: 'object', properties: { action: txt, ops: { type: 'array', items: { anyOf: [SCENE, { type: 'object', properties: { op: { type: 'string', enum: ['add', 'update', 'remove', 'move', 'doc', 'theme', 'new'] } }, required: ['op'], additionalProperties: true }] } }, reply: txt }, required: ['action', 'ops', 'reply'] };
const FIX = { ...SCHEMA, properties: { ...SCHEMA.properties, ops: { type: 'array', items: SCENE, maxItems: 4 } } };
// Une présentation entière : le format impose les scènes, leur nombre et un plan, pour qu'un petit modèle n'oublie rien
const DECK = n => ({ type: 'object', properties: { action: txt, name: txt, theme: { type: 'string', enum: Object.keys(THEMES) }, plan: { type: 'array', items: txt, minItems: n || 4, maxItems: n || 12 }, scenes: { type: 'array', items: SCENE, minItems: n || 4, maxItems: n || 12 }, reply: txt }, required: ['action', 'name', 'theme', 'plan', 'scenes', 'reply'] });
const deckAsk = (t, empty) => /\b(?:fai[ts]|cr[ée]+|pr[ée]pare|g[ée]n[èe]re|constru|monte|[ée]cri|r[ée]alise|transforme|make|create|build|write|prepare|haz|crea|erstelle|mach|fammi|fa[çz]a|crie)/i.test(t) && (COUNT.test(t) || /pr[ée]sentation|presentaci|presenta[çz]|pr[äa]sentation|diapo|slides?\b|\bdeck\b|\bpitch\b|expos[ée]\b/i.test(t) || (empty && /infographi|rapport|bilan|r[ée]sultats/i.test(t)));
const PROMPT = `You are the designer inside Volubile, a live motion design editor. The user speaks or types to you. Answer with one JSON object:
{"action":"what you are doing, 3 to 6 words","plan":[ ... ],"ops":[ ... ],"reply":"one short sentence for the user"}
action, reply and every visible text are written in the user's language, never in English unless the user writes in English. The ops are applied in order, live on screen.

SCENES. Use them for presentations, slides, infographics, explanations. You give the content, layout and animation are automatic. One scene = one idea, few words.
{"op":"scene","layout":"title","title":"Short title","text":"subtitle"}
{"op":"scene","layout":"statement","title":"One strong sentence with *key words* in stars"}
{"op":"scene","layout":"number","value":"48 %","title":"what it measures","text":"why it matters"}
{"op":"scene","layout":"numbers","title":"...","items":[{"value":"48 %","label":"..."},{"value":"1250","label":"..."}]}
{"op":"scene","layout":"chart","chart":"column","title":"the message of the chart","data":[{"label":"2024","value":12},{"label":"2025","value":18}],"suffix":"%","text":"source"}   chart: column, bar, line, area, donut, pie, progress
{"op":"scene","layout":"list","title":"...","items":[{"title":"Point","text":"detail"},{"title":"Point","text":"detail"}]}
{"op":"scene","layout":"steps","title":"...","items":[{"title":"Step","text":"detail"}]}   3 to 5 steps in order
{"op":"scene","layout":"compare","title":"...","items":[{"title":"Before","items":["...","..."]},{"title":"After","items":["...","..."]}]}
{"op":"scene","layout":"quote","title":"the quote","author":"name"}
{"op":"scene","layout":"end","title":"closing words","text":"contact or next step"}
Options: "tone":"accent" on one or two scenes for rhythm, "note":"speaker notes", "replace":"s2" to rebuild scene s2 instead of adding one.
For a whole presentation: 5 to 8 scenes with varied layouts, starting with title and finishing with end. {"op":"theme","name":"..."} changes the look. Themes: ardoise (light, sober, blue), foret (dark green, elegant), corail (white, warm red), nuit (dark blue, tech), signal (bright yellow, bold), prune (dark purple, premium).

SINGLE ELEMENTS. Canvas pixels, x,y is the center. Times in seconds.
{"op":"update","id":"existing id","fill":"#e5322d"}   change only what is asked; use ids from the project
{"op":"add","type":"text","id":"baseline","text":"...","size":60,"x":960,"y":800,"fill":"#ffffff","enter":{"preset":"up"}}
{"op":"add","type":"ellipse","id":"sun","w":300,"h":300,"x":1500,"y":300,"fill":"#ffcf56","enter":{"preset":"pop"},"loop":{"preset":"float"}}
{"op":"remove","id":"..."}   {"op":"move","id":"...","to":"front"}   {"op":"doc","background":"#112233","duration":8}
types: text, counter (from,to,suffix), rect, ellipse, polygon (sides), star, line (points relative to center, arrowEnd), icon (icon: an English Lucide name, w, h, stroke), chart, pattern (dots, grid, waves, particles, confetti, burst), image (asset)
useful properties: x y w h size fill stroke strokeWidth opacity rotation scale radius text font weight start dur name
enter and exit presets: fade up down left right pop zoom spin drop blur wipe mask typewriter draw. loop presets: float pulse spin sway wiggle beat.

RULES
- Small request: one or two ops. Never rebuild what the user did not mention.
- "it", "this", "ça" mean the selected element.
- Use only figures given by the user. If you must show an example figure, say in reply that it is a placeholder.
- A question or remark that needs no change: "ops":[] and answer in reply.`;

// Projet résumé en quelques lignes : les petits modèles ont peu de mémoire de travail
export function brief(app, max = 70) {
  const d = app.doc, sel = new Set(app.view.selection), t = app.view.time, n = v => Math.round(v * 100) / 100, near = l => { let q = l; while (q.parent) { q = d.layers.find(x => x.id === q.parent); if (!q) return true; } return t >= q.start - .01 && t <= q.start + q.dur + .01; };
  let ls = d.layers; if (ls.length > max) ls = ls.filter(l => !l.parent || sel.has(l.id) || near(l)).slice(0, max * 1.5);
  const line = l => { const D = DEFAULTS[l.type] || {}, p = [`${l.id}: ${l.type}`]; if (l.text) p.push(JSON.stringify(l.text.slice(0, 70))); else if (l.name) p.push(JSON.stringify(label(l))); if (l.type === 'chart') p.push(l.chart, (l.labels || []).map((q, i) => `${q}=${l.series?.[0]?.values?.[i]}`).join(', ').slice(0, 160)); if (l.type === 'counter') p.push(`to=${l.to}${l.suffix || ''}`); if (l.icon) p.push(`icon=${l.icon}`); p.push(`x=${n(l.x)} y=${n(l.y)}`); for (const k of ['w', 'h', 'size', 'rotation', 'scale', 'opacity']) if (l[k] != null && l[k] !== D[k] && !(k === 'scale' && l[k] === 1) && !(k === 'opacity' && l[k] === 1) && l[k]) p.push(`${k}=${n(l[k])}`); for (const k of ['fill', 'stroke']) if (typeof l[k] === 'string') p.push(`${k}=${l[k]}`); if (l.enter?.preset) p.push(`enter=${l.enter.preset}`); if (l.loop?.preset) p.push(`loop=${l.loop.preset}`); p.push(`t=${n(l.start)}..${n(l.start + l.dur)}`); if (l.parent) p.push(`in ${l.parent}`); if (l.hidden) p.push('hidden'); return '- ' + p.join(' '); };
  const b = app.brand, as = Object.values(d.assets).filter(a => a.kind !== 'font');
  return `PROJECT "${d.name}" ${d.width}x${d.height}, ${d.duration}s, background ${typeof d.background === 'string' ? d.background : JSON.stringify(d.background)}, palette ${(d.palette || []).join(' ')}${b?.colors?.length ? `\nCOMPANY BRAND (applied automatically to scenes, respect it): colors ${b.colors.join(' ')}, background ${b.background || '#ffffff'}, text ${b.ink || '#191919'}${b.titleFont ? `, title font ${b.titleFont}` : ''}${b.rules ? `. Rules: ${b.rules.slice(0, 900)}` : ''}` : ''}${as.length ? `\nMEDIA ${as.map(a => `${a.id}=${a.kind} "${a.name}"`).join(', ').slice(0, 600)}` : ''}\nLAYERS back to front${ls.length < d.layers.length ? ` (${d.layers.length - ls.length} more in other scenes)` : ''}:\n${ls.map(line).join('\n') || '(empty)'}\nSELECTED ${[...sel].join(', ') || 'nothing'}. PLAYHEAD ${n(t)}s.`;
}

// Sort les opérations du JSON au fil de son arrivée : chaque élément apparaît dès qu'il est écrit.
export const joined = s => String(s).replace(/(?<![\d.,]|\d[\s\u00a0\u202f])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)/g, m => m.replace(/\D/g, '')); // « 1 250 » devient 1250 : les petits modèles perdent sinon le début du nombre
export const numbers = s => (String(s).match(/\d+(?:[\s\u00a0\u202f]\d{3}(?!\d))*(?:[.,]\d+)?/g) || []).map(n => parseFloat(n.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')));
const figures = l => l.type === 'counter' ? [l.to] : l.type === 'chart' ? [...l.series.flatMap(s => s.values), ...numbers((l.labels || []).join(' ; '))] : l.text ? numbers(l.text) : [], WORDS = ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'], COUNT = new RegExp(`\\b(\\d+|${WORDS.join('|')})\\s+(?:sc[èe]nes?|diapos?(?:itives)?|slides?|pages?|[ée]crans?)`, 'i');
export class Reader {
  constructor(on) { this.s = ''; this.i = 0; this.on = on; this.at = -1; this.action = null; this.count = 0; }
  push(d) {
    this.s += d; if (this.start == null) { const cut = this.s.lastIndexOf('</think>'); if (/<think>/.test(this.s) && cut < 0) return; const j = this.s.indexOf('{', cut < 0 ? 0 : cut); if (j < 0) return; this.start = j; this.i = j; } const s = this.s;
    if (this.action == null) { const m = /"action"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(s.slice(this.start)); if (m) try { this.action = JSON.parse(m[1]); this.on.action?.(this.action); } catch { } }
    if (this.at < 0) { const m = /"(?:ops|scenes)"\s*:\s*\[/.exec(s.slice(this.start)); if (!m) return; this.at = this.i = this.start + m.index + m[0].length; this.depth = 0; this.q = false; }
    for (; !this.closed && this.i < s.length; this.i++) { const c = s[this.i]; if (this.q) { if (c === '\\') this.i++; else if (c === '"') this.q = false; continue; } if (c === '"') this.q = true; else if (c === '{' || c === '[') { if (!this.depth++ && c === '{') this.o = this.i; } else if (c === '}' || c === ']') { if (!this.depth) { this.closed = true; break; } if (!--this.depth && c === '}') try { const op = JSON.parse(s.slice(this.o, this.i + 1)); this.count++; this.on.op?.(op); } catch { this.bad = true; } } }
  }
  field(k) { const m = new RegExp(`"${k}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(this.s); try { return m ? JSON.parse(m[1]) : ''; } catch { return ''; } }
  get plan() { const m = /"plan"\s*:\s*(\[[^\]]*\])/.exec(this.s); if (m) try { return JSON.parse(m[1]).length; } catch { } return 0; }
  get reply() { const m = [...this.s.matchAll(/"reply"\s*:\s*("(?:[^"\\]|\\.)*")/g)].at(-1); if (m) try { return JSON.parse(m[1]); } catch { } return this.start == null ? this.s.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim() : ''; }
}

const LANG = { fr: ['French', 'change la couleur du titre'], en: ['English', 'changes the title color'], es: ['Spanish', 'cambia el color del título'], de: ['German', 'ändert die Titelfarbe'], it: ['Italian', 'cambia il colore del titolo'], pt: ['Portuguese', 'muda a cor do título'] };
const embed = id => /embed|rerank|whisper|tts|bge-|minilm/i.test(id);
export class Local {
  constructor(app) { this.app = app; this.found = []; this.log = []; }
  // Cherche les serveurs ouverts sur cet ordinateur, puis à l'adresse donnée par l'entreprise
  async detect(st = {}, force) {
    if (!force && this.at && Date.now() - this.at < 15000) return this.report(); this.at = Date.now(); const list = [...KNOWN]; if (st.localUrl) list.unshift({ key: 'perso', name: 'Serveur de l’entreprise', url: st.localUrl.replace(/\/v1\/?$/, ''), auth: st.localKey });
    this.found = (await Promise.all(list.map(async s => {
      const o = { timeout: s.key === 'perso' ? 4000 : 1200, key: s.auth }; try { const j = await call(s.url, '/api/tags', o); if (Array.isArray(j.models)) return { ...s, kind: 'ollama', models: j.models.filter(m => !m.remote_host && !embed(m.name)).map(m => ({ id: m.name, size: m.size })) }; } catch { }
      if (s.key === 'ollama') return null; try { const j = await call(s.url, '/v1/models', o); if (Array.isArray(j.data)) return { ...s, kind: 'openai', models: j.data.filter(m => m.id && !embed(m.id)).map(m => ({ id: m.id })) }; } catch { } return null;
    }))).filter(Boolean); return this.report();
  }
  choice() { // le modèle demandé, sinon le plus capable qui tient dans la mémoire
    const want = this.app.settings.models?.local, all = this.found.flatMap(s => s.models.map(m => ({ s, m }))); const w = all.find(x => `${x.s.key}|${x.m.id}` === want || x.m.id === want); if (w) return w;
    return all.filter(x => !(x.m.size > gb * .62 * 2 ** 30)).sort((a, b) => (b.s.key === 'perso') - (a.s.key === 'perso') || (b.m.size || 0) - (a.m.size || 0))[0] || null;
  }
  report() { const c = this.choice(); return { servers: this.found.map(({ key, name, url, models }) => ({ key, name, url, models })), choice: c && { server: c.s.name, key: c.s.key, model: c.m.id }, advice: ADVICE, pulling: this.pulling || null, memory: Math.round(gb) }; }
  async pull(model) { // télécharge un modèle par Ollama, avec sa progression
    if (this.pulling) return; const s = this.found.find(s => s.kind === 'ollama'); if (!s) throw new Error('Ollama n’est pas lancé.'); this.pulling = { model, p: 0 }; const tell = () => this.app.emit('pull', this.pulling); let buf = '', err = null; tell();
    try { await call(s.url, '/api/pull', { body: { model, stream: true }, onData: d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { let j; try { j = JSON.parse(buf.slice(0, i)); } catch { } buf = buf.slice(i + 1); if (j?.error) err = j.error; if (j?.total && Date.now() - (this.pt || 0) > 400) { this.pt = Date.now(); this.pulling.p = (j.completed || 0) / j.total; tell(); } } } }); if (err) throw new Error(err); this.pulling = { model, done: true }; } catch (e) { this.pulling = { model, error: e.message }; } tell(); const failed = this.pulling.error; this.pulling = null; if (failed) return; await this.detect(this.app.settings, true); this.app.saveSettings({ agent: 'local', agentChosen: true, models: { ...this.app.settings.models, local: `${s.key}|${model}` } }); this.app.emit('agents', { agents: this.app.agents.list(), settings: this.app.settings });
  }
  async warm() { // charge le modèle et ses consignes d'avance : la première demande répond plus vite
    if (this.app.settings.agent !== 'local' || this.app.agents.busy || this.ac) return; const c = this.choice(); if (!c || c.s.kind !== 'ollama' || (this.hot === c.m.id && Date.now() - this.hotAt < 25 * 6e4)) return; this.hot = c.m.id; this.hotAt = Date.now(); this.ac = new AbortController(); await this.chat(c, [{ role: 'system', content: PROMPT }, { role: 'user', content: 'ok' }], () => { }, 1).catch(() => { this.hot = null; }); this.ac = null;
  }
  stop() { this.ac?.abort(); this.ac = null; } reset() { this.stop(); this.log = []; }
  async chat({ s, m }, messages, onText, most = 6000, schema = SCHEMA) {
    const signal = this.ac.signal, chars = messages.reduce((n, q) => n + q.content.length + (q.image ? 5000 : 0), 0), need = chars / 3 + 5000, ctx = need > 30000 ? 65536 : need > 15000 ? 32768 : 16384; let buf = '';
    if (s.kind === 'ollama') {
      if (!m.info) { const j = await call(s.url, '/api/show', { body: { model: m.id }, key: s.auth }).catch(() => ({})); m.info = { caps: j.capabilities || [], max: Math.max(0, ...Object.entries(j.model_info || {}).filter(([k]) => /context_length$/.test(k)).map(([, v]) => +v)), think: j.thinking?.values }; }
      const think = m.info.caps.includes('thinking') ? { think: !m.info.think || m.info.think.some(v => v === false || v === 'false') ? false : 'low' } : {}; let err;
      await call(s.url, '/api/chat', { key: s.auth, signal, body: { model: m.id, stream: true, format: schema, keep_alive: '30m', ...think, options: { num_ctx: Math.min(ctx, m.info.max || ctx), num_predict: most, temperature: .4 }, messages: messages.map(({ role, content, image }) => ({ role, content, ...(image && m.info.caps.includes('vision') ? { images: [image] } : {}) })) }, onData: d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { let j; try { j = JSON.parse(buf.slice(0, i)); } catch { } buf = buf.slice(i + 1); if (j?.error) err = j.error; if (j?.message?.content) onText(j.message.content); } } }); if (err) throw new Error(err); return;
    }
    const base = { model: m.id, stream: true, temperature: .5, max_tokens: 6000, messages: messages.map(({ role, content }) => ({ role, content })) }, tries = [{ response_format: { type: 'json_schema', json_schema: { name: 'volubile', schema } }, chat_template_kwargs: { enable_thinking: false } }, { response_format: { type: 'json_schema', json_schema: { name: 'volubile', schema } } }, {}], onData = d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:') || l.endsWith('[DONE]')) continue; let j; try { j = JSON.parse(l.slice(5)); } catch { continue; } if (j.error) throw new Error(j.error.message || j.error); const t = j.choices?.[0]?.delta?.content; if (t) onText(t); } };
    for (let i = m.mode || 0; ; i++) try { await call(s.url, '/v1/chat/completions', { key: s.auth, signal, body: { ...base, ...tries[i] }, onData }); m.mode = i; return; } catch (e) { if (![400, 422, 500].includes(e.status) || i >= tries.length - 1) throw e; } // certains serveurs refusent les options récentes
  }
  // « 1 250 » lu « 250 » par un petit modèle : on remet le chiffre demandé sans rien lui redemander
  mend(text, made) {
    const d = this.app.doc, asked = numbers(text), seen = new Set(d.layers.flatMap(figures)), lost = asked.filter(n => n >= 1000 && !seen.has(n)), ops = []; for (const n of lost) for (const l of d.layers) { const cut = v => typeof v === 'number' && v > 0 && !asked.includes(v) && String(n).endsWith(String(v).padStart(3, '0')); if (!made.includes(l.parent)) continue; if (l.type === 'counter' && cut(l.to)) ops.push({ op: 'update', id: l.id, set: { to: n } }); if (l.type === 'chart' && l.series.some(s => s.values.some(cut))) ops.push({ op: 'update', id: l.id, set: { series: l.series.map(s => ({ ...s, values: s.values.map(v => cut(v) ? n : v) })) } }); } return ops;
  }
  // Ce que la demande contenait et qu'on ne voit nulle part : les petits modèles oublient volontiers la fin d'une liste
  gaps(text, made) {
    if (made.length < 2) return []; const d = this.app.doc, seen = new Set(d.layers.flatMap(figures)), want = numbers(text.replace(new RegExp(COUNT, 'gi'), ' ')).filter(n => !seen.has(n) && !(n >= 1900 && n < 2100)), m = text.match(COUNT), count = m ? +m[1] || WORDS.indexOf(m[1].toLowerCase()) + 2 : 0, out = [];
    if (want.length) out.push(`These figures of the request are shown nowhere: ${want.join(', ')}. ${count && made.length >= count ? 'Put them in the scene where they fit, and send that scene again, complete, with "replace":"its id". Do not add a scene.' : 'Add the scene (often a chart or numbers) that shows them.'}`); if (count > made.length && count < 16) out.push(`The user asked for ${count} scenes and you made ${made.length}. Add the ${count - made.length} missing now, about parts of the request not covered yet.`); return out;
  }
  async run(text, voice, r) { // r : ce que l'agent peut signaler à l'éditeur
    const app = this.app, asked = text; text = joined(text); const back = new Map((asked.match(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+/g) || []).map(q => [q.replace(/\D/g, ''), q.replace(/\D/g, '\u00a0')])), nice = (v, k) => typeof v === 'string' ? back.size && !['op', 'layout', 'id', 'replace', 'asset', 'icon', 'fill', 'stroke'].includes(k) ? v.replace(/(?<![\d.,#])\d{4,}(?![\d.,]\d)/g, m => back.get(m) || m) : v : Array.isArray(v) ? v.map(q => nice(q, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([q, w]) => [q, nice(w, q)])) : v; if (!this.choice()) await this.detect(app.settings, true); const c = this.choice();
    if (!c) return r.done(this.found.length ? `${this.found[0].name} est lancé mais n’a pas encore de modèle. Ouvrez « Agent et voix » pour en télécharger un.` : 'Aucune IA locale n’est lancée sur cet ordinateur. Ouvrez « Agent et voix » pour voir comment faire.');
    this.stop(); const ac = this.ac = new AbortController(), merge = 'turn' + app.agents.turn, who = { label: 'IA locale', merge }, lang = LANG[(app.settings.voiceLang || 'fr').slice(0, 2)] || LANG.fr, sys = { role: 'system', content: PROMPT }, user = q => ({ role: 'user', content: q }), m = text.match(COUNT), count = m ? Math.min(12, +m[1] || WORDS.indexOf(m[1].toLowerCase()) + 2) : 0, deck = deckAsk(text, isBlank(app.doc)), msgs = [sys, ...(deck ? [] : this.log.slice(-4)), user(deck ? `REQUEST${voice ? ' (spoken, may contain transcription mistakes)' : ''}: ${text}\n\nMake the whole presentation${count ? ` in exactly ${count} scenes` : ''}. Answer in ${lang[0]} with {"action":"${lang[1]}","name":"project name","theme":"one of the themes, fitting the subject","plan":[one short line per scene: layout, then its facts and figures],"scenes":[one scene per plan line, with "op":"scene"],"reply":"one short sentence"}. Every fact and figure of the request must appear: series of figures in a chart, lists of points in a list. Invent no figure.${app.brand?.rules ? ' Company rules: ' + app.brand.rules.slice(0, 900) : ''}` : `${brief(app)}\n\nREQUEST${voice ? ' (spoken, may contain transcription mistakes)' : ''}: ${text}\n\nAnswer in ${lang[0]}, "action" included (like "${lang[1]}").`)]; let reply = '', made = 0, free = 0, last = null, total = 0; const built = [], look = Object.keys(THEMES)[[...text].reduce((n, c) => n + c.charCodeAt(0), 0) % 6];
    try {
      for (let round = 0; round < 2; round++) {
        const warn = [], rd = new Reader({ action: a => app.setGoal({ action: a }), op: op => {
          if (ac.signal.aborted) return; if (deck && !round) { op.op = 'scene'; if (!built.length) { const name = rd.field('name'), th = rd.field('theme'); if (!isBlank(app.doc)) app.newProject({ name: (name || 'Présentation').slice(0, 80) }); else if (name) app.apply([{ op: 'doc', set: { name: name.slice(0, 80) } }], who); if (THEMES[th]) app.apply([{ op: 'theme', name: th }], { ...who, origin: 'agent' }); } } if (op.op === 'new') { if (!isBlank(app.doc) && round === 0) app.newProject({ name: String(op.name || 'Présentation').slice(0, 80) }); else if (op.name) app.apply([{ op: 'doc', set: { name: String(op.name) } }], who); return; }
          const o = normalize(nice(op)); if (!o) return; if (o.op === 'scene' && !built.length && isBlank(app.doc) && !app.doc.theme && !app.brand?.colors?.length) app.apply([{ op: 'theme', name: look }], { ...who, origin: 'agent' }); if (o.op === 'theme' && app.doc.theme && built.length) return; app.emit('tool', { name: 'edit', who: 'IA locale', n: 1, what: describe(app.doc, [o]) }); warn.push(...app.apply([o], { ...who, origin: 'agent' })); made++; if (o.op === 'add') free++; if (o.op === 'scene' && o.made) { if (!o.replace) built.push(o.made); if (o.layout === 'end') last = o.made; total = Math.max(total, rd.plan, built.length); app.setGoal({ action: `construit la scène ${built.length || 1}${total > 1 ? ' sur ' + total : ''} : ${String(o.title || o.name || '').replace(/[*\n]/g, ' ').slice(0, 40)}` }); app.emit('play', { action: 'seek', time: Math.max(0, (steps(app.doc).at(-1)?.t || 0) - .05) }); }
        } });
        await this.chat(c, msgs, t => rd.push(t), 6000, deck ? round ? FIX : DECK(count) : SCHEMA); if (ac.signal.aborted) return; reply = nice(rd.reply) || reply; if (!round) this.log.push(user(text), { role: 'assistant', content: rd.s.slice(rd.start || 0).length < 2500 ? rd.s.slice(rd.start || 0) : JSON.stringify({ action: rd.action || '', ops: [{ op: 'doc', name: app.doc.name }], reply: rd.reply }) });
        let bad = warn.filter(w => /introuvable|inconnu|doit être/.test(w)); if (rd.bad || (!rd.count && !rd.reply)) bad.push('Your JSON was incomplete.'); const fix = this.mend(text, built); if (fix.length) app.apply(fix, { ...who, origin: 'agent' }); bad.push(...this.gaps(text, built)); if (!bad.length && free && app.clients.size) { const l = await app.ask('look', { times: [Math.max(0, app.doc.duration - .1)] }, 20000).catch(() => null); if (l?.issues?.length) bad = l.issues; } if (!bad.length || round) break;
        app.setGoal({ action: built.length ? 'complète ce qui manque' : 'corrige un détail' }); msgs.push({ role: 'assistant', content: rd.s.slice(rd.start || 0).slice(0, 6000) || '{}' }, user(`Problems:\n${bad.slice(0, 8).join('\n')}\n\n${brief(app)}\n\n${deck ? `Answer with {"action":"...","ops":[...],"reply":"..."} where ops holds only complete scenes: the scene to add, or the corrected scene with "replace":"its id".` : 'Send only the ops that fix these problems, in the same JSON format.'} Write in ${lang[0]}. If nothing needs fixing, send "ops":[].`));
      }
      const order = scenes(app.doc).map(l => l.id); if (last && order.includes(last) && order.at(-1) !== last && built.length > 1) app.apply(arrange(app.doc, [...order.filter(i => i !== last), last]), { ...who, origin: 'agent' });
      const given = new Set(numbers(text + ' ' + JSON.stringify(this.log))), made2 = new Set(built.flatMap(i => app.doc.layers.filter(l => l.parent === i && ['counter', 'chart'].includes(l.type)).flatMap(figures))), own = [...made2].filter(n => !given.has(n) && !(n >= 1900 && n < 2100)); if (own.length && !/exemple|placeholder|example/i.test(reply)) reply = `${reply} Chiffres d’exemple, à remplacer : ${own.slice(0, 5).map(n => n.toLocaleString('fr-FR')).join(', ')}.`.trim();
      this.log = this.log.slice(-6); r.text(reply || (made ? 'C’est fait.' : 'Je n’ai pas compris. Pouvez-vous reformuler ?')); r.done(null);
    } catch (e) { if (ac.signal.aborted) return; r.done(/ECONNREFUSED|socket hang up|ECONNRESET/.test(e.code + e.message) ? `${c.s.name} ne répond plus. Relancez-le, puis réessayez.` : /memory|alloc/i.test(e.message) ? `Le modèle ${c.m.id} est trop gros pour la mémoire de cet ordinateur. Choisissez-en un plus petit dans « Agent et voix ».` : `${c.s.name} : ${e.message}`); } finally { if (this.ac === ac) this.ac = null; }
  }
}
// Les modèles écrivent les propriétés à plat ou rangées dans set/layer : on accepte les deux.
export function normalize(op) {
  if (!op || typeof op !== 'object' || !op.op) return null; const { op: k, id, to, index, refit, ripple, layer, set, ...rest } = op;
  if (k === 'scene' || k === 'theme') return { ...rest, ...(layer || {}), ...(set || {}), ...(id ? { id } : {}), op: k }; if (k === 'add') return { op: k, layer: { ...rest, ...(set || {}), ...(layer || {}), ...(id && !layer?.id ? { id } : {}) }, ...(index != null ? { index } : {}) };
  if (k === 'update') return { op: k, id: id ?? layer?.id, set: { ...rest, ...(layer || {}), ...(set || {}) } }; if (k === 'doc') return { op: k, set: { ...rest, ...(set || {}) }, ...(refit ? { refit } : {}) }; if (k === 'remove') return { op: k, id, ripple: true }; return { op: k, id, to };
}
