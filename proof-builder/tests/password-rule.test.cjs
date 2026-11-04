const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/password-rule.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {passwordProblem, PASSWORD_HINT} = mod.exports;

test('accepts what the server accepts: 8+ characters, lowercase plus uppercase, digit or symbol', () => {
  for (const ok of ['Abcdefg1', 'abcdefg1', 'abcdefg!', 'abcdefgH', 'correct horse battery']) assert.equal(passwordProblem(ok), null, ok);
});
test('rejects too short, no lowercase, or only lowercase letters', () => {
  assert.match(passwordProblem('Ab1!'), /at least 8/);
  assert.match(passwordProblem('ABCDEFG1'), /lowercase/);
  assert.match(passwordProblem('abcdefgh'), /uppercase letter, a number or a symbol/);
});
test('rejects an over-long password', () => {
  assert.match(passwordProblem('aA1'.repeat(50)), /at most 128/);
});
test('the hint tells people common passwords are refused', () => {
  assert.match(PASSWORD_HINT, /common passwords/);
});
