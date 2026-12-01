import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import vm from 'node:vm';

const read = path => readFileSync(path, 'utf8');
const scope = { module: { exports: {} } };
vm.runInNewContext(read('public/quiz-domain.js'), scope);
const domain = scope.module.exports;
const plain = value => JSON.parse(JSON.stringify(value));
const hash = value => createHash('sha256').update(value).digest('hex');
const complete = (collection = 'esencial') => ({
  ...domain.selectCollection(domain.blank(), collection),
  ...(collection === 'custom' ? { intent: 'design_build', design: 'none' } : {}),
  land: 'owned', municipality: 'Medellín', department: 'Antioquia',
  topography: 'flat', levels: collection === 'esencial' ? 1 : 2,
  configuration: 'with_study', style: 'contemporary', materials: ['wood', 'stone'],
});
const syntheticContact = { name: 'Prueba Sintetica', email: 'prueba@example.com', whatsapp: '+57 300 000 0000', municipality: 'Medellín', department: 'Antioquia', authorization: true };

test('only the quiz, commercial contact links, and legal footer links alter the approved page', () => {
  const body = read('src/approved/home.html').replace(/\r\n/g, '\n');
  const outside = body.slice(0, body.indexOf('<section id="empieza"')) + body.slice(body.indexOf('<section id="preguntas"'));
  const withoutWhatsApp = outside.replace(/href="https:\/\/wa\.me\/573128408821\?text=[^"]+"/g, 'href="/contacto/"');
  const withoutLegalLinks = withoutWhatsApp.replace([
    '        <a href="/privacidad/">Política de privacidad</a>',
    '        <a href="/terminos-y-condiciones/">Términos y condiciones</a>',
    '        <a href="/eliminacion-de-datos/">Eliminación de datos</a>',
    ''
  ].join('\n'), '');
  assert.equal(hash(withoutLegalLinks), 'f3cb639eb7ccef563479869f4d02624607da163af9a7dc472c74423fc38607dd');
  const cards = body.slice(body.indexOf('id="quiz-application"'), body.indexOf('<form id="quiz-questions"'));
  assert.equal(hash(cards), '346f1be98ba63e892bb2a30e906d434311e8ce41e4b20db7144dcb448dbe36e1');
});

test('collection entry has four equal actions and no preselected or hidden default category', () => {
  assert.equal(domain.blank().collection, '');
  assert.equal(domain.questionsFor(domain.blank()).length, 0);
  assert.throws(() => domain.brief(domain.blank()), /Incomplete quiz/);
  for (const id of ['', 'invalid', '__proto__']) assert.throws(() => domain.selectCollection(domain.blank(), id), /Unknown collection/);
  const html = read('dist/index.html');
  const start = html.slice(html.indexOf('class="quiz-collection-start"'), html.indexOf('<form id="quiz-questions"'));
  const cards = [...start.matchAll(/<a class="quiz-collection"[^]*?<\/a>/g)].map(([card]) => card);
  assert.equal(cards.length, 4);
  assert.equal((start.match(/data-collection-choice=/g) || []).length, 4);
  const copy = [
    ['esencial', 'ESENCIAL', '2 habitaciones', 'Precio desde', '$275.000.000*'],
    ['superior', 'SUPERIOR', '3 habitaciones', 'Precio desde', '$545.000.000*'],
    ['insignia', 'INSIGNIA', '4 habitaciones', 'Precio desde', '$1.150.000.000*'],
    ['a-tu-medida', 'A TU MEDIDA', 'Diseño personalizado', 'Inversión', 'Por estimar'],
  ];
  for (const [index, [slug, name, type, label, value]] of copy.entries()) {
    const card = cards[index];
    assert.ok(card.includes(`href="?coleccion=${slug}#empieza"`));
    assert.ok(card.includes(`<div class="collection-investment" id="collection-${slug}-price"><span>${label}</span><p>${value}</p></div>`));
    const typeStart = card.indexOf(`class="collection-type">${type}</span>`);
    const nameStart = card.indexOf(`<h3 id="collection-${slug}-title">${name}</h3>`);
    const imageStart = card.indexOf('<img ');
    assert.ok(typeStart >= 0 && typeStart < nameStart && nameStart < imageStart && imageStart < card.indexOf('class="collection-investment"'));
    assert.doesNotMatch(card, /<button\b|aria-pressed=|<a\b[^]*<a\b/);
  }
  for (const [id, config] of Object.entries(domain.collections)) {
    assert.ok(start.includes(`data-collection-choice="${id}"`));
    if (config.areaRange) assert.doesNotMatch(start, new RegExp(`${config.areaRange[0]}–${config.areaRange[1]} m²`));
  }
  assert.doesNotMatch(start, /En preparación|Referencia orientativa/);
  assert.match(html, /<p>Elige una colección o empieza a tu medida\.<\/p>/);
  assert.match(start, /class="quiz-collection-note">\*Precios orientativos para viviendas terminadas con acabados medios\. El valor definitivo dependerá del diseño, las especificaciones y las condiciones particulares del terreno\.<\/p>/);
  assert.match(start, /modulith-a-tu-medida-final\.webp/);
  assert.doesNotMatch(start, /quiz-concept-render|quiz-concept-plan|Recomendado|precio garantizado/i);
  assert.doesNotMatch(start.replace(/<[^>]*>/g, ''), /Contemporánea|Signature/i);
});

