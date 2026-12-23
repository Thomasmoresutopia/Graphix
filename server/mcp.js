import { GUIDE } from './guide.js';
import { shotLines } from '../public/js/film.js';
import { DEFAULTS, describe, steps, scenes } from '../public/js/core.js';
import { normalize } from './local.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const obj = (properties = {}, required = []) => ({ type: 'object', properties, required });
const num = d => ({ type: 'number', description: d }), str = (d, e) => ({ type: 'string', description: d, ...(e ? { enum: e } : {}) });

export const TOOLS = [
  { name: 'get_guide', description: 'Full guide: layer types, properties, animation presets, design advice. Call it once before your first edit if you have not read the guide.', inputSchema: obj(), annotations: { readOnlyHint: true } },
  { name: 'get_project', description: 'Current project (canvas, layers, media), selected layer ids and playhead time. Omitted properties have their default value. A film shot is given as its script; pass its id to see its layers.', inputSchema: obj({ id: str('film shot to detail') }), annotations: { readOnlyHint: true } },
  { name: 'edit', description: 'Create, change, delete or reorder layers and canvas settings. Applied live, in order, undoable. Each op is {op:"scene",layout,...content} (a complete animated scene, best for presentations) | {op:"theme",name} | {op:"shot",place,cast,beats,...} (one shot of an animated film: scenery, acting characters, dialogue, camera) | {op:"cast",cast:[..]} | {op:"beat",id,index,...} | {op:"music",mood} | {op:"doc",set} | {op:"add",layer} | {op:"update",id,set} | {op:"remove",id} | {op:"move",id,to}. See get_guide for layer properties.', inputSchema: obj({ ops: { type: 'array', description: 'Operations to apply in order', items: { type: 'object', properties: { op: str('operation', ['scene', 'theme', 'shot', 'cast', 'beat', 'music', 'doc', 'add', 'update', 'remove', 'move']), id: str('layer id (update, remove, move, beat)'), place: str('shot: where it happens'), weather: str('shot'), frame: str('shot: auto, wide, full, medium, close'), move: str('shot: camera move'), transition: str('shot: cut, fade, iris, wipe'), cast: { type: 'array', description: 'cast: characters to create or change; shot: who is there [{who,at,do,mood}]', items: {} }, beats: { type: 'array', description: 'shot: what happens, in order [{who,say,do,mood,to,...}]', items: { type: 'object', additionalProperties: true } }, props: { type: 'array', description: 'shot: objects [{prop,at}]', items: {} }, mood: str('music: joyful, gentle, adventure, suspense, sad, magic, funny, epic, none'), say: str('beat'), do: str('beat'), who: str('beat'), layer: { type: 'object', description: 'full layer for add; needs "type"' , additionalProperties: true }, set: { type: 'object', description: 'properties to change (doc, update)', additionalProperties: true }, index: num('stacking position for add'), to: { description: 'front, back, forward, backward or an index', type: ['string', 'number'] }, refit: { type: 'boolean', description: 'doc: rescale layers to the new size' }, layout: str('scene: title, statement, number, numbers, chart, list, steps, compare, quote, image, end'), title: str('scene'), text: str('scene: subtitle, detail or source'), items: { type: 'array', description: 'scene: list, steps, numbers, compare', items: {} }, data: { type: 'array', description: 'scene chart: [{label,value}]', items: {} }, note: str('scene: speaker notes'), replace: str('scene: id of the scene to rebuild'), name: str('theme name') }, required: ['op'], additionalProperties: true } } }, ['ops']) },
  { name: 'status', description: 'Tell the human, in their language, what you are aiming at and what you are doing now. It is the only text they see while you work. Call it first on any job of more than one step, then when the step changes.', inputSchema: obj({ goal: str('the goal, under 80 characters'), action: str('current step, a short verb phrase in the third person, e.g. "prépare le graphique des ventes"'), done: { type: 'boolean', description: 'true when finished' } }) },
  { name: 'look', description: 'See the real render as an image, at one or several times (seconds). Also lists text that leaves the canvas. Use it to check your work.', inputSchema: obj({ times: { type: 'array', items: { type: 'number' }, description: '1 to 9 times in seconds; default: playhead' } }), annotations: { readOnlyHint: true } },
  { name: 'playback', description: 'Control the preview: play, pause, go to a time, or present (full window presentation, step by step).', inputSchema: obj({ action: str('what to do', ['play', 'pause', 'seek', 'present']), time: num('seconds, for seek or play') }, ['action']) },
  { name: 'select', description: 'Select layers in the editor so the user sees what you mean.', inputSchema: obj({ ids: { type: 'array', items: { type: 'string' } } }, ['ids']) },
  { name: 'search_icons', description: 'Find icon names (English keywords) among 2200 line icons.', inputSchema: obj({ query: str('e.g. "coffee", "growth chart"') }, ['query']), annotations: { readOnlyHint: true } },
  { name: 'list_assets', description: 'Images, videos, sounds and fonts imported in the project.', inputSchema: obj(), annotations: { readOnlyHint: true } },
  { name: 'import_asset', description: 'Import an image, video, sound or font file from this computer. Returns the asset id to use in a layer.', inputSchema: obj({ path: str('absolute path of the file') }, ['path']) },
  { name: 'history', description: 'Undo or redo the last change.', inputSchema: obj({ action: str('', ['undo', 'redo']) }, ['action']) },
  { name: 'project', description: 'List projects, create a new one (the current one stays saved), or open one by id.', inputSchema: obj({ action: str('', ['list', 'new', 'open']), name: str('name for new'), id: str('id for open'), width: num('for new'), height: num('for new') }, ['action']) },
  { name: 'export', description: 'Export the project to a file in the exports folder. Video export takes about as long as the video itself.', inputSchema: obj({ format: str('html (self-contained presentation to send, plays step by step in any browser), pdf (one page per step), mp4, webm (webm-alpha keeps transparency), gif, png (one frame), png-alpha, png-sequence, svg', ['html', 'pdf', 'mp4', 'webm', 'webm-alpha', 'gif', 'png', 'png-alpha', 'png-sequence', 'svg']), time: num('frame time for png and svg'), scale: num('0.25 to 2, default 1') }, ['format']) },
];
const text = (s, isError) => ({ content: [{ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s) }], ...(isError ? { isError: true } : {}) });

