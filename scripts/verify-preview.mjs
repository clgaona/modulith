import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4317';
const candidates = [process.env.BROWSER_EXECUTABLE, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const executablePath = candidates.find(existsSync);
assert.ok(executablePath, 'Set BROWSER_EXECUTABLE to an installed Chromium browser.');
const browser = await chromium.launch({ executablePath, headless: true });
const output = join(process.cwd(), 'artifacts');
mkdirSync(output, { recursive: true });
const collections = [
  { id: 'esencial', slug: 'esencial', name: 'Modulith Esencial', title: 'ESENCIAL', bedrooms: 1, image: 'esencial-dollhouse-v3', investment: '$275.000.000*' },
  { id: 'contemporanea', slug: 'superior', name: 'Modulith Superior', title: 'SUPERIOR', bedrooms: 2, image: 'superior-dollhouse-v2', investment: '$545.000.000*' },
  { id: 'signature', slug: 'insignia', name: 'Modulith Insignia', title: 'INSIGNIA', bedrooms: 3, image: 'insignia-dollhouse-v2', investment: '$1.150.000.000*' },
  { id: 'custom', slug: 'a-tu-medida', name: 'A tu medida', title: 'A TU MEDIDA', image: 'modulith-a-tu-medida-final', investment: 'Por estimar' },
];
const whatsappNumberURL = 'https://wa.me/573128408821';
const whatsappURL = `${whatsappNumberURL}?text=Hola%2C%20quiero%20hablar%20sobre%20mi%20proyecto%20de%20vivienda%20con%20Modulith`;
const report = { base, checked: [], home: [], collections: [], staticOnly: false, noJS: false, issues: [] };

async function verifyApprovedQuiz(page, collection, width) {
  const { id, name, bedrooms } = collection;
  const card = page.locator(`a[data-collection-choice="${id}"]`);
  if (width <= 700) {
    await card.locator('img').tap();
  } else if (width >= 1200) {
    await page.locator('#quiz-title').focus();
    for (let index = 0; index <= collections.indexOf(collection); index++) await page.keyboard.press('Tab');
    assert.equal(await card.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true);
    assert.equal(await card.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    await page.keyboard.press('Enter');
  } else {
    await card.locator('.collection-investment').click();
  }
  assert.equal(await page.locator('#quiz-collection-name').innerText(), name);
  const custom = id === 'custom';
  const total = custom ? 8 : 6;
  const next = page.locator('#quiz-next');
  const back = page.locator('#quiz-back');
  async function verifyStep(number, title) {
    assert.equal(await page.locator('#quiz-question').innerText(), title);
    assert.equal(await page.locator('#quiz-step-count').innerText(), `Pregunta ${number} de ${total}`);
    assert.deepEqual(await page.locator('#quiz-progress').evaluate(progress => [progress.value, progress.max]), [number, total]);
    assert.equal(await next.locator('span').first().innerText(), number === total ? 'Ver mi resumen' : 'Continuar');
  }
  if (custom) {
    await verifyStep(1, '¿Qué te gustaría hacer?');
    await page.getByLabel('Diseñar y construir mi casa', { exact: true }).check();
    await next.click();
  }
  await verifyStep(custom ? 2 : 1, '¿Ya tienes el lote?');
  await next.click();
  assert.match(await page.locator('#quiz-question-error').innerText(), /Selecciona una opción/);
  await page.getByLabel('Sí, ya es mío', { exact: true }).check();
  await next.click();
  await verifyStep(custom ? 3 : 2, '¿Dónde estaría el proyecto?');
  await back.click();
  assert.equal(await page.getByLabel('Sí, ya es mío', { exact: true }).isChecked(), true);
  await next.click();
  await page.locator('#quiz-options').getByLabel('Ciudad o municipio', { exact: true }).fill('Ciudad de prueba');
  await page.locator('#quiz-options').getByLabel('Departamento', { exact: true }).fill('Departamento de prueba');
  await next.click();
  if (custom) {
    await verifyStep(4, '¿Con qué cuentas para el diseño?');
    await page.getByLabel('Ideas, bocetos o referencias', { exact: true }).check();
    await next.click();
  }
  await verifyStep(custom ? 5 : 3, '¿Cómo es el terreno?');
  await page.getByLabel('Ondulado', { exact: true }).check();
  await next.click();
  await verifyStep(custom ? 6 : 4, custom ? '¿Cómo imaginas tu casa?' : `¿Cómo prefieres los espacios de ${name.replace('Modulith ', '')}?`);
  assert.equal(await page.locator('#quiz-collection-name').innerText(), name);
  if (custom) {
    assert.equal(await page.locator('.quiz-counter').count(), 5);
    for (let change = 0; change < 3; change++) await page.getByRole('button', { name: 'Aumentar habitaciones' }).click();
    for (let change = 0; change < 2; change++) await page.getByRole('button', { name: 'Aumentar niveles' }).click();
  } else {
    await page.getByLabel('Habitaciones y estudio', { exact: true }).selectOption('with_study');
    if (id !== 'esencial') await page.getByLabel('Niveles', { exact: true }).selectOption('2');
    else assert.equal(await page.getByLabel('Niveles', { exact: true }).count(), 0);
  }
  await next.click();
  await verifyStep(total - 1, '¿Qué estilo te atrae más?');
  await back.click();
  if (custom) assert.equal(await page.locator('#quiz-custom-bedrooms').innerText(), '3');
  else assert.equal(await page.getByLabel('Habitaciones y estudio', { exact: true }).inputValue(), 'with_study');
  await next.click();
  assert.equal(await page.locator('.quiz-option-image').count(), 5);
  assert.equal(await page.locator('#quiz-options').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 1);
  await page.getByRole('radio', { name: 'Contemporáneo', exact: true }).check();
  await next.click();
  await verifyStep(total, '¿Qué materiales te gustaría que tuvieran más presencia?');
  assert.equal(await page.locator('.quiz-option-image').count(), 5);
  await page.getByRole('checkbox', { name: 'Madera y tonos cálidos', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Piedra y texturas naturales', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Metal y vidrio', exact: true }).click();
  assert.equal(await page.getByRole('checkbox', { name: 'Metal y vidrio', exact: true }).isChecked(), false);
  assert.match(await page.locator('#quiz-material-hint').innerText(), /hasta dos/);
  await next.click();
  assert.equal(await page.locator('#empieza').getAttribute('data-quiz-view'), 'result');
  const result = await page.locator('#quiz-result-context').innerText();
  assert.ok(result.startsWith(name));
  assert.match(result, /Contemporáneo.*Madera.*Piedra/);
  const rooms = bedrooms ?? 3;
  assert.match(result, new RegExp(` · ${id === 'esencial' ? '1 nivel' : '2 niveles'} · ${rooms} ${rooms === 1 ? 'habitación' : 'habitaciones'}`));
  assert.equal(await page.locator('#quiz-result-title').innerText(), 'Así imaginamos tu proyecto.');
  assert.doesNotMatch(await page.locator('.quiz-result').innerText(), /Tu primera dirección|Una base para revisar|Pendiente de (generar|estimar|entrega)/);
  assert.deepEqual(await page.locator('[data-concept-slot] h4').allTextContents(), ['Render conceptual', 'Planta conceptual', 'Estimación preliminar de inversión', 'Ruta inicial']);
  await page.locator('.quiz-profile summary').click();
  assert.equal(await page.locator('#quiz-result-profile dd').first().innerText(), name);
  assert.equal(await page.locator('[data-concept-slot]').count(), 4);
  assert.equal(await page.locator('[data-quiz-pane="result"] img').count(), 0);
  assert.deepEqual(await page.locator('[data-concept-slot]').evaluateAll(slots => slots.map(slot => slot.dataset.projectCollection)), Array(4).fill(id));
  const profile = await page.locator('#quiz-result-profile dt').allTextContents();
  assert.equal(profile.includes('Tu idea'), custom);
  assert.equal(profile.includes('Diseño actual'), custom);
  const measure = width === 390 || width === 1440;
  if (measure) {
    await page.locator('.quiz-profile summary').click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator('[data-quiz-pane="result"]').screenshot({ path: join(output, `quiz-resumen-${width}.png`) });
  }
  if (custom) {
    await page.locator('#quiz-change-collection').click();
    await page.locator('a[data-collection-choice="esencial"]').click();
    assert.equal(await page.locator('#quiz-step-count').innerText(), 'Pregunta 1 de 6');
    assert.equal(await page.getByLabel('Sí, ya es mío', { exact: true }).isChecked(), true);
    await back.click();
    await card.click();
    await verifyStep(1, '¿Qué te gustaría hacer?');
    assert.equal(await page.locator('#quiz-options input:checked').count(), 0);
  }
  if (!measure) return;
  await page.locator('#quiz-receive').click();
  assert.equal(await page.locator('#quiz-submit').isDisabled(), true);
  assert.equal(await page.locator('#quiz-consent').isChecked(), false);
  assert.doesNotMatch(await page.locator('#quiz-contact').innerText(), /Envío no disponible/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.locator('#quiz-contact').screenshot({ path: join(output, `quiz-contacto-${width}.png`) });
  const privacy = page.locator('#quiz-contact a[href="/privacidad/"]');
  assert.equal(await privacy.count(), 1);
  const [policyPage] = await Promise.all([page.waitForEvent('popup'), privacy.click()]);
  await policyPage.waitForURL(`${base}/privacidad/`);
  assert.equal(await policyPage.locator('h1').innerText(), 'Política de Tratamiento de Datos Personales');
  await policyPage.close();
  await page.locator('#quiz-name').focus();
  await page.locator('#quiz-email').focus();
  assert.equal(await page.locator('#quiz-name-error').isVisible(), true);
  await page.locator('#quiz-name').fill('Prueba Sintetica');
  assert.equal(await page.locator('#quiz-name-error').isVisible(), false);
  await page.locator('#quiz-email').fill('prueba@example.com');
  await page.locator('#quiz-whatsapp').fill('+57 300 000 0000');
  await page.locator('#quiz-timing').selectOption('6_12');
  assert.equal(await page.locator('#quiz-contact-city').inputValue(), 'Ciudad de prueba');
  assert.equal(await page.locator('#quiz-contact-department').inputValue(), 'Departamento de prueba');
  await page.locator('#quiz-consent').check();
  await page.getByRole('button', { name: 'Volver a mi resumen' }).click();
  assert.equal(await page.locator('#quiz-result-context').innerText(), result);
  await page.locator('#quiz-receive').click();
  assert.equal(await page.locator('#quiz-name').inputValue(), 'Prueba Sintetica');
  assert.equal(await page.locator('#quiz-timing').inputValue(), '6_12');
  assert.equal(await page.locator('#quiz-consent').isChecked(), true);
  const postAttempts = [];
  page.on('request', request => { if (request.method() === 'POST') postAttempts.push(request.url()); });
  await page.locator('#quiz-whatsapp').press('Enter');
  await page.locator('#quiz-contact').evaluate(form => form.requestSubmit());
  assert.equal(await page.locator('#quiz-submit').isDisabled(), true);
  assert.equal(await page.locator('#empieza').getAttribute('data-quiz-view'), 'contact');
  assert.deepEqual(postAttempts, []);
}

async function verifyCollectionCards(page, width) {
  const cards = page.locator('a.quiz-collection');
  assert.equal(await cards.count(), 4);
  const columns = width <= 700 ? 1 : width < 1200 ? 2 : 4;
  assert.equal(await page.locator('.quiz-collections').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), columns);
  for (const [index, collection] of collections.entries()) {
    const card = cards.nth(index);
    assert.equal(await card.locator('h3').innerText(), collection.title);
    assert.equal(await card.locator('.collection-investment > p').innerText(), collection.investment);
    const image = card.locator('img');
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(el => el.decode());
    const rendered = await image.evaluate(el => ({
      source: new URL(el.currentSrc).pathname,
      ratio: el.naturalWidth / el.naturalHeight,
      width: el.clientWidth,
      height: el.clientHeight,
      fit: getComputedStyle(el).objectFit
    }));
    assert.ok(rendered.source.startsWith(`/assets/${collection.image}`), rendered.source);
    assert.ok(Math.abs(rendered.ratio - 4 / 3) < .01, 'Browser intrinsic dimensions may round at a responsive density');
    assert.ok(Math.abs(rendered.width * .75 - rendered.height) <= 1);
    assert.equal(rendered.fit, 'contain');
    assert.equal(await card.getAttribute('href'), `?coleccion=${collection.slug}#empieza`);
    assert.equal(await card.getAttribute('data-collection-choice'), collection.id);
    assert.equal(await card.locator('a, button, input, [tabindex]').count(), 0);
    assert.ok((await card.boundingBox()).height >= 44);
  }
  if (columns === 4) {
    const prices = await cards.locator('.collection-investment').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().top));
    assert.ok(Math.max(...prices) - Math.min(...prices) <= 1, 'The desktop prices should align');
  }
  await page.locator('#empieza').screenshot({
    path: join(output, `colecciones-interactivas-${width}.png`),
    style: '.skip-link:not(:focus) { visibility: hidden !important; }'
  });
  report.collections.push({ width, columns, images: 4 });
}

