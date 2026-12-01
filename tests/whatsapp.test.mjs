import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { onRequest as webhook } from '../functions/api/webhooks/whatsapp.js';
import { onRequest as recover } from '../functions/api/internal/whatsapp-outbox.js';

const base = 'https://local.example';
const fields = {
  META_APP_SECRET: 'fixture-meta-app-secret', WHATSAPP_VERIFY_TOKEN: 'fixture-meta-verification',
  WHATSAPP_ACCESS_TOKEN: 'fixture-graph-access-token', WHATSAPP_OUTBOX_TOKEN: 'fixture-outbox-token',
  WHATSAPP_MODE: 'test', META_GRAPH_API_VERSION: 'v26.0', WHATSAPP_PHONE_NUMBER_ID: '100000001',
  WHATSAPP_BUSINESS_ACCOUNT_ID: '100000002', WHATSAPP_BUSINESS_NUMBER: '+12025550100',
  WHATSAPP_TEST_ALLOWED_NUMBERS: '+12025550101,+12025550102'
};
const migration = readFileSync('migrations/0002_whatsapp_outbox.sql', 'utf8');
const tester = '12025550101';
const privateText = 'mensaje personal ficticio: ¡hola!';
const clockStart = Date.UTC(2026, 0, 1, 12);
const failUnexpected = () => assert.fail('Unexpected Graph API call');
const graphResponse = id => Response.json({ messaging_product: 'whatsapp', messages: [{ id }] });
const signed = body => `sha256=${createHmac('sha256', fields.META_APP_SECRET).update(body).digest('hex')}`;

function fixture(t, { migrate = true, upstream = failUnexpected } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync('migrations/0001_lead_capture.sql', 'utf8'));
  if (migrate) sqlite.exec(migration);
  const db = {
    prepare: sql => ({ bind: (...args) => ({
      first: async () => sqlite.prepare(sql).get(...args) ?? null,
      run: async () => { sqlite.prepare(sql).run(...args); return { success: true }; },
      execute: () => { sqlite.prepare(sql).run(...args); return { success: true }; }
    }) }),
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(statement => statement.execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  const env = { ...fields, LEADS_DB: db };
  let time = clockStart;
  const jobs = [];
  const clock = () => time;
  const get = params => webhook({ request: new Request(`${base}/api/webhooks/whatsapp?${params}`), env });
  const post = (payload, options = {}) => {
    const body = typeof payload === 'string' || payload instanceof Uint8Array ? payload : JSON.stringify(payload);
    const headers = new Headers({ 'Content-Type': 'application/json', ...options.headers });
    if (options.signature !== null) headers.set('X-Hub-Signature-256', options.signature ?? signed(body));
    return webhook({ request: new Request(`${base}/api/webhooks/whatsapp`, { method: 'POST', headers, body }),
      env, clock, requestUpstream: upstream, waitUntil: options.defer === false ? undefined : job => jobs.push(job) });
  };
  const admin = (token = env.WHATSAPP_OUTBOX_TOKEN, method = 'POST') => recover({
    request: new Request(`${base}/api/internal/whatsapp-outbox`, { method, headers: { Authorization: `Bearer ${token}` } }),
    env, clock, requestUpstream: upstream
  });
  const message = (id, overrides = {}) => ({
    id, from: tester, timestamp: `${Math.floor(time / 1000)}`, type: 'text', text: { body: privateText }, ...overrides
  });
  return { sqlite, env, get, post, admin, message, jobs, advance: duration => { time += duration; },
    flush: () => Promise.all(jobs.splice(0)),
    rows: () => sqlite.prepare('SELECT * FROM whatsapp_outbox ORDER BY incoming_id').all() };
}

function change(data, phoneId = fields.WHATSAPP_PHONE_NUMBER_ID, field = 'messages') {
  return { field, value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phoneId }, ...data } };
}

function entry(changes, waba = fields.WHATSAPP_BUSINESS_ACCOUNT_ID) {
  return { id: waba, changes };
}

function envelope(...entries) {
  return { object: 'whatsapp_business_account', entry: entries };
}

const inbox = (...messages) => envelope(entry([change({ messages })]));
const statuses = (...updates) => envelope(entry([change({ statuses: updates })]));
const status = (id, state, overrides = {}) => ({ id, recipient_id: tester, status: state, ...overrides });

test('route manifest activates both functions and preserves the existing lead routes', () => {
  const routes = JSON.parse(readFileSync('public/_routes.json', 'utf8'));
  assert.deepEqual(routes.include, ['/api/contacto', '/api/contacto/', '/api/webhooks/whatsapp', '/api/webhooks/whatsapp/',
    '/api/internal/whatsapp-outbox', '/api/internal/whatsapp-outbox/']);
  assert.deepEqual(JSON.parse(readFileSync('dist/_routes.json', 'utf8')), routes);
});

