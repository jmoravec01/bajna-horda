// Deterministic game simulation. One Sim = one run (1..6 players). The same file runs in the browser (single player)
// and on the server (co-op). Everything random goes through this.rnd(), never Math.random().
import { DT, ARCH, CLASS, WEAPON, WEAPON_IDX, WEAPONS, PASSIVES, DUNGEON, MAX_KINDS, MAX_ITEM_LVL, BOSS_STAGES, PACE, BOSS_MOVES, BOSS_PHASE, EVOLUTIONS, EVOLUTION_CONFIG, WATER_DMG, heldAttack, RELICS, MAX_RELICS, AMULETS, ARTIFACTS } from './data.js';
import { charStats, power, armOf, talentFx } from './meta.js';
import { Terrain, HILL_PICK, HILL_REACH, HILL_RANGE, DOWNHILL, WET_SHOCK, ICE_BLOW, MELEE, LAVA_EVERY, LAVA_FOE, HOLY_FOE, SPRING_HEAL, SPRING_TO, CIRCLE_DMG, RING_XP, PATCH, CELL as LAND, SPILL_FROM, SPILL_DRY, SWELL, BREATH, DROWN, SCORCH } from './terrain.js';
import { EV_LEN, Events, HIT, EV_WARN, BOLT_R, WAVE, LANE_SEEN, RIDE_N, MOON_SPEED, MOON_XP, FOG_FAR, STAR_FALL, STAR_R, STAR_NEED, STAR_HEAL, STAR_XP } from './events.js';
import { dsin, dcos, datan2, dpow } from './det.js';   // deterministic trig and pow (the Rust sim uses the same, server-rs/src/det.rs)
export const CULL = 290;            // entities farther than this from a player are not sent to him (the Rust server uses the same 290)
const BASE_SPEED = 52, BASE_HP = 100, PICKUP_R = 26, TOUCH_R = 10, CELL = 24;
const TILE = 24;   // the step of the wave-C2 monsters (a hejkal blinks 3 tiles, a kikimora pulls 2); the Rust sim has the same TILE
const PERSONAL = new Set(['L', 'u', 'x', 'g', '$', '+', 'M', 'C', 'm', 'v', 'A', 'Y']);   // events only the owner needs
const CROSSED = 32;   // px between getting on a footbridge and off it that count as a crossing
const FX_FIRE = new Set(['proj', 'boomerang', 'homing', 'turret', 'sweep']);   // weapon kinds that send an 'f' cast event (pulse, chain, zone and bomb have their own events or none)
const FX_GAP = 3;                   // ticks (150 ms at 20 Hz) between two 'f' events of one weapon: at most ~6.7 per second
const HARD_END = 480;               // seconds; the last boss has three minutes, then the run fails
export const PRACTICE_LEVEL = 20, PRACTICE_WEAPONS = 3;   // boss practice: the hero's level and its non-held weapon count (Rust sim.rs PRACTICE_LEVEL)
export const VICTORY = 4;           // s from the fall of the last boss to the end of the won run: nothing hurts, the loot flies in at LOOT_SPEED px/s (Rust sim.rs has the same)
const LOOT_SPEED = 400;
const ARENA_R = 900;
const BELL_DMG = 14, SHARD_DMG = 10;   // s15 bell ring and s16 shard: the damage one hit does to a player
const TOP_NEAR = 0.8;    // s29: the last boss comes when a hero is within this share of the arena's radius of the top
const WALL_HOLD = 0.5;   // a player the wind or a gate puts into a boss arena is held this far inside its wall (float rounding must not read as outside)
const SYNERGY_R = 80, TANK_SYNERGY = 0.9;   // co-op synergy: a healer this close (px) to a tank takes it to 90 % of the damage, see tankSynergy
// s17-s20 (Dec 2026 plan): fog, lava cracks, thorns, night. The same numbers in server-rs/src/sim.rs.
export const FOG_R = 220, FOG_SEE = 130;   // s17: the murk disc's radius; a monster inside it is hidden beyond FOG_SEE px of a hero (bosses always show)
export const LAVA_DMG = 5;                  // s18: a crack hurts 5 every 0.5 s (1 s telegraph, then 3 s)
// s8 leshy roots: a root zone lasts ROOT_LIFE s, one hero is rooted at most once per ROOT_CD s, and at most ROOT_MAX root zones are alive at once
export const ROOT_LIFE = 1.0, ROOT_CD = 4, ROOT_MAX = 2;
export const THORN_R = 18, THORN_HURT = 40, THORN_DMG = 3, THORN_SLOW = 0.4;   // s19: a bush blocks (radius 18); within 40 px of one a hero is slowed 40 % and hurt 3 every 0.5 s
export const HUT_IMP = 13;   // wave G: an imp out of baba jaga's hut (its own type, not a roster slot; the client draws it as an imp)
export const AURA = { r: 150, f: 0.3 };   // wave G: morena's cold, heroes within 150 px walk 30 % slower (while she lives)
export const NIGHT_HP = 1.4, NIGHT_DMG = 1.2;   // s20: every monster spawned at night (not a boss) has 40 % more hp and 20 % more damage
// s21-s22 (Dec 2026 plan): echo, rising flood. The same numbers in server-rs/src/sim.rs.
export const ECHO_TICKS = 60, ECHO_HP = 0.5;   // s21: a monster of roster slots 0-4 (not a mini-boss, helper or boss) comes again 3 s later on its spawn spot, at half hp and with no xp (flag 2048)
export const FLOOD_R0 = 900, FLOOD_RATE = 2.5, FLOOD_MIN = 300, FLOOD_PUSH = 60, FLOOD_SLOW = 0.5;   // s22: the water line starts at 900 px and falls 2.5 px/s down to 300 px; outside it a hero is slowed 50 % and pushed in at 60 px/s
export const floodR = (T) => Math.max(FLOOD_MIN, FLOOD_R0 - FLOOD_RATE * T);
// s23-s24 (Dec 2026 plan): storm, gravity. The same numbers in server-rs/src/sim.rs.
export const STORM_EVERY = 50, STORM_SPREAD = 200, STORM_R = 16, STORM_FUSE = 1.0, STORM_DMG = 8, STORM_STUN = 0.5;   // s23: a bolt every 2.5 s (50 ticks) marks a spot within 200 px of a random hero; it strikes after 1 s, a hero it hits is stunned 0.5 s
export const GRAV_R = 150, GRAV_PULL = 36;   // s24: a gravity well pulls every hero and monster within 150 px in toward its centre, 36 px/s at the centre and 0 at the rim (not the boss)
// s25-s26 (Dec 2026 plan): geyser, thicket. The same numbers in server-rs/src/sim.rs.
export const GEY_EVERY = 60, GEY_R = 34, GEY_FUSE = 1.0, GEY_DMG = 6, GEY_PUSH = 80;   // s25: every 3 s (60 ticks at DT 1/20) one of the four vents is marked (telegraph); after 1 s it erupts: a hero inside takes 6 and is thrown 80 px straight out
export const GEY_VENTS = [[-150, -110], [150, -110], [-150, 110], [150, 110]];
export const THICKET_EVERY = 80, THICKET_SPREAD = 180, THICKET_R = 24, THICKET_LIFE = 6, THICKET_DMG = 2, THICKET_SLOW = 0.5, THICKET_MAX = 3;   // s26: every 4 s (80 ticks at DT 1/20) a thicket zone grows within 180 px of a random hero (6 s, slows 50 %, pricks 2 every 0.5 s), at most 3 alive
// s27-s28 (Dec 2026 plan): spoke, quake. The same numbers in server-rs/src/sim.rs.
export const SPOKE_W = 0.4, SPOKE_LEN = 240, SPOKE_HALF = 10, SPOKE_DMG = 4;   // s27: a sun-wheel with four arms (240 px) turns round the centre at 0.4 rad/s; a hero within 10 px of an arm takes 4 (invulnerability applies)
export const QUAKE_EVERY = 100, QUAKE_SPREAD = 240, QUAKE_STEP = 37.5, QUAKE_R = 16, QUAKE_FUSE = 1.2, QUAKE_DMG = 6, QUAKE_STUN = 0.5, QUAKE_MAX = 2;   // s28: every 5 s (100 ticks, DT = 1/20) a fissure opens near a hero: 5 telegraph circles 37.5 px apart on a line; at most 2 fissures alive
export const CHAIN_EVERY = 600, CHAIN_FOR = 8, CHAIN_REACH = 120;   // r4: every 30 s a chain links two heroes for 8 s; a linked pair more than 120 px apart is pulled back to 120 px (each moves half the excess)
// the two wells drift on a fixed orbit (no rnd): well 1 at (170 cos(T/19), 120 sin(T/23)), well 2 opposite it
export const gravWells = (T) => [[170 * dcos(T / 19), 120 * dsin(T / 23)], [-170 * dcos(T / 19), -120 * dsin(T / 23)]];
// the pull of the wells on a point, one step of DT (the same arithmetic in the Rust sim)
const gravStep = (x, y, T) => { let px = 0, py = 0; for (const [wx, wy] of gravWells(T)) { const dx = wx - x, dy = wy - y, d = Math.sqrt(dx * dx + dy * dy); if (d < GRAV_R && d > 0) { const k = GRAV_PULL * (1 - d / GRAV_R) * DT / d; px += dx * k; py += dy * k; } } return [px, py]; };
// s19: two walls of bushes at y = +-200, x = +-60..300 every 40 px; the gap in the middle (|x| < 60) is the way through
export const THORNS = (() => { const out = []; for (const y of [-200, 200]) for (let x = -300; x <= 300; x += 40) if (Math.abs(x) >= 60) out.push([x, y]); return out; })();
// s17: the murk drifts round the middle (no rnd: a pure function of the time)
export const fogAt = (T) => [260 * dcos(T / 23), 260 * dsin(T / 31)];
export const fogHides = (x, y, me, T) => { const [fx, fy] = fogAt(T); return (x - fx) ** 2 + (y - fy) ** 2 < FOG_R * FOG_R && (x - me.x) ** 2 + (y - me.y) ** 2 > FOG_SEE * FOG_SEE; };
export const GATES = [[-180, 0], [180, 0]];   // s13 Houska: the two hell gates (radius 14; a player entering one comes out of the other)                // the play area is a ring this wide: the vortex pull and the leap / blink landings use it

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;      // radians, two decimals
const lvlNeed = (l) => Math.round(7 + 5 * dpow(l - 1, 1.15));
export const SWEEP_ARC = 1.745329;               // the kosa sweep: 100 degrees wide, so half of it on each side (the renderer draws the same arc)
const HOMING_TURN = 4;                            // rad/s a homing orb may turn
const HOMING_RANGE = 250;                         // how far an orb still sees a target; with none it flies straight

// per-level weapon numbers (level 1..MAX_ITEM_LVL, one more = evolved)
export function weaponStats(id, L, extra = 0) {
  const d = WEAPON[id], k = L - 1, g = (n) => d.grow.includes(n), evo = L > MAX_ITEM_LVL;   // an evolved weapon (one level past the max) hits harder and fires faster
  return {
    dmg: d.dmg * 1.5 * (1 + 0.28 * k) * (evo ? 1.6 : 1),
    cd: d.cd * dpow(0.95, k) * (evo ? 0.85 : 1),
    count: (d.count || 1) + (g('count') ? Math.floor(k / 2) : 0) + (d.kind === 'turret' ? extra : 0),
    area: (d.area || 0) * (g('area') || d.kind === 'orbit' ? 1 + 0.08 * k : 1),
    pierce: (d.pierce || 0) + (g('pierce') ? Math.floor(k / 3) : 0),
    dur: (d.dur || 0) * (g('dur') ? 1 + 0.1 * k : 1),
    speed: d.speed || 0, knock: d.knock || 0, slow: d.slow || 0, burn: d.burn || 0, tick: d.tick || 0, rate: d.rate || 0, stun: d.stun || 0,
  };
}

// returns evolved weapon data if the weapon has an evolution at the given level, null otherwise
export function applyEvolution(weaponId, level) {
  const cfg = EVOLUTION_CONFIG[weaponId];
  if (!cfg || level !== cfg.level) return null;
  const base = weaponStats(weaponId, level);
  return { ...base, tint: cfg.tint, nameSuffix: cfg.nameSuffix, nameSuffixEn: cfg.nameSuffixEn, evolved: true };
}

export class Sim {
  // mods: {hp, dmg, spd, spawn} for a custom run — enemy multipliers on top of the dungeon numbers; none = a normal run
  // curses add php (hero max HP multiplier) and noHeal (no heart drops)
  constructor({ seed = 1, dungeonId, players, mods = null }) {
    this.rnd = mulberry32(seed);
    this.dun = DUNGEON[dungeonId];
    this.spdMod = 1; this.won = false; this.wonAt = 0;     // won: the last boss fell, at wonAt s; the run ends VICTORY s later
    this.php = 1; this.noHeal = false; this.pdmg = 1; this.kHeal = 0; this.pspd = 1; this.eliteRush = false;
    if (mods) {
      const m = (v) => Math.min(3, Math.max(0.5, +v || 1));
      this.spdMod = m(mods.spd);
      this.php = m(mods.php);
      this.pdmg = m(mods.pdmg);
      this.pspd = m(mods.pspd);                                  // Lehké střely: hero shots (and their reach) x pspd
      this.kHeal = Math.min(0.2, Math.max(0, +mods.kHeal || 0)); // Upír: the owner heals this share of max hp per kill
      this.eliteRush = !!mods.eliteRush;                         // Elitní příval: elites instead of ordinary monsters
      this.noHeal = !!mods.noHeal;
      this.dun = { ...this.dun, diff: this.dun.diff * m(mods.hp), hit: this.dun.hit * m(mods.dmg), spawn: this.dun.spawn * m(mods.spawn) };
    }
    this.tick = 0; this.nid = 1; this.practice = false; this.terr = new Terrain(this.dun);
    this.evs = new Events(this.dun, this.terr); this.evt = null; this.bossTick = -1e9;   // the map event of this tick (events.js) or null; the last tick a boss arena stood
    this.players = []; this.enemies = []; this.objs = []; this.ebul = []; this.picks = []; this.hazards = []; this.echoQ = []; this.echoing = false;   // s21: the echoes waiting to come back
   
    this.cw = -1; this.ev = []; this.over = null; this.spawnAcc = 0; this.eliteDone = 0; this.miniDone = 0; this.miniKilled = false; this.bossN = 0; this.piles = []; this.gust = null; this.chain = null; this.mark = null;   // r2: the horn's mark { pid, until }
    this.aura = null;   // morena's cold { x, y, r, f } while she lives (set every tick in bossAI, cleared when a boss dies)
    this.bossArena = null;   // the boss arena { x, y, R, t0, owner }: set when a stage boss spawns, cleared when that boss dies
    this.fxAt = new Map();   // weapon slot -> tick of its last 'f' event (output only, never read by the game)
    this.grid = new Map();
    for (const [i, c] of players.entries()) this.players.push(this.makePlayer(i + 1, c));
    const n = this.players.length, top = Math.max(...this.players.map((p) => p.power));
    this.threat = top * (1 + 0.25 * (n - 1));
    this.eMul = dpow(this.threat / 100, 0.5);
    this.dMul = Math.sqrt(this.eMul);
    this.cMul = dpow(this.threat / 100, 0.25) * (1 + 0.7 * (n - 1));
    for (const [i, p] of this.players.entries()) {
      p.reward = Math.min(4, Math.max(1, this.eMul / dpow(p.power / 100, 0.5)));
      if (n > 1) { const a = i / n * 6.283; p.x = dcos(a) * 12; p.y = dsin(a) * 12; }
    }
  }

  // boss practice (a local run that starts at a stage boss): the clock starts at that boss's time, the earlier mini-bosses are
  // counted as done, and every hero is PRACTICE_LEVEL with PRACTICE_WEAPONS non-held weapons (its class weapon, then the first
  // weapons of WEAPONS not yet held). Only before the first tick; returns false otherwise. Nothing here is saved by the client.
  startPractice(stage) {
    const st = BOSS_STAGES[stage];
    if (!st || this.tick !== 0 || this.practice) return false;
    this.practice = true;
    this.tick = Math.round(st.at / DT); this.bossN = stage;
    this.miniDone = this.dun.mini.filter((t) => t < st.at).length;
    for (const p of this.players) {
      if (this.dun.terrain.rise && stage === BOSS_STAGES.length - 1) ({ x: p.x, y: p.y } = this.dun.terrain.rise);   // s29: the practice of the last boss starts on the top
      p.level = PRACTICE_LEVEL; p.xp = 0;
      for (const def of WEAPONS) {
        if (p.weapons.filter((w) => !WEAPONS[WEAPON_IDX[w.id]].held).length >= PRACTICE_WEAPONS) break;
        if (def.held || p.weapons.some((w) => w.id === def.id)) continue;
        p.weapons.push({ id: def.id, lvl: 1, cd: 0.3, ang: 0 });
      }
    }
    return true;
  }

  makePlayer(id, c) {
    const cl = CLASS[c.cls], st = charStats(c, c.talents, c.companion);
    const p = { id, name: c.name, cls: c.cls, cl, st, power: power(c), x: 0, y: 0, dx: 0, dy: 0, face: 1, hp: 0, maxHp: 0, spd: 0, gateCd: 0,
      rootAt: -1e9, inv: 0, thAcc: 0, lavAcc: 0, ground: 0, site: '', seen: new Set(), plank: null, star: 0, starN: -1, dead: false, rev: 0, level: 1, xp: 0, kills: 0, killT: [], kinds: {}, coins: 0, weapons: [], passives: {}, pending: [], rr: 2 + talentFx(c.talents).reroll, bn: 1, banned: [], blinkCd: 0, freezeCd: 6, regenAcc: 0, lastHurt: -9, hc: [], dmgDone: 0, dmgTaken: 0, revs: 0, auraAcc: 0, arOut: 0, lureCd: cl.lure ? cl.lure.every : 0, anvilCd: cl.anvil ? cl.anvil.every : 0, markCd: cl.mark ? cl.mark.every : 0, stillT: 0, bellAt: 0, wardUntil: 0, wardAt: 0, mendCd: cl.mend ? cl.mend.every : 0, brewCd: cl.brew ? cl.brew.every : 0, mn: null, relics: [], relShield: 0, relCd: 0, jitUntil: -1e9, gustAt: 0, mk: false, amulet: null, art: null, artSpent: false, artCd: 0, relHits: 0, perT: 0, vesHits: 0 };   // art: the artifact id or null; artSpent: zivy_kmen already used; artCd: ticks toward the next perunuv_hrom bolt   // amulet: the one amulet id of the run (AMULETS) or null   // relics: the held ids (MAX_RELICS); relShield: a bulwark charge (1 = up), relCd: ticks toward the next one; gustAt: when meluzina may blow again (s); wardUntil, wardAt: sudicka's ward lasts until / may come again (s)   // mn: the summoned minion { x, y, hp, cd, rt } (cl.minion only)
    p.weapons.push({ id: cl.weapon, lvl: 1, cd: 0.4, ang: 0 });
    p.weapons.push({ id: heldAttack(armOf(c)[0].id), lvl: 1, cd: 0.7, ang: 0 });   // the main-hand attack of the weapon in the hero's hand
    this.recalc(p); p.hp = p.maxHp;
    return p;
  }

  pl(p, name) { return p.passives[name] || 0; }
  rel(p, id) { return p.relics.includes(id); }
  recalc(p) {
    const hpFrac = p.maxHp ? p.hp / p.maxHp : 1;
    p.maxHp = Math.round(BASE_HP * p.cl.hp * p.st.hp * (1 + 0.12 * this.pl(p, 'srdce')) * this.php * (this.rel(p, 'domovoj') ? 1.1 : 1) * (p.amulet === 'kosciej' ? 1.1 : 1));   // kosciej (amulet): +10 % max hp
    p.spd = BASE_SPEED * p.cl.spd * p.st.spd * (1 + 0.06 * this.pl(p, 'boty')) * (this.rel(p, 'swift') ? 1.1 : 1);
    p.hp = Math.max(1, Math.round(p.maxHp * hpFrac));
  }

  setInput(id, dx, dy) {
    const p = this.players[id - 1];
    if (!p || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const l = Math.sqrt((dx) * (dx) + (dy) * (dy));
    if (l > 1) { dx /= l; dy /= l; }
    p.dx = dx; p.dy = dy;
  }

  // ---------- helpers ----------
  dmgMul(p) {
    let m = p.st.dmg * p.cl.dmg * (1 + 0.1 * this.pl(p, 'sila')) * this.pdmg * (this.rel(p, 'ember') ? 1.08 : 1);
    if (this.rel(p, 'vlkodlak') && p.hp < 0.3 * p.maxHp) m *= 1.15;   // vlkodlak: +15 % below 30 % hp
    if (this.rel(p, 'lektvar')) m *= 1 + Math.min(0.15, 0.005 * Math.max(0, this.tick * DT - Math.max(0, p.lastHurt)));   // jezibaba: +0.5 % a second without a hit taken, cap 15 %
    if (p.cl.ramp) { const s = this.tick * DT; m *= s < 120 ? 0.7 : 0.7 + 0.9 * Math.min(1, (s - 120) / 360); }
    return m * (p.site === 'circle' ? CIRCLE_DMG : 1) * this.songMul(p);   // a stone circle: +20 % while he stands in it
  }
  // Šumař's song: a singer's own +self, and +f for every other hero within his song radius (the singers add up; a dead singer adds nothing; no singer, exactly 1)
  songMul(p) {
    let m = 1;
    for (const q of this.players) {
      if (!q.cl.song || q.dead) continue;
      if (q === p) m += q.cl.song.self;
      else if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < q.cl.song.r * q.cl.song.r) m += q.cl.song.f;
    }
    return m;
  }
  cdMul(p) { return Math.max(0.4, p.st.cd * (1 - 0.06 * this.pl(p, 'spech')) * (this.rel(p, 'quick') ? 0.92 : 1)); }
  critChance(p) { return 0.05 + (p.cl.crit || 0) + (this.rel(p, 'keen') ? 0.08 : 0) + 0.04 * this.pl(p, 'jitr'); }   // jitr (passive): +4 % crit chance per level

