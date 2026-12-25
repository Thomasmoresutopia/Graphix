import { GUIDE } from './guide.js';
import { shotLines } from '../public/js/film.js';
import { DEFAULTS, describe, steps, scenes } from '../public/js/core.js';
import { normalize } from './local.js';
import { SCREENS, WEB_OPS, outline, slug } from '../public/js/web.js';
import { capture } from './navigateur.js';
import { freeze } from './sorties.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const obj = (properties = {}, required = []) => ({ type: 'object', properties, required });
const num = d => ({ type: 'number', description: d }), str = (d, e) => ({ type: 'string', description: d, ...(e ? { enum: e } : {}) });

export const TOOLS = [
  { name: 'get_guide', description: 'Full guide: layer types, properties, animation presets, design advice. Call it once before your first edit if you have not read the guide.', inputSchema: obj(), annotations: { readOnlyHint: true } },
  { name: 'get_project', description: 'Current project (canvas, layers, media), selected layer ids and playhead time. Omitted properties have their default value. A film shot is given as its script; pass its id to see its layers.', inputSchema: obj({ id: str('film shot to detail') }), annotations: { readOnlyHint: true } },
  { name: 'edit', description: 'Create, change, delete or reorder layers and canvas settings. Applied live, in order, undoable. Each op is {op:"scene",layout,...content} (a complete animated scene, best for presentations) | {op:"theme",name} | {op:"shot",place,cast,beats,...} (one shot of an animated film: scenery, acting characters, dialogue, camera) | {op:"cast",cast:[..]} | {op:"beat",id,index,...} | {op:"music",mood} | {op:"doc",set} | {op:"add",layer} | {op:"update",id,set} | {op:"remove",id} | {op:"move",id,to}. Web pages, apps, dashboards, documents and e-mails: {op:"page",kind,name,blocks|html} | {op:"block",type,...} | {op:"el",id,text|style|...} | {op:"look",style|set} | {op:"tweak",...} | {op:"source",...}. {op:"comment",id,done:true,answer} closes a remark. See get_guide for layer properties, blocks and page rules.', inputSchema: obj({ ops: { type: 'array', description: 'Operations to apply in order', items: { type: 'object', properties: { op: str('operation', ['scene', 'theme', 'shot', 'cast', 'beat', 'music', 'doc', 'add', 'update', 'remove', 'move', 'page', 'block', 'el', 'look', 'pages', 'tweak', 'source', 'comment']), id: str('layer id (update, remove, move, beat), page id, or element id shown in the page outline (el)'), kind: str('page: site, app, dash, doc, mail'), blocks: { type: 'array', description: 'page: its blocks, top to bottom, each {type,...content}', items: { type: 'object', additionalProperties: true } }, html: str('page: full HTML document or body, with its own <style>; block, el: HTML fragment'), css: str('page: extra CSS'), type: str('block: which block'), style: { description: 'look: name of a style; el: {cssProperty: value}', type: ['string', 'object'] }, page: str('page id (block, el), default: the page on screen'), place: str('shot: where it happens'), weather: str('shot'), frame: str('shot: auto, wide, full, medium, close'), move: str('shot: camera move'), transition: str('shot: cut, fade, iris, wipe'), cast: { type: 'array', description: 'cast: characters to create or change; shot: who is there [{who,at,do,mood}]', items: {} }, beats: { type: 'array', description: 'shot: what happens, in order [{who,say,do,mood,to,...}]', items: { type: 'object', additionalProperties: true } }, props: { type: 'array', description: 'shot: objects [{prop,at}]', items: {} }, mood: str('music: joyful, gentle, adventure, suspense, sad, magic, funny, epic, none'), say: str('beat'), do: str('beat'), who: str('beat'), layer: { type: 'object', description: 'full layer for add; needs "type"' , additionalProperties: true }, set: { type: 'object', description: 'properties to change (doc, update)', additionalProperties: true }, index: num('stacking position for add'), to: { description: 'front, back, forward, backward or an index', type: ['string', 'number'] }, refit: { type: 'boolean', description: 'doc: rescale layers to the new size' }, layout: str('scene: title, statement, number, numbers, chart, list, steps, compare, quote, image, end'), title: str('scene'), text: str('scene: subtitle, detail or source'), items: { type: 'array', description: 'scene: list, steps, numbers, compare', items: {} }, data: { type: 'array', description: 'scene chart: [{label,value}]', items: {} }, note: str('scene: speaker notes'), replace: str('scene: id of the scene to rebuild'), name: str('theme name') }, required: ['op'], additionalProperties: true } } }, ['ops']) },
  { name: 'status', description: 'Tell the human, in their language, what you are aiming at and what you are doing now. It is the only text they see while you work. Call it first on any job of more than one step, then when the step changes.', inputSchema: obj({ goal: str('the goal, under 80 characters'), action: str('current step, a short verb phrase in the third person, e.g. "prépare le graphique des ventes"'), done: { type: 'boolean', description: 'true when finished' } }) },
  { name: 'look', description: 'See the real render as an image: at one or several times (seconds) for motion, or a page on a chosen screen for web projects. Also lists defects. Use it to check your work.', inputSchema: obj({ page: str('web: page id, default the page on screen'), screen: str('web: device', Object.keys(SCREENS)), times: { type: 'array', items: { type: 'number' }, description: '1 to 9 times in seconds; default: playhead' } }), annotations: { readOnlyHint: true } },
  { name: 'playback', description: 'Control the preview: play, pause, go to a time, or present (full window presentation, step by step).', inputSchema: obj({ action: str('what to do', ['play', 'pause', 'seek', 'present']), time: num('seconds, for seek or play') }, ['action']) },
  { name: 'select', description: 'Select layers in the editor so the user sees what you mean.', inputSchema: obj({ ids: { type: 'array', items: { type: 'string' } } }, ['ids']) },
  { name: 'search_icons', description: 'Find icon names (English keywords) among 2200 line icons.', inputSchema: obj({ query: str('e.g. "coffee", "growth chart"') }, ['query']), annotations: { readOnlyHint: true } },
  { name: 'list_assets', description: 'Images, videos, sounds and fonts imported in the project.', inputSchema: obj(), annotations: { readOnlyHint: true } },
  { name: 'import_asset', description: 'Import an image, video, sound or font file from this computer. Returns the asset id to use in a layer.', inputSchema: obj({ path: str('absolute path of the file') }, ['path']) },
  { name: 'history', description: 'Undo or redo the last change.', inputSchema: obj({ action: str('', ['undo', 'redo']) }, ['action']) },
  { name: 'project', description: 'List projects, create a new one (the current one stays saved), or open one by id. A template (see get_guide) gives a finished starting point.', inputSchema: obj({ action: str('', ['list', 'new', 'open']), template: str('for new: template id'), name: str('name for new'), id: str('id for open'), width: num('for new'), height: num('for new') }, ['action']) },
  { name: 'export', description: 'Export the project to a file in the exports folder. Video export takes about as long as the video itself.', inputSchema: obj({ format: str('html (self-contained presentation to send, plays step by step in any browser), pdf (one page per step), mp4, webm (webm-alpha keeps transparency), gif, png (one frame), png-alpha, png-sequence, svg, pptx (editable slides), md. Web projects: html, site (zip to host), png, pdf, md, react, next, vue, eml', ['html', 'pdf', 'mp4', 'webm', 'webm-alpha', 'gif', 'png', 'png-alpha', 'png-sequence', 'svg', 'pptx', 'md', 'site', 'react', 'next', 'vue', 'eml']), time: num('frame time for png and svg'), scale: num('0.25 to 2, default 1') }, ['format']) },
  { name: 'check', description: 'Quality check of the project: contrast, text too small, overflow on phone, missing descriptions, broken links, layers off canvas, scenes too short to read. Returns the defects to fix.', inputSchema: obj(), annotations: { readOnlyHint: true } },
  { name: 'search_styles', description: 'Search 152 ready design styles (colors, fonts, corners) by mood, sector or name. Apply one with edit {op:"look", style:"id"}.', inputSchema: obj({ query: str('English words, e.g. "warm editorial", "fintech", "brutalist"; empty lists the categories') }), annotations: { readOnlyHint: true } },
  { name: 'generate_media', description: 'Create an image, video, music, voice or sound with the AI service set up by the user. Returns the asset id at once: place it right away, it appears when ready. Costs the user money: at most 8 per request, only when it serves the design.', inputSchema: obj({ kind: str('', ['image', 'video', 'music', 'speech', 'sound']), prompt: str('what to create, in detail, in English; for speech, the exact words'), ratio: str('e.g. 16:9, 1:1, 3:4'), from: str('asset id of an image to edit or animate'), duration: num('seconds, for video, music and sound'), transparent: { type: 'boolean', description: 'image without background, if supported' } }, ['kind', 'prompt']) },
  { name: 'import_url', description: 'Bring in a public web page as an editable page, or only read its colors and fonts to match its style.', inputSchema: obj({ url: str('https address'), as: str('page: copy it into the project; style: return its colors and fonts', ['page', 'style']) }, ['url']) },
  { name: 'read_skill', description: 'Read a skill installed by the user (written instructions for a kind of work). The list is in the project state. Read the one that fits before working.', inputSchema: obj({ name: str('skill name or id'), file: str('another file of the skill') }, ['name']), annotations: { readOnlyHint: true } },
  { name: 'remember', description: 'Keep one lasting preference or fact the user told you, for all future requests. Not for details of the current task.', inputSchema: obj({ fact: str('one short sentence') }, ['fact']) },
  { name: 'ask_user', description: 'Ask the user to choose before a big job when the answer changes the result: audience, goal, style direction. Shows clickable cards. Then end your turn: the answers arrive as the next message. Never for small requests.', inputSchema: obj({ questions: { type: 'array', description: '1 to 4 questions', items: { type: 'object', properties: { question: str('short question in the user\'s language'), options: { type: 'array', description: '2 to 5 options {label, text, style?: a style id to show its colors}', items: { type: 'object', additionalProperties: true } }, several: { type: 'boolean', description: 'more than one answer allowed' } }, required: ['question', 'options'] } } }, ['questions']) },
];
const OPS = ['scene', 'theme', 'shot', 'cast', 'beat', 'music', 'doc', 'add', 'update', 'remove', 'move', 'comment', ...WEB_OPS];
const text = (s, isError) => ({ content: [{ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s) }], ...(isError ? { isError: true } : {}) });