const shotTimes = app => scenes(app.doc).map(l => ({ id: l.id, start: +l.start.toFixed(2), dur: +l.dur.toFixed(2) }));
// Projet allégé : on retire ce qui vaut la valeur par défaut
export function compact(app, full) {
  const { assets, layers: all, ...rest } = app.doc, shots = new Set(all.filter(l => l.shot).map(l => l.id)), layers = all.filter(l => l.id === full || l.parent === full || !shots.has(l.parent)); // d'un plan de film on montre le scénario, pas ses calques
  return { ...rest, assets: Object.values(assets).map(({ id, name, kind, width, height, duration }) => ({ id, name, kind, width, height, duration })),
    layers: layers.map(l => { const d = DEFAULTS[l.type] || {}, o = {}; for (const k in l) if (!(k in d && JSON.stringify(d[k]) === JSON.stringify(l[k])) && l[k] !== '') o[k] = l[k]; if (l.shot && l.id !== full) { delete o.camera; delete o.enter; o.shot = shotLines(l.shot); } return o; }) };
}
const brandFor = b => b?.colors?.length ? { colors: b.colors, background: b.background, ink: b.ink, titleFont: b.titleFont, textFont: b.textFont, rules: b.rules, ...(b.logo ? { logoAsset: 'logo' } : {}) } : undefined;
export const contextFor = app => ({ selection: app.view.selection, playhead: app.view.time, brand: brandFor(app.brand), ...(app.doc.kind === 'film' ? { shots: shotTimes(app), voices: app.voices.ready ? 'installed' : 'not installed' } : {}), presentationSteps: steps(app.doc).map(s => ({ t: s.t, note: s.note })), project: compact(app) });

async function call(app, name, a, who) {
  switch (name) {
    case 'get_guide': return text(GUIDE);
    case 'get_project': return text({ ...contextFor(app), project: compact(app, a.id) });
    case 'edit': {
      let ops = a.ops; if (typeof ops === 'string') try { ops = JSON.parse(ops); } catch { return text('ops must be an array', true); }
      if (!Array.isArray(ops) || !ops.length) return text('ops must be a non-empty array', true);
      const allowed = ops.map(normalize).filter(o => o && ['scene', 'theme', 'shot', 'cast', 'beat', 'music', 'doc', 'add', 'update', 'remove', 'move'].includes(o.op)); app.setGoal({ action: describe(app.doc, allowed) || (allowed.some(o => o.op === 'scene') ? `construit ${allowed.filter(o => o.op === 'scene').length > 1 ? allowed.filter(o => o.op === 'scene').length + ' scènes' : 'une scène'}` : allowed.some(o => o.op === 'shot') ? 'tourne ' + (allowed.filter(o => o.op === 'shot').length > 1 ? allowed.filter(o => o.op === 'shot').length + ' plans' : 'un plan') : 'règle le projet'), who: who.label, state: 'busy' });
      const w = app.apply(allowed, { label: who.label, merge: who.merge, origin: 'agent' });
      if (allowed.length < ops.length) w.push('some ops were ignored: unknown op');
      const ids = allowed.map(o => o.op === 'add' ? o.layer?.id : o.made).filter(Boolean);
      const shot = allowed.findLast(o => o.op === 'shot' && o.made), at = shot && scenes(app.doc).find(l => l.id === shot.made); if (at) app.emit('play', { action: 'seek', time: at.start + Math.min(1.6, at.dur / 2) });
      return text({ ok: true, ...(shot ? { shots: shotTimes(app), voices: app.voices.ready ? 'the characters will speak in a few seconds' : 'not installed: subtitles and moving lips only, the user can install the voices from the button in the app' } : {}), added: ids.length ? ids : undefined, warnings: w.length ? w.slice(0, 20) : undefined });
    }
    case 'status': app.setGoal({ ...(a.goal ? { goal: String(a.goal).slice(0, 200) } : {}), action: a.done ? '' : String(a.action || '').slice(0, 200), who: who.label, state: a.done && !app.agents.busy ? 'done' : 'busy' }); return text('ok');
    case 'look': { app.setGoal({ action: 'vérifie le rendu', who: who.label, state: 'busy' });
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
      app.newProject({ name: a.name, ...(a.width && a.height ? { width: a.width, height: a.height } : {}) }); return text({ ok: true, name: app.doc.name });
    case 'export': { const r = await app.ask('export', { format: a.format, time: a.time, scale: a.scale }, 30 * 60000); return text({ file: r.path }); }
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
      return reply({ protocolVersion: VERSIONS.includes(v) ? v : VERSIONS[1], capabilities: { tools: {} }, serverInfo: { name: 'graphix', title: 'Graphix', version: app.version }, instructions: 'Graphix is a live graphic and motion design editor. It makes presentations, infographics, motion design and animated films with characters that act and speak. Call get_guide first, status to show your goal, then edit to build, and look to check the render.' });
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
