const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/keyboard.ts'), 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', code)(mod.exports, mod);
const {buttonLikeProps} = mod.exports;

const key = (props, k, sameTarget = true) => {
  const el = {};
  let prevented = false;
  props.onKeyDown({key: k, target: el, currentTarget: sameTarget ? el : {}, preventDefault() { prevented = true; }});
  return prevented;
};

test('Enter and Space activate it and are kept from scrolling the page; other keys do nothing', () => {
  let n = 0;
  const props = buttonLikeProps(() => n++);
  assert.equal(key(props, 'Enter'), true);
  assert.equal(key(props, ' '), true);
  assert.equal(key(props, 'a'), false);
  assert.equal(n, 2);
});
test('it is focusable, announced as a button, and click activates it', () => {
  let n = 0;
  const props = buttonLikeProps(() => n++, {pressed: true});
  assert.equal(props.role, 'button');
  assert.equal(props.tabIndex, 0);
  assert.equal(props['aria-pressed'], true);
  props.onClick();
  assert.equal(n, 1);
});
test('a disabled one is out of the tab order and ignores click and keys', () => {
  let n = 0;
  const props = buttonLikeProps(() => n++, {disabled: true});
  assert.equal(props.tabIndex, -1);
  assert.equal(props['aria-disabled'], true);
  props.onClick();
  key(props, 'Enter');
  assert.equal(n, 0);
});
test('a key pressed inside a nested control does not trigger the card', () => {
  let n = 0;
  const props = buttonLikeProps(() => n++);
  key(props, 'Enter', false);
  assert.equal(n, 0);
});
