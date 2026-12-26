// sk, de, pl and ru carry every text the Czech game has: no fallback to Czech.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as DATA from '../shared/data.js';
import { localize } from '../public/js/i18n-content.js';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, nm, ds, dd, setLang } = await import('../public/js/i18n.js');
localize(DATA);

const LANGS = ['sk', 'de', 'pl', 'ru'];
const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const keysOf = (lang) => {
  const from = src.indexOf(`\n  ${lang}: {\n`), block = src.slice(from, src.indexOf('\n  },', from + 5));
  return new Set([...block.matchAll(/(?:^|[\s,{])([a-zA-Z_0-9]+): ['"]/g)].map((m) => m[1]));
};
const ph = (s) => [...String(s).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(',');

test('every Czech UI key exists in sk, de, pl and ru, with the same placeholders', () => {
  const cs = keysOf('cs');
  assert.ok(cs.size > 700, `only ${cs.size} cs keys read`);
  for (const lang of LANGS) {
    const own = keysOf(lang);
    assert.deepEqual([...cs].filter((k) => !own.has(k)), [], `${lang} lacks keys`);
    for (const k of cs) {
      setLang('cs'); const c = t(k);
      setLang(lang); assert.equal(ph(t(k)), ph(c), `${lang}.${k} placeholders`);
    }
  }
  setLang('cs');
});

// every data entry with a Czech name or description, wherever it sits in data.js
function entries(o, path, out, seen = new Set()) {
  if (!o || typeof o !== 'object' || seen.has(o)) return out;
  seen.add(o);
  if (typeof o.cs === 'string') out.push([path, o, nm, (l) => l]);
  if (typeof o.cs_d === 'string') out.push([`${path} (text)`, o, ds, (l) => `${l}_d`]);
  if (typeof o.d_cs === 'string') out.push([`${path} (text)`, o, dd, (l) => `d_${l}`]);
  for (const [k, v] of Object.entries(o)) entries(v, `${path}.${k}`, out, seen);
  return out;
}

test('every data name and description has its own sk, de, pl and ru text', () => {
  const all = entries({ ...DATA }, 'data', []);
  assert.ok(all.length > 650, `only ${all.length} texts found`);
  for (const lang of LANGS) {
    setLang(lang);
    const missing = all.filter(([, o, read, key]) => !o[key(lang)] || read(o) !== o[key(lang)]).map(([p]) => p);
    assert.deepEqual(missing, [], `${lang} lacks data texts`);
  }
  for (const [w, c] of Object.entries(DATA.EVOLUTION_CONFIG)) for (const lang of LANGS) assert.ok(c.suffix?.[lang], `${lang} evolution name of ${w}`);
  setLang('cs');
});

test('a held weapon text names its hit count in every language', () => {
  for (const w of DATA.WEAPONS.filter((x) => x.held)) for (const lang of LANGS) assert.ok(w[`d_${lang}`].includes(` ${w.procN}`), `${lang} ${w.id}`);
});