const shotTimes = app => scenes(app.doc).map(l => ({ id: l.id, start: +l.start.toFixed(2), dur: +l.dur.toFixed(2) }));
// Projet allégé : on retire ce qui vaut la valeur par défaut
const webState = (app, id) => { const d = app.doc, p = d.pages.find(p => p.id === (id || app.view.page)) || d.pages[0]; return { kind: 'web', type: d.web, screen: d.screen, name: d.name, look: d.look || 'default', ...(d.tweaks?.length ? { tweaks: d.tweaks } : {}), ...(d.sources ? { sources: Object.fromEntries(Object.entries(d.sources).map(([k, s]) => [k, { url: s.url, every: s.every, error: s.error, columns: Object.keys(s.rows?.[0] || {}), rows: s.rows?.length }])) } : {}), assets: media(d.assets), pages: d.pages.map(p => ({ id: p.id, name: p.name })), page: { id: p.id, name: p.name, ...(p.own ? { ownDesign: true } : {}), ...(id ? { html: p.html, css: p.css } : { outline: outline(p) }) } }; };
const media = assets => Object.values(assets).map(({ id, name, kind, width, height, duration }) => ({ id, name, kind, width, height, duration }));
export function compact(app, full) {
  if (app.doc.kind === 'web') return webState(app, full);
  const { assets, layers: all, comments, ...rest } = app.doc, shots = new Set(all.filter(l => l.shot).map(l => l.id)), layers = all.filter(l => l.id === full || l.parent === full || !shots.has(l.parent)); // d'un plan de film on montre le scénario, pas ses calques
  return { ...rest, assets: media(assets),
    layers: layers.map(l => { const d = DEFAULTS[l.type] || {}, o = {}; for (const k in l) if (!(k in d && JSON.stringify(d[k]) === JSON.stringify(l[k])) && l[k] !== '') o[k] = l[k]; if (l.shot && l.id !== full) { delete o.camera; delete o.enter; o.shot = shotLines(l.shot); } return o; }) };
}
const brandFor = b => b?.colors?.length ? { colors: b.colors, background: b.background, ink: b.ink, titleFont: b.titleFont, textFont: b.textFont, rules: b.rules, ...(b.logo ? { logoAsset: 'logo' } : {}) } : undefined;
export function contextFor(app) {
  const d = app.doc, web = d.kind === 'web', A = app.atelier, c = (d.comments || []).filter(c => !c.done), skills = A?.skills().filter(s => !s.off) || [], memory = A?.memory().trim(), job = app.media?.status();
  return { ...(web ? { page: app.view.page || d.pages[0].id, element: app.view.el || undefined } : { selection: app.view.selection, playhead: app.view.time }), brand: brandFor(app.brand), ...(d.kind === 'film' ? { shots: shotTimes(app), voices: app.voices.ready ? 'installed' : 'not installed' } : {}), ...(web ? {} : { presentationSteps: steps(d).map(s => ({ t: s.t, note: s.note })) }), ...(c.length ? { comments: c.map(({ id, text, on, page, time, who }) => ({ id, text, on, page, time, who: who || undefined })) } : {}), ...(memory ? { memory } : {}), ...(skills.length ? { skills: skills.slice(0, 80).map(s => `${s.name}: ${s.about.slice(0, 160)}`) } : {}), ...(job?.can.length ? { canGenerate: job.can } : {}), project: compact(app) };
}
const WEBNAME = { page: 'construit la page', block: 'ajoute un bloc', el: 'retouche la page', look: 'règle le style', pages: 'range les pages', tweak: 'ajoute un réglage', source: 'relie des données', comment: 'répond aux commentaires' };
// Une page entière, en deux à quatre images assez grandes pour être lues
async function lookPage(app, a) {
  const d = app.doc, p = d.pages.find(p => p.id === (a.page || app.view.page)) || d.pages[0], sc = SCREENS[a.screen] ? a.screen : d.screen, [W, vh] = SCREENS[sc], m = await app.ask('measure', { page: p.id, w: W, h: vh }, 25000), H = Math.min(12000, Math.max(vh, m.h)), src = freeze(app.atelier.out.single(d, p, { still: true }), vh), part = W < 900 ? Math.min(H, vh * 2) : 1500, n = Math.min(4, Math.ceil(H / part)), step = Math.ceil(H / n), k = Math.min(1, 1100 / W), out = [];
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;'); for (let i = 0; i < n; i++) out.push(await capture(app, n < 2 ? src : `<!DOCTYPE html><style>body{margin:0;overflow:hidden}iframe{position:absolute;left:0;top:${-i * step}px;width:${W}px;height:${H}px;border:0}</style><iframe srcdoc="${esc(src)}"></iframe>`, { width: W, height: n < 2 ? H : Math.min(step, H - i * step), scale: k }));
  return { content: [...out.map(b => ({ type: 'image', data: b.toString('base64'), mimeType: 'image/png' })), { type: 'text', text: `Page "${p.id}" on ${sc} (${W} px wide, ${m.h} px high)${n > 1 ? `, top to bottom in ${n} images` : ''}.${m.issues?.length ? ' Issues: ' + m.issues.join('; ') : ''}` }] };
}

