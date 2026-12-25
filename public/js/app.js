// Point d'entrée de l'éditeur : la scène, la timeline et la ligne de l'agent. Tout le reste n'apparaît que sur demande.
import { S, on, emit, $, h, icon, post, commit, select, seek, history, take, connect, toast, flush, resync } from './store.js';
import { getLayer, uid, scenes, steps } from './core.js';
import { ripple, arrange, cloneScene } from './scenes.js';
import { env, play, pause, toggle, fontsReady } from './player.js';
import * as stage from './stage.js';
import { addStep } from './timeline.js'; import './inspector.js';
import { parse, instant } from './commands.js';
import * as voice from './voice.js';
import { present, presenting, spoken, quick } from './present.js';
import { run, look } from './export.js';
import { addPanel, mediaPanel, probe } from './add.js';
import { voices, voiceStatus, addShot } from './studio.js';
import * as site from './site.js';
import { removeEl, addBlock } from './site-panel.js';
import * as atelier from './atelier.js';
import { dlg, exportDialog, projectsDialog, settingsDialog, brandDialog, helpDialog, theme } from './dialogs.js';

const box = $('#prompt'), reply = $('#reply'), chat = $('#tab-chat'), bar = $('#voicebar'), sug = $('#suggest'); window.__play = () => play(S.time);
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');

// ---------- la ligne de l'agent ----------
const TOOL = { check: 'contrôle la qualité', search_styles: 'cherche un style', generate_media: 'crée un média', import_url: 'lit une page web', read_skill: 'lit un savoir-faire', remember: 'retient une préférence', ask_user: 'pose une question', look: 'regarde le rendu', get_project: 'lit le projet', get_guide: 'lit le mode d’emploi', search_icons: 'cherche une icône', export: 'exporte', playback: 'contrôle la lecture', import_asset: 'importe un média', project: 'gère les projets', history: 'revient en arrière', select: 'sélectionne', list_assets: 'liste les médias' };
const HINTS = ['Dites ou écrivez ce que vous voulez voir', 'Fais une présentation de notre plan 2027 en six scènes', 'Mets le titre en bleu et plus grand', 'Ajoute un graphique avec 12, 30 et 48 %', 'Transforme cette scène en étapes', 'Passe en format vertical', 'Fais un dessin animé sur un renard qui cherche sa maison'];
let hi = 0, note = null, noteT, live = '', liveMsg = null, edited = 0;
const agentName = () => S.agents.find(a => a.key === S.settings.agent)?.name || 'Agent';
export function goalUi() { // le but de l'agent et ce qu'il fait maintenant ; au repos, une idée de demande
  const g = S.goal || {}, busy = S.busy || g.state === 'busy'; S.working = busy; bar.classList.toggle('busy', busy); box.classList.toggle('goal', busy && !!g.goal); box.placeholder = busy && g.goal ? g.goal.replace(/\s+/g, ' ') : HINTS[hi % HINTS.length];
  reply.textContent = note ? note.t : busy ? `${g.who || agentName()} ${g.action || 'réfléchit'}…` : voiceStatus() || (['done', 'error'].includes(g.state) ? g.action || '' : ''); reply.classList.toggle('err', note ? !!note.err : !busy && g.state === 'error'); reply.classList.toggle('new', !busy && !note);
  const b = $('#send'), stop = S.busy && !box.value.trim(); b.hidden = !stop && !box.value.trim(); b.title = stop ? 'Arrêter l’agent' : 'Envoyer (Entrée)'; b.replaceChildren(icon(stop ? 'square' : 'arrow-up'));
}
export function say(t, err, brief) { note = t ? { t, err } : null; clearTimeout(noteT); if (t) noteT = setTimeout(() => { note = null; goalUi(); }, brief ? 2600 : 9000); goalUi(); }
setInterval(() => { if (document.activeElement !== box && !S.working) { hi++; goalUi(); } }, 7000);
function log(kind, t) { const m = h('div', { class: 'msg ' + kind }, t); chat.querySelector('.empty')?.remove(); chat.append(m); chat.scrollTop = 1e6; while (chat.children.length > 300) chat.firstChild.remove(); return m; }

