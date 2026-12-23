// Loads a TypeScript module from lib/ for node:test, following its "./" imports.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, cache = new Map()) {
  const full = path.resolve(__dirname, '..', file);
  if (cache.has(full)) return cache.get(full).exports;
  const mod = { exports: {} };
  cache.set(full, mod);
  const code = ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const local = id => load(path.join(path.dirname(full), id + '.ts'), cache);
  new Function('exports', 'module', 'require', code)(mod.exports, mod, local);
  return mod.exports;
}
module.exports = { load };
