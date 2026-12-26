// SQLite storage: accounts, sessions, characters. Same schema and password/ticket formats as server/db.js, so both servers can share one database file.
use crate::meta::{fix_arms, new_profile, Char, Equip, Profile};
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use base64::Engine;

use rand::Rng;
use regex::Regex;
use rusqlite::{params, Connection, OptionalExtension};
use sha2::{Digest, Sha256};
use std::sync::{Mutex, OnceLock};
use unicode_normalization::UnicodeNormalization;

pub struct Db {
    conn: Mutex<Connection>,
    /// Held across every load_profile..save_profile sequence so concurrent handlers cannot overwrite each other.
    /// Lock order: hub -> write -> conn. Never take the hub lock while holding `write`.
    pub write: Mutex<()>,
}

pub struct User { pub id: i64, pub name: String, pub room: String }
pub struct Row { pub id: i64, pub pass: String }

/// The weekly and stats columns (JSON, same shape the browser profile uses).
pub fn weekly_json(w: &crate::meta::Weekly) -> serde_json::Value { serde_json::json!({"w": w.w, "prog": w.prog, "got": w.got}) }
/// The daily chest column (JSON, same shape the browser profile uses).
pub fn streak_json(s: &crate::meta::Streak) -> serde_json::Value { serde_json::json!({"last": s.last, "n": s.n}) }
/// The hero skins column (JSON, same shape the browser profile uses): {"own": [...], "sel": "..."}.
pub fn skins_json(s: &crate::meta::Skins) -> serde_json::Value { serde_json::json!({"own": s.own, "sel": s.sel}) }
pub fn skins_from(v: &serde_json::Value) -> crate::meta::Skins {
    crate::meta::Skins {
        own: v.get("own").and_then(|x| x.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default(),
        sel: v.get("sel").and_then(|x| x.as_str()).unwrap_or("").to_string(),
    }
}
pub fn stats_json(s: &crate::meta::RunStats) -> serde_json::Value { serde_json::json!({"runs": s.runs, "coop": s.coop, "evos": s.evos, "endless": s.endless, "relics": s.relics, "relic3": s.relic3, "relic3clear": s.relic3clear, "seen": s.seen}) }

pub fn sha256_hex(s: &str) -> String { hex(&Sha256::digest(s.as_bytes())) }
fn hex(b: &[u8]) -> String { b.iter().map(|x| format!("{:02x}", x)).collect() }

/// Lookalike names share a key: case, accents and the usual digit/letter swaps are folded.
pub fn name_key(n: &str) -> String {
    static M: OnceLock<Regex> = OnceLock::new();
    static S: OnceLock<Regex> = OnceLock::new();
    let nfkd: String = n.nfkd().collect();
    let m = M.get_or_init(|| Regex::new(r"\p{M}").unwrap());
    let s = S.get_or_init(|| Regex::new(r"\s+").unwrap());
    let t = m.replace_all(&nfkd, "").to_lowercase();
    let t: String = t.chars().map(|c| match c { '1' | 'i' | '|' => 'l', '0' => 'o', c => c }).collect();
    s.replace_all(&t, " ").into_owned()
}

const ALPHA: &[u8] = b"ABCDEFGHJKLMNPQRTUVWXYZ234789";
fn room_code() -> String {
    let mut r = rand::rng();
    (0..5).map(|_| ALPHA[(r.next_u32() as usize) % ALPHA.len()] as char).collect()
}
pub fn random_token(n: usize) -> String {
    let mut b = vec![0u8; n];
    rand::rng().fill_bytes(&mut b);
    URL_SAFE_NO_PAD.encode(b)
}
fn now_ms() -> i64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64 }