// ---------- demandes (texte ou voix) ----------
const here = () => { const l = steps(S.doc), i = l.findIndex(s => S.time <= s.t + .01); return i < 0 || (i === l.length - 1 && S.time >= S.doc.duration - .05) ? 0 : i; };
const UI = {
  present: () => site.isWeb() ? site.setLive(true) : present({ from: here() }), notes: () => present({ from: here(), notes: true }), add: () => openPanel('add'), import: () => $('#file').click(), projects: () => projectsDialog(), brand: () => brandDialog(), agent: () => settingsDialog(), props: () => openPanel('props'), help: helpDialog, chat: () => openPanel('chat'), share: () => exportDialog(),
  step: () => { addStep(); say('Étape ajoutée : la présentation s’arrêtera ici.', false, true); }, reset: () => { post('/api/agent', { action: 'reset' }); chat.replaceChildren(); say('L’agent repart de zéro.', false, true); },
  'brand-apply': () => S.brand ? post('/api/charte', { brand: S.brand, apply: true }).then(() => say('Charte appliquée.', false, true), e => say(e.message, true)) : brandDialog(),
};
function perform(list) {
  const msgs = []; let playNow = null;
  for (const r of list) {
    if (r.do === 'ui') { UI[r.what]?.(); continue; }
    if (r.ops?.length) commit(r.ops, { label: r.msg?.replace(/\.$/, '') || 'Commande' });
    if (r.do === 'select') select(r.ids); if (r.do === 'play') playNow = S.time; if (r.do === 'pause') pause(); if (r.do === 'replay') playNow = 0; if (r.do === 'seek') { pause(); seek(r.t); } if (r.do === 'undo' || r.do === 'redo') history(r.do); if (r.do === 'duplicate') { select(r.ids); dup(); }
    if (r.do === 'align') { const was = S.sel; select(r.ids); for (const k of [r.k].flat()) stage.align(k); if (was.join() !== r.ids.join()) select(r.ids); } if (r.do === 'export') exportDialog(r.format);
    if (r.replay && r.last) { const l = getLayer(S.doc, r.last[0]); if (l) playNow = l.start; } if (r.play) playNow = Math.min(S.time, S.doc.duration - .5); if (r.msg) msgs.push(r.msg);
  }
  if (playNow != null) play(playNow); const last = list.at(-1).last; if (last && !list.at(-1).do) select(last); if (msgs.length) say(msgs.join(' '), false, true);
}
export function ask(text, voiced) {
  if (S.guest && !parse(text, { doc: S.doc, sel: S.sel, time: S.time })) { say('L’agent répond seulement à la personne qui partage le projet. Laissez-lui un commentaire.', true); return; }
  text = text.trim(); if (!text) return; log('me', text);
  if (/^(stop|arr[êe]te|annule la demande|laisse tomber)[.!]?$/i.test(text) && S.busy) { post('/api/agent', { action: 'stop' }); return; }
  const r = parse(text, { doc: S.doc, sel: S.sel, time: S.time }); if (r) { perform(r); return; }
  say(''); flush(); post('/api/prompt', { text, voice: !!voiced, selection: S.sel, time: S.time, page: S.page, el: S.el?.id }).catch(e => say(e.message, true));
}
const handlers = {
  media: atelier.mediaState, question: atelier.question, toast(d) { toast(d.text, d.memory ? ['Voir', atelier.knowledge] : null); }, atelier() { }, people(d) { const n = d.people.length; if (n > (S.people || 0)) toast(`${d.people.at(-1)} a rejoint le projet.`); S.people = n; }, page(d) { if (site.isWeb() && d.id && d.id !== S.page && S.doc.pages.some(p => p.id === d.id)) site.go(d.id); },
  goal(d) { S.goal = d; if (d.state === 'busy') note = null; goalUi(); },
  agent(d) {
    if (d.state === 'start') { live = ''; liveMsg = null; edited = 0; S.busy = true; goalUi(); }
    if (d.state === 'text') { live += d.text; liveMsg ||= log('ai', ''); liveMsg.textContent = live.trim(); chat.scrollTop = 1e6; }
    if (d.state === 'done') { if (d.error === 'arrêté') say('Arrêté.', false, true); else if (d.error) log('err', d.error); else { const t = live.trim() || 'C’est fait.'; if (!liveMsg) log('ai', t); voice.speak(t); if (edited && !S.playing && !presenting()) play(edited > 3 || S.time > S.doc.duration - .3 ? 0 : S.time); } live = ''; liveMsg = null; }
    if (d.state === 'busy' || d.state === 'idle') { S.busy = d.state === 'busy'; goalUi(); if (!S.busy) post('/api/voix').then(voices, () => { }); }
  },
  tool(d) { if (d.name === 'edit') edited += d.n || 1; log('tool', `${d.who} ${d.what || TOOL[d.name] || (d.name === 'edit' ? 'modifie la scène' : d.name)}`); },
  play(d) { d.action === 'present' ? present({ from: 0 }) : d.action === 'play' ? play(d.time) : (pause(), d.time != null && seek(d.time)); }, select(d) { select(d.ids, true); },
  agents(d) { S.agents = d.agents; S.settings = d.settings; goalUi(); if (dlg.open && dlg.dataset.kind === 'agent') settingsDialog(); },
  brand(d) { S.brand = d.brand; }, voix(d) { voices(d); goalUi(); },
  pull(d) { const e = $('#pull'); if (e) e.textContent = d.error ? 'Échec : ' + d.error : d.done ? 'Installé.' : `Téléchargement : ${Math.round(d.p * 100)} %`; else if (d.done) toast(`Le modèle ${d.model} est prêt : l’IA locale est maintenant utilisée.`); else if (d.error) toast('Le téléchargement du modèle a échoué : ' + d.error); },
  async ask({ rid, kind, params }) { let r; try { if (kind === 'look') r = await look(params.times); else if (kind === 'export') { const t = toast('Export en cours…', null, 1e9); try { r = await run({ ...params, quality: 1 }, p => { t.firstChild.textContent = `Export en cours : ${Math.round(p * 100)} %`; }); } finally { t.remove(); } toast(`Exporté : ${r.name}`, ['Ouvrir le dossier', () => post('/api/reveal')]); } else if (kind === 'measure') { const p = S.doc.pages.find(p => p.id === params.page), z = await site.measure(p, params.w, params.h); r = { ...z, issues: (await site.measure(p, params.w, params.h, 'check')).slice(0, 25).map(i => `${i.id || ''} ${i.el ? JSON.stringify(i.el) : ''} ${i.t}`.trim()) }; } else if (kind === 'check') r = { defects: (await atelier.inspect()).slice(0, 80) }; else if (kind === 'probe') r = await probe(S.doc.assets[params.id]); } catch (e) { r = { error: e.message }; } post('/api/answer', { rid, ...r }); },
};

