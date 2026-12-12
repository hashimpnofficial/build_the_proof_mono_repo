const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The builder and company sign-in pages share one frame. It is copied, not packaged,
// so this test is what keeps the two copies from drifting apart.
const read = rel => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8').replace(/\r\n/g, '\n');

for (const file of ['app/auth.css', 'components/auth/auth-layout.tsx', 'components/auth/password-recovery.tsx']) {
  test(`both apps ship the same ${file}`, () => {
    assert.equal(read(`proof-builder/${file}`), read(`company/${file}`));
  });
}
