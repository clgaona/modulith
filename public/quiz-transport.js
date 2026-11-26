(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ModulithQuizTransport = factory();
})(typeof window === 'undefined' ? globalThis : window, () => {
  const turnstileScript = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  let widgetScript;

  function loadWidget() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    widgetScript ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = turnstileScript;
      script.async = true;
      const timeout = window.setTimeout(() => script.dispatchEvent(new Event('error')), 10000);
      script.addEventListener('load', () => {
        window.clearTimeout(timeout);
        if (window.turnstile) resolve(window.turnstile);
        else script.dispatchEvent(new Event('error'));
      }, { once: true });
      script.addEventListener('error', () => {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error('Turnstile unavailable'));
      }, { once: true });
      document.head.append(script);
    }).catch(error => { widgetScript = undefined; throw error; });
    return widgetScript;
  }

  function create({ endpoint, request = globalThis.fetch } = {}) {
    async function call(options) {
      if (endpoint !== '/api/contacto') return { ok: false, code: 'disabled' };
      try {
        const response = await request(endpoint, {
          ...options, redirect: 'error', credentials: 'omit', cache: 'no-store',
          signal: AbortSignal.timeout(options.method === 'GET' ? 10000 : 32000)
        });
        if (options.method === 'GET' && response.status === 404) return { ok: false, code: 'disabled' };
        if (!response.headers.get('content-type')?.startsWith('application/json')) return { ok: false, code: 'unavailable' };
        const data = await response.json();
        return { ...data, ok: response.ok && data.ok === true };
      } catch {
        return { ok: false, code: 'unavailable' };
      }
    }
    return {
      configuration: () => call({ method: 'GET' }),
      submit: payload => call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
      loadWidget
    };
  }
  return { create };
});