pub fn hash_password(pw: &str) -> String {
    let mut salt = [0u8; 16];
    rand::rng().fill_bytes(&mut salt);
    let key = scrypt_key(pw, &salt);
    format!("s1${}${}", STANDARD.encode(salt), STANDARD.encode(key))
}
fn scrypt_key(pw: &str, salt: &[u8]) -> [u8; 32] {
    let params = scrypt::Params::new(14, 8, 1).expect("scrypt params");
    let mut out = [0u8; 32];
    scrypt::scrypt(pw.as_bytes(), salt, &params, &mut out).expect("scrypt");
    out
}
pub fn check_password(pw: &str, stored: &str) -> bool {
    let parts: Vec<&str> = stored.split('$').collect();
    if parts.len() != 3 || parts[0] != "s1" { return false; }
    let (Ok(salt), Ok(want)) = (STANDARD.decode(parts[1]), STANDARD.decode(parts[2])) else { return false };
    if want.len() != 32 { return false; }
    let got = scrypt_key(pw, &salt);
    ct_eq(&want, &got)
}
pub fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() { return false; }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}
/// HMAC-SHA256, base64url, first 32 characters (same as the JS `sign`).
impl Db {
    /// A cleared daily run: keeps the player's fastest time of the day for this dungeon.
    pub fn daily_record(&self, day: i64, dun: &str, user_id: i64, name: &str, secs: i64) {
        let _ = self.c().execute("INSERT INTO daily (day, dun, user_id, name, secs) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(day, dun, user_id) DO UPDATE SET secs = MIN(secs, excluded.secs), name = excluded.name", rusqlite::params![day, dun, user_id, name, secs]);
    }
    pub fn daily_top(&self, day: i64, dun: &str, limit: i64) -> Vec<(String, i64)> {
        let c = self.c();
        let Ok(mut st) = c.prepare("SELECT name, secs FROM daily WHERE day = ?1 AND dun = ?2 ORDER BY secs ASC, user_id ASC LIMIT ?3") else { return vec![] };
        st.query_map(rusqlite::params![day, dun, limit], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))).map(|it| it.flatten().collect()).unwrap_or_default()
    }
    /// A cleared solo run: keeps the account's fastest clear of this dungeon (the per-dungeon board).
    pub fn dungeon_best_record(&self, dun: &str, user_id: i64, name: &str, secs: i64) {
        let _ = self.c().execute("INSERT INTO dungeon_best (dun, user_id, name, secs) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(dun, user_id) DO UPDATE SET secs = MIN(secs, excluded.secs), name = excluded.name", rusqlite::params![dun, user_id, name, secs]);
    }
    /// The top `limit` fastest clears of a dungeon, and the caller's own place (rank, name, secs) when they have one.
    /// Ties sort by account id, like the daily board.
    pub fn dungeon_board(&self, dun: &str, me: Option<i64>, limit: i64) -> (Vec<(String, i64)>, Option<(i64, String, i64)>) {
        let c = self.c();
        let top: Vec<(String, i64)> = c.prepare("SELECT name, secs FROM dungeon_best WHERE dun = ?1 ORDER BY secs ASC, user_id ASC LIMIT ?2")
            .and_then(|mut st| st.query_map(rusqlite::params![dun, limit], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))).map(|it| it.flatten().collect()))
            .unwrap_or_default();
        let mine = me.and_then(|uid| c.query_row("SELECT name, secs FROM dungeon_best WHERE dun = ?1 AND user_id = ?2", rusqlite::params![dun, uid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))).optional().ok().flatten().map(|(n, s)| (uid, n, s)));
        let rank = mine.as_ref().map(|(uid, _, s)| {
            c.query_row("SELECT COUNT(*) FROM dungeon_best WHERE dun = ?1 AND (secs < ?2 OR (secs = ?2 AND user_id < ?3))", rusqlite::params![dun, s, uid], |r| r.get::<_, i64>(0)).unwrap_or(0) + 1
        });
        (top, mine.zip(rank).map(|((_, n, s), r)| (r, n, s)))
    }
    pub fn alive(&self) -> bool { self.c().query_row("SELECT 1", [], |r| r.get::<_, i64>(0)).is_ok() }
    pub fn open(path: &str) -> rusqlite::Result<Db> {
        let c = Connection::open(path)?;
        c.execute_batch("
          PRAGMA journal_mode = WAL;
          PRAGMA foreign_keys = ON;
          CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, created INTEGER NOT NULL,
            room TEXT NOT NULL UNIQUE, coins INTEGER NOT NULL DEFAULT 0, prog_single INTEGER NOT NULL DEFAULT 1, prog_multi INTEGER NOT NULL DEFAULT 1,
            auto_sell_common INTEGER NOT NULL DEFAULT 0
          );
          CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS chars (
            id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, cls TEXT NOT NULL,
            level INTEGER NOT NULL DEFAULT 1, xp INTEGER NOT NULL DEFAULT 0,
            e_weapon INTEGER NOT NULL DEFAULT 1, e_armor INTEGER NOT NULL DEFAULT 1, e_ring INTEGER NOT NULL DEFAULT 1, e_boots INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS chars_user ON chars(user_id);
          CREATE TABLE IF NOT EXISTS used_tickets (nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL);
          CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS daily (day INTEGER NOT NULL, dun TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, secs INTEGER NOT NULL, PRIMARY KEY (day, dun, user_id));
        ")?;
        // armory columns (added after the first release); old rows are converted lazily by fix_arms
        let have_bag: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "bag");
        if !have_bag { c.execute_batch("ALTER TABLE users ADD COLUMN bag TEXT NOT NULL DEFAULT '[]'")?; }
        let have_best: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "best");
        if !have_best { c.execute_batch("ALTER TABLE users ADD COLUMN best TEXT NOT NULL DEFAULT '{}'")?; }
        let have_auto_sell: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "auto_sell_common");
        if !have_auto_sell { c.execute_batch("ALTER TABLE users ADD COLUMN auto_sell_common INTEGER NOT NULL DEFAULT 0")?; }
        for col in ["arms", "held"] {
            let have: bool = c.prepare("PRAGMA table_info(chars)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == col);
            if !have { c.execute_batch(&format!("ALTER TABLE chars ADD COLUMN {col} TEXT NOT NULL DEFAULT ''"))?; }
        }
        let have_talents: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "talents");
        if !have_talents { c.execute_batch("ALTER TABLE users ADD COLUMN talents TEXT NOT NULL DEFAULT '{}'")?; }   // shrine talents; old accounts start with none
        let have_asc: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "asc");
        if !have_asc { c.execute_batch("ALTER TABLE users ADD COLUMN asc INTEGER NOT NULL DEFAULT 0")?; }   // Ascension points earned (one per ascended hero); old accounts start with none
        for (col, def) in [("kills", "'{}'"), ("ach", "'[]'"), ("weekly", "'{}'"), ("stats", "'{}'"), ("streak", "'{}'")] {   // bestiary kill counters, granted achievements, weekly goals, run counters; old accounts start with none
            let have: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == col);
            if !have { c.execute_batch(&format!("ALTER TABLE users ADD COLUMN {col} TEXT NOT NULL DEFAULT {def}"))?; }
        }
        let have_companion: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "companion");
        if !have_companion { c.execute_batch("ALTER TABLE users ADD COLUMN companion TEXT NOT NULL DEFAULT ''")?; }   // active companion; old accounts have none
        let have_skins: bool = c.prepare("PRAGMA table_info(users)")?.query_map([], |r| r.get::<_, String>(1))?.flatten().any(|n| n == "skins");
        if !have_skins { c.execute_batch("ALTER TABLE users ADD COLUMN skins TEXT NOT NULL DEFAULT '{}'")?; }   // hero skins bought and worn; old accounts have the default look
        // weapon evolutions: per player, per in-run weapon, the level at which it evolved (0 = not evolved)
        c.execute_batch("
          CREATE TABLE IF NOT EXISTS player_weapons (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            char_id INTEGER NOT NULL REFERENCES chars(id) ON DELETE CASCADE,
            wid TEXT NOT NULL,
            evolution_level INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, char_id, wid)
          );
        ")?;
        // per-dungeon board: each account's fastest solo clear per dungeon (new table, old databases just gain it empty)
        c.execute_batch("
          CREATE TABLE IF NOT EXISTS dungeon_best (
            dun TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, secs INTEGER NOT NULL,
            PRIMARY KEY (dun, user_id)
          );
        ")?;
        Ok(Db { conn: Mutex::new(c), write: Mutex::new(()) })
    }
    fn c(&self) -> std::sync::MutexGuard<'_, Connection> { self.conn.lock().unwrap_or_else(|e| e.into_inner()) }

    pub fn by_key(&self, key: &str) -> Option<Row> {
        self.c().query_row("SELECT id, pass FROM users WHERE name_key = ?", [key], |r| Ok(Row { id: r.get(0)?, pass: r.get(1)? })).optional().ok().flatten()
    }
    /// Err(true) = the name key is taken, Err(false) = other error.
    pub fn create_user(&self, name: &str, hash: &str) -> Result<i64, bool> {
        let c = self.c();
        for _ in 0..20 {
            match c.execute("INSERT INTO users (name, name_key, pass, created, room) VALUES (?, ?, ?, ?, ?)", params![name, name_key(name), hash, now_ms(), room_code()]) {
                Ok(_) => return Ok(c.last_insert_rowid()),
                Err(e) => {
                    let m = e.to_string();
                    if m.contains("UNIQUE") && m.contains("room") { continue; }   // a room-code clash: try another code
                    return Err(m.contains("UNIQUE"));
                }
            }
        }
        Err(false)
    }
    pub fn new_session(&self, user_id: i64) -> rusqlite::Result<String> {
        let token = random_token(32);
        self.c().execute("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)", params![sha256_hex(&token), user_id, now_ms() + 365 * 864_00_000])?;
        Ok(token)
    }
    pub fn session(&self, token: &str) -> Option<User> {
        self.c().query_row("SELECT u.id, u.name, u.room FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?", params![sha256_hex(token), now_ms()],
            |r| Ok(User { id: r.get(0)?, name: r.get(1)?, room: r.get(2)? })).optional().ok().flatten()
    }
    pub fn del_session(&self, token: &str) { let _ = self.c().execute("DELETE FROM sessions WHERE token_hash = ?", [sha256_hex(token)]); }
    pub fn user(&self, id: i64) -> Option<User> {
        self.c().query_row("SELECT id, name, room FROM users WHERE id = ?", [id], |r| Ok(User { id: r.get(0)?, name: r.get(1)?, room: r.get(2)? })).optional().ok().flatten()
    }
    pub fn load_profile(&self, user_id: i64) -> Option<Profile> {
        let c = self.c();
        let (coins, ps, pm, bag, best, auto_sell_common, talents, kills, ach): (i64, i64, i64, String, String, bool, String, String, String) = c.query_row("SELECT coins, prog_single, prog_multi, bag, best, auto_sell_common, talents, kills, ach FROM users WHERE id = ?", [user_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?))).optional().ok().flatten()?;
        let mut p = new_profile();
        p.coins = coins; p.single = ps as usize; p.multi = pm as usize; p.bag = serde_json::from_str(&bag).unwrap_or_default(); p.best = serde_json::from_str(&best).unwrap_or_default(); p.auto_sell_common = auto_sell_common;
        p.talents = serde_json::from_str(&talents).unwrap_or_default();
        p.kills = serde_json::from_str(&kills).unwrap_or_default(); p.ach = serde_json::from_str(&ach).unwrap_or_default();
        p.companion = c.query_row("SELECT companion FROM users WHERE id = ?", [user_id], |r| r.get(0)).optional().ok().flatten().unwrap_or_default();   // c is locked here: no load_companion
        p.asc = c.query_row("SELECT asc FROM users WHERE id = ?", [user_id], |r| r.get::<_, i64>(0)).optional().ok().flatten().unwrap_or(0).max(0) as u32;
        let (wk, st): (String, String) = c.query_row("SELECT weekly, stats FROM users WHERE id = ?", [user_id], |r| Ok((r.get(0)?, r.get(1)?))).optional().ok().flatten().unwrap_or_default();
        p.weekly = crate::meta::clean_weekly(&serde_json::from_str(&wk).unwrap_or(serde_json::Value::Null));
        let sk2: String = c.query_row("SELECT streak FROM users WHERE id = ?", [user_id], |r| r.get(0)).optional().ok().flatten().unwrap_or_default();
        p.streak = crate::meta::clean_streak(&serde_json::from_str(&sk2).unwrap_or(serde_json::Value::Null));
        let sk: String = c.query_row("SELECT skins FROM users WHERE id = ?", [user_id], |r| r.get(0)).optional().ok().flatten().unwrap_or_default();
        p.skins = skins_from(&serde_json::from_str(&sk).unwrap_or(serde_json::Value::Null));
        p.stats = crate::meta::clean_stats(&serde_json::from_str(&st).unwrap_or(serde_json::Value::Null));
        let mut st = c.prepare("SELECT id, name, cls, level, xp, e_weapon, e_armor, e_ring, e_boots, arms, held FROM chars WHERE user_id = ? ORDER BY id").ok()?;
        let rows = st.query_map([user_id], |r| Ok(row_char(r))).ok()?;
        for r in rows.flatten() { p.chars.push(r); }
        Some(p)
    }
    pub fn save_profile(&self, user_id: i64, p: &Profile) -> rusqlite::Result<()> {
        let mut c = self.c();
        let tx = c.transaction()?;
        tx.execute("UPDATE users SET coins = ?, prog_single = ?, prog_multi = ?, bag = ?, best = ?, auto_sell_common = ?, talents = ?, companion = ?, kills = ?, ach = ?, weekly = ?, stats = ?, skins = ?, asc = ?, streak = ? WHERE id = ?", params![p.coins, p.single as i64, p.multi as i64, serde_json::to_string(&p.bag).unwrap_or_default(), serde_json::to_string(&p.best).unwrap_or_default(), p.auto_sell_common, serde_json::to_string(&p.talents).unwrap_or_default(), p.companion, serde_json::to_string(&p.kills).unwrap_or_default(), serde_json::to_string(&p.ach).unwrap_or_default(), weekly_json(&p.weekly).to_string(), stats_json(&p.stats).to_string(), skins_json(&p.skins).to_string(), p.asc as i64, streak_json(&p.streak).to_string(), user_id])?;
        for ch in &p.chars {
            tx.execute("UPDATE chars SET level = ?, xp = ?, e_armor = ?, e_ring = ?, e_boots = ?, arms = ?, held = ? WHERE id = ?", params![ch.level, ch.xp, ch.equip.armor, ch.equip.ring, ch.equip.boots, serde_json::to_string(&ch.arms).unwrap_or_default(), ch.held, ch.id])?;
        }
        tx.commit()
    }
    pub fn load_talents(&self, user_id: i64) -> std::collections::BTreeMap<String, u32> {
        let s: Option<String> = self.c().query_row("SELECT talents FROM users WHERE id = ?", [user_id], |r| r.get(0)).optional().ok().flatten();
        s.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
    }
    pub fn load_companion(&self, user_id: i64) -> String {
        self.c().query_row("SELECT companion FROM users WHERE id = ?", [user_id], |r| r.get(0)).optional().ok().flatten().unwrap_or_default()
    }
    /// The hero skin the account wears ('' = the default look); the stored raw id, not yet validated.
    pub fn load_skin_sel(&self, user_id: i64) -> String {
        let sk: String = self.c().query_row("SELECT skins FROM users WHERE id = ?", [user_id], |r| r.get(0)).optional().ok().flatten().unwrap_or_default();
        skins_from(&serde_json::from_str(&sk).unwrap_or(serde_json::Value::Null)).sel
    }
    pub fn get_char(&self, id: i64, user_id: i64) -> Option<Char> {
        self.c().query_row("SELECT id, name, cls, level, xp, e_weapon, e_armor, e_ring, e_boots, arms, held FROM chars WHERE id = ? AND user_id = ?", params![id, user_id], |r| Ok(row_char(r))).optional().ok().flatten()
    }
    pub fn insert_char(&self, user_id: i64, name: &str, cls: &str) { let _ = self.c().execute("INSERT INTO chars (user_id, name, cls, created) VALUES (?, ?, ?, ?)", params![user_id, name, cls, now_ms()]); }
    pub fn delete_char(&self, id: i64, user_id: i64) { let _ = self.c().execute("DELETE FROM chars WHERE id = ? AND user_id = ?", params![id, user_id]); }
    pub fn purge(&self) {
        let now = now_ms();
        let c = self.c();
        let _ = c.execute("DELETE FROM sessions WHERE expires <= ?", [now]);
        let _ = c.execute("DELETE FROM used_tickets WHERE expires <= ?", [now]);
    }
}

