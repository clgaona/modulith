import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../functions/api/contacto.js';

const domain = globalThis.ModulithQuizDomain;
const origin = 'http://127.0.0.1:8788';
const productionOrigin = 'https://modulith.com.co';
const dummyToken = 'XXXX.DUMMY.TOKEN.XXXX';
const siteverify = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const alertConfig = { LEAD_ALERT_ACCOUNT_ID: '1'.repeat(32), LEAD_ALERT_API_TOKEN: 'synthetic-alert-token' };
const alertRecipient = 'constructora.veta@gmail.com';
const html = '<h1>Política de Tratamiento de Datos Personales</h1>';
const migration = readFileSync('migrations/0001_lead_capture.sql', 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex');
const assets = text => ({
  fetch: url => {
    assert.equal(url.pathname, '/privacidad/');
    return new Response(text, { headers: { 'content-type': 'text/html' } });
  }
});
const envFor = (db, overrides) => ({
  LEADS_MODE: 'test', TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
  ASSETS: assets(html), LEADS_DB: db, ...overrides
});
const production = (db, text = html, overrides) => envFor(db, {
  LEADS_MODE: 'production', LEADS_POLICY_APPROVED: 'true', LEADS_POLICY_VERSION: 'v1',
  TURNSTILE_SITE_KEY: 'synthetic-sitekey', TURNSTILE_SECRET_KEY: 'synthetic-server-key',
  LEADS_POLICY_SHA256: hash(text), ASSETS: assets(text), ...overrides
});
const contact = {
  name: 'Prueba Modulith', email: 'modulith@example.com', whatsapp: '+573000000000',
  municipality: 'Ciudad de prueba', department: 'Departamento de prueba', authorization: true, timing: 'soon'
};
const answers = {
  ...domain.selectCollection(domain.blank(), 'signature'), land: 'owned', locationUnknown: true,
  topography: 'flat', configuration: 'with_study', levels: 1, style: 'minimal', materials: ['wood', 'stone'], timing: 'soon'
};
const payload = ({ person = contact, version = 'synthetic-test', token = dummyToken, id = randomUUID(), ...overrides } = {}) => ({
  ...domain.proposalRequest(answers, person, { consentVersion: version }, id),
  answers, turnstile_token: token, website: '', ...overrides
});
const unexpected = () => assert.fail('Unexpected upstream call');
const verifyLocal = (url, request) => {
  assert.equal(url, siteverify);
  assert.equal(request.redirect, 'manual');
  assert.equal(request.body.get('response'), dummyToken);
  return Response.json({ success: true, hostname: 'example.com' });
};
const verifyProduction = (url, request) => {
  assert.equal(url, siteverify);
  assert.equal(request.redirect, 'manual');
  assert.equal(request.body.get('response'), 'fixture-token');
  assert.equal(request.body.has('remoteip'), false);
  return Response.json({ success: true, hostname: 'modulith.com.co', action: 'project_lead' });
};
const get = (env, host = origin, query = '', headers) => onRequest({
  request: new Request(host + '/api/contacto' + query, { headers }), env, requestUpstream: unexpected
});
const submit = (body, env, { host = origin, requestOrigin = host, upstream = verifyLocal, waitUntil, diagnostic } = {}) => onRequest({
  request: new Request(host + '/api/contacto', {
    method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/json', ...(diagnostic ? { 'X-Modulith-Diagnostic': '1' } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  }),
  env, requestUpstream: upstream, waitUntil
});

function database(t, environment = 'test', { migrate = true } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  if (migrate) {
    sqlite.exec(migration);
    if (environment) sqlite.prepare('INSERT INTO lead_storage VALUES (1, ?)').run(environment);
  }
  const totalChanges = sqlite.prepare('SELECT total_changes() AS count');
  // Execute the real SQL with SQLite, including rollback semantics of D1 batch().
  const db = {
    prepare: sql => ({
      bind: (...args) => ({
        first: async () => sqlite.prepare(sql).get(...args) ?? null,
        all: () => {
          const before = totalChanges.get().count;
          const results = sqlite.prepare(sql).all(...args);
          return { success: true, results, meta: { changes: totalChanges.get().count - before } };
        }
      })
    }),
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(statement => statement.all());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return { db, sqlite, rows: () => sqlite.prepare('SELECT * FROM leads ORDER BY id').all() };
}

test('capture stays closed without approval, with mismatched hash or with pending policy HTML', async t => {
  const { db, rows } = database(t, 'production');
  assert.deepEqual(await (await get({})).json(), { ok: false, code: 'disabled' });
  for (const env of [
    production(db, html + '<p><strong>Fecha de entrada en vigor:</strong> Pendiente de aprobación</p>'),
    production(db, html + '<p><strong>Fecha de entrada en vigor:</strong> Pendiente de fijar</p>'),
    production(db, html + '<p><strong>Fecha de aprobación:</strong> pendiente.</p>'),
    production(db, html, { LEADS_MODE: 'disabled' }),
    production(db, html, { LEADS_POLICY_APPROVED: 'false' }),
    production(db, html, { LEADS_POLICY_SHA256: '0'.repeat(64) }),
    production(db, html, { LEADS_POLICY_VERSION: 'synthetic-test' })
  ]) {
    assert.deepEqual(await (await get(env, productionOrigin)).json(), { ok: false, code: 'disabled' });
  }
  assert.equal(rows().length, 0);
});

test('explicit probes log only the first fixed rejection code without changing the public response', async t => {
  const { db, rows } = database(t, 'production');
  const live = production(db, html, { LEADS_POLICY_VERSION: '1.1' });
  const local = envFor(db);
  const diagnostic = { 'X-Modulith-Diagnostic': '1' };
  const warn = t.mock.method(console, 'warn', () => {});
  const trace = t.mock.method(console, 'info', () => {});
  const cases = [
    ['invalid_site_key', { ...live, TURNSTILE_SITE_KEY: 'invalid value' }],
    ['missing_secret_key', { ...live, TURNSTILE_SECRET_KEY: '' }],
    ['missing_leads_db', { ...live, LEADS_DB: undefined }],
    ['missing_assets', { ...live, ASSETS: undefined }],
    ['invalid_local_site_key', { ...local, TURNSTILE_SITE_KEY: 'wrong-local-key' }, origin],
    ['invalid_local_secret_key', { ...local, TURNSTILE_SECRET_KEY: 'wrong-local-secret' }, origin],
    ['invalid_mode', { ...live, LEADS_MODE: 'disabled' }],
    ['invalid_origin', live, 'https://modulith.pages.dev'],
    ['test_site_key', { ...live, TURNSTILE_SITE_KEY: local.TURNSTILE_SITE_KEY }],
    ['test_secret_key', { ...live, TURNSTILE_SECRET_KEY: local.TURNSTILE_SECRET_KEY }],
    ['invalid_approval', { ...live, LEADS_POLICY_APPROVED: 'false' }],
    ['invalid_policy_version', { ...live, LEADS_POLICY_VERSION: 'synthetic-test' }],
    ['invalid_policy_hash', { ...live, LEADS_POLICY_SHA256: 'invalid hash' }],
    ['asset_http', { ...live, ASSETS: { fetch: () => new Response(null, { status: 308 }) } }],
    ['asset_type', { ...live, ASSETS: { fetch: () => Response.json({}) } }],
    ['policy_title', production(db, '<p>Otra página</p>')],
    ['policy_pending', production(db, html + '<p><strong>Fecha de entrada en vigor:</strong> Pendiente de fijar</p>')],
    ['policy_hash_mismatch', { ...live, ASSETS: assets(html + '<p>Contenido distinto</p>') }]
  ];
  for (const [reason, env, host = productionOrigin] of cases) {
    warn.mock.resetCalls();
    const response = await get(env, host, '', diagnostic);
    assert.equal(response.status, 503, reason);
    assert.deepEqual(await response.json(), { ok: false, code: 'disabled' }, reason);
    assert.deepEqual(warn.mock.calls.map(call => call.arguments), [['modulith_contacto_disabled', reason]]);
  }

  warn.mock.resetCalls();
  assert.equal((await get({ ...live, LEADS_MODE: 'disabled' }, productionOrigin)).status, 503);
  assert.equal((await get(live, productionOrigin)).status, 200);
  assert.equal((await get(live, productionOrigin, '', diagnostic)).status, 200);
  assert.equal((await onRequest({
    request: new Request(productionOrigin + '/api/contacto', { method: 'POST', headers: diagnostic }),
    env: { ...live, LEADS_MODE: 'disabled' }
  })).status, 503);
  assert.equal(rows().length, 0);
  const submitted = await submit(payload({ version: '1.1', token: 'fixture-token' }), live, {
    host: productionOrigin, upstream: verifyProduction
  });
  assert.equal(submitted.status, 200);
  assert.equal(warn.mock.callCount(), 0);
  assert.deepEqual(trace.mock.calls.map(call => call.arguments), [['modulith_lead_alert_trace', 'missing_account_id']]);
});

test('readiness checks the migration and environment without writing or returning any lead data', async t => {
  const { db, rows } = database(t);
  const env = envFor(db);
  const expected = { ok: true, status: 'ready', policy_version: 'synthetic-test', sitekey: env.TURNSTILE_SITE_KEY };
  const ready = await get(env);
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), expected);
  assert.equal(rows().length, 0);
  const outgoing = payload();
  assert.equal((await submit(outgoing, env)).status, 200);
  const queried = await get(env, origin, '?id=' + outgoing.attempt_id);
  assert.equal(queried.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await queried.json(), expected);
  const routes = JSON.parse(readFileSync('dist/_routes.json', 'utf8'));
  assert.deepEqual(routes.include.filter(route => route.startsWith('/api/contacto')), ['/api/contacto', '/api/contacto/']);
  for (const { db: wrongDb } of [database(t, 'production'), database(t, null), database(t, null, { migrate: false })]) {
    assert.deepEqual(await (await get(envFor(wrongDb))).json(), { ok: false, code: 'unavailable' });
  }
});

test('public, preview and other environments cannot use local fixtures or write to a mismatched binding', async t => {
  const { db, rows } = database(t);
  const liveDb = database(t, 'production');
  const env = envFor(db);
  for (const [host, settings] of [
    [productionOrigin, production(liveDb.db, html, { TURNSTILE_SITE_KEY: env.TURNSTILE_SITE_KEY })],
    [productionOrigin, production(liveDb.db, html, { TURNSTILE_SECRET_KEY: env.TURNSTILE_SECRET_KEY })],
    [productionOrigin, env],
    ['https://modulith.pages.dev', env],
    ['https://modulith.pages.dev', production(liveDb.db)],
    [origin, envFor(db, { TURNSTILE_SITE_KEY: 'unrelated-sitekey' })]
  ]) {
    assert.deepEqual(await (await get(settings, host)).json(), { ok: false, code: 'disabled' });
  }
  assert.equal((await submit(payload(), envFor(liveDb.db))).status, 503);
  assert.equal((await submit(payload({ version: 'v1', token: 'fixture-token' }), production(db), {
    host: productionOrigin, upstream: verifyProduction
  })).status, 503);
  assert.equal(rows().length, 0);
  assert.equal(liveDb.rows().length, 0);
});

test('malformed requests and missing, false or stale consent never reach Turnstile or storage', async t => {
  const { db, rows } = database(t);
  const env = envFor(db);
  const options = { upstream: unexpected };
  const method = await onRequest({ request: new Request(origin + '/api/contacto', { method: 'DELETE' }), env });
  assert.equal(method.status, 405);
  assert.equal(method.headers.get('allow'), 'GET, POST');
  assert.equal((await submit(payload(), env, { ...options, requestOrigin: 'https://example.com' })).status, 403);
  const type = await onRequest({
    request: new Request(origin + '/api/contacto', { method: 'POST', headers: { Origin: origin }, body: 'plain' }), env
  });
  assert.equal(type.status, 415);
  assert.equal((await submit(' '.repeat(17000), env, options)).status, 413);
  const modified = payload();
  modified.brief.program.levels = 4;
  for (const invalid of [
    '{', payload({ consent: undefined }), payload({ consent: { authorized: false, version: 'synthetic-test' } }),
    payload({ consent: { authorized: true, version: 'old-version' } }), payload({ attempt_id: 'invalid-uuid' }),
    payload({ contact: { ...contact, whatsapp: 'invalid' } }), payload({ contact: { ...contact, email: 'real-domain@example.org' } }),
    payload({ website: 'filled' }), modified
  ]) {
    assert.equal((await submit(invalid, env, options)).status, 400);
  }
  assert.equal(rows().length, 0);
});

test('Turnstile still requires Siteverify and rejects redirects or a mismatched hostname and action', async t => {
  const local = database(t);
  const live = database(t, 'production');
  assert.equal((await submit(payload({ token: 'not-the-official-token' }), envFor(local.db), { upstream: unexpected })).status, 403);
  for (const { host, env, data, invalidResults } of [
    { host: origin, env: envFor(local.db), data: payload(), invalidResults: [
      { success: false }, { success: true, hostname: '127.0.0.1' },
      { success: true, hostname: 'example.com', action: 'project_lead' }
    ] },
    { host: productionOrigin, env: production(live.db), data: payload({ version: 'v1', token: 'fixture-token' }), invalidResults: [
      { success: false }, { success: true, hostname: 'example.com', action: 'project_lead' },
      { success: true, hostname: 'modulith.com.co', action: 'other' }
    ] }
  ]) {
    for (const result of invalidResults) {
      const response = await submit(data, env, { host, upstream: () => Response.json(result) });
      assert.deepEqual(await response.json(), { ok: false, code: 'verification' });
    }
    let calls = 0;
    const redirected = await submit(data, env, { host, upstream: (url, request) => {
      calls++;
      assert.equal(url, siteverify);
      assert.equal(request.redirect, 'manual');
      return new Response(null, { status: 302, headers: { Location: 'https://example.com/never-forward' } });
    } });
    assert.deepEqual(await redirected.json(), { ok: false, code: 'unavailable' });
    assert.equal(calls, 1);
  }
  assert.equal(local.rows().length, 0);
  assert.equal(live.rows().length, 0);
});

test('persists the complete request and policy evidence with a durable matching receipt', async t => {
  const { db, rows } = database(t, 'production');
  const submitted = payload({ version: 'v1', token: 'fixture-token' });
  const response = await submit(submitted, production(db), { host: productionOrigin, upstream: verifyProduction });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, status: 'received', reference: submitted.attempt_id });
  assert.equal(rows().length, 1);
  const [row] = rows();
  assert.equal(row.id, submitted.attempt_id);
  assert.match(row.received_at, /^\d{4}-\d{2}-\d{2}T.+Z$/);
  assert.equal(row.last_interaction_at, row.received_at);
  assert.equal(row.name, contact.name);
  assert.equal(row.email, contact.email);
  assert.equal(row.whatsapp, contact.whatsapp);
  assert.equal(row.municipality, contact.municipality);
  assert.equal(row.department, contact.department);
  assert.equal(row.status, 'nuevo');
  assert.equal(row.collection, answers.collection);
  assert.deepEqual(JSON.parse(row.answers_json), answers);
  assert.deepEqual(JSON.parse(row.brief_json), submitted.brief);
  assert.equal(row.consent_authorized, 1);
  assert.equal(row.policy_version, 'v1');
  assert.equal(row.policy_sha256, hash(html));
  assert.equal(row.policy_path, '/privacidad/');
  assert.equal(row.consent_method, 'unchecked_checkbox');
  assert.match(row.content_sha256, /^[\da-f]{64}$/);
  const form = readFileSync('dist/index.html', 'utf8');
  const visibleConsent = form.match(/<span id="quiz-consent-copy">([\s\S]*?)<\/span>/)[1].replace(/<[^>]+>/g, '').trim();
  assert.equal(row.consent_text, visibleConsent);
  assert.doesNotMatch(JSON.stringify(row), /fixture-token|turnstile_token|remoteip/);
});