test('GET returns only the challenge for the exact mode and token', async t => {
  const f = fixture(t);
  const valid = new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': fields.WHATSAPP_VERIFY_TOKEN, 'hub.challenge': '019876' });
  const response = await f.get(valid);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '019876');
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal((await f.get(`${valid}&hub.challenge=duplicate`)).status, 400);
  assert.equal((await f.get(String(valid).replace('subscribe', 'unsubscribe'))).status, 400);
  assert.equal((await f.get(String(valid).replace(fields.WHATSAPP_VERIFY_TOKEN, 'fixture-bad-token'))).status, 403);
  assert.equal((await f.get(String(valid).replace('019876', '%0A'))).status, 400);
  assert.equal((await webhook({ request: new Request(base, { method: 'PUT' }), env: f.env })).status, 405);
});

test('POST verifies the original bytes before decoding or storing', async t => {
  const f = fixture(t);
  const raw = JSON.stringify(inbox(f.message('wamid.bytes')), null, 2) + '\n';
  const normalized = JSON.stringify(JSON.parse(raw));
  assert.equal((await f.post(raw, { signature: null })).status, 403);
  assert.equal((await f.post(raw, { signature: signed(normalized) })).status, 403);
  assert.equal((await f.post('broken json', { signature: signed(raw) })).status, 403);
  assert.equal((await f.post('broken json')).status, 400);
  assert.equal((await f.post(Uint8Array.of(255))).status, 400);
  assert.equal((await f.post(raw, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await f.post('x'.repeat(3 * 1024 * 1024 + 1))).status, 413);
  assert.equal(f.rows().length, 0);
  assert.equal((await f.post(raw, { defer: false })).status, 200);
  assert.equal(f.rows().length, 1);
});

test('invalid structures fail without persisting the valid part of the notification', async t => {
  const f = fixture(t);
  for (const invalid of [{ object: 'other', entry: [] }, envelope({ id: 42 }),
    envelope(entry([change({ messages: null })])),
    inbox(f.message('wamid.valid'), f.message('invalid-id'))]) {
    assert.equal((await f.post(invalid)).status, 400);
  }
  assert.deepEqual(f.rows(), []);
});

test('only the supported events for the correct account, number and testers are persisted', async t => {
  const f = fixture(t);
  const oldTimestamp = `${clockStart / 1000 - 86400}`;
  const valid = f.message('wamid.one');
  const payload = envelope(
    entry([change({ messages: [valid] })], '111111111'),
    entry([change({ messages: [valid] }, '222222222'), change({ messages: [valid] }, undefined, 'smb_message_echoes'),
      change({ messages: [f.message('wamid.real', { from: '12025550103' }),
        f.message('wamid.self', { from: '12025550100' }), f.message('wamid.echo', { is_echo: true }),
        f.message('wamid.fromme', { from_me: true }), f.message('wamid.group', { group_id: 'fixture' }),
        f.message('wamid.old', { timestamp: oldTimestamp }), f.message('wamid.media', { type: 'image' })] })])
  );
  assert.equal((await f.post(payload)).status, 200);
  assert.equal(f.jobs.length, 0);
  assert.deepEqual(f.rows(), []);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM leads').get().n, 0);
});

test('many incoming messages are persisted before acknowledgment and deduplicated across concurrent deliveries', async t => {
  const sent = [];
  const f = fixture(t, { upstream: async (url, options) => {
    assert.equal(url, `https://graph.facebook.com/v26.0/${fields.WHATSAPP_PHONE_NUMBER_ID}/messages`);
    assert.equal(options.headers.Authorization, `Bearer ${fields.WHATSAPP_ACCESS_TOKEN}`);
    assert.equal(options.redirect, 'manual');
    assert.ok(options.signal instanceof AbortSignal);
    const message = JSON.parse(options.body);
    assert.match(message.biz_opaque_callback_data, /^[0-9a-f-]{36}$/);
    assert.equal(message.to, tester);
    assert.equal(message.type, 'text');
    assert.equal(message.text.body, '¡Hola! Gracias por contactar a Modulith. Estamos realizando una prueba de nuestro canal de atención. Tu mensaje ha sido recibido correctamente.');
    sent.push(message.context.message_id);
    await Promise.resolve();
    return graphResponse(`wamid.reply-${sent.length}-${message.context.message_id.split('.')[1]}`);
  } });
  const payload = envelope(entry([change({ messages: [f.message('wamid.one'), f.message('wamid.two')] }),
    change({ messages: [f.message('wamid.three'), f.message('wamid.one')] })]),
  entry([change({ messages: [f.message('wamid.four')] })]));
  const results = await Promise.all([f.post(payload), f.post(payload), f.post(payload)]);
  assert.ok(results.every(response => response.status === 200));
  assert.equal(f.rows().length, 4);
  await f.flush();
  assert.equal((await f.admin()).status, 200);
  assert.deepEqual(sent.sort(), ['wamid.four', 'wamid.one', 'wamid.three', 'wamid.two']);
  assert.ok(f.rows().every(row => row.attempts === 1 && row.status === 'accepted' && row.reply_id));
  assert.ok(f.rows().every(row => /^[a-f0-9]{64}$/.test(row.sender_key)));
  assert.doesNotMatch(JSON.stringify(f.rows()), new RegExp(`${tester}|${privateText}`));
});

test('delivery and read reconcile status monotonically without sending a reply', async t => {
  let sends = 0;
  const f = fixture(t, { upstream: async () => { sends++; return graphResponse('wamid.out'); } });
  await f.post(inbox(f.message('wamid.in')));
  await f.flush();
  const updates = [status('wamid.out', 'read'), status('wamid.out', 'delivered'), status('wamid.out', 'sent'),
    status('wamid.other', 'failed', { errors: [{ code: 131047 }] })];
  assert.equal((await f.post(statuses(...updates))).status, 200);
  assert.equal((await f.post(statuses(status('wamid.out', 'failed', { errors: [{ code: 131047 }] })))).status, 200);
  assert.equal(f.rows()[0].delivery_status, 'read');
  assert.equal(f.jobs.length, 0);
  assert.equal(sends, 1);
});

test('disabled or invalid settings fail closed and protect the independent recovery endpoint', async t => {
  const f = fixture(t);
  assert.equal((await f.admin('fixture-wrong-operator-token')).status, 403);
  assert.equal((await f.admin(undefined, 'GET')).status, 405);
  f.env.WHATSAPP_TEST_ALLOWED_NUMBERS = fields.WHATSAPP_BUSINESS_NUMBER;
  assert.equal((await f.post(inbox(f.message('wamid.in')))).status, 503);
  for (const mode of [undefined, 'disabled', 'production']) {
    f.env.WHATSAPP_MODE = mode;
    assert.equal((await f.get('')).status, 503);
    assert.equal((await f.post(inbox(f.message('wamid.in')))).status, 503);
    assert.equal((await f.admin()).status, 503);
  }
  assert.deepEqual(f.rows(), []);
});

test('changes to the allowlist cannot send a previously queued job to a removed number', async t => {
  const f = fixture(t);
  await f.post(inbox(f.message('wamid.queued')), { defer: false });
  f.env.WHATSAPP_TEST_ALLOWED_NUMBERS = '+12025550102';
  assert.equal(await (await f.admin()).text(), 'processed: 0');
  assert.equal(f.rows()[0].status, 'pending');
  assert.equal(f.rows()[0].attempts, 0);
});

test('a storage failure returns 503, schedules no send and reveals no sensitive data', async t => {
  const log = t.mock.method(console, 'warn', () => {});
  const f = fixture(t, { migrate: false });
  assert.equal((await f.post(inbox(f.message('wamid.in')))).status, 503);
  assert.equal(f.jobs.length, 0);
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [['whatsapp_webhook_unavailable']]);
});