fn row_char(r: &rusqlite::Row) -> Char {
    let mut c = Char { id: r.get(0).unwrap_or(0), name: r.get(1).unwrap_or_default(), cls: r.get(2).unwrap_or_default(), level: r.get(3).unwrap_or(1), xp: r.get(4).unwrap_or(0),
        equip: Equip { armor: r.get(6).unwrap_or(1), ring: r.get(7).unwrap_or(1), boots: r.get(8).unwrap_or(1) }, arms: Default::default(), held: r.get::<_, String>(10).unwrap_or_default() };
    let arms: Option<std::collections::BTreeMap<String, u32>> = serde_json::from_str(&r.get::<_, String>(9).unwrap_or_default()).ok();
    fix_arms(&mut c, arms, r.get(5).unwrap_or(1));
    c
}

#[cfg(test)]
mod daily_tests {
    use super::*;
    #[test]
    fn the_daily_board_keeps_each_players_fastest_time_and_sorts_ascending() {
        let db = Db::open(":memory:").unwrap();
        let (a, b) = (db.create_user("Ana", "x").unwrap(), db.create_user("Bob", "x").unwrap());
        db.daily_record(5, "s1", a, "Ana", 300); db.daily_record(5, "s1", b, "Bob", 250);
        db.daily_record(5, "s1", a, "Ana", 280); db.daily_record(5, "s1", a, "Ana", 400);      // slower: ignored
        db.daily_record(6, "s1", a, "Ana", 100); db.daily_record(5, "s2", a, "Ana", 100);        // other day / dungeon
        assert_eq!(db.daily_top(5, "s1", 10), vec![("Bob".to_string(), 250), ("Ana".to_string(), 280)]);
        assert_eq!(db.daily_top(5, "s1", 1).len(), 1);
    }
}

