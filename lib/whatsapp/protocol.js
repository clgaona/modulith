const encoder = new TextEncoder();
const maxWebhookBytes = 3 * 1024 * 1024;
const serviceWindow = 24 * 60 * 60 * 1000;
const accountId = /^\d{5,24}$/;
const phone = /^\+?[1-9]\d{7,14}$/;
const correlationId = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
const deliveryStates = ['sent', 'failed', 'delivered', 'read'];

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const toHex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const plainPhone = value => typeof value === 'string' && phone.test(value) ? value.replace(/^\+/, '') : '';
const secret = value => typeof value === 'string' && /^[!-~]{16,2048}$/.test(value);
export const isMessageId = value => typeof value === 'string' && /^wamid\.[A-Za-z0-9_+/=-]{1,480}$/.test(value);
export const metaCode = value => Number.isInteger(value) && value > 0 && value < 1e9 ? value : null;

function hmacKey(value) {
  return crypto.subtle.importKey('raw', encoder.encode(value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function tokenMatches(expected, supplied) {
  if (!secret(expected) || !secret(supplied)) return false;
  const key = await hmacKey(expected);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(expected));
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(supplied));
}

export async function configuration(env) {
  if (env.WHATSAPP_MODE !== 'test' || !env.LEADS_DB || !secret(env.META_APP_SECRET) ||
      !secret(env.WHATSAPP_ACCESS_TOKEN) || !accountId.test(env.WHATSAPP_BUSINESS_ACCOUNT_ID || '') ||
      !accountId.test(env.WHATSAPP_PHONE_NUMBER_ID || '') || !/^v\d{1,3}\.0$/.test(env.META_GRAPH_API_VERSION || '')) return null;

  const businessNumber = plainPhone(env.WHATSAPP_BUSINESS_NUMBER);
  const numbers = (env.WHATSAPP_TEST_ALLOWED_NUMBERS || '').split(',').map(value => plainPhone(value.trim()));
  if (!businessNumber || numbers.length > 10 || numbers.some(value => !value || value === businessNumber)) return null;

  const key = await hmacKey(env.META_APP_SECRET);
  const senderKeys = new Map();
  for (const number of new Set(numbers)) {
    const bytes = encoder.encode(`modulith:whatsapp:test:sender:${number}`);
    senderKeys.set(number, toHex(await crypto.subtle.sign('HMAC', key, bytes)));
  }
  return {
    db: env.LEADS_DB, key, senderKeys, wabaId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    phoneId: env.WHATSAPP_PHONE_NUMBER_ID, version: env.META_GRAPH_API_VERSION, accessToken: env.WHATSAPP_ACCESS_TOKEN
  };
}

export function reply(body, status = 200, headers = {}) {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers }
  });
}

export function signatureBytes(header) {
  const hex = /^sha256=([\da-f]{64})$/i.exec(header || '')?.[1];
  return hex ? Uint8Array.from(hex.match(/../g), byte => Number.parseInt(byte, 16)) : null;
}

export async function readWebhookBytes(request) {
  if (!request.body) throw new TypeError('Missing body');
  if (Number(request.headers.get('content-length')) > maxWebhookBytes) throw new RangeError('Payload too large');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxWebhookBytes) {
        await reader.cancel();
        throw new RangeError('Payload too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function inbound(message, config, now) {
  if (!object(message) || typeof message.type !== 'string') throw new TypeError('Invalid message');
  if (message.type !== 'text' || message.from_me === true || message.is_echo === true || message.group_id) return null;
  const senderKey = config.senderKeys.get(plainPhone(message.from));
  if (!senderKey) return null;
  if (!isMessageId(message.id) || typeof message.text?.body !== 'string' || !message.text.body.trim() ||
      typeof message.timestamp !== 'string' || !/^\d{1,10}$/.test(message.timestamp)) throw new TypeError('Invalid text message');

  const eventTime = Number(message.timestamp) * 1000;
  if (eventTime > now + 60_000 || eventTime + serviceWindow <= now) return null;
  return { id: message.id, senderKey, replyUntil: Math.min(eventTime, now) + serviceWindow, correlation: crypto.randomUUID() };
}

function outgoingStatus(event, config) {
  if (!object(event) || typeof event.status !== 'string') throw new TypeError('Invalid status');
  const rank = deliveryStates.indexOf(event.status) + 1;
  const senderKey = config.senderKeys.get(plainPhone(event.recipient_id));
  if (!rank || !senderKey || !isMessageId(event.id)) return null;
  const callback = event.biz_opaque_callback_data;
  const code = event.status === 'failed' ? metaCode(event.errors?.[0]?.code) : null;
  return {
    id: event.id, senderKey, rank, status: event.status,
    correlation: typeof callback === 'string' && correlationId.test(callback) ? callback : null,
    code: event.status !== 'failed' ? null : code === null ? 'delivery_failed' : `meta_${code}`
  };
}

export function notification(bytes, config, now) {
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (data?.object !== 'whatsapp_business_account' || !Array.isArray(data.entry) || !data.entry.length) {
    throw new TypeError('Invalid notification');
  }
  const messages = [];
  const statuses = [];
  for (const entry of data.entry) {
    if (!object(entry) || typeof entry.id !== 'string' || !Array.isArray(entry.changes)) throw new TypeError('Invalid entry');
    if (entry.id !== config.wabaId) continue;
    for (const change of entry.changes) {
      if (!object(change) || typeof change.field !== 'string') throw new TypeError('Invalid change');
      if (change.field !== 'messages') continue;
      const value = change.value;
      if (!object(value) || value.messaging_product !== 'whatsapp' || typeof value.metadata?.phone_number_id !== 'string') {
        throw new TypeError('Invalid message metadata');
      }
      if (value.metadata.phone_number_id !== config.phoneId) continue;
      if ((value.messages !== undefined && !Array.isArray(value.messages)) ||
          (value.statuses !== undefined && !Array.isArray(value.statuses))) throw new TypeError('Invalid event arrays');

      for (const item of value.messages ?? []) {
        const message = inbound(item, config, now);
        if (message) messages.push(message);
      }
      for (const item of value.statuses ?? []) {
        const status = outgoingStatus(item, config);
        if (status) statuses.push(status);
      }
    }
  }
  return { messages, statuses };
}