const viaTurn = who => !!who.merge;
async function call(app, name, a, who) {
  switch (name) {
    case 'get_guide': return text(GUIDE);
    case 'get_project': return text({ ...contextFor(app), project: compact(app, a.id) });
    case 'edit': {
      let ops = a.ops; if (typeof ops === 'string') try { ops = JSON.parse(ops); } catch { return text('ops must be an array', true); }
      if (!Array.isArray(ops) || !ops.length) return text('ops must be a non-empty array', true);
      const web = app.doc.kind === 'web', allowed = ops.map(normalize).map(o => web && o?.op === 'remove' ? { op: app.doc.pages.some(p => p.id === o.id) ? 'page' : 'el', id: o.id, remove: true } : web && o?.op === 'update' ? { op: 'el', ...o.set, id: o.id } : o).filter(o => o && OPS.includes(o.op)), wop = allowed.find(o => WEBNAME[o.op]); app.setGoal({ action: wop && !allowed.some(o => o.op === 'scene' || o.op === 'shot') ? WEBNAME[(allowed.find(o => o.op === 'page') || wop).op] : describe(app.doc, allowed) || (allowed.some(o => o.op === 'scene') ? `construit ${allowed.filter(o => o.op === 'scene').length > 1 ? allowed.filter(o => o.op === 'scene').length + ' scènes' : 'une scène'}` : allowed.some(o => o.op === 'shot') ? 'tourne ' + (allowed.filter(o => o.op === 'shot').length > 1 ? allowed.filter(o => o.op === 'shot').length + ' plans' : 'un plan') : 'règle le projet'), who: who.label, state: 'busy' });
      const w = app.apply(allowed, { label: who.label, merge: who.merge, origin: 'agent' });
      for (const o of allowed) if (o.op === 'source' && o.url && !o.rows) app.atelier.load(slug(o.name)).catch(() => { }); else if (o.set?.source || o.layer?.source || o.source && o.op === 'block') app.atelier.load(slug(o.set?.source || o.layer?.source || o.source), true).catch(() => { });
      if (allowed.length < ops.length) w.push('some ops were ignored: unknown op');
      const ids = allowed.map(o => o.op === 'add' ? o.layer?.id : o.made).filter(Boolean), seen = allowed.findLast(o => ['page', 'block', 'el'].includes(o.op) && !o.remove && (o.made || o.page)); if (seen && app.doc.pages) app.emit('page', { id: seen.made || seen.page });
      const shot = allowed.findLast(o => o.op === 'shot' && o.made), at = shot && scenes(app.doc).find(l => l.id === shot.made); if (at) app.emit('play', { action: 'seek', time: at.start + Math.min(1.6, at.dur / 2) });
      return text({ ok: true, ...(shot ? { shots: shotTimes(app), voices: app.voices.ready ? 'the characters will speak in a few seconds' : 'not installed: subtitles and moving lips only, the user can install the voices from the button in the app' } : {}), added: ids.length ? ids : undefined, warnings: w.length ? w.slice(0, 20) : undefined });
    }
    case 'status': app.setGoal({ ...(a.goal ? { goal: String(a.goal).slice(0, 200) } : {}), action: a.done ? '' : String(a.action || '').slice(0, 200), who: who.label, state: a.done && !app.agents.busy ? 'done' : 'busy' }); return text('ok');
    case 'look': { app.setGoal({ action: 'vérifie le rendu', who: who.label, state: 'busy' });
      if (app.doc.kind === 'web') return lookPage(app, a);
      const times = (Array.isArray(a.times) && a.times.length ? a.times : [app.view.time]).map(Number).filter(isFinite).slice(0, 9);
      const r = await app.ask('look', { times }, 40000);
      return { content: [{ type: 'image', data: r.image, mimeType: 'image/jpeg' }, { type: 'text', text: `Frames at ${times.join(', ')} s, left to right then top to bottom.${r.issues?.length ? ' Issues: ' + r.issues.join('; ') : ''}` }] };
    }
    case 'playback': app.emit('play', { action: a.action, time: a.time }); return text('ok');
    case 'select': app.view.selection = (a.ids || []).filter(i => app.doc.layers.some(l => l.id === i)); app.emit('select', { ids: app.view.selection }); return text({ selected: app.view.selection });
    case 'search_icons': return text(app.searchIcons(a.query).join(', ') || 'nothing found, try a simpler English word');
    case 'list_assets': return text(compact(app).assets);
    case 'import_asset': { const s = await app.importPath(String(a.path || '')); return text({ id: s.id, kind: s.kind, width: s.width, height: s.height, duration: s.duration }); }
    case 'history': return text(app.history(a.action === 'redo' ? 'redo' : 'undo') ? 'ok' : 'nothing to ' + a.action);
    case 'project':
      if (a.action === 'list') return text(app.listProjects());
      if (a.action === 'open') { app.openProject(a.id); return text(contextFor(app)); }
      app.newProject({ name: a.name, template: a.template, ...(a.width && a.height ? { width: a.width, height: a.height } : {}) }); return text(a.template ? contextFor(app) : { ok: true, name: app.doc.name });
    case 'check': return text({ defects: (await app.ask('check', {}, 60000)).defects });
    case 'search_styles': { const w = String(a.query || '').toLowerCase().split(/[\s,]+/).filter(x => x.length > 2), l = app.styles; if (!w.length) return text(Object.entries(Object.groupBy(l, s => s.cat)).map(([c, s]) => `${c}: ${s.map(x => x.id).join(', ')}`).join('\n')); const pts = s => w.reduce((n, x) => n + (s.id.includes(x) ? 4 : 0) + (s.about.toLowerCase().includes(x) ? 2 : 0) + (s.cat.toLowerCase().includes(x) ? 2 : 0), 0); const r = l.map(s => [pts(s), s]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 12); return text(r.length ? r.map(([, s]) => `${s.id}: ${s.about} (bg ${s.bg}, accent ${s.accent}, ${s.title})`).join('\n') : 'nothing found, try other words, or an empty query for the whole list'); }
    case 'generate_media': { if ((app.media.made = (app.media.made || 0) + 1) > 8 && viaTurn(who)) return text('limit of 8 per request reached: finish with what you have', true); const j = app.media.start(a); return text({ asset: j.asset, state: 'being created, place it now, it appears when ready' }); }
    case 'import_url': { const u = String(a.url || ''); if (a.as === 'style') { const b = await app.atelier.brandFrom(u); delete b.logo; return text(b); } return text(await app.atelier.importUrl(u)); }
    case 'read_skill': return text(app.atelier.readSkill(String(a.name || ''), a.file));
    case 'remember': app.atelier.remember(a.fact); app.emit('toast', { text: 'Retenu : ' + String(a.fact).slice(0, 120), memory: true }); return text('ok');
    case 'ask_user': { const q = (Array.isArray(a.questions) ? a.questions : []).slice(0, 4).map(q => ({ question: String(q.question || '').slice(0, 200), several: !!q.several, options: (q.options || []).slice(0, 6).map(o => typeof o === 'string' ? { label: o } : { label: String(o.label || o.title || '').slice(0, 80), text: o.text ? String(o.text).slice(0, 160) : '', style: o.style }) })).filter(q => q.question && q.options.length > 1); if (!q.length) return text('give 1 to 4 questions with at least 2 options each', true); app.emit('question', { questions: q }); return text('The questions are on screen. End your turn now with one short sentence; the answers will come as the next message.'); }
    case 'export': { if (app.doc.kind === 'web') { const p = app.doc.pages.find(p => p.id === app.view.page) || app.doc.pages[0], W = SCREENS[app.doc.screen][0], size = ['png', 'pdf'].includes(a.format) ? { w: W, h: (await app.ask('measure', { page: p.id, w: W, h: 900 }, 25000)).h } : undefined, [n, b] = await app.atelier.out.make(a.format, { page: p.id, size, scale: a.scale }); const f = app.saveExport(n, b); app.emit('toast', { text: 'Exporté : ' + f.name }); return text({ file: f.path }); } const r = await app.ask('export', { format: a.format, time: a.time, scale: a.scale }, 30 * 60000); return text({ file: r.path }); }
  }
  return text(`unknown tool ${name}`, true);
}

