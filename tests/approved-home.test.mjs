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

test('the revised policy preserves all sections, confirmed decisions and consistent approval metadata', () => {
  const privacy = read('dist/privacidad/index.html');
  const policy = read('src/approved/privacy.md');
  const headings = [...policy.matchAll(/^## (.+)$/gm)].map(match => match[1]);
  assert.equal(headings.length, 17);
  const renderedHeadings = [...privacy.matchAll(/<h2 id="([^"]+)"[^>]*>([^<]+)<\/h2>/g)];
  assert.deepEqual(renderedHeadings.map(match => match[2]), headings);
  for (const [index, heading] of headings.entries()) assert.ok(heading.startsWith(`${index + 1}. `));
  for (const heading of renderedHeadings) assert.ok(privacy.includes(`href="#${heading[1]}"`));
  assert.match(privacy, /La versión 1\.0 fue aprobada el 24 de noviembre de 2026\./);
  assert.match(privacy, /La versión 1\.1 fue aprobada el 26 de noviembre de 2026\./);
  assert.match(privacy, /<strong>Versión 1\.2<\/strong>/);
  assert.match(privacy, /Entrada en vigor:<\/strong> en la fecha de publicación oficial de esta versión, previa aprobación de MODULITH S\.A\.S\./);
  assert.match(privacy, /Esta versión entra en vigor al publicarse oficialmente el texto aprobado/);
  assert.doesNotMatch(privacy, /Fecha de aprobación:<\/strong>|Pendiente de (?:aprobación|fijar)|Para aprobación interna/i);
  assert.match(privacy, /<strong>Administración de MODULITH S\.A\.S\.<\/strong>/);
  assert.match(privacy, /12 meses desde la última interacción documentada relacionada con la solicitud/);
  assert.match(privacy, /la base de datos, las exportaciones, las copias administradas por MODULITH S\.A\.S\., los registros técnicos bajo su control y la evidencia de autorización/);
  assert.match(privacy, /reaplicará las supresiones, anonimizaciones y rectificaciones vigentes antes de habilitar el acceso operativo/);
  assert.match(privacy, /la versión y huella digital de la política publicada/);
  assert.match(privacy, /todavía no ofrece generación personalizada mediante inteligencia artificial/);
  assert.match(privacy, /revisar los proveedores tecnológicos y sus condiciones de tratamiento/);
  assert.match(privacy, /MODULITH S\.A\.S\./);
  assert.match(privacy, /900723127-4/);
  assert.doesNotMatch(privacy, /Constructora Veta/i);
  assert.equal((privacy.match(/href="mailto:contacto@modulith\.com\.co"/g) || []).length, 2);
  assert.equal((privacy.match(/href="tel:\+573103964260"/g) || []).length, 2);
  assert.match(privacy, /WhatsApp comercial: <a href="https:\/\/wa\.me\/573128408821">\+57 312 840 8821<\/a>/);
  assert.match(privacy, /href="https:\/\/modulith\.com\.co\/privacidad\/"/);
  assert.match(privacy, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(privacy, /<script\b|<iframe\b/);
  assert.match(privacy, /<ol>\s*<li>Recibir y registrar las solicitudes de los interesados/);
  assert.match(privacy, /<li>Mantener la seguridad y el funcionamiento de los sistemas/);
  assert.match(privacy, /El agente y la atención automatizada se encuentran en desarrollo/);
  assert.match(privacy, /Cuando se habilite el agente comercial[\s\S]+?calificar oportunidades comerciales[\s\S]+?cotizaciones preliminares[\s\S]+?derivar la conversación/);
  assert.match(privacy, /usa Zoho Mail para gestionar el correo corporativo/);
  for (const provider of ['Cloudflare Pages', 'Cloudflare Turnstile', 'Cloudflare D1']) {
    assert.ok(privacy.includes(`<strong>${provider}:</strong>`), provider);
  }
  assert.doesNotMatch(privacy, /Google Apps Script|Google Sheets/);
  assert.match(privacy, /verificará la jurisdicción de la base de producción/);
  assert.match(privacy, /cada flujo internacional corresponde a una transmisión o a una transferencia/);
  assert.match(privacy, /sin enviar los datos de contacto ni las respuestas del cuestionario/);
  assert.match(privacy, /diez \(10\) días hábiles contados desde la fecha de recibo[\s\S]+?La respuesta se dará a más tardar dentro de los cinco \(5\) días hábiles siguientes al vencimiento/);
  assert.match(privacy, /quince \(15\) días hábiles a partir del día siguiente al recibo[\s\S]+?La respuesta se dará a más tardar dentro de los ocho \(8\) días hábiles siguientes al vencimiento/);
  assert.match(privacy, /cinco \(5\) días siguientes al recibo[\s\S]+?dos \(2\) meses desde ese requerimiento/);
  assert.match(privacy, /haber agotado la consulta o el reclamo ante el responsable o encargado/);
});

test('the exact consent links to the full policy without activating capture', () => {
  const consent = html.match(/<span class="quiz-consent">([\s\S]*?)<\/span><\/span>/)[1];
  const text = consent.replace(/<[^>]+>/g, '').trim();
  assert.equal(text, 'Autorizo a MODULITH S.A.S. a tratar mis datos personales y las respuestas de este cuestionario para registrar mi solicitud, evaluar preliminarmente mi proyecto y contactarme por los medios que proporcioné, conforme a la Política de Tratamiento de Datos Personales.');
  assert.match(consent, /<a href="\/privacidad\/" target="_blank" rel="noopener">Política de Tratamiento de Datos Personales<\/a>/);
  assert.match(consent, /aria-labelledby="quiz-consent-copy"/);
  assert.match(consent, /<label for="quiz-consent">[^<]+<\/label><a/);
  assert.doesNotMatch(consent, /\bchecked\b/);
  assert.match(html, /href="\/privacidad\/" target="_blank" rel="noopener"/);
  assert.doesNotMatch(read('public/app.js'), /destination-dialog|dialog\.showModal/);
  assert.doesNotMatch(html + read('public/quiz.js'), /quiz-visual-status|quiz-preview-notice|Vista previa: usa datos ficticios|Todavía no hay activos personalizados generados/);
  const form = html.match(/<form id="quiz-contact"[^]*?<\/form>/)[0];
  assert.equal((form.match(/href="\/privacidad\/"/g) || []).length, 1);
  assert.match(form, /id="quiz-submit"[^>]+\bdisabled\b/);
  assert.match(form, /Volver a mi resumen/);
  assert.doesNotMatch(html, /Envío no disponible|Pendiente de generar|Pendiente de entrega/);
});

test('public transport uses only the same-origin function and requires a verified receipt', async () => {
  assert.equal(config.endpoint, '/api/contacto');
  const make = transportScope.module.exports.create;
  const invalid = make({ endpoint: 'https://example.com/', request: () => assert.fail('Unexpected request') });
  assert.deepEqual(plain(await invalid.configuration()), { ok: false, code: 'disabled' });
  const restricted = make({ endpoint: config.endpoint, request: async (url, options) => {
    assert.equal(url, '/api/contacto');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return Response.json({ ok: true, status: 'received' }, { status: 503 });
  } });
  assert.equal((await restricted.submit({ synthetic: true })).ok, false);
  assert.doesNotMatch(read('public/quiz-transport.js'), /localStorage|sessionStorage|sendBeacon|script\.google/);
  assert.match(read('public/quiz.js'), /response\.ok && response\.status === 'received' && response\.reference === attemptId/);
});