#[cfg(test)]
mod board_tests {
    use super::*;
    #[test]
    fn the_dungeon_board_keeps_each_players_fastest_clear_and_reports_my_rank() {
        let db = Db::open(":memory:").unwrap();
        let (a, b, c) = (db.create_user("Ana", "x").unwrap(), db.create_user("Bob", "x").unwrap(), db.create_user("Cyril", "x").unwrap());
        db.dungeon_best_record("s1", a, "Ana", 300); db.dungeon_best_record("s1", b, "Bob", 250);
        db.dungeon_best_record("s1", a, "Ana", 280); db.dungeon_best_record("s1", a, "Ana", 400);   // slower: ignored
        db.dungeon_best_record("s2", a, "Ana", 100);                                               // other dungeon
        let (top, me) = db.dungeon_board("s1", Some(a), 10);
        assert_eq!(top, vec![("Bob".to_string(), 250), ("Ana".to_string(), 280)]);
        assert_eq!(me, Some((2, "Ana".to_string(), 280)));
        // a player without a clear: no rank, but the top still comes back (limited)
        let (top, me) = db.dungeon_board("s1", Some(c), 1);
        assert_eq!(top.len(), 1);
        assert_eq!(me, None);
        // a tie: the lower account id ranks first
        db.dungeon_best_record("s1", c, "Cyril", 280);
        assert_eq!(db.dungeon_board("s1", Some(c), 10).1, Some((3, "Cyril".to_string(), 280)));
        assert_eq!(db.dungeon_board("s1", None, 10).1, None);
        assert!(db.dungeon_board("s3", None, 10).0.is_empty());
    }
}

