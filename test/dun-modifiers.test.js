// map-card modifier chips: a dungeon's mechanic plus endless, each with an icon and cs/en labels
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { dunModifiers, modIcon, MOD_ICON } = await import('../public/js/dunmods.js');
const { DUNGEONS } = await import('../shared/data.js');
globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang } = await import('../public/js/i18n.js');

test('a mechanic dungeon lists its mechanic, then endless; a plain one lists endless only', () => {
  assert.deepEqual(dunModifiers({ id: 's17', mech: 'fog' }), ['fog', 'endless']);
  assert.deepEqual(dunModifiers({ id: 's1' }), ['endless']);
});

test('every dungeon mechanic has an icon and a cs + en label', () => {
  const all = [...DUNGEONS.single, ...DUNGEONS.multi];
  const mechs = [...new Set(all.map((d) => d.mech).filter(Boolean))];
  assert.ok(mechs.length >= 14);
  for (const m of [...mechs, 'endless']) {
    assert.notEqual(MOD_ICON[m], undefined, `icon for ${m}`);
    assert.equal(modIcon(m), MOD_ICON[m]);
    for (const lang of ['cs', 'en']) {
      setLang(lang);
      assert.notEqual(t('mod_' + m), 'mod_' + m, `${lang} label for ${m}`);
    }
  }
  setLang('cs');
});
