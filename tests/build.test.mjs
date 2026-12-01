import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const root = join(process.cwd(), 'dist');
const directions = ['editorial', 'mineral'];
const headlines = ['claridad', 'diseno', 'tranquilidad'];
const expected = {
  claridad: 'Tu casa empieza con decisiones claras.',
  diseno: 'Una mejor manera de diseñar y construir tu casa.',
  tranquilidad: 'Construir tu casa no debería convertirse en otro trabajo.',
};
const read = (path) => readFileSync(join(root, path), 'utf8');

test('six real HTML variants share all essential content except the selected headline', () => {
  let commonMain;
  for (const direction of directions) for (const headline of headlines) {
    const html = read(`preview/${direction}/${headline}/index.html`);
    assert.match(html, new RegExp(`data-direction="${direction}"`));
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.ok(html.includes(expected[headline]));
    assert.match(html, /Concepto ilustrativo\. No corresponde a una obra construida por Modulith\./);
    const main = html.match(/<main\b[\s\S]*?<\/main>/)[0].replace(/<h1\b[\s\S]*?<\/h1>/, '<h1>VARIANT</h1>');
    if (!commonMain) commonMain = main;
    assert.equal(main, commonMain, `${direction}/${headline} changed essential structure`);
  }
});

test('preview cannot capture data or load a tracker', () => {
  for (const direction of directions) for (const headline of headlines) {
    const html = read(`preview/${direction}/${headline}/index.html`);
    assert.match(html, /name="robots" content="noindex, nofollow"/);
    assert.doesNotMatch(html, /<form\b|<input\b|plausible\.io|googletagmanager|google-analytics/);
    assert.doesNotMatch(html, /<script[^>]+src="https?:/);
  }
  assert.match(read('robots.txt'), /Allow: \//);
  assert.doesNotMatch(read('robots.txt'), /Disallow:\s*\//);
});

test('comparison page links to every variant and the Home links have real local targets', () => {
  const index = read('preview/index.html');
  for (const direction of directions) for (const headline of headlines) {
    assert.ok(index.includes(`href="/preview/${direction}/${headline}/"`));
  }
  const home = read('index.html');
  const targets = new Set([...home.matchAll(/id="([^"]+)"/g)].map((match) => match[1]));
  for (const [, target] of home.matchAll(/href="#([^"]+)"/g)) assert.ok(targets.has(target), target);
});

test('every commercial contact action links directly to WhatsApp', () => {
  const filters = ['Conversemos sobre tu proyecto', 'Hablemos'];
  const expected = 'https://wa.me/573128408821?text=Hola%2C%20quiero%20hablar%20sobre%20mi%20proyecto%20de%20vivienda%20con%20Modulith';
  function verify(html, count) {
    const actions = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
      .filter(([, , content]) => filters.includes(content.replace(/<[^>]*>|↗/g, '').trim()));
    assert.equal(actions.length, count);
    for (const [, attributes] of actions) {
      assert.equal(attributes.match(/\bhref="([^"]+)"/)?.[1], expected);
      assert.doesNotMatch(attributes, /\bonclick=/i);
    }
    assert.doesNotMatch(html, /href="\/contacto\/?["?#]|Prototipo visual|Destino del MVP/);
  }
  verify(read('index.html'), 3);
  for (const direction of directions) for (const headline of headlines) {
    verify(read(`preview/${direction}/${headline}/index.html`), 1);
  }
});

test('the legal documents render with separate canonicals, policy links and no scripts', () => {
  for (const [slug, title] of [
    ['terminos-y-condiciones', 'Términos y condiciones'],
    ['eliminacion-de-datos', 'Eliminación de datos personales']
  ]) {
    const html = read(`${slug}/index.html`);
    assert.equal(html.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1], title);
    assert.ok(html.includes(`<link rel="canonical" href="https://modulith.com.co/${slug}/">`));
    assert.match(html, /href="\/privacidad\/"/);
    assert.doesNotMatch(html, /<script\b|<form\b/);
  }
});

test('all three legal links appear as navigable anchors in the static homepage footer', () => {
  const footer = read('index.html').match(/<footer\b[\s\S]*?<\/footer>/)[0];
  for (const [path, label] of [
    ['/privacidad/', 'Política de privacidad'],
    ['/terminos-y-condiciones/', 'Términos y condiciones'],
    ['/eliminacion-de-datos/', 'Eliminación de datos']
  ]) assert.ok(footer.includes(`<a href="${path}">${label}</a>`), path);
});

test('the legal pages consistently use the corporate contact and retain the privacy phone', () => {
  for (const slug of ['privacidad', 'terminos-y-condiciones', 'eliminacion-de-datos']) {
    const html = read(`${slug}/index.html`);
    assert.match(html, /href="mailto:contacto@modulith\.com\.co(?:\?[^\"]*)?"/);
    assert.match(html, /href="tel:\+573103964260"/);
    assert.doesNotMatch(html, /constructora\.veta@gmail\.com|(?:admin|cotizaciones)@modulith\.com\.co/i);
  }
});

test('the current privacy HTML matches its release fingerprint and preserves the 1.1 evidence', () => {
  const directory = 'docs/privacy-history';
  const { current, versions } = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  const privacy = read('privacidad/index.html');
  const hash = data => createHash('sha256').update(data).digest('hex');
  assert.equal(current.version, '1.2');
  assert.ok(privacy.includes(`<strong>Versión ${current.version}</strong>`));
  assert.equal(hash(privacy), current.htmlSha256);

  const previous = versions['1.1'];
  assert.equal(previous.htmlSha256, '50dcc0fa3bc2f5db7ec0105d2b525f53efe0b686bbfb86622ab9547cf85ee5be');
  assert.equal(previous.markdownSha256, 'a07a849c841151a7a78d420d6bc957dbb3acdcf87d6a0fd05a6d8dabd2502aae');
  const previousHTML = readFileSync(join(directory, previous.html));
  assert.equal(hash(previousHTML), previous.htmlSha256);
  assert.equal(hash(readFileSync(join(directory, previous.markdown))), previous.markdownSha256);
  assert.match(previousHTML.toString('utf8'), /<strong>Versión 1\.1<\/strong>/);
  assert.notEqual(current.htmlSha256, previous.htmlSha256);

  const originals = readFileSync(join(directory, previous.markdown), 'utf8');
  const source = readFileSync('src/approved/privacy.md', 'utf8');
  for (const section of [10, 13]) {
    const pattern = new RegExp(`^## ${section}\\. [\\s\\S]*?(?=^## ${section + 1}\\.)`, 'm');
    assert.ok(originals.match(pattern), `Historical section ${section} is present`);
    assert.equal(source.match(pattern)?.[0], originals.match(pattern)[0]);
  }
});

test('fonts are bundled locally with their licenses', () => {
  const files = readdirSync(join(root, '_astro'));
  assert.ok(files.some((file) => file.startsWith('inter-latin-400') && file.endsWith('.woff2')));
  assert.ok(files.some((file) => file.startsWith('source-serif-4-latin-400') && file.endsWith('.woff2')));
  assert.match(read('fonts/Inter-LICENSE.txt'), /SIL OPEN FONT LICENSE/);
  assert.match(read('fonts/Source-Serif-4-LICENSE.txt'), /SIL OPEN FONT LICENSE/);
});

test('production output is static, uses the public domain and has valid local resources and anchors', () => {
  for (const path of ['client', 'server', '_worker.js', 'api/runtime', 'wrangler.json', 'wrangler.jsonc']) {
    assert.equal(existsSync(join(root, path)), false, `${path} must not be emitted`);
  }
  const files = readdirSync(root, { recursive: true }).filter((path) => statSync(join(root, path)).isFile());
  const origin = 'https://modulith.com.co';
  for (const path of files) {
    if (!/\.(html|css|js|svg|txt|json)$/.test(path)) continue;
    const content = read(path);
    // The approved transport deliberately limits synthetic previews to localhost.
    // Production must never request a development URL or a server runtime.
    assert.doesNotMatch(content, /https?:\/\/(?:localhost|127\.0\.0\.1)|:4321|:4317|cloudflare:workers/i, path);
    if (!path.endsWith('.html')) continue;
    const pageUrl = new URL(path.replaceAll('\\', '/').replace(/index\.html$/, ''), `${origin}/`);
    if (path === '404.html') assert.doesNotMatch(content, /rel="canonical"/);
    else assert.ok(content.includes(`<link rel="canonical" href="${pageUrl.href}"`), path);
    assert.match(content, /name="robots" content="noindex, nofollow"/, path);
    for (const [, reference] of content.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const url = new URL(reference, pageUrl);
      if (url.origin !== origin) continue;
      const target = decodeURIComponent(url.pathname).replace(/^\//, '');
      const targetFile = extname(target) ? target : join(target, 'index.html');
      assert.ok(existsSync(join(root, targetFile)), `${path}: missing ${reference}`);
      if (url.hash && targetFile.endsWith('.html')) {
        assert.ok(read(targetFile).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${path}: missing anchor ${reference}`);
      }
    }
  }
  for (const path of files.filter((path) => path.endsWith('.css'))) {
    for (const [, reference] of read(path).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      const url = new URL(reference, new URL(path.replaceAll('\\', '/'), `${origin}/`));
      if (url.origin === origin) assert.ok(existsSync(join(root, decodeURIComponent(url.pathname))), `${path}: missing ${reference}`);
    }
  }
});