test('a later D1 failure rolls back earlier writes in the same notification', async t => {
  const log = t.mock.method(console, 'warn', () => {});
  const f = fixture(t);
  await f.post(inbox(f.message('wamid.previous')), { defer: false });
  f.sqlite.prepare("UPDATE whatsapp_outbox SET attempts = 1, status = 'sending'").run();
  const [job] = f.rows();
  f.sqlite.exec(`CREATE TRIGGER fail_status BEFORE UPDATE OF delivery_status ON whatsapp_outbox
    BEGIN SELECT RAISE(ABORT, 'simulated D1 failure'); END;`);
  const payload = envelope(entry([change({ messages: [f.message('wamid.new')],
    statuses: [status('wamid.out', 'delivered', { biz_opaque_callback_data: job.correlation_id })] })]));
  assert.equal((await f.post(payload)).status, 503);
  assert.deepEqual(f.rows(), [job]);
  assert.equal(f.jobs.length, 0);
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [['whatsapp_webhook_unavailable']]);
});

test('the operator can recover persisted work and retry explicit rate-limit rejections with backoff', async t => {
  let attempts = 0;
  const f = fixture(t, { upstream: async () => {
    attempts++;
    return attempts === 1 ? Response.json({ error: { code: 130429, message: privateText } },
      { status: 429, headers: { 'Retry-After': '60' } }) : graphResponse('wamid.out');
  } });
  assert.equal((await f.post(inbox(f.message('wamid.in')), { defer: false })).status, 200);
  assert.equal(f.rows()[0].attempts, 0);
  assert.equal(await (await f.admin()).text(), 'processed: 1');
  assert.equal(f.rows()[0].status, 'pending');
  assert.equal(f.rows()[0].error_code, 'meta_130429');
  assert.equal(await (await f.admin()).text(), 'processed: 0');
  f.advance(60_000);
  assert.equal(await (await f.admin()).text(), 'processed: 1');
  assert.equal(f.rows()[0].status, 'accepted');
  assert.equal(attempts, 2);
});