test('all four flows keep useful questions, replace timing with declared topography and preserve references', () => {
  for (const collection of Object.keys(domain.collections)) {
    const answers = complete(collection);
    const flow = domain.questionsFor(answers);
    const keys = collection === 'custom'
      ? ['intent', 'land', 'location', 'design', 'topography', 'program', 'style', 'materials']
      : ['land', 'location', 'topography', 'program', 'style', 'materials'];
    assert.deepEqual(plain(flow.map(q => q.key)), keys);
    for (let index = 0; index < flow.length; index++) assert.equal(domain.validateStep(index, answers), '', `${collection}/${index}`);
    const program = flow.find(question => question.key === 'program');
    if (collection === 'esencial') assert.equal(program.groups.some(group => group.key === 'levels'), false);
    if (['contemporanea', 'signature'].includes(collection)) assert.deepEqual(plain(program.groups.find(group => group.key === 'levels').options.map(o => o[0])), [1, 2]);
    if (collection === 'custom') assert.equal(program.custom, true);
  }
  assert.equal(hash(JSON.stringify(domain.questions.slice(6))), '1e39524c0311e9ae8e400137d9645a622567da7f846651d033192e41eb7a7e00');
  for (const value of ['flat', 'rolling', 'mountainous', 'steep', 'unknown']) {
    const a = complete(); a.topography = value;
    assert.deepEqual(plain(domain.brief(a).topography), { shape: value, source: 'user_declared', verified: false });
  }
});

for (const [collection, slots] of [['esencial', 2], ['contemporanea', 3], ['signature', 4]]) {
  test(`${collection}: study replaces a bedroom and its private bathroom, never the social bathroom`, () => {
    for (const levels of domain.collections[collection].levels) for (const configuration of ['all_bedrooms', 'with_study']) {
      const a = { ...complete(collection), configuration, levels };
      const project = domain.brief(a);
      const withStudy = configuration === 'with_study';
      assert.equal(project.program.bedrooms, slots - Number(withStudy));
      assert.equal(project.program.study, withStudy);
      assert.equal(project.program.bathrooms.private, project.program.bedrooms);
      assert.equal(project.program.bathrooms.social, 1);
      assert.equal(project.program.bedrooms + Number(project.program.study), slots);
      assert.equal(project.program.levels, levels);
      assert.equal(project.program.parking.requested_count, null);
      assert.equal(domain.validateBrief(project), '');
      assert.deepEqual(plain(domain.result(a).project), plain(project));
    }
    const a = complete(collection); a.levels = 3;
    assert.notEqual(domain.validateProgram(a), '');
    assert.throws(() => domain.brief(a), /Incomplete quiz/);
  });
}

test('Insignia retains double height, entertainment and terrace without inventing their areas or included costs', () => {
  const project = domain.brief(complete('signature'));
  assert.equal(project.program.double_height_social, true);
  assert.deepEqual(plain(project.program.shared_spaces), ['double_height_social', 'large_kitchen', 'laundry', 'entertainment']);
  assert.deepEqual(plain(project.program.exterior_spaces), [{ kind: 'terrace', source: 'collection_program', covered: null, area_m2: null, included_in_investment_reference: null }]);
  assert.equal(project.area.habitable_covered_m2, null);
  assert.deepEqual(plain(project.area.reference_range_m2), [220, 300]);
});

