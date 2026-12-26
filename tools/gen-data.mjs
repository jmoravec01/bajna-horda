// Writes server-rs/data.json from shared/data.js so the Rust server and the browser share one set of numbers.
import { writeFileSync } from 'node:fs';
import * as D from '../shared/data.js';
const out = {
  consts: { DT: D.DT, MAX_CHARS: D.MAX_CHARS, MAX_PLAYERS: D.MAX_PLAYERS, RUN_SECONDS: D.RUN_SECONDS, MAX_LEVEL: D.MAX_LEVEL, WATER_DMG: D.WATER_DMG, MAX_KINDS: D.MAX_KINDS, MAX_ITEM_LVL: D.MAX_ITEM_LVL, MAX_EQUIP: D.MAX_EQUIP, MAX_PLUS: D.MAX_PLUS, TEAM_SECONDS: D.TEAM_SECONDS },
  classes: D.CLASSES.map(({ cs_d, en_d, cs, en, col, ...c }) => c),
  weapons: D.WEAPONS.map(({ d_cs, d_en, cs, en, ...w }) => w),
  passives: D.PASSIVES.map((p) => p.id),
  arch: D.ARCH,
  dungeons: [...D.DUNGEONS.single, ...D.DUNGEONS.multi].map((d) => ({ id: d.id, em: d.em, mini: d.mini, mode: d.mode, diff: d.diff, xp: d.xp, secs: d.secs, shrines: d.shrines, pace: d.pace, spawn: d.spawn, cap: d.cap ?? 1, hit: d.hit, raid: !!d.raid, mech: d.mech || '', stages: d.stages === D.BOSS_STAGES ? 'single' : 'team', arena: d.arena, terrain: d.terrain, events: d.events,
    roster: d.roster.map(([arch, , at, weight]) => ({ arch, at, weight })), elite: d.elite[0], boss: { arch: d.boss.arch, designs: d.boss.designs, hp: d.boss.hp, scale: d.boss.scale ?? 2.6, moves: d.boss.moves ?? [] } })),
  boss_stages: { single: D.BOSS_STAGES, team: D.TEAM_STAGES },
  boss_moves: D.BOSS_MOVES,
  boss_phase: D.BOSS_PHASE,
  legend_of: D.LEGEND_OF,
  slots: D.SLOTS,
  curses: D.CURSES,
  relics: D.RELICS.map((r) => ({ id: r.id })),
  max_relics: D.MAX_RELICS,
  mutators: D.MUTATORS,
  evolutions: D.EVOLUTIONS,
  evolution_configs: Object.fromEntries(Object.entries(D.EVOLUTION_CONFIG).map(([k, v]) => [k, { level: v.level, tint: v.tint, name_suffix: v.nameSuffix, name_suffix_en: v.nameSuffixEn }])),
  talents: D.TALENTS,
  talent_cost: D.TALENT_COST,
  ascension: D.ASCENSION,
  companions: D.COMPANIONS,
  skins: D.SKINS.map(({ id, tint, coins, ach }) => ({ id, tint, coins, ach })),
  achievements: D.ACHIEVEMENTS.map(({ id, coins, need }) => ({ id, coins, need })),
  seen_keys: D.SEEN_KEYS,
  terra_keys: D.TERRA_KEYS,
  weekly: D.WEEKLY.map(({ id, kind, target, coins, dun, sec }) => ({ id, kind, target, coins, dun: dun ?? '', sec: sec ?? 0 })),
  arms: D.ARMS.map((w) => ({ id: w.id, tier: w.tier, dmg: w.dmg, perk: w.perk, perk_val: w.perkVal, need: w.need, price: w.price, legend: w.legend ?? null })),
};
writeFileSync(new URL('../server-rs/data.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('server-rs/data.json written');
