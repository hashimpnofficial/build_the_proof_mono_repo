const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Type in both workspaces comes from the Typography Guide v1.0 (app/typography.css).
// These tests keep the two copies equal, the numbers right, and hand-typed sizes out.
const root = path.join(__dirname, '../..');
const apps = ['proof-builder', 'company'];
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(dir + '/' + e.name) : [dir + '/' + e.name]);

// Lettering that scales with its picture (initials, logo tiles) or is part of the artwork.
const EXEMPT = /avatar|company-logo-large|art-note|font-note/;

test('both apps ship the same typography.css', () => {
  assert.equal(read('proof-builder/app/typography.css'), read('company/app/typography.css'));
});

test('token values match the guide on mobile, tablet and desktop', () => {
  const guide = { // role: [mobile, tablet, desktop] in px
    h1: [28, 36, 42], 'hero-sub': [14, 15, 16], eyebrow: [12, 12, 13], h2: [18, 20, 24], 'section-sub': [13, 14, 14],
    h3: [15, 16, 16], 'card-desc': [12, 13, 13], meta: [11, 12, 12], nav: [15, 14, 14], pill: [12, 13, 13], input: [16, 14, 14], body: [13, 14, 14],
  };
  const leading = { h1: 1.15, 'hero-sub': 1.5, eyebrow: 1.2, h2: 1.3, 'section-sub': 1.45, h3: 1.35, 'card-desc': 1.45, meta: 1.3, nav: 1.4, pill: 1.2, input: 1.4 };
  const css = read('proof-builder/app/typography.css').split('@layer base')[0];
  const [mobile, tablet, desktop] = css.split(/@media \(min-width: (?:768|1024)px\)/);
  const value = (part, role) => part.match(new RegExp(`--text-${role}: ([\\d.]+)rem`))?.[1];
  for (const [role, sizes] of Object.entries(guide)) {
    const m = value(mobile, role), t = value(tablet, role) ?? m, d = value(desktop, role) ?? t;
    assert.deepEqual([m, t, d].map(v => v * 16), sizes, role);
  }
  for (const [role, lh] of Object.entries(leading)) assert.match(mobile, new RegExp(`--leading-${role}: ${lh};`), role);
});

// On touch screens under 1024px the theme build swaps in the library's own sizes, whatever the theme says.
// typography.css puts the headings back; if a theme's heading changes, this shows the copy that was missed.
test('headings keep the guide\'s sizes on touch screens', () => {
  const declared = css => Object.fromEntries([...css.matchAll(/(--(?:font-size-\d?xl|text-(?:heading-\d|display-\d)-(?:size|leading))):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const css = read('proof-builder/app/typography.css'), touch = css.match(/@media \(width < 1024px\) and \(pointer: coarse\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(touch, 'typography.css has no touch-screen block');
  for (const theme of ['proof-builder/src/themes/btp-builder/btp-builder.css', 'company/src/themes/btp-company/btp-company.css']) {
    const usual = declared(read(theme).split('(pointer: coarse)')[0]);
    assert.ok(Object.keys(usual).length >= 23, theme);
    assert.deepEqual(declared(touch), usual, theme);
  }
});

for (const app of apps) {
  const sheets = walk(app + '/app').filter(f => f.endsWith('.css') && !/(fonts|typography)\.css$/.test(f));
  const rules = sheets.flatMap(file => [...read(file).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, selector, body]) => ({ file, selector: selector.trim(), body })));
  const pages = [...walk(app + '/app'), ...walk(app + '/components')].filter(f => f.endsWith('.tsx'));

  test(`${app}: stylesheets take every font size from the tokens`, () => {
    const bad = rules.filter(r => !EXEMPT.test(r.selector))
      .flatMap(r => [...r.body.matchAll(/(?:^|[;\s])font-size:\s*([^;]+)/g)].filter(m => !/^(var\(--text-|inherit)/.test(m[1])).map(m => `${r.file} ${r.selector}: ${m[1]}`));
    assert.deepEqual(bad, []);
  });

  test(`${app}: only the guide's weights are used`, () => {
    const bad = rules.flatMap(r => [...r.body.matchAll(/font-weight:\s*([^;\s]+)/g)].filter(m => !/^(400|500|600|700|inherit)$/.test(m[1])).map(m => `${r.file} ${r.selector}: ${m[1]}`));
    assert.deepEqual(bad, []);
  });

  test(`${app}: pages do not type in sizes or weights`, () => {
    const bad = pages.flatMap(file => read(file).split('\n').flatMap((line, i) =>
      /fontSize: ?["']?\d|fontWeight: ?["']?(?!400|500|600)\d|\btext-\[[\d.]+(px|rem|em)\]/.test(line) ? [`${file}:${i + 1}`] : []));
    assert.deepEqual(bad, []);
  });

  test(`${app}: the heading font is bundled and the theme uses it`, () => {
    assert.match(read(app + '/app/fonts.css'), /font-family:"Plus Jakarta Sans"/);
    for (const file of ['latin', 'latin-ext']) assert.ok(fs.existsSync(path.join(root, app, 'public/fonts', `plus-jakarta-sans-${file}.woff2`)));
    const theme = app === 'company' ? 'btp-company' : 'btp-builder';
    const css = read(`${app}/src/themes/${theme}/${theme}.css`);
    assert.match(css, /--font-family-heading: "?Plus Jakarta Sans/);
    assert.match(css, /--font-family-body: "?Inter/);
    assert.doesNotMatch(css, /Figtree/);
  });
}