test('concurrent identical retries share a receipt, while a competing payload with the same UUID conflicts', async t => {
  const { db, rows } = database(t);
  const env = envFor(db);
  const outgoing = payload();
  const identical = await Promise.all(Array.from({ length: 8 }, () => submit(outgoing, env)));
  for (const response of identical) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, status: 'received', reference: outgoing.attempt_id });
  }
  assert.equal(rows().length, 1);
  const competing = payload();
  const modified = { ...competing, contact: { ...competing.contact, name: "Prueba O'Neil" } };
  const race = await Promise.all([submit(competing, env), submit(modified, env)]);
  assert.deepEqual(race.map(response => response.status).sort(), [200, 409]);
  assert.equal(rows().length, 2);
  assert.deepEqual(await race.find(response => response.status === 409).json(), { ok: false, code: 'conflict' });
  assert.equal(rows().find(row => row.id === outgoing.attempt_id).policy_version, 'synthetic-test');
});

test('the 1.2 rollout rejects stale consent and preserves the existing 1.1 evidence', async t => {
  const { db, rows } = database(t, 'production');
  const previous = readFileSync('docs/privacy-history/1.1/index.html', 'utf8');
  const current = readFileSync('dist/privacidad/index.html', 'utf8');
  const options = { host: productionOrigin, upstream: verifyProduction };
  const before = production(db, previous, { LEADS_POLICY_VERSION: '1.1' });
  const after = production(db, current, { LEADS_POLICY_VERSION: '1.2' });
  const stale = payload({ version: '1.1', token: 'fixture-token' });

  assert.equal((await submit(stale, before, options)).status, 200);
  const [historicalLead] = rows();
  assert.equal(historicalLead.policy_sha256, hash(previous));
  assert.equal((await (await get(after, productionOrigin)).json()).policy_version, '1.2');
  assert.equal((await submit(stale, after, { ...options, upstream: unexpected })).status, 400);
  assert.deepEqual(rows(), [historicalLead]);

  const accepted = payload({ version: '1.2', token: 'fixture-token' });
  assert.equal((await submit(accepted, after, options)).status, 200);
  assert.equal(rows().length, 2);
  assert.deepEqual(rows().find(row => row.id === stale.attempt_id), historicalLead);
  const newLead = rows().find(row => row.id === accepted.attempt_id);
  assert.equal(newLead.policy_version, '1.2');
  assert.equal(newLead.policy_sha256, hash(current));
});