// ---------- toutes les commandes : en cliquant dans la ligne, ou d'un clic droit ----------
const agentLabel = () => { const a = S.agents.find(a => a.key === S.settings.agent); return a?.found ? a.model || a.name : 'à choisir'; };
const COMMANDS = () => { const web = site.isWeb(), l = [
  [site.isWeb() ? 'Essayer les pages' : 'Présenter', UI.present, 'F5', 'presentation', 'presentation diaporama plein ecran lancer'], ['Présenter avec mes notes', UI.notes, 'Maj+F5', 'notebook-pen', 'orateur presentateur'],
  ['Ajouter un élément', UI.add, 'A', 'plus', 'texte forme graphique icone fond media'], ['Importer un fichier', UI.import, '', 'file-up', 'powerpoint pptx image video son police zip html design graphix media'],
  ['Exporter ou partager', () => exportDialog(), 'Ctrl+E', 'share', 'video mp4 pdf html gif png envoyer'], ['Projets', UI.projects, 'Ctrl+O', 'folder-open', 'nouveau ouvrir modele'],
  ['Charte de l’entreprise', UI.brand, S.brand?.name || '', 'palette', 'logo couleurs polices marque'], [S.sel.length ? 'Régler l’élément' : 'Régler le projet', UI.props, 'Entrée', 'sliders-horizontal', 'format taille couleur fond nom proprietes reglages duree'],
  !web && [stage.pencilOn() ? 'Ranger le crayon' : 'Dessiner au crayon', () => stage.pencil(), 'D', 'pencil', 'main levee trait croquis dessin annoter'], ['Ajouter une étape ici', UI.step, 'E', 'map-pin', 'arret pause clic'], S.hist.undo != null && ['Annuler', () => history('undo'), S.hist.undo || 'Ctrl+Z', 'undo-2', 'defaire'], S.hist.redo != null && ['Rétablir', () => history('redo'), S.hist.redo || 'Ctrl+Y', 'redo-2', 'refaire'],
  ['Agent et voix', UI.agent, agentLabel(), 'bot', 'ia locale ollama claude codex modele langue theme reglages micro'], ['Discussion avec l’agent', UI.chat, '', 'messages-square', 'historique conversation'], ['Nouvelle conversation', UI.reset, '', 'message-square-plus', 'oublier'], ['Aide et raccourcis', UI.help, '?', 'circle-question-mark', 'clavier'],
].filter(Boolean); if (S.guest) return [...l.filter(c => /^(Ajouter un élément|Régler|Annuler|Rétablir|Aide|Présenter$)/.test(c[0])), ...atelier.COMMANDS()]; const k = l.findIndex(c => c[0].startsWith('Charte')) + 2; return [...l.slice(0, k), ...atelier.COMMANDS(), ...l.slice(k)].filter(c => !web || !/^(Présenter avec|Ajouter une étape)/.test(c[0])); };
let pick = -1, shown = [];
function suggest() {
  const q = plain(box.value.trim()); if (document.activeElement !== box || box.classList.contains('interim')) { sug.hidden = true; pick = -1; return; }
  shown = COMMANDS().filter(c => !q || (q.length < 24 && q.split(' ').every(w => (plain(c[0]) + ' ' + c[4]).split(/[\s-]+/).some(x => x.startsWith(w))))); pick = Math.min(pick, shown.length - 1); sug.hidden = !shown.length;
  sug.replaceChildren(...shown.map((c, i) => h('button', { class: i === pick ? 'on' : '', role: 'option', tabindex: -1, onpointerdown: e => { e.preventDefault(); if (!e.button) choose(c); } }, icon(c[3]), h('span', {}, c[0]), c[2] ? h('small', {}, c[2]) : null)));
}
const choose = c => { box.value = ''; grow(); box.blur(); sug.hidden = true; c[1](); };
const grow = () => { box.style.height = 'auto'; box.style.height = Math.min(124, box.scrollHeight) + 'px'; goalUi(); suggest(); };
box.addEventListener('input', () => { pick = -1; grow(); }); box.addEventListener('grow', grow); box.addEventListener('focus', () => { pick = -1; suggest(); }); box.addEventListener('blur', () => { sug.hidden = true; });
box.addEventListener('keydown', e => {
  e.stopPropagation(); if (e.isComposing) return;
  if (['ArrowDown', 'ArrowUp'].includes(e.key) && !sug.hidden && !box.value.includes('\n')) { e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : pick < 0 ? 0 : -1) + shown.length) % shown.length; suggest(); sug.children[pick]?.scrollIntoView({ block: 'nearest' }); return; }
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const q = plain(box.value.trim()), c = shown[pick] || (q && COMMANDS().find(c => plain(c[0]) === q)); c ? choose(c) : send(); } if (e.key === 'Escape') { box.value = ''; grow(); box.blur(); }
});
function send() { const t = box.value; if (!t.trim()) { if (S.busy) post('/api/agent', { action: 'stop' }); return; } box.classList.remove('interim'); box.value = ''; grow(); box.blur(); ask(t); }
$('#send').onpointerdown = e => e.preventDefault(); $('#send').onclick = send; reply.onclick = () => { if (!String(getSelection()) && pane !== 'chat') UI.chat(); };
$('#mic').onclick = () => { if (!localStorage.graphixVoix && voice.supported) { localStorage.graphixVoix = 1; toast('Votre navigateur transcrit la voix, en général par un service en ligne. « Agent et voix » propose une version hors ligne si votre navigateur en a une.', null, 8000); } voice.toggle(); };
voice.setHandler(t => presenting() ? spoken(t) : ask(t, true), t => presenting() ? quick(t) : instant(t));