#[cfg(test)]
mod talent_db_tests {
    use super::*;
    #[test]
    fn an_account_saved_before_talents_loads_with_none_and_keeps_them_after_a_save() {
        let path = std::env::temp_dir().join(format!("horde-talents-{}.db", random_token(6)));
        let path = path.to_str().unwrap().to_string();
        {   // the schema before the talents column: a row with no talents
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, created INTEGER NOT NULL, room TEXT NOT NULL UNIQUE, coins INTEGER NOT NULL DEFAULT 0, prog_single INTEGER NOT NULL DEFAULT 1, prog_multi INTEGER NOT NULL DEFAULT 1, auto_sell_common INTEGER NOT NULL DEFAULT 0, bag TEXT NOT NULL DEFAULT '[]', best TEXT NOT NULL DEFAULT '{}'); INSERT INTO users (id, name, name_key, pass, created, room, coins) VALUES (1, 'Old', 'old', 'x', 0, 'AAAAA', 500);").unwrap();
        }
        let db = Db::open(&path).unwrap();
        assert!(db.load_talents(1).is_empty());
        let mut p = db.load_profile(1).unwrap();
        assert!(p.talents.is_empty() && p.coins == 500);
        assert_eq!(crate::meta::talent_error(&mut p, "p1"), None);
        db.save_profile(1, &p).unwrap();
        assert_eq!(db.load_talents(1).get("p1"), Some(&1));
        let _ = std::fs::remove_file(&path);
    }
}

