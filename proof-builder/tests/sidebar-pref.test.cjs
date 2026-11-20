const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/sidebar-pref.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {readSidebarMode, writeSidebarMode, SIDEBAR_KEY} = mod.exports;

test('the side panel starts closed when nothing is stored', () => {
  assert.equal(readSidebarMode(null), 'rail');
  assert.equal(readSidebarMode({getItem: () => null}), 'rail');
});
test('a stored "open" is remembered; anything else falls back to the rail', () => {
  assert.equal(readSidebarMode({getItem: () => 'open'}), 'open');
  assert.equal(readSidebarMode({getItem: () => 'wide'}), 'rail');
});
test('blocked storage (private window) never breaks the sidebar', () => {
  assert.equal(readSidebarMode({getItem() { throw new Error('blocked'); }}), 'rail');
  assert.doesNotThrow(() => writeSidebarMode('open', {setItem() { throw new Error('blocked'); }}));
});
test('the choice is saved under btp.sidebar', () => {
  const calls = [];
  writeSidebarMode('open', {setItem: (k, v) => calls.push([k, v])});
  assert.equal(SIDEBAR_KEY, 'btp.sidebar');
  assert.deepEqual(calls, [['btp.sidebar', 'open']]);
});
test('builder and company ship the same sidebar preference code', () => {
  assert.equal(source, fs.readFileSync(path.join(__dirname, '../../company/lib/sidebar-pref.ts'), 'utf8'));
});
