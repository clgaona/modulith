import '../../public/quiz-domain.js';
import { saveLead, storageReady } from '../../lib/leads/d1.js';
import { leadAlertConfigurationIssue, sendLeadAlert } from '../../lib/leads/email-alert.js';

const domain = globalThis.ModulithQuizDomain;
const maxBytes = 16384;
const encoder = new TextEncoder();
const allowedProductionOrigin = 'https://modulith.com.co';
const turnstileURL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
// Cloudflare's documented, public development fixtures. Never accepted on a public host.
const localTurnstile = {
  sitekey: '1x00000000000000000000AA',
  secret: '1x0000000000000000000000000000000AA',
  token: 'XXXX.DUMMY.TOKEN.XXXX'
};
const consentText = 'Autorizo a MODULITH S.A.S. a tratar mis datos personales y las respuestas de este cuestionario para registrar mi solicitud, evaluar preliminarmente mi proyecto y contactarme por los medios que proporcioné, conforme a la Política de Tratamiento de Datos Personales.';
const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const toHex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const sha256 = async text => toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
const json = (status, body, headers) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers }
});
const error = (status, code, headers) => json(status, { ok: false, code }, headers);
const string = (value, limit) => typeof value === 'string' && value.length <= limit;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

async function configuration(env, url) {
  if (!/^[\w-]{10,80}$/.test(env.TURNSTILE_SITE_KEY || '')) return 'invalid_site_key';
  if (!env.TURNSTILE_SECRET_KEY) return 'missing_secret_key';
  if (!env.LEADS_DB) return 'missing_leads_db';
  if (!env.ASSETS) return 'missing_assets';
  const local = env.LEADS_MODE === 'test' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (local) {
    if (env.TURNSTILE_SITE_KEY !== localTurnstile.sitekey) return 'invalid_local_site_key';
    if (env.TURNSTILE_SECRET_KEY !== localTurnstile.secret) return 'invalid_local_secret_key';
  } else {
    if (env.LEADS_MODE !== 'production') return 'invalid_mode';
    if (url.origin !== allowedProductionOrigin) return 'invalid_origin';
    if (/^[123]x0+[A-Z]{2}$/.test(env.TURNSTILE_SITE_KEY)) return 'test_site_key';
    if (/^[123]x0+[A-Z]{2}$/.test(env.TURNSTILE_SECRET_KEY)) return 'test_secret_key';
    if (env.LEADS_POLICY_APPROVED !== 'true') return 'invalid_approval';
    if (!/^[\w.-]{1,64}$/.test(env.LEADS_POLICY_VERSION || '') ||
        env.LEADS_POLICY_VERSION === 'synthetic-test') return 'invalid_policy_version';
    if (!/^[\da-f]{64}$/.test(env.LEADS_POLICY_SHA256 || '')) return 'invalid_policy_hash';
  }
  const policy = await env.ASSETS.fetch(new URL('/privacidad/', url));
  if (!policy.ok) return 'asset_http';
  if (!policy.headers.get('content-type')?.startsWith('text/html')) return 'asset_type';
  const html = await policy.text();
  if (!html.includes('Política de Tratamiento de Datos Personales')) return 'policy_title';
  const policySha256 = await sha256(html);
  if (!local) {
    if (/Pendiente de aprobación|Fecha de (?:entrada en vigor|aprobación):<\/strong>\s*pendiente/i.test(html)) return 'policy_pending';
    if (policySha256 !== env.LEADS_POLICY_SHA256) return 'policy_hash_mismatch';
  }
  return {
    environment: local ? 'test' : 'production',
    policy_version: local ? 'synthetic-test' : env.LEADS_POLICY_VERSION,
    policySha256,
    sitekey: env.TURNSTILE_SITE_KEY
  };
}

async function readBody(request) {
  if (!request.body) return null;
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RangeError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new RangeError();
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function projectAnswers(input) {
  if (!object(input) || !Object.hasOwn(domain.collections, input.collection)) return null;
  const { custom: customDefaults, ...defaults } = domain.blank();
  const answers = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = input[key];
    if (Array.isArray(fallback)) {
      if (!Array.isArray(value) || value.length > 2 || value.some(item => !string(item, 30))) return null;
    } else if (typeof fallback === 'boolean' ? typeof value !== 'boolean'
      : fallback === null ? value !== null && !Number.isInteger(value)
      : !string(value, key === 'municipality' || key === 'department' ? 80 : 30)) return null;
    answers[key] = typeof value === 'string' ? value.trim() : value;
  }
  if (answers.locationUnknown) {
    answers.municipality = '';
    answers.department = '';
  }
  answers.custom = customDefaults;
  if (answers.collection === 'custom') {
    if (!object(input.custom)) return null;
    for (const key of Object.keys(customDefaults)) {
      const value = input.custom[key];
      if (key === 'areaM2' ? value !== null : key === 'otherSpaces' ? !string(value, 300)
        : value !== null && !string(value, 30) && typeof value !== 'boolean' && !Number.isInteger(value)) return null;
      answers.custom[key] = typeof value === 'string' ? value.trim() : value;
    }
    answers.configuration = '';
    answers.levels = null;
  } else {
    answers.intent = '';
    answers.design = '';
  }
  return answers;
}