test('custom program stays independent; unknown quantities are null, not invented collection defaults', () => {
  const a = complete('custom');
  let project = domain.brief(a);
  assert.equal(project.program.levels, null);
  assert.equal(project.program.bedrooms, null);
  assert.equal(project.program.study, null);
  assert.deepEqual(plain(project.program.bathrooms), { private: null, social: null });
  assert.deepEqual(plain(project.program.shared_spaces), []);
  assert.equal(project.investment.public_collection_reference, null);
  assert.equal(project.area.reference_range_m2, null);
  a.custom = { ...a.custom, levels: 3, bedrooms: 4, study: true, privateBathrooms: 2, socialBathrooms: 2, parking: 3, areaM2: 215.5, socialHeight: 'double', kitchen: 'open_island', entertainment: true, exterior: 'both', otherSpaces: 'Biblioteca' };
  project = domain.brief(a);
  assert.equal(project.program.levels, 3);
  assert.equal(project.program.bedrooms, 4);
  assert.equal(project.program.study, true);
  assert.equal(project.program.bathrooms.private, 2);
  assert.equal(project.program.bathrooms.social, 2);
  assert.equal(project.program.parking.requested_count, 3);
  assert.equal(project.program.other_requested_spaces, 'Biblioteca');
  assert.equal(project.area.habitable_covered_m2, null);
  assert.equal(project.area.source, 'pending_estimation');
  assert.equal(project.program.social_height, 'double');
  assert.equal(project.program.double_height_social, true);
  assert.equal(project.program.kitchen_layout, 'open_island');
  assert.equal(project.program.entertainment, true);
  assert.deepEqual(plain(project.program.exterior_spaces.map(space => space.kind)), ['terrace', 'deck']);
  assert.equal(project.program.parking.area_m2, null);
  assert.equal(project.investment.status, 'not_estimated');
  a.custom.privateBathrooms = 5;
  assert.equal(domain.validateProgram(a), '');
  assert.equal(domain.brief(a).program.bathrooms.private, 5);
  assert.equal(domain.validateBrief(domain.brief(a)), '');
  for (const [key, value] of [['levels', 0], ['bedrooms', -1], ['privateBathrooms', 1.5], ['socialBathrooms', -1], ['parking', NaN], ['levels', 5], ['bedrooms', 11], ['privateBathrooms', 13], ['socialBathrooms', 7], ['parking', 9]]) {
    const bad = complete('custom'); bad.custom[key] = value;
    assert.notEqual(domain.validateProgram(bad), '', key);
  }
});

test('changing collection clears custom-only answers and incompatible program values', () => {
  const original = complete('custom');
  const snapshot = JSON.stringify(original);
  const changed = domain.selectCollection(original, 'esencial');
  assert.equal(JSON.stringify(original), snapshot);
  assert.equal(changed.intent, '');
  assert.equal(changed.design, '');
  assert.equal(changed.municipality, original.municipality);
  assert.equal(changed.topography, original.topography);
  assert.equal(changed.style, original.style);
  assert.deepEqual(plain(changed.materials), plain(original.materials));
  assert.equal(changed.configuration, '');
  assert.equal(changed.levels, 1);
  const project = domain.brief({ ...changed, configuration: 'with_study', intent: original.intent, design: original.design });
  assert.equal(project.project_type, 'adaptable_predesigned');
  assert.equal(project.intent, null);
  assert.equal(project.design, null);
  assert.deepEqual(plain(domain.selectCollection(original, 'custom')), plain(original));
  const custom = domain.selectCollection(changed, 'custom');
  assert.equal(custom.custom.bedrooms, null);
  assert.equal(custom.custom.levels, null);
  assert.equal(custom.intent, '');
  assert.equal(custom.design, '');
  assert.match(domain.validateStep(0, custom), /Selecciona/);
});

test('brief consistency rejects contradictory bathrooms, room counts, social bathroom removal and area/cost assumptions', () => {
  const mutate = callback => { const project = plain(domain.brief(complete('signature'))); callback(project); assert.notEqual(domain.validateBrief(project), ''); };
  mutate(p => { p.collection_name = 'Modulith Superior'; });
  mutate(p => { p.project_type = 'custom_design'; });
  mutate(p => { p.intent = 'design_build'; });
  mutate(p => { p.design = 'none'; });
  mutate(p => { p.program.bathrooms.private = 4; });
  mutate(p => { p.program.bedrooms = 4; });
  mutate(p => { p.program.study = false; });
  mutate(p => { p.program.bathrooms.social = 0; });
  mutate(p => { p.program.double_height_social = false; });
  mutate(p => { p.program.social_height = 'normal'; });
  mutate(p => { p.program.entertainment = false; });
  mutate(p => { p.program.kitchen_layout = 'open_island'; });
  mutate(p => { p.program.shared_spaces.push('garage'); });
  mutate(p => { p.program.exterior_spaces = []; });
  mutate(p => { p.area.habitable_covered_m2 = 250; });
  mutate(p => { p.area.excluded_components = []; });
  mutate(p => { p.program.parking.included_in_investment_reference = true; });
  mutate(p => { p.topography.verified = true; });
  mutate(p => { p.investment.status = 'calculated'; });
  assert.notEqual(domain.validateBrief(null), '');
  assert.notEqual(domain.validateBrief({ collection: 'custom', schema_version: 'modulith-house-brief-v2' }), '');
});

