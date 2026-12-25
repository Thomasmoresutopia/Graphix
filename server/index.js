#!/usr/bin/env node
// Graphix : serveur local. Sert l'éditeur, garde le projet, et ouvre le pilotage par agent (MCP).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { newDoc, applyOp, brandOps, scenes } from '../public/js/core.js';
import { expand, ripple, logoPlate } from '../public/js/scenes.js';
import { handleRpc } from './mcp.js';
import { Agents, which } from './agents.js';
import { openWindow, shelf } from './navigateur.js';
import { WEB_OPS, slug, expandWeb, setIcons, setStyles } from '../public/js/web.js';
import { Voices } from './voix.js';
import { sound } from './sons.js';
import { TEMPLATES as BASE } from './templates.js';
import { WEB_TEMPLATES } from './modeles-web.js';
import { Secrets } from './secrets.js';
import { Media } from './media.js';
import { Atelier } from './atelier.js';
import { FORMATS as WEB_OUT } from './sorties.js';
import { PROVIDERS } from './api.js';
import { listClients, plug } from './relier.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PUB = path.join(ROOT, 'public');
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const PORT = +opt('port', process.env.GRAPHIX_PORT || 4747), HOME = dossier();
function dossier() { // l'application s'appelait Volubile : on reprend son dossier. Un clone du dépôt rangé dans ~/Graphix n'est pas un dossier de projets.
  const said = opt('dossier', process.env.GRAPHIX_HOME || process.env.VOLUBILE_HOME); if (said) return path.resolve(said);
  let d = path.join(os.homedir(), 'Graphix'); const old = path.join(os.homedir(), 'Volubile'); if (fs.existsSync(path.join(d, 'package.json'))) d = path.join(os.homedir(), 'Graphix-projets');
  if (!fs.existsSync(d) && fs.existsSync(path.join(old, 'projets'))) try { fs.renameSync(old, d); } catch { return old; } return d;
}
const MIME = { pdf: 'application/pdf', html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', txt: 'text/plain; charset=utf-8', zip: 'application/zip', md: 'text/markdown; charset=utf-8', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
const KIND = { image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg'], video: ['mp4', 'webm', 'mov'], audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'], font: ['ttf', 'otf', 'woff', 'woff2'] };
const ext = f => path.extname(f).slice(1).toLowerCase(), safe = s => String(s).normalize('NFC').replace(/[^\p{L}\p{N} ._()-]+/gu, '-').replace(/^\.+/, '').trim().slice(0, 100) || 'fichier';
const TEMPLATES = [...BASE, ...WEB_TEMPLATES];
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeFile = (f, s) => { fs.writeFileSync(f + '.tmp', s); fs.renameSync(f + '.tmp', f); };