async function verifyWhatsAppNavigation(page, width) {
  await page.context().route('https://wa.me/**', route => route.fulfill({ body: 'WhatsApp navigation intercepted' }));
  for (const { path, selector, url = whatsappURL } of [
    { path: '/', selector: '.hero-actions .action-primary' },
    { path: '/', selector: '#conversemos .closing-action' },
    { path: '/', selector: '#footer .footer-contact a' },
    { path: '/privacidad/', selector: '.policy-content a[href^="https://wa.me/"]', url: whatsappNumberURL },
    { path: '/preview/editorial/claridad/', selector: '.hero-actions .button-primary' },
  ]) {
    await page.goto(`${base}${path}`);
    const link = page.locator(selector);
    const [request] = await Promise.all([
      page.waitForRequest(request => new URL(request.url()).hostname === 'wa.me'),
      width <= 700 ? link.tap() : link.click(),
    ]);
    assert.equal(request.url(), url);
    await page.waitForURL(url);
  }
}

async function verifyCaptureRetry(page) {
  const posts = [];
  let configurationChecks = 0;
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', route => route.fulfill({
    contentType: 'text/javascript',
    body: `window.turnstile = {
      render(selector, options) {
        this.options = options;
        this.renders = (this.renders || 0) + 1;
        if (this.renders > 1) options.callback('local-fixture-token');
        return 'fixture-widget';
      },
      reset() { this.options.callback('local-fixture-token'); },
      remove() { this.options = undefined; }
    };`
  }));
  await page.route('**/api/contacto', async route => {
    if (route.request().method() === 'GET') {
      configurationChecks++;
      return route.fulfill({ json: { ok: true, status: 'ready', sitekey: 'fixture-sitekey', policy_version: '1.2' } });
    }
    const payload = route.request().postDataJSON();
    posts.push(payload);
    if (posts.length === 1) return route.fulfill({ status: 503, json: { ok: false, code: 'unavailable' } });
    return route.fulfill({ json: { ok: true, status: 'received', reference: payload.attempt_id } });
  });
  await page.goto(`${base}/?coleccion=esencial#empieza`);
  const options = page.locator('#quiz-options');
  const next = page.locator('#quiz-next');
  await options.locator('input[value="owned"]').check();
  await next.click();
  await options.locator('input[type=checkbox]').check();
  await next.click();
  await options.locator('input[value="flat"]').check();
  await next.click();
  await options.locator('select').selectOption('with_study');
  await next.click();
  await options.locator('input[value="minimal"]').check();
  await next.click();
  await options.locator('input[value="wood"]').check();
  await next.click();
  await page.locator('#quiz-receive').click();
  const submit = page.getByRole('button', { name: 'Enviar mi solicitud' });
  assert.equal(await submit.isDisabled(), true);
  await page.locator('#quiz-name').fill('Prueba Modulith');
  await page.locator('#quiz-email').fill('invalid');
  await page.locator('#quiz-whatsapp').fill('+573000000000');
  await page.locator('#quiz-contact-city').fill('Ciudad de prueba');
  await page.locator('#quiz-contact-department').fill('Departamento de prueba');
  await page.waitForFunction(() => Boolean(window.turnstile?.options));
  await page.evaluate(() => window.turnstile.options.callback('local-fixture-token'));
  assert.equal(await submit.isDisabled(), true);
  await page.locator('#quiz-email').fill('modulith@example.com');
  assert.equal(await submit.isDisabled(), true);
  assert.equal(posts.length, 0);
  await page.locator('#quiz-consent').check();
  assert.equal(await submit.isEnabled(), true);
  await page.evaluate(() => window.turnstile.options['expired-callback']());
  assert.equal(await submit.isDisabled(), true);
  await page.evaluate(() => window.turnstile.options.callback('local-fixture-token'));
  assert.equal(await submit.isEnabled(), true);
  assert.equal(await page.getByText('Volver a cargar la verificación', { exact: true }).count(), 0);
  assert.equal(await page.getByText('Por ahora puedes contactarnos por WhatsApp.', { exact: true }).count(), 0);
  await submit.click();
  await page.getByText(/No pudimos confirmar la recepción/).waitFor({ state: 'visible' });
  assert.equal(await page.locator('#quiz-name').inputValue(), 'Prueba Modulith');
  assert.equal(await page.locator('#quiz-received-title').isVisible(), false);
  await submit.click();
  await page.getByRole('heading', { name: '¡Recibimos tu solicitud!' }).waitFor({ state: 'visible' });
  assert.equal(posts.length, 2);
  assert.equal(configurationChecks, 2);
  assert.equal(posts[0].attempt_id, posts[1].attempt_id);
  assert.equal(posts[1].brief.program.bedrooms, 1);
  assert.equal(posts[1].consent.authorized, true);
  assert.equal(posts[1].consent.version, '1.2');
  const homeLink = page.getByRole('link', { name: 'Volver al inicio' });
  assert.equal(await homeLink.getAttribute('href'), '/');
  await homeLink.press('Enter');
  await page.waitForURL(`${base}/`);
  assert.equal(await page.locator('#hero-title').isVisible(), true);
  assert.ok(await page.evaluate(() => scrollY < 2));
  assert.equal(posts.length, 2, 'Returning home must not submit another request');
}

