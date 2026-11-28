const insertLead = `
  INSERT INTO leads (
    id, received_at, last_interaction_at, name, email, email_key, whatsapp, municipality, department,
    collection, answers_json, brief_json, status, consent_authorized, consent_text, consent_method,
    policy_path, policy_version, policy_sha256, content_sha256
  )
  SELECT ?1, clock.utc, clock.utc, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'nuevo',
    ?11, ?12, ?13, ?14, ?15, ?16, ?17
  FROM lead_storage
  CROSS JOIN (SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AS utc) AS clock
  WHERE singleton = 1 AND environment = ?18
    AND NOT EXISTS (SELECT 1 FROM leads WHERE id = ?1)
    AND NOT EXISTS (
      SELECT 1 FROM leads WHERE received_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 minute')
      LIMIT 1 OFFSET 19
    )
    AND NOT EXISTS (
      SELECT 1 FROM leads
      WHERE (email_key = ?4 OR whatsapp = ?5)
        AND received_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour')
      LIMIT 1 OFFSET 2
    )
  ON CONFLICT (id) DO NOTHING
`;

export async function storageReady(db, environment) {
  const row = await db.prepare(`
    SELECT 1 AS ready FROM lead_storage
    WHERE singleton = 1 AND environment = ?
      AND EXISTS (SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'leads')
  `).bind(environment).first();
  return row?.ready === 1;
}

export async function saveLead(db, environment, record, fingerprint) {
  const { id, contact, answers, brief, consent } = record;
  // The limits, insert, and receipt lookup use the same transaction on D1.
  const [write, lookup] = await db.batch([
    db.prepare(insertLead).bind(
      id, contact.name, contact.email, contact.email.toLowerCase(), contact.whatsapp,
      contact.municipality, contact.department, brief.collection, JSON.stringify(answers),
      JSON.stringify(brief), Number(consent.authorized), consent.text, consent.method,
      consent.policy_path, consent.version, consent.policy_sha256, fingerprint, environment
    ),
    db.prepare(`
      SELECT leads.content_sha256, leads.received_at
      FROM lead_storage LEFT JOIN leads ON leads.id = ?1
      WHERE singleton = 1 AND environment = ?2
    `).bind(id, environment)
  ]);
  if (!write.success || !lookup.success || lookup.results.length !== 1) throw new Error('Storage unavailable');
  const { content_sha256: savedFingerprint, received_at: receivedAt } = lookup.results[0];
  if (savedFingerprint === null) return { code: 'rate_limited' };
  if (savedFingerprint !== fingerprint) return { code: 'conflict' };
  return { ok: true, status: 'received', reference: id, inserted: write.meta?.changes === 1, receivedAt };
}