const GUEST_EVENTS = new Set(['ops', 'doc', 'goal', 'brand', 'voix', 'people']); // ce qu'un invité reçoit : le projet, jamais les réglages
class App {
  constructor() {
    this.version = readJson(path.join(ROOT, 'package.json'), {}).version; this.home = HOME; this.url = `http://127.0.0.1:${PORT}`;
    this.dir = path.join(HOME, 'projets'); this.exports = path.join(HOME, 'exports'); fs.mkdirSync(this.dir, { recursive: true }); fs.mkdirSync(this.exports, { recursive: true });
    this.clients = new Set(); this.asks = new Map(); this.view = { selection: [], time: 0 }; this.ext = new Map(); this.rev = 0;
    this.brandDir = path.join(HOME, 'charte'); this.brand = readJson(path.join(this.brandDir, 'charte.json'), null); this.goal = { state: 'idle' }; this.icons = readJson(path.join(PUB, 'vendor/icons.json'), {}); setIcons(this.icons); this.styles = readJson(path.join(PUB, 'vendor/styles.json'), []); setStyles(this.styles); this.settings = readJson(path.join(HOME, 'reglages.json'), {}); this.secrets = new Secrets(HOME); this.media = new Media(this); this.agents = new Agents(this);
    if (!this.settings.agent) { this.settings.agent = ['claude', 'codex', 'opencode', 'hermes'].find(k => which(k)) || 'local'; }
    this.agents.local.detect(this.settings).then(r => { if (!this.settings.agentChosen && r.choice && !this.agents.list().find(a => a.key === this.settings.agent)?.found) this.settings.agent = 'local'; this.emit('agents', { agents: this.agents.list(), settings: this.settings }); if (this.clients.size) this.agents.local.warm(); }).catch(() => { });
    if (!(this.settings.project && fs.existsSync(this.file(this.settings.project))) ) { const p = this.listProjects()[0]; if (p) this.settings.project = p.id; else { this.settings.project = null; } }
    this.settings.project ? this.load(this.settings.project) : this.create(TEMPLATES[0].make()); this.voices = new Voices(this); this.atelier = new Atelier(this, PUB);
  }
  file(id) { return path.join(this.dir, path.basename(String(id)), 'projet.json'); }
  emit(type, data) { const s = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`; for (const c of this.clients) if (!c.guest || GUEST_EVENTS.has(type)) c.res.write(s); if (type === 'agent' && data.state === 'idle') setTimeout(() => this.voices?.film(), 50); }
  saveSettings(p) { Object.assign(this.settings, p); writeFile(path.join(HOME, 'reglages.json'), JSON.stringify(this.settings, null, 2)); }
  // --- projets
  load(id) { const d = readJson(this.file(id)); if (!d?.layers) throw new Error('Projet introuvable ou illisible : ' + id); this.id = path.basename(String(id)); this.doc = newDoc(d); this.undo = []; this.redo = []; this.view = { selection: [], time: 0 }; this.sounds(); this.saveSettings({ project: this.id }); }
  create(doc) { this.id = new Date().toISOString().slice(0, 10) + '-' + crypto.randomBytes(3).toString('hex'); this.doc = newDoc(doc); this.undo = []; this.redo = []; this.view = { selection: [], time: 0 }; fs.mkdirSync(path.join(this.dir, this.id, 'medias'), { recursive: true }); this.sounds(); this.save(true); this.saveSettings({ project: this.id }); }
  save(now) { clearTimeout(this.timer); const id = this.id, w = () => { this.timer = null; writeFile(this.file(id), JSON.stringify(this.doc)); }; now ? w() : this.timer = setTimeout(w, 400); }
  flush() { if (this.timer) this.save(true); }
  sync(why) { this.rev++; this.emit('doc', { doc: this.doc, id: this.id, rev: this.rev, why, ...this.hist() }); this.voices?.film(); }
  hist() { return { undo: this.undo.at(-1)?.label ?? null, redo: this.redo.at(-1)?.label ?? null }; }
  listProjects() { return fs.readdirSync(this.dir).filter(d => fs.existsSync(this.file(d))).map(d => { const j = readJson(this.file(d), {}); return { id: d, name: j.name, width: j.width, height: j.height, duration: j.duration, layers: j.layers?.length, web: j.web, film: j.kind === 'film', modified: fs.statSync(this.file(d)).mtimeMs, current: d === this.id }; }).sort((a, b) => b.modified - a.modified); }
  openProject(id) { this.flush(); this.load(id); this.sync('open'); }
  newProject({ raw, ...o } = {}) { this.flush(); const b = !raw && this.brand?.colors?.length ? this.brand : null, t = TEMPLATES.find(t => t.id === o.template); this.create({ ...(t ? t.make(b, o) : b ? { background: b.background || '#ffffff', palette: b.colors } : {}), ...Object.fromEntries(Object.entries(o).filter(([k, v]) => v != null && k !== 'template')) }); if (this.doc.kind === 'web') { for (const o of this.brandAssets()) applyOp(this.doc, o); this.save(true); } else if (b) { if (t && !t.branded && t.id !== 'bienvenue' && !t.film) this.applyBrand(true); else if (t?.branded) { for (const o of [...this.brandAssets(), ...this.logoOps()]) applyOp(this.doc, o); for (const o of this.logoPlates()) applyOp(this.doc, o); this.save(true); } else { for (const o of [...this.brandAssets(), ...(t?.id === 'bienvenue' || t?.film ? [] : this.logoOps())]) applyOp(this.doc, o); this.save(true); } } this.sync('open'); }
  removeProject(id) { // on déplace dans une corbeille plutôt que d'effacer
    id = path.basename(String(id)); if (!fs.existsSync(this.file(id))) return; const bin = path.join(HOME, 'corbeille'); fs.mkdirSync(bin, { recursive: true }); this.flush(); fs.renameSync(path.join(this.dir, id), path.join(bin, id + '-' + Date.now()));
    if (id === this.id) { const p = this.listProjects()[0]; p ? this.load(p.id) : this.create({}); this.sync('open'); }
  }
  // --- charte de l'entreprise : elle vaut pour tous les projets
  saveBrand(b) { if (!b) { this.brand = null; try { fs.renameSync(path.join(this.brandDir, 'charte.json'), path.join(this.brandDir, `charte-${Date.now()}.json`)); } catch { } return; } const pick = {}, col = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c); for (const k of ['name', 'titleFont', 'textFont', 'rules']) if (b[k]) pick[k] = String(b[k]).slice(0, 4000); for (const k of ['background', 'ink']) if (col(b[k])) pick[k] = b[k]; pick.colors = (b.colors || []).filter(col).slice(0, 8); if (b.logo?.file) pick.logo = { file: path.basename(b.logo.file), width: +b.logo.width || 400, height: +b.logo.height || 200 }; pick.fonts = (b.fonts || []).slice(0, 12).map(f => ({ family: safe(f.family), file: path.basename(f.file) })); pick.showLogo = b.showLogo !== false; this.brand = pick; fs.mkdirSync(this.brandDir, { recursive: true }); writeFile(path.join(this.brandDir, 'charte.json'), JSON.stringify(pick, null, 2)); }
  async brandFile(name, stream) { const e = ext(name); if (![...KIND.image, ...KIND.font].includes(e)) throw new Error('Choisissez une image ou une police.'); fs.mkdirSync(this.brandDir, { recursive: true }); const f = `${crypto.randomBytes(3).toString('hex')}-${safe(path.basename(name, path.extname(name))).slice(0, 40)}.${e}`; await new Promise((ok, ko) => { const w = fs.createWriteStream(path.join(this.brandDir, f)); stream.on('error', ko); w.on('error', ko).on('finish', ok); stream.pipe(w); }); return { file: f, family: safe(path.basename(name, path.extname(name))).replace(/[-_]+/g, ' ') }; }
  brandAssets() { // copie le logo et les polices dans le projet, pour qu'il reste complet s'il est déplacé
    const b = this.brand, ops = [], put = (id, file, a) => { const src = path.join(this.brandDir, file), e = ext(file); if (!fs.existsSync(src)) return; const dst = `${id}-${file.slice(0, 6)}.${e}`, dir = path.join(this.dir, this.id, 'medias'); fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(src, path.join(dir, dst)); ops.push({ op: 'asset', asset: { id, file: dst, ...a } }); };
    if (b?.logo) put('logo', b.logo.file, { kind: 'image', name: 'Logo', width: b.logo.width, height: b.logo.height }); (b?.fonts || []).forEach((f, i) => put('police' + i, f.file, { kind: 'font', name: f.family, family: f.family })); return ops;
  }
  logoOps() { const b = this.brand, d = this.doc, ops = d.layers.some(l => l.id === 'logo-charte') ? [{ op: 'remove', id: 'logo-charte' }] : []; if (!b?.logo || !b.showLogo || !d.background || d.background === 'transparent') return ops; const k = Math.min(d.width, d.height) / 1080, h = Math.min(58 * k, 240 * k * b.logo.height / b.logo.width), w = h * b.logo.width / b.logo.height, m = 54 * k; return [...ops, { op: 'add', layer: { id: 'logo-charte', type: 'image', name: 'Logo', asset: 'logo', fit: 'contain', w: Math.round(w), h: Math.round(h), x: Math.round(d.width > d.height * 1.15 ? d.width - m - w / 2 : Math.min(d.width, d.height) * .075 + w / 2), y: Math.round(m + h / 2), depth: 0, start: 0, dur: d.duration, locked: true } }]; }
  logoPlates() { const d = this.doc, ops = []; for (const s of scenes(d)) { const kids = d.layers.filter(l => l.parent === s.id), p = logoPlate(d, s.id, kids, d.background); if (kids.some(k => k.id === s.id + '-logo')) ops.push({ op: 'remove', id: s.id + '-logo' }); if (p) ops.push({ op: 'add', layer: p }); } return ops; }
  applyBrand(silent) { if (!this.brand?.colors?.length) throw new Error('La charte n’a pas encore de couleur.'); if (this.doc.kind === 'web') { this.apply([...this.brandAssets(), { op: 'doc', set: { look: null } }], { label: 'Charte' }); return; } const a = this.brandAssets(), run = ops => { for (const o of ops) applyOp(this.doc, o); }; if (silent) { run(a); run(brandOps(this.doc, this.brand)); run(this.logoOps()); run(this.logoPlates()); this.save(true); } else { const key = 'turn-charte' + Date.now(); this.apply(a, { label: 'Charte', merge: key }); this.apply(brandOps(this.doc, this.brand), { label: 'Charte', merge: key }); this.apply(this.logoOps(), { label: 'Charte', merge: key }); this.apply(this.logoPlates(), { label: 'Charte', merge: key }); } }
  // --- ce que l'agent est en train de faire
  setGoal(p) { this.goal = { ...this.goal, ...p }; this.emit('goal', this.goal); clearTimeout(this.goalT); if (this.goal.state === 'busy' && !this.agents.busy) this.goalT = setTimeout(() => this.setGoal({ state: 'done', action: '' }), 45000); }
  // --- modifications
  apply(ops, { label = '', merge = null, origin = '' } = {}) {
    const warnings = [], last = this.undo.at(-1), now = Date.now();
    if (!(merge && last?.merge === merge && !this.redo.length && (merge.startsWith('turn') || now - last.at < 1500))) { this.undo.push({ snap: JSON.stringify(this.doc), label, merge, at: now }); if (this.undo.length > 150) this.undo.shift(); } else last.at = now;
    this.redo = []; const done = [];
    for (const op of ops) { const p = op.layer || op.set; if (p && typeof p.icon === 'string' && !this.icons[p.icon]) { const alt = this.searchIcons(p.icon.replace(/-\d+$/, '').replace(/-/g, ' '), 1)[0]; warnings.push(`icon "${p.icon}" does not exist${alt ? `, used "${alt}"` : ''}`); if (alt) p.icon = alt; } }
    for (const op of ops) try { for (const o of WEB_OPS.has(op.op) ? expandWeb(this.doc, op, this.brand) : ['scene', 'theme', 'shot', 'cast', 'music', 'voiced', 'beat'].includes(op.op) || (op.op === 'doc' && op.refit) ? expand(this.doc, op, this.brand) : op.op === 'remove' && op.ripple ? ripple(this.doc, op.id) : [op]) { applyOp(this.doc, o, warnings); done.push(o); } if (op.notes?.length) warnings.push(...op.notes); } catch (e) { warnings.push(`${op?.op} : ${e.message}`); }
    const made = this.sounds(); if (made.length) this.emit('ops', { ops: made, rev: ++this.rev, ...this.hist() }); this.rev++; this.emit('ops', { ops: done, origin, rev: this.rev, ...this.hist() }); this.save(); this.voices?.film(); return warnings;
  }
  // Une retouche faite par l'application elle-même, comme poser une voix : elle ne compte pas dans l'historique
  quiet(ops) { const { undo, redo } = this; this.undo = []; try { return this.apply(ops); } finally { this.undo = undo; this.redo = redo; this.emit('ops', { ops: [], rev: ++this.rev, ...this.hist() }); } }
  putAsset(a, data) { const dir = path.join(this.dir, this.id, 'medias'); fs.mkdirSync(dir, { recursive: true }); writeFile(path.join(dir, a.file), data); this.doc.assets[a.id] = a; this.emit('ops', { ops: [{ op: 'asset', asset: a }], rev: ++this.rev, ...this.hist() }); this.save(); }
  sounds() { // musiques, ambiances et bruitages sont fabriqués quand un calque les demande
    const out = []; for (const l of this.doc.layers) if (l.type === 'audio' && /^son-/.test(l.asset || '') && !this.doc.assets[l.asset]) { const id = l.asset, keep = path.join(this.home, 'sons', id + '.wav'), dir = path.join(this.dir, this.id, 'medias'); if (!fs.existsSync(keep)) { const b = sound(id); if (!b) { delete l.asset; continue; } fs.mkdirSync(path.dirname(keep), { recursive: true }); writeFile(keep, b); } fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(keep, path.join(dir, id + '.wav')); const a = { id, name: l.name || id, kind: 'audio', file: id + '.wav' }; this.doc.assets[id] = a; out.push({ op: 'asset', asset: a }); } return out;
  }
  history(dir) { const from = this[dir], to = dir === 'undo' ? this.redo : this.undo, h = from.pop(); if (!h) return false; to.push({ snap: JSON.stringify(this.doc), label: h.label, at: 0 }); const assets = this.doc.assets; this.doc = JSON.parse(h.snap); this.doc.assets = { ...assets, ...this.doc.assets }; this.save(); this.sync('history'); return h.label || true; }
  // --- médias
  async addAsset(name, stream, meta = {}) {
    const e = ext(name), kind = Object.keys(KIND).find(k => KIND[k].includes(e)); if (!kind) throw new Error(`Format non pris en charge : .${e}`);
    const id = 'm' + crypto.randomBytes(4).toString('hex'), dir = path.join(this.dir, this.id, 'medias'), file = `${id}.${e}`, pid = this.id; fs.mkdirSync(dir, { recursive: true });
    await new Promise((ok, ko) => { const w = fs.createWriteStream(path.join(dir, file)); stream.on('error', ko); w.on('error', ko); w.on('finish', ok); stream.pipe(w); });
    const a = { id, name: safe(name), kind, file, ...(kind === 'font' ? { family: safe(path.basename(name, path.extname(name))).replace(/[-_]+/g, ' ') } : {}), ...meta };
    if (pid !== this.id) throw new Error('Le projet a changé pendant l’import.'); this.doc.assets[id] = a; this.rev++; this.emit('ops', { ops: [{ op: 'asset', asset: a }], rev: this.rev, ...this.hist() }); this.save(); return a;
  }
  async importPath(p) {
    p = p.replace(/^~(?=[\\/])/, os.homedir()); if (!path.isAbsolute(p)) throw new Error('Donnez un chemin absolu.'); if (!Object.values(KIND).flat().includes(ext(p))) throw new Error('Seuls les images, vidéos, sons et polices peuvent être importés.');
    const st = fs.statSync(p, { throwIfNoEntry: false }); if (!st?.isFile()) throw new Error('Fichier introuvable : ' + p);
    const a = await this.addAsset(path.basename(p), fs.createReadStream(p)); try { Object.assign(a, await this.ask('probe', { id: a.id }, 15000)); this.emit('ops', { ops: [{ op: 'asset', asset: a }], rev: ++this.rev, ...this.hist() }); this.save(); } catch { } return a;
  }
  searchIcons(q, n = 60) { const w = String(q || '').toLowerCase().split(/[\s,]+/).filter(Boolean), r = []; for (const [k, [, tags]] of Object.entries(this.icons)) { let s = 0; for (const x of w) s += k === x ? 6 : k.split('-').includes(x) ? 4 : k.includes(x) ? 2 : (' ' + tags + ' ').includes(' ' + x + ' ') ? 2 : tags.includes(x) ? 1 : 0; if (s) r.push([s - k.length / 100, k]); } return r.sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]); }
  // --- demandes à l'éditeur ouvert (rendu, export)
  async ask(kind, params, ms = 20000) {
    const mine = () => [...this.clients].filter(c => !c.guest); if (!mine().length) { show(this.url); for (let i = 0; i < 60 && !mine().length; i++) await new Promise(r => setTimeout(r, 250)); if (!mine().length) throw new Error(`L'éditeur n'est pas ouvert. Ouvrez ${this.url} dans Chrome ou Edge.`); await new Promise(r => setTimeout(r, 1200)); }
    const rid = crypto.randomUUID(), c = mine().sort((a, b) => b.seen - a.seen)[0];
    return new Promise((ok, ko) => { const t = setTimeout(() => { this.asks.delete(rid); ko(new Error("L'éditeur n'a pas répondu à temps. Sa fenêtre est peut-être réduite ou fermée.")); }, ms); this.asks.set(rid, r => { clearTimeout(t); this.asks.delete(rid); r.error ? ko(new Error(r.error)) : ok(r); }); c.res.write(`event: ask\ndata: ${JSON.stringify({ rid, kind, params })}\n\n`); });
  }
  // --- travail à plusieurs : un lien secret, valable sur le réseau local tant que le partage est ouvert
  share(on) {
    if (!on) { this.guest?.srv.close(); this.guest?.srv.closeAllConnections?.(); this.guest = null; return this.sharing(); } if (this.guest) return this.sharing();
    return new Promise((ok, ko) => { const srv = http.createServer(handler), key = crypto.randomBytes(18).toString('base64url'); srv.requestTimeout = 0; srv.on('error', () => ko(new Error('Le partage n’a pas pu s’ouvrir sur ce réseau.'))); srv.listen(opt('port-partage', 0), '0.0.0.0', () => { this.guest = { srv, key, media: crypto.createHash('sha256').update(key + 'medias').digest('base64url').slice(0, 24), port: srv.address().port }; ok(this.sharing()); }); });
  }
  sharing() { const g = this.guest, ips = Object.values(os.networkInterfaces()).flat().filter(a => a && !a.internal && a.family === 'IPv4' && !a.address.startsWith('169.254.')).map(a => a.address).sort((a, b) => /^(192\.168|10)\./.test(b) - /^(192\.168|10)\./.test(a)); return { on: !!g, links: g ? ips.map(ip => `http://${ip}:${g.port}/?cle=${g.key}`) : [], people: [...this.clients].filter(c => c.guest).map(c => c.name || 'Invité') }; }
  guestState() { const s = this.state(); return { ...s, settings: { theme: s.settings.theme, voiceLang: s.settings.voiceLang, agent: s.settings.agent }, agents: [], templates: [], externals: [], home: '', url: '', guest: true, mediaKey: this.guest?.media }; }
  saveExport(name, data) { const e = path.extname(name), b0 = safe(path.basename(name, e)); let f = b0 + e, i = 2; while (fs.existsSync(path.join(this.exports, f))) f = `${b0} ${i++}${e}`; const full = path.join(this.exports, f); fs.writeFileSync(full, data); return { path: full, name: f, size: data.length }; }
  external(name) { const was = this.ext.get(name); this.ext.set(name, Date.now()); if (!was || Date.now() - was > 60000) this.emit('external', { names: this.externals() }); }
  externals() { return [...this.ext].filter(([, t]) => Date.now() - t < 10 * 60000).map(([n]) => n); }
  state() { const { customCommand, ...s } = this.settings; return { doc: this.doc, id: this.id, rev: this.rev, ...this.hist(), settings: { ...s, customCommand }, agents: this.agents.list(), busy: this.agents.busy, templates: TEMPLATES.map(({ id, name, desc, fluid, web, film }) => ({ id, name, desc, fluid, web, film })), brand: this.brand, goal: this.goal, externals: this.externals(), voices: this.voices.status(), url: this.url, home: HOME, version: this.version, platform: process.platform }; }
}

const show = url => { if (!argv.includes('--sans-fenetre') && !process.env.GRAPHIX_NO_OPEN) openWindow(url); };
const reveal = d => { const p = spawn(process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open', [d], { detached: true, stdio: 'ignore' }); p.on('error', () => { }); p.unref(); };

const same = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]), ORIGINS = new Set([...HOSTS].map(h => 'http://' + h)), sessions = new Map();
const body = (req, max = 20e6) => new Promise((ok, ko) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { ko(new Error('Trop volumineux')); req.destroy(); } else c.push(d); }).on('end', () => ok(Buffer.concat(c))).on('error', ko); });