#[cfg(test)]
mod companion_db_tests {
    use super::*;
    #[test]
    fn an_account_saved_before_companions_loads_with_none_and_keeps_the_pick() {
        let path = std::env::temp_dir().join(format!("horde-companion-{}.db", random_token(6)));
        let path = path.to_str().unwrap().to_string();
        {   // the schema before the companion column: a row with no companion
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, created INTEGER NOT NULL, room TEXT NOT NULL UNIQUE, coins INTEGER NOT NULL DEFAULT 0, prog_single INTEGER NOT NULL DEFAULT 1, prog_multi INTEGER NOT NULL DEFAULT 1, auto_sell_common INTEGER NOT NULL DEFAULT 0, bag TEXT NOT NULL DEFAULT '[]', best TEXT NOT NULL DEFAULT '{}', talents TEXT NOT NULL DEFAULT '{}'); INSERT INTO users (id, name, name_key, pass, created, room, coins) VALUES (1, 'Old', 'old', 'x', 0, 'AAAAA', 500);").unwrap();
        }
        let db = Db::open(&path).unwrap();
        assert_eq!(db.load_companion(1), "");
        let mut p = db.load_profile(1).unwrap();
        assert!(p.companion.is_empty());
        p.best.insert("s1".to_string(), 200);
        assert_eq!(crate::meta::companion_error(&mut p, "domovoj"), None);
        db.save_profile(1, &p).unwrap();
        assert_eq!(db.load_companion(1), "domovoj");
        assert_eq!(db.load_profile(1).unwrap().companion, "domovoj");
        let _ = std::fs::remove_file(&path);
    }
}