export async function handleRpc(app, msg, sess, viaApp) {
  const reply = result => ({ jsonrpc: '2.0', id: msg.id, result }), fail = (code, message) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return msg && ('result' in msg || 'error' in msg) ? null : fail(-32600, 'Invalid Request');
  if (msg.id === undefined) return null;
  // Hermes passe par sa propre configuration : on reconnaît ses appels quand c'est nous qui l'avons lancé
  if (!viaApp && app.agents.busy && app.agents.current?.needsConnect && (sess.name || msg.params?.clientInfo?.name) === 'mcp') viaApp = true;
  switch (msg.method) {
    case 'initialize': {
      sess.name = msg.params?.clientInfo?.title || msg.params?.clientInfo?.name || 'agent'; const v = msg.params?.protocolVersion;
      if (!viaApp) app.external(sess.name);
      return reply({ protocolVersion: VERSIONS.includes(v) ? v : VERSIONS[1], capabilities: { tools: {} }, serverInfo: { name: 'graphix', title: 'Graphix', version: app.version }, instructions: 'Graphix is a live graphic and motion design editor. It makes presentations, infographics, motion design, animated films with characters that act and speak, and web pages, apps, dashboards, documents and e-mails. Call get_guide first, status to show your goal, then edit to build, and look to check the render.' });
    }
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = msg.params?.name, who = viaApp ? { label: app.agents.current?.name || 'Agent', merge: 'turn' + app.agents.turn } : { label: sess.name || 'Agent' };
      if (!viaApp) app.external(sess.name || 'agent');
      app.emit('tool', { name, who: who.label, ...(name === 'edit' ? { n: msg.params?.arguments?.ops?.length } : {}) });
      try { return reply(await call(app, name, msg.params?.arguments || {}, who)); } catch (e) { return reply(text(e.message, true)); }
    }
    case 'resources/list': return reply({ resources: [] }); case 'prompts/list': return reply({ prompts: [] }); case 'resources/templates/list': return reply({ resourceTemplates: [] });
  }
  return fail(-32601, 'Method not found');
}