test('the local synthetic flow accepts consent and records the hash of the new build', async t => {
  const { db, rows } = database(t);
  const current = readFileSync('dist/privacidad/index.html', 'utf8');
  const env = envFor(db, { ASSETS: assets(current) });
  const configuration = await (await get(env)).json();
  assert.equal(configuration.policy_version, 'synthetic-test');
  const outgoing = payload({ version: configuration.policy_version });
  assert.equal((await submit(outgoing, env)).status, 200);
  const [lead] = rows();
  assert.equal(lead.consent_authorized, 1);
  assert.equal(lead.policy_version, 'synthetic-test');
  assert.equal(lead.policy_sha256, hash(current));
});

test('a committed new lead schedules one private alert without delaying receipts for concurrent retries', { timeout: 8000 }, async t => {
  const { db, rows } = database(t, 'production');
  const env = production(db, html, alertConfig);
  const outgoing = payload({ version: 'v1', token: 'fixture-token' });
  const jobs = [];
  const notifications = [];
  const pendingMail = Promise.withResolvers();
  const trace = t.mock.method(console, 'info', () => {});
  const options = {
    host: productionOrigin, diagnostic: true,
    waitUntil: job => jobs.push(job),
    upstream: (url, request) => {
      if (url === siteverify) return verifyProduction(url, request);
      notifications.push({ url, request, rowAtSend: rows()[0] });
      return pendingMail.promise;
    }
  };
  const responses = await Promise.all(Array.from({ length: 8 }, () => submit(outgoing, env, options)));
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, status: 'received', reference: outgoing.attempt_id });
  }
  assert.equal(rows().length, 1);
  assert.equal(jobs.length, 1);
  assert.equal(notifications.length, 1);
  const [{ url, request, rowAtSend }] = notifications;
  assert.equal(rowAtSend.id, outgoing.attempt_id);
  assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${alertConfig.LEAD_ALERT_ACCOUNT_ID}/email/sending/send`);
  assert.equal(request.method, 'POST');
  assert.equal(request.redirect, 'manual');
  assert.equal(request.headers.Authorization, `Bearer ${alertConfig.LEAD_ALERT_API_TOKEN}`);
  assert.deepEqual(JSON.parse(request.body), {
    from: 'avisos@modulith.com.co', to: alertRecipient, subject: 'Modulith · Nueva solicitud de vivienda',
    text: `Se registró una nueva solicitud de vivienda.\n\nFecha (UTC): ${rowAtSend.received_at}\nColección: Modulith Insignia\nIdentificador: ${outgoing.attempt_id}`
  });
  pendingMail.resolve(Response.json({ success: true, result: { delivered: [], queued: [alertRecipient] } }));
  await Promise.all(jobs);
  const conflict = await submit({ ...outgoing, contact: { ...outgoing.contact, name: 'Prueba Distinta' } }, env, options);
  assert.equal(conflict.status, 409);
  assert.equal(notifications.length, 1);
  const stages = trace.mock.calls.map(call => call.arguments[1]);
  assert.equal(stages.filter(stage => stage === 'duplicate_uuid').length, 7);
  assert.deepEqual(stages.filter(stage => stage !== 'duplicate_uuid'), ['insert_confirmed', 'api_attempt_started', 'api_queued']);
});

test('mail errors and suppressed delivery preserve the stored lead and emit only fixed log codes', async t => {
  const { db, rows } = database(t, 'production');
  const env = production(db, html, alertConfig);
  const warn = t.mock.method(console, 'warn', () => {});
  const jobs = [];
  let attempts = 0;
  const options = {
    host: productionOrigin, waitUntil: job => jobs.push(job),
    upstream: (url, request) => {
      if (url === siteverify) return verifyProduction(url, request);
      attempts++;
      if (attempts === 1) throw new Error(`Sensitive upstream error ${contact.email}`);
      return Response.json({ success: true, result: { suppressed_recipients: [alertRecipient] } });
    }
  };
  const first = payload({ version: 'v1', token: 'fixture-token' });
  for (const outgoing of [first, first, payload({ version: 'v1', token: 'fixture-token' })]) {
    const response = await submit(outgoing, env, options);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, status: 'received', reference: outgoing.attempt_id });
  }
  await Promise.all(jobs);
  assert.equal(rows().length, 2);
  assert.equal(attempts, 2);
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [
    ['modulith_lead_alert_failed', 'request_failed'], ['modulith_lead_alert_failed', 'recipient_suppressed']
  ]);
});

test('a redirect from the email API is rejected without forwarding credentials or affecting the receipt', async t => {
  const { db, rows } = database(t, 'production');
  const env = production(db, html, alertConfig);
  const warn = t.mock.method(console, 'warn', () => {});
  const jobs = [];
  const requests = [];
  const outgoing = payload({ version: 'v1', token: 'fixture-token' });
  const response = await submit(outgoing, env, {
    host: productionOrigin,
    waitUntil: job => jobs.push(job),
    upstream: (url, request) => {
      if (url === siteverify) return verifyProduction(url, request);
      // Workerd rejects redirect: 'error' during construction, before reaching the API.
      if (request.redirect === 'error') throw new TypeError('Unsupported redirect mode');
      requests.push({ url, redirect: request.redirect });
      return Response.redirect('https://example.com/', 307);
    }
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, status: 'received', reference: outgoing.attempt_id });
  await Promise.all(jobs);
  assert.equal(rows().length, 1);
  assert.deepEqual(requests, [{
    url: `https://api.cloudflare.com/client/v4/accounts/${alertConfig.LEAD_ALERT_ACCOUNT_ID}/email/sending/send`,
    redirect: 'manual'
  }]);
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [['modulith_lead_alert_failed', 'api_redirect']]);
});

