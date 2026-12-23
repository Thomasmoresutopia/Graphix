import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { newDoc, applyOp, sample, mix, fmtNumber, steps, scenes, brandOps, contrast } from '../public/js/core.js';
import { LAYOUTS, THEMES, expand, ripple, arrange, cloneScene, textWidth } from '../public/js/scenes.js';
import { Local, Reader, normalize, numbers, joined } from '../server/local.js';
import { parse } from '../public/js/commands.js';
import { cmdEscape } from '../server/agents.js';
import { TEMPLATES } from '../server/templates.js';
import { getLayer } from '../public/js/core.js';
import { unspoken } from '../public/js/film.js';
import { renderFrame, SvgG } from '../public/js/render.js';
import { sound } from '../server/sons.js';
import { filmAsk } from '../server/local.js';

const doc = () => TEMPLATES.find(t => t.id === 'bienvenue').make();
const run = (t, sel = []) => { const d = doc(), r = parse(t, { doc: d, sel, time: 1 }); for (const x of r || []) for (const o of x.ops || []) applyOp(d, o); return [d, r]; };
const L = (d, id) => d.layers.find(l => l.id === id);

test('les ordres simples sont compris sans agent', () => {
  assert.equal(L(run('mets le soleil en rouge')[0], 'soleil').fill, '#e5322d');
  assert.equal(L(run('Mets-le en vert.', ['fleur'])[0], 'fleur').fill, '#1f9d55');
  assert.equal(run('fond noir')[0].background, '#111111');
  assert.equal(L(run('tourne la fleur de 45 degrés')[0], 'fleur').rotation, 45);
  const d = run('mets le titre en bleu et plus grand')[0]; assert.equal(L(d, 'titre').fill, '#2166e0'); assert.ok(L(d, 'titre').size > 180);
});
test('ce qui est ambigu part chez l’agent', () => { for (const t of ['crée une vidéo sur le café avec trois scènes', 'mets le dragon en rouge', 'rends ça plus joyeux', 'mets le titre en rouge et raconte une histoire']) assert.equal(run(t)[1], null, t); });
test('les erreurs d’un agent sont signalées sans casser le projet', () => {
  const d = newDoc(), w = []; applyOp(d, { op: 'add', layer: { type: 'text', size: '40px', enter: 'zorp', nimporte: 1 } }, w); assert.equal(d.layers[0].size, 40); assert.equal(w.length, 2);
  applyOp(d, { op: 'add', layer: { type: 'licorne' } }, w); assert.equal(d.layers.length, 1); applyOp(d, { op: 'update', id: 'absent', set: {} }, w); assert.equal(w.length, 4);
});
test('un groupe ne peut pas devenir son propre parent', () => { const d = newDoc(), w = []; applyOp(d, { op: 'add', layer: { type: 'group', id: 'a' } }); applyOp(d, { op: 'add', layer: { type: 'group', id: 'b', parent: 'a' } }); applyOp(d, { op: 'update', id: 'a', set: { parent: 'b' } }, w); assert.equal(w.length, 1); assert.equal(L(d, 'a').parent, undefined); });
test('changer de format garde la composition dans le cadre', () => { const d = run('format vertical')[0]; assert.deepEqual([d.width, d.height], [1080, 1920]); assert.ok(Math.abs(L(d, 'titre').scale - .5625) < .001); });
test('interpolation, couleurs et nombres', () => { assert.equal(sample([{ t: 0, v: 0, ease: 'linear' }, { t: 2, v: 10 }], 1), 5); assert.equal(mix('#000000', '#ffffff', 1), 'rgba(255,255,255,1)'); assert.equal(fmtNumber(1234567.5, { decimals: 1, suffix: ' €' }), '1 234 567,5 €'); });
test('les arguments envoyés à cmd.exe sont neutralisés', () => { const s = cmdEscape('a" & calc.exe & "%PATH%\nfin'); assert.ok(!/(^|[^^])[&%"]/.test(s)); assert.ok(!s.includes('\n')); });

// ---------- scènes et présentations ----------
const BRAND = { colors: ['#0a5c36', '#f2b705'], background: '#ffffff', ink: '#12211a', titleFont: 'Archivo' };
const SPECS = [{ layout: 'title', title: 'Plan 2027', text: 'Comité de direction' }, { layout: 'statement', title: 'Nos clients veulent une réponse *le jour même*' }, { layout: 'number', value: '48 %', title: 'des ventes en ligne' }, { layout: 'chart', chart: 'column', title: 'Les ventes doublent', data: [{ label: '2024', value: 12 }, { label: '2025', value: 24 }], suffix: '%' }, { layout: 'list', title: 'Trois priorités', items: [{ title: 'Écouter', text: 'les équipes' }, { title: 'Livrer' }, { title: 'Mesurer' }] }, { layout: 'end', title: 'Merci' }];
const deck = (o = {}, brand = null) => { const d = newDoc(o), w = []; for (const s of SPECS) for (const x of expand(d, { op: 'scene', ...s }, brand)) applyOp(d, x, w); return [d, w]; };
test('les scènes se suivent sans trou et chacune devient une étape', () => {
  const [d, w] = deck(), S = scenes(d); assert.deepEqual(w, []); assert.equal(S.length, 6); S.forEach((s, i) => i && assert.ok(Math.abs(s.start - S[i - 1].start - S[i - 1].dur) < .7, s.id)); assert.equal(steps(d).length, 6); assert.ok(steps(d).every((s, i, a) => !i || s.t > a[i - 1].t)); assert.ok(d.duration >= S.at(-1).start + S.at(-1).dur - .01);
});
test('tous les modèles de scène tiennent dans tous les formats', () => {
  const items = [{ title: 'Avant', text: 'Trois outils séparés', value: '12', label: 'outils', items: ['Lent', 'Cher'] }, { title: 'Après', text: 'Un seul endroit pour toute l’équipe', value: '1', label: 'outil', items: ['Rapide', 'Simple'] }];
  for (const [width, height] of [[1920, 1080], [1080, 1920], [1080, 1080]]) for (const layout of Object.keys(LAYOUTS)) { const d = newDoc({ width, height }), w = []; for (const x of expand(d, { op: 'scene', layout, title: 'Une phrase assez longue pour devoir passer à la ligne', text: 'Un complément', value: '48 %', items, data: [{ label: 'A', value: 3 }, { label: 'B', value: 5 }] })) applyOp(d, x, w); assert.deepEqual(w, [], layout); assert.equal(d.layers.filter(l => l.type === 'group' && !l.parent).length, 1, layout); for (const l of d.layers) if (l.type === 'text' && l.w) assert.ok(l.w <= width, `${layout} ${width}x${height} ${l.id}`); }
});
test('supprimer, déplacer et copier une scène garde le film continu', () => {
  const tight = d => { const S = scenes(d); return S.every((s, i) => !i || Math.abs(s.start - S[i - 1].start - S[i - 1].dur) < .7); }; let [d] = deck(); const ids = scenes(d).map(s => s.id), run = ops => ops.forEach(o => applyOp(d, o));
  run(ripple(d, ids[1])); assert.equal(scenes(d).length, 5); assert.ok(tight(d)); run(arrange(d, [ids[0], ids[3], ids[2], ids[4], ids[5]])); assert.deepEqual(scenes(d).map(s => s.id).slice(0, 3), [ids[0], ids[3], ids[2]]); assert.ok(tight(d)); const c = cloneScene(d, ids[0]), lens = { [ids[0]]: 2, [c.id]: 2 }; run(c.ops); run(arrange(d, [ids[0], c.id, ...scenes(d).map(s => s.id).filter(i => i !== ids[0] && i !== c.id)], lens)); assert.equal(scenes(d).length, 6); assert.ok(tight(d));
});
test('la charte s’applique aux scènes, aux modèles et reste lisible', () => {
  const [d] = deck({}, BRAND); assert.ok(d.layers.some(l => [l.fill, l.stroke, l.accentFill].includes('#0a5c36'))); assert.ok(d.layers.filter(l => l.type === 'text').some(l => l.font === 'Archivo'));
  for (const t of TEMPLATES) { const e = t.make(null); const p = newDoc(e); for (const o of brandOps(p, BRAND)) applyOp(p, o); assert.deepEqual(p.palette, BRAND.colors, t.id); for (const l of p.layers) if (l.type === 'text' && !l.parent && /^#[0-9a-f]{6}$/i.test(l.fill) && typeof p.background === 'string' && !l.box) assert.ok(contrast(l.fill, p.background) >= 1.6, `${t.id} ${l.id}`); }
});
test('les thèmes sont lisibles', () => { for (const [k, t] of Object.entries(THEMES)) assert.ok(contrast(t.ink, t.bg) > 4.5, k); assert.ok(textWidth('Bonjour', 'Figtree', 100) > 200); });
// ---------- IA locale ----------
test('les réponses d’un petit modèle sont comprises au fil de leur arrivée', () => {
  const ops = [], acts = [], r = new Reader({ op: o => ops.push(o), action: a => acts.push(a) }), s = '<think>hmm {"ops":[{}]}</think>```json\n{"action":"change la \\"couleur\\"","ops":[{"op":"update","id":"a","set":{"text":"} ] {"}},{"op":"remove","id":"b"}],"reply":"C\'est fait."}```';
  for (const c of s) r.push(c); assert.deepEqual(acts, ['change la "couleur"']); assert.equal(ops.length, 2); assert.equal(ops[0].set.text, '} ] {'); assert.equal(r.reply, "C'est fait.");
  assert.deepEqual(normalize({ op: 'update', id: 'a', fill: '#fff' }), { op: 'update', id: 'a', set: { fill: '#fff' } }); assert.deepEqual(normalize({ op: 'add', type: 'text', id: 'x', text: 'Oui' }).layer, { type: 'text', text: 'Oui', id: 'x' }); assert.equal(normalize('rien'), null);
  assert.deepEqual(numbers('1 250 clients, 3,5 % et 48 %'), [1250, 3.5, 48]); assert.equal(joined('1 250 clients, 12 000 000 € en 2024 250 fois, 3 scènes'), '1250 clients, 12000000 € en 2024 250 fois, 3 scènes');
});
test('un chiffre tronqué par un petit modèle est réparé', () => {
  const [d] = [newDoc()], spec = { op: 'scene', layout: 'numbers', title: 'Bilan', items: [{ value: '250', label: 'clients' }, { value: '92 %', label: 'de satisfaction' }] }; for (const x of expand(d, spec)) applyOp(d, x);
  const ia = new Local({ doc: d }), t = 'Bilan en trois scènes : 1 250 clients, 92 % de satisfaction'; assert.equal(ia.gaps(t, [spec.made, 'x', 'y']).length, 1); ia.mend(t, [spec.made]).forEach(o => applyOp(d, o)); assert.deepEqual(d.layers.filter(l => l.type === 'counter').map(l => l.to), [1250, 92]); assert.equal(ia.gaps(t, [spec.made, 'x', 'y']).length, 0);
  const f = newDoc(); for (const x of expand(f, { op: 'scene', layout: 'numbers', title: 'x', items: [{ value: '1250 clients' }, { value: '2,1 M€ CA 2024' }, { value: '92% satisfaction' }] })) applyOp(f, x); assert.deepEqual(f.layers.filter(l => l.type === 'counter').map(l => [l.to, l.suffix.trim()]), [[1250, ''], [2.1, 'M€'], [92, '%']]); assert.ok(f.layers.some(l => l.text === 'CA 2024'));
  const e = newDoc(); for (const x of expand(e, { op: 'scene', layout: 'number', title: 'x', value: '1,250' })) applyOp(e, x); assert.equal(e.layers.find(l => l.type === 'counter').to, 1250);
});
test('une IA locale compatible OpenAI pilote le projet', async () => {
  const seen = [], srv = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d).on('end', () => { if (q.url === '/v1/models') return s.end(JSON.stringify({ data: [{ id: 'petit-modele' }, { id: 'text-embedding' }] })); if (q.url !== '/v1/chat/completions') { s.statusCode = 404; return s.end('{}'); } const j = JSON.parse(b); seen.push([q.headers.authorization, j]); if (j.response_format && seen.length < 3) { s.statusCode = 400; return s.end('{"error":{"message":"response_format"}}'); } const a = JSON.stringify({ action: 'colore le titre', ops: [{ op: 'update', id: 'titre', fill: '#0a5c36' }], reply: 'Le titre est vert.' }); for (const p of a.match(/.{1,9}/gs)) s.write(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`); s.end('data: [DONE]\n\n'); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const d = newDoc(); applyOp(d, { op: 'add', layer: { type: 'text', id: 'titre', text: 'Bonjour' } }); const app = { doc: d, brand: null, view: { selection: [], time: 0 }, clients: new Set(), agents: { turn: 1 }, settings: { localUrl: `http://127.0.0.1:${srv.address().port}/v1`, localKey: 'cle' }, goal: {}, setGoal(p) { Object.assign(this.goal, p); }, emit() { }, apply(ops) { const w = []; ops.forEach(o => applyOp(d, o, w)); return w; } };
    app.settings.models = { local: 'perso|petit-modele' }; const ia = new Local(app); let said = '', err; await ia.run('mets le titre en vert', false, { text: t => said += t, done: e => err = e });
    assert.equal(err, null); assert.equal(said, 'Le titre est vert.'); assert.equal(d.layers[0].fill, '#0a5c36'); assert.equal(app.goal.action, 'colore le titre'); assert.equal(seen.length, 3); assert.equal(seen[2][0], 'Bearer cle'); assert.equal(ia.report().servers.find(s => s.key === 'perso').models.length, 1);
  } finally { srv.close(); }
});

// ---------- films ----------
const FILM = [{ op: 'cast', cast: [{ name: 'Léa', age: 'child', gender: 'girl', skin: 'dark', topColor: 'jaune' }, { name: 'Milo', kind: 'fox', legs: 4 }] }, { op: 'music', mood: 'gentle' },
  { op: 'shot', place: 'forest', title: 'Le renard perdu' },
  { op: 'shot', place: 'Forêt', cast: [{ who: 'Milo', at: 'right', do: 'sit' }], beats: [{ who: 'Léa', do: 'enter' }, { who: 'Léa', say: 'Bonjour petit renard !', mood: 'surprised' }, { who: 'Milo', say: 'Je suis perdu.' }] },
  { op: 'shot', place: 'kitchen', time: 'night', beats: [{ who: 'narrator', say: 'Et ce fut la fin.' }, { who: 'Papi', do: 'wave' }] }];
const shoot = (ops, doc = newDoc()) => { const w = []; for (const op of ops) { for (const o of expand(doc, op)) applyOp(doc, o, w); if (op.notes) w.push(...op.notes); } return { doc, w }; };
test('un film : distribution, plans bout à bout, voix et sous-titres', () => {
  const { doc, w } = shoot(FILM), s = scenes(doc); assert.deepEqual(w, []); assert.equal(doc.kind, 'film'); assert.equal(s.length, 3); assert.deepEqual(doc.cast.map(c => c.name), ['Léa', 'Milo', 'Papi']); assert.equal(doc.cast[0].look.gender, 'f'); assert.match(doc.cast[0].look.skin, /^#/);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].start - s[i - 1].start - s[i - 1].dur) < .02); assert.ok(Math.abs(doc.duration - s[2].start - s[2].dur) < .02); assert.equal(getLayer(doc, 'musique').dur, doc.duration); assert.equal(steps(doc).length, 1);
  const v = doc.layers.filter(l => l.who); assert.deepEqual(v.map(l => l.who), ['lea', 'milo', 'narrator']); assert.ok(doc.layers.some(l => l.sub && l.text === 'Je suis perdu.')); assert.equal(unspoken(doc).length, 3);
});
test('une retouche à la main survit quand les vraies voix arrivent', () => {
  const { doc } = shoot(FILM), id = scenes(doc)[1].id, was = scenes(doc)[2].start; applyOp(doc, { op: 'update', id: id + '-p-milo', set: { x: 123 } }); applyOp(doc, { op: 'add', layer: { id: 'soleil', type: 'ellipse', parent: id } });
  shoot([{ op: 'voiced', id, lines: [{ i: 1, text: 'Bonjour petit renard !', voice: { asset: 'son-bruit-pop', dur: 6, env: '0559' } }] }], doc); assert.equal(getLayer(doc, id + '-p-milo').x, 123); assert.ok(getLayer(doc, 'soleil')); assert.equal(getLayer(doc, id + '-v2').env, '0559'); assert.ok(scenes(doc)[2].start > was + 2); assert.equal(unspoken(doc).length, 2);
  shoot([{ op: 'shot', replace: id, time: 'night' }], doc); assert.equal(getLayer(doc, id + '-v2').env, '0559'); shoot([{ op: 'beat', id, index: 1, say: 'Salut !' }], doc); assert.equal(getLayer(doc, id + '-v2').env, undefined); assert.equal(scenes(doc).length, 3);
});
test('ce qui est inconnu dans un film est signalé sans rien casser', () => { const { doc, w } = shoot([{ op: 'shot', place: 'volcano', beats: [{ who: 'Bob', do: 'levitate', say: 'Oh !' }], props: ['chaise', 'zorglub'] }]); assert.equal(w.length, 3); assert.equal(scenes(doc)[0].shot.set, 'studio'); assert.equal(scenes(doc)[0].shot.props.length, 1); });
test('changer le format refait les plans', () => { const { doc } = shoot(FILM); shoot([{ op: 'doc', set: { width: 1080, height: 1920 }, refit: true }], doc); assert.equal(scenes(doc)[1].x, 540); assert.equal(getLayer(doc, scenes(doc)[1].id + '-decor-sky').w, 1080); });
test('chaque plan se dessine à tout instant', () => { const { doc } = shoot(FILM); doc.layers = doc.layers.filter(l => l.type !== 'text'); for (let t = 0; t < doc.duration; t += 1.3) renderFrame(new SvgG(), doc, t, { icons: {}, boxes: {}, measure: () => 10 }); });
test('les sons fabriqués sont des WAV corrects', () => { for (const n of ['son-ambiance-rain', 'son-bruit-knock', 'son-musique-funny']) { const b = sound(n); assert.equal(b.toString('latin1', 0, 4), 'RIFF'); let top = 0; for (let i = 44; i < b.length; i += 2) top = Math.max(top, Math.abs(b.readInt16LE(i))); assert.ok(top > 3000 && top <= 32767); } assert.equal(sound('son-bruit-inconnu'), null); });
test('une demande de film est reconnue', () => { for (const t of ['Fais un film d’animation sur un renard', 'raconte l’histoire d’un robot', 'make a cartoon about a dog']) assert.ok(filmAsk(t), t); for (const t of ['rends ce film plus court', 'anime le titre', 'crée une présentation sur l’histoire de l’art']) assert.ok(!filmAsk(t), t); });