test('exhausted rate-limit retries stop after three attempts and expired jobs never send', async t => {
  let attempts = 0;
  const f = fixture(t, { upstream: async () => { attempts++; return new Response(null, { status: 429 }); } });
  await f.post(inbox(f.message('wamid.retry')), { defer: false });
  for (const advance of [0, 30_000, 60_000]) {
    f.advance(advance);
    assert.equal(await (await f.admin()).text(), 'processed: 1');
  }
  assert.equal(f.rows()[0].status, 'failed');
  assert.equal(attempts, 3);
  await f.post(inbox(f.message('wamid.expired')), { defer: false });
  f.advance(86_400_000);
  assert.equal(await (await f.admin()).text(), 'processed: 0');
  assert.equal(f.rows().find(row => row.incoming_id === 'wamid.expired').status, 'expired');
  assert.equal(attempts, 3);
});

test('timeouts, 5xx, and invalid receipts stay ambiguous while definitive rejection stops', async t => {
  let mode = 0;
  const f = fixture(t, { upstream: async () => {
    mode++;
    if (mode === 1) throw new DOMException(privateText, 'TimeoutError');
    if (mode === 2) return Response.json({ error: { code: 131000 } }, { status: 500 });
    if (mode === 3) return Response.json({ messaging_product: 'whatsapp', messages: [] });
    return Response.json({ error: { code: 131047 } }, { status: 400 });
  } });
  for (const suffix of ['a', 'b', 'c', 'd']) {
    await f.post(inbox(f.message(`wamid.${suffix}`)), { defer: false });
    await f.admin();
  }
  assert.deepEqual(f.rows().map(row => row.status), ['ambiguous', 'ambiguous', 'ambiguous', 'failed']);
  assert.deepEqual(f.rows().map(row => row.error_code), ['graph_timeout', 'meta_131000', 'invalid_graph_receipt', 'meta_131047']);
  f.advance(180_000);
  assert.equal(await (await f.admin()).text(), 'processed: 0');
  assert.equal(mode, 4);
});

test('interrupted claims stay on hold and a verified matching callback can reconcile an ambiguous send', async t => {
  const f = fixture(t);
  await f.post(inbox(f.message('wamid.interrupted')), { defer: false });
  f.sqlite.prepare("UPDATE whatsapp_outbox SET status = 'sending', attempts = 1, attempted_at = ?").run(clockStart);
  f.advance(60_000);
  assert.equal(await (await f.admin()).text(), 'processed: 0');
  const [job] = f.rows();
  assert.equal(job.status, 'ambiguous');
  await f.post(statuses(status('wamid.out', 'sent', { biz_opaque_callback_data: job.correlation_id, recipient_id: '12025550102' })));
  assert.equal(f.rows()[0].status, 'ambiguous');
  await f.post(statuses(status('wamid.out', 'delivered', { biz_opaque_callback_data: job.correlation_id })));
  assert.equal(f.rows()[0].status, 'accepted');
  assert.equal(f.rows()[0].reply_id, 'wamid.out');
  assert.equal(f.rows()[0].delivery_status, 'delivered');
});

test('a Graph response cannot overwrite a concurrent verified delivery or leak upstream errors to logs', async t => {
  const log = t.mock.method(console, 'warn', () => {});
  let phase;
  const f = fixture(t, { upstream: async (_url, options) => {
    const body = JSON.parse(options.body);
    phase = await f.post(statuses(status('wamid.out', 'failed', {
      biz_opaque_callback_data: body.biz_opaque_callback_data, errors: [{ code: 131047, message: privateText }]
    })));
    return graphResponse('wamid.out');
  } });
  await f.post(inbox(f.message('wamid.in')));
  await f.flush();
  assert.equal(phase.status, 200);
  assert.equal(f.rows()[0].status, 'failed');
  assert.equal(f.rows()[0].delivery_status, 'failed');
  assert.equal(f.rows()[0].error_code, 'meta_131047');
  assert.deepEqual(log.mock.calls, []);
});