test('a read-only diagnostic probe reports mail settings without changing readiness or contacting a provider', async t => {
  const { db, rows } = database(t, 'production');
  const trace = t.mock.method(console, 'info', () => {});
  const live = production(db, html, alertConfig);
  const expected = await (await get(live, productionOrigin)).json();
  assert.equal(expected.status, 'ready');
  assert.equal(trace.mock.calls.length, 0);
  for (const env of [live, { ...live, LEAD_ALERT_ACCOUNT_ID: undefined },
    { ...live, LEAD_ALERT_ACCOUNT_ID: 'invalid' }, { ...live, LEAD_ALERT_API_TOKEN: undefined }]) {
    const response = await get(env, productionOrigin, '', { 'X-Modulith-Diagnostic': '1' });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
  }
  assert.equal(rows().length, 0);
  assert.deepEqual(trace.mock.calls.map(call => call.arguments), [
    ['modulith_lead_alert_trace', 'config_present'], ['modulith_lead_alert_trace', 'missing_account_id'],
    ['modulith_lead_alert_trace', 'invalid_account_id'], ['modulith_lead_alert_trace', 'missing_api_token']
  ]);
});

test('provider codes distinguish authentication, payload and service rejection without exposing response details', async t => {
  const { db, rows } = database(t, 'production');
  const env = production(db, html, alertConfig);
  const warn = t.mock.method(console, 'warn', () => {});
  for (const [status, code] of [[401, 10101], [400, 10001], [403, 10208]]) {
    const jobs = [];
    const outgoing = payload({ version: 'v1', token: 'fixture-token' });
    const response = await submit(outgoing, env, {
      host: productionOrigin, waitUntil: job => jobs.push(job),
      upstream: (url, request) => url === siteverify ? verifyProduction(url, request) : Response.json({
        success: false, errors: [{ code, message: contact.email }], token: alertConfig.LEAD_ALERT_API_TOKEN
      }, { status })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, status: 'received', reference: outgoing.attempt_id });
    await Promise.all(jobs);
  }
  assert.equal(rows().length, 3);
  assert.deepEqual(warn.mock.calls.map(call => call.arguments), [
    ['modulith_lead_alert_failed', 'api_invalid_token'], ['modulith_lead_alert_failed', 'api_invalid_payload'],
    ['modulith_lead_alert_failed', 'api_recipient_restricted']
  ]);
});

