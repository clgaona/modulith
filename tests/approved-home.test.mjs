import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const read = file => readFileSync(join(process.cwd(), file), 'utf8');
const manifest = JSON.parse(read('src/approved/manifest.json'));
const hash = value => createHash('sha256').update(value).digest('hex');
const html = read('dist/index.html');
const sourceBody = read('src/approved/home.html');
const sandbox = { module: { exports: {} } };
vm.runInNewContext(read('public/quiz-domain.js'), sandbox);
const domain = sandbox.module.exports;
const plain = value => JSON.parse(JSON.stringify(value));
const configScope = { window: {} };
vm.runInNewContext(read('public/quiz-config.js'), configScope);
const config = configScope.window.MODULITH_QUIZ_CONFIG;
const transportScope = { module: { exports: {} }, URLSearchParams };
vm.runInNewContext(read('public/quiz-transport.js'), transportScope);

const answers = () => ({ ...domain.selectCollection(domain.blank(), 'contemporanea'), land: 'owned', municipality: 'Ciudad de prueba', department: 'Departamento de prueba', timing: '', topography: 'rolling', configuration: 'with_study', levels: 2, style: 'contemporary', materials: ['wood', 'stone'] });
const contact = () => ({ name: 'Prueba Sintetica', email: 'prueba@example.com', whatsapp: '+57 300 000 0000', municipality: 'Medellín', department: 'Antioquia', authorization: true });

