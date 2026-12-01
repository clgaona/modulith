import { graphTimeout, sendText } from './graph.js';

const claimBatchSize = 3;
const staleAfter = 60_000;
const maxAttempts = 3;
const testReply = '¡Hola! Gracias por contactar a Modulith. Estamos realizando una prueba de nuestro canal de atención. Tu mensaje ha sido recibido correctamente.';

const insertMessages = `
  INSERT INTO whatsapp_outbox (
    incoming_id, waba_id, phone_number_id, sender_key, received_at, reply_until,
    message_type, correlation_id, next_attempt_at, updated_at
  )
  SELECT value ->> 'id', ?2, ?3, value ->> 'senderKey', ?4, value ->> 'replyUntil',
    'text', value ->> 'correlation', ?4, ?4
  FROM json_each(?1) WHERE true
  ON CONFLICT (incoming_id) DO NOTHING
`;

const reconcile = `
  WITH events AS (
    SELECT value ->> 'id' AS reply_id, value ->> 'senderKey' AS sender_key,
      value ->> 'correlation' AS correlation_id, value ->> 'rank' AS rank,
      value ->> 'status' AS delivery, value ->> 'code' AS code
    FROM json_each(?1)
  ), ranked AS (
    SELECT queue.incoming_id, events.*,
      ROW_NUMBER() OVER (PARTITION BY queue.incoming_id ORDER BY events.rank DESC, events.reply_id) AS priority
    FROM whatsapp_outbox AS queue JOIN events ON
      (queue.reply_id = events.reply_id OR (queue.reply_id IS NULL AND queue.correlation_id = events.correlation_id))
      AND queue.sender_key = events.sender_key
    WHERE queue.waba_id = ?2 AND queue.phone_number_id = ?3 AND queue.attempts > 0
      AND (queue.status IN ('sending', 'ambiguous', 'accepted') OR (queue.status = 'failed' AND queue.reply_id IS NOT NULL))
  )
  UPDATE whatsapp_outbox AS queue SET
    reply_id = ranked.reply_id, delivery_status = ranked.delivery,
    status = CASE WHEN ranked.delivery = 'failed' THEN 'failed' ELSE 'accepted' END,
    error_code = ranked.code, updated_at = ?4
  FROM ranked
  WHERE queue.incoming_id = ranked.incoming_id AND ranked.priority = 1
    AND ranked.rank > CASE queue.delivery_status
      WHEN 'read' THEN 4 WHEN 'delivered' THEN 3 WHEN 'failed' THEN 2 WHEN 'sent' THEN 1 ELSE 0 END
`;

export async function persistNotification(config, { messages, statuses }, now) {
  const statements = [];
  for (const [sql, records] of [[insertMessages, messages], [reconcile, statuses]]) {
    for (let start = 0; start < records.length; start += 2000) {
      const chunk = JSON.stringify(records.slice(start, start + 2000));
      statements.push(config.db.prepare(sql).bind(chunk, config.wabaId, config.phoneId, now));
    }
  }
  if (!statements.length) return;
  const results = await config.db.batch(statements);
  if (results.length !== statements.length || results.some(result => !result.success)) throw new Error('WhatsApp storage unavailable');
}

async function maintainQueue(config, now) {
  const result = await config.db.prepare(`
    UPDATE whatsapp_outbox SET
      status = CASE status WHEN 'sending' THEN 'ambiguous' ELSE 'expired' END,
      error_code = CASE status WHEN 'sending' THEN 'interrupted_send' ELSE 'window_closed' END,
      updated_at = ?3
    WHERE waba_id = ?1 AND phone_number_id = ?2
      AND ((status = 'sending' AND attempted_at <= ?4) OR (status = 'pending' AND reply_until <= ?5))
  `).bind(config.wabaId, config.phoneId, now, now - staleAfter, now + graphTimeout).run();
  if (!result.success) throw new Error('WhatsApp storage unavailable');
}

function claim(config, senderKeys, now) {
  return config.db.prepare(`
    UPDATE whatsapp_outbox SET status = 'sending', attempts = attempts + 1,
      attempted_at = ?3, updated_at = ?3, error_code = NULL
    WHERE incoming_id = (
      SELECT incoming_id FROM whatsapp_outbox
      WHERE waba_id = ?1 AND phone_number_id = ?2 AND status = 'pending'
        AND next_attempt_at <= ?3 AND reply_until > ?4 AND attempts < ?5
        AND sender_key IN (SELECT value FROM json_each(?6))
      ORDER BY next_attempt_at, received_at, incoming_id LIMIT 1
    ) AND status = 'pending'
    RETURNING incoming_id, sender_key, reply_until, correlation_id, attempts
  `).bind(config.wabaId, config.phoneId, now, now + graphTimeout, maxAttempts, senderKeys).first();
}

async function finish(config, job, outcome, now) {
  let status = outcome.state;
  let nextAttempt = now;
  if (status === 'retry') {
    nextAttempt += Math.max(30_000 * 2 ** (job.attempts - 1), outcome.delay);
    status = job.attempts >= maxAttempts ? 'failed'
      : nextAttempt + graphTimeout >= job.reply_until ? 'expired' : 'pending';
  }
  const result = await config.db.prepare(`
    UPDATE whatsapp_outbox SET status = ?3, reply_id = ?4, error_code = ?5,
      next_attempt_at = ?6, updated_at = ?7
    WHERE incoming_id = ?1 AND attempts = ?2 AND status IN ('sending', 'ambiguous')
  `).bind(job.incoming_id, job.attempts, status, outcome.id ?? null, outcome.code ?? null, nextAttempt, now).run();
  if (!result.success) throw new Error('WhatsApp storage unavailable');
}

export async function drainOutbox(config, requestUpstream = fetch, clock = Date.now) {
  const recipientByKey = new Map(Array.from(config.senderKeys, ([number, key]) => [key, number]));
  const senderKeys = JSON.stringify([...recipientByKey.keys()]);
  await maintainQueue(config, clock());
  let processed = 0;
  for (; processed < claimBatchSize; processed++) {
    const job = await claim(config, senderKeys, clock());
    if (!job) break;
    const outcome = await sendText(config, {
      to: recipientByKey.get(job.sender_key), replyTo: job.incoming_id, replyUntil: job.reply_until,
      correlationId: job.correlation_id, text: testReply
    }, requestUpstream, clock());
    await finish(config, job, outcome, clock());
  }
  return processed;
}