#[cfg(test)]
mod achievement_db_tests {
    use super::*;
    #[test]
    fn an_account_saved_before_the_bestiary_loads_empty_and_keeps_its_kills_after_a_save() {
        let path = std::env::temp_dir().join(format!("horde-bestiary-{}.db", random_token(6)));
        let path = path.to_str().unwrap().to_string();
        {   // the schema before the kill counters and achievements: a row with no kills
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, created INTEGER NOT NULL, room TEXT NOT NULL UNIQUE, coins INTEGER NOT NULL DEFAULT 0, prog_single INTEGER NOT NULL DEFAULT 1, prog_multi INTEGER NOT NULL DEFAULT 1, auto_sell_common INTEGER NOT NULL DEFAULT 0, bag TEXT NOT NULL DEFAULT '[]', best TEXT NOT NULL DEFAULT '{}'); INSERT INTO users (id, name, name_key, pass, created, room, coins) VALUES (1, 'Old', 'old', 'x', 0, 'AAAAA', 500);").unwrap();
        }
        let db = Db::open(&path).unwrap();
        let mut p = db.load_profile(1).unwrap();
        assert!(p.kills.is_empty() && p.ach.is_empty() && p.coins == 500);
        crate::meta::record_kills(&mut p, &std::collections::BTreeMap::from([("slime".to_string(), 2u32)]));
        assert_eq!(crate::meta::check_achievements(&mut p, 0), vec!["first_kill".to_string()]);
        db.save_profile(1, &p).unwrap();
        let q = db.load_profile(1).unwrap();
        assert_eq!(q.kills.get("slime"), Some(&2));
        assert_eq!(q.ach, vec!["first_kill".to_string()]);
        assert_eq!(q.coins, 550);
        let _ = std::fs::remove_file(&path);
    }
}