// ---------- panneaux à la demande ----------
const panel = $('#panel'); let pane = null;
export function openPanel(k, keep) { if (pane === k) return keep ? null : closePanel(); pane = k; panel.hidden = false; $('#center').classList.add('side'); panel.querySelector('b').textContent = { props: 'Réglages', add: 'Ajouter', chat: 'Discussion' }[k]; for (const p of panel.querySelectorAll('.pane')) p.hidden = p.dataset.pane !== k; if (k === 'chat') chat.scrollTop = 1e6; }
function closePanel() { pane = null; panel.hidden = true; $('#center').classList.remove('side'); } panel.querySelector('header button').onclick = closePanel;

// ---------- menus ----------
const menu = $('#menu'); export function openMenu(x, y, items) { menu.replaceChildren(...items.filter(Boolean).map(i => i === '-' ? h('hr') : h('button', { onclick: () => { menu.hidden = true; i[1](); } }, i[3] ? icon(i[3]) : null, i[0], i[2] ? h('small', {}, i[2]) : null))); menu.hidden = false; const r = menu.getBoundingClientRect(); menu.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px'; }
addEventListener('pointerdown', e => { if (!menu.contains(e.target)) menu.hidden = true; }, true);
const isScene = id => { const l = scenes(S.doc); return l.length > 1 && l.some(l => l.id === id); };
on('elmenu', ({ x, y }) => { const mv = m => () => site.edit({ move: m }), up = S.el?.info?.up?.[0]; openMenu(x, y, S.el ? [['Régler', () => openPanel('props', true), 'Entrée', 'sliders-horizontal'], up && ['Choisir ce qui l’entoure', () => site.tell({ do: 'sel', id: up[0] }), '', 'square-dashed-mouse-pointer'], ['Ajouter un bloc après', () => openPanel('add', true), 'A', 'plus'], '-', ['Monter', mv('up'), '[', 'arrow-up'], ['Descendre', mv('down'), ']', 'arrow-down'], ['Dupliquer', dup, 'Ctrl+D', 'copy-plus'], ['Supprimer', del, 'Suppr', 'trash']] : COMMANDS().slice(0, 8).map(c => c.slice(0, 4))); });
on('pagemenu', ({ p, x, y }) => openMenu(x, y, site.pageMenu(p)));
on('pickmedia', () => $('#file').click()); on('sel', () => { if (pane === 'add' && site.isWeb()) addPanel(); }); on('open', () => { addPanel(); mediaPanel(); });
const del = () => { if (site.isWeb()) return removeEl(); if (S.sel.length) commit(S.sel.length === 1 && isScene(S.sel[0]) ? ripple(S.doc, S.sel[0]) : S.sel.map(id => ({ op: 'remove', id })), { label: 'Supprimer' }), select([]); };
function dup() { if (site.isWeb()) return site.edit({ duplicate: true }); const id = S.sel[0]; if (S.sel.length !== 1 || !isScene(id)) return stage.duplicate(); const all = scenes(S.doc), order = all.map(l => l.id), lens = Object.fromEntries(all.map((l, j) => [l.id, (all[j + 1]?.start ?? S.doc.duration) - l.start])), c = cloneScene(S.doc, id), merge = 'turn-' + uid('d'); lens[c.id] = lens[id]; order.splice(order.indexOf(id) + 1, 0, c.id); commit(c.ops, { label: 'Dupliquer la scène', merge }); commit(arrange(S.doc, order, lens), { label: 'Dupliquer la scène', merge }); select([c.id]); }
on('context', ({ x, y }) => {
  const l = getLayer(S.doc, S.sel[0]), set = ['Régler', () => openPanel('props', true), 'Entrée', 'sliders-horizontal']; if (!l) return openMenu(x, y, [...COMMANDS().slice(0, 8).map(c => c.slice(0, 4)), '-', ['Coller', stage.paste, 'Ctrl+V', 'clipboard'], ['Ajuster la vue', stage.zoomFit, '0', 'maximize']]);
  if (l.shot) return openMenu(x, y, [['Lire ce plan', () => play(l.start), '', 'play'], ['Scénario et réglages', set[1], 'Entrée', 'clapperboard'], ['Ajouter un plan', () => addShot(l.shot.set), '', 'plus'], ['Dupliquer le plan', dup, 'Ctrl+D', 'copy-plus'], ['Supprimer le plan', del, 'Suppr', 'trash']]);
  if (isScene(l.id)) return openMenu(x, y, [['Présenter à partir d’ici', () => present({ from: Math.max(0, steps(S.doc).findIndex(s => s.t > l.start)) }), '', 'presentation'], ['Notes et réglages', set[1], 'Entrée', 'notebook-pen'], ['Dupliquer la scène', dup, 'Ctrl+D', 'copy-plus'], ['Supprimer la scène', del, 'Suppr', 'trash']]);
  const mv = to => () => commit(S.sel.map(id => ({ op: 'move', id, to })), { label: 'Réordonner' }); openMenu(x, y, [set, ['Copier', stage.copy, 'Ctrl+C', 'copy'], ['Dupliquer', dup, 'Ctrl+D', 'copy-plus'], '-', ['Premier plan', mv('front'), '', 'bring-to-front'], ['Avancer', mv('forward'), ']', 'arrow-up'], ['Reculer', mv('backward'), '[', 'arrow-down'], ['Arrière-plan', mv('back'), '', 'send-to-back'], '-', l.type === 'group' ? ['Dissocier', stage.ungroup, 'Ctrl+Maj+G', 'ungroup'] : ['Grouper', stage.groupSel, 'Ctrl+G', 'group'], ['Supprimer', del, 'Suppr', 'trash']]);
});

// ---------- timeline et état ----------
$('#t-play').onclick = toggle; $('#t-dur').onchange = e => { const r = parse(`durée ${e.target.value} secondes`, { doc: S.doc, sel: [], time: 0 }); if (r) commit(r[0].ops, { label: 'Durée' }); };
on('settings', goalUi); on('play', () => { $('#t-play').replaceChildren(icon(S.playing ? 'pause' : 'play')); }); let na = ''; on('doc', () => { document.title = S.doc.name + ' · Graphix'; const k = S.id + Object.keys(S.doc.assets).join(); if (k !== na) { na = k; mediaPanel(); } });

// ---------- clavier ----------
addEventListener('keydown', e => {
  const t = e.target; if (dlg.open || presenting() || (t.matches?.('input:not([type=range]):not([type=checkbox]),textarea,select'))) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (site.isWeb() && !c && (k === ' ' || k === 'e' || k === 'home' || k === 'end' || k === '0' || k === ',' || k === '.')) return; if (site.isWeb() && k === 'f5') { e.preventDefault(); site.setLive(true); return; } if (site.isWeb() && S.el && (k === '[' || k === ']')) return site.edit({ move: k === '[' ? 'up' : 'down' });
  if (site.isWeb() && k === 'escape' && !pane && menu.hidden) { S.el = null; site.tell({ do: 'sel' }); emit('sel'); return; }
  if (k === ' ') { e.preventDefault(); toggle(); } else if (c && k === 'z') { e.preventDefault(); history(e.shiftKey ? 'redo' : 'undo'); } else if (c && k === 'y') { e.preventDefault(); history('redo'); } else if (c && k === 'd') { e.preventDefault(); dup(); } else if (c && k === 'g') { e.preventDefault(); e.shiftKey ? stage.ungroup() : stage.groupSel(); } else if (c && k === 'c') stage.copy(); else if (c && k === 'v') stage.paste(); else if (c && k === 'x') { stage.copy(); del(); } else if (c && k === 'a') { e.preventDefault(); select(S.doc.layers.filter(l => !l.parent && !l.locked).map(l => l.id)); } else if (c && k === 'e') { e.preventDefault(); exportDialog(); } else if (c && k === 'o') { e.preventDefault(); projectsDialog(); } else if (k === 'f5') { e.preventDefault(); e.shiftKey ? UI.notes() : UI.present(); } else if (c) return;
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); del(); } else if (k === 'escape') { if (stage.pencilOn()) stage.pencil(false); else if (!menu.hidden) menu.hidden = true; else if (pane) closePanel(); else select([]); } else if (k === 'enter') { e.preventDefault(); UI.props(); } else if (k === 'a') UI.add(); else if (k === 'd' && !site.isWeb()) stage.pencil(); else if (k === 'e') UI.step(); else if (k === '0') stage.zoomFit(); else if (k === 'v' && !e.repeat) voice.holdStart(); else if (k === '/') { e.preventDefault(); box.focus(); } else if (k === '?') helpDialog(); else if (k === 'home') seek(0); else if (k === 'end') seek(S.doc.duration); else if (k === ',' || k === '.') seek(S.time + (k === '.' ? 1 : -1) / S.doc.fps); else if (k === '[' || k === ']') commit(S.sel.map(id => ({ op: 'move', id, to: k === ']' ? 'forward' : 'backward' })), { label: 'Réordonner' });
  else if (k.startsWith('arrow') && S.sel.length) { e.preventDefault(); const n = e.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, dy = k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0, sh = (l, p, d) => ({ [p]: l[p] + d, ...(l.keys?.[p] ? { keys: { [p]: l.keys[p].map(q => ({ ...q, v: q.v + d })) } } : {}) }); commit(S.sel.map(id => { const l = getLayer(S.doc, id); return { op: 'update', id, set: dx ? sh(l, 'x', dx) : sh(l, 'y', dy) }; }), { label: 'Déplacer', merge: 'fleches' }); }
}); addEventListener('keyup', e => { if (e.key.toLowerCase() === 'v') voice.holdEnd(); }); addEventListener('blur', () => voice.holdEnd());

