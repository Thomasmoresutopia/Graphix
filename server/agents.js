// Lance l'agent choisi (Claude Code, Codex, OpenCode, Hermes ou commande libre) et relaie ce qu'il dit à l'éditeur.
import { spawn, execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { GUIDE } from './guide.js';
import { contextFor } from './mcp.js';
import { Local } from './local.js';
import { Direct } from './api.js';
import { ACP, AcpLink } from './acp.js';

const WIN = process.platform === 'win32', H = os.homedir();
const EXTRA = [path.join(H, '.local/bin'), path.join(H, '.claude/local'), path.join(H, '.opencode/bin'), path.join(H, '.npm-global/bin'), path.join(H, '.bun/bin'), path.join(H, '.hermes/bin'), ...(WIN ? [path.join(process.env.APPDATA || '', 'npm'), path.join(process.env.LOCALAPPDATA || '', 'Programs/claude')] : ['/opt/homebrew/bin', '/usr/local/bin'])];
// Lancé depuis le menu Linux, on n'a pas le PATH du terminal (nvm, npm…) : on le demande au shell de l'utilisateur.
function shellPath() {
  if (!process.argv.includes('--menu') || WIN) return [];
  try { const o = execFileSync(process.env.SHELL || '/bin/sh', ['-ilc', 'printf "\\n__CHEMIN__%s\\n" "$PATH"'], { timeout: 4000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); return (o.match(/__CHEMIN__(.*)/)?.[1] || '').split(':'); } catch { return []; }
}
const PATHS = [...new Set([...(process.env.PATH || process.env.Path || '').split(path.delimiter), ...shellPath(), ...EXTRA])].filter(Boolean);
const ENV = { ...process.env, PATH: PATHS.join(path.delimiter) }; if (WIN) delete ENV.Path;

export function which(cmd) {
  if (!cmd) return null;
  const exts = WIN ? ['.exe', '.cmd', '.bat'] : [''], ok = f => { try { return fs.statSync(f).isFile() && (WIN || (fs.accessSync(f, fs.constants.X_OK), true)); } catch { return false; } };
  if (path.isAbsolute(cmd)) return [cmd, ...exts.map(e => cmd + e)].find(ok) || null;
  for (const d of PATHS) for (const e of exts) { const f = path.join(d, cmd + e); if (ok(f)) return f; }
  return null;
}
// Les .cmd de npm passent par cmd.exe : chaque argument doit être protégé deux fois.
const META = /([()\][%!^"`<>&|;, *?])/g;
export function cmdEscape(a) { a = String(a).replace(/[\r\n]+/g, ' ').replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1'); return `"${a}"`.replace(META, '^$1').replace(META, '^$1'); }
export function launch(file, args, opt = {}) {
  const o = { env: { ...ENV, ...opt.env }, cwd: opt.cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: !WIN };
  if (WIN && /\.(cmd|bat)$/i.test(file)) return spawn(process.env.comspec || 'cmd.exe', ['/d', '/s', '/c', `"${[file.replace(META, '^$1'), ...args.map(cmdEscape)].join(' ')}"`], { ...o, windowsVerbatimArguments: true });
  return spawn(file, args, o);
}
function kill(p) { if (!p || p.exitCode != null) return; try { WIN ? execFile('taskkill', ['/pid', String(p.pid), '/t', '/f'], () => { }) : process.kill(-p.pid, 'SIGTERM'); } catch { try { p.kill(); } catch { } } }

const short = n => String(n || '').replace(/^mcp__graphix__|^mcp_graphix_|^graphix[_.]/, '');
const ADAPTERS = {
  local: { name: 'IA locale', install: 'https://ollama.com/download', local: true },
  api: { name: 'Clé d’API', install: '', direct: true },
  claude: {
    name: 'Claude', bin: 'claude', install: 'https://code.claude.com/docs', persistent: true,
    env: () => ({ ENABLE_TOOL_SEARCH: 'false' }), // tous les outils tout de suite : un aller-retour de moins
    args: (s, c) => ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--mcp-config', c.mcpFile, '--strict-mcp-config', '--tools', '', '--allowedTools', 'mcp__graphix', '--system-prompt-file', c.guideFile, ...(c.model ? ['--model', c.model] : []), ...(s ? ['--resume', s] : [])],
    input: t => JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: t }] } }) + '\n',
    line(e, r) {
      if (e.session_id) r.session(e.session_id);
      if (e.type === 'stream_event' && !e.parent_tool_use_id) { const d = e.event; if (d.type === 'content_block_delta' && d.delta.type === 'text_delta') r.text(d.delta.text); else if (d.type === 'content_block_start' && d.content_block.type === 'text') r.block(); else if (d.type === 'content_block_start' && d.content_block.type === 'tool_use') r.tool(short(d.content_block.name)); }
      else if (e.type === 'result') r.done(e.is_error ? e.result || e.errors?.join(' ') || e.subtype || 'erreur' : null);
    },
    connect: url => ['mcp', 'add', '--transport', 'http', '--scope', 'user', 'graphix', url],
  },
  codex: {
    name: 'Codex', bin: 'codex', install: 'https://developers.openai.com/codex', prelude: true,
    args: (s, c) => ['exec', ...(s ? ['resume'] : []), '--json', '--skip-git-repo-check', '-c', 'sandbox_mode=read-only', '-c', `mcp_servers.graphix.url=${c.url}`, '-c', 'mcp_servers.graphix.default_tools_approval_mode=approve', ...(c.model ? ['-m', c.model] : []), ...(s ? [s] : []), '-'],
    input: t => t,
    line(e, r) {
      if (e.thread_id) r.session(e.thread_id); const i = e.item;
      if (e.type === 'item.completed' && i?.type === 'agent_message') { r.block(); r.text(i.text); } else if (e.type === 'item.started' && i?.type === 'mcp_tool_call') r.tool(short(i.tool));
      else if (e.type === 'turn.failed') r.fail(e.error?.message); else if (e.type === 'error') r.fail(e.message);
    },
    connect: url => ['mcp', 'add', 'graphix', '--url', url],
  },
  opencode: {
    name: 'OpenCode', bin: 'opencode', install: 'https://opencode.ai', prelude: true,
    args: (s, c) => ['run', '--format', 'json', ...(c.model ? ['-m', c.model] : []), ...(s ? ['-s', s] : [])],
    env: c => ({ OPENCODE_CONFIG_CONTENT: JSON.stringify({ mcp: { graphix: { type: 'remote', url: c.url, enabled: true } }, permission: { edit: 'deny', bash: 'deny', webfetch: 'deny', external_directory: 'deny' } }) }),
    input: t => t,
    line(e, r) { if (e.sessionID) r.session(e.sessionID); if (e.type === 'text' && e.part?.text) { r.block(); r.text(e.part.text); } else if (e.type === 'tool_use') r.tool(short(e.part?.tool)); else if (e.type === 'error') r.fail(e.error?.data?.message || e.error?.name || 'erreur'); },
  },
  hermes: {
    name: 'Hermes', bin: 'hermes', install: 'https://hermes-agent.nousresearch.com', prelude: true, needsConnect: true, plain: true,
    args: (s, c, t) => ['chat', '-Q', '--source', 'tool', '-t', 'graphix', ...(c.model ? ['-m', c.model] : []), ...(s ? ['--resume', s] : []), '-q', t],
    raw(l, r) { const m = l.match(/^\s*session_id:\s*(\S+)/); if (m) r.session(m[1]); else if (/Unknown toolsets:.*graphix/.test(l)) r.fail('Hermes n’est pas encore relié à Graphix : tapez « agent », puis « Relier au terminal » en face de Hermes.'); else if (!/^\s*(Warning:|⚠|↻)/.test(l)) r.text(l.trimEnd() + '\n'); },
    connect: url => ['config', 'set', 'mcp_servers.graphix.url', url],
  },
  ...Object.fromEntries(Object.entries(ACP).map(([k, [name, bin, args, install]]) => [k, { name, bin, install, prelude: true, acp: args }])),
  custom: {
    name: 'Autre agent', prelude: true, plain: true, raw(l, r) { r.text(l + '\n'); },
  },
};
const splitCmd = s => (s.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(x => x.replace(/^(["'])(.*)\1$/, '$2'));

export class Agents {
  constructor(app) { this.app = app; this.queue = []; this.busy = false; this.turn = 0; this.sessions = {}; this.proc = null; this.local = new Local(app); this.direct = new Direct(app); this.files = path.join(app.home, '.agent'); fs.mkdirSync(this.files, { recursive: true }); }
  get current() { const k = this.app.settings.agent; return ADAPTERS[k] && { key: k, ...ADAPTERS[k] }; }
  list() { return Object.entries(ADAPTERS).map(([k, a]) => ({ key: k, name: a.name, install: a.install, found: a.local ? !!this.local.choice() : a.direct ? this.direct.ready() : k === 'custom' ? !!this.app.settings.customCommand : !!which(a.bin), ...(a.local ? { model: this.local.choice()?.m.id } : {}), connectable: !!a.connect, ...(a.direct ? { model: this.direct.ready() ? this.direct.conf().model : '' } : {}), acp: !!a.acp })); }
  conf() {
    const url = `${this.app.url}/mcp?via=app`, mcpFile = path.join(this.files, 'mcp.json'), guideFile = path.join(this.files, 'guide.md');
    fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { graphix: { type: 'http', url } } })); fs.writeFileSync(guideFile, GUIDE);
    return { url, mcpFile, guideFile, model: (this.app.settings.models || {})[this.app.settings.agent] || '' };
  }
  status() { this.app.emit('agent', { state: this.busy ? 'busy' : 'idle', queue: this.queue.length }); }
  async prompt(text, voice) {
    text = String(text).trim().slice(0, 20000); if (!text) return;
    const s = this.app.settings, me = this.list().find(a => a.key === s.agent); if (me && !me.found && s.agent !== 'local' && s.agent !== 'custom' && s.agent !== 'api') { const r = await this.local.detect(s, true).catch(() => null); if (r?.choice) { s.agent = 'local'; this.app.emit('agents', { agents: this.list(), settings: s }); } } // l'agent choisi manque mais une IA locale tourne
    this.queue.push({ text, voice }); this.status(); if (!this.busy) this.next();
  }
  stop() { this.queue = []; this.stopped = true; const p = this.proc; this.proc = null; kill(p); this.link = null; this.local.stop(); this.direct.stop(); if (this.busy) this.finish('arrêté'); this.status(); }
  reset() { this.stop(); this.sessions = {}; this.local.reset(); this.direct.reset(); }
  next() {
    const q = this.queue.shift(); if (!q) { this.busy = false; this.status(); return; }
    const a = this.current, app = this.app; this.busy = true; this.stopped = false; this.turn++; this.err = null; this.out = ''; this.status();
    app.atelier?.snapshot(q.text, a?.name || 'Agent'); app.media.made = 0; app.emit('agent', { state: 'start', text: q.text }); app.setGoal({ goal: q.text.slice(0, 200), action: 'réfléchit', who: a?.name || 'Agent', state: 'busy' });
    if (a?.local) { const id = this.turn, on = f => x => { if (this.turn === id && this.busy) f(x); }; this.local.run(q.text, q.voice, { text: on(t => { this.out += t; app.emit('agent', { state: 'text', text: t }); }), done: on(e => this.finish(e)) }); return; }
    if (a?.direct) { const id = this.turn, on = f => (...x) => { if (this.turn === id && this.busy) f(...x); }; this.direct.run(`<state>${JSON.stringify(contextFor(app))}</state>\n\nUser request${q.voice ? ' (spoken, transcribed automatically)' : ''}: ${q.text}`, { block: on(() => { if (this.out && !this.out.endsWith('\n')) { this.out += '\n'; app.emit('agent', { state: 'text', text: '\n' }); } }), text: on(t => { this.out += t; app.emit('agent', { state: 'text', text: t }); }), tool: on(n => app.emit('agent', { state: 'tool', tool: n })), done: on(e => this.finish(e)) }); return; }
    const custom = a?.key === 'custom' ? splitCmd(app.settings.customCommand || '') : null, bin = custom ? which(custom[0]) : a && which(a.bin);
    if (!bin) return this.finish(a ? `${a.name} n’est pas installé sur cet ordinateur. Tapez « agent » pour en choisir un autre.` : 'Aucun agent choisi. Tapez « agent » pour en choisir un.');
    const s = this.sessions[a.key], c = this.conf();
    const body = `${a.prelude && !s && !(a.acp && this.link && !this.link.dead) ? GUIDE + '\n\n' : ''}<state>${JSON.stringify(contextFor(app))}</state>\n\nUser request${q.voice ? ' (spoken, transcribed automatically)' : ''}: ${q.text}`;
    const r = { // ce que les adaptateurs peuvent signaler
      session: id => { this.sessions[a.key] = id; }, block: () => { if (this.out && !this.out.endsWith('\n')) r.text('\n'); }, text: t => { this.out += t; app.emit('agent', { state: 'text', text: t }); },
      tool: n => app.emit('agent', { state: 'tool', tool: n }), done: e => this.finish(e), fail: e => { this.err = e || 'erreur'; },
    };
    this.r = r;
    if (a.acp) { this.acp(a, c, bin, body, r); return; }
    if (a.persistent && this.proc && this.procKey === a.key + c.model) { try { this.proc.stdin.write(a.input(body)); return; } catch { this.proc = null; } }
    kill(this.proc); this.procKey = a.key + c.model;
    let args, input = null;
    if (custom) { args = custom.slice(1); const i = args.findIndex(x => x.includes('{prompt}')); if (i >= 0) args[i] = args[i].replace('{prompt}', () => body); else input = body; }
    else { args = a.args(s, c, body); input = a.input?.(body); }
    let p; try { p = launch(bin, args, { cwd: app.home, env: a.env?.(c) }); } catch (e) { return this.finish(e.message); }
    this.proc = p; let buf = '', er = '';
    const line = l => { if (this.proc !== p) return; if (a.plain) { this.r && a.raw(l.replace(/\x1b\[[\d;?]*[a-zA-Z]/g, ''), this.r); return; } l = l.trim(); if (l[0] !== '{') return; let e; try { e = JSON.parse(l); } catch { return; } a.line(e, this.r); };
    p.stdout.setEncoding('utf8').on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
    p.stderr.setEncoding('utf8').on('data', d => { er = (er + d).slice(-3000); if (a.key === 'hermes') for (const l of d.split('\n')) if (/session_id:/.test(l)) line(l); });
    p.stdin.on('error', () => { }); p.on('error', e => { if (this.proc === p) { this.proc = null; this.finish(e.message); } });
    p.on('close', code => { if (this.proc !== p) return; if (buf) line(buf); this.proc = null; if (!this.busy) return; if (code && s && !this.out && a.persistent) { delete this.sessions[a.key]; } this.finish(this.err || (code ? er.trim().split('\n').slice(-3).join(' ').slice(0, 400) || `${a.name} s'est arrêté (code ${code})` : null)); });
    if (input != null) p.stdin.write(input); if (!a.persistent) p.stdin.end();
  }
  async acp(a, c, bin, body, r) { // le même processus sert à toute la conversation
    const turn = this.turn, key = a.key + c.model; try {
      if (!this.link || this.link.dead || this.procKey !== key) { kill(this.proc); this.procKey = key; const p = this.proc = launch(bin, a.acp, { cwd: this.files }), l = this.link = new AcpLink(p, { cwd: this.files, url: c.url, model: c.model }); await l.start(); } const e = await this.link.prompt(body, r); if (turn === this.turn) this.finish(e);
    } catch (e) { if (turn !== this.turn || !this.busy) return; kill(this.proc); this.proc = this.link = null; this.finish(/auth|login|sign in|credential/i.test(e.message) ? `${a.name} n’est pas connecté à son compte. Ouvrez-le une fois dans un terminal pour vous connecter, puis réessayez.` : `${a.name} : ${e.message}`); }
  }
  finish(error) { if (!this.busy) return; this.app.setGoal({ state: error === 'arrêté' ? 'idle' : error ? 'error' : 'done', action: error && error !== 'arrêté' ? error : this.out.trim().slice(0, 600) }); this.app.emit('agent', { state: 'done', error: error || null, text: this.out.trim() }); this.busy = false; this.next(); }
  connect(key) { // inscrit Graphix dans la configuration de l'agent, pour le piloter depuis son propre terminal
    const a = ADAPTERS[key], bin = a?.connect && which(a.bin); if (!bin) return Promise.resolve({ ok: false, message: `${a?.name || key} est introuvable sur cet ordinateur.` });
    return new Promise(res => { let o = ''; const p = launch(bin, a.connect(`${this.app.url}/mcp`), { cwd: this.app.home }), t = setTimeout(() => kill(p), 40000); p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.stdin.on('error', () => { }); p.stdin.end(); p.on('error', e => { clearTimeout(t); res({ ok: false, message: e.message }); }); p.on('close', c => { clearTimeout(t); const m = o.replace(/\x1b\[[\d;?]*[a-zA-Z]/g, '').trim().slice(-400); res({ ok: c === 0 || /already exists/i.test(m), message: m }); }); });
  }
  shutdown() { kill(this.proc); }
}
