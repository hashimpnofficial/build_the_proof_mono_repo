const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Only fileMimeType is tested; the module's API client is not needed for it.
const source = fs.readFileSync(path.join(__dirname, '../lib/media-upload.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function('exports', 'module', 'require', code)(mod.exports, mod, () => ({ apiClient() {} }));
const { fileMimeType } = mod.exports;

test('a ZIP from a Windows browser is sent as the type the API accepts', () => {
  assert.equal(fileMimeType({ name: 'work.zip', type: 'application/x-zip-compressed' }), 'application/zip');
  assert.equal(fileMimeType({ name: 'work.zip', type: 'application/zip' }), 'application/zip');
});

test('a file the system did not name is recognised by its ending', () => {
  assert.equal(fileMimeType({ name: 'demo.MOV', type: '' }), 'video/quicktime');
  assert.match(fileMimeType({ name: 'report.docx', type: '' }), /wordprocessingml/);
  assert.equal(fileMimeType({ name: 'mystery', type: '' }), 'application/octet-stream');
});
