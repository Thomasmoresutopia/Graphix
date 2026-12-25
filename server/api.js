// L'agent par clé d'API : Graphix parle directement au modèle choisi, sans logiciel à installer.
// Deux langages suffisent : celui d'Anthropic, et celui d'OpenAI que presque tous les autres comprennent.
import { TOOLS, handleRpc } from './mcp.js';
import { GUIDE } from './guide.js';

export const PROVIDERS = {
  anthropic: { name: 'Claude (Anthropic)', url: 'https://api.anthropic.com', keys: 'https://platform.claude.com/settings/keys', model: 'claude-opus-5-6' },
  openai: { name: 'OpenAI', url: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
  google: { name: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey' },
  mistral: { name: 'Mistral', url: 'https://api.mistral.ai/v1', keys: 'https://console.mistral.ai/api-keys' },
  openrouter: { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/keys' },
  other: { name: 'Autre service compatible OpenAI', url: '' },
};
const RETRY = new Set([429, 500, 502, 503, 529]), wait = (ms, s) => new Promise((ok, ko) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); ko(new Error('arrêté')); }, { once: true }); });
const why = (st, m) => st === 401 || st === 403 ? 'La clé est refusée. Vérifiez-la dans « Agent et voix ».' : st === 404 ? 'Ce modèle n’existe pas chez ce fournisseur. Choisissez-en un autre dans « Agent et voix ».' : st === 402 ? 'Le compte n’a plus de crédit.' : st === 429 ? 'Trop de demandes ou crédit épuisé chez ce fournisseur. ' + m : m;
const http = async (url, { headers, body, signal } = {}) => { for (let i = 0; ; i++) { let r; try { r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body), signal }); } catch (e) { if (signal?.aborted || i > 1) throw signal?.aborted ? e : new Error('Le fournisseur est injoignable. Vérifiez votre connexion.'); await wait(1500 * (i + 1), signal); continue; } if (r.ok) return r; const t = await r.text(); if (RETRY.has(r.status) && i < 3) { await wait(Math.min(20000, (+r.headers.get('retry-after') || 2 ** (i + 1)) * 1000), signal); continue; } let m = t; try { const j = JSON.parse(t), e = (Array.isArray(j) ? j[0] : j).error; m = e?.message || e || j.message || t; } catch { } throw Object.assign(new Error(why(r.status, String(m).slice(0, 300))), { status: r.status }); } };
async function* events(r) { let buf = ''; const d = new TextDecoder(); for await (const c of r.body) { buf += d.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:')) continue; const s = l.slice(5).trim(); if (s === '[DONE]') return; let j; try { j = JSON.parse(s); } catch { continue; } yield j; } } }

export class Direct {
  constructor(app) { this.app = app; this.log = []; this.size = 0; }
  conf() { const a = this.app.settings.api || {}, p = PROVIDERS[a.provider] || PROVIDERS.anthropic; return { ...p, id: PROVIDERS[a.provider] ? a.provider : 'anthropic', url: (a.url || p.url).replace(/\/+$/, ''), key: this.app.secrets.get('api-' + (a.provider || 'anthropic')), model: a.model || p.model }; }
  ready() { const c = this.conf(); return !!((c.key || c.id === 'other') && c.model && c.url); }
  stop() { this.ac?.abort(); this.ac = null; } reset() { this.stop(); this.log = []; this.size = 0; }
  async models() { const c = this.conf(), r = await (await http(c.id === 'anthropic' ? c.url + '/v1/models?limit=100' : c.url + '/models', { headers: this.auth(c), signal: AbortSignal.timeout(15000) })).json(); return (r.data || r.models || []).map(m => ({ id: String(m.id || m.name).replace(/^models\//, ''), name: m.display_name || m.name || m.id })).filter(m => !/embed|whisper|tts|dall-e|moderation|image|transcribe|realtime|audio|imagen|veo/i.test(m.id)); }
  auth(c) { return c.id === 'anthropic' ? { 'x-api-key': c.key, 'anthropic-version': '2023-06-01' } : c.key ? { authorization: 'Bearer ' + c.key } : {}; }
  async run(body, r) {
    const c = this.conf(); if (!this.ready()) return r.done('Indiquez une clé et un modèle dans « Agent et voix ».'); this.stop(); const ac = this.ac = new AbortController(), sess = {}; if (this.for !== c.id + c.model + c.url) { this.for = c.id + c.model + c.url; this.log = []; this.size = 0; }
    if (this.size > 160000) { const t = this.told || ''; this.log = []; this.size = 0; if (t) body = `Earlier in this conversation: ${t}\n\n${body}`; } const mark = this.log.length; this.log.push({ role: 'user', content: body });
    try {
      for (let turn = 0; turn < 40; turn++) {
        const m = c.id === 'anthropic' ? await this.claude(c, r, ac.signal) : await this.openai(c, r, ac.signal); if (!m.calls.length) { this.told = ((this.told || '') + ' ' + m.text).slice(-3000); return r.done(m.error || null); }
        const out = await Promise.all(m.calls.map(async q => { r.tool(q.name); if (q.bad) return { q, isError: true, content: [{ type: 'text', text: 'The arguments were not valid JSON. Send the call again.' }] }; const x = await handleRpc(this.app, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: q.name, arguments: q.args } }, sess, true); return { q, ...(x.result || { isError: true, content: [{ type: 'text', text: x.error?.message || 'error' }] }) }; })); if (ac.signal.aborted) return;
        if (c.id === 'anthropic') this.log.push({ role: 'user', content: out.map(o => ({ type: 'tool_result', tool_use_id: o.q.id, ...(o.isError ? { is_error: true } : {}), content: o.content.map(x => x.type === 'image' ? { type: 'image', source: { type: 'base64', media_type: x.mimeType, data: x.data } } : { type: 'text', text: x.text }) })) });
        else { const im = []; for (const o of out) { this.log.push({ role: 'tool', tool_call_id: o.q.id, content: o.content.filter(x => x.type === 'text').map(x => x.text).join('\n') || 'ok' }); im.push(...o.content.filter(x => x.type === 'image')); } if (im.length && !this.blind) this.log.push({ role: 'user', content: [{ type: 'text', text: 'Rendered image:' }, ...im.map(x => ({ type: 'image_url', image_url: { url: `data:${x.mimeType};base64,${x.data}` } }))] }); }
      } r.done('L’agent a fait beaucoup d’étapes sans conclure. Demandez-lui de continuer si besoin.');
    } catch (e) { if (ac.signal.aborted) { this.log.length = mark; return; } this.log.length = mark; r.done(e.message); } finally { if (this.ac === ac) this.ac = null; }
  }
  async claude(c, r, signal) {
    const res = await http(c.url + '/v1/messages', { headers: { ...this.auth(c), 'anthropic-beta': 'server-side-fallback-2026-07-01' }, signal, body: { model: c.model, max_tokens: 64000, stream: true, cache_control: { type: 'ephemeral' }, system: GUIDE, ...(/haiku-4|sonnet-4-5|opus-4-5/.test(c.model) ? {} : { output_config: { effort: 'medium' } }), ...(/fable-5|opus-5|sonnet-5-[56]/.test(c.model) ? { fallbacks: 'default' } : {}), tools: TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema, eager_input_streaming: true })), messages: this.log } });
    const bl = []; let stop = '', text = '', err = null; for await (const e of events(res)) {
      if (e.type === 'message_start') this.size = (e.message.usage?.input_tokens || 0) + (e.message.usage?.cache_read_input_tokens || 0) + (e.message.usage?.cache_creation_input_tokens || 0);
      if (e.type === 'content_block_start') { bl[e.index] = { ...e.content_block }; if (e.content_block.type === 'tool_use') bl[e.index].json = ''; if (e.content_block.type === 'text') r.block(); }
      if (e.type === 'content_block_delta') { const b = bl[e.index], d = e.delta; if (d.type === 'text_delta') { b.text += d.text; text += d.text; r.text(d.text); } else if (d.type === 'input_json_delta') b.json += d.partial_json; else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking; else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature; }
      if (e.type === 'message_delta') stop = e.delta.stop_reason || stop; if (e.type === 'error') throw new Error(e.error?.message || 'Erreur du fournisseur');
    }
    const calls = []; for (const b of bl) if (b?.type === 'tool_use') { try { b.input = b.json ? JSON.parse(b.json) : b.input || {}; calls.push({ id: b.id, name: b.name, args: b.input }); } catch { b.input = {}; calls.push({ id: b.id, name: b.name, bad: true }); } delete b.json; } const content = bl.filter(b => b && !(b.type === 'text' && !b.text)); 
    if (stop === 'refusal') { r.block(); err = 'Le modèle a refusé cette demande.'; } else if (stop === 'max_tokens') err = 'La réponse était trop longue et s’est arrêtée. Demandez une partie à la fois.'; else if (stop === 'schema_enforcement_failed') err = 'Le modèle n’a pas produit une réponse utilisable. Réessayez.';
    if (err) { this.log.length = 0; return { text, calls: [], error: err }; } if (content.length) this.log.push({ role: 'assistant', content }); return { text, calls: stop === 'tool_use' ? calls : [] };
  }
  async openai(c, r, signal) {
    const body = { model: c.model, stream: true, messages: [{ role: 'system', content: GUIDE }, ...this.log], tools: TOOLS.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.inputSchema } })) }; let res;
    try { res = await http(c.url + '/chat/completions', { headers: this.auth(c), signal, body }); } catch (e) { if (e.status !== 400 || this.blind || !/image|vision|multimodal|content/i.test(e.message)) throw e; this.blind = true; this.log = this.log.filter(m => !(Array.isArray(m.content) && m.content.some(x => x.type === 'image_url'))); body.messages = [body.messages[0], ...this.log]; res = await http(c.url + '/chat/completions', { headers: this.auth(c), signal, body }); }
    let text = '', first = true, end = ''; const tc = []; for await (const e of events(res)) { if (e.error) throw new Error(e.error.message || String(e.error)); if (e.usage?.prompt_tokens) this.size = e.usage.prompt_tokens; const ch = e.choices?.[0], d = ch?.delta; if (ch?.finish_reason) end = ch.finish_reason; if (!d) continue; if (typeof d.content === 'string' && d.content) { if (first) { r.block(); first = false; } text += d.content; r.text(d.content); } for (const t of d.tool_calls || []) { const i = t.index ?? (t.id ? tc.length : tc.length - 1), q = tc[i] ||= { id: '', name: '', json: '', x: {} }; if (t.id) q.id = t.id; if (t.function?.name) q.name += t.function.name; if (t.function?.arguments) q.json += t.function.arguments; const { index, id, type, function: f, ...x } = t; Object.assign(q.x, x); } }
    if (!this.size) this.size = JSON.stringify(this.log).length / 4; const list = tc.filter(Boolean).map((q, i) => ({ ...q, id: q.id || `appel-${Date.now()}-${i}` })); this.log.push({ role: 'assistant', content: text || null, ...(list.length ? { tool_calls: list.map(q => ({ ...q.x, id: q.id, type: 'function', function: { name: q.name, arguments: q.json || '{}' } })) } : {}) });
    if (!list.length && end === 'length') return { text, calls: [], error: 'La réponse était trop longue et s’est arrêtée.' }; return { text, calls: list.map(q => { try { return { id: q.id, name: q.name, args: JSON.parse(q.json || '{}') }; } catch { return { id: q.id, name: q.name, bad: true }; } }) };
  }
}