function recordFor(body, config) {
  if (!object(body) || body.schema_version !== 'modulith-proposal-request-v2' ||
      !string(body.attempt_id, 36) || !uuidPattern.test(body.attempt_id) ||
      body.consent?.authorized !== true || body.consent?.version !== config.policy_version ||
      body.website !== '' || !string(body.turnstile_token, 2048) || !body.turnstile_token ||
      !object(body.contact) || !object(body.brief) || !object(body.brief.location)) return null;
  const { name, email, whatsapp } = body.contact;
  const { municipality, department } = body.brief.location;
  const timing = body.brief.timing === null ? '' : body.brief.timing;
  if (!string(name, 80) || !string(email, 254) || !string(whatsapp, 25) ||
      !string(municipality, 80) || !string(department, 80) || !string(timing, 30)) return null;
  if (config.policy_version === 'synthetic-test' && (!/^Prueba\b/i.test(name) || !/@example\.com$/i.test(email) || whatsapp !== '+573000000000')) return null;
  const answers = projectAnswers(body.answers);
  if (!answers || timing !== answers.timing) return null;
  const contact = { name, email, whatsapp, municipality, department, timing, authorization: true };
  try {
    const proposal = domain.proposalRequest(answers, contact, { consentVersion: config.policy_version }, body.attempt_id);
    // The lead uses the server-reconstructed brief. Reject out-of-sync clients.
    if (JSON.stringify(proposal.brief) !== JSON.stringify(body.brief)) return null;
    return {
      schema: 'modulith-lead-v1', id: proposal.attempt_id,
      contact: { ...proposal.contact, municipality: municipality.trim(), department: department.trim() },
      answers, brief: proposal.brief,
      consent: {
        authorized: true, version: config.policy_version, policy_sha256: config.policySha256,
        text: consentText, policy_path: '/privacidad/', method: 'unchecked_checkbox'
      }
    };
  } catch {
    return null;
  }
}

async function verifyTurnstile(env, token, hostname, config, requestUpstream) {
  const localTest = config.policy_version === 'synthetic-test';
  if (localTest && token !== localTurnstile.token) return false;
  const response = await requestUpstream(turnstileURL, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token })
  });
  if (!response.ok) throw new Error('Verification unavailable');
  const result = await response.json();
  if (result.success !== true) return false;
  return localTest
    ? result.hostname === 'example.com' && result.action === undefined
    : result.hostname === hostname && result.action === 'project_lead';
}

export async function onRequest(context) {
  const { request, env, requestUpstream = fetch } = context;
  if (!['GET', 'POST'].includes(request.method)) return error(405, 'method', { Allow: 'GET, POST' });
  const url = new URL(request.url);
  const diagnostic = request.headers.get('X-Modulith-Diagnostic') === '1';
  try {
    const config = await configuration(env, url);
    if (typeof config === 'string') {
      // Only an explicit readiness probe logs the fixed reason to the private runtime log.
      if (request.method === 'GET' && diagnostic) {
        console.warn('modulith_contacto_disabled', config);
      }
      return error(503, 'disabled');
    }
    if (request.method === 'GET') {
      if (!await storageReady(env.LEADS_DB, config.environment)) return error(503, 'unavailable');
      if (diagnostic && config.environment === 'production') {
        console.info('modulith_lead_alert_trace', leadAlertConfigurationIssue(env) ?? 'config_present');
      }
      return json(200, { ok: true, status: 'ready', policy_version: config.policy_version, sitekey: config.sitekey });
    }
    if (request.headers.get('Origin') !== url.origin) return error(403, 'origin');
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return error(415, 'invalid');
    let body;
    try { body = await readBody(request); } catch (exception) {
      return exception instanceof RangeError ? error(413, 'too_large') : error(400, 'invalid');
    }
    const record = recordFor(body, config);
    if (!record) return error(400, 'invalid');
    if (!await verifyTurnstile(env, body.turnstile_token, url.hostname, config, requestUpstream)) return error(403, 'verification');
    const result = await saveLead(env.LEADS_DB, config.environment, record, await sha256(JSON.stringify(record)));
    if (result.ok === true && result.status === 'received' && result.reference === record.id) {
      if (config.environment === 'production') {
        if (result.writeChanges === 1 && typeof context.waitUntil === 'function') {
          if (diagnostic) console.info('modulith_lead_alert_trace', 'insert_confirmed');
          try {
            context.waitUntil(sendLeadAlert(env, {
              id: result.reference, collection: record.brief.collection_name, receivedAt: result.receivedAt
            }, requestUpstream, diagnostic));
          } catch {
            console.warn('modulith_lead_alert_failed', 'schedule_failed');
          }
        } else if (diagnostic) {
          const reason = result.writeChanges === 1 ? 'wait_until_missing'
            : result.writeChanges === 0 ? 'duplicate_uuid'
            : 'insert_metadata_unexpected';
          console.info('modulith_lead_alert_trace', reason);
        }
      }
      return json(200, { ok: true, status: 'received', reference: record.id });
    }
    if (result.code === 'conflict') return error(409, 'conflict');
    if (result.code === 'rate_limited') return error(429, 'rate_limited');
    return error(503, 'unavailable');
  } catch {
    return error(503, 'unavailable');
  }
}
