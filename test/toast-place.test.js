import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');

test('toasts stack at the top, clear of the bottom buttons', () => {
  const css = read('style.css').match(/^\.stoast \{[^}]*\}/m)[0];
  assert.match(css, /top: /);
  assert.doesNotMatch(css, /bottom:/);
  assert.match(css, /pointer-events: none/);
  assert.equal(read('js/main.js').match(/el\.style\.top = toastTop\(\)/g).length, 2);   // achievements and plain toasts
});