test('the private trace distinguishes a missing scheduler from an unconfirmed insert', async t => {
  const { db, rows } = database(t, 'production');
  const trace = t.mock.method(console, 'info', () => {});
  const jobs = [];
  const missingMetadata = {
    ...db,
    async batch(statements) {
      const [write, lookup] = await db.batch(statements);
      return [{ ...write, meta: undefined }, lookup];
    }
  };
  const options = { host: productionOrigin, upstream: verifyProduction, diagnostic: true };
  const submitLive = (storage, submitOptions) => submit(payload({ version: 'v1', token: 'fixture-token' }),
    production(storage, html, alertConfig), submitOptions);
  assert.equal((await submitLive(db, options)).status, 200);
  assert.equal((await submitLive(missingMetadata, { ...options, waitUntil: job => jobs.push(job) })).status, 200);
  assert.equal(rows().length, 2);
  assert.equal(jobs.length, 0);
  assert.deepEqual(trace.mock.calls.map(call => call.arguments), [
    ['modulith_lead_alert_trace', 'wait_until_missing'], ['modulith_lead_alert_trace', 'insert_metadata_unexpected']
  ]);
});

test('a rollback or a local test submission never schedules an alert', async t => {
  const live = database(t, 'production');
  const brokenBatch = {
    ...live.db,
    batch: ([write]) => live.db.batch([write, live.db.prepare('SELECT * FROM nonexistent_table').bind()])
  };
  const jobs = [];
  const waitUntil = job => jobs.push(job);
  const failed = await submit(payload({ version: 'v1', token: 'fixture-token' }), production(brokenBatch, html, alertConfig), {
    host: productionOrigin, upstream: verifyProduction, waitUntil
  });
  assert.equal(failed.status, 503);
  assert.equal(live.rows().length, 0);
  const local = database(t);
  assert.equal((await submit(payload(), envFor(local.db, alertConfig), { waitUntil })).status, 200);
  assert.equal(local.rows().length, 1);
  assert.equal(jobs.length, 0);
});

