const from = 'avisos@modulith.com.co';
const to = 'constructora.veta@gmail.com';

// Log only locally defined codes, even when Cloudflare returns error details.
const apiErrors = new Map([
  [10001, 'api_invalid_payload'],
  [10002, 'api_internal_error'], [10003, 'api_not_implemented'], [10004, 'api_throttled'],
  [10100, 'api_auth_unavailable'], [10101, 'api_invalid_token'], [10102, 'api_permission_denied'],
  [10103, 'api_token_type'], [10105, 'api_account_not_entitled'],
  [10200, 'api_message_too_large'], [10201, 'api_missing_content_length'], [10202, 'api_invalid_message'],
  [10203, 'api_sending_disabled'], [10207, 'api_account_suspended'], [10208, 'api_recipient_restricted']
]);
const httpErrors = new Map([
  [400, 'api_bad_request'], [401, 'api_unauthorized'], [403, 'api_forbidden'],
  [404, 'api_not_found'], [429, 'api_throttled']
]);

export function leadAlertConfigurationIssue(env) {
  const { LEAD_ALERT_ACCOUNT_ID: accountId, LEAD_ALERT_API_TOKEN: token } = env;
  if (!accountId) return 'missing_account_id';
  if (!/^[\da-f]{32}$/i.test(accountId)) return 'invalid_account_id';
  if (!token) return 'missing_api_token';
  return null;
}

export async function sendLeadAlert(env, { id, collection, receivedAt }, requestUpstream, diagnostic) {
  const issue = leadAlertConfigurationIssue(env);
  if (issue) {
    console.warn('modulith_lead_alert_failed', issue);
    return;
  }
  const { LEAD_ALERT_ACCOUNT_ID: accountId, LEAD_ALERT_API_TOKEN: token } = env;

  try {
    if (diagnostic) console.info('modulith_lead_alert_trace', 'api_attempt_started');
    const response = await requestUpstream(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`, {
      method: 'POST',
      // Workers requires manual mode to prevent following redirects with credentials.
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to,
        subject: 'Modulith · Nueva solicitud de vivienda',
        text: `Se registró una nueva solicitud de vivienda.\n\nFecha (UTC): ${receivedAt}\nColección: ${collection}\nIdentificador: ${id}`
      })
    });
    if (response.status >= 300 && response.status < 400) {
      console.warn('modulith_lead_alert_failed', 'api_redirect');
      return;
    }
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.success === false) {
      const errors = Array.isArray(body?.errors) ? body.errors : [];
      const reason = errors.map(error => apiErrors.get(error?.code)).find(Boolean);
      console.warn('modulith_lead_alert_failed', reason ?? httpErrors.get(response.status) ?? 'api_error');
      return;
    }
    const { result } = body ?? {};
    const includesRecipient = list => Array.isArray(list) && list.includes(to);
    if (body?.success !== true) {
      console.warn('modulith_lead_alert_failed', 'invalid_api_response');
    } else if (includesRecipient(result?.delivered) || includesRecipient(result?.queued)) {
      if (diagnostic) console.info('modulith_lead_alert_trace', includesRecipient(result.delivered) ? 'api_delivered' : 'api_queued');
    } else {
      const reason = includesRecipient(result?.suppressed_recipients) ? 'recipient_suppressed'
        : includesRecipient(result?.permanent_bounces) ? 'recipient_bounced'
        : 'delivery_rejected';
      console.warn('modulith_lead_alert_failed', reason);
    }
  } catch (error) {
    console.warn('modulith_lead_alert_failed', error?.name === 'TimeoutError' ? 'api_timeout' : 'request_failed');
  }
}