test('Astro renders the approved body unchanged, without old homepage styles', () => {
  assert.equal(hash(sourceBody), manifest.bodySha256);
  assert.equal(html.match(/<body>([\s\S]*?)<\/body>/)[1].trim(), sourceBody.trim());
  assert.match(html, /data-hero="cinematic"/);
  assert.match(html, /<h1 id="hero-title">De una idea a una casa de verdad\.<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/modulith\.com\.co\/"/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(html, /href="\/_astro\/[^\"]+\.css|class="preview-bar"/);
});

test('all migrated scripts, styles and assets remain byte-identical in source and dist', () => {
  assert.equal(manifest.files.length, 86);
  for (const file of manifest.files) for (const folder of ['public', 'dist']) {
    const bytes = readFileSync(join(process.cwd(), folder, file.path));
    assert.equal(bytes.length, file.bytes, `${folder}/${file.path}: size`);
    assert.equal(hash(bytes), file.sha256, `${folder}/${file.path}: hash`);
  }
  assert.match(read('public/fonts/Instrument-Sans-LICENSE.txt'), /SIL OPEN FONT LICENSE/);
});

test('every approved section and final iteration is present', () => {
  for (const id of ['como-funciona', 'propuesta', 'comparacion', 'proceso', 'por-que-modulith', 'empieza', 'preguntas', 'conversemos', 'footer']) assert.ok(html.includes(`id="${id}"`), id);
  assert.equal((html.match(/data-process-step=/g) || []).length, 8);
  assert.equal((html.match(/<details class="faq-item"/g) || []).length, 12);
  assert.doesNotMatch(html, /process-ending|process-action|footer-legal|menu-toggle/);
  assert.match(html, /Explora tu primera idea/);
  assert.match(html, /href="#propuesta">Cómo funciona/);
  assert.match(html, /Medellín · Colombia/);
  for (const stage of ['brief', 'project', 'budget']) assert.ok(html.includes(`process-${stage}-v4.webp`));
});

test('official favicon preserves the authorized symbol and has 16/32 PNG fallbacks', () => {
  const original = read('public/assets/logo-modulith.svg');
  const favicon = read('public/favicon.svg');
  const paths = svg => [...svg.matchAll(/<path\b([^>]*)\/>/g)].map(match => match[1].trim());
  assert.deepEqual(paths(favicon), paths(original));
  assert.ok(paths(favicon).length > 0);
  assert.match(favicon, /viewBox="280 278 464 464"/);
  assert.doesNotMatch(favicon, /<text\b|Georgia|<image\b/);
  assert.match(html, /href="\/favicon\.svg\?v=modulith-m"/);
  for (const size of [16, 32]) {
    const png = readFileSync(`public/favicon-${size}.png`);
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
    assert.deepEqual(readFileSync(`dist/favicon-${size}.png`), png);
    assert.ok(html.includes(`href="/favicon-${size}.png?v=modulith-m"`));
  }
  assert.equal(read('dist/favicon.svg'), favicon);
});

test('final refinements preserve copy, disclosures in the quiz and protected sections', () => {
  const supporting = 'Del primer boceto a la entrega de tu casa, coordinamos el diseño, la ingeniería y la construcción.';
  assert.ok(html.includes(`<h2 class="hero-description">${supporting}</h2>`));
  assert.ok(read('public/app.js').includes(supporting));
  const start = html.slice(html.indexOf('class="quiz-collection-start"'), html.indexOf('<form id="quiz-questions"'));
  assert.doesNotMatch(start, /quiz-sample-notice|quiz-memory-note|Vista previa|Tus respuestas/);
  const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  assert.doesNotMatch(footer, /image-disclosure|footer-bottom|Imágenes arquitectónicas/);
  assert.match(html, /alt="Manos ajustando muros de madera de una maqueta física sobre una planta impresa/);
  assert.match(html, /id="quiz-consent"/);
  assert.match(html, /Las imágenes son conceptuales y no sustituyen un diseño arquitectónico desarrollado/);
  const protectedBlock = (a, b) => sourceBody.slice(sourceBody.indexOf(`<section id="${a}"`), sourceBody.indexOf(`<section id="${b}"`));
  assert.equal(hash(protectedBlock('como-funciona', 'empieza')), 'bda9eaa1f2d73c9ac200cdf2d3fda57070e7cf5bdf1fe6c63ecfa55b37ed57e2');
  assert.equal(hash(protectedBlock('preguntas', 'conversemos')), 'd26b1052b00d333f1442cc974f0561bbbf3a211bde4652eecc74e77c503b5306');
});

test('the adaptive quiz validates the six collection steps and produces the canonical project', () => {
  assert.equal(domain.questions.length, 8);
  assert.equal(domain.questions[4].key, 'topography');
  assert.equal(domain.questions[5].key, 'program');
  assert.equal(domain.questions[6].key, 'style');
  assert.equal(domain.questions[7].key, 'materials');
  const a = answers();
  assert.equal(domain.questionsFor(a).length, 6);
  for (let step = 0; step < 6; step++) assert.equal(domain.validateStep(step, a), '');
  const result = domain.result(a);
  assert.match(result.context, /Modulith Superior.*Contemporáneo.*Madera.*Piedra.*2 niveles.*2 habitaciones.*Con estudio/);
  assert.equal(result.steps.length, 3);
  const brief = domain.brief(a);
  assert.equal(brief.schema_version, 'modulith-house-brief-v2');
  assert.equal(brief.project_type, 'adaptable_predesigned');
  assert.equal(brief.intent, null);
  assert.equal(brief.design, null);
  assert.equal(brief.program.levels, 2);
  assert.equal(brief.collection_name, 'Modulith Superior');
  assert.equal(brief.program.bedrooms, 2);
  assert.equal(brief.program.study, true);
  assert.deepEqual(plain(brief.program.bathrooms), { private: 2, social: 1 });
  assert.deepEqual(plain(brief.requested_assets), ['concept_render', 'concept_plan', 'preliminary_investment', 'initial_route']);
  a.levels = null;
  assert.notEqual(domain.validateStep(3, a), '');
  assert.throws(() => domain.result(a), /Incomplete quiz/);
});

test('materials allow at most two; the undecided option is exclusive', () => {
  const two = domain.selectMaterial(['wood'], 'stone', true);
  assert.deepEqual(plain(two.values), ['wood', 'stone']);
  const third = domain.selectMaterial(two.values, 'concrete', true);
  assert.deepEqual(plain(third.values), ['wood', 'stone']);
  assert.match(third.error, /hasta dos/);
  assert.deepEqual(plain(domain.selectMaterial(two.values, 'unsure', true).values), ['unsure']);
  assert.deepEqual(plain(domain.selectMaterial(['unsure'], 'wood', true).values), ['wood']);
});

test('pre-lead shows no complete render, plan or route, and contact errors are validated', () => {
  const preLead = html.slice(html.indexOf('data-quiz-pane="result"'), html.indexOf('<form id="quiz-contact"'));
  assert.doesNotMatch(preLead, /<img|quiz-result-steps/);
  assert.match(preLead, /awaiting-lead/);
  assert.deepEqual(Object.keys(domain.validateContact({ name: '', email: 'bad', whatsapp: 'bad', authorization: false })).sort(), ['authorization', 'department', 'email', 'municipality', 'name', 'whatsapp']);
  assert.deepEqual(plain(domain.validateContact(contact())), {});
  assert.doesNotMatch(read('public/quiz.js'), /localStorage|sessionStorage|sendBeacon|gtag\(/);
});

test('all six contact fields are required and validation stays field-specific', () => {
  for (const key of ['name', 'email', 'whatsapp', 'municipality', 'department']) {
    assert.deepEqual(Object.keys(domain.validateContact({ ...contact(), [key]: '  ' })), [key]);
  }
  assert.ok(domain.validateContact({ ...contact(), authorization: 'true' }).authorization);
  assert.ok(domain.validateContact({ ...contact(), name: 'a'.repeat(81) }).name);
  assert.ok(domain.validateContact({ ...contact(), email: 'not-an-email' }).email);
  assert.ok(domain.validateContact({ ...contact(), email: 'a@b..com' }).email);
  for (const whatsapp of ['+57', '3000000000', '+57 300 000 000', '+57 300 000 00000', '+57 abc', '+0000000000', '+1234567890123456']) {
    assert.ok(domain.validateContact({ ...contact(), whatsapp }).whatsapp, whatsapp);
  }
  for (const whatsapp of ['+57 300 000 0000', '+57 (604) 000-0000', '+1 202 555 0100']) {
    assert.equal(domain.validateContact({ ...contact(), whatsapp }).whatsapp, undefined, whatsapp);
  }
  assert.ok(domain.validateContact({ ...contact(), municipality: '1234' }).municipality);
  assert.ok(domain.validateContact({ ...contact(), department: 'a'.repeat(81) }).department);
  for (const id of ['quiz-name', 'quiz-email', 'quiz-whatsapp', 'quiz-contact-city', 'quiz-contact-department', 'quiz-consent']) {
    const input = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))[0];
    assert.match(input, /\brequired\b/);
    assert.match(input, /aria-describedby="[^"]+-error"/);
    if (id === 'quiz-consent') assert.doesNotMatch(input, /\bchecked\b/);
  }
  assert.match(html, /id="quiz-whatsapp"[^>]*value="\+57 "/);
  assert.doesNotMatch(html, /id="quiz-contact-location"[^>]*\bhidden\b/);
});

test('the structured request uses the confirmed contact location without changing quiz answers', () => {
  const a = answers();
  const original = JSON.stringify(a);
  const request = domain.proposalRequest(a, contact(), config, 'synthetic-attempt');
  assert.deepEqual(plain(request.brief.location), { municipality: 'Medellín', department: 'Antioquia', source: 'contact_confirmed' });
  assert.equal(request.contact.whatsapp, '+573000000000');
  assert.equal(JSON.stringify(a), original);
  const payload = domain.payload(a, contact(), domain.result(a), config, 'synthetic-attempt');
  assert.equal(payload.municipality, 'Medellín');
  assert.equal(payload.department, 'Antioquia');
  assert.equal(domain.proposalRequest({ ...a, locationUnknown: true, municipality: '', department: '' }, contact(), config, 'synthetic-attempt').brief.location.department, 'Antioquia');
  assert.throws(() => domain.proposalRequest(a, { ...contact(), whatsapp: '' }, config, 'synthetic-attempt'), /Invalid contact/);
});

test('the consolidated policy preserves all sections, contact links and pending approvals', () => {
  const privacy = read('dist/privacidad/index.html');
  const policy = read('src/approved/privacy.md');
  const textOnly = value => value.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^#{1,6} /gm, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  // Fingerprint of the supplied document, ignoring only Markdown formatting.
  assert.equal(hash(textOnly(policy)), '2259481528758036b67856006404c7bdbdcb57bbcc061a26e4da81e139d1d25a');
  const headings = [...policy.matchAll(/^## (.+)$/gm)].map(match => match[1]);
  assert.equal(headings.length, 17);
  const renderedHeadings = [...privacy.matchAll(/<h2 id="([^"]+)"[^>]*>([^<]+)<\/h2>/g)];
  assert.deepEqual(renderedHeadings.map(match => match[2]), headings);
  for (const [index, heading] of headings.entries()) assert.ok(heading.startsWith(`${index + 1}. `));
  for (const heading of renderedHeadings) assert.ok(privacy.includes(`href="#${heading[1]}"`));
  assert.match(privacy, /Versión 1.0 — Para aprobación interna/);
  assert.match(privacy, /Fecha de entrada en vigor:<\/strong> Pendiente de aprobación/);
  assert.match(privacy, /Fecha de aprobación:<\/strong> pendiente/);
  assert.match(privacy, /La designación de esta área deberá confirmarse internamente/);
  assert.match(privacy, /Periodo operativo específico para leads no contratados:<\/strong> pendiente de aprobación e implementación/);
  assert.match(privacy, /después de definir y revisar los proveedores tecnológicos/);
  assert.match(privacy, /MODULITH S\.A\.S\./);
  assert.match(privacy, /900723127-4/);
  assert.doesNotMatch(privacy, /Constructora Veta/i);
  assert.equal((privacy.match(/href="mailto:constructora\.veta@gmail\.com"/g) || []).length, 2);
  assert.equal((privacy.match(/href="tel:\+573103964260"/g) || []).length, 2);
  assert.match(privacy, /href="https:\/\/modulith\.com\.co\/privacidad\/"/);
  assert.match(privacy, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(privacy, /<script\b|<iframe\b/);
  assert.match(privacy, /<ol>\s*<li>Recibir y gestionar solicitudes de información/);
  assert.match(privacy, /<li>Mantener la seguridad y el funcionamiento de los sistemas/);
});

test('the exact consent links to the full policy without activating capture', () => {
  const consent = html.match(/<span class="quiz-consent">([\s\S]*?)<\/span><\/span>/)[1];
  const text = consent.replace(/<[^>]+>/g, '').trim();
  assert.equal(text, 'Autorizo a MODULITH S.A.S. a tratar mis datos personales y las respuestas de este cuestionario para preparar mi propuesta conceptual, enviármela y contactarme sobre mi proyecto, conforme a la Política de Tratamiento de Datos Personales.');
  assert.match(consent, /<a href="\/privacidad\/" target="_blank" rel="noopener">Política de Tratamiento de Datos Personales<\/a>/);
  assert.match(consent, /aria-labelledby="quiz-consent-copy"/);
  assert.match(consent, /<label for="quiz-consent">[^<]+<\/label><a/);
  assert.doesNotMatch(consent, /\bchecked\b/);
  assert.match(html, /href="\/privacidad\/" target="_blank" rel="noopener"/);
  assert.match(read('public/app.js'), /if \(link\.getAttribute\('href'\) === '\/privacidad\/'\) return;/);
  assert.doesNotMatch(html + read('public/quiz.js'), /quiz-visual-status|quiz-preview-notice|Vista previa: usa datos ficticios|Todavía no hay activos personalizados generados/);
  const form = html.match(/<form id="quiz-contact"[^]*?<\/form>/)[0];
  assert.equal((form.match(/href="\/privacidad\/"/g) || []).length, 1);
  assert.match(form, /id="quiz-submit"[^>]+\bdisabled\b/);
  assert.match(form, /Volver a mi resumen/);
  assert.doesNotMatch(html, /Envío no disponible|Pendiente de generar|Pendiente de entrega/);
});

test('capture and all local success simulations are disabled without network or storage', async () => {
  assert.equal(config.captureEnabled, false);
  assert.equal(config.policyApproved, false);
  assert.equal(config.consentVersion, null);
  assert.equal(config.preview, false);
  let requests = 0;
  for (const hostname of ['modulith.com.co', '127.0.0.1', 'localhost']) for (const mode of ['success', 'error', 'field', 'rate']) {
    const transport = transportScope.module.exports.create({ config: { ...config, captureEnabled: true, policyApproved: true, consentVersion: 'unapproved-test', preview: true }, location: { hostname, search: `?quizPreview=${mode}` }, fetch: () => { requests++; throw new Error('Unexpected request'); } });
    assert.deepEqual(plain(await transport.submit({ synthetic: true })), { ok: false, code: 'disabled' });
  }
  assert.equal(requests, 0);
  assert.doesNotMatch(read('public/quiz-transport.js'), /fetch|localStorage|sessionStorage|sendBeacon|success|setTimeout/);
  assert.doesNotMatch(read('public/quiz.js'), /show\('success'|response\.simulated|window\.fetch|Recibimos tu solicitud/);
});
