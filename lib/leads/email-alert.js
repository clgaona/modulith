const from = 'avisos@modulith.com.co';
const to = 'constructora.veta@gmail.com';

export async function sendLeadAlert(env, { id, collection, receivedAt }, requestUpstream) {
  const { LEAD_ALERT_ACCOUNT_ID: accountId, LEAD_ALERT_API_TOKEN: token } = env;
  if (!/^[\da-f]{32}$/i.test(accountId || '') || !token) {
    console.warn('modulith_lead_alert_failed', 'missing_config');
    return;
  }

  try {
    const response = await requestUpstream(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to,
        subject: 'Modulith · Nueva solicitud de vivienda',
        text: `Se registró una nueva solicitud de vivienda.\n\nFecha (UTC): ${receivedAt}\nColección: ${collection}\nIdentificador: ${id}`
      })
    });
    if (!response.ok) {
      console.warn('modulith_lead_alert_failed', 'http_error');
      return;
    }
    const { success, result } = await response.json();
    if (success !== true || ![result?.delivered, result?.queued].some(list => Array.isArray(list) && list.includes(to))) {
      console.warn('modulith_lead_alert_failed', 'delivery_rejected');
    }
  } catch {
    console.warn('modulith_lead_alert_failed', 'request_failed');
  }
}