function sendFile(req, res, f, cache = 'no-cache') {
  const st = fs.statSync(f, { throwIfNoEntry: false }); if (!st?.isFile()) { res.writeHead(404).end('Introuvable'); return; }
  const h = { 'content-type': MIME[ext(f)] || 'application/octet-stream', 'cache-control': cache, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', ...(ext(f) === 'svg' ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:" } : {}) }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && st.size) { const a = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1; if (a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }).end(); return; } res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); return; }
  res.writeHead(200, { ...h, 'content-length': st.size }); fs.createReadStream(f).pipe(res);
}
const inside = (dir, rel) => { const f = path.resolve(dir, '.' + path.sep + rel); return f.startsWith(dir + path.sep) ? f : null; };

let app;
const handler = async (req, res) => {
  const json = (d, c = 200) => res.writeHead(c, { 'content-type': 'application/json' }).end(JSON.stringify(d));
  try {
    // Seule cette machine et cette page peuvent piloter l'application : on refuse les sites web tiers.
    const font = req.method === 'GET' && /^\/fonts\/|^\/medias\/[^/]+\/[^/]+\.(ttf|otf|woff2?)$/.test(req.url); // une page affichée dans son cadre isolé a le droit de charger ses polices
    if (font) res.setHeader('access-control-allow-origin', '*');
    const g = app.guest, guest = !!g && req.socket.localPort === g.port; // arrivé par le lien de partage
    if (guest) {
      if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host && !font) return res.writeHead(403).end('Refusé'); const u = new URL(req.url, 'http://x'), cle = u.searchParams.get('cle'), ck = /(?:^|;\s*)graphix=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
      if (u.pathname === '/' && cle) return same(cle, g.key) ? res.writeHead(302, { location: '/', 'set-cookie': `graphix=${g.key}; HttpOnly; SameSite=Lax; Path=/` }).end() : res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('Ce lien de partage n’est plus valable.');
      const p = decodeURIComponent(u.pathname), free = req.method === 'GET' && (p.startsWith('/fonts/') || p.startsWith('/medias/') && same(cle, g.media)); if (!free && !same(ck, g.key)) return res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('Demandez un nouveau lien de partage.');
      if (p.startsWith('/medias/') && p.split('/')[2] !== app.id) return res.writeHead(403).end(); if (req.method === 'GET' ? /^\/(api\/(?!state$|events$|icons$)|mcp|rendu)/.test(p) : !['/api/ops', '/api/history', '/api/view', '/api/assets'].includes(p)) return json({ error: 'Seule la personne qui partage le projet peut faire cela.' }, 403);
      if (p === '/api/state') return json(app.guestState());
    }
    if (!guest && (!HOSTS.has(req.headers.host) || (req.headers.origin && !ORIGINS.has(req.headers.origin) && !font))) return res.writeHead(403).end('Refusé');
    const u = new URL(req.url, app.url), p = decodeURIComponent(u.pathname), q = u.searchParams;
    if (p === '/mcp') {
      if (req.method === 'DELETE') { sessions.delete(req.headers['mcp-session-id']); return res.writeHead(200).end(); }
      if (req.method !== 'POST') return res.writeHead(405, { allow: 'POST, DELETE' }).end();
      let m; try { m = JSON.parse(await body(req)); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
      let sid = req.headers['mcp-session-id'], s = sessions.get(sid) || {}; const list = Array.isArray(m) ? m : [m];
      if (list.some(x => x?.method === 'initialize')) { sid = crypto.randomUUID(); s = {}; sessions.set(sid, s); if (sessions.size > 200) sessions.delete(sessions.keys().next().value); res.setHeader('mcp-session-id', sid); }
      const out = []; for (const x of list) { const r = await handleRpc(app, x, s, q.get('via') === 'app'); if (r) out.push(r); }
      return out.length ? json(Array.isArray(m) ? out : out[0]) : res.writeHead(202).end();
    }
    if (req.method === 'GET') {
      if (p.startsWith('/rendu/')) { const h = shelf.get(p.slice(7)); return h == null ? res.writeHead(404).end() : res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': 'sandbox allow-scripts' }).end(h); }
      if (p === '/api/state') return json(app.state());
      if (p === '/api/projects') return json(app.listProjects());
      if (p === '/api/atelier') return json({ ...app.atelier.state(), media: app.media.status(), share: app.sharing(), clients: listClients(), providers: PROVIDERS, formats: WEB_OUT });
      if (p === '/api/local') return json(await app.agents.local.detect(app.settings, true));
      if (p.startsWith('/charte/')) return sendFile(req, res, path.join(app.brandDir, path.basename(p)), 'no-cache');
      if (p === '/api/icons') return json(app.searchIcons(q.get('q'), 120));
      if (p === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' }); const c = { res, seen: Date.now(), id: q.get('id'), guest, name: String(q.get('nom') || '').slice(0, 40) }; app.clients.add(c); if (guest) app.emit('people', app.sharing()); else { app.agents.local.warm(); setTimeout(() => app.atelier.opened(), 3000); } res.write(`event: hello\ndata: ${JSON.stringify({ rev: app.rev, id: app.id })}\n\n`);
        const k = setInterval(() => res.write(': \n\n'), 20000); req.on('close', () => { clearInterval(k); app.clients.delete(c); if (guest) app.emit('people', app.sharing()); }); return;
      }
      if (p.startsWith('/medias/')) { const [, , pid, file] = p.split('/'); return sendFile(req, res, path.join(app.dir, path.basename(pid || 'x'), 'medias', path.basename(file || 'x')), 'max-age=31536000, immutable'); }
      const f = inside(PUB, p === '/' ? 'index.html' : p.slice(1)); return f ? sendFile(req, res, f, p.startsWith('/fonts/') ? 'max-age=86400' : 'no-cache') : res.writeHead(404).end();
    }
    if (req.method !== 'POST') return res.writeHead(405).end();
    if (p === '/api/assets' && guest) { if (+req.headers['content-length'] > 2e8) { req.resume(); return json({ error: 'Fichier trop lourd : 200 Mo au plus pour un invité.' }, 413); } let n = 0; req.on('data', d => { if ((n += d.length) > 2e8) req.destroy(new Error('Fichier trop lourd')); }); }
    if (p === '/api/assets') return json(await app.addAsset(q.get('name') || 'fichier', req, JSON.parse(q.get('meta') || '{}')));
    if (p === '/api/importer') return json(await app.atelier.importFile(q.get('name') || 'import.zip', await body(req, 400e6)));
    if (p === '/api/charte-fichier') return json(await app.brandFile(q.get('name') || 'logo.png', req));
    if (p === '/api/export') { let f = safe(q.get('name') || 'export'), e = path.extname(f), b = path.basename(f, e), i = 2; if (!MIME[e.slice(1)]) throw new Error('Format inconnu'); while (fs.existsSync(path.join(app.exports, f))) f = `${b} ${i++}${e}`; const full = path.join(app.exports, f); await new Promise((ok, ko) => { const w = fs.createWriteStream(full); req.on('error', ko); w.on('error', ko).on('finish', ok); req.pipe(w); }); return json({ path: full, name: f, size: fs.statSync(full).size }); }
    const b = JSON.parse((await body(req, 60e6)).toString() || '{}');
    const client = [...app.clients].find(c => c.id === b.client); if (client) client.seen = Date.now();
    switch (p) {
      case '/api/atelier': return json(await atelier(b) || {});
      case '/api/ops': { app.touched = Date.now(); const w = app.apply(b.ops, { label: b.label, merge: b.merge, origin: b.client }); return json({ rev: app.rev, warnings: w }); }
      case '/api/history': return json({ label: app.history(b.dir === 'redo' ? 'redo' : 'undo') });
      case '/api/view': app.view = { selection: b.selection || [], time: +(+b.time || 0).toFixed(3), page: b.page, el: b.el }; return json({});
      case '/api/prompt': app.view = { selection: b.selection || [], time: +(+b.time || 0).toFixed(3), page: b.page, el: b.el }; app.agents.prompt(b.text, b.voice).catch(e => console.error(e)); return json({});
      case '/api/agent': if (b.action === 'stop') app.agents.stop(); if (b.action === 'reset') app.agents.reset(); if (b.action === 'connect') return json(await app.agents.connect(b.key)); return json({});
      case '/api/settings': { const o = {}; for (const k of ['agent', 'models', 'customCommand', 'speak', 'voiceLang', 'voiceMode', 'theme', 'localUrl', 'localKey', 'api', 'media', 'skillsOff', 'name']) if (k in b) o[k] = b[k]; if (['agent', 'models', 'customCommand', 'localUrl', 'localKey'].some(k => k in o)) app.agents.stop(); if (o.agent) o.agentChosen = true; app.saveSettings(o); if ('localUrl' in o || 'localKey' in o || o.agent === 'local') { await app.agents.local.detect(app.settings, true); app.agents.local.warm(); } return json({ settings: app.settings, agents: app.agents.list() }); }
      case '/api/projects': app.agents.reset(); if (b.action === 'open') app.openProject(b.id); else if (b.action === 'delete') app.removeProject(b.id); else if (b.model) app.atelier.useModel(b.model, b.name); else app.newProject({ template: b.template, name: b.name, web: b.web, width: b.width, height: b.height, background: b.background, palette: b.palette }); return json({ id: app.id });
      case '/api/charte': app.saveBrand(b.brand); app.emit('brand', { brand: app.brand }); if (b.apply) app.applyBrand(); return json({ brand: app.brand });
      case '/api/answer': { const { rid, client, ...r } = b; app.asks.get(rid)?.(r); return json({}); }
      case '/api/voix': if (b.action === 'install') app.voices.install(); if (b.action === 'cancel') app.voices.cancel(); if (b.action === 'film') app.voices.film(); return json(app.voices.status());
      case '/api/pull': app.agents.local.pull(String(b.model || '')).catch(() => { }); return json({});
      case '/api/reveal': reveal(app.exports); return json({});
    }
    res.writeHead(404).end();
  } catch (e) { if (!res.headersSent) json({ error: e.message }, 400); else res.end(); }
};
const server = http.createServer(handler);
// Les gestes de l'atelier, un par un. Seule la personne devant l'écran y a droit : les agents passent par leurs propres outils.
const saveExport = (n, d) => app.saveExport(n, d);
async function atelier(b) {
  const A = app.atelier, M = app.media; switch (b.do) {
    case 'version': return { id: A.snapshot(b.label || 'Version enregistrée', 'moi', true) }; case 'restore': A.restore(b.id); return; case 'drop-version': A.dropVersion(b.id); return; case 'see-version': return { doc: A.version(b.id).doc };
    case 'model': return { id: A.saveModel(b.name || app.doc.name) }; case 'drop-model': A.bin(path.join(A.models, path.basename(String(b.id)))); return;
    case 'skill': return { n: await A.addSkill(b.from) }; case 'drop-skill': { const f = path.resolve(A.skillsDir, String(b.id)); if (f.startsWith(A.skillsDir + path.sep)) A.bin(f); return; } case 'read-skill': return { text: A.readSkill(b.id) };
    case 'memory': A.setMemory(b.text); return; case 'task': return A.setTask(b.task); case 'drop-task': A.dropTask(b.id); return; case 'run-task': { const t = A.tasks.find(t => t.id === b.id); if (t) A.run(t); return; }
    case 'key': app.secrets.set(String(b.name), b.value); return { keys: app.secrets.names() };
    case 'source': { app.apply([{ op: 'source', name: b.name, url: b.url, every: b.every, remove: b.remove }], { label: 'Données' }); if (b.remove) return; if (b.url) A.trust(b.url); const rows = await A.load(app.doc.sources[slug(b.name)] ? slug(b.name) : b.name, true); return { n: rows?.length, cols: Object.keys(rows?.[0] || {}) }; }
    case 'reload': return { n: (await A.load(b.name, true))?.length };
    case 'import-url': return await A.importUrl(b.url, true); case 'brand-url': return { brand: await A.brandFrom(b.url, true) }; case 'design-md': return saveExport((app.brand?.name || 'Charte') + ' DESIGN.md', Buffer.from(A.designMd()));
    case 'out': { const [n, d] = await A.out.make(b.format, { page: b.page, size: b.size, scale: b.scale }); return saveExport(n, d); } case 'archive': return saveExport((app.doc.name || 'Projet') + '.graphix', A.archive()); case 'deploy': return await A.deploy(b.to, { file: b.file, name: b.name });
    case 'media': { const j = M.start(b); return { id: j.id, asset: j.asset }; } case 'media-stop': M.cancel(b.id); return; case 'media-search': return { list: await M.search(b.kind, b.q) };
    case 'models': return { list: await app.agents.direct.models() }; case 'plug': return plug(b.key, app.url + '/mcp'); case 'share': return await app.share(b.on);
  } throw new Error('Geste inconnu : ' + b.do);
}
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  const s = await fetch(`http://127.0.0.1:${PORT}/api/state`).then(r => r.json()).catch(() => null);
  if (s?.version) { console.log('Graphix est déjà lancé, j’ouvre sa fenêtre.'); show(`http://127.0.0.1:${PORT}`); setTimeout(() => process.exit(0), 500); } else { console.error(`Le port ${PORT} est occupé par un autre logiciel. Relancez avec : --port 4848`); process.exit(1); }
});
server.requestTimeout = 0;
server.listen(PORT, '127.0.0.1', () => {
  app = new App(); console.log(`\n  Graphix ${app.version} est prêt : ${app.url}\n  Vos projets et exports : ${HOME}\n  Pilotage par un agent (MCP) : ${app.url}/mcp\n\n  Gardez cette fenêtre ouverte pendant que vous travaillez. Ctrl+C pour quitter.\n`); show(app.url);
  if (argv.includes('--menu')) { // lancé sans terminal : on s'arrête quand la fenêtre est fermée et que plus personne ne s'en sert
    let last = Date.now() + 120000; setInterval(() => { if (app.clients.size) last = Date.now(); else if (app.agents.busy || app.externals().length) last = Math.max(last, Date.now()); else if (Date.now() - last > 45000) bye(); }, 5000);
  }
});
const bye = () => { try { app?.flush(); app?.share(false); app?.agents.shutdown(); } catch { } process.exit(0); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, bye);
