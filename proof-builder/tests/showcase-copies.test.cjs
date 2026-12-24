// The apps have no shared package, so the showcase is copied into each. The copies must match.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

for (const file of ['lib/proof-blocks.ts', 'lib/video.ts', 'components/proof-showcase.tsx', 'components/common/lost-page.tsx', 'components/common/lost-page.css']) {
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
