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

// Sign-in (two apps) and sign-up (the public site) are one design, so its frame has three copies.
for (const file of ['app/auth-frame.css', 'components/auth/auth-frame.tsx']) {
  test(`builder, company and public ship the same ${file}`, () => {
    for (const app of ['company', 'public']) assert.equal(read(`${app}/${file}`), read(`proof-builder/${file}`), app);
  });
}
