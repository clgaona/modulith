import { drainOutbox } from '../../../lib/whatsapp/outbox.js';
import { configuration, reply, tokenMatches } from '../../../lib/whatsapp/protocol.js';

export async function onRequest({ request, env, requestUpstream = fetch, clock = Date.now }) {
  if (request.method !== 'POST') return reply('method not allowed', 405, { Allow: 'POST' });
  if (env.WHATSAPP_MODE !== 'test' || !env.WHATSAPP_OUTBOX_TOKEN) return reply('disabled', 503);
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('Authorization') || '')?.[1];
  if (!await tokenMatches(env.WHATSAPP_OUTBOX_TOKEN, token)) return reply('forbidden', 403);
  try {
    const config = await configuration(env);
    if (!config) return reply('unavailable', 503);
    const processed = await drainOutbox(config, requestUpstream, clock);
    return reply(`processed: ${processed}`);
  } catch {
    console.warn('whatsapp_outbox_processing_failed');
    return reply('unavailable', 503);
  }
}
