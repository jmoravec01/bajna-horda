// ui-polish: level-up card rarity and badge logic on fake cards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const { cardRarity, cardBadge } = await import('../public/js/ui-polish.js');
const { MAX_ITEM_LVL, EVOLUTIONS } = await import('../shared/data.js');

test('rarity: common for new cards, rare for upgrades, common for heal', () => {
  assert.equal(cardRarity('w', 1), 'common');          // new weapon
  assert.equal(cardRarity('w', 2), 'rare');            // weapon upgrade
  assert.equal(cardRarity('w', MAX_ITEM_LVL), 'rare'); // max-level upgrade, still an upgrade
  assert.equal(cardRarity('p', 1), 'common');          // new passive
  assert.equal(cardRarity('p', 4), 'rare');            // passive upgrade
  assert.equal(cardRarity('h', 0), 'common');          // heal
});

test('rarity: evolution only for the chest card (lvl above the max item level)', () => {
  for (const e of EVOLUTIONS) {
    assert.equal(cardRarity('w', MAX_ITEM_LVL + 1), 'evolution', `${e.w} chest card`);
    assert.equal(cardRarity('w', MAX_ITEM_LVL), 'rare', `${e.w} max-level upgrade stays rare`);
  }
});

test('badge: EVOLVES for the chest card of every evolution pair', () => {
  for (const e of EVOLUTIONS) {
    assert.equal(cardBadge('w', e.w, MAX_ITEM_LVL + 1, [e.w], [e.p]), 'EVOLVES');
    assert.equal(cardBadge('w', e.w, MAX_ITEM_LVL, [e.w], [e.p]), '', 'the max-level upgrade is not the evolution');
  }
});

test('badge: NEW for unowned lvl 1 cards, none for upgrades', () => {
  assert.equal(cardBadge('w', 'hul', 1, ['valaska'], ['boty']), 'NEW');
  assert.equal(cardBadge('w', 'hul', 2, ['hul'], ['boty']), '');
  assert.equal(cardBadge('w', 'hul', 1, ['hul'], ['boty']), '', 'owned weapons never get NEW');
  assert.equal(cardBadge('p', 'srdce', 1, ['hul'], ['boty']), 'NEW');
  assert.equal(cardBadge('p', 'srdce', 2, ['hul'], ['srdce']), '');
  assert.equal(cardBadge('p', 'srdce', 1, ['hul'], ['srdce']), '', 'owned passives never get NEW');
  assert.equal(cardBadge('h', 'heal', 0, ['hul'], ['boty']), '');
});

test('a fake card list from a level-up offer gets the right rarity and badge per card', () => {
  // a fake run state: owned weapons as [wix, lvl] pairs like the sim sends them,
  // owned passives as an id-keyed map; the offer as [kind, id, lvl] cards
  const ownedWeapons = ['hul', 'valaska'];
  const ownedPassives = ['boty'];
  const cards = [
    ['w', 'blesk', 1],                   // new weapon
    ['w', 'hul', 3],                     // owned weapon upgrade
    ['w', 'valaska', MAX_ITEM_LVL + 1],  // chest evolution
    ['p', 'srdce', 1],                   // new passive
    ['p', 'boty', 2],                    // passive upgrade
    ['h', 'heal', 0],                    // heal
  ];
  const want = [
    ['common', 'NEW'],
    ['rare', ''],
    ['evolution', 'EVOLVES'],
    ['common', 'NEW'],
    ['rare', ''],
    ['common', ''],
  ];
  const got = cards.map(([k, id, lvl]) => [
    cardRarity(k, lvl),
    cardBadge(k, id, lvl, ownedWeapons, ownedPassives),
  ]);
  assert.deepEqual(got, want);
});
test('level text: Lv N for weapons and passives, none for the heal and the chest card', async () => {
  const { cardLevelText } = await import('../public/js/ui-polish.js');
  assert.equal(cardLevelText(1, 'common'), 'Lv 1');
  assert.equal(cardLevelText(2, 'rare'), 'Lv 2');
  assert.equal(cardLevelText(MAX_ITEM_LVL + 1, 'evolution'), '');
  assert.equal(cardLevelText(0, 'common'), '');
});

test('the badge text is translated: cardBadge returns the class name, the card shows t()', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
  assert.match(read('game.js'), /t\(badge === 'NEW' \? 'new' : 'evolves'\)/);
  assert.equal((read('i18n.js').match(/[ ,]evolves: '/g) || []).length, 6, 'one per language');
});
