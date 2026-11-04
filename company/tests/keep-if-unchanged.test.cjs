const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/keep-if-unchanged.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {keepIfUnchanged} = mod.exports;

test('a background refresh with identical data keeps the same object, so nothing re-renders', () => {
  const previous = {id: 'u1', name: 'Ada', skills: []};
  assert.equal(keepIfUnchanged(previous, {id: 'u1', name: 'Ada', skills: []}), previous);
});
test('changed data replaces the object', () => {
  const previous = {id: 'u1', name: 'Ada', skills: []};
  const next = {id: 'u1', name: 'Ada Lovelace', skills: []};
  assert.equal(keepIfUnchanged(previous, next), next);
});
test('the first profile is always accepted', () => {
  const next = {id: 'u1', name: 'Ada'};
  assert.equal(keepIfUnchanged(null, next), next);
});
