import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, applyOp, sample, mix, fmtNumber } from '../public/js/core.js';
import { parse } from '../public/js/commands.js';
import { cmdEscape } from '../server/agents.js';
import { TEMPLATES } from '../server/templates.js';

const doc = () => TEMPLATES[0].make();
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