  gridBuild() {
    const g = this.grid;
    for (const a of g.values()) a.length = 0;
    for (const e of this.enemies) {
      const k = (Math.floor(e.x / CELL) + 4096) * 8192 + Math.floor(e.y / CELL) + 4096;
      let a = g.get(k); if (!a) { a = []; g.set(k, a); }
      a.push(e);
    }
    if (g.size > 2000) { for (const [k, a] of g) if (!a.length) g.delete(k); }
  }
  near(x, y, r, fn) {
    const c0 = Math.floor((x - r - 12) / CELL), c1 = Math.floor((x + r + 12) / CELL), d0 = Math.floor((y - r - 12) / CELL), d1 = Math.floor((y + r + 12) / CELL);
    for (let cx = c0; cx <= c1; cx++) for (let cy = d0; cy <= d1; cy++) {
      const a = this.grid.get((cx + 4096) * 8192 + cy + 4096);
      if (a) for (const e of a) if (!e.dead) { const dx = e.x - x, dy = e.y - y, rr = r + e.r; if (dx * dx + dy * dy <= rr * rr) fn(e); }
    }
  }
  // the movement moves never leave the ring: same clamp for the pulled players and for the boss landings
  // s27 Kolovrat track: four arms (angle a + k * pi/2, length SPOKE_LEN, half width SPOKE_HALF) turn round the centre; a hero the arm touches is hurt (no rnd)
  spokeHurt(T, alive) {
    const a = SPOKE_W * T;
    for (const p of alive) for (let k = 0; k < 4; k++) {
      const ux = dcos(a + k * (Math.PI / 2)), uy = dsin(a + k * (Math.PI / 2));
      const t = Math.min(SPOKE_LEN, Math.max(0, p.x * ux + p.y * uy)), ex = p.x - t * ux, ey = p.y - t * uy;
      if (ex * ex + ey * ey < SPOKE_HALF * SPOKE_HALF) { this.hurtPlayer(p, SPOKE_DMG, p.x, p.y); break; }
    }
  }
  arena(x, y, r = ARENA_R) {
    const d = Math.sqrt(x * x + y * y);
    return d > r ? [x / d * r, y / d * r] : [x, y];
  }
  // m5 Rusalka Lake: the shore radius at time T (600 + 280 cos, 90 s period, 320..880); every other dungeon keeps ARENA_R
  arenaR(T) { return this.dun.mech === 'tide' ? 600 + 280 * dcos(2 * Math.PI * T / 90) : ARENA_R; }
  // r4: the chain holds a linked pair within CHAIN_REACH; the excess is split between the two (the boss arena wall still holds them)
  tether(T) {
    const c = this.chain;
    if (!c || T >= c.until) return;
    const a = this.players.find((p) => p.id === c.a && !p.dead), b = this.players.find((p) => p.id === c.b && !p.dead);
    if (!a || !b) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d <= CHAIN_REACH) return;
    const k = (d - CHAIN_REACH) / 2 / d;
    a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k;
    if (this.bossArena) { [a.x, a.y] = this.inArena(a.x, a.y, WALL_HOLD); [b.x, b.y] = this.inArena(b.x, b.y, WALL_HOLD); }
  }
  // the boss arena (only while a stage boss lives): a point is kept inside the circle, `m` = margin (enemy radius)
  inArena(x, y, m = 0) {
    const a = this.bossArena, dx = x - a.x, dy = y - a.y, d = Math.sqrt(dx * dx + dy * dy), lim = a.R - m;
    if (d <= lim) return [x, y];
    if (lim <= 0) return [a.x, a.y];
    return [a.x + dx / d * lim, a.y + dy / d * lim];
  }
  // landings and pulls: inside the boss arena when there is one, else the old ring (arenaR)
  bound(x, y, T) { return this.bossArena ? this.inArena(x, y) : this.arena(x, y, this.arenaR(T)); }
  nearest(x, y, maxR, k, skip) {
    const out = [];
    for (const e of this.enemies) {
      if (e.dead || (skip && skip.includes(e))) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d > maxR * maxR) continue;
      let i = out.length; out.push({ e, d });
      while (i > 0 && out[i - 1].d > d) { out[i] = out[i - 1]; i--; }
      out[i] = { e, d };
      if (out.length > k) out.pop();
    }
    return out.map((o) => o.e);
  }
  emit(...a) { if (this.ev.length < 200) this.ev.push(a); }

  // ---------- damage ----------
  // the boss arena: a player outside the closed circle, once it has formed, takes base + slope * (s past the grace) of his max HP
  // per second (capped). Inside again: the ramp resets. Plain hp loss: no rnd, no dodge, no invulnerability, so a dash is a dash.
  // zivy_kmen (artifact): the first fall of the holder, he gets up at half hp with 2 s of invulnerability (once per run); true = saved
  artSaves(p) {
    if (p.art !== 'zivy_kmen' || p.artSpent) return false;
    p.artSpent = true; p.hp = p.maxHp * 0.5; p.inv = 2; p.rev = 0; this.emit('v', p.id);
    return true;
  }
  arenaHurt(alive) {
    const a = this.bossArena, A = this.dun.arena, formed = (this.tick - a.t0) * DT >= A.grow;
    for (const p of alive) {
      if (!formed || (p.x - a.x) ** 2 + (p.y - a.y) ** 2 <= a.R * a.R) { p.arOut = 0; continue; }
      p.arOut += DT;
      const over = p.arOut - A.grace;
      if (over <= 0) continue;
      p.hp -= p.maxHp * Math.min(A.cap, A.base + A.slope * over) * DT;
      if (this.tick % 10 === 0) this.emit('u', p.id);
      if (p.hp <= 0 && !this.artSaves(p)) { p.hp = 0; p.dead = true; p.rev = 0; p.mk = false; this.emit('x', p.id); }
    }
  }
  // what the ground itself takes from a hero: always d hp (no armor, no relic, no dodge, no shield, no rnd, and it gives no invulnerability that would shield him from the monsters)
  groundHurt(p, d) {
    if (p.dead || this.won) return;
    p.hp -= d; this.emit('u', p.id);
    if (p.hp <= 0 && !this.artSaves(p)) { p.hp = 0; p.dead = true; p.rev = 0; p.mk = false; this.emit('x', p.id); }
  }
  // the pools of the terrain: a hero who has stood in one for terrain.after s loses terrain.harm hp every LAVA_EVERY s; who swims does not drown.
  // Not called while a boss arena stands: the pools are harmless then, and so is holy ground.
  lavaHurt(alive) {
    const { dmg, harm, after, pool } = this.dun.terrain, hot = dmg > 0;
    for (const p of alive) {
      if (p.dead || (pool === 'water' && p.cl.swim) || !this.terr.pool(p.x, p.y)) { p.lavAcc = 0; continue; }
      p.lavAcc += DT;
      if (p.lavAcc < after) continue;
      p.lavAcc -= LAVA_EVERY; this.groundHurt(p, harm);
    }
    // the monsters in it, or the undead on holy ground: every 10 ticks (spread by id) a share of their max hp, past any shield like a burn; the kill goes to the nearest hero, who lured it there
    for (let i = 0, n = this.enemies.length; i < n; i++) {
      const e = this.enemies[i];
      if ((this.tick + e.id) % 10 || e.dead || e.boss || e.arch.fly || e.under || !(hot ? this.terr.pool(e.x, e.y) : e.arch.undead && this.terr.site(e.x, e.y) === 'holy')) continue;
      this.foeLoses(e, hot ? LAVA_FOE : HOLY_FOE, alive);
    }
  }
  // a monster loses a share of its max hp to the map itself
  foeLoses(e, share, alive) {
    const d = e.maxHp * share; e.hp -= d; e.flash = 2; this.emit('h', r1(e.x), r1(e.y), Math.ceil(d), 1);
    if (e.hp > 0) return;
    let q = alive[0], bd = Infinity;
    for (const p of alive) { const d2 = (p.x - e.x) ** 2 + (p.y - e.y) ** 2; if (d2 < bd) { bd = d2; q = p; } }
    this.kill(e, q);
  }
  // ---------- the bosses that use the terrain: Vodník (flood) and Čert (pour) ----------
  // a pool of the map's own kind spreads from (x, y); at most m.n of them lie at once (no rnd)
  spill(m, x, y, R, b) {
    const S = this.terr.spill, id = this.nid++;
    if (S.length < m.n) S.push({ x, y, r: SPILL_FROM, R, t: 0, grow: m.grow, life: m.life, b: b || this.terr.plank(x, y, R, id & 1) });
  }
  // the natural pool nearest to (x, y) whose middle lies in the arena swells, unless it already does; false = there is none
  swell(m, x, y) {
    const A = this.bossArena, T = this.terr;
    if (!A) return false;
    let best = null, bd = Infinity;
    for (let cx = Math.floor((A.x - A.R) / LAND); cx <= Math.floor((A.x + A.R) / LAND); cx++) for (let cy = Math.floor((A.y - A.R) / LAND); cy <= Math.floor((A.y + A.R) / LAND); cy++) {
      const s = T.spot(cx, cy);
      if (!s || s.k !== 'pool') continue;
      const [px, py] = s.d[0], d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d >= bd || (px - A.x) * (px - A.x) + (py - A.y) * (py - A.y) >= A.R * A.R || T.spill.some((q) => q.x === px && q.y === py)) continue;
      bd = d; best = s;
    }
    if (best) this.spill(m, best.d[0][0], best.d[0][1], best.d[0][2] * SWELL, best.b);
    return !!best;
  }
  // the pools spread and dry up, and hurt the heroes in them (plain hp loss like the terrain lava's: no rnd, no dodge, no invulnerability); with the arena they are gone.
  // A hero who swims (Vodník, Vodyanoy) does not drown.
  spillStep(alive) {
    const T = this.terr, hot = T.cfg.dmg > 0;
    if (!this.bossArena) { T.spill = []; return; }
    for (const s of T.spill) { s.t += DT; s.r = Math.min(s.R, SPILL_FROM + (s.R - SPILL_FROM) * s.t / s.grow, s.R * (s.life - s.t) / SPILL_DRY); }
    T.spill = T.spill.filter((s) => s.t < s.life);
    for (const p of alive) {
      if (p.dead || (!hot && p.cl.swim) || !T.deep(p.x, p.y)) { p.lavAcc = 0; continue; }
      p.lavAcc += DT;
      if (p.lavAcc < (hot ? LAVA_EVERY : BREATH)) continue;
      p.lavAcc -= LAVA_EVERY; this.groundHurt(p, p.maxHp * (hot ? SCORCH : DROWN));
    }
  }
  // ---------- map events (events.js) ----------
  // the event of this tick once it runs. A boss arena at any time since its announcement calls it off, a won run and boss practice have none.
  liveEvent() {
    const e = this.practice || this.won ? null : this.evs.at(this.tick);
    return e && e.u >= 0 && this.bossTick < this.tick - e.u - EV_WARN ? e : null;
  }
  // the strikes of a storm and of the hunt, and the falling stars; the moon and the fog work where the monsters walk and shoot and where gems are picked up
  eventStep(alive) {
    const { n, kind, u } = this.evt, E = this.evs;
    if (kind === 'storm' || kind === 'rocks') {
      this.strike(alive, HIT.storm, (x, y) => { const b = E.falls(n, u, x, y); return !!b && (b[0] - x) * (b[0] - x) + (b[1] - y) * (b[1] - y) < BOLT_R * BOLT_R; });
    } else if (kind === 'hunt') {
      const r = u % WAVE - LANE_SEEN, l = E.lane(n, Math.floor(u / WAVE));
      if (r >= 0 && r < RIDE_N) this.strike(alive, HIT.hunt, (x, y) => E.ridden(l, r, x, y));
    } else if (kind === 'star' && u >= STAR_FALL) for (const p of alive) {
      if (p.starN === n) continue;
      const [x, y] = E.star(n, p.x, p.y);
      if (u < E.lands(n, x, y) || (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) >= STAR_R * STAR_R || ++p.star < STAR_NEED) continue;
      p.star = 0; p.starN = n; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * STAR_HEAL); this.emit('+', p.id); this.addXp(p, lvlNeed(p.level) * STAR_XP);
    } else if (kind === 'star' && u === 0) for (const p of this.players) p.star = 0;
  }
  // everyone at a place the strike hits: a hero loses a little (no rnd, no dodge, his last hp stays), a monster a lot; what is under the ground is safe
  strike(alive, h, at) {
    for (const p of alive) if (!(p.inv > 0) && at(p.x, p.y)) { p.hp = Math.min(p.hp, Math.max(1, p.hp - p.maxHp * h.hero)); this.emit('u', p.id); }
    for (let i = 0, n = this.enemies.length; i < n; i++) {
      const e = this.enemies[i];
      if (!e.dead && !e.boss && !e.under && at(e.x, e.y)) this.foeLoses(e, e.elite || e.mini || e.type >= 10 ? h.big : h.foe, alive);
    }
  }
  // the factor the ground adds to a hit of the weapon in this.cw (DOWNHILL, WET_SHOCK, ICE_BLOW). Bosses, fliers and ghosts do not mind the terrain.
  groundMul(e, p) {
    if (e.boss || e.arch.fly) return 1;
    const kind = WEAPONS[this.cw].kind, melee = MELEE.has(kind), pool = this.dun.terrain.pool;
    const m = !melee && this.terr.level(e.x, e.y) < p.ground ? DOWNHILL : 1, wet = pool === 'water' && kind === 'chain';
    return (wet || (pool === 'ice' && melee)) && this.terr.pool(e.x, e.y) ? m * (wet ? WET_SHOCK : ICE_BLOW) : m;
  }
  // main-hand weapons: a damage bonus against one kind of enemy, and every Nth hit a special effect (no rnd: the counter decides)
  heldBonus(e, dmg, p) {
    const w = WEAPONS[this.cw];
    if (!w.vs) return dmg;
    const T = this.tick * DT;
    const cat = e.boss ? 'boss' : (e.elite || e.big) ? 'big' : 'swarm';
    if (w.vs === cat || (w.vs === 'hurt' && e.hp < e.maxHp * 0.4) || (w.vs === 'full' && e.hp > e.maxHp * 0.7) || (w.vs === 'slowed' && (e.slowUntil > T || e.freezeUntil > T))) { dmg *= w.vsm; this.bf |= 1; }
    const n = p.hc[this.cw] = (p.hc[this.cw] || 0) + 1;
    if (n % w.procN === 0) {
      if (w.proc === 'crit') { dmg *= 2.5; this.bf |= 2; this.emit('k', r1(e.x), r1(e.y)); }
      else if (w.proc === 'bleed') { this.burn(e, dmg * 0.6, 3, p); this.bf |= 4; }
      else if (w.proc === 'stun') { if (!e.boss) { e.freezeUntil = T + 0.8; this.bf |= 8; } }
      else if (w.proc === 'heal') { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.03); this.bf |= 16; }
    }
    return dmg;
  }
  // a mrazík's frost: a 40 px slowing zone where it stands (no damage), at most one per second
  frost(e) {
    const T = this.tick * DT;
    if (T < (e.frCd || 0)) return;
    e.frCd = T + 1;
    this.hazard(e.x, e.y, 40, 0, 0, 'zone', { life: 1.2, every: 0.5, slow: 0.4 });
  }
  hurtEnemy(e, dmg, p, quiet) {
    if (e.dead || e.under) return;     // a mole under the ground cannot be hit
    if (e.em === 'ghost' && ++e.hits % 3 === 0) return;   // Duchová: every third hit passes right through
    e.hitT = this.tick * DT;           // when it was last hit (regen waits for quiet)
    this.bf = 0;            // what this hit was: 1 type bonus, 2 critical, 4 bleed, 8 stun, 16 heal
    if (p && this.cw >= 0) { dmg = this.heldBonus(e, dmg, p); const g = this.groundMul(e, p); if (g > 1) { dmg *= g; this.bf |= 1; } }
    if (e.markUntil > this.tick * DT) dmg *= 1 + e.markF;   // Leší's mark: +30 % from every hero while it lasts
    if (p && this.rel(p, 'mora') && (e.elite || e.mini || e.boss)) dmg *= 1.12;   // mora: +12 % against elites, mini-bosses and bosses (no rnd)
    if (p && this.rel(p, 'jezinka') && e.hp >= e.maxHp) dmg *= 1.25;   // jezinka: +25 % against a monster nobody has hurt yet (no rnd)
    if (p && this.rel(p, 'zora') && (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y) > 6400) dmg *= 1.2;   // zora: +20 % against a monster farther than 80 px (no rnd)
    if (p && this.rel(p, 'smrtka') && e.hp < e.maxHp * 0.25) dmg *= 1.3;   // smrtka: +30 % against a monster below a quarter of its hp (no rnd)
    if (p && this.rel(p, 'radegast') && (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y) < 1600) dmg *= 1.2;   // radegast: +20 % against a monster closer than 40 px (no rnd)
    if (p && this.rel(p, 'jarovit')) { let n = 0; for (const o of this.enemies) if (!o.dead && (o.x - p.x) * (o.x - p.x) + (o.y - p.y) * (o.y - p.y) < 6400 && ++n === 10) break; dmg *= 1 + 0.02 * n; }   // jarovit: +2 % per monster within 80 px, up to +20 % (no rnd)
    if (p && this.rel(p, 'dola') && p.hp >= p.maxHp) dmg *= 1.15;   // dola: +15 % while the hero's hp is full (no rnd)
    if (p && this.rel(p, 'lada')) dmg *= 1 + Math.min(0.15, 0.005 * p.level);   // lada: +0.5 % per hero level, up to +15 % (no rnd)
    if (p && this.rel(p, 'koren') && (p.dx || p.dy)) dmg *= 1.1;   // bludný kořen: +10 % while the hero is walking (no rnd)
    if (p && this.tick * DT < p.jitUntil) dmg *= 1.15;   // jitřenka: +15 % for 8 s after each level-up (no rnd)
    if (p && this.rel(p, 'mokos')) { let n = 0; for (const t of p.killT) if (this.tick - t < 200) n++; dmg *= 1 + 0.01 * Math.min(10, n); }   // mokoš: +1 % per kill in the last 10 s, up to +10 % (no rnd)
    if (p && this.rel(p, 'triglav')) dmg *= 1 + 0.02 * p.weapons.filter((w) => !WEAPON[w.id].held).length;   // triglav: +2 % per carried weapon, the main hand not counted (no rnd)
    if (p && !quiet) {
      if (this.rel(p, 'rarasek') && ++p.relHits % 5 === 0) dmg *= 2;   // rarasek: every fifth hit the hero lands deals double (a counter, no rnd)
      if (this.rel(p, 'vesna') && ++p.vesHits % 10 === 0) dmg *= 3;   // vesna: every tenth hit the hero lands deals triple (a counter, no rnd)
      if (this.rnd() < this.critChance(p)) { dmg *= this.rel(p, 'perun') ? 2.5 : 2; this.bf |= 2; this.emit('k', r1(e.x), r1(e.y)); }
      if (p.cl.burn) this.burn(e, dmg * p.cl.burn, 2, p);
    }
    if (p && e.beh === 'shield' && (p.x - e.x) * e.fx + (p.y - e.y) * e.fy > 0) dmg *= 0.3;   // a knight's shield takes 70 % off a hit from the side it faces
    if (p && e.beh === 'helma') { if ((p.x - e.x) * e.fx + (p.y - e.y) * e.fy > 0) dmg *= 0.3; else dmg *= 1.3; }   // a strasidlo's armour takes 70 % off from the front and adds 30 % from behind
    if (p && e.beh === 'word' && (p.x - e.x) * e.fx + (p.y - e.y) * e.fy < 0) dmg *= 1.5;   // a golem's word on its back: a hit from behind its facing takes 1.5x
    if (e.em === 'armour' && e.hp > e.maxHp * 0.5) dmg *= 0.5;   // Pancéřová: half damage while above half its life
    if (e.em === 'guard') { let g = 0; for (const o of this.enemies) if (o !== e && !o.dead && !o.boss && (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y) < 22500) g++; if (g >= 2) dmg *= 0.5; }   // Strážná: half damage with two or more monsters within 150 px
    if (e.em === 'rage' && e.rage < 15) { e.rage++; e.spd *= 1.04; }   // Stoupající: each hit speeds it up 4 %, up to 15 hits
    const sh = Math.min(e.shield || 0, dmg); e.shield = (e.shield || 0) - sh;   // an elite's shield takes the first hits (its ring stays up while it holds)
    e.hp -= dmg - sh; e.flash = 2;
    if (e.beh === 'frost' && dmg > 0) this.frost(e);   // a mrazík chills the ground round him on every hit
    if (p && !quiet && e.em === 'reflect') this.hurtPlayer(p, dmg * 0.3, e.x, e.y);   // Zrcadlová: 30 % of the hit goes back to the hero
    if (p) p.dmgDone += dmg;
    if (p && this.rel(p, 'leech')) p.hp = Math.min(p.maxHp, p.hp + dmg * 0.0005);   // leech: 0.05 % of the damage dealt comes back as hp [guess]
    if (p && !quiet && this.rel(p, 'bludicka')) this.slow(e, 0.15, 1);   // bludicka: a hit of the hero slows the monster 15 % for 1 s
    if (!quiet) this.emit('h', r1(e.x), r1(e.y), Math.ceil(dmg), this.bf);
    if (e.hp <= 0) this.kill(e, p);
  }
  burn(e, dps, secs, p) { e.burnDps = Math.max(e.burnDps || 0, dps); e.burnUntil = this.tick * DT + secs; e.burnOwner = p; }
  slow(e, f, secs) { if (e.boss) f *= 0.4; e.slowF = Math.max(e.slowUntil > this.tick * DT ? e.slowF : 0, f); e.slowUntil = this.tick * DT + secs; }
  knock(e, fromX, fromY, amt) {
    if (e.boss || !amt) return;
    const dx = e.x - fromX, dy = e.y - fromY, l = Math.sqrt((dx) * (dx) + (dy) * (dy)) || 1;
    e.kx += dx / l * amt * (e.big ? 0.4 : 1) * 6; e.ky += dy / l * amt * (e.big ? 0.4 : 1) * 6;
  }
  kill(e, p) {
    if (e.beh === 'revive' && !e.risen) { e.risen = true; e.hp = e.maxHp * 0.5; e.under = true; e.st = 1.2; return; }   // a revenant sinks into the earth on its first fall and rises at half hp
    if (e.beh === 'kostej' && !e.risen) { e.risen = true; e.hp = e.maxHp * 0.3; return; }   // a kostějův sluha gets up once at 30 % hp, no sinking
    e.dead = true;
    this.emit('d', r1(e.x), r1(e.y), e.boss ? 2 : e.elite || e.mini ? 1 : 0);
    if (e.em === 'splitter') this.brood(e, 0.25, 0.6, 1.0);   // Rozštěpená: breaks into two swarms, a quarter of its life each
    if (e.em === 'plague') this.hazard(e.x, e.y, 40, 0, 3, 'zone', { life: 4, every: 0.5 });   // Morová: a plague pool for 4 s where it fell
    if (p) { p.kills++; p.kinds[e.kid] = (p.kinds[e.kid] || 0) + 1; }
    if (p && this.rel(p, 'mokos')) { while (p.killT.length && this.tick - p.killT[0] >= 200) p.killT.shift(); p.killT.push(this.tick); }   // mokoš: the kill ticks of the last 10 s (200 ticks)
    if (p && p.amulet === 'svarog') this.explode(e, p);   // svarog (amulet): the monster explodes
    if (p && this.rel(p, 'zmok') && p.kills % 10 === 0 && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + 3);   // zmok: every 10th kill heals 3 hp (no rnd)
    if (p && this.kHeal && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * this.kHeal);   // Upír: a kill heals its hero (no rnd)
    if (e.boss) {
      this.aura = null;
      for (const [move] of e.mlist || []) if (move === 'flood' || move === 'pour') for (const q of this.players) if (!q.dead) q.seen.add('b_' + move);   // Vodník and Čert: everyone still standing
      if (this.bossArena && this.bossArena.owner === e.id) this.bossArena = null;   // the arena closes with its boss
      for (const h of this.enemies) if (h.type >= 10) h.dead = true;                  // the helpers leave with their boss
      if (e.stage === BOSS_STAGES.length - 1) {                                       // the last boss clears the dungeon (see victory)
        this.won = true; this.wonAt = this.tick * DT;
      }
      this.drop(e.x, e.y, 6, 0); for (let i = 0; i < 4; i++) this.drop(e.x + dcos(i * 1.6) * 8, e.y + dsin(i * 1.6) * 8, 3, 5);     // the others pay with a chest and coins
      this.drop(e.x - 6, e.y, 7, 5 + (e.stage % 3));   // a boss also drops the artifact chest (tier 7, v 5..7)
      return;
    }
    const owner = p || this.players[0];
    const xp = e.xp * (1 + 0.15 * Math.min(4, this.tick * DT * PACE / 120));
    this.drop(e.x, e.y, xp < 3 ? 0 : xp < 8 ? 1 : 2, xp);
    if (this.dun.mech === 'piles') { const rp = this.rnd(); if (rp < 0.15 && this.piles.length < 6) this.piles.push({ x: e.x, y: e.y, t: 5 }); }   // s11 Sedlec: a bone pile may rise where it fell
    if (e.beh === 'split' && !e.child) this.brood(e);      // a swarm breaks into two swarmlings (no rnd)
    if (e.beh === 'zmok' && !e.child) this.brood(e, 0.25, 0.6, 1.2);   // a žmolek breaks into two tiny ones (a quarter of its hp, 0.6x damage, 1.2x speed)
    // dub: an elite or mini-boss kill heals 10 % max hp
    if (e.elite || e.mini) { if (this.rel(owner, 'dub') && owner.hp > 0) owner.hp = Math.min(owner.maxHp, owner.hp + owner.maxHp * 0.1); this.relicRoll(e, owner); this.drop(e.x + 4, e.y, 6, 0); return; }   // a mini-boss drops a chest too
    const r = this.rnd();
    if (r < 0.10) this.drop(e.x + 3, e.y + 3, 3, 1);
    else if (r < 0.10 + 0.012 * this.heartLuck(owner)) { if (!this.noHeal) this.drop(e.x, e.y, 4, 0); }
    else if (r < 0.125 + 0.012 * this.heartLuck(owner)) this.drop(e.x, e.y, 5, 0);
  }
  // svarog: a monster that dies explodes, 15 dmg to every monster within 40 px (no rnd; the list is copied first, so the blasts' own kills and spawns do not join)
  explode(e, p) {
    for (const o of [...this.enemies]) if (o !== e && !o.dead && !o.under && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 1600) { o.hp -= 15; o.flash = 2; if (o.hp <= 0) this.kill(o, p); }
  }
  heartLuck(p) { return (p.cl.heartLuck || 1) * (this.rel(p, 'vila') ? 1.5 : 1); }   // vila: hearts drop 1.5x as often
  // a relic from an elite or a mini-boss: one rnd per kill; the first mini-boss of a run is sure, an elite 25 %; never more than MAX_RELICS, never a duplicate
  relicRoll(e, p) {
    const r = this.rnd();
    const sure = e.mini && !this.miniKilled;
    if (e.mini) this.miniKilled = true;
    if (sure || r < 0.25) {
      if (p.relics.length >= MAX_RELICS) return;
      const pool = RELICS.map((x) => x.id).filter((id) => !p.relics.includes(id));
      if (!pool.length) return;
      this.gainRelic(p, pool[Math.floor(this.rnd() * pool.length)]);
      return;
    }
    // the amulet chest: the same draw r, no rnd of its own; r in [0.25, 0.31) is 6 % of the rolls, and the bin picks one of the five amulets
    if (r < 0.31 && !p.amulet) this.drop(e.x - 4, e.y, 7, Math.min(4, Math.floor((r - 0.25) / 0.012)));
  }
  gainRelic(p, id) {
    p.relics.push(id);
    if (id === 'bulwark') { p.relShield = 1; p.relCd = 0; }
    if (id === 'skritek') p.rr += 1;   // skritek: one more level-up reroll for the run
    this.recalc(p);
  }
  // the brood splits on death: two swarmlings, 30 % of its max HP, 80 % damage, 60 % size, 1.15x speed; they do not split again (a žmolek passes its own shares)
  brood(e, hpF = 0.3, dmgF = 0.8, spdF = 1.15) {
    for (let i = 0; i < 2; i++) {
      const r = e.r * 0.6;
      const [x, y] = this.bossArena ? this.inArena(e.x + (i ? 6 : -6), e.y, r) : [e.x + (i ? 6 : -6), e.y];   // the arena wall holds them too (no rnd)
      this.enemies.push({ id: this.nid++, type: e.type, kid: e.kid, arch: e.arch, beh: 'split', x, y, kx: 0, ky: 0, t: 0,
        hp: e.maxHp * hpF, maxHp: e.maxHp * hpF, dmg: e.dmg * dmgF, spd: e.spd * spdF, r, xp: e.xp * 0.5, dead: false, flash: 0, slowUntil: 0, slowF: 0, freezeUntil: 0, hm: null,
        boss: false, elite: false, big: false, st: 0, dashX: 0, dashY: 0, hunt: false, under: false, child: true });
    }
  }
  drop(x, y, tier, v) {
    // xp gems and coins that land next to one of the last few drops fuse into it (same xp in total, fewer sprites and events)
    if (tier <= 3) {
      for (let i = this.picks.length - 1; i >= 0 && i >= this.picks.length - 40; i--) {
        const g = this.picks[i];
        if (g.mag || g.tier > 3 || (g.tier === 3) !== (tier === 3) || (g.x - x) ** 2 + (g.y - y) ** 2 >= 49) continue;
        g.v += v; if (g.tier < 3) g.tier = g.v < 3 ? 0 : g.v < 8 ? 1 : 2;
        return;
      }
    }
    this.picks.push({ id: this.nid++, tier, x, y, v, mag: false });
  }

  // Utopenec's minion and Hejkal's lure, once per step for each living hero (both read the enemies as they stood before this step's spawns)
  updateMinions(T, alive) {
    for (const p of alive) {
      if (p.cl.lure) {
        const L = p.cl.lure;
        p.lureCd -= DT;
        if (p.lureCd <= 0) {
          p.lureCd = L.every;
          this.emit('r', r1(p.x), r1(p.y), L.r, 6);
          for (const e of this.enemies) {
            if (e.dead || e.boss) continue;
            const dx = p.x - e.x, dy = p.y - e.y, d = Math.sqrt(dx * dx + dy * dy);
            if (d > 0 && d < L.r) { const k = Math.min(d - 10, L.pull); if (k > 0) { e.x += dx / d * k; e.y += dy / d * k; } }
          }
        }
      }
      if (p.cl.anvil) {                                   // Svarožič's anvil: a ring round him hurts and knocks back every foe inside
        const A = p.cl.anvil;
        p.anvilCd -= DT;
        if (p.anvilCd <= 0) {
          p.anvilCd = A.every;
          this.emit('r', r1(p.x), r1(p.y), A.r, 6);
          const hit = this.enemies.filter((e) => !e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (A.r + e.r) ** 2);
          for (const e of hit) { this.hurtEnemy(e, this.dmgMul(p) * A.dmg, p, true); if (!e.boss) this.knock(e, p.x, p.y, A.knock); }
        }
      }
      if (p.cl.mend) {                                    // Mokoš's thread: every 10 s every hero within r (herself too) is mended by f of his max hp
        const M = p.cl.mend;
        p.mendCd -= DT;
        if (p.mendCd <= 0) {
          p.mendCd = M.every;
          this.emit('r', r1(p.x), r1(p.y), M.r, 3);
          for (const q of this.players) if (!q.dead && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < M.r * M.r) q.hp = Math.min(q.maxHp, q.hp + q.maxHp * M.f);
        }
      }
      if (p.cl.brew) {                                    // Ježibaba's brew: a poison pool (the zone kind) under the nearest non-boss foe within r
        const B = p.cl.brew;
        p.brewCd -= DT;
        if (p.brewCd <= 0) {
          p.brewCd = B.every;
          let best = null, bd = B.r * B.r;
          for (const e of this.enemies) {
            if (e.dead || e.boss || e.under) continue;
            const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
            if (d < bd) { bd = d; best = e; }
          }
          if (best) this.objs.push({ id: this.nid++, kind: 'z', wid: 'kotel', wix: WEAPON_IDX.kotel, x: best.x, y: best.y, r: B.area, life: B.dur, tick: 0, every: B.tick, dmg: this.dmgMul(p) * B.dmg, slow: 0, owner: p });
        }
      }
      if (p.cl.mark) {                                    // Leší's mark: the nearest non-boss foe within r gets +f for dur s (the first one at the lowest distance wins)
        const M = p.cl.mark;
        p.markCd -= DT;
        if (p.markCd <= 0) {
          p.markCd = M.every;
          let best = null, bd = M.r * M.r;
          for (const e of this.enemies) {
            if (e.dead || e.boss || e.under) continue;
            const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
            if (d < bd) { bd = d; best = e; }
          }
          if (best) { best.markUntil = T + M.dur; best.markF = M.f; this.emit('r', r1(best.x), r1(best.y), 16, 6); }
        }
      }
      const C = p.cl.minion;
      if (!C) continue;
      let m = p.mn;
      if (!m) m = p.mn = { x: p.x, y: p.y, hp: C.hp, cd: 0, rt: 0 };
      if (m.hp <= 0) { m.rt -= DT; if (m.rt <= 0) { m.hp = C.hp; m.x = p.x; m.y = p.y; } continue; }
      // follow: glide to a point just behind the hero
      const tx = p.x - p.face * 18, ty = p.y + 10, dx = tx - m.x, dy = ty - m.y, d = Math.sqrt(dx * dx + dy * dy), st = C.speed * DT;
      if (d > st) { m.x += dx / d * st; m.y += dy / d * st; } else { m.x = tx; m.y = ty; }
      // contact wears it down: every enemy that touches it costs bite HP per second
      for (const e of this.enemies) {
        if (e.dead) continue;
        const ex = e.x - m.x, ey = e.y - m.y, rr = 8 + e.r;
        if (ex * ex + ey * ey < rr * rr) m.hp -= C.bite * DT;
      }
      if (m.hp <= 0) { m.hp = 0; m.rt = C.respawn; continue; }
      m.cd -= DT;
      if (m.cd <= 0) {                       // strike the nearest enemy in range (the first one on a tie)
        let best = null, bd = C.range * C.range;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const ex = e.x - m.x, ey = e.y - m.y, d2 = ex * ex + ey * ey;
          if (d2 < bd) { bd = d2; best = e; }
        }
        if (best) { m.cd = C.cd; this.hurtEnemy(best, this.dmgMul(p) * C.dmg, p); }
      }
    }
  }

  // co-op synergy: a tank (armor below 1) with a healer (regen or healAura) alive within SYNERGY_R takes TANK_SYNERGY of the damage on top of its armor
  tankSynergy(p) {
    if (!(p.cl.armor < 1)) return 1;
    return this.players.some((q) => q !== p && !q.dead && (q.cl.regen || q.cl.healAura) && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < SYNERGY_R * SYNERGY_R) ? TANK_SYNERGY : 1;
  }

  // s19: a point (radius r) is pushed out of every thorn bush it lies in (a sliding wall); bosses ignore the bushes
  blockThorns(x, y, r) {
    for (const [tx, ty] of THORNS) {
      const dx = x - tx, dy = y - ty, d2 = dx * dx + dy * dy, m = THORN_R + r;
      if (d2 < m * m && d2 > 0) { const d = Math.sqrt(d2); x = tx + dx / d * m; y = ty + dy / d * m; }
    }
    return [x, y];
  }
  hurtPlayer(p, dmg, fromX, fromY) {
    if (p.dead || p.inv > 0 || this.won) return;
    if (this.tick * DT < p.wardUntil) { p.inv = p.wardUntil - this.tick * DT; return; }   // sudicka: boss contact, thorns and the tide clear inv first; give it back, for the flicker and for strike()
    const dodge = (p.cl.dodge || 0) + 0.03 * this.pl(p, 'plast');   // plast (passive): +3 % dodge per level; the roll is only drawn when the chance is non-zero
    if (dodge && this.rnd() < dodge) { p.inv = 0.2; this.emit('m', p.id); return; }
    if (p.relShield > 0) { p.relShield = 0; p.inv = 0.5; return; }   // bulwark: the charge takes this hit (no rnd)
    if (p.cl.blink && p.blinkCd <= 0) {
      p.blinkCd = 8; p.inv = 1;
      const a = datan2(p.y - fromY, p.x - fromX);
      p.x += dcos(a) * 30; p.y += dsin(a) * 30;
      this.emit('r', r1(p.x), r1(p.y), 14, 5); return;
    }
    if (this.mark && this.mark.pid === p.id && this.tick * DT < this.mark.until) dmg *= 1.3;   // r2: the marked player takes 30 % more
    if (p.mk) dmg *= 1.3;   // doktor faust's contract: the marked hero takes 30 % more until he dies
    dmg *= (p.cl.armor || 1);
    dmg *= (1 - 0.06 * this.pl(p, 'rytina'));   // rytina (passive): -6 % damage taken per level
    dmg *= this.rel(p, 'kikimora') ? 0.92 : 1;   // kikimora: -8 % damage taken
    if (this.rel(p, 'berehyne') && p.hp < 0.35 * p.maxHp) dmg *= 0.8;   // berehyně: -20 % damage taken while under 35 % hp, judged before the hit (no rnd)
    dmg *= this.tankSynergy(p);
    p.dmgTaken += dmg; p.hp -= dmg; p.inv = 0.5; p.lastHurt = this.tick * DT;
    this.emit('u', p.id);
    if (p.hp <= 0 && !this.artSaves(p)) { p.hp = 0; p.dead = true; p.rev = 0; p.mk = false; this.emit('x', p.id); }
    else {
    if (this.rel(p, 'sudicka') && p.hp < 0.3 * p.maxHp && p.lastHurt >= p.wardAt) {   // sudicka: a hit that leaves the hero under 30 % hp wards him for 2 s, at most every 60 s (no rnd)
      p.wardAt = p.lastHurt + 60; p.wardUntil = p.lastHurt + 2; p.inv = 2; this.emit('r', r1(p.x), r1(p.y), 24, 6);
    }
    if (this.rel(p, 'meluzina') && p.lastHurt >= p.gustAt) {   // meluzina: a hit that lands blows the monsters within 60 px about 30 px away, at most every 5 s (a big one less, a boss not; no rnd)
      p.gustAt = p.lastHurt + 5; this.emit('r', r1(p.x), r1(p.y), 60, 6);
      for (const e of this.enemies) if (!e.dead && !e.under && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (60 + e.r) ** 2) this.knock(e, p.x, p.y, 20);
    }
    }
  }

  // the marks for the bestiary and the achievements (SEEN_KEYS): what the hero stands on, the event round him, a footbridge crossed.
  // They change nothing in the run and go to nobody before its end.
  mark_(p, under) {
    const seen = p.seen;
    if (p.ground) seen.add(p.ground > 0 ? 'hill' : 'hollow');
    if (under) seen.add(under === 'pool' ? this.terr.cfg.pool : under);
    if (!under && !seen.has('road') && this.terr.road(p.x, p.y)) seen.add('road');
    if (under === 'bridge') p.plank ??= [p.x, p.y];
    else if (p.plank) {   // off the planks: a crossing is one that ends far enough from where he got on
      if ((p.x - p.plank[0]) ** 2 + (p.y - p.plank[1]) ** 2 >= CROSSED * CROSSED) seen.add('x_bridge');
      p.plank = null;
    }
    if (this.evt) { seen.add('ev_' + this.evt.kind); if (this.evt.u === EV_LEN - 1) seen.add('sv_' + this.evt.kind); }
  }
  // a hero's hit brought down a tree or a skull heap (terrain.js strike gives its kind)
  felled(p, kind) { if (kind) p.seen.add(kind).add('x_' + kind); }

  // ---------- main step ----------
  step() {
    if (this.over) return;
    this.tick++; this.ev.length = 0; this.evt = this.liveEvent();
    const T = this.tick * DT;
    const alive = this.players.filter((p) => !p.dead);
    if (!alive.length) { this.finish(this.won); return; }

    // players
    for (const p of this.players) {
      p.inv = Math.max(0, p.inv - DT); p.blinkCd = Math.max(0, p.blinkCd - DT);
      if (this.rel(p, 'bulwark') && !p.relShield && ++p.relCd >= 1200) { p.relShield = 1; p.relCd = 0; }   // bulwark: a new charge each 60 s (1200 ticks) while none is up
      if (p.art === 'perunuv_hrom' && !p.dead && ++p.artCd >= 480) { p.artCd = 0; for (const e of this.nearest(p.x, p.y, 220, 3, [])) this.hurtEnemy(e, 30, p); }   // perunuv_hrom (artifact): every 8 s a bolt on the nearest three monsters within 220 px, 30 damage (no rnd)
      if (p.dead) {
        if (this.players.length > 1 && !p.gone) {
          const helper = alive.find((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 18 * 18);
          p.rev = helper ? p.rev + DT : Math.max(0, p.rev - DT);
          if (p.rev >= 3) { helper.revs++; p.dead = false; p.hp = Math.ceil(p.maxHp / 2); p.inv = 2; p.rev = 0; this.emit('v', p.id); }
        }
        continue;
      }
      let sp = p.spd * this.songMul(p);   // the song speeds the singers and their allies
      // the player's own water zones: faster inside for swimmers, healing for the blessed
      const wet = !!(p.cl.swim || p.cl.bless) && this.objs.some((o) => o.kind === 'z' && o.owner === p && o.wid === 'louze' && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < o.r * o.r);
      if (wet && p.cl.swim) sp *= p.cl.swim;
      for (const h of this.hazards) if (h.slow > 0 && (p.x - h.x) ** 2 + (p.y - h.y) ** 2 < h.r * h.r) sp *= 1 - h.slow;   // inside a peat pool: slower, no damage
      if (this.aura && (p.x - this.aura.x) ** 2 + (p.y - this.aura.y) ** 2 < this.aura.r * this.aura.r) sp *= 1 - this.aura.f;   // morena's cold
      if (this.dun.mech === 'thorns' && THORNS.some(([x, y]) => (p.x - x) ** 2 + (p.y - y) ** 2 < THORN_HURT * THORN_HURT)) sp *= 1 - THORN_SLOW;
      if (this.dun.mech === 'flood' && Math.sqrt(p.x * p.x + p.y * p.y) > floodR(T)) sp *= 1 - FLOOD_SLOW;   // s22: outside the water a hero is slowed
      if (this.rel(p, 'hastrman') && p.hp < p.maxHp / 2) sp *= 1.2;   // hastrman: +20 % move speed below half hp
      if (p.stunUntil > this.tick * DT) sp = 0;   // a lightning pulse stuns: no walking until it passes (0.5 s)
      sp *= this.terr.walk(p.x, p.y, p.dx, p.dy);   // slopes, pools, roads and cover
      p.x += p.dx * sp * DT; p.y += p.dy * sp * DT;
      p.ground = this.terr.level(p.x, p.y);   // -1 hollow, 0 flat, 1 hill
      const under = this.terr.under(p.x, p.y);
      p.site = under === 'pool' ? '' : under; // the wood, circle, ... he stands in, or ''
      this.mark_(p, under);
      if (p.site === 'spring' && p.hp < p.maxHp * SPRING_TO) p.hp = Math.min(p.maxHp * SPRING_TO, p.hp + p.maxHp * SPRING_HEAL * DT);
      if (this.dun.mech === 'gates') {          // s13: a gate sends the player to the other one, then 2.5 s of rest
        p.gateCd = Math.max(0, p.gateCd - DT);
        if (p.gateCd <= 0) for (const [i, g] of GATES.entries()) if ((p.x - g[0]) ** 2 + (p.y - g[1]) ** 2 < 14 * 14) { const o = GATES[1 - i]; p.x = o[0]; p.y = o[1]; if (this.bossArena) [p.x, p.y] = this.inArena(p.x, p.y, WALL_HOLD); p.gateCd = 2.5; break; }   // inside a boss arena the exit is held by its wall
      }
      if (this.dun.mech === 'thorns') {          // s19: the bushes block the way, and the thorns round them slow and hurt
        [p.x, p.y] = this.blockThorns(p.x, p.y, TOUCH_R);
        if (THORNS.some(([x, y]) => (p.x - x) ** 2 + (p.y - y) ** 2 < THORN_HURT * THORN_HURT)) {
          p.thAcc += DT; if (p.thAcc >= 0.5) { p.thAcc -= 0.5; p.inv = 0; this.hurtPlayer(p, THORN_DMG, p.x, p.y); }
        } else p.thAcc = 0;
      }
      if (this.dun.mech === 'flood') {          // s22: the water pushes a hero back inside its line (FLOOD_PUSH px/s at most)
        const R = floodR(T), dd = Math.sqrt(p.x * p.x + p.y * p.y);
        if (dd > R) { const k = Math.min(dd - R, FLOOD_PUSH * DT) / dd; p.x -= p.x * k; p.y -= p.y * k; }
      }
      if (this.dun.mech === 'gravity') {          // s24: the wells pull a hero in (a boss arena's wall still holds him)
        const [gx, gy] = gravStep(p.x, p.y, T); p.x += gx; p.y += gy;
        if (this.bossArena) [p.x, p.y] = this.inArena(p.x, p.y, WALL_HOLD);
      }
      if (p.dx) p.face = p.dx > 0 ? 1 : -1;
      if (p.cl.regen) p.hp = Math.min(p.maxHp, p.hp + p.cl.regen * DT);
      if (this.rel(p, 'rusalka')) p.hp = Math.min(p.maxHp, p.hp + 0.5 * DT);   // rusalka: +0.5 hp per second
      if (this.rel(p, 'kupala') && !this.enemies.some((o) => !o.dead && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 120 * 120)) p.hp = Math.min(p.maxHp, p.hp + 0.4 * DT);   // kupala: +0.4 hp per second while no living monster is within 120 px (no rnd)
      if (p.amulet === 'zivena') p.hp = Math.min(p.maxHp, p.hp + 0.4 * DT);   // zivena (amulet): +0.4 hp per second
      if (wet && p.cl.bless) p.hp = Math.min(p.maxHp, p.hp + p.cl.bless * DT);   // River Blessing
      if (p.cl.healAura) for (const q of alive) if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 70 * 70) q.hp = Math.min(q.maxHp, q.hp + p.cl.healAura * DT * (q === p ? 0.4 : 1));
      if (p.cl.freeze && (p.freezeCd -= DT) <= 0) {
        p.freezeCd = 10; this.emit('r', r1(p.x), r1(p.y), 60, 6);
        for (const e of this.enemies) if (!e.dead && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (60 + e.r) ** 2) { e.freezeUntil = T + (e.boss ? 0.8 : 2); }
      }
      if (this.rel(p, 'klekanice')) {   // klekanice: 2 s (40 ticks) without moving rings the evening bell once a monster is within 80 px: each stands 1.5 s (a boss not), then 30 s of rest (no rnd)
        p.stillT = p.dx || p.dy ? 0 : p.stillT + 1;
        if (p.stillT >= 40 && this.tick >= p.bellAt) {
          const near = this.enemies.filter((e) => !e.dead && !e.under && !e.boss && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (80 + e.r) ** 2);
          if (near.length) {
            p.bellAt = this.tick + 600; this.emit('r', r1(p.x), r1(p.y), 80, 6);
            for (const e of near) e.freezeUntil = Math.max(e.freezeUntil, T + 1.5);
          }
        }
      }
      if (this.rel(p, 'permonik') && ++p.perT >= 400) {   // permonik: every 20 s (400 ticks) the xp gems and coins within 160 px fly in; with none there he waits (no rnd)
        const found = this.picks.filter((g) => !g.mag && g.tier <= 3 && (g.x - p.x) ** 2 + (g.y - p.y) ** 2 < 160 * 160);
        if (found.length) {
          p.perT = 0; this.emit('r', r1(p.x), r1(p.y), 160, 6);
          for (const g of found) g.mag = true;
        }
      }
      if (p.cl.aura) {                                    // Drowning Aura: the enemies within 30 px take damage twice a second
        p.auraAcc += DT;
        if (p.auraAcc >= 0.5) { p.auraAcc -= 0.5; const ad = this.dmgMul(p) * p.cl.aura * 0.5; this.near(p.x, p.y, 30, (e) => this.hurtEnemy(e, ad, p, true)); }
      }
    }

    if (this.gust) for (const p of alive) {   // s12: the wind pushes every living player; inside a boss arena it slides him along the wall, never over it
      p.x += this.gust.dx * DT; p.y += this.gust.dy * DT;
      if (this.bossArena) [p.x, p.y] = this.inArena(p.x, p.y, WALL_HOLD);
    }
    if (this.dun.mech === 'tide' && this.tick % 10 === 0) { const R = this.arenaR(T); for (const p of alive) if (Math.sqrt(p.x * p.x + p.y * p.y) > R) { p.inv = 0; this.hurtPlayer(p, WATER_DMG, p.x, p.y); } }   // m5: the water hurts every 0.5 s (its own hits ignore the 0.5 s invulnerability, so they land on time)
    if (this.dun.mech === 'spoke') this.spokeHurt(T, alive);   // s27: the sun-wheel's arms hurt the heroes they touch
    if (this.dun.mech === 'chain') this.tether(T);   // r4: the chain pulls a stretched pair back
    if (this.terr.spill.length) this.spillStep(alive);
    if (this.bossArena) this.arenaHurt(alive); else if (!this.won) this.lavaHurt(alive);
    if (this.evt) this.eventStep(alive);
    this.updateMinions(T, alive);
    this.objs = this.objs.filter((o) => !o.dummy);   // orbit blades are rebuilt every step
    if (!this.won) this.director(T, alive);
    this.updateEchoes(alive);
    this.gridBuild();
    this.updateEnemies(T, alive);
    this.updatePiles(alive);
    this.updateHazards(T, alive);
    for (const p of this.players) if (!p.dead) this.fire(p, T);
    this.cw = -1;
    this.updateObjs(T);
    this.cw = -1;
    this.updatePicks(alive);
    this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.bossArena) this.bossTick = this.tick;
    if (this.won) this.victory();
    else if (!this.over && T >= HARD_END) this.finish(false);
  }
  // the end of every step after the last boss fell: what is left of the monsters and their shots goes, no choice holds the world, and after VICTORY s the run ends
  victory() {
    for (const e of this.enemies) this.emit('d', r1(e.x), r1(e.y), 0);
    this.enemies = []; this.ebul = []; this.hazards = []; this.piles = []; this.echoQ = []; this.gust = null;
    for (const p of this.players) p.pending = [];
    if (this.tick * DT >= this.wonAt + VICTORY) this.finish(true);
  }

  finish(cleared) {
    cleared = cleared || this.won;   // a run quit after the last boss is still a clear, and its time is the fall of the boss
    this.over = { cleared, time: this.won ? this.wonAt : this.tick * DT, players: this.players.map((p) => ({ id: p.id, kills: p.kills, kinds: p.kinds, evo: p.weapons.filter((w) => w.lvl > MAX_ITEM_LVL).length, coins: p.coins, reward: p.reward, dead: p.dead, dmg: Math.round(p.dmgDone), taken: Math.round(p.dmgTaken), revs: p.revs, seen: [...p.seen].sort() })) };
  }

  // ---------- enemy spawning ----------
  director(T, alive) {
    const d = this.dun, n = this.players.length;
    const Tp = T * PACE;                                   // difficulty clock
    // elites at 2:00 and 4:00; bosses at 1:00, 3:00 and 5:00
    if (this.eliteDone < 2 && T >= 120 + this.eliteDone * 120) { this.eliteDone++; this.spawn(alive, 5, true); }
    // mini-bosses at fixed times, not during a stage boss fight (no rnd of their own): the dungeon's last roster monster, tougher, with a chest on its death
    // (it waits while a stage boss lives: a boss fight is the boss and its helpers only)
    // the miniboss waits while a mara stands (her slot is the last one in s20: one at a time)
    if (this.miniDone < d.mini.length && T >= d.mini[this.miniDone] && !this.enemies.some((e) => e.boss && !e.dead) && !(ARCH[d.roster[d.roster.length - 1][0]].beh === 'hag' && this.enemies.some((e) => e.beh === 'hag' && !e.dead))) { this.miniDone++; this.spawn(alive, d.roster.length - 1, false, true); }
    // one stage boss at a time: a due boss waits until the one alive dies, so there is only ever one boss arena (it closes with its boss)
    const st = BOSS_STAGES[this.bossN];
    // s29: the last boss waits on the top of the mountain until a hero comes up
    const top = this.bossN === BOSS_STAGES.length - 1 && d.terrain.rise, up = !top || alive.some((p) => (p.x - top.x) ** 2 + (p.y - top.y) ** 2 < (d.arena.r * TOP_NEAR) ** 2);
    if (st && T >= st.at && up && !this.enemies.some((e) => e.boss && !e.dead)) { this.spawn(alive, 6 + this.bossN, true); this.bossN++; this.emit('B', this.bossN); }
    // r2 Wild Hunt: every 20 s the horn picks one alive player (one rnd, always); marked for 6 s, six hounds come out on a 260 ring round him
    if (d.mech === 'mark' && this.tick % 400 === 0) {
      const pick = alive[Math.floor(this.rnd() * alive.length)];
      if (!(this.mark && T < this.mark.until)) {
        this.mark = { pid: pick.id, until: T + 6 };
        for (let k = 0; k < 6; k++) { const m = this.spawn(alive, 0, false); const a = k / 6 * 6.283; m.x = pick.x + dcos(a) * 260; m.y = pick.y + dsin(a) * 260; }
      }
    }
    // r4 Morana's shackles: every 30 s two different alive heroes are linked for 8 s (two rnd: the first, then the second among the others)
    if (d.mech === 'chain' && this.tick % CHAIN_EVERY === 0 && alive.length >= 2) {
      const i = Math.floor(this.rnd() * alive.length);
      let j = Math.floor(this.rnd() * (alive.length - 1)); if (j >= i) j++;
      this.chain = { a: alive[i].id, b: alive[j].id, until: T + CHAIN_FOR };
    }
    // s12 Krakonoš: a gust every 9 s (one rnd for its angle), 3 s long, 46 units/s; it lasts until its time is up
    if (this.gust && (this.gust.left -= DT) <= 1e-9) this.gust = null;
    if (d.mech === 'gust' && this.tick % 180 === 0) { const a = this.rnd() * 6.283; this.gust = { dx: dcos(a) * 46, dy: dsin(a) * 46, left: 3 }; }
    // s10 Rasel: every 6 s one peat pool near a random player (3 rnd calls), at most 3 alive; a pool slows, it never hurts
    if (d.mech === 'peat' && this.tick % 120 === 0 && this.hazards.filter((h) => h.slow > 0).length < 3) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      const x = tp.x + (this.rnd() * 2 - 1) * 260, y = tp.y + (this.rnd() * 2 - 1) * 260;
      this.hazard(x, y, 22, 0, 0, 'zone', { life: 8, every: 1, slow: 0.4 });
    }
    // s14 Bog: every 5 s a mud patch near a random player (2 rnd), at most 3 alive; it slows the players and the monsters inside, never hurts
    if (d.mech === 'mud' && this.tick % 100 === 0 && this.hazards.filter((h) => h.mud).length < 3) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      this.hazard(tp.x + (this.rnd() * 2 - 1) * 260, tp.y + (this.rnd() * 2 - 1) * 260, 26, 0, 0, 'zone', { life: 6, every: 0.5, slow: 0.5, mud: true });
    }
    // s15 Bell tower: every 8 s the bell rings a ring 178..200 round the tower (no rnd); it hurts only the players inside that band
    if (d.mech === 'bell' && this.tick % 160 === 0) this.hazard(0, 0, 200, 1.6, BELL_DMG, 'aoe', { inner: 178 });
    // s18 Lava cracks: every 4 s a crack opens near a random player (2 rnd); 1 s telegraph, then 3 s of lava (LAVA_DMG every 0.5 s), so one at a time
    if (d.mech === 'lava' && this.tick % 80 === 0) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      this.hazard(tp.x + (this.rnd() * 2 - 1) * 200, tp.y + (this.rnd() * 2 - 1) * 200, 30, 1.0, LAVA_DMG, 'zone', { life: 3, every: 0.5, lava: true });
    }
    // s16 Glass mountain: every 3 s one shard lands near a random player (2 rnd): a small telegraph that hurts when it fires
    if (d.mech === 'shards' && this.tick % 60 === 0) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      this.hazard(tp.x + (this.rnd() * 2 - 1) * 160, tp.y + (this.rnd() * 2 - 1) * 160, 14, 1.0, SHARD_DMG, 'aoe');
    }
    // s23 Lightning steppe: every 2.5 s a bolt marks a spot within 200 px of a random hero (3 rnd: the hero, then x and y); it strikes after 1 s, and a hero it hits is stunned 0.5 s
    if (d.mech === 'storm' && this.tick % STORM_EVERY === 0) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      const x = tp.x + (this.rnd() * 2 - 1) * STORM_SPREAD, y = tp.y + (this.rnd() * 2 - 1) * STORM_SPREAD;
      this.hazard(x, y, STORM_R, STORM_FUSE, STORM_DMG, 'aoe', { bolt: true, stun: STORM_STUN });
    }
    // s25 Geyser vale: every 3 s one of the four vents (1 rnd) is marked; it erupts after 1 s (see updateHazards push)
    if (d.mech === 'geyser' && this.tick % GEY_EVERY === 0) {
      const v = GEY_VENTS[Math.floor(this.rnd() * GEY_VENTS.length)];
      this.hazard(v[0], v[1], GEY_R, GEY_FUSE, GEY_DMG, 'aoe', { push: GEY_PUSH });
    }
    // s26 Thicket grove: every 4 s a thicket zone grows near a random hero (3 rnd: the hero, x, y); at most THICKET_MAX alive
    if (d.mech === 'thicket' && this.tick % THICKET_EVERY === 0 && this.hazards.filter((h) => h.thicket).length < THICKET_MAX) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      const x = tp.x + (this.rnd() * 2 - 1) * THICKET_SPREAD, y = tp.y + (this.rnd() * 2 - 1) * THICKET_SPREAD;
      this.hazard(x, y, THICKET_R, 0, THICKET_DMG, 'zone', { life: THICKET_LIFE, every: 0.5, slow: THICKET_SLOW, thicket: true });
    }
    // s28 Split crag: every 5 s (100 ticks at DT 1/20) a fissure opens (4 rnd: the hero, centre x, centre y, angle); five telegraph circles along it; at most QUAKE_MAX fissures alive
    if (d.mech === 'quake' && this.tick % QUAKE_EVERY === 0 && this.hazards.filter((h) => h.quake).length < QUAKE_MAX * 5) {
      const tp = alive[Math.floor(this.rnd() * alive.length)];
      const cx = tp.x + (this.rnd() * 2 - 1) * QUAKE_SPREAD, cy = tp.y + (this.rnd() * 2 - 1) * QUAKE_SPREAD, a = this.rnd() * 6.283;
      for (let k = -2; k <= 2; k++) this.hazard(cx + dcos(a) * k * QUAKE_STEP, cy + dsin(a) * k * QUAKE_STEP, QUAKE_R, QUAKE_FUSE, QUAKE_DMG, 'aoe', { stun: QUAKE_STUN, quake: true });
    }
    const ramp = Math.min(Tp, 480) / 60;
    let rate = (0.7 + 0.9 * ramp) * this.cMul * d.spawn * (this.enemies.some((e) => e.boss && !e.dead) ? 0 : 1) * (this.eliteRush ? 0.14 : 1)   // no ordinary monsters while a boss lives: it brings its own helpers; elite rush: a slow stream of elites
    const cap = Math.round((60 + 22 * ramp) * (1 + 0.5 * (n - 1)) * (d.cap ?? 1));   // d.cap: the dungeon's own multiplier on the ordinary cap (default 1; r5 sets it)
    this.spawnAcc += rate * DT;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.enemies.length >= cap) continue;
      if (this.eliteRush) { this.spawn(alive, 5, true); continue; }   // Elitní příval: the stream is elites only (one spawn, as the roster pick below)
      let tot = 0; const avail = [];
      for (const [i, r] of d.roster.entries()) if (Tp >= r[2]) { avail.push(i); tot += d.roster[i][3] * (i === avail.length - 1 && 1); }
      let x = this.rnd() * tot, idx = avail[0];
      for (const i of avail) { x -= d.roster[i][3]; if (x <= 0) { idx = i; break; } }
      if (ARCH[d.roster[idx][0]].beh === 'coffin' && this.enemies.filter((e) => e.beh === 'coffin' && !e.dead).length >= 2) continue;   // rakevs never walk in, so at most two stand on the field
      if (ARCH[d.roster[idx][0]].beh === 'hag' && this.enemies.filter((e) => e.beh === 'hag' && !e.dead).length >= 1) continue;   // mara: one on the field at a time (one per dungeon at most)
      if (ARCH[d.roster[idx][0]].beh === 'pack') { this.packSpawn(alive, idx); continue; }   // a vlčí mládě comes in a pack of five
      if (ARCH[d.roster[idx][0]].beh === 'horde') { this.hordeSpawn(alive, idx); continue; }   // a zombie comes in a horde of eight
      const group = ARCH[d.roster[idx][0]].beh === 'zig' ? 3 + Math.floor(this.rnd() * 3) : 1;
      for (let g = 0; g < group; g++) this.spawn(alive, idx, false);
    }
  }

  // a zombie horde: eight shamblers, the seven round the lead 16 px off it
  hordeSpawn(alive, idx) {
    const L = this.spawn(alive, idx, false);
    for (let g = 1; g < 8; g++) { const m = this.spawn(alive, idx, false); m.x = L.x + dcos(g * 0.785) * 16; m.y = L.y + dsin(g * 0.785) * 16; }
  }

  // a vlčí mládě pack: five pups; the four beside the lead sit 14 px off it and share its dash
  packSpawn(alive, idx) {
    const L = this.spawn(alive, idx, false);
    for (let g = 1; g < 5; g++) { const m = this.spawn(alive, idx, false); m.x = L.x + dcos(g * 1.2566) * 14; m.y = L.y + dsin(g * 1.2566) * 14; m.st = L.st; m.dashX = L.dashX; m.dashY = L.dashY; }
  }

  spawn(alive, idx, special, mini = false) {
    const d = this.dun, T = this.tick * DT;
    const target = alive[Math.floor(this.rnd() * alive.length)];
    const a = this.rnd() * 6.283, dist = 235 + this.rnd() * 20;
    const gr = d.mech === 'gates' ? this.rnd() : 1;       // s13: one rnd per spawn; below 0.5 the spawn comes out of the nearer gate (jitter 12 on the same angle)
    let spx = target.x + dcos(a) * dist, spy = target.y + dsin(a) * dist;
    if (d.mech === 'flood') { const R = floodR(T) - 20, dd = Math.sqrt(spx * spx + spy * spy); if (dd > R) { spx *= R / dd; spy *= R / dd; } }   // s22: no spawns in the water
    if (d.mech === 'tide') { const R = this.arenaR(T) - 20, dd = Math.sqrt(spx * spx + spy * spy); if (dd > R) { spx *= R / dd; spy *= R / dd; } }   // m5: no spawns in the water
    if (gr < 0.5) { const g = GATES.reduce((b, q) => ((q[0] - target.x) ** 2 + (q[1] - target.y) ** 2 < (b[0] - target.x) ** 2 + (b[1] - target.y) ** 2 ? q : b)); spx = g[0] + dcos(a) * 12; spy = g[1] + dsin(a) * 12; }
    let arch, pal, hpBase, scale = 1, elite = false, boss = false;
    const bst = BOSS_STAGES[idx - 6];   // undefined for ordinary monsters, elites and helpers
    if (idx === HUT_IMP) { arch = ARCH.imp; hpBase = arch.hp; }   // a hut's imp: a plain imp
    else if (idx >= 10) { arch = ARCH[d.roster[Math.min(d.roster.length - 1, 2 + idx - 10)][0]]; hpBase = arch.hp * 10; scale = 1.5; }      // a boss helper: a half-boss of the stage's own kind
    else if (idx >= 6) { arch = ARCH[d.boss.arch]; pal = d.boss.pal; hpBase = d.boss.hp * bst.hp; scale = (d.boss.scale || 2.6) * bst.size; boss = true; }
    else if (idx === 5) { arch = ARCH[d.elite[0]]; pal = d.elite[1]; hpBase = arch.hp * 8; scale = 1.5; elite = true; }
    else if (mini) { arch = ARCH[d.roster[idx][0]]; hpBase = arch.hp * 4; scale = 1.5; }
    else { arch = ARCH[d.roster[idx][0]]; hpBase = arch.hp; }
    const Tp = T * PACE, tsHp = 1 + Tp / 60 * 0.6, tsDmg = 1 + Tp / 60 * 0.12;
    const nt = d.mech === 'night' && !boss ? NIGHT_HP : 1, nd = d.mech === 'night' && !boss ? NIGHT_DMG : 1;   // s20: tougher monsters at night
    const hp = hpBase * (boss ? 1 : tsHp) * this.eMul * d.diff * nt;
    const kid = boss ? 'b:' + d.id : idx === HUT_IMP ? 'imp' : idx >= 10 ? d.roster[Math.min(d.roster.length - 1, 2 + idx - 10)][0] : idx === 5 ? d.elite[0] : d.roster[idx][0];   // the bestiary key: the archetype, or the dungeon's boss
    const e = { id: this.nid++, type: idx, kid, arch, beh: arch.beh, x: spx, y: spy,
      hp, maxHp: hp, dmg: arch.dmg * (boss ? 1.3 * bst.dmg : idx >= 10 && idx !== HUT_IMP ? 1.4 : mini ? 1.2 : 1) * tsDmg * this.dMul * Math.sqrt(d.diff) * d.hit * nd, spd: arch.spd * (boss ? 0.8 : 1) * (1 + this.rnd() * 0.12) * this.spdMod, r: arch.r * scale, xp: arch.xp * (elite || mini ? 6 : idx >= 10 && idx !== HUT_IMP ? 4 : 1),
      kx: 0, ky: 0, t: this.rnd() * 3, dead: false, flash: 0, slowUntil: 0, slowF: 0, freezeUntil: 0, hm: null, boss, elite, mini, big: arch.r * scale >= 8,
      em: elite ? d.em : '', shield: elite && d.em === 'shield' ? hp * 0.25 : 0, enraged: false, summoned: false, st: 0, dashX: 0, dashY: 0, under: false, child: false, risen: false, fx: 0, fy: 0, faded: false, sum: 0, woke: false,
      hitT: 0, hits: 0, rage: 0, once: false, rushUntil: 0,   // elite modifiers' clocks and counters (see eliteTick, hurtEnemy)
      hunt: !!(this.mark && T < this.mark.until && idx < d.roster.length && d.roster[idx][0] === 'wolf') };   // a hound that comes during the mark hunts the marked player
    if (elite && d.em === 'haste') { e.spd *= 1.5; e.hp = e.maxHp = hp * 0.75; }   // Ukvapená: a quarter less life, half again as fast
    if (elite && d.em === 'bounty') e.xp *= 3;   // Lakomá: three times the experience
    if (arch.beh === 'pack') { e.st = 0.7; e.dashX = -dcos(a); e.dashY = -dsin(a); }   // a vlčí mládě dashes at the hero from its spawn spot for 0.7 s
    if (boss) {
      e.beh = 'boss'; e.bt = 3; e.bs = 2; e.xp = 0; e.stage = idx - 6; e.ph2 = false;
      e.mlist = (d.boss.moves?.[e.stage] || []).map(([id, ov]) => [id, { ...BOSS_MOVES[id], ...ov }]);   // the moves of this stage, defaults filled in
      e.mt = e.mlist.map(() => 4); e.mhold = 0; e.mv = null;                                            // first use 4 s after the spawn
    }
    if (boss) {                                   // the boss arena: centred on the living players; the boss starts at its usual spawn distance, at most 0.8 R out, in its spawn direction (no rnd)
      let cx = 0, cy = 0; for (const p of alive) { cx += p.x; cy += p.y; } cx /= alive.length; cy /= alive.length;
      if (d.terrain.rise && e.stage === BOSS_STAGES.length - 1) ({ x: cx, y: cy } = d.terrain.rise);   // s29: on the top
      this.bossArena = { x: cx, y: cy, R: d.arena.r, t0: this.tick, owner: e.id };
      for (const p of this.players) p.lavAcc = 0;   // the pools are harmless now: the time spent in one starts anew
      const sd = Math.min(dist, d.arena.r * 0.8); e.x = cx + dcos(a) * sd; e.y = cy + dsin(a) * sd;
    } else if (this.bossArena) [e.x, e.y] = this.inArena(e.x, e.y, e.r);   // nothing spawns outside the arena
    if (d.mech === 'echo' && !boss && !this.echoing && idx < 5 && !mini) this.echoQ.push({ at: this.tick + ECHO_TICKS, idx, x: e.x, y: e.y });   // s21: the echo comes back later
    this.enemies.push(e);
    return e;
  }

  // s21 echo: the echoes that are due come out on their spawn spot, at half hp and with no xp (their own spawn rnd, in order)
  updateEchoes(alive) {
    if (!this.echoQ.length) return;
    const due = this.echoQ.filter((q) => q.at <= this.tick);
    this.echoQ = this.echoQ.filter((q) => q.at > this.tick);
    for (const q of due) {
      this.echoing = true; const m = this.spawn(alive, q.idx, false); this.echoing = false;
      m.x = q.x; m.y = q.y; m.hp *= ECHO_HP; m.maxHp *= ECHO_HP; m.xp = 0; m.echo = true;
    }
  }

  // kostlivy kral: four skeletons rise round him at 70 % and at 40 % hp, once each (e.sum counts the thresholds passed, one a tick); only the spawns' own rnd
  kralRise(e, tp) {
    const cut = [0.7, 0.4], k = e.sum || 0;
    if (k >= 2 || e.hp > e.maxHp * cut[k]) return;
    e.sum = k + 1;
    for (let i = 0; i < 4; i++) { const m = this.spawn([tp], 0, false); m.x = e.x + dcos(i * 1.5708) * 40; m.y = e.y + dsin(i * 1.5708) * 40; m.child = true; if (this.bossArena) [m.x, m.y] = this.inArena(m.x, m.y, m.r); }
  }
  // is the point inside a fire patch (an ohnivý muž's, or dracula's own fire aura)
  inFire(e) { return this.hazards.some((h) => h.fire && (e.x - h.x) ** 2 + (e.y - h.y) ** 2 < h.r * h.r); }

  // summoner adds: two small monsters either side of the elite (no rnd beyond the spawn's own); at most six summoned alive at once
  summon(e, alive) {
    if (this.enemies.filter((x) => x.summoned && !x.dead).length >= 6) return;
    for (const dx of [30, -30]) { const m = this.spawn(alive, 0, false); m.x = e.x + dx; m.y = e.y; m.child = true; m.summoned = true; }
  }
  // the elite modifiers that act on a clock or a count, once per tick (the Rust twin is elite_tick; none draws an rnd of its own, the summons keep their spawn rnd)
  eliteTick(e, T, alive, tp, dist, ux, uy) {
    const t = e.t, em = e.em;
    if (!em) return;
    if (em === 'summon' && t % 7 < DT) this.summon(e, alive);   // Přivolávací: two small adds every 7 s
    if (em === 'teleport' && t % 9 < DT) [e.x, e.y] = this.bound(tp.x + dcos(t) * 150, tp.y + dsin(t) * 150, T);   // Přeskakující: blinks to a spot 150 px from the nearest hero
    if (em === 'pack' && !e.once && e.hp < e.maxHp * 0.5) { e.once = true; this.summon(e, alive); this.summon(e, alive); }   // Smečková: below half its life, four helpers at once (the summon cap holds)
    if (em === 'regen' && T - e.hitT > 3 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.02 * DT);   // Obrozená: 2 % of its life a second once nobody has hit it for 3 s
    if (em === 'pull' && t % 6 < DT && dist < 260) { tp.x -= ux * 50; tp.y -= uy * 50; }   // Háčková: every 6 s pulls the nearest hero 50 px toward it
    if (em === 'stun' && t % 7 < DT && dist < 200) this.hazard(e.x, e.y, 60, 0.4, e.dmg * 0.5, 'aoe', { stun: 0.5 });   // Omračující: every 7 s a stun ring round it (0.4 s fuse)
    if (em === 'dash' && t % 6 < DT && dist < 300) e.rushUntil = T + 0.6;   // Nabíjející: every 6 s a charge, three times faster for 0.6 s
    if (em === 'healer') for (const o of this.enemies) if (o !== e && !o.dead && !o.boss && (o.x - e.x) * (o.x - e.x) + (o.y - e.y) * (o.y - e.y) < 14400) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.01 * DT);   // Léčivá: 1 % of their life a second to every monster within 120 px
    if (em === 'thorn' && t % 0.5 < DT) for (const p of alive) if ((p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y) < 1225) { p.inv = 0; this.hurtPlayer(p, e.dmg * 0.4, e.x, e.y); }   // Trnitá: a thorn jab every half second within 35 px
    if (em === 'spitter' && t % 4 < DT && dist < 260) for (let i = 0; i < 6; i++) this.eb(e.x, e.y, i / 6 * 6.283, 60, e.dmg * 0.4, 3);   // Plivající: six blobs all round it every 4 s
    if (em === 'storm' && t % 5 < DT && dist < 300) this.hazard(tp.x, tp.y, 16, 1.0, e.dmg * 0.8, 'aoe', {});   // Bouřková: a bolt on the nearest hero's spot, 1 s fuse
    if (em === 'frost' && t % 6 < DT && dist < 300) this.hazard(tp.x, tp.y, 40, 0, 0, 'zone', { life: 3, every: 0.5, slow: 0.5 });   // Mrazivá: a frozen patch under the nearest hero for 3 s, half speed
  }

  updateEnemies(T, alive) {
    const odd = this.tick & 1, moon = this.evt?.kind === 'moon', fog = this.evt?.kind === 'fog';
    for (let k = 0, n = this.enemies.length; k < n; k++) {      // like the Rust sim: what spawns during the loop (boss helpers) first acts next tick
      const e = this.enemies[k];
      if (e.dead) continue;
      // status effects
      if (e.burnUntil > T) { e.hp -= e.burnDps * DT; if (e.hp <= 0) { this.kill(e, e.burnOwner); continue; } }
      e.flash = Math.max(0, e.flash - 1);
      if (e.em === 'enrage' && !e.enraged && e.hp < e.maxHp * 0.3) { e.enraged = true; e.spd *= 1.35; e.dmg *= 1.3; }   // enraged elite: once below 30 % hp, 35 % faster and 30 % harder-hitting
      // knockback
      if (e.kx || e.ky) { e.x += e.kx * DT; e.y += e.ky * DT; e.kx *= 0.8; e.ky *= 0.8; if (Math.abs(e.kx) + Math.abs(e.ky) < 1) { e.kx = 0; e.ky = 0; } }
      if (e.freezeUntil > T) continue;
      // nearest living player
      let tp = alive[0], bd = Infinity;
      for (const p of alive) { const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2; if (d < bd) { bd = d; tp = p; } }
      if (e.hunt && this.mark && T < this.mark.until) { const mp = alive.find((p) => p.id === this.mark.pid); if (mp) { tp = mp; bd = (mp.x - e.x) ** 2 + (mp.y - e.y) ** 2; } }
      const dist = Math.sqrt(bd) || 1, ux = (tp.x - e.x) / dist, uy = (tp.y - e.y) / dist;
      if (dist > 340 && !e.boss) { const a = this.rnd() * 6.283; e.x = tp.x + dcos(a) * 245; e.y = tp.y + dsin(a) * 245; if (this.bossArena) [e.x, e.y] = this.inArena(e.x, e.y, e.r); continue; }
      let sp = e.spd * (e.slowUntil > T ? 1 - e.slowF : 1), mx = ux, my = uy;
      e.t += DT;
      this.eliteTick(e, T, alive, tp, dist, ux, uy);   // the elite modifiers on a clock (summoner, teleport, pull, ...)
      const shots = this.ebul.length;
      switch (e.beh) {
        case 'zig': { const w = dsin(e.t * 5) * 0.8; mx = ux - uy * w; my = uy + ux * w; break; }
        case 'shoot':
          if (dist < 75) { sp = 0; if ((e.st -= DT) <= 0) { e.st = 2.2; this.ebul.push({ id: this.nid++, x: e.x, y: e.y, vx: ux * 52, vy: uy * 52, dmg: e.dmg, life: 4, col: 0 }); } } break;
        case 'dash':
          if (e.st > 0) { e.st -= DT; if (e.st > 0.6) sp = 0; else { mx = e.dashX; my = e.dashY; sp *= 3.2; } }
          else if (dist < 90 && e.t % 4 < DT) { e.st = 1.1; e.dashX = ux; e.dashY = uy; }
          break;
        case 'burrow':        // a mole: under the ground it runs at the hero (untargetable, no bite); then it pops up on the hero's side and bites
          if (e.under) { sp *= 1.6; if ((e.st -= DT) <= 0) { e.under = false; e.st = 1.4; e.x = tp.x - ux * 14; e.y = tp.y - uy * 14; sp = 0; } }
          else { sp = 0; if ((e.st -= DT) <= 0) { e.under = true; e.st = 2.2; } }
          break;
        case 'bomb':          // a bomber walks at the hero; within 26 px it explodes (an aoe hazard, 1.5x dmg) and leaves no drop
          if (dist < 26) { this.hazard(e.x, e.y, 38, 0.5, e.dmg * 1.5, 'aoe'); e.dead = true; this.emit('d', r1(e.x), r1(e.y), 0); continue; }
          break;
        case 'revive': if (e.under) { sp = 0; if ((e.st -= DT) <= 0) e.under = false; } break;   // a revenant lies in the earth 1.2 s after its first fall
        case 'mud':            // a mudman leaves a slowing puddle under its feet every 1.5 s (no damage; at most 8 puddles on the field)
          if (e.t % 1.5 < DT && this.hazards.filter((h) => h.mud).length < 8) this.hazard(e.x, e.y, 16, 0, 0, 'zone', { life: 5, every: 0.5, slow: 0.5, mud: true });
          break;
        case 'leap':           // a werewolf crouches 0.85 s, pounces at 4x for 0.35 s, and bites 1.5x if it lands beside the hero
          if (e.st > 0) { e.st -= DT; if (e.st > 0.35) sp = 0; else { mx = e.dashX; my = e.dashY; sp *= 4; } if (e.st <= 0 && dist < 20) this.hurtPlayer(tp, e.dmg * 1.5, e.x, e.y); }
          else if (dist < 110 && e.t % 3 < DT) { e.st = 0.85; e.dashX = ux; e.dashY = uy; sp = 0; }
          break;
        case 'shield':
        case 'helma':          // a strasidlo's armour walks at the hero and turns its front toward him, like the knight
          e.fx += (ux - e.fx) * 0.075; e.fy += (uy - e.fy) * 0.075; { const fl = Math.sqrt(e.fx * e.fx + e.fy * e.fy) || 1; e.fx /= fl; e.fy /= fl; }
          break;
        case 'volley':         // a frost wolf keeps 120 px and fires three icicles in a fan every 2.5 s (the side ones 12 px/s off the aim)
          if (dist < 120) { sp = 0; if ((e.st -= DT) <= 0) { e.st = 2.5; const px = -uy, py = ux; for (const s of [-12, 0, 12]) this.ebul.push({ id: this.nid++, x: e.x, y: e.y, vx: ux * 48 + px * s, vy: uy * 48 + py * s, dmg: e.dmg * 0.7, life: 4, col: 2 }); } }
          break;
        case 'drown':          // a vodyanoy stops at 32 px; its drowning aura hurts the heroes within 36 px every 0.5 s (the hits ignore the 0.5 s invulnerability, so they land on time)
          if (dist < 32) sp = 0;
          if (e.t % 0.5 < DT) for (const p of alive) { const dx = p.x - e.x, dy = p.y - e.y; if (dx * dx + dy * dy < 1296) { p.inv = 0; this.hurtPlayer(p, e.dmg * 0.5, e.x, e.y); } }
          break;
        case 'flit':           // a strzyga hops 26 px sideways every 1.6 s (the side alternates with its id, no rnd)
          if (e.t % 1.6 < DT) { const s = (e.id & 1) ? 1 : -1; e.x += -uy * s * 26; e.y += ux * s * 26; }
          break;
        case 'roots':          // a leshy spawn creeps slowly and every 2.5 s roots the nearest hero: a slowing zone under him for 1 s (cooldown and cap: see ROOT_CD / ROOT_MAX)
          if (e.t % 2.5 < DT && T >= tp.rootAt + ROOT_CD && this.hazards.filter((h) => h.root).length < ROOT_MAX) { tp.rootAt = T; this.hazard(tp.x, tp.y, 22, 0, 0, 'zone', { life: ROOT_LIFE, every: 0.5, slow: 0.5, root: true }); }
          break;
        case 'lure':           // a rusalka keeps 130 px; every 3 s it pulls each hero within 150 px 20 px toward her
          if (dist < 130) sp = 0;
          if (e.t % 3 < DT) for (const p of alive) { const dx = e.x - p.x, dy = e.y - p.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 150 && d > 0) { const k = Math.min(20, d) / d; p.x += dx * k; p.y += dy * k; } }
          break;
        case 'coffin':         // a rakev stands still; within 150 px its lid opens after 0.8 s, then every 2.5 s a cone of three bones (0.22 rad apart, 50 units/s, 0.5x its damage); out of range it shuts again
          sp = 0;
          if (dist < 150) { if ((e.st -= DT) <= 0) { if (!e.open) { e.open = true; e.st = 0.5; } else { e.st = 2.5; const a = datan2(uy, ux); for (let i = -1; i <= 1; i++) this.eb(e.x, e.y, a + i * 0.22, 50, e.dmg * 0.5, 0); } } }
          else { e.open = false; e.st = 0.8; }
          break;
        case 'grave':          // a hrobnik walks at the hero and stops at 50 px; every 4 s he digs a grave under his feet (at most two alive): a telegraph that raises a skeleton after 3 s
          if (dist < 50) sp = 0;
          if (e.t % 4 < DT && this.hazards.filter((h) => h.grave).length < 2) this.hazard(e.x, e.y, 18, 3, 0, 'aoe', { grave: true });
          break;
        case 'wisp': {         // a bludicka drifts erratically (its heading wobbles, a sine of 1.2 at 3.5 rad/s); every 1.6 s it leaves a glow puddle under itself (3 s, slows the heroes inside 25 %, no damage, at most six)
          const w = dsin(e.t * 3.5) * 1.2; mx = ux - uy * w; my = uy + ux * w;
          if (e.t % 1.6 < DT && this.hazards.filter((h) => h.glow).length < 6) this.hazard(e.x, e.y, 14, 0, 0, 'zone', { life: 3, every: 0.5, slow: 0.25, glow: true });
          break;
        }
        case 'blink':          // a hejkal walks at the hero; every 4 s it vanishes and reappears 3 tiles (72 px) closer, stopping short of his body
          if (e.t % 4 < DT && dist > 16) { const s = Math.min(3 * TILE, dist - 16); e.x += ux * s; e.y += uy * s; }
          break;
        case 'thorns':         // a divoženka keeps 110 px; within 220 px every 3 s she throws a ring of six thorns (45 units/s, green, 0.6x its damage)
          if (dist < 110) sp = 0;
          if (e.t % 3 < DT && dist < 220) for (let i = 0; i < 6; i++) this.eb(e.x, e.y, i / 6 * 6.283, 45, e.dmg * 0.6, 3);
          break;
        case 'hook':           // a kikimora keeps 90 px; every 6 s, when the nearest hero is within 180 px, her hook pulls him 2 tiles (48 px) toward her, stopping short of her body
          if (dist < 90) sp = 0;
          if (e.t % 6 < DT && dist < 180) { const s = Math.min(2 * TILE, dist - 12); tp.x -= ux * s; tp.y -= uy * s; }
          break;
        case 'fire':           // an ohnivý muž walks at the hero; every 0.7 s it leaves a fire patch under itself (2.5 s, hurts the heroes inside every 0.5 s, 0.25x its damage; at most ten alive)
          if (e.t % 0.7 < DT && this.hazards.filter((h) => h.fire).length < 10) this.hazard(e.x, e.y, 14, 0, e.dmg * 0.25, 'zone', { life: 2.5, every: 0.5, fire: true });
          break;
        case 'archer':         // a lesní paní shoots single arrows from 90 to 260 px (every 2.2 s, 70 units/s, orange, 0.7x its damage); within 90 px she runs off at 1.3x speed
          if (dist < 90) { sp *= 1.3; mx = -ux; my = -uy; }
          else if (dist < 260) { sp = 0; if ((e.st -= DT) <= 0) { e.st = 2.2; this.eb(e.x, e.y, datan2(uy, ux), 70, e.dmg * 0.7, 1); } }
          break;
        case 'pack':           // a vlčí mládě dashes at the hero for 0.7 s from its spawn (3.2x speed), then walks at him
          if (e.st > 0) { e.st -= DT; mx = e.dashX; my = e.dashY; sp *= 3.2; }
          break;
        case 'bog':            // a bahňák walks at the hero; while it walks, every 1.2 s it leaves a poison puddle under itself (3 s, a hit every 0.5 s, 0.3x its damage; at most eight alive)
          if (dist > 24 && e.t % 1.2 < DT && this.hazards.filter((h) => h.poison).length < 8) this.hazard(e.x, e.y, 14, 0, e.dmg * 0.3, 'zone', { life: 3, every: 0.5, poison: true });
          break;
        case 'pot':            // a hastrman starý keeps 60 px; every 8 s he summons two slimes from his pot (roster slot 0; six summoned alive at most)
          if (dist < 60) sp = 0;
          if (e.t % 8 < DT) this.summon(e, alive);
          break;
        case 'bow':            // a kostlivec lučištník backs off at half its speed inside 100 px, stands and shoots from 100 to 200 px (every 3 s, one arrow 60 units/s, 0.35x its damage); beyond 200 px he walks in
          if (dist < 100) { sp *= 0.5; mx = -ux; my = -uy; }
          else if (dist < 200) { sp = 0; if ((e.st -= DT) <= 0) { e.st = 3.0; this.eb(e.x, e.y, datan2(uy, ux), 60, e.dmg * 0.35, 0); } }
          break;
        case 'regen':          // an umrlec walks slowly at the hero and heals 1 % of its max hp every second
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01 * DT);
          break;
        case 'drain':          // a vampyr walks at the hero; after a bite it dives back for 0.6 s at 2.5x speed (see the contact damage below)
          if (e.st > 0) { e.st -= DT; mx = e.dashX; my = e.dashY; sp *= 2.5; }
          break;
        case 'morous':         // Morous walks at the hero; within 200 px every 4 s he stands 1 s with the line of the charge fixed, then runs it at 3.5x for 0.5 s
          if (e.st > 0) { e.st -= DT; if (e.st > 0.5) sp = 0; else { mx = e.dashX; my = e.dashY; sp *= 3.5; } }
          else if (dist < 200 && e.t % 4 < DT) { e.st = 1.0; e.dashX = ux; e.dashY = uy; sp = 0; }
          break;
        case 'orbit': {        // a lebka circles the hero at 80 px (the side alternates with its id, a pull toward 80 px); every 3 s it rams him at 3x for 0.5 s (no rnd)
          if (e.st > 0) { e.st -= DT; mx = e.dashX; my = e.dashY; sp *= 3; }
          else {
            const s = (e.id & 1) ? 1 : -1, k = (dist - 80) / 80;
            mx = -uy * s + ux * k; my = ux * s + uy * k;
            if (e.t % 3 < DT) { e.st = 0.5; e.dashX = ux; e.dashY = uy; }
          }
          break;
        }
        case 'wraith':         // a white lady drifts at the hero slowly; she is not stopped by the thorn bushes (see below)
          break;
        case 'yeti':           // a yeti walks at the hero; every 4 s within 130 px it stands 1 s, then slams: an aoe of 46 px (0.5 s fuse, 1.2x its damage) with a ring of 8 bullets (0.6x) round its feet
          if (e.st > 0) { sp = 0; if ((e.st -= DT) <= 0) this.hazard(e.x, e.y, 46, 0.5, e.dmg * 1.2, 'aoe', { ring: 8, bx: e.x, by: e.y, bdmg: e.dmg * 0.6, bcol: 2 }); }
          else if (dist < 130 && e.t % 4 < DT) { e.st = 1.0; sp = 0; }
          break;
        case 'fanner': {       // a glassy maiden backs off inside 90 px; from 90 to 170 px she stands and every 3 s fires a fan of three shards (0.3 rad apart, 52 units/s, 0.7x its damage)
          if (dist < 90) { mx = -ux; my = -uy; sp *= 0.5; }
          else if (dist < 170) {
            sp = 0;
            if ((e.st -= DT) <= 0) {
              e.st = 3.0;
              const c = 0.9553364891, s = 0.2955202067;   // cos and sin of 0.3 rad (the same literals in the Rust sim)
              for (const [vx, vy] of [[ux * c - uy * s, ux * s + uy * c], [ux, uy], [ux * c + uy * s, -ux * s + uy * c]]) this.ebul.push({ id: this.nid++, x: e.x, y: e.y, vx: vx * 52, vy: vy * 52, dmg: e.dmg * 0.7, life: 4, col: 3 });
            }
          }
          break;
        }
        case 'swoop':          // a cave bat swoops: every 4 s it appears 300 px from the hero on its own side and dives straight through him for 2 s at 150 units/s (the line is fixed when it appears)
          if (e.st > 0) { e.st -= DT; mx = e.dashX; my = e.dashY; sp = 150; }
          else if (e.t % 4 < DT) { e.x = tp.x - ux * 300; e.y = tp.y - uy * 300; e.dashX = ux; e.dashY = uy; e.st = 2.0; mx = ux; my = uy; sp = 150; }
          break;
        case 'dig':            // a dwarf digs: every 5 s it stands 0.9 s, sinks for 0.8 s under the spot the hero stands on then (a heap of earth there: untargetable, no bite) and pops up on it, so a hero who steps aside is missed
          if (e.under) { sp = 0; if ((e.st -= DT) <= 0) { e.under = false; e.st = 0; } }
          else if (e.st > 0) { sp = 0; if ((e.st -= DT) <= 0) { e.under = true; e.st = 0.8; e.x = tp.x; e.y = tp.y; } }
          else if (e.t % 5 < DT) { e.st = 0.9; sp = 0; }
          break;
        case 'golem':          // a rock golem walks at the hero very slowly; every 7 s it throws a boulder at him (34 units/s, 0.9x its damage, col 2)
          if (e.t % 7 < DT) this.eb(e.x, e.y, datan2(uy, ux), 34, e.dmg * 0.9, 2);
          break;
        case 'spit':           // a salamander walks at 60 % speed; within 200 px every 2.5 s it spits a fireball arc: an aoe of 20 px on the hero's spot after 0.9 s (0.8x its damage)
          sp *= 0.6;
          if (dist < 200) { if ((e.st -= DT) <= 0) { e.st = 2.5; this.hazard(tp.x, tp.y, 20, 0.9, e.dmg * 0.8, 'aoe', {}); } }
          break;
        case 'club':           // a mountain troll walks at the hero slowly; within 70 px every 3 s it winds up 0.6 s, then swings its club: an aoe of 40 px, 30 px in front of it (1.2x its damage)
          if (dist < 70) { sp = 0; if ((e.st -= DT) <= 0) { e.st = 3.0; this.hazard(e.x + ux * 30, e.y + uy * 30, 40, 0.6, e.dmg * 1.2, 'aoe', {}); } }
          break;
        case 'whirl':          // a whirlwind keeps 110 px; every 2.5 s its gust pushes each hero within 150 px 36 px straight away from it
          if (dist < 110) sp = 0;
          if (e.t % 2.5 < DT) for (const p of alive) { const dx = p.x - e.x, dy = p.y - e.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 150 && d > 0) { p.x += dx / d * 36; p.y += dy / d * 36; if (this.bossArena) [p.x, p.y] = this.inArena(p.x, p.y, WALL_HOLD); } }   // a gust cannot blow a hero out of a boss arena (the wall holds him, as with the wind and the wells)
          break;
        case 'breath':         // a baby dragon within 220 px breathes a straight line of flame for 1 s every 4 s: a fire bolt every step on its aim (90 units/s, 0.15x its damage, col 1)
          if (dist < 220 && e.t % 4 < 1) { sp = 0; this.eb(e.x, e.y, datan2(uy, ux), 90, e.dmg * 0.15, 1); }
          break;
        case 'orbs': {         // a dark mage keeps 40 px; three orbs circle him at 50 px (2.2 rad/s, 2.094 rad apart); an orb that comes within 12 px of a hero hurts him for 0.6x its damage (the usual 0.5 s invulnerability applies)
          if (dist < 40) sp = 0;
          for (let k = 0; k < 3; k++) {
            const a = e.t * 2.2 + k * 2.0944, ox = e.x + dcos(a) * 50, oy = e.y + dsin(a) * 50;
            for (const p of alive) { const dx = p.x - ox, dy = p.y - oy; if (dx * dx + dy * dy < 144) this.hurtPlayer(p, e.dmg * 0.6, ox, oy); }
          }
          break;
        }
        case 'grab':           // a čert walks at the hero and stops at 40 px; every 4 s, when the nearest hero is within 200 px, his chain drags that hero 60 px toward him, stopping 24 px short of him
          if (dist < 40) sp = 0;
          if (dist < 200 && dist > 24 && e.t % 4 < DT) { const k = Math.min(60, dist - 24); tp.x -= ux * k; tp.y -= uy * k; }
          break;
        case 'flash':          // a svatojánský brouk drifts at the hero and stops at 40 px; within 120 px it lights up, and 3 s later it bursts: an aoe of 50 px on its spot (0.3 s fuse, 1.3x its damage), then it is gone (no kill, no drop)
          if (dist < 40) sp = 0;
          if (dist < 120 && e.st === 0) e.st = 3;
          if (e.st > 0 && (e.st -= DT) <= 0) { this.hazard(e.x, e.y, 50, 0.3, e.dmg * 1.3, 'aoe', {}); e.dead = true; this.emit('d', r1(e.x), r1(e.y), 0); continue; }
          break;
        case 'hut':            // baba jaga's hut walks at the hero and stops at 60 px; every 4 s, when the nearest hero is within 240 px, it stomps: an aoe of 36 px on its feet (0.8 s fuse, 1.0x its damage), and two imps jump out beside it (four hut imps alive at most)
          if (dist < 60) sp = 0;
          if (dist < 240 && e.t % 4 < DT) { this.hazard(e.x, e.y, 36, 0.8, e.dmg, 'aoe', {}); this.hutImps(e, alive); }
          break;
        case 'bolt':           // frankenstein: a slow giant; within 200 px, every 6 s, a lightning pulse: an aoe of 70 px round him (0.4 s fuse, 0.8x its damage) that stuns each hero inside for 0.5 s
          if (dist < 200 && e.t % 6 < DT) this.hazard(e.x, e.y, 70, 0.4, e.dmg * 0.8, 'aoe', { stun: 0.5 });
          break;
        case 'sand':           // a mumie leaves a cursed sand puddle under her feet every 1.6 s (no damage; the heroes inside are slowed 50 %, the monsters are not; at most 8 puddles)
          if (e.t % 1.6 < DT && this.hazards.filter((h) => h.sand).length < 8) this.hazard(e.x, e.y, 16, 0, 0, 'zone', { life: 5, every: 0.5, slow: 0.5, sand: true });
          break;
        case 'hag':            // mara: drifts at the hero and stops at 40 px; every hero within 60 px of her loses 1 xp a second (never below 0)
          if (dist < 40) sp = 0;
          for (const p of alive) if ((p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y) < 3600) p.xp = Math.max(0, p.xp - DT);
          break;
        case 'fade':           // bubak: a 4 s cycle, visible for 2.5 s, faded for 1.5 s; faded it sneaks at 1.6x (it bites only while visible, see the contact damage)
          e.faded = e.t % 4 >= 2.5; if (e.faded) sp *= 1.6;
          break;
        case 'word': {         // a golem walks at the hero slowly and stops at 30 px; its facing turns 0.05 of the way toward him each tick (no trig), so a hero who gets behind it hits the word on its back
          if (dist < 30) sp = 0;
          e.fx += (ux - e.fx) * 0.05; e.fy += (uy - e.fy) * 0.05; { const fl = Math.sqrt(e.fx * e.fx + e.fy * e.fy) || 1; e.fx /= fl; e.fy /= fl; }
          break;
        }
        case 'contract':       // doktor faust stops at 110 px; every 6 s, when the nearest hero is within 260 px and has no contract, he signs him: that hero takes 30 % more until he dies
          if (dist < 110) sp = 0;
          if (e.t % 6 < DT && dist < 260 && !tp.mk) tp.mk = true;
          break;
        case 'scarecrow':      // a strasak stands on its pole until a hero comes within 180 px; then it stays awake and every 2.5 s fires three crows (a fan of three, 0.3 rad apart, 40 units/s, 0.6x its damage; each crow homes on the nearest hero for 4 s)
          sp = 0;
          if (!e.woke && dist < 180) e.woke = true;
          if (e.woke && (e.st -= DT) <= 0) {
            e.st = 2.5;
            const c = 0.9553364891, s = 0.2955202067;   // cos and sin of 0.3 rad (the same literals as the fanner and the Rust sim)
            for (const [vx, vy] of [[ux * c - uy * s, ux * s + uy * c], [ux, uy], [ux * c + uy * s, -ux * s + uy * c]]) this.ebul.push({ id: this.nid++, x: e.x, y: e.y, vx: vx * 40, vy: vy * 40, dmg: e.dmg * 0.6, life: 4, col: 0, home: 0.05 });
          }
          break;
        case 'bear':           // zakletý medvěd walks at the hero; every 4 s, within 260 px, it winds up for 1 s (it stands, the run is fixed), then charges at 3.5x for 0.6 s
          if (e.st > 0) { e.st -= DT; if (e.st > 0.6) sp = 0; else { mx = e.dashX; my = e.dashY; sp *= 3.5; } }
          else if (dist < 260 && e.t % 4 < DT) { e.st = 1.6; e.dashX = ux; e.dashY = uy; }
          break;
        case 'boss': this.bossAI(e, T, tp, ux, uy, dist); sp = e.spd * (e.slowUntil > T ? 1 - e.slowF * 0.4 : 1); if (this.dun.boss.arch === 'dracula' && this.inFire(e)) sp *= 0.5; break;   // dracula is slowed to half inside a fire aura
      }
      if (fog && dist > FOG_FAR && !e.boss) this.ebul.length = shots;   // fog: it does not see the hero, its shot never leaves
      if (moon && !e.boss) sp *= MOON_SPEED;
      if (e.rushUntil > T) sp *= 3;   // Nabíjející: three times faster while its charge lasts
      if (e.mv && e.mv.drive) { mx = e.mv.dx; my = e.mv.dy; }   // charge / leap / vortex / blink steer the boss themselves
      if (!e.boss && !e.arch.fly && !e.under) sp *= this.terr.walk(e.x, e.y, mx, my, true);   // slopes and pools (a boss, a flier and a mole under the ground do not mind)
      e.x += mx * sp * DT; e.y += my * sp * DT;
      if (this.dun.mech === 'gravity' && !e.boss) { const [gx, gy] = gravStep(e.x, e.y, T); e.x += gx; e.y += gy; }   // s24: the wells pull the monsters too
      // light separation (half of the enemies each step)
      if ((e.id & 1) === odd && !e.boss) {
        let sx = 0, sy = 0;
        this.near(e.x, e.y, 0, (o) => { if (o === e) return; const dx = e.x - o.x, dy = e.y - o.y, d2 = dx * dx + dy * dy, rr = (e.r + o.r) * 0.9; if (d2 < rr * rr && d2 > 0.01) { const d = Math.sqrt(d2); sx += dx / d * (rr - d); sy += dy / d * (rr - d); } });
        e.x += sx * 0.35; e.y += sy * 0.35;
      }
      if (this.dun.mech === 'thorns' && !e.boss && e.beh !== 'wraith') [e.x, e.y] = this.blockThorns(e.x, e.y, e.r);   // s19: the bushes block the monsters too (a white lady passes through them)
      if (this.bossArena) [e.x, e.y] = this.inArena(e.x, e.y, e.r);   // the boss arena's wall holds every enemy, the boss and its helpers included
      // contact damage
      if (!e.under && !e.faded) for (const p of alive) {      // a mole under the ground does not bite; bubak bites only while it is visible
        const rr = e.r + 4;
        if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < rr * rr) {
          const hp0 = p.hp;
          this.hurtPlayer(p, e.dmg, e.x, e.y);
          if (p.amulet === 'ostnak' && p.hp < hp0 && !e.dead) { e.hp -= (hp0 - p.hp) * 0.25; if (e.hp <= 0) this.kill(e, p); }   // ostnak (amulet): a quarter of what the bite took hurts the biter
          if (e.beh === 'flit') e.hp = Math.min(e.maxHp, e.hp + e.dmg * 0.25 * DT);   // a strzyga heals a quarter of its bite
          if (e.em === 'vampire' && p.hp < hp0) e.hp = Math.min(e.maxHp, e.hp + (hp0 - p.hp) * 0.2);   // Upírská: a fifth of what the bite took comes back to it
          if (e.boss && this.dun.boss.designs[e.stage] === 'dracula' && p.hp < hp0) e.hp = Math.min(e.maxHp, e.hp + (hp0 - p.hp) * 0.5);   // dracula: every bite heals him half of what it took
          if (e.beh === 'drain' && p.hp < hp0) {   // a vampyr drains half of what the bite took, then dives back for 0.6 s
            e.hp = Math.min(e.maxHp, e.hp + (hp0 - p.hp) * 0.5);
            if (e.st <= 0) { const dd = Math.sqrt((e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y)) || 1; e.st = 0.6; e.dashX = (e.x - p.x) / dd; e.dashY = (e.y - p.y) / dd; }
          }
        }
      }
    }
    // enemy bullets
    for (const b of this.ebul) {
      const x0 = b.x, y0 = b.y;
      if (this.gust) { b.x += this.gust.dx * DT; b.y += this.gust.dy * DT; }   // the gust carries the bullets too
      if (b.home) {          // a crow homes: its direction turns `home` of the way to the nearest hero each tick (a lerp, no trig); its speed stays
        let hp = null, hd = Infinity;
        for (const p of alive) { const dx = p.x - b.x, dy = p.y - b.y, d = dx * dx + dy * dy; if (d < hd) { hd = d; hp = p; } }
        if (hp) {
          const dx = hp.x - b.x, dy = hp.y - b.y, dl = Math.sqrt(dx * dx + dy * dy) || 1, sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, cx = b.vx / sp, cy = b.vy / sp;
          const nx = cx + (dx / dl - cx) * b.home, ny = cy + (dy / dl - cy) * b.home, nl = Math.sqrt(nx * nx + ny * ny) || 1;
          b.vx = nx / nl * sp; b.vy = ny / nl * sp;
        }
      }
      b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT;
      if (b.bounce && this.bossArena) {       // s16 mirror bolt: one bounce off the arena wall (sqrt, not hypot: the Rust sim does the same sum)
        const A = this.bossArena, dx = b.x - A.x, dy = b.y - A.y, d = Math.sqrt(dx * dx + dy * dy), dot = b.vx * dx / d + b.vy * dy / d;
        if (d > A.R) { b.bounce = false; if (dot > 0) { const nx = dx / d, ny = dy / d; b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; b.x = A.x + nx * A.R; b.y = A.y + ny * A.R; } }
      }
      if (this.terr.cover(b.x, b.y) && !this.terr.cover(x0, y0)) { this.terr.strike(b.x, b.y); b.life = 0; continue; }   // trees and skulls stop a shot that flies in; one fired from inside flies out
      for (const p of alive) if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 < 36) { this.hurtPlayer(p, b.dmg, b.x, b.y); b.life = 0; break; }
    }
    this.ebul = this.ebul.filter((b) => b.life > 0);
  }

  // baba jaga's hut: two imps jump out beside it, at most four hut imps alive at once (the spawns' own rnd only)
  hutImps(e, alive) {
    let n = this.enemies.filter((h) => !h.dead && h.type === HUT_IMP).length;
    for (let i = 0; i < 2; i++) {
      if (n >= 4) break;
      const m = this.spawn(alive, HUT_IMP, false); m.x = e.x + (i ? 14 : -14); m.y = e.y; n++;
    }
  }

  bossAI(e, T, tp, ux, uy, dist) {
    if (this.dun.boss.arch === 'morena') this.aura = { x: e.x, y: e.y, r: AURA.r, f: AURA.f };   // morena's cold: set every tick while she lives
    const st = BOSS_STAGES[e.stage], enrage = e.stage === BOSS_STAGES.length - 1 && T > st.at + 60 ? 1.5 : 1;   // the last boss gets angry after a minute
    if (!e.ph2 && e.hp <= e.maxHp * BOSS_PHASE.at) this.bossPhase(e);   // half hp: phase 2 (once)
    if (this.dun.boss.arch === 'kostlivy_kral') this.kralRise(e, tp);   // the crowned king: skeletons rise at 70 % and 40 % hp
    this.bossMoves(e, T, tp, enrage);
    if ((e.bt -= DT) <= 0) {            // ring of bullets
      e.bt = 3 / enrage; const n = st.ring, off = this.rnd() * 6.283;
      for (let i = 0; i < n; i++) { const a = off + i / n * 6.283; this.ebul.push({ id: this.nid++, x: e.x, y: e.y, vx: dcos(a) * 45, vy: dsin(a) * 45, dmg: e.dmg * 0.6, life: 5, col: 0 }); }
    }
    if ((e.bs -= DT) <= 0) {            // minions
      e.bs = st.every / enrage;
      const hid = 10 + e.stage;
      for (let i = this.enemies.filter((h) => !h.dead && h.type === hid).length; i < st.minions; i++) { const m = this.spawn([tp], hid, false); m.x = e.x + dcos(i) * 20; m.y = e.y + dsin(i) * 20; if (this.bossArena) [m.x, m.y] = this.inArena(m.x, m.y, m.r); }   // the arena holds a helper placed beside its boss
    }
    if (e.mv && e.mv.drive) return;                          // a movement move keeps the speed and direction it set
    if (dist < 12) e.spd = 0; else e.spd = ARCH[this.dun.boss.arch].spd * 0.8 * this.spdMod;
  }

  // phase 2: the moves keep their order and fire faster, and the burst ring joins them; every timer is cut to at most 1 s so it shows soon (no rnd)
  bossPhase(e) {
    e.ph2 = true;
    e.mlist = e.mlist.map(([id, m]) => [id, { ...m, cd: m.cd * BOSS_PHASE.cd }]);
    const [bid, bov] = BOSS_PHASE.burst;
    e.mlist.push([bid, { ...BOSS_MOVES[bid], ...bov }]);
    e.mt = e.mt.map((t) => Math.min(t, 1)).concat([1]);
    this.emit('P', r1(e.x), r1(e.y));   // the client shows the phase change (toast, shock ring)
  }

  // s11 piles: a player within 20 clears a pile (+2 xp); after 5 s it raises a skel with half hp (no rnd of its own)
  updatePiles(alive) {
    if (!this.piles.length) return;
    const keep = [];
    for (const pl of this.piles) {
      const taker = alive.find((p) => (p.x - pl.x) ** 2 + (p.y - pl.y) ** 2 < 400);
      if (taker) { this.addXp(taker, 2); continue; }
      pl.t -= DT;
      if (pl.t <= 0) { const m = this.spawn(alive, 0, false); m.x = pl.x; m.y = pl.y; m.hp *= 0.5; m.maxHp *= 0.5; continue; }
      keep.push(pl);
    }
    this.piles = keep;
  }

  // ---------- boss moves ----------
  eb(x, y, a, spd, dmg, col) { const id = this.nid++; this.ebul.push({ id, x, y, vx: dcos(a) * spd, vy: dsin(a) * spd, dmg, life: 5, col }); }
  // aoe = telegraph then one hit; zone = hurts every tick for its life. Both only ever hurt players.
  hazard(x, y, r, fuse, dmg, kind, extra) {
    const h = { id: this.nid++, x, y, r, fuse, dmg, kind, life: 0, tick: 0, tc: 0, ring: 0, bx: 0, by: 0, bdmg: 0, bcol: 0, slow: 0, ...extra };   // slow: peat pools slow the players inside
    if (kind === 'zone') { h.life = extra.life; h.tick = h.tc = extra.every; }   // extra: {life, every}
    this.hazards.push(h);
  }
  // one timer per move: first use 4 s after the spawn, then every cd / enrage; a second move waits 1.5 s so two never start in one tick
  bossMoves(e, T, tp, enrage) {
    e.mhold = Math.max(0, (e.mhold || 0) - DT);
    for (let i = 0; i < e.mt.length; i++) {
      if ((e.mt[i] -= DT) > 0 || e.mhold > 0) continue;
      const [id, m] = e.mlist[i];
      e.mt[i] = m.cd / enrage; e.mhold = 1.5; e.lastMove = id;
      this.startMove(e, id, m, T, tp);
    }
    if (e.mv) this.moveTick(e, e.mv, T);
  }
  startMove(e, id, m, T, tp) {
    const f = e.dmg * (m.f || 0);
    switch (id) {
      case 'sweep': {        // morena's scythe: an aoe 50 px in front of her, toward the nearest hero (0.9 s fuse)
        const a = datan2(tp.y - e.y, tp.x - e.x);
        this.hazard(e.x + dcos(a) * m.off, e.y + dsin(a) * m.off, m.r, m.fuse, f, 'aoe');
        break;
      }
      case 'heads':          // zmej: three heads fire at once, a fan of three (the same volley as fan, n = 3)
      case 'bats':           // dracula turns into five bats: the same fan as fan, n = 5
      case 'fan': {          // aimed volley at the nearest player
        const n = m.n | 0, base = datan2(tp.y - e.y, tp.x - e.x);
        for (let i = 0; i < n; i++) this.eb(e.x, e.y, base + (n > 1 ? i / (n - 1) - 0.5 : 0) * m.arc, m.speed, f, m.col);
        break;
      }
      case 'flame': this.hazard(e.x, e.y, m.r, 0, f, 'zone', { life: m.life, every: 0.5, fire: true }); break;   // dracula's fire aura under him: heroes inside hurt every 0.5 s, and he is slowed inside it
      case 'spiral': e.mv = { id, m, left: m.dur, acc: 0, ang: this.rnd() * 6.283 }; break;   // arms fire every 0.08 s, the base angle turns 0.35 rad per shot
      case 'beam': e.mv = { id, m, dx: 0, dy: 0, drive: true, t: m.fuse, left: m.dur, ang: datan2(tp.y - e.y, tp.x - e.x) }; break;   // r5: the boss points at the nearest hero for the fuse, then a sun-ray sweeps from that angle
      case 'gapring': {      // full ring with one gap, the gap points somewhere random
        const n = m.n | 0, off = this.rnd() * 6.283, span = 6.283 - m.gap;
        for (let i = 0; i < n; i++) this.eb(e.x, e.y, off + i / n * span, m.speed, f, m.col);
        break;
      }
      case 'slam':           // aoe on the boss; when it fires a ring of bullets comes with it
        this.hazard(e.x, e.y, m.r, m.fuse, f, 'aoe', { ring: m.ring | 0, bx: e.x, by: e.y, bdmg: e.dmg * 0.6, bcol: m.col });
        break;
      case 'rain': {         // n aoe hazards around the nearest player, fuses 0.12 s apart
        for (let i = 0; i < m.n; i++) this.hazard(tp.x + (this.rnd() * 2 - 1) * m.spread, tp.y + (this.rnd() * 2 - 1) * m.spread, m.r, m.fuse + i * 0.12, f, 'aoe');
        break;
      }
      case 'sink': {         // an aoe on the player, and a slowing mud patch under the boss
        this.hazard(tp.x, tp.y, m.r, m.fuse, f, 'aoe');
        this.hazard(e.x, e.y, 26, 0, 0, 'zone', { life: 5, every: 0.5, slow: 0.5, mud: true });
        break;
      }
      case 'toll': this.hazard(e.x, e.y, m.r, m.fuse, f, 'aoe', { inner: m.inner }); break;   // a bell ring round the boss: only the band hurts
      case 'mirror': {       // aimed bolts; each bounces once off the arena wall
        const n = m.n | 0, base = datan2(tp.y - e.y, tp.x - e.x);
        for (let i = 0; i < n; i++) { this.eb(e.x, e.y, base + (n > 1 ? i / (n - 1) - 0.5 : 0) * m.arc, m.speed, f, m.col); this.ebul.at(-1).bounce = true; }
        break;
      }
      case 'mines': {        // a ring of aoe hazards around the boss
        const n = m.n | 0, off = this.rnd() * 6.283;
        for (let i = 0; i < n; i++) { const a = off + i / n * 6.283; this.hazard(e.x + dcos(a) * 30, e.y + dsin(a) * 30, m.r, m.fuse, f, 'aoe'); }
        break;
      }
      case 'flood':          // Vodník: a natural pool of the arena rises; when all of them have, new water comes up under the nearest hero
        if (!this.swell(m, tp.x, tp.y)) this.spill(m, tp.x, tp.y, m.r);
        break;
      case 'pour':           // Čert: the nearest cold lava pool of the arena wakes up, and he charges past the hero, m.off px beside him, and leaves lava behind (see moveTick)
        this.swell(m, tp.x, tp.y);
      // falls through
      case 'charge': {       // the telegraph circle on itself, then a straight run of `dist` units
        this.hazard(e.x, e.y, 14, m.windup, 0, 'aoe');                                  // visual only (dmg 0)
        e.mv = { id, m, dx: 0, dy: 0, drive: true, t: m.windup, left: m.dist, acc: 0, tx: tp.x, ty: tp.y, ang: datan2(tp.y - e.y, tp.x - e.x) };
        if (id === 'pour') { const { mv } = e, s = this.nid & 1 ? m.off : -m.off, a = mv.ang; mv.ang = datan2(tp.y + dcos(a) * s - e.y, tp.x - dsin(a) * s - e.x); }   // the side by the id counter, no rnd
        break;
      }
      case 'leap': {         // a circle on the player, the boss lands there when it fires
        this.hazard(tp.x, tp.y, m.r, m.fuse, f, 'aoe');
        e.mv = { id, m, dx: 0, dy: 0, drive: true, t: m.fuse, tx: tp.x, ty: tp.y };
        break;
      }
      case 'vortex':         // pulls the players in, then a slam: no hazard yet
        e.mv = { id, m, dx: 0, dy: 0, drive: true, t: m.dur };
        break;
      case 'trail':          // drops zones under itself every tick s; the boss keeps chasing, so it leaves a trail
        e.mv = { id, m, t: m.dur, acc: 0 };
        break;
      case 'blink': {        // a circle `dist` behind the player, the boss appears there and fires a fan
        const a = datan2(tp.y - e.y, tp.x - e.x);
        const [bx, by] = this.bound(tp.x + dcos(a) * m.dist, tp.y + dsin(a) * m.dist, this.arenaR(T));
        this.hazard(bx, by, 14, m.fuse, 0, 'aoe');                                    // visual only (dmg 0)
        e.mv = { id, m, dx: 0, dy: 0, drive: true, t: m.fuse, tx: bx, ty: by, px: tp.x, py: tp.y };
        break;
      }
    }
  }
  moveTick(e, mv, T) {
    if (mv.done) { e.mv = null; return; }                 // a move steers its last tick, then clears itself
    const m = mv.m;
    switch (mv.id) {
      case 'spiral': {         // arms fire every 0.08 s, the base angle turns 0.35 rad per shot
        const f = e.dmg * (m.f || 0);
        mv.left -= DT; mv.acc += DT;
        while (mv.acc >= 0.08 && mv.left > 0) {
          mv.acc -= 0.08; mv.ang += 0.35;
          for (let i = 0; i < m.arms; i++) this.eb(e.x, e.y, mv.ang + i / m.arms * 6.283, m.speed, f, m.col);
        }
        if (mv.left <= 0) mv.done = true;
        return;
      }
      case 'beam': {           // r5 sun-ray: the boss stands and points for the fuse, then the line sweeps (om rad/s) for dur s; a hero inside it (len x w) takes f every 0.5 s
        mv.dx = 0; mv.dy = 0; e.spd = 0;
        if (mv.t > 0) { mv.t -= DT; return; }
        mv.left -= DT; mv.ang += m.om * DT;
        if (this.tick % 10 === 0) {
          const f = e.dmg * (m.f || 0), c = dcos(mv.ang), s = dsin(mv.ang);
          for (const p of this.players) {
            if (p.dead) continue;
            const dx = p.x - e.x, dy = p.y - e.y, along = dx * c + dy * s, perp = -dx * s + dy * c;
            if (along > 0 && along < m.len && Math.abs(perp) < m.w) { p.inv = 0; this.hurtPlayer(p, f, e.x, e.y); }
          }
        }
        if (mv.left <= 0) mv.done = true;
        return;
      }
      case 'pour':             // the charge with a patch of lava every m.tick s
      case 'charge': {         // stands still for the windup, then runs dist units at spd x the normal boss speed
        mv.t -= DT;
        mv.dx = dcos(mv.ang); mv.dy = dsin(mv.ang);
        if (mv.t > 0) { e.spd = 0; return; }
        if (mv.left <= 0) { mv.done = true; e.spd = 0; return; }
        const sp = m.spd * ARCH[this.dun.boss.arch].spd * 0.8 * this.spdMod;
        e.spd = sp; mv.left -= sp * DT;
        if (mv.id === 'pour' && (mv.acc -= DT) <= 0) { mv.acc += m.tick; this.spill(m, e.x, e.y, m.r); }
        return;
      }
      case 'leap': {           // a circle on the player, then the boss stands there
        mv.t -= DT; mv.dx = 0; mv.dy = 0; e.spd = 0;
        if (mv.t > 0) return;
        [e.x, e.y] = this.bound(mv.tx, mv.ty, this.arenaR(T)); mv.done = true;
        return;
      }
      case 'vortex': {         // pulls every living player inside r toward the boss, then an immediate slam
        mv.t -= DT; mv.dx = 0; mv.dy = 0; e.spd = 0;
        for (const p of this.players) {
          if (p.dead) continue;
          const dx = e.x - p.x, dy = e.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
          if (d > m.r) continue;
          [p.x, p.y] = this.bound(p.x + dx / d * m.pull * DT, p.y + dy / d * m.pull * DT, this.arenaR(T));
        }
        if (mv.t > 0) return;
        const s = BOSS_MOVES.slam;                                          // the slam with its default params
        this.hazard(e.x, e.y, s.r, s.fuse, e.dmg * s.f, 'aoe', { ring: s.ring, bx: e.x, by: e.y, bdmg: e.dmg * 0.6, bcol: m.col });
        mv.done = true;
        return;
      }
      case 'trail': {          // a zone under itself every tick s
        mv.t -= DT; mv.acc += DT;
        while (mv.acc >= m.tick) { mv.acc -= m.tick; this.hazard(e.x, e.y, m.r, 0, e.dmg * m.f, 'zone', { life: m.life, every: m.tick }); }
        if (mv.t <= 0) mv.done = true;
        return;
      }
      case 'blink': {          // the boss appears on the marked point and fires a fan at the player
        mv.t -= DT; mv.dx = 0; mv.dy = 0; e.spd = 0;
        if (mv.t > 0) return;
        [e.x, e.y] = this.bound(mv.tx, mv.ty, this.arenaR(T));
        const fan = BOSS_MOVES.fan, n = fan.n | 0, base = datan2(mv.py - e.y, mv.px - e.x), f = e.dmg * (fan.f || 0);
        for (let i = 0; i < n; i++) this.eb(e.x, e.y, base + (n > 1 ? i / (n - 1) - 0.5 : 0) * fan.arc, fan.speed, f, m.col);
        mv.done = true;
        return;
      }
    }
  }
  updateHazards(T, alive) {
    if (!this.hazards.length) return;
    const keep = [];
    for (const h of this.hazards) {
      if (h.kind === 'aoe') {
        if ((h.fuse -= DT) > 0) { keep.push(h); continue; }
        if (h.dmg || h.stun) for (const p of alive) { const d2 = (p.x - h.x) ** 2 + (p.y - h.y) ** 2; if (d2 < h.r * h.r && d2 >= (h.inner || 0) ** 2) { if (h.dmg) this.hurtPlayer(p, h.dmg, h.x, h.y); if (h.stun) p.stunUntil = this.tick * DT + h.stun; } }   // stun: the heroes inside stop walking for h.stun s   // dmg 0 = a telegraph circle only; inner: only the band between inner and r (the bell)
        if (h.push) for (const p of alive) { const dx = p.x - h.x, dy = p.y - h.y, d2 = dx * dx + dy * dy; if (d2 < h.r * h.r && d2 > 0) { const d = Math.sqrt(d2), x = p.x + dx / d * h.push, y = p.y + dy / d * h.push; [p.x, p.y] = this.bossArena ? this.inArena(x, y, WALL_HOLD) : this.arena(x, y); } }   // s25 geyser: a hero inside is thrown straight out from the vent, held inside the arena (a boss arena's wall holds him too)
        if (h.ring) { const off = this.rnd() * 6.283; for (let i = 0; i < h.ring; i++) this.eb(h.bx, h.by, off + i / h.ring * 6.283, 45, h.bdmg, h.bcol); }
        if (h.grave) { const m = this.spawn(alive, 0, false); m.x = h.x; m.y = h.y; }   // a grave opens: the dungeon's first monster (a skel in s8) climbs out
        continue;
      }
      if (h.lava && h.fuse > 0) { h.fuse -= DT; keep.push(h); continue; }   // s18: a crack shows its telegraph before the lava
      if (h.mud) for (const e of this.enemies) if (!e.dead && !e.boss && (e.x - h.x) ** 2 + (e.y - h.y) ** 2 < h.r * h.r) this.slow(e, 0.3, 0.2);   // mud also slows the monsters inside (not the boss)
      h.life -= DT; h.tc -= DT;
      if (h.tc <= 0) { h.tc += h.tick; if (h.dmg) for (const p of alive) if ((p.x - h.x) ** 2 + (p.y - h.y) ** 2 < h.r * h.r) { if (h.lava) this.groundHurt(p, h.dmg); else this.hurtPlayer(p, h.dmg, h.x, h.y); } }   // s18: lava is lava, a flat loss like the pools'
      if (h.life > 0) keep.push(h);
    }
    this.hazards = keep;
  }

  // ---------- weapons ----------
  // the cast event: one 'f' per fire of a weapon in FX_FIRE (and per orbit revolution), at most one per FX_GAP ticks per weapon slot
  fireFx(p, wi, wix, a) {
    const k = p.id * 8 + wi, last = this.fxAt.get(k);
    if (last !== undefined && this.tick - last < FX_GAP) return;
    this.fxAt.set(k, this.tick);
    this.emit('f', r1(p.x), r1(p.y), wix, ...(a == null ? [] : [r2(a)]));
  }

  fire(p, T) {
    const dm = this.dmgMul(p), cm = this.cdMul(p), hill = p.ground > 0, hi = hill ? HILL_REACH : 1, far = hill ? HILL_RANGE : 1;   // from a hill his weapons cover more (hi: area), and the ranged ones aim and fly farther (far)
    for (const [wi, w] of p.weapons.entries()) {
      const d = WEAPON[w.id], st = weaponStats(w.id, w.lvl, p.cl.extra || 0), wix = WEAPON_IDX[w.id];
      const dmg = st.dmg * dm;
      st.area *= hi; this.cw = wix;
      if (d.kind === 'orbit') { this.orbit(p, w, st, wi, wix, dmg, T); continue; }
      if ((w.cd -= DT) > 0) continue;
      const cd = st.cd * cm;
      if (this.pspd !== 1 && st.speed) st.speed *= this.pspd;   // Lehké střely: every hero shot flies faster (orbit and the rest return above)
      if (this.rel(p, 'vodnik') && st.speed) st.speed *= 1.2;   // vodnik: hero shots fly 20 % faster
      let fa = null;                                          // the direction of the shot, when the weapon has one
      switch (d.kind) {
        case 'proj': {
          const ts = this.nearest(p.x, p.y, 140 * far, st.count);
          if (!ts.length) { w.cd = 0; break; }
          fa = datan2(ts[0].y - p.y, ts[0].x - p.x);
          for (let i = 0; i < st.count; i++) {
            const t = ts[i % ts.length], a = datan2(t.y - p.y, t.x - p.x) + (i >= ts.length ? (i - ts.length + 1) * 0.25 : 0);
            this.objs.push({ id: this.nid++, kind: 'p', wid: w.id, wix, x: p.x, y: p.y, vx: dcos(a) * st.speed, vy: dsin(a) * st.speed, ang: a, r: st.area, dmg, pierce: st.pierce, life: st.dur * far, owner: p, hit: [], slow: st.slow });
          }
          w.cd = cd; break;
        }
        case 'boomerang': {
          const ts = this.nearest(p.x, p.y, 150 * far, st.count);
          if (!ts.length) { w.cd = 0; break; }
          fa = datan2(ts[0].y - p.y, ts[0].x - p.x);
          for (let i = 0; i < st.count; i++) {
            const t = ts[i % ts.length], a = datan2(t.y - p.y, t.x - p.x) + (i >= ts.length ? 0.5 * i : 0);
            this.objs.push({ id: this.nid++, kind: 'b', wid: w.id, wix, x: p.x, y: p.y, vx: dcos(a) * st.speed, vy: dsin(a) * st.speed, ang: 0, r: st.area, dmg, life: st.dur * far, max: st.dur * far, owner: p, hm: new Map() });
          }
          w.cd = cd; break;
        }
        case 'homing': {                                      // duch: orbs that turn toward the nearest enemy
          const ts = this.nearest(p.x, p.y, 140 * far, st.count);
          if (!ts.length) { w.cd = 0; break; }
          fa = datan2(ts[0].y - p.y, ts[0].x - p.x);
          for (let i = 0; i < st.count; i++) {
            const t = ts[i % ts.length], a = datan2(t.y - p.y, t.x - p.x) + (i >= ts.length ? (i - ts.length + 1) * 0.25 : 0);
            this.objs.push({ id: this.nid++, kind: 'h', wid: w.id, wix, x: p.x, y: p.y, vx: dcos(a) * st.speed, vy: dsin(a) * st.speed, ang: a, r: st.area, dmg, pierce: st.pierce, life: st.dur * far, owner: p, hit: [] });
          }
          w.cd = cd; break;
        }
        case 'pulse': {
          let any = false;
          this.near(p.x, p.y, st.area + 6, (e) => { any = true; });
          if (!any) { w.cd = 0; break; }
          const stun = st.stun;
          this.near(p.x, p.y, st.area, (e) => {
            this.hurtEnemy(e, dmg, p); this.knock(e, p.x, p.y, st.knock * (p.cl.knock || 1));
            if (stun) e.freezeUntil = T + (e.boss ? 0.3 : stun);      // the bell: frozen where it hits
          });
          this.blows(p, st.area);
          this.emit('r', r1(p.x), r1(p.y), r1(st.area), wix);
          w.cd = cd; break;
        }
        case 'sweep': {                                       // kosa: one half-circle arc toward the nearest enemy, each enemy once
          const t = this.nearest(p.x, p.y, st.area + 6, 1)[0];
          if (!t) { w.cd = 0; break; }
          const a = datan2(t.y - p.y, t.x - p.x);
          fa = a;
          this.near(p.x, p.y, st.area, (e) => {
            const d = datan2(e.y - p.y, e.x - p.x) - a;
            if (Math.abs(datan2(dsin(d), dcos(d))) > SWEEP_ARC / 2) return;
            this.hurtEnemy(e, dmg, p); this.knock(e, p.x, p.y, st.knock * (p.cl.knock || 1));
          });
          this.felled(p, this.terr.chop(p.x, p.y, dcos(a), dsin(a), st.area));
          // a Ring event the client draws as an arc: the 6th value is the direction of the arc centre (centiradians rounded)
          this.emit('r', r1(p.x), r1(p.y), r1(st.area), wix, r2(a));
          w.cd = cd; break;
        }
        case 'chain': {
          const first = this.nearest(p.x, p.y, 100 * far, 1)[0];
          if (!first) { w.cd = 0; break; }
          const hit = [], pts = [r1(p.x), r1(p.y)]; let cur = first, dd = dmg;
          for (let i = 0; i < st.count && cur; i++) {
            hit.push(cur); this.hurtEnemy(cur, dd, p); pts.push(r1(cur.x), r1(cur.y)); dd *= 0.85;
            cur = this.nearest(cur.x, cur.y, st.area, 1, hit)[0];
          }
          this.emit('c', pts); w.cd = cd; break;
        }
        case 'bomb': {
          const ts = this.nearest(p.x, p.y, 130 * far, 6);
          if (!ts.length) { w.cd = 0; break; }
          for (let i = 0; i < st.count; i++) {
            const t = ts[Math.floor(this.rnd() * ts.length)];
            this.objs.push({ id: this.nid++, kind: 'x', wid: w.id, wix, x: p.x, y: p.y, sx: p.x, sy: p.y, tx: t.x, ty: t.y, t: st.dur, dur: st.dur, r: st.area, dmg, burn: st.burn, owner: p });
          }
          w.cd = cd; break;
        }
        case 'zone': {
          const ts = this.nearest(p.x, p.y, 130 * far, Math.max(3, st.count));
          if (!ts.length) { w.cd = 0; break; }
          for (let i = 0; i < st.count; i++) {
            const t = ts[i % ts.length];
            this.objs.push({ id: this.nid++, kind: 'z', wid: w.id, wix, x: t.x, y: t.y, r: st.area, life: st.dur, tick: 0, every: st.tick, dmg, slow: Math.max(st.slow, p.cl.zoneSlow && w.id === 'louze' ? p.cl.zoneSlow : 0), owner: p });
          }
          w.cd = cd; break;
        }
        case 'turret': {
          const mine = this.objs.filter((o) => o.kind === 't' && o.owner === p).length;
          if (mine >= st.count) { w.cd = 0; break; }
          const a = this.rnd() * 6.283;
          this.objs.push({ id: this.nid++, kind: 't', wid: w.id, wix, x: p.x + dcos(a) * 16, y: p.y + dsin(a) * 16, r: 7, life: st.dur, cd: 0.3, rate: st.rate * cm, dmg, speed: st.speed, owner: p });
          w.cd = cd; break;
        }
      }
      if (w.cd > 0) { this.emit('a', r1(p.x), r1(p.y), p.id, wix); if (FX_FIRE.has(d.kind)) this.fireFx(p, wi, wix, fa); }   // the weapon fired: the client animates the swing/throw/cast
    }
  }

  // a blow all round the hero hits the nearest tree or skull heap on each of his four sides
  blows(p, reach) { for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) this.felled(p, this.terr.chop(p.x, p.y, dx, dy, reach)); }

  orbit(p, w, st, wi, wix, dmg, T) {
    const rev0 = Math.floor(w.ang / 6.2832);
    w.ang += st.speed * DT;
    if (Math.floor(w.ang / 6.2832) !== rev0) { this.emit('a', r1(p.x), r1(p.y), p.id, wix); this.fireFx(p, wi, wix, null); this.blows(p, 26 + st.area * 0.3); }   // once per revolution
    const R = 26 + st.area * 0.3;
    for (let i = 0; i < st.count; i++) {
      const a = w.ang + i / st.count * 6.283, bx = p.x + dcos(a) * R, by = p.y + dsin(a) * R;
      this.objs.push({ id: -(p.id * 100 + wi * 10 + i), kind: 'o', wix, x: bx, y: by, ang: a, r: 6, dummy: true });
      this.near(bx, by, 6, (e) => {
        if (!e.hm) e.hm = new Map();
        const key = p.id * 10 + wi;
        if ((e.hm.get(key) || 0) > T) return;
        e.hm.set(key, T + 0.45);
        this.hurtEnemy(e, dmg, p); this.knock(e, p.x, p.y, 4);
      });
    }
  }

  updateObjs(T) {
    const keep = [];
    for (const o of this.objs) {
      if (o.dummy) { keep.push(o); continue; }
      this.cw = o.wix === undefined ? -1 : o.wix;
      let live = true; const x0 = o.x, y0 = o.y;
      switch (o.kind) {
        case 'p':
          o.x += o.vx * DT; o.y += o.vy * DT; o.life -= DT;
          this.near(o.x, o.y, o.r, (e) => {
            if (!live || o.hit.includes(e)) return;
            o.hit.push(e); this.hurtEnemy(e, o.dmg, o.owner); if (o.slow) this.slow(e, o.slow, 1.5);
            if (o.pierce-- <= 0) live = false;
          });
          if (o.life <= 0) live = false; break;
        case 'h': {                                     // homing orb: turns toward the nearest target, never faster than HOMING_TURN
          o.life -= DT;
          const t = this.nearest(o.x, o.y, HOMING_RANGE, 1)[0];
          if (t) {
            const sp = Math.sqrt((o.vx) * (o.vx) + (o.vy) * (o.vy)), have = datan2(o.vy, o.vx), want = datan2(t.y - o.y, t.x - o.x);
            const turn = Math.max(-HOMING_TURN * DT, Math.min(HOMING_TURN * DT, datan2(dsin(want - have), dcos(want - have))));
            const a = have + turn;
            o.vx = dcos(a) * sp; o.vy = dsin(a) * sp; o.ang = a;
          }
          o.x += o.vx * DT; o.y += o.vy * DT;
          this.near(o.x, o.y, o.r, (e) => {
            if (!live || o.hit.includes(e)) return;
            o.hit.push(e); this.hurtEnemy(e, o.dmg, o.owner);
            if (o.pierce-- <= 0) live = false;
          });
          if (o.life <= 0) live = false;
          break;
        }
        case 'b': {
          o.life -= DT;
          const back = o.life < o.max / 2;
          if (back) { const dx = o.owner.x - o.x, dy = o.owner.y - o.y, l = Math.sqrt((dx) * (dx) + (dy) * (dy)) || 1, sp = Math.sqrt((o.vx) * (o.vx) + (o.vy) * (o.vy)); o.vx = dx / l * sp * 1.1; o.vy = dy / l * sp * 1.1; if (l < 6) live = false; }
          o.x += o.vx * DT; o.y += o.vy * DT; o.ang += 0.6;
          this.near(o.x, o.y, o.r, (e) => { if ((o.hm.get(e) || 0) > T) return; o.hm.set(e, T + 0.4); this.hurtEnemy(e, o.dmg, o.owner); });
          if (o.life <= -0.5) live = false; break;
        }
        case 'x': {
          o.t -= DT; const k = 1 - Math.max(0, o.t) / o.dur;
          o.x = o.sx + (o.tx - o.sx) * k; o.y = o.sy + (o.ty - o.sy) * k;
          if (o.t <= 0) {
            live = false; this.felled(o.owner, this.terr.strike(o.x, o.y)); this.emit('b', r1(o.x), r1(o.y), o.r);
            this.near(o.x, o.y, o.r, (e) => { this.hurtEnemy(e, o.dmg, o.owner); if (o.burn) this.burn(e, o.dmg * o.burn, 3, o.owner); });
          } break;
        }
        case 'z':
          o.life -= DT; o.tick -= DT;
          if (o.tick <= 0) { o.tick = o.every; this.near(o.x, o.y, o.r, (e) => { this.hurtEnemy(e, o.dmg, o.owner, true); if (o.slow) this.slow(e, o.slow, 0.8); }); }
          if (o.life <= 0) live = false; break;
        case 't': {
          o.life -= DT;
          const hx = o.owner.x - o.x, hy = o.owner.y - o.y, hd = Math.sqrt((hx) * (hx) + (hy) * (hy));
          if (hd > 40) { o.x += hx / hd * 40 * DT; o.y += hy / hd * 40 * DT; }
          if ((o.cd -= DT) <= 0) {
            const far = o.owner.ground > 0 ? HILL_RANGE : 1, t = this.nearest(o.x, o.y, 110 * far, 1)[0];
            if (t) {
              const a = datan2(t.y - o.y, t.x - o.x); o.cd = 1 / Math.max(0.2, o.rate);
              this.objs.push({ id: this.nid++, kind: 'p', wid: o.wid, wix: o.wix, x: o.x, y: o.y, vx: dcos(a) * o.speed, vy: dsin(a) * o.speed, ang: a, r: 3, dmg: o.dmg, pierce: 0, life: 1.2 * far, owner: o.owner, hit: [], tiny: true });
            } else o.cd = 0.2;
          }
          if (o.life <= 0) live = false; break;
        }
      }
      if ((o.kind === 'p' || o.kind === 'h' || o.kind === 'b') && this.terr.cover(o.x, o.y) && !this.terr.cover(x0, y0)) this.felled(o.owner, this.terr.strike(o.x, o.y));   // a hero's shot flies on through trees and skulls, but it hits the one it flies into
      if (live) keep.push(o);
    }
    this.objs = keep;
  }

  // ---------- pickups, levels ----------
  updatePicks(alive) {
    const keep = [];
    for (const g of this.picks) {
      let taken = false, best = null, bd = Infinity;
      for (const p of alive) {
        // only xp gems and coins (tiers 0-3) are pulled in; hearts, magnets and chests (upgrades) must be walked over
        const d2 = (p.x - g.x) ** 2 + (p.y - g.y) ** 2, rad = g.tier <= 3 ? PICKUP_R * p.st.magnet * (p.cl.magnet || 1) * (1 + 0.25 * this.pl(p, 'magnet')) * (this.rel(p, 'lodestone') ? 1.3 : 1) * (p.ground > 0 ? HILL_PICK : 1) : TOUCH_R;
        if (d2 < bd) { bd = d2; best = p; }
        if (!this.won && d2 < rad * rad) g.mag = true;   // once pulled it flies to the nearest hero, not the first one alive
      }
      if (best && (g.mag || this.won)) {   // the run is won: everything, chests too, flies to the nearest hero
        const d = Math.sqrt(bd) || 1, sp = (this.won ? LOOT_SPEED : 140) * DT;
        g.x += (best.x - g.x) / d * Math.min(sp, d); g.y += (best.y - g.y) / d * Math.min(sp, d);
        if (d < (this.won ? sp : 5)) { this.take(best, g, alive); taken = true; }
      }
      if (!taken) keep.push(g);
    }
    this.picks = keep;
    if (this.picks.length > 400) this.picks.splice(0, this.picks.length - 400);
  }
  take(p, g, alive) {
    switch (g.tier) {
      case 0: case 1: case 2: {
        const v = g.v * (this.evt?.kind === 'moon' ? MOON_XP : 1);
        this.addXp(p, v * (p.site === 'ring' ? RING_XP : 1));   // a witch ring: +30 % xp for the one who picks it up inside
        for (const q of alive) if (q !== p && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 150 * 150) this.addXp(q, v * 0.5);
        this.emit('g', p.id); break;
      }
      case 3: p.coins += g.v * ((p.cl.coins || 1) * p.st.coin * (this.rel(p, 'zlatovlas') ? 1.2 : 1) * (p.amulet === 'veles' ? 1.15 : 1) * (1 + 0.08 * this.pl(p, 'klic'))); if (this.rel(p, 'hospodaricek') && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + 1); this.emit('$', p.id); break;   // veles (amulet): +15 % coins   // zlatovlas: +20 % coins
      case 4: p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (this.rel(p, 'vrana') ? 0.375 : 0.25)); this.emit('+', p.id); break;   // vrana: hearts heal 1.5x
      case 5: for (const o of this.picks) if (o.tier <= 3) o.mag = true; this.emit('M', p.id); break;
      case 7:
        if (g.v >= 5) { if (!p.art) { p.art = ARTIFACTS[Math.min(2, g.v - 5)]; if (p.art === 'kohout') p.rr += 1; this.emit('Y', p.id); } }   // the artifact chest (v 5..7): one per hero per run; kohout also gives +1 reroll
        else if (!p.amulet) { p.amulet = AMULETS[g.v]; this.recalc(p); this.emit('A', p.id); }
        break;   // the amulet chest: a hero keeps one amulet per run (a chest taken while he holds one is lost)
      case 6: { p.coins += 15; const offer = this.choices(p, true); p.pending.push(offer); const evo = offer.some((c) => c[2] > MAX_ITEM_LVL); this.emit('C', p.id, ...(evo ? [1] : [])); break; }   // 1: the chest holds an evolution (the rare one)
    }
  }
  addXp(p, v) {
    p.xp += v * (p.cl.xp || 1) * (1 + 0.1 * this.pl(p, 'moudrost')) * (this.rel(p, 'scholar') ? 1.1 : 1) * (p.art === 'kohout' ? 1.25 : 1);   // kohout (artifact): +25 % xp
    while (p.xp >= lvlNeed(p.level)) { p.xp -= lvlNeed(p.level); p.level++; if (!p.dead) p.hp = Math.min(p.maxHp, p.hp + 0.5 * p.maxHp); if (this.rel(p, 'jitrenka')) p.jitUntil = this.tick * DT + 8; p.pending.push(this.choices(p)); this.emit('L', p.id); }
  }
  // chest: the open draw may carry the evolution of a maxed weapon whose partner passive is owned (always first)
  choices(p, chest = false) {
    const evo = chest ? EVOLUTIONS.filter((e) => p.weapons.some((w) => w.id === e.w && w.lvl === MAX_ITEM_LVL) && p.passives[e.p] > 0 && !p.banned.includes('w' + e.w)).map((e) => ['w', e.w, MAX_ITEM_LVL + 1]) : [];
    let pool = [];
    for (const w of p.weapons) if (w.lvl < MAX_ITEM_LVL) pool.push(['w', w.id, w.lvl + 1]);
    const room = p.weapons.filter((w) => !WEAPON[w.id].held).length + Object.keys(p.passives).length < MAX_KINDS;   // the main-hand attack takes no build slot
    if (room) for (const w of WEAPONS) if (!w.held && !p.weapons.some((x) => x.id === w.id)) pool.push(['w', w.id, 1]);
    for (const [id, l] of Object.entries(p.passives)) if (l < MAX_ITEM_LVL) pool.push(['p', id, l + 1]);
    if (room) for (const q of PASSIVES) if (!p.passives[q.id]) pool.push(['p', q.id, 1]);
    pool = pool.filter((c) => !p.banned.includes(c[0] + c[1]));
    const out = evo.slice(0, 3);
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rnd() * pool.length), 1)[0]);
    if (!out.length) out.push(['h', 'heal', 0]);
    return out;
  }
  isChest(p) { return p.pending[0].some((c) => c[2] > MAX_ITEM_LVL); }   // an open draw holding an evolution is a chest draw: a reroll keeps the offer
  // reroll: 2 per run, redraws the open level-up; banish: 1 per run, drops one item from every later draw
  reroll(id) {
    const p = this.players[id - 1];
    if (!p || !p.pending.length || p.rr < 1) return false;
    p.rr--; p.pending[0] = this.choices(p, this.isChest(p)); return true;
  }
  banish(id, i) {
    const p = this.players[id - 1], c = p && p.pending.length ? p.pending[0][i | 0] : null;
    if (!c || c[0] === 'h' || p.bn < 1) return false;
    p.bn--; p.banned.push(c[0] + c[1]); p.pending[0] = this.choices(p, this.isChest(p)); return true;
  }
  choose(id, i) {
    const p = this.players[id - 1];
    if (!p || !p.pending.length) return false;
    const c = p.pending[0][i | 0];
    if (!c) return false;
    p.pending.shift();
    if (c[0] === 'w') { const w = p.weapons.find((x) => x.id === c[1]); if (w) w.lvl = c[2]; else p.weapons.push({ id: c[1], lvl: 1, cd: 0.3, ang: 0 }); }
    else if (c[0] === 'p') { p.passives[c[1]] = c[2]; this.recalc(p); }
    else p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5);
    return true;
  }

  // ---------- view for one player ----------
  snapshot(pid, evs = this.ev) {
    const me = this.players[pid - 1], R2 = CULL * CULL;
    const near = (x, y) => (x - me.x) ** 2 + (y - me.y) ** 2 < R2;
    const s = {
      k: this.tick, T: r1(this.tick * DT),
      p: this.players.map((p) => [p.id, r1(p.x), r1(p.y), Math.ceil(p.hp), p.maxHp, p.dead ? 1 : 0, p.face, p.inv > 0 ? 1 : 0, r1(p.rev)]),
      e: [], o: [], b: [], g: [], hz: [], pl: [], v: evs.filter((v) => PERSONAL.has(v[0]) ? v[1] === pid : v[0] === 'B' ? true : v[0] === 'c' ? near(v[1][0], v[1][1]) : near(v[1], v[2])),
    };
    const fog = this.dun.mech === 'fog', T = this.tick * DT;
    for (const e of this.enemies) if (!e.dead && near(e.x, e.y) && !(fog && !e.boss && fogHides(e.x, e.y, me, T))) s.e.push([e.id, e.type, r1(e.x), r1(e.y), e.maxHp ? Math.max(1, Math.round(e.hp / e.maxHp * 100)) : 100, (e.flash ? 1 : 0) | (e.freezeUntil > this.tick * DT ? 2 : 0) | (e.burnUntil > this.tick * DT ? 4 : 0) | (e.slowUntil > this.tick * DT ? 8 : 0) | (e.under ? 32 : 0) | (e.child ? 64 : 0) | (e.shield > 0 ? 128 : 0) | (e.mini ? 256 : 0) | (e.open ? 512 : 0) | (e.faded ? 1024 : 0) | (e.echo ? 2048 : 0)]);
    for (const o of this.objs) if (near(o.x, o.y)) s.o.push([o.id, o.wix, r1(o.x), r1(o.y), r1(o.ang || 0), r1(o.r), o.kind === 'z' ? Math.round(o.life * 10) / 10 : 0]);
    for (const b of this.ebul) if (near(b.x, b.y)) s.b.push([b.id, r1(b.x), r1(b.y), b.col || 0]);
    for (const h of this.hazards) if (near(h.x, h.y)) s.hz.push([h.id, r1(h.x), r1(h.y), r1(h.r), r1(h.fuse), h.bolt ? 8 : h.kind === 'aoe' ? 0 : h.mud ? 3 : h.lava ? 4 : h.glow ? 5 : h.fire ? 6 : h.poison ? 7 : h.slow > 0 ? 2 : 1, ...(h.inner ? [r1(h.inner)] : [])]);
    for (const g of this.picks) if (near(g.x, g.y)) s.g.push([g.id, g.tier, r1(g.x), r1(g.y)]);
    for (const pl of this.piles) if (near(pl.x, pl.y)) s.pl.push([r1(pl.x), r1(pl.y), Math.round(pl.t * 2) / 2]);
    if (this.dun.mech === 'gates') s.gt = GATES;
    const tb = []; for (const [gx, gy] of this.terr.gone.values()) if (near(gx * PATCH, gy * PATCH)) tb.push(gx, gy);
    if (tb.length) s.tb = tb;   // the felled trees and broken skull heaps near me: gx, gy, gx, gy, ... (12 px patches, terrain.js)
    const fl = []; for (const q of this.terr.spill) if ((q.x - me.x) ** 2 + (q.y - me.y) ** 2 < (CULL + q.r) ** 2) fl.push([r1(q.x), r1(q.y), r1(q.r), ...(q.b ? [q.b[0], r1(q.b[1])] : [])]);
    if (fl.length) s.fl = fl;   // the boss's pools near me: x, y, radius now, and with a footbridge its axis and middle line (terrain.js spill)
    if (fog) { const [fx, fy] = fogAt(T); s.fg = [r1(fx), r1(fy), FOG_R]; }   // s17: the murk disc (x, y, radius), for the client to draw
    if (this.dun.mech === 'mark') s.mk = this.mark && this.tick * DT < this.mark.until ? this.mark.pid : 0;
    if (this.bossArena) {       // the boss arena: centre, the radius so far (it grows over `grow` s), and my ramp in % of max HP per second (0 inside or in the grace)
      const a = this.bossArena, A = this.dun.arena, ov = me.arOut - A.grace;
      s.ar = [r1(a.x), r1(a.y), r1(a.R * Math.min(1, (this.tick - a.t0) * DT / A.grow)), Math.round((ov > 0 ? Math.min(A.cap, A.base + A.slope * ov) : 0) * 100)];
    }
    if (this.dun.mech === 'tide') s.tr = Math.round(this.arenaR(this.tick * DT));
    if (this.dun.mech === 'spoke') s.sp = Math.round(SPOKE_W * T * 1000);   // s27: the arms' angle in thousandths of a radian
    if (this.dun.mech === 'flood') s.tr = Math.round(floodR(T));   // s22: the water line, drawn like the m5 shore
    const ob = []; for (const e of this.enemies) if (!e.dead && e.beh === 'orbs' && near(e.x, e.y)) ob.push([e.id, Math.round(e.t * 2.2 * 1000)]);
    if (ob.length) s.ob = ob;   // the dark mages near me: [enemy id, the angle of the first orb in thousandths of a radian], for the client to draw the orbs that hurt
    if (this.dun.mech === 'gravity') s.gw = gravWells(T).map(([x, y]) => [r1(x), r1(y)]);   // s24: the two wells, for the client to draw
    const bw = this.enemies.find((e) => e.boss && !e.dead && e.mv && e.mv.id === 'beam' && e.mv.t <= 0 && e.mv.left > 0);
    if (bw) s.bw = [r1(bw.x), r1(bw.y), r1(bw.mv.ang), bw.mv.m.len];   // r5: the sun-ray (x, y, angle, len), only while it sweeps
    if (this.dun.mech === 'chain' && this.chain && T < this.chain.until) {   // r4: the chain between the linked pair (cn = ax, ay, bx, by), only while it holds
      const a = this.players.find((p) => p.id === this.chain.a), b = this.players.find((p) => p.id === this.chain.b);
      if (a && b && !a.dead && !b.dead) s.cn = [r1(a.x), r1(a.y), r1(b.x), r1(b.y)];
    }
    if (this.gust) s.wd = [r1(this.gust.dx), r1(this.gust.dy), r1(this.gust.left)];   // the wind, only while it blows
    const mns = [];                                                                   // the minions of the heroes near me (only when one stands): [owner, x, y, hp %]
    for (const p of this.players) if (p.mn && p.mn.hp > 0 && !p.dead && near(p.mn.x, p.mn.y)) mns.push([p.id, r1(p.mn.x), r1(p.mn.y), Math.ceil(p.mn.hp / p.cl.minion.hp * 100)]);
    if (mns.length) s.mn = mns;
    s.me = { xp: Math.floor(me.xp), need: lvlNeed(me.level), level: me.level, coins: Math.floor(me.coins), kills: me.kills, spd: r1(me.spd), pend: me.pending.length, rr: me.rr, bn: me.bn, ch: me.pending[0] || null,
      w: me.weapons.map((w) => [WEAPON_IDX[w.id], w.lvl]), ps: me.passives, rl: me.relics, am: me.amulet, ar: me.art, dead: me.dead, boss: ((b) => (b ? Math.max(1, Math.round(b.hp / b.maxHp * 100)) : 0))(this.enemies.find((e) => e.boss && !e.dead)),
      bm: ((b) => (b && b.lastMove && (b.mv || b.mhold > 0.4) ? b.lastMove : ''))(this.enemies.find((e) => e.boss && !e.dead)) };       // bm: the move the boss is doing now (the client labels it)
    if (this.won) s.won = 1;   // the last boss is down
    if (this.over) s.over = this.over;
    return s;
  }
}

export const playerLevelNeed = lvlNeed;