try {
  for (const direction of ['editorial', 'mineral']) for (const headline of ['claridad', 'diseno', 'tranquilidad']) {
    for (const width of [320, 390, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 1100 : 1000 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      const remoteRequests = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (request) => { if (!request.url().startsWith(base)) remoteRequests.push(request.url()); });
      const response = await page.goto(`${base}/preview/${direction}/${headline}/`, { waitUntil: 'networkidle' });
      assert.equal(response.status(), 200);
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, `Horizontal overflow: ${direction}/${headline} @ ${width}`);
      assert.equal(await page.locator('h1').count(), 1);
      assert.equal(await page.locator('.hero-visual figcaption').isVisible(), true);
      assert.equal(await page.locator('form, input').count(), 0);
      assert.deepEqual(errors, []);
      assert.deepEqual(remoteRequests, []);
      const typography = await page.evaluate(() => ({
        heading: getComputedStyle(document.querySelector('h1')).fontFamily,
        serifLoaded: document.fonts.check('400 16px "Source Serif 4"'),
        sansLoaded: document.fonts.check('400 16px "Inter"'),
      }));
      if (direction === 'editorial') assert.equal(typography.serifLoaded, true);
      else assert.ok(typography.heading.includes('Inter'));
      assert.equal(typography.sansLoaded, true);
      if (width === 390 || width === 1440) {
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        const violations = axe.violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map((node) => node.target) }));
        if (violations.length) report.issues.push({ direction, headline, width, violations });
        await page.screenshot({ path: join(output, `${direction}-${headline}-${width}.png`), fullPage: true });
        await page.screenshot({ path: join(output, `${direction}-${headline}-${width}-hero.png`) });
      }
      if (width === 390) {
        await page.locator('.mobile-menu summary').click();
        assert.equal(await page.locator('.mobile-menu').getAttribute('open'), '');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.mobile-menu').getAttribute('open'), null);
        assert.equal(await page.locator('.mobile-menu summary').evaluate((el) => el === document.activeElement), true);
        await page.locator('.variant-controls summary').click();
        const other = direction === 'editorial' ? 'mineral' : 'editorial';
        const link = page.locator(`.variant-panel a[href="/preview/${other}/${headline}/"]`);
        assert.equal(await link.isVisible(), true);
        const panelOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        assert.equal(panelOverflow, false);
      }
      report.checked.push({ direction, headline, width, typography, overflow });
      console.log(`OK ${direction}/${headline} @ ${width}px`);
      await context.close();
    }
  }
  const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
  for (const [index, width] of widths.entries()) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', hasTouch: width <= 700 });
    const page = await context.newPage();
    const errors = [];
    const failedResources = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('requestfailed', (request) => failedResources.push(request.url()));
    page.on('response', (response) => {
      const unavailableCapture = new URL(response.url()).pathname === '/api/contacto' &&
        response.request().method() === 'GET' && [404, 503].includes(response.status());
      if (response.status() >= 400 && !unavailableCapture) failedResources.push(response.url());
    });
    const response = await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    assert.equal(response.status(), 200);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('.hero-media img').isVisible(), true);
    assert.equal(await page.locator('[data-process-step]').count(), 8);
    assert.equal(await page.locator('.faq-item').count(), 12);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://modulith.com.co/');
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
    for (const href of await page.locator('a[href^="#"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
      if (href === '#') continue;
      assert.equal(await page.locator(href).count(), 1, `Missing anchor: ${href}`);
    }
    for (const selector of ['.hero-actions .action-primary', '#conversemos .closing-action', '#footer .footer-contact a']) {
      assert.equal(await page.locator(selector).getAttribute('href'), whatsappURL);
    }
    assert.equal(await page.locator('#destination-dialog, a[href="/contacto/"]').count(), 0);
    await page.locator('.hero-continue').click();
    assert.ok(page.url().endsWith('#como-funciona'));
    await page.goto(`${base}/`);
    await page.locator('.header-action').click();
    assert.ok(page.url().endsWith('#empieza'));
    await verifyCollectionCards(page, width);
    await verifyApprovedQuiz(page, collections[index % collections.length], width);
    assert.deepEqual(errors, []);
    assert.deepEqual(failedResources, []);
    if (width === 390 || width === 1440) {
      await page.goto(`${base}/`);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(output, `home-${width}.png`), fullPage: true });
    }
    report.home.push({ width, status: response.status(), errors, failedResources });
    await context.close();
    console.log(`OK Home / @ ${width}px`);
  }
  const page = await browser.newPage();
  for (const collection of collections) {
    await page.goto(`${base}/?coleccion=${collection.slug}#empieza`);
    assert.equal(await page.locator('#quiz-collection-name').innerText(), collection.name);
  }
  await page.goto(`${base}/?coleccion=desconocida#empieza`);
  assert.equal(await page.locator('a.quiz-collection').first().isVisible(), true);
  const firstCard = page.locator('a.quiz-collection').first();
  const outline = await firstCard.evaluate(el => getComputedStyle(el).borderColor);
  await firstCard.hover();
  await page.waitForFunction(initialBorder => {
    const card = document.querySelector('a.quiz-collection');
    const style = getComputedStyle(card);
    return style.transform !== 'none' && style.borderColor !== initialBorder &&
      getComputedStyle(card.querySelector('.collection-arrow')).transform !== 'none';
  }, outline);
  assert.notEqual(await firstCard.evaluate(el => getComputedStyle(el).borderColor), outline);
  assert.notEqual(await firstCard.locator('.collection-arrow').evaluate(el => getComputedStyle(el).transform), 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await firstCard.evaluate(el => getComputedStyle(el).transform), 'none');
  assert.equal(await firstCard.locator('.collection-arrow').evaluate(el => getComputedStyle(el).transform), 'none');
  await page.goto(`${base}/preview/`);
  assert.equal(await page.locator('.direction-card nav a').count(), 6);
  await page.locator('.direction-card nav a').first().click();
  assert.ok(page.url().endsWith('/preview/editorial/claridad/'));
  assert.equal(await page.locator('.hero-actions .button-primary').getAttribute('href'), whatsappURL);
  await page.locator('.hero-actions .text-link').click();
  assert.ok(page.url().endsWith('#preview-pendientes'));
  const runtime = await page.request.get(`${base}/api/runtime/`);
  assert.equal(runtime.status(), 404);
  report.staticOnly = true;
  const favicon = await page.request.get(`${base}/favicon.svg`);
  assert.equal(favicon.status(), 200);
  assert.match(favicon.headers()['content-type'], /image\/svg\+xml/);
  const missing = await page.request.get(`${base}/missing-preview-page/`);
  assert.equal(missing.status(), 404);
  assert.match(await missing.text(), /href="\/">Volver al inicio/);
  const disabledContact = await page.request.post(`${base}/api/contacto/`, { data: {} });
  assert.equal(disabledContact.ok(), false);
  await page.close();
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', hasTouch: width <= 700 });
    const interactionPage = await context.newPage();
    await verifyCaptureRetry(interactionPage);
    await verifyWhatsAppNavigation(interactionPage, width);
    await context.close();
    console.log(`OK WhatsApp navigation, lead receipt and return to homepage @ ${width}px`);
  }
  const noJS = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const staticPage = await noJS.newPage();
  await staticPage.goto(`${base}/preview/editorial/tranquilidad/`);
  assert.equal(await staticPage.locator('h1').isVisible(), true);
  await staticPage.locator('.mobile-menu summary').click();
  assert.equal(await staticPage.locator('.mobile-menu nav').isVisible(), true);
  await staticPage.locator('.mobile-menu a[href="#servicios"]').click();
  assert.ok(staticPage.url().endsWith('#servicios'));
  for (const [path, label, heading] of [
    ['/privacidad/', 'Política de privacidad', 'Política de Tratamiento de Datos Personales'],
    ['/terminos-y-condiciones/', 'Términos y condiciones', 'Términos y condiciones'],
    ['/eliminacion-de-datos/', 'Eliminación de datos', 'Eliminación de datos personales']
  ]) {
    await staticPage.goto(base);
    const link = staticPage.locator('.site-footer').getByRole('link', { name: label, exact: true });
    assert.equal(await link.isVisible(), true);
    await link.click();
    assert.equal(new URL(staticPage.url()).pathname, path);
    assert.equal(await staticPage.getByRole('heading', { name: heading, level: 1, exact: true }).isVisible(), true);
    assert.equal(await staticPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, path);
  }
  await staticPage.getByRole('link', { name: 'Política de Tratamiento de Datos Personales', exact: true }).last().click();
  assert.equal(new URL(staticPage.url()).pathname, '/privacidad/');
  report.noJS = true;
  await noJS.close();
  assert.deepEqual(report.issues, [], 'Accessibility violations: see artifacts/preview-report.json');
  console.log('PASS: 24 legacy variants, 8 homepage widths, all four collection flows, anchors, no JS, static output, favicon, 404 and disabled capture.');
} finally {
  writeFileSync(join(output, 'preview-report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
