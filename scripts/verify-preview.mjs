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
  await page.getByLabel('Diseñar y construir mi casa', { exact: true }).check();
  await page.locator('#quiz-next').click();
  await page.locator('#quiz-back').click();
  assert.equal(await page.getByLabel('Diseñar y construir mi casa', { exact: true }).isChecked(), true);
  await page.locator('#quiz-next').click();
  await page.getByLabel('Sí, ya es mío', { exact: true }).check();
  await page.locator('#quiz-next').click();
  await page.locator('#quiz-options').getByLabel('Ciudad o municipio', { exact: true }).fill('Ciudad de prueba');
  await page.locator('#quiz-options').getByLabel('Departamento', { exact: true }).fill('Departamento de prueba');
  await page.locator('#quiz-next').click();
  await page.getByLabel('Voy a empezar de cero', { exact: true }).check();
  await page.locator('#quiz-next').click();
  await page.getByLabel('Ondulado', { exact: true }).check();
  await page.locator('#quiz-next').click();
  assert.equal(await page.locator('#quiz-collection-name').innerText(), name);
  if (id === 'custom') {
    assert.equal(await page.locator('.quiz-counter').count(), 5);
  } else {
    await page.getByLabel('Habitaciones y estudio', { exact: true }).selectOption('with_study');
    if (id !== 'esencial') await page.getByLabel('Niveles', { exact: true }).selectOption('2');
  }
  await page.locator('#quiz-next').click();
  assert.equal(await page.locator('.quiz-option-image').count(), 5);
  assert.equal(await page.locator('#quiz-options').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 1);
  await page.getByRole('radio', { name: 'Contemporáneo', exact: true }).check();
  await page.locator('#quiz-next').click();
  assert.equal(await page.locator('.quiz-option-image').count(), 5);
  await page.getByRole('checkbox', { name: 'Madera y tonos cálidos', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Piedra y texturas naturales', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Metal y vidrio', exact: true }).click();
  assert.equal(await page.getByRole('checkbox', { name: 'Metal y vidrio', exact: true }).isChecked(), false);
  assert.match(await page.locator('#quiz-material-hint').innerText(), /hasta dos/);
  await page.locator('#quiz-next').click();
  assert.equal(await page.locator('#empieza').getAttribute('data-quiz-view'), 'result');
  const result = await page.locator('#quiz-result-context').innerText();
  assert.ok(result.startsWith(name));
  assert.match(result, /Contemporáneo.*Madera.*Piedra/);
  if (bedrooms) assert.ok(result.includes(`${bedrooms} ${bedrooms === 1 ? 'habitación' : 'habitaciones'}`));
  assert.ok((await page.locator('#quiz-concept-summary').innerText()).startsWith(name));
  await page.locator('.quiz-profile summary').click();
  assert.equal(await page.locator('#quiz-result-profile dd').first().innerText(), name);
  assert.equal(await page.locator('[data-concept-slot]').count(), 4);
  assert.equal(await page.locator('[data-quiz-pane="result"] img').count(), 0);
  assert.deepEqual(await page.locator('[data-concept-slot]').evaluateAll(slots => slots.map(slot => slot.dataset.projectCollection)), Array(4).fill(id));
  if (id !== 'contemporanea') return;
  await page.locator('#quiz-receive').click();
  await page.locator('#quiz-submit').click();
  assert.equal(await page.locator('#quiz-name-error').isVisible(), true);
  await page.locator('#quiz-name').fill('Prueba Sintetica');
  await page.locator('#quiz-email').fill('prueba@example.com');
  await page.locator('#quiz-whatsapp').fill('+57 300 000 0000');
  await page.locator('#quiz-timing').selectOption('6_12');
  assert.equal(await page.locator('#quiz-contact-city').inputValue(), 'Ciudad de prueba');
  assert.equal(await page.locator('#quiz-contact-department').inputValue(), 'Departamento de prueba');
  await page.locator('#quiz-consent').check();
  await page.locator('#quiz-submit').click();
  await page.locator('#quiz-submit-error').waitFor({ state: 'visible' });
  assert.match(await page.locator('#quiz-submit-error').innerText(), /no recibe solicitudes/);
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
    page.on('response', (response) => { if (response.status() >= 400) failedResources.push(response.url()); });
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
    await page.locator('.hero-actions .action-primary').click();
    assert.equal(await page.locator('#destination-dialog').isVisible(), true);
    assert.equal(await page.locator('#destination-path').innerText(), '/contacto/');
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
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
  await page.waitForFunction(() => getComputedStyle(document.querySelector('a.quiz-collection')).transform !== 'none');
  assert.notEqual(await firstCard.evaluate(el => getComputedStyle(el).borderColor), outline);
  assert.notEqual(await firstCard.locator('.collection-arrow').evaluate(el => getComputedStyle(el).transform), 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await firstCard.evaluate(el => getComputedStyle(el).transform), 'none');
  assert.equal(await firstCard.locator('.collection-arrow').evaluate(el => getComputedStyle(el).transform), 'none');
  await page.goto(`${base}/preview/`);
  assert.equal(await page.locator('.direction-card nav a').count(), 6);
  await page.locator('.direction-card nav a').first().click();
  assert.ok(page.url().endsWith('/preview/editorial/claridad/'));
  await page.locator('.button-primary').click();
  assert.ok(page.url().endsWith('#preview-pendientes'));
  const runtime = await page.request.get(`${base}/api/runtime/`);
  assert.equal(runtime.status(), 404);
  report.staticOnly = true;
  const favicon = await page.request.get(`${base}/favicon.svg`);
  assert.equal(favicon.status(), 200);
  assert.match(favicon.headers()['content-type'], /image\/svg\+xml/);
  const missing = await page.request.get(`${base}/missing-preview-page/`);
  assert.equal(missing.status(), 404);
  const disabledContact = await page.request.post(`${base}/api/contacto/`, { data: {} });
  assert.equal(disabledContact.ok(), false);
  await page.close();
  const noJS = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const staticPage = await noJS.newPage();
  await staticPage.goto(`${base}/preview/editorial/tranquilidad/`);
  assert.equal(await staticPage.locator('h1').isVisible(), true);
  await staticPage.locator('.mobile-menu summary').click();
  assert.equal(await staticPage.locator('.mobile-menu nav').isVisible(), true);
  await staticPage.locator('.mobile-menu a[href="#servicios"]').click();
  assert.ok(staticPage.url().endsWith('#servicios'));
  report.noJS = true;
  await noJS.close();
  assert.deepEqual(report.issues, [], 'Accessibility violations: see artifacts/preview-report.json');
  console.log('PASS: 24 legacy variants, 8 homepage widths, all four collection flows, anchors, no JS, static output, favicon, 404 and disabled capture.');
} finally {
  writeFileSync(join(output, 'preview-report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
