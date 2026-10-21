import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import sharp from 'sharp';

const read = file => readFileSync(file, 'utf8');
const scope = { module: { exports: {} } };
vm.runInNewContext(read('public/quiz-domain.js'), scope);
const domain = scope.module.exports;
const complete = () => ({ ...domain.selectCollection(domain.blank(), 'custom'), intent: 'explore', land: 'searching', locationUnknown: true, design: 'none', topography: 'unknown', style: 'unsure', materials: ['unsure'] });

test('custom counters preserve null until interaction, clamp at every explicit bound and never mutate answers', () => {
  for (const [key, { min, max }] of Object.entries(domain.customLimits)) {
    const initial = complete();
    const before = JSON.stringify(initial);
    let current = domain.adjustCustomCount(initial, key, 1);
    assert.equal(JSON.stringify(initial), before);
    assert.equal(current.custom[key], Math.max(min, 1));
    for (let i = 0; i < max + 3; i++) current = domain.adjustCustomCount(current, key, 1);
    assert.equal(current.custom[key], max);
    for (let i = 0; i < max + 3; i++) current = domain.adjustCustomCount(current, key, -1);
    assert.equal(current.custom[key], min);
    assert.equal(domain.validateBrief(domain.brief(current)), '');
  }
  assert.throws(() => domain.adjustCustomCount(domain.blank(), 'levels', 1));
  assert.throws(() => domain.adjustCustomCount(complete(), 'areaM2', 1));
  assert.throws(() => domain.adjustCustomCount(complete(), 'bedrooms', 0));
});

test('custom preferences and independent bathrooms survive result, request and re-entry without leaking into collections', () => {
  const a = complete();
  Object.assign(a.custom, { levels: 2, bedrooms: 2, privateBathrooms: 4, socialBathrooms: 0, parking: 0, socialHeight: 'normal', kitchen: 'independent', entertainment: false, study: true, exterior: 'deck', otherSpaces: 'Taller' });
  const snapshot = JSON.stringify(a);
  const result = domain.result(a);
  const project = result.project;
  assert.equal(project.program.bathrooms.private, 4);
  assert.equal(project.program.study, true);
  assert.equal(project.program.double_height_social, false);
  assert.equal(project.program.entertainment, false);
  assert.equal(project.program.kitchen_layout, 'independent');
  assert.equal(project.area.habitable_covered_m2, null);
  assert.equal(project.area.source, 'pending_estimation');
  assert.equal(project.investment.public_collection_reference, null);
  assert.ok(result.profile.some(([key, value]) => key === 'Centro de entretenimiento' && value === 'No'));
  assert.ok(result.profile.some(([key, value]) => key === 'Área habitable cubierta' && value === 'Pendiente de estimación'));
  for (let step = 7; step >= 0; step--) assert.equal(domain.validateStep(step, a), '');
  assert.equal(JSON.stringify(domain.selectCollection(a, 'custom')), snapshot);
  assert.equal(JSON.stringify(a), snapshot);
  const contact = { name: 'Prueba', email: 'prueba@example.com', whatsapp: '+573000000000', municipality: 'Medellín', department: 'Antioquia', authorization: true };
  const request = domain.proposalRequest(a, contact, { consentVersion: null }, 'synthetic');
  assert.deepEqual(JSON.parse(JSON.stringify(request.brief.program)), JSON.parse(JSON.stringify(project.program)));
  const changed = domain.selectCollection(a, 'signature');
  changed.configuration = 'with_study'; changed.levels = 1;
  const signature = domain.brief(changed);
  assert.equal(signature.program.bedrooms, 4);
  assert.equal(signature.program.bathrooms.private, 4);
  assert.equal(signature.program.double_height_social, true);
  assert.equal(signature.program.entertainment, true);
  assert.equal(signature.program.kitchen_layout, null);
  assert.equal(domain.selectCollection(changed, 'custom').custom.kitchen, null);
});

test('custom UI has five accessible counters, four preference groups and no visible area input', () => {
  const source = read('public/quiz.js');
  assert.match(source, /domain\.adjustCustomCount\(answers, key, direction\)/);
  assert.match(source, /output\.setAttribute\('aria-live', 'polite'\)/);
  assert.match(source, /decrease\.disabled = value === null \|\| value <= min/);
  assert.match(source, /increase\.disabled = value !== null && value >= max/);
  assert.doesNotMatch(source, /Área habitable cubierta \(m²\)|type: 'number'|custom-areaM2/);
  for (const key of ['socialHeight', 'kitchen', 'entertainment', 'study']) assert.ok(source.includes(`preferenceField('${key}'`));
});

test('topography uses five distinct local accessible SVG profiles with unchanged response keys', () => {
  const options = domain.questions.find(q => q.key === 'topography').options;
  assert.deepEqual(Array.from(options, o => o[0]), ['flat', 'rolling', 'mountainous', 'steep', 'unknown']);
  const svgSources = options.map(([, , ref]) => read(`public/assets/${ref.vector}.svg`));
  assert.equal(new Set(svgSources).size, 5);
  for (const svg of svgSources) {
    assert.match(svg, /viewBox="0 0 240 120"/);
    assert.match(svg, /<title/);
    assert.doesNotMatch(svg, /<script|<image|href=|\d+%/);
  }
  assert.match(read('public/quiz.css'), /quiz-option-topography .*min-height: 128px/);
});

test('three local responsive dollhouses decode correctly; custom card stays byte-identical', async () => {
  const html = read('src/approved/home.html');
  const configScope = { window: {} };
  vm.runInNewContext(read('public/quiz-config.js'), configScope);
  for (const id of ['esencial', 'contemporanea', 'signature']) {
    const asset = configScope.window.MODULITH_QUIZ_CONFIG.collectionVisuals[id];
    assert.ok(html.includes(`data-collection-visual="${id}"`));
    for (const [path, width] of [[asset.src, 1536], [asset.smallSrc, 768]]) {
      assert.match(path, /^\/assets\/[a-z0-9-]+\.webp$/);
      const metadata = await sharp(`public${path}`).metadata();
      assert.equal(metadata.width, width);
      assert.equal(metadata.format, 'webp');
    }
  }
  const before = execFileSync('git', ['show', '52bfee3:src/approved/home.html'], { encoding: 'utf8' });
  const card = text => text.match(/<article class="quiz-collection" aria-labelledby="collection-custom-title">[\s\S]*?<\/article>/)[0].replace(/\r\n/g, '\n');
  assert.equal(card(html), card(before));
});