test('all four pending deliverables point at the same project without fake assets or a computed budget', () => {
  for (const collection of Object.keys(domain.collections)) {
    const a = complete(collection);
    const before = JSON.stringify(a);
    const result = domain.result(a);
    assert.equal(result.project.collection_name, domain.collections[collection].name);
    assert.equal(result.proposal.title, 'Así imaginamos tu proyecto.');
    assert.equal(result.proposal.summary, undefined);
    assert.equal(result.profile.some(([title]) => title === 'Tu idea'), collection === 'custom');
    assert.equal(result.profile.some(([title]) => title === 'Diseño actual'), collection === 'custom');
    assert.equal(JSON.stringify(a), before);
    assert.equal(result.deliverables.length, 4);
    assert.deepEqual(plain(result.deliverables.map(item => item.kind)), plain(result.project.requested_assets));
    for (const item of result.deliverables) {
      assert.equal(item.status, 'not_generated');
      assert.equal(item.collection, result.project.collection);
      assert.equal(item.project_schema_version, result.project.schema_version);
      assert.equal(item.url, undefined);
    }
    assert.equal(result.project.investment.status, 'not_estimated');
    assert.match(result.context, new RegExp(domain.collections[collection].name));
    assert.equal(result.project.timing, null);
  }
  const html = read('dist/index.html');
  const result = html.slice(html.indexOf('data-quiz-pane="result"'), html.indexOf('<form id="quiz-contact"'));
  assert.equal((result.match(/data-concept-slot=/g) || []).length, 4);
  assert.doesNotMatch(result, /<img|<canvas|\.webp/);
  assert.doesNotMatch(result, /Tu primera dirección|quiz-concept-summary|Pendiente de (generar|estimar|entrega)/);
  assert.match(result, /Revisaremos tus respuestas y te contactaremos para conversar sobre estas opciones y los próximos pasos de tu casa\./);
});

test('optional timing reaches the canonical brief only when supplied; the six required contact fields remain', () => {
  const a = complete();
  assert.deepEqual(plain(domain.validateContact(syntheticContact)), {});
  assert.deepEqual(plain(domain.validateContact({ ...syntheticContact, timing: '' })), {});
  assert.ok(domain.validateContact({ ...syntheticContact, timing: 'invalid' }).timing);
  const request = domain.proposalRequest(a, { ...syntheticContact, timing: '3_6' }, { consentVersion: null }, 'synthetic-only');
  assert.equal(request.schema_version, 'modulith-proposal-request-v2');
  assert.equal(request.brief.timing, '3_6');
  assert.equal(a.timing, '');
  assert.equal(domain.proposalRequest(a, syntheticContact, { consentVersion: null }, 'synthetic-only').brief.timing, null);
  assert.equal(request.brief.location.source, 'contact_confirmed');
  assert.equal(request.contact.whatsapp, '+573000000000');
  const html = read('dist/index.html');
  const timing = html.match(/<select[^>]*id="quiz-timing"[^>]*>/)[0];
  assert.doesNotMatch(timing, /required/);
  assert.match(html, /¿Cuándo te gustaría empezar\? \(opcional\)/);
});

test('public ranges are working assumptions; internal unit rate and server config never enter dist', () => {
  const expected = { esencial: [280000000, 400000000], contemporanea: [400000000, 880000000], signature: [880000000, 1200000000] };
  for (const [collection, range] of Object.entries(expected)) {
    const reference = domain.brief(complete(collection)).investment.public_collection_reference;
    assert.deepEqual([reference.min, reference.max], range);
    assert.equal(reference.status, 'pending_commercial_validation');
  }
  assert.match(read('src/server/estimation-reference.ts'), /baseRate: 4_000_000/);
  for (const file of readdirSync('dist', { recursive: true })) {
    const path = join('dist', file);
    if (!statSync(path).isFile() || !/\.(js|html|json|map|txt)$/.test(file)) continue;
    assert.doesNotMatch(read(path), /(?<![\d])(?:4_000_000|4000000|4\.000\.000|4,000,000)(?![\d])|internalCostReference|baseRate|estimation-reference/, file);
  }
  for (const path of ['public/quiz.js', 'public/quiz-domain.js', 'public/quiz-transport.js']) assert.doesNotMatch(read(path), /XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|script\.google(?:usercontent)?\.com/);
});
