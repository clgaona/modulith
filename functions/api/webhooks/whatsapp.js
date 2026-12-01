import { drainOutbox, persistNotification } from '../../../lib/whatsapp/outbox.js';
import { configuration, notification, readWebhookBytes, reply, signatureBytes, tokenMatches } from '../../../lib/whatsapp/protocol.js';

async function verifySubscription({ request, env }) {
  if (env.WHATSAPP_MODE !== 'test' || !env.WHATSAPP_VERIFY_TOKEN) return reply('disabled', 503);
  const query = new URL(request.url).searchParams;
  const mode = query.getAll('hub.mode');
  const token = query.getAll('hub.verify_token');
  const challenge = query.getAll('hub.challenge');
  if (mode.length !== 1 || mode[0] !== 'subscribe' || token.length !== 1 || challenge.length !== 1 ||
      !/^[\x21-\x7e]{1,256}$/.test(challenge[0])) return reply('invalid', 400);
  if (!await tokenMatches(env.WHATSAPP_VERIFY_TOKEN, token[0])) return reply('forbidden', 403);
  return reply(challenge[0]);
}

async function receiveNotification(context) {
  const { request, env, requestUpstream = fetch, clock = Date.now } = context;
  if (env.WHATSAPP_MODE !== 'test') return reply('disabled', 503);
  const signature = signatureBytes(request.headers.get('X-Hub-Signature-256'));
  if (!signature) return reply('forbidden', 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return reply('unsupported', 415);

  try {
    const config = await configuration(env);
    if (!config) return reply('unavailable', 503);
    let bytes;
    try { bytes = await readWebhookBytes(request); }
    catch (error) { return error instanceof RangeError ? reply('too large', 413) : reply('invalid', 400); }
    if (!await crypto.subtle.verify('HMAC', config.key, signature, bytes)) return reply('forbidden', 403);

    const now = clock();
    let events;
    try { events = notification(bytes, config, now); }
    catch { return reply('invalid', 400); }
    await persistNotification(config, events, now);
    if (events.messages.length && typeof context.waitUntil === 'function') {
      context.waitUntil(drainOutbox(config, requestUpstream, clock).catch(() => {
        console.warn('whatsapp_outbox_processing_failed');
      }));
    }
    return reply('ok');
  } catch {
    console.warn('whatsapp_webhook_unavailable');
    return reply('unavailable', 503);
  }
}

export function onRequest(context) {
  if (context.request.method === 'GET') return verifySubscription(context);
  if (context.request.method === 'POST') return receiveNotification(context);
  return reply('method not allowed', 405, { Allow: 'GET, POST' });
}
