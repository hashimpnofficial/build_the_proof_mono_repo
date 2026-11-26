const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The builder and company workspaces share one design layer. It is copied, not packaged,
// so this test is what keeps the two copies from drifting apart.
const read = rel => fs.readFileSync(path.join(__dirname, rel), 'utf8');

test('both apps ship the same canvas.css', () => {
  assert.equal(read('../app/canvas.css'), read('../../company/app/canvas.css'));
});

test('tokens match the spec', () => {
  const css = read('../app/canvas.css');
  for (const token of ['--primary: #1a73e8', '--bg: #f7f9fc', '--border-strong: #c9d1dc', '--text: #111827', '--muted: #556070']) {
    assert.match(css, new RegExp(token), token);
  }
});

test('focus is visible and motion is respected', () => {
  const css = read('../app/canvas.css');
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
});

test('destructive and secondary buttons keep their own colour on hover (not the primary blue)', () => {
  const css = read('../app/canvas.css');
  assert.match(css, /\.btn-danger:hover\s*\{[^}]*background:\s*var\(--danger-hover\)/);
  assert.match(css, /--danger-hover:\s*#/);
});
