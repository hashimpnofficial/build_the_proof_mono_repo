// The apps have no shared package, so the showcase is copied into each. The copies must match.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

for (const file of ['lib/proof-blocks.ts', 'lib/video.ts', 'components/proof-showcase.tsx', 'components/builder-profile-view.tsx', 'lib/profile-view.ts', 'app/profile.css', 'components/common/lost-page.tsx', 'components/common/lost-page.css']) {
  test(`${file} is the same in all three apps`, () => {
    for (const app of ['public', 'company']) assert.equal(read(`${app}/${file}`), read(`proof-builder/${file}`), app);
  });
}

for (const file of ['components/common/session-lost.tsx', 'lib/role-detail.ts', 'lib/notification-groups.ts', 'lib/challenge.ts']) {
  test(`${file} is the same in the builder and company apps`, () => assert.equal(read(`company/${file}`), read(`proof-builder/${file}`)));
}

test('the canvas mark matches the server, which hides unplaced files by it', () => {
  const prefix = text => text.match(/CANVAS_ID_PREFIX = ["']([^"']+)["']/)[1];
  assert.equal(prefix(read('proof-builder/lib/proof-blocks.ts')), prefix(read('backend/src/lib/content-blocks.ts')));
});

test('a profile uses the sizes of typography.css on every screen width', () => {
  // The public app has no typography.css, so profile.css carries the numbers itself.
  const widths = css => css.replace(/\/\*[\s\S]*?\*\//g, '').split(/@media \(min-width: (?:768|1024)px\)/).slice(0, 3)
    .map(part => Object.fromEntries([...part.matchAll(/(--(?:text|leading|tracking)-[\w-]+):\s*([^;]+);/g)].map(found => [found[1], found[2].trim()])));
  const guide = widths(read('proof-builder/app/typography.css').split('@layer base')[0]), profile = widths(read('proof-builder/app/profile.css'));
  assert.equal(profile.length, 3);
  for (const [width, sizes] of profile.entries()) {
    assert.ok(Object.keys(sizes).length > 2);
    for (const [name, value] of Object.entries(sizes)) assert.equal(value, guide[width][name], `${name} at width ${width}`);
    for (const name of Object.keys(profile[0])) assert.equal(sizes[name], guide[width][name], `${name} is missing at width ${width}`);
  }
});