// ---------- démarrage ----------
(async () => {
  if (/[?&]nom=/.test(location.search)) S.me = new URLSearchParams(location.search).get('nom'); const [st, ic, sty] = await Promise.all([fetch('/api/state').then(r => r.json()), fetch('/vendor/icons.json').then(r => r.json()), fetch('/vendor/styles.json').then(r => r.json())]); S.icons = env.icons = ic; site.setIcons(ic); S.styles = sty; site.setStyles(sty); for (const k of ['settings', 'agents', 'templates', 'url', 'busy', 'brand', 'goal', 'voices', 'guest', 'mediaKey']) S[k] = st[k]; if (S.guest) { document.body.classList.add('guest'); S.me ||= localStorage.graphixNom || ''; HINTS.splice(0, 99, 'Vous modifiez ce projet à plusieurs. Écrivez une commande ou commentez'); } if (S.goal?.state !== 'busy') S.goal = { state: 'idle' }; theme(st.settings.theme); for (const b of document.querySelectorAll('[data-i]')) b.prepend(icon(b.dataset.i));
  chat.append(h('p', { class: 'mut empty' }, 'Vos demandes et les réponses de l’agent s’affichent ici.')); S.id = st.id; take(st, 'open'); addPanel(); goalUi(); await fontsReady(); stage.start(); connect(handlers); voice.offline(); for (const k of ['Vu', 'Voix']) if (localStorage['volubile' + k]) localStorage['graphix' + k] = 1; const first = !localStorage.graphixVu; localStorage.graphixVu = 1; if (first) play(0); else seek(Math.min(1.8, S.doc.duration / 2));
})().catch(e => { document.body.append(h('div', { class: 'toast', style: { position: 'fixed', left: '20px', top: '60px' } }, 'Graphix n’a pas pu démarrer : ' + e.message)); console.error(e); });
window.graphix = { S, ask, run, look, play, pause, seek, select, commit, env, present };
