import { isMessageId, metaCode } from './protocol.js';

export const graphTimeout = 6_000;
const rateCodes = new Set([4, 80007, 130429, 131056]);

function retryDelay(header, now) {
  if (!header) return 0;
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now;
  return Number.isFinite(delay) && delay > 0 ? Math.min(delay, 86_400_000) : 0;
}

export async function sendText(config, { to, replyTo, correlationId, replyUntil, text }, requestUpstream = fetch, now = Date.now()) {
  if (now + graphTimeout >= replyUntil) return { state: 'expired', code: 'window_closed' };

  let response;
  try {
    response = await requestUpstream(`https://graph.facebook.com/${config.version}/${config.phoneId}/messages`, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(graphTimeout),
      headers: { Authorization: `Bearer ${config.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to,
        context: { message_id: replyTo }, biz_opaque_callback_data: correlationId,
        type: 'text', text: { body: text, preview_url: false }
      })
    });
  } catch (error) {
    return { state: 'ambiguous', code: error?.name === 'TimeoutError' ? 'graph_timeout' : 'graph_transport' };
  }

  const body = await response.json().catch(() => null);
  const code = metaCode(body?.error?.code);
  if (response.ok && !body?.error && body?.messaging_product === 'whatsapp' &&
      Array.isArray(body.messages) && body.messages.length === 1 && isMessageId(body.messages[0]?.id) &&
      (!body.messages[0].message_status || body.messages[0].message_status === 'accepted')) {
    return { state: 'accepted', id: body.messages[0].id };
  }
  const errorCode = code === null ? `http_${response.status}` : `meta_${code}`;
  if (response.status === 429 || (response.status >= 400 && response.status < 500 && rateCodes.has(code))) {
    return { state: 'retry', code: errorCode, delay: retryDelay(response.headers.get('Retry-After'), now) };
  }
  if (response.status >= 400 && response.status < 500 && ![408, 409, 425].includes(response.status) && code !== null) {
    return { state: 'failed', code: errorCode };
  }
  return { state: 'ambiguous', code: response.ok ? 'invalid_graph_receipt' : errorCode };
}