test('contact limit applies atomically across concurrent submissions, preserving retries and conflicts', async t => {
  const { db, rows, sqlite } = database(t);
  const env = envFor(db);
  const first = payload();
  assert.equal((await submit(first, env)).status, 200);
  const race = await Promise.all(Array.from({ length: 5 }, () => submit(payload(), env)));
  assert.deepEqual(race.map(response => response.status).sort(), [200, 200, 429, 429, 429]);
  assert.equal(rows().length, 3);
  assert.equal((await submit(first, env)).status, 200);
  assert.equal((await submit({ ...first, contact: { ...first.contact, name: 'Prueba Distinta' } }, env)).status, 409);
  sqlite.exec("UPDATE leads SET received_at = '2001-01-01T00:00:00.000Z'");
  assert.equal((await submit(payload(), env)).status, 200);
});

test('global limit is atomic and counts distinct contacts; contact limit also matches email case-insensitively', async t => {
  const { db, rows, sqlite } = database(t, 'production');
  const env = production(db);
  const options = { host: productionOrigin, upstream: verifyProduction };
  const send = (n, email = 'prueba' + n + '@example.com') => submit(payload({
    person: { ...contact, email, whatsapp: '+120255501' + String(n).padStart(2, '0') },
    version: 'v1', token: 'fixture-token'
  }), env, options);
  const responses = await Promise.all(Array.from({ length: 24 }, (_, n) => send(n)));
  assert.equal(responses.filter(response => response.status === 200).length, 20);
  assert.equal(responses.filter(response => response.status === 429).length, 4);
  assert.equal(rows().length, 20);
  sqlite.exec("UPDATE leads SET received_at = '2001-01-01T00:00:00.000Z'");
  const sameEmail = await Promise.all([
    send(50, 'PRUEBA@example.com'), send(51, 'Prueba@example.com'),
    send(52, 'prueba@example.com'), send(53, 'prueba@example.com')
  ]);
  assert.deepEqual(sameEmail.map(response => response.status).sort(), [200, 200, 200, 429]);
});

test('storage failures return generic unavailable and never claim a receipt for a rolled-back batch', async t => {
  const { db, rows } = database(t);
  const disconnected = { prepare: () => { throw new Error('internal failure detail'); } };
  assert.deepEqual(await (await get(envFor(disconnected))).json(), { ok: false, code: 'unavailable' });
  const brokenBatch = {
    ...db,
    batch: ([write]) => db.batch([write, db.prepare('SELECT * FROM nonexistent_table').bind()])
  };
  const outgoing = payload();
  const failure = await submit(outgoing, envFor(brokenBatch));
  assert.equal(failure.status, 503);
  assert.deepEqual(await failure.json(), { ok: false, code: 'unavailable' });
  assert.equal(rows().length, 0);
  assert.equal((await submit(outgoing, envFor(db))).status, 200);
  assert.equal(rows().length, 1);
});