#[cfg(test)]
mod weekly_db_tests {
    use super::*;
    use crate::meta::{record_run, weekly_run, RunInfo, RunStats};
    #[test]
    fn the_daily_chest_survives_a_save_and_load() {
        let path = std::env::temp_dir().join(format!("horde-streak-{}.db", random_token(6)));
        let path = path.to_str().unwrap().to_string();
        let db = Db::open(&path).unwrap();
        let uid = db.create_user("Kuba", "x").unwrap();
        let mut p = db.load_profile(uid).unwrap();
        assert_eq!(p.streak, crate::meta::fresh_streak(), "a new account has no streak");
        crate::meta::streak_claim(&mut p, 20432);
        db.save_profile(uid, &p).unwrap();
        let q = db.load_profile(uid).unwrap();
        assert_eq!((q.streak, q.coins), (crate::meta::Streak { last: 20432, n: 1 }, 10));
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn weekly_goals_and_run_counters_survive_a_save_and_load() {
        let path = std::env::temp_dir().join(format!("horde-weekly-{}.db", random_token(6)));
        let path = path.to_str().unwrap().to_string();
        let db = Db::open(&path).unwrap();
        let uid = db.create_user("Kuba", "x").unwrap();
        let mut p = db.load_profile(uid).unwrap();
        assert_eq!(p.stats, RunStats::default(), "a new account starts with zero counters");
        let kinds = std::collections::BTreeMap::from([("slime".to_string(), 3u32)]);
        let info = RunInfo { cleared: true, dun: "s3", time_sec: 100.0, kills: 3, coins: 500, level: 4, kinds: &kinds, coop: true, evo: 1, endless: 70.0 };
        record_run(&mut p, &info);
        weekly_run(&mut p, &info, 20432);
        db.save_profile(uid, &p).unwrap();
        let q = db.load_profile(uid).unwrap();
        assert_eq!(q.stats, RunStats { runs: 1, coop: 1, evos: 1, endless: 70, ..Default::default() });
        assert_eq!(q.weekly, p.weekly);
        assert!(!q.weekly.prog.is_empty());
        let _ = std::fs::remove_file(&path);
    }
}

#[cfg(test)]
mod skins_db_tests {
    use super::*;
    #[test]
    fn bought_and_worn_skins_survive_a_save_and_load() {
        let path = std::env::temp_dir().join(format!("horde-skins-{}.db", random_token(6)));
        let path = path.to_str().unwrap().to_string();
        let db = Db::open(&path).unwrap();
        let uid = db.create_user("Kuba", "x").unwrap();
        let mut p = db.load_profile(uid).unwrap();
        assert_eq!(p.skins, crate::meta::Skins::default(), "a new account has the default look");
        p.coins = 500;
        assert_eq!(crate::meta::skin_error(&mut p, "buy", "zlaty"), None);
        assert_eq!(crate::meta::skin_error(&mut p, "equip", "zlaty"), None);
        db.save_profile(uid, &p).unwrap();
        let q = db.load_profile(uid).unwrap();
        assert_eq!(q.skins.own, vec!["zlaty".to_string()]);
        assert_eq!(q.skins.sel, "zlaty");
        assert_eq!(q.coins, 100);
        let _ = std::fs::remove_file(&path);
    }
}
