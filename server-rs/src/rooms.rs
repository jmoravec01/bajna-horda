// Co-op rooms (port of server/rooms.js). Every account owns one room (its code); friends connect to it over a WebSocket.
use crate::data::{data, dungeon};
use crate::db::Db;
use crate::meta::{add_to_bag, apply_run, auto_sell_drop, boss_drops, check_achievements, chest_items, new_char, power, record_kills, record_relics, record_run, record_seen, valid_name, weekly_run, Char, RunInfo, RunResult};
use crate::sim::{Ev, Sim, SimPlayerIn};
use serde_json::{json, Value};
use std::collections::HashMap;
use rand::Rng;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tokio::sync::mpsc::Sender;

pub enum Out { Text(String), Close(u16), Ping }

struct Member {
    id: u64, tx: Sender<Out>, user_id: Option<i64>, name: String, ch: Option<Char>, room: Option<String>, pid: u32, left: bool,
    msgs: u32, tick: Instant, last_seen: Instant, born: Instant, misses: u8, ip: String, chest: Option<u64>, mark_at: Option<Instant>, emo_at: Option<Instant>, dropped: Option<Instant>, ready: bool,
    spectator: bool,   // a read-only watcher of a running co-op room: not a player (pid 0), input ignored, never host
}
/// The end-of-run chest (20 % after a clear): every player of the run sees it, the first one to open it takes everything.
struct Chest { items: Vec<String>, members: Vec<u64>, by: Option<String>, born: Instant }
const CHEST_SECS: u64 = 120;
const RECONNECT_SECS: u64 = 30;   // a dropped player keeps the slot in a running co-op run this long
const HEARTBEAT_SECS: u64 = 70;   // a socket with no message for this long is dead
const MAX_SPECTATORS: usize = 8;  // per running co-op room; spectators are not players and do not count toward max_players
struct Room {
    code: String, owner_id: i64, owner_name: String, members: Vec<u64>, running: bool, dun: String, sim: Option<Sim>, evbuf: Vec<Ev>, last: Instant, acc: f64, gen: u64, solo: bool, daily: bool, mutator: String, paused: bool, curses: Vec<String>, start: Value, public: bool,
    spectators: Vec<u64>,
    rec: Option<crate::replay::Recorder>,   // a solo run's input log (server-rs/src/replay.rs); None for co-op rooms
}
#[derive(Default)]
struct State { ip_miss: HashMap<String, (u32, Instant)>, rooms: HashMap<String, Room>, members: HashMap<u64, Member>, by_user: HashMap<i64, u64>, next_id: u64, next_gen: u64, chests: HashMap<u64, Chest>, next_chest: u64, last_open: HashMap<u64, Instant> }

#[derive(Clone)]
pub struct Hub { st: Arc<Mutex<State>>, db: Arc<Db> }

pub struct Who { pub user_id: Option<i64>, pub name: String, pub cls: String, pub char_id: i64, pub ip: String }

impl Hub {
    pub fn new(db: Arc<Db>) -> Hub { Hub { st: Arc::new(Mutex::new(State { next_id: 1, ..Default::default() })), db } }
    fn lock(&self) -> std::sync::MutexGuard<'_, State> { self.st.lock().unwrap_or_else(|e| e.into_inner()) }

    pub fn stats(&self) -> (usize, usize) { let s = self.lock(); (s.rooms.len(), s.rooms.values().map(|r| r.members.len()).sum()) }

    /// The Co-op tab's list: public lobbies only (not running, not solo). Host name, dungeon, players, code; no ids, tokens or addresses.
    pub fn public_rooms(&self) -> Vec<Value> {
        let s = self.lock();
        let mut rooms: Vec<&Room> = s.rooms.values().filter(|r| r.public && !r.running && !r.solo).collect();
        rooms.sort_by(|a, b| a.code.cmp(&b.code));
        rooms.into_iter().map(|r| json!({"code": r.code, "host": r.owner_name, "dun": r.dun, "players": r.members.len(), "max": data().consts.max_players})).collect()
    }

    pub fn connect(&self, tx: Sender<Out>, who: Who) -> u64 {
        let mut s = self.lock();
        let id = s.next_id; s.next_id += 1;
        let mut back: Option<(String, u32)> = None;
        if let Some(uid) = who.user_id {                // a second connection of the same account replaces the first
            if let Some(old) = s.by_user.get(&uid).copied() {
                if let Some(m) = s.members.get(&old) {
                    // a drop inside the grace period, or a half-open old socket of a running run (the phone lost the network, the server has not noticed yet): the new connection takes the slot over
                    // (a spectator has no slot to take over: its old socket is closed like any second connection)
                    let running = m.room.as_ref().and_then(|c| s.rooms.get(c)).is_some_and(|r| r.running);
                    if running && !m.spectator && m.dropped.map_or(true, |d| d.elapsed().as_secs() < RECONNECT_SECS) { back = Some((m.room.clone().unwrap_or_default(), m.pid)); if m.dropped.is_none() { let _ = m.tx.try_send(Out::Close(1000)); } }
                }
                if back.is_some() { s.members.remove(&old); } else {
                if let Some(m) = s.members.get(&old) { send(m, json!({"t": "err", "code": "busy"})); let _ = m.tx.try_send(Out::Close(1000)); }
                self.leave_locked(&mut s, old);
                s.members.remove(&old); }
            }
            s.by_user.insert(uid, id);
        }
        let ch = match who.user_id {
            Some(uid) => (if who.char_id != 0 { self.db.get_char(who.char_id, uid) } else { None }).or_else(|| self.db.load_profile(uid).and_then(|p| p.chars.into_iter().next())),
            None => Some(new_char(0, &who.name, &who.cls)),   // guests join with a fresh level-1 character
        };
        s.members.insert(id, Member { id, tx, user_id: who.user_id, name: who.name, ch, room: None, pid: 0, left: false, msgs: 0, tick: Instant::now(), last_seen: Instant::now(), born: Instant::now(), misses: 0, ip: who.ip, chest: None, mark_at: None, emo_at: None, dropped: None, ready: false, spectator: false });
        if let Some((room, pid)) = back { self.rejoin(&mut s, id, room, pid); }
        id
    }

    pub fn closed(&self, id: u64) {
        let mut s = self.lock();
        self.closed_locked(&mut s, id);
    }

    /// The one cleanup for a socket that is gone: a dropped co-op player keeps its slot, anyone else leaves their room.
    /// Shared by the socket's close and by the heartbeat timeout, which fires when a dead socket never reports a close.
    fn closed_locked(&self, s: &mut State, id: u64) {
        let keep = s.members.get(&id).is_some_and(|m| m.user_id.is_some() && m.pid != 0 && m.room.as_ref().and_then(|c| s.rooms.get(c)).is_some_and(|r| r.running && !r.solo));
        if keep {
            let (code, pid) = { let m = s.members.get_mut(&id).unwrap(); m.dropped = Some(Instant::now()); (m.room.clone().unwrap(), m.pid) };
            if let Some(sim) = s.rooms.get_mut(&code).and_then(|r| r.sim.as_mut()) { sim.set_input(pid, 0.0, 0.0); }
            return;
        }
        self.leave_locked(s, id);
        s.last_open.remove(&id);
        if let Some(m) = s.members.remove(&id) { if let Some(uid) = m.user_id { if s.by_user.get(&uid) == Some(&id) { s.by_user.remove(&uid); } } }
    }
    pub fn touch(&self, id: u64) { if let Some(m) = self.lock().members.get_mut(&id) { m.last_seen = Instant::now(); } }

    pub fn heartbeat(&self) {
        let mut s = self.lock();
        s.chests.retain(|_, c| c.born.elapsed().as_secs() < CHEST_SECS);
        let gone: Vec<u64> = s.members.values().filter(|m| m.dropped.is_some_and(|d| d.elapsed().as_secs() >= RECONNECT_SECS)).map(|m| m.id).collect();
        for id in gone {
            self.leave_locked(&mut s, id); s.last_open.remove(&id);
            if let Some(m) = s.members.remove(&id) { if let Some(uid) = m.user_id { if s.by_user.get(&uid) == Some(&id) { s.by_user.remove(&uid); } } }
        }
        // a socket silent for HEARTBEAT_SECS (or a lobby-less socket that never joined) is dead: close it and run the normal cleanup,
        // because a half-open socket never ends the reader loop, so closed() would never be called for it
        let stale: Vec<u64> = s.members.values().filter(|m| m.dropped.is_none()).filter(|m| {
            let waits_for_chest = m.chest.is_some_and(|c| s.chests.contains_key(&c));
            m.last_seen.elapsed().as_secs() > HEARTBEAT_SECS || (m.room.is_none() && m.born.elapsed().as_secs() > 45 && !waits_for_chest)
        }).map(|m| m.id).collect();
        for id in stale {
            if let Some(m) = s.members.get(&id) { let _ = m.tx.try_send(Out::Close(1001)); }
            self.closed_locked(&mut s, id);
        }
        for m in s.members.values().filter(|m| m.dropped.is_none()) { let _ = m.tx.try_send(Out::Ping); }
    }

    pub fn handle(&self, id: u64, text: &str) {
        let mut s = self.lock();
        {
            let Some(m) = s.members.get_mut(&id) else { return };
            if m.tick.elapsed().as_millis() > 1000 { m.tick = Instant::now(); m.msgs = 0; }
            m.msgs += 1;
            if m.msgs > 90 { let _ = m.tx.try_send(Out::Close(1008)); return; }
        }
        let Ok(d) = serde_json::from_str::<Value>(text) else { return };
        let Some(t) = d.get("t").and_then(|v| v.as_str()) else { return };
        let num = |k: &str| d.get(k).map(crate::js_number).unwrap_or(f64::NAN);
        let room_code = s.members.get(&id).and_then(|m| m.room.clone());
        // a spectator only watches: ping, and leave, do anything; every other message is ignored
        if s.members.get(&id).is_some_and(|m| m.spectator) && !matches!(t, "ping" | "leave") { return; }
        match t {
            "ping" => { let n = num("n"); let n = if n.is_finite() && n != 0.0 { n } else { 0.0 }; if let Some(m) = s.members.get(&id) { send(m, json!({"t": "pong", "n": n})); } }
            "mark" | "say" => {  // cosmetic: mark = ping wheel (0 go, 1 help, 2 boss, 3 shrine, 4 merchant), say = quick phrase (0..5); shared limit of one per 2 s per player
                let (Some(code), Some(m)) = (room_code, s.members.get(&id)) else { return };
                let k = num("k"); let kinds = if t == "say" { 6.0 } else { 5.0 }; if !(k.is_finite() && (0.0..kinds).contains(&k)) { return; }
                if m.left || m.pid == 0 || m.mark_at.is_some_and(|t| t.elapsed().as_millis() < 2000) { return; }
                let Some(room) = s.rooms.get(&code) else { return };
                let Some(p) = room.sim.as_ref().and_then(|sim| sim.players.get(m.pid as usize - 1)) else { return };
                let msg = json!({"t": t, "pid": m.pid, "k": k.trunc() as i64, "x": p.x, "y": p.y});
                for mid in &room.members { if let Some(o) = s.members.get(mid) { send(o, msg.clone()); } }
                s.members.get_mut(&id).unwrap().mark_at = Some(Instant::now());
            }
            "emo" => {  // cosmetic emote: k is 0..3 (whole number), one per second per player; no effect on the sim
                let Some(m) = s.members.get(&id) else { return };
                let Some(k) = d.get("k").and_then(|v| v.as_f64()) else { return };
                if !(k.fract() == 0.0 && (0.0..4.0).contains(&k)) { return; }
                if m.left || m.pid == 0 || m.emo_at.is_some_and(|t| t.elapsed().as_millis() < 1000) { return; }
                let (Some(code), pid) = (room_code, m.pid) else { return };
                let Some(room) = s.rooms.get(&code) else { return };
                let msg = json!({"t": "emo", "pid": pid, "k": k as i64});
                for mid in &room.members { if let Some(o) = s.members.get(mid) { send(o, msg.clone()); } }
                s.members.get_mut(&id).unwrap().emo_at = Some(Instant::now());
            }
            "open" => self.open(&mut s, id),
            "solo" => { let dun = d.get("dun").and_then(|v| v.as_str()).unwrap_or("").to_string(); let curses = crate::meta::clean_curses(d.get("curses")); let daily = d.get("daily").and_then(|v| v.as_bool()).unwrap_or(false); self.solo(&mut s, id, &dun, curses, daily); }
            "join" => { let code: String = d.get("code").and_then(|v| v.as_str()).unwrap_or("").to_uppercase().chars().take(8).collect(); self.join(&mut s, id, &code); }
            "spectate" => { let code: String = d.get("code").and_then(|v| v.as_str()).unwrap_or("").to_uppercase().chars().take(8).collect(); self.spectate(&mut s, id, &code); }
            "in" => {
                if let (Some(code), Some(m)) = (room_code, s.members.get(&id)) {
                    let (pid, left) = (m.pid, m.left);
                    let (dx, dy) = (num("dx"), num("dy"));
                    if let Some(room) = s.rooms.get_mut(&code) { if let Some(sim) = room.sim.as_mut() { if pid != 0 && !left { sim.set_input(pid, dx, dy); if let Some(rec) = room.rec.as_mut() { rec.dir(sim.tick, dx, dy); } } } }
                }
            }
            "pick" => {
                if let (Some(code), Some(m)) = (room_code, s.members.get(&id)) {
                    let (pid, left) = (m.pid, m.left);
                    let i = num("i"); let i = if i.is_finite() { i.trunc() as i64 } else { 0 };
                    if let Some(room) = s.rooms.get_mut(&code) { if let Some(sim) = room.sim.as_mut() { if pid != 0 && !left && sim.choose(pid, i) { if let Some(rec) = room.rec.as_mut() { rec.act(sim.tick, "choose", i); } } } }
                }
            }
            "reroll" | "banish" => {
                if let (Some(code), Some(m)) = (room_code, s.members.get(&id)) {
                    let (pid, left) = (m.pid, m.left);
                    let i = num("i"); let i = if i.is_finite() { i.trunc() as i64 } else { 0 };
                    if let Some(room) = s.rooms.get_mut(&code) { if let Some(sim) = room.sim.as_mut() { if pid != 0 && !left {
                        let ok = if t == "reroll" { sim.reroll(pid) } else { sim.banish(pid, i) };
                        if ok { if let Some(rec) = room.rec.as_mut() { rec.act(sim.tick, t, i); } }
                    } } }
                }
            }
            "pause" => {
                if let Some(code) = room_code { if let Some(room) = s.rooms.get_mut(&code) { if room.solo { room.paused = !room.paused; } } }
            }
            "dun" => {
                let Some(code) = room_code else { return };
                let Some(room) = s.rooms.get(&code) else { return };
                if room.running || !self.is_host(&s, room, id) { return; }
                let want = d.get("dun").and_then(|v| v.as_str()).unwrap_or("");
                let multi: Vec<&str> = data().dungeons.iter().filter(|x| x.mode == "multi").map(|x| x.id.as_str()).collect();
                let unlocked = self.db.load_profile(room.owner_id).map(|p| p.multi).unwrap_or(1);
                if let Some(i) = multi.iter().position(|x| *x == want) { if i < unlocked { let w = want.to_string(); let r = s.rooms.get_mut(&code).unwrap(); if r.dun != w { r.dun = w; let ids = r.members.clone(); for mid in ids { if let Some(m) = s.members.get_mut(&mid) { m.ready = false; } } } self.broadcast(&s, &code); } }
            }
            "char" => {
                let Some(code) = room_code else { return };
                if s.rooms.get(&code).map(|r| r.running).unwrap_or(true) { return; }
                let Some(uid) = s.members.get(&id).and_then(|m| m.user_id) else { return };
                let cid = num("id"); let cid = if cid.is_finite() { cid.trunc() as i64 } else { 0 };
                if let Some(c) = self.db.get_char(cid, uid) { s.members.get_mut(&id).unwrap().ch = Some(c); self.broadcast(&s, &code); }
            }
            "ready" => {      // lobby ready check; informational, the host may start anyway
                let Some(code) = room_code else { return };
                if s.rooms.get(&code).map(|r| r.running || r.solo).unwrap_or(true) { return; }
                let v = d.get("v").and_then(|v| v.as_bool()).unwrap_or(false);
                if let Some(m) = s.members.get_mut(&id) { m.ready = v; }
                self.broadcast(&s, &code);
            }
            "public" => {     // host lists the lobby in the Co-op tab (default private); lobby only
                let Some(code) = room_code else { return };
                let Some(room) = s.rooms.get(&code) else { return };
                if room.running || room.solo || !self.is_host(&s, room, id) { return; }
                let v = d.get("v").and_then(|v| v.as_bool()).unwrap_or(false);
                s.rooms.get_mut(&code).unwrap().public = v;
                self.broadcast(&s, &code);
            }
            "kick" => {       // host removes a member from the lobby
                let Some(code) = room_code else { return };
                let Some(room) = s.rooms.get(&code) else { return };
                if room.running || room.solo || !self.is_host(&s, room, id) { return; }
                let target = num("id"); if !target.is_finite() { return; }
                let target = target.trunc() as u64;
                if target == id || !room.members.contains(&target) { return; }
                if let Some(m) = s.members.get(&target) { send(m, json!({"t": "err", "code": "kicked"})); }
                self.leave_locked(&mut s, target);
            }
            "start" => {
                let Some(code) = room_code else { return };
                let ok = s.rooms.get(&code).map(|r| !r.running && self.is_host(&s, r, id)).unwrap_or(false);
                if ok {
                    let ids = s.rooms.get(&code).map(|r| r.members.clone()).unwrap_or_default();
                    for mid in ids { if let Some(m) = s.members.get_mut(&mid) { m.ready = false; } }
                    self.start_run(&mut s, &code);
                }
            }
            "loot" => self.loot(&mut s, id),
            "leave" => self.leave_locked(&mut s, id),
            _ => {}
        }
    }

    fn host_id(&self, s: &State, room: &Room) -> Option<u64> {
        room.members.iter().copied().find(|m| s.members.get(m).and_then(|x| x.user_id) == Some(room.owner_id)).or_else(|| room.members.first().copied())
    }
    fn is_host(&self, s: &State, room: &Room, id: u64) -> bool { self.host_id(s, room) == Some(id) }

    /// The hero skin a member wears, checked against the known skin list ('' = the default look; guests too).
    /// Never trusts the client: the id comes from the account row the server wrote, and unknown ids fall back.
    fn worn_skin(&self, user_id: Option<i64>) -> String {
        let Some(uid) = user_id else { return String::new() };
        let sel = self.db.load_skin_sel(uid);
        if crate::data::skin(&sel).is_some() { sel } else { String::new() }
    }

    fn room_msg(&self, s: &State, room: &Room, me: u64) -> Value {
        let unlocked = self.db.load_profile(room.owner_id).map(|p| p.multi).unwrap_or(1);
        let members: Vec<Value> = room.members.iter().filter_map(|m| s.members.get(m)).filter_map(|x| x.ch.as_ref().map(|c| {
            let mut j = json!({"id": x.id, "name": x.name, "cls": c.cls, "level": c.level, "power": power(c), "charId": c.id, "ready": x.ready});
            let sk = self.worn_skin(x.user_id); if !sk.is_empty() { j["skin"] = json!(sk); }   // optional: missing = the default look
            j
        })).collect();
        json!({"t": "room", "code": room.code, "hostName": room.owner_name, "hostId": self.host_id(s, room), "you": me, "state": if room.running { "run" } else { "lobby" }, "dun": room.dun, "unlocked": unlocked, "public": room.public, "members": members})
    }
    fn broadcast(&self, s: &State, code: &str) {
        let Some(room) = s.rooms.get(code) else { return };
        for mid in &room.members { if let Some(m) = s.members.get(mid) { send(m, self.room_msg(s, room, m.id)); } }
    }

    // A world is found by three hero faces: 3 letters A..L, one per class. 12^3 = 1728 combinations,
    // so guessing is throttled per socket (5 misses) and per IP (20 misses / 10 min).
    fn open(&self, s: &mut State, id: u64) {
        let (has_room, has_char, user_id, name) = { let m = s.members.get(&id).unwrap(); (m.room.is_some(), m.ch.is_some(), m.user_id, m.name.clone()) };
        if has_room { return; }
        if s.last_open.get(&id).is_some_and(|t| t.elapsed().as_secs() < 3) { if let Some(m) = s.members.get(&id) { send(m, json!({"t": "err", "code": "rate"})); } return; }   // room creation: one per 3 s per socket
        s.last_open.insert(id, Instant::now());
        let err = |s: &State, c: &str| { if let Some(m) = s.members.get(&id) { send(m, json!({"t": "err", "code": c})); } };
        let Some(uid) = user_id else { return err(s, "need_account") };
        if !has_char { return err(s, "need_char"); }
        let mut rng = rand::rng();
        let code = (0..200).map(|_| (0..3).map(|_| (b'A' + (rng.next_u32() % 12) as u8) as char).collect::<String>()).find(|c| !s.rooms.contains_key(c));
        let Some(code) = code else { return err(s, "full_world") };
        s.next_gen += 1; let gen = s.next_gen;
        s.rooms.insert(code.clone(), Room { code: code.clone(), owner_id: uid, owner_name: name, members: vec![id], running: false, dun: "m1".into(), sim: None, evbuf: vec![], last: Instant::now(), acc: 0.0, gen, solo: false, daily: false, mutator: String::new(), paused: false, curses: vec![], start: Value::Null, public: false, spectators: vec![], rec: None });
        s.members.get_mut(&id).unwrap().room = Some(code.clone());
        self.broadcast(s, &code);
    }

    // A single-player run is a private one-player room: the server runs the sim, so coins/xp/progress cannot be faked.
    fn solo(&self, s: &mut State, id: u64, dun: &str, curses: Vec<String>, daily: bool) {
        let (has_room, user_id, char_id, name) = { let m = s.members.get(&id).unwrap(); (m.room.is_some(), m.user_id, m.ch.as_ref().map(|c| c.id).unwrap_or(0), m.name.clone()) };
        if has_room { return; }
        let err = |s: &State, c: &str| { if let Some(m) = s.members.get(&id) { send(m, json!({"t": "err", "code": c})); } };
        let (Some(uid), true) = (user_id, char_id != 0) else { return err(s, "need_account") };
        let Some(d) = crate::data::dungeon(dun) else { return err(s, "bad") };
        let ok = d.mode == "single" && self.db.load_profile(uid).map(|p| crate::meta::unlocked(&p, d)).unwrap_or(false);
        if !ok { return err(s, "bad"); }
        s.next_gen += 1; let gen = s.next_gen;
        let code = format!("~{id}");
        s.rooms.insert(code.clone(), Room { code: code.clone(), owner_id: uid, owner_name: name, members: vec![id], running: false, dun: dun.to_string(), sim: None, evbuf: vec![], last: Instant::now(), acc: 0.0, gen, solo: true, daily, mutator: if daily { crate::meta::weekly_mutator(crate::meta::day_number()).to_string() } else { String::new() }, paused: false, curses, start: Value::Null, public: false, spectators: vec![], rec: None });
        s.members.get_mut(&id).unwrap().room = Some(code.clone());
        self.start_run(s, &code);
    }

    fn join(&self, s: &mut State, id: u64, code: &str) {
        let (has_room, has_char, ip) = { let m = s.members.get(&id).unwrap(); (m.room.is_some(), m.ch.is_some(), m.ip.clone()) };
        if has_room { return; }
        let err = |s: &State, c: &str| { if let Some(m) = s.members.get(&id) { send(m, json!({"t": "err", "code": c})); } };
        if !has_char { return err(s, "need_char"); }
        let blocked = s.ip_miss.get(&ip).map(|(n, t)| *n >= 20 && t.elapsed().as_secs() < 600).unwrap_or(false);
        if blocked || !s.rooms.get(code).map(|r| !r.solo).unwrap_or(false) {
            Self::miss(s, id, ip);
            return err(s, "not_found");
        }
        let room = s.rooms.get(code).unwrap();
        if room.running { return err(s, "in_run"); }
        if room.members.len() >= data().consts.max_players { return err(s, "full"); }
        s.rooms.get_mut(code).unwrap().members.push(id);
        s.members.get_mut(&id).unwrap().room = Some(code.to_string());
        self.broadcast(s, code);
    }

    /// A wrong or refused room code: counted per socket (5 misses close it) and per IP (20 misses / 10 min, see join).
    fn miss(s: &mut State, id: u64, ip: String) {
        if let Some(m) = s.members.get_mut(&id) { m.misses += 1; if m.misses >= 5 { let _ = m.tx.try_send(Out::Close(1008)); } }
        let e = s.ip_miss.entry(ip).or_insert((0, Instant::now()));
        if e.1.elapsed().as_secs() >= 600 { *e = (0, Instant::now()); }
        e.0 += 1;
    }

    /// Watch a running co-op room, read-only. Not a player: no slot, not counted, never host, its input is ignored (see handle).
    /// Refused: an unknown or solo room (not_found), a lobby (not_running), a full watch list (spec_full). The codes share the join throttle.
    fn spectate(&self, s: &mut State, id: u64, code: &str) {
        let (has_room, ip) = { let m = s.members.get(&id).unwrap(); (m.room.is_some(), m.ip.clone()) };
        if has_room { return; }
        let err = |s: &State, c: &str| { if let Some(m) = s.members.get(&id) { send(m, json!({"t": "err", "code": c})); } };
        let blocked = s.ip_miss.get(&ip).map(|(n, t)| *n >= 20 && t.elapsed().as_secs() < 600).unwrap_or(false);
        let state = s.rooms.get(code).filter(|r| !r.solo).map(|r| (r.running, r.spectators.len()));
        let Some((running, watching)) = state.filter(|_| !blocked) else { Self::miss(s, id, ip); return err(s, "not_found") };
        if !running { Self::miss(s, id, ip); return err(s, "not_running") }
        if watching >= MAX_SPECTATORS { return err(s, "spec_full") }
        let State { rooms, members, .. } = s;
        let room = rooms.get_mut(code).unwrap();
        room.spectators.push(id);
        let m = members.get_mut(&id).unwrap();
        m.room = Some(code.to_string()); m.spectator = true;
        // the run so far: the same start message a rejoining player gets, with you = 0 (no player slot) and spectate = true
        let mut start = room.start.clone();
        if let Some(o) = start.as_object_mut() { o.insert("you".into(), json!(0)); o.insert("spectate".into(), json!(true)); o.insert("mutator".into(), json!(room.mutator)); }
        send(m, start);
    }

    /// The watch is over (the run ended, or the room is gone): tell each spectator why and free it.
    fn drop_spectators(s: &mut State, ids: &[u64], reason: &str) {
        for id in ids { if let Some(m) = s.members.get_mut(id) { m.room = None; m.spectator = false; send(m, json!({"t": "err", "code": reason})); } }
    }

    /// A dropped player is back: the new connection takes the old slot and gets the run's start message again.
    fn rejoin(&self, s: &mut State, id: u64, code: String, pid: u32) {
        let Some(room) = s.rooms.get_mut(&code) else { return };
        // the old member entry was removed in connect, so its id is the one no longer in s.members
        let stale = room.members.iter().position(|m| !s.members.contains_key(m) && *m != id);
        let Some(old) = stale else { return };
        room.members[old] = id;
        let mut start = room.start.clone();
        if let Some(o) = start.as_object_mut() { o.insert("you".into(), json!(pid)); }
        let m = s.members.get_mut(&id).unwrap(); m.room = Some(code); m.pid = pid; m.left = false;
        send(m, start);
    }

    fn leave_locked(&self, s: &mut State, id: u64) {
        let Some(code) = s.members.get(&id).and_then(|m| m.room.clone()) else { return };
        if s.members.get(&id).is_some_and(|m| m.spectator) {      // a spectator stops watching: no slot, nothing in the run changes
            if let Some(m) = s.members.get_mut(&id) { m.spectator = false; m.room = None; }
            if let Some(room) = s.rooms.get_mut(&code) { room.spectators.retain(|x| *x != id); }
            return;
        }
        let pid = { let m = s.members.get_mut(&id).unwrap(); m.room = None; m.left = true; m.ready = false; m.pid };
        if s.rooms.get(&code).map(|r| r.solo).unwrap_or(false) {   // quitting or dropping pays out what was earned so far
            if let Some(sim) = s.rooms.get_mut(&code).and_then(|r| r.sim.as_mut()) { if sim.over.is_none() { sim.finish_now(); self.end_run(s, &code); } }
            s.rooms.remove(&code); return;
        }
        let Some(room) = s.rooms.get_mut(&code) else { return };
        room.members.retain(|m| *m != id);
        if let (Some(sim), true) = (room.sim.as_mut(), pid != 0) { sim.kill_player(pid); }
        if room.members.is_empty() { let watchers = std::mem::take(&mut room.spectators); s.rooms.remove(&code); Self::drop_spectators(s, &watchers, "gone"); return; }
        if !room.running { self.broadcast(s, &code); }
    }

    fn start_run(&self, s: &mut State, code: &str) {
        let members: Vec<u64> = s.rooms[code].members.clone();
        let players: Vec<SimPlayerIn> = members.iter().map(|m| { let c = s.members[m].ch.as_ref().unwrap(); let talents = s.members[m].user_id.map(|u| self.db.load_talents(u)).unwrap_or_default(); let companion = s.members[m].user_id.map(|u| self.db.load_companion(u)).unwrap_or_default(); SimPlayerIn { name: c.name.clone(), cls: c.cls.clone(), level: c.level, equip: c.equip.clone(), arms: c.arms.clone(), held: c.held.clone(), talents, companion } }).collect();
        let dun = s.rooms[code].dun.clone();
        let seed: u32 = if s.rooms[code].daily { crate::meta::daily_seed(&dun, crate::meta::day_number()) } else { rand::random::<u32>() >> 1 };
        let mods = crate::meta::run_mods(&s.rooms[code].curses, &s.rooms[code].mutator);
        let rec = if s.rooms[code].solo {   // the log of a solo run: hero, mods, seed; the events are added as they come
            let m0 = members[0];
            let custom = !s.rooms[code].curses.is_empty() || !s.rooms[code].mutator.is_empty();
            let (id, xp, user) = { let c = s.members[&m0].ch.as_ref().unwrap(); (c.id, c.xp, s.members[&m0].user_id) };
            let p = &players[0];
            Some(crate::replay::Recorder::new(seed, &dun, crate::replay::hero_json(id, xp, p), crate::replay::mods_json(&mods, custom), self.worn_skin(user), p.companion.clone()))
        } else { None };
        let sim = Sim::new(seed, &dun, players, mods);
        let list: Vec<Value> = members.iter().enumerate().map(|(i, m)| { let c = s.members[m].ch.as_ref().unwrap(); let (w, plus) = crate::meta::arm_of(c); let mut j = json!({"id": i + 1, "name": c.name, "cls": c.cls, "arm": w.id, "plus": plus}); let sk = self.worn_skin(s.members[m].user_id); if !sk.is_empty() { j["skin"] = json!(sk); } j }).collect();
        for (i, m) in members.iter().enumerate() {
            let mm = s.members.get_mut(m).unwrap(); mm.pid = i as u32 + 1; mm.left = false;
            send(mm, json!({"t": "start", "dun": dun, "you": i + 1, "players": list, "mutator": s.rooms[code].mutator}));
        }
        let room = s.rooms.get_mut(code).unwrap();
        room.start = json!({"t": "start", "dun": dun, "players": list});
        room.sim = Some(sim); room.rec = rec; room.running = true; room.evbuf.clear(); room.acc = 0.0; room.last = Instant::now();
        let gen = room.gen;
        let hub = self.clone(); let code = code.to_string();
        tokio::spawn(async move {
            let mut iv = tokio::time::interval(std::time::Duration::from_millis(25));
            loop { iv.tick().await; if !hub.tick(&code, gen) { break; } }
        });
    }

    /// One scheduler tick of a room; false when the loop should stop.
    fn tick(&self, code: &str, gen: u64) -> bool {
        let mut s = self.lock();
        let dt = data().consts.dt;
        let Some(room) = s.rooms.get_mut(code) else { return false };
        if room.gen != gen || !room.running { return false; }
        let Some(sim) = room.sim.as_mut() else { return false };
        let now = Instant::now();
        room.acc += now.duration_since(room.last).as_secs_f64() * 1000.0; room.last = now;
        let mut snaps: Vec<(u32, Value)> = vec![];
        let mut n = 0;
        // everyone still playing is choosing an upgrade (a solo run: you): the world holds still until the pick
        let all_choosing = |sim: &crate::sim::Sim| { let mut a = sim.players.iter().filter(|p| !p.gone && !p.dead).peekable(); a.peek().is_some() && a.all(|p| !p.pending.is_empty()) };
        let mut held = false;
        while room.acc >= dt * 1000.0 && n < 4 && sim.over.is_none() {
            if room.solo && room.paused { room.acc = 0.0; held = true; break; }
            if all_choosing(sim) { room.acc = 0.0; held = true; break; }
            room.acc -= dt * 1000.0; n += 1;
            sim.step();
            if room.evbuf.len() < 400 { room.evbuf.extend(sim.events().iter().cloned()); }
            if sim.tick % 2 == 0 || sim.over.is_some() {
                for pid in 1..=sim.players.len() as u32 { snaps.push((pid, sim.snapshot(pid, Some(&room.evbuf)))); }
                if !room.spectators.is_empty() { snaps.push((0, sim.snapshot(1, Some(&room.evbuf)))); }   // watchers see what player 1 sees (pid 0 = the watch list)
                room.evbuf.clear();
            }
        }
        if held && snaps.is_empty() {                 // the choice cards must reach the client even when the last step was an odd tick
            for pid in 1..=sim.players.len() as u32 { snaps.push((pid, sim.snapshot(pid, Some(&room.evbuf)))); }
            if !room.spectators.is_empty() { snaps.push((0, sim.snapshot(1, Some(&room.evbuf)))); }
            room.evbuf.clear();
        }
        if room.acc > 500.0 { room.acc = 0.0; }
        let over = sim.over.is_some();
        let members = room.members.clone();
        let watchers = room.spectators.clone();
        for (pid, snap) in snaps {
            if pid == 0 { for mid in &watchers { if let Some(m) = s.members.get(mid) { send(m, json!({"t": "s", "s": snap})); } } continue; }
            for mid in &members { if let Some(m) = s.members.get(mid) { if m.pid == pid { send(m, json!({"t": "s", "s": snap})); } } }
        }
        if over { self.end_run(&mut s, code); return false; }
        true
    }

    fn end_run(&self, s: &mut State, code: &str) {
        let (sim, dun, members, curses, daily, mutator) = { let r = s.rooms.get_mut(code).unwrap(); (r.sim.take().unwrap(), r.dun.clone(), r.members.clone(), r.curses.clone(), r.daily, r.mutator.clone()) };
        let replay = s.rooms.get_mut(code).and_then(|r| r.rec.take()).map(|rec| rec.finish(&sim));   // a solo run's log, sent with its result
        let over = sim.over.as_ref().unwrap();
        let d = dungeon(&dun).expect("dungeon");
        let team: Vec<serde_json::Value> = over.players.iter().enumerate().map(|(i, p)| json!({"id": i + 1, "kills": p.kills, "dmg": p.dmg, "taken": p.taken, "revs": p.revs})).collect();   // result table: every player's numbers
        // a cleared run: 20 % chance of a chest with the dungeon's legendary weapon, visible to everyone in the run
        let chest = if over.cleared && rand::random::<f64>() < 0.2 {
            s.next_chest += 1; let cid = s.next_chest;
            let items = chest_items(d);
            s.chests.insert(cid, Chest { items: items.clone(), members: members.clone(), by: None, born: Instant::now() });
            Some((cid, items))
        } else { None };
        let coop = s.rooms.get(code).is_some_and(|r| !r.solo);
        for mid in members {
            let (pid, user_id, ch) = { let m = &s.members[&mid]; (m.pid, m.user_id, m.ch.clone()) };
            let r = over.players.get((pid as usize).wrapping_sub(1));
            let (mut reward, mut level_up, mut level, mut drops) = (json!({}), 0i64, ch.as_ref().map(|c| c.level).unwrap_or(1) as i64, Vec::<String>::new());
            let mut ach = Vec::<String>::new();     // achievements this run granted (saved with the profile, shown as toasts)
            if let (Some(uid), Some(c), Some(r)) = (user_id, ch.as_ref(), r) {
                if c.id != 0 {
                    let _w = self.db.write.lock().unwrap_or_else(|e| e.into_inner());
                    if let Some(mut prof) = self.db.load_profile(uid) {
                        let before = prof.chars.iter().find(|q| q.id == c.id).map(|q| q.level as i64).unwrap_or(1);
                        let cleared = over.cleared && r.kills > 0;     // an idle alt does not get the clear
                        if daily && cleared { self.db.daily_record(crate::meta::day_number(), &dun, uid, &s.members[&mid].name, over.time.round() as i64); }
                        if !coop && !daily && cleared { self.db.dungeon_best_record(&dun, uid, &s.members[&mid].name, over.time.round() as i64); }   // the per-dungeon board: solo clears only
                        if let Some(rw) = apply_run(&mut prof, c.id, &RunResult { dungeon_id: &dun, kills: r.kills as f64, coins_picked: r.coins, time_sec: over.time, cleared, reward_mul: r.reward, curses: &curses, mutator: &mutator }) {
                            reward = json!({"xp": rw.xp, "coins": rw.coins});
                            if cleared { drops = boss_drops(d); for w in &drops { if !auto_sell_drop(&mut prof, w) { add_to_bag(&mut prof, w); } } }
                            record_kills(&mut prof, &r.kinds);
                            let char_level = prof.chars.iter().find(|q| q.id == c.id).map(|q| q.level).unwrap_or(1);
                            let info = RunInfo { cleared, dun: &dun, time_sec: over.time.floor(), kills: r.kills as i64, coins: rw.coins, level: char_level, kinds: &r.kinds, coop, evo: r.evo };
                            record_run(&mut prof, &info);
                            record_relics(&mut prof, &r.relics, cleared);
                            record_seen(&mut prof, &r.seen);
                            weekly_run(&mut prof, &info, crate::meta::day_number());
                            ach = check_achievements(&mut prof, r.evo);
                            if self.db.save_profile(uid, &prof).is_ok() {
                                level = prof.chars.iter().find(|q| q.id == c.id).map(|q| q.level as i64).unwrap_or(before);
                                level_up = level - before;
                                if let Some(nc) = self.db.get_char(c.id, uid) { s.members.get_mut(&mid).unwrap().ch = Some(nc); }
                            } else { drops.clear(); ach.clear(); }
                        }
                    }
                }
            }
            let m = s.members.get_mut(&mid).unwrap();
            m.chest = chest.as_ref().map(|c| c.0);
            let mut endm = json!({"t": "end", "over": {"cleared": over.cleared, "time": over.time}, "team": team, "kills": r.map(|x| x.kills).unwrap_or(0), "reward": reward, "levelUp": level_up, "level": level, "carry": r.map(|x| x.reward).unwrap_or(1.0),
                "drops": drops, "chest": chest.as_ref().map(|c| json!({"items": c.1})), "ach": ach});
            if let Some(l) = &replay { endm["replay"] = l.clone(); }   // a solo run: the input log, plays back on the result screen
            send(m, endm);
            m.pid = 0;
        }
        if s.rooms.get(code).map(|r| r.solo).unwrap_or(false) { s.rooms.remove(code); return; }
        let watchers = { let r = s.rooms.get_mut(code).unwrap(); r.running = false; std::mem::take(&mut r.spectators) };
        Self::drop_spectators(s, &watchers, "ended");
        self.broadcast(s, code);
    }

    /// The first player to open the chest takes everything in it; the others only see what it held.
    fn loot(&self, s: &mut State, id: u64) {
        let Some(cid) = s.members.get(&id).and_then(|m| m.chest) else { return };
        let Some(chest) = s.chests.get(&cid) else { return };
        if chest.by.is_some() { return; }
        let Some(uid) = s.members.get(&id).and_then(|m| m.user_id) else {
            if let Some(m) = s.members.get(&id) { send(m, json!({"t": "err", "code": "need_account"})); }
            return;
        };
        let (items, members) = (chest.items.clone(), chest.members.clone());
        let _w = self.db.write.lock().unwrap_or_else(|e| e.into_inner());
        let Some(mut prof) = self.db.load_profile(uid) else { return };
        for w in &items { if !auto_sell_drop(&mut prof, w) { add_to_bag(&mut prof, w); } }
        if self.db.save_profile(uid, &prof).is_err() { return; }
        let by = s.members[&id].name.clone();
        s.chests.get_mut(&cid).unwrap().by = Some(by.clone());
        for mid in members {
            if let Some(m) = s.members.get(&mid) { send(m, json!({"t": "looted", "by": by, "items": items, "mine": mid == id})); }
        }
    }
}

fn send(m: &Member, v: Value) { let _ = m.tx.try_send(Out::Text(v.to_string())); }
pub fn guest_name(nick: &str) -> String { if valid_name(nick) { nick.trim().to_string() } else { "Host".to_string() } }

#[cfg(test)]
mod tests {
    use super::*;

    fn player(hub: &Hub, db: &Db, name: &str) -> (u64, i64, tokio::sync::mpsc::Receiver<Out>) {
        let uid = db.create_user(name, "x").unwrap(); db.insert_char(uid, name, "perun");
        let (tx, rx) = tokio::sync::mpsc::channel(64);
        (hub.connect(tx, Who { user_id: Some(uid), name: name.into(), cls: "perun".into(), char_id: 0, ip: "t".into() }), uid, rx)
    }
    fn texts(rx: &mut tokio::sync::mpsc::Receiver<Out>) -> Vec<Value> { let mut v = vec![]; while let Ok(o) = rx.try_recv() { if let Out::Text(t) = o { v.push(serde_json::from_str(&t).unwrap()); } } v }

    #[test]
    fn the_first_to_open_the_chest_takes_everything_and_the_others_only_see_it() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, ua, mut ra) = player(&hub, &db, "Anna"); let (b, ub, mut rb) = player(&hub, &db, "Bara");
        let items = vec!["club5".to_string(), "axe2".to_string(), "sword2".to_string(), "mace3".to_string()];
        { let mut s = hub.lock();
          s.chests.insert(7, Chest { items: items.clone(), members: vec![a, b], by: None, born: Instant::now() });
          for id in [a, b] { s.members.get_mut(&id).unwrap().chest = Some(7); } }
        hub.handle(b, r#"{"t":"loot"}"#); hub.handle(a, r#"{"t":"loot"}"#); hub.handle(b, r#"{"t":"loot"}"#);
        let (ma, mb) = (texts(&mut ra), texts(&mut rb));
        assert_eq!(ma.len(), 1); assert_eq!(mb.len(), 1);                                   // one answer each, the late clicks do nothing
        assert_eq!((ma[0]["by"].as_str(), ma[0]["mine"].as_bool()), (Some("Bara"), Some(false)));
        assert_eq!((mb[0]["by"].as_str(), mb[0]["mine"].as_bool()), (Some("Bara"), Some(true)));
        assert_eq!(mb[0]["items"].as_array().unwrap().len(), 4);                           // everyone sees what fell
        assert_eq!(db.load_profile(ub).unwrap().bag, items); assert!(db.load_profile(ua).unwrap().bag.is_empty());
    }

    #[test]
    fn a_guest_cannot_take_a_chest() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (tx, mut rx) = tokio::sync::mpsc::channel(8);
        let g = hub.connect(tx, Who { user_id: None, name: "Gast".into(), cls: "perun".into(), char_id: 0, ip: "t".into() });
        { let mut s = hub.lock(); s.chests.insert(1, Chest { items: vec!["club5".into()], members: vec![g], by: None, born: Instant::now() }); s.members.get_mut(&g).unwrap().chest = Some(1); }
        hub.handle(g, r#"{"t":"loot"}"#);
        assert_eq!(texts(&mut rx)[0]["code"], "need_account"); assert!(hub.lock().chests[&1].by.is_none());
    }

    #[tokio::test]
    async fn emotes_are_whitelisted_rate_limited_and_go_to_the_room_only() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna"); let (b, _, mut rb) = player(&hub, &db, "Bara"); let (c, _, mut rc) = player(&hub, &db, "Cyril");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"start"}"#);
        let pid_b = hub.lock().members[&b].pid; assert!(pid_b != 0);
        let _ = texts(&mut ra); let _ = texts(&mut rb); let _ = texts(&mut rc);
        // only ids 0..3: out of range, fractions, strings and a missing id are dropped
        for bad in [r#"{"t":"emo","k":4}"#, r#"{"t":"emo","k":-1}"#, r#"{"t":"emo","k":1.5}"#, r#"{"t":"emo","k":"2"}"#, r#"{"t":"emo"}"#] { hub.handle(b, bad); }
        assert!(texts(&mut ra).is_empty(), "no invalid emote reaches the room");
        // a valid one goes to everyone in the room with the sender's slot; a second within a second is dropped
        hub.handle(b, r#"{"t":"emo","k":2}"#); hub.handle(b, r#"{"t":"emo","k":3}"#);
        let got = texts(&mut ra);
        assert_eq!(got.len(), 1, "one emote per second");
        assert_eq!((got[0]["t"].as_str(), got[0]["pid"].as_u64(), got[0]["k"].as_i64()), (Some("emo"), Some(pid_b as u64), Some(2)));
        assert_eq!(texts(&mut rb).len(), 1);
        // it is cosmetic: the sim is untouched and the others' emote is not blocked by this player's limit
        hub.handle(a, r#"{"t":"emo","k":0}"#);
        assert_eq!(texts(&mut rb).last().unwrap()["pid"].as_u64(), Some(1));
        // after a second the player may speak again
        { hub.lock().members.get_mut(&b).unwrap().emo_at = Some(Instant::now() - std::time::Duration::from_millis(1001)); }
        hub.handle(b, r#"{"t":"emo","k":0}"#);
        assert_eq!(texts(&mut ra).len(), 2);
        // a socket that is not in a run (never joined) cannot emote
        let (d, _, mut rd) = player(&hub, &db, "Dana");
        hub.handle(d, r#"{"t":"emo","k":1}"#);
        assert!(texts(&mut ra).is_empty() && texts(&mut rd).is_empty());
        let _ = c;
    }

    #[tokio::test]
    async fn a_dropped_coop_player_keeps_the_slot_for_30_seconds() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna"); let (b, ub, _rb) = player(&hub, &db, "Bara");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"start"}"#);
        let pid = hub.lock().members[&b].pid; assert!(pid != 0);
        hub.closed(b);                                                    // the socket dies mid-run
        assert!(hub.lock().members.contains_key(&b), "slot is held");
        let (tx, mut rx2) = tokio::sync::mpsc::channel(64);
        let b2 = hub.connect(tx, Who { user_id: Some(ub), name: "Bara".into(), cls: "perun".into(), char_id: 0, ip: "t".into() });
        { let s = hub.lock();
          assert_eq!((s.members[&b2].pid, s.members[&b2].room.clone()), (pid, Some(code.clone())));
          assert_eq!(s.rooms[&code].members.iter().filter(|m| **m == b2).count(), 1);
          assert!(!s.members.contains_key(&b)); }
        let got = texts(&mut rx2); assert_eq!((got[0]["t"].as_str(), got[0]["you"].as_u64()), (Some("start"), Some(pid as u64)));
        // a drop that is never answered frees the slot after the grace period
        hub.closed(b2);
        { let mut s = hub.lock(); s.members.get_mut(&b2).unwrap().dropped = Some(Instant::now() - std::time::Duration::from_secs(31)); }
        hub.heartbeat();
        assert!(!hub.lock().members.contains_key(&b2)); let _ = texts(&mut ra);
    }

    #[tokio::test]
    async fn a_half_open_old_socket_is_taken_over_in_a_running_coop_run() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, ub, _rb) = player(&hub, &db, "Bara");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"start"}"#);
        let pid = hub.lock().members[&b].pid;
        // no closed(b): the server has not noticed the dead socket yet, the new one still gets the slot
        let (tx, mut rx2) = tokio::sync::mpsc::channel(64);
        let b2 = hub.connect(tx, Who { user_id: Some(ub), name: "Bara".into(), cls: "perun".into(), char_id: 0, ip: "t".into() });
        { let s = hub.lock(); assert_eq!(s.members[&b2].pid, pid); assert!(!s.members.contains_key(&b)); assert_eq!(s.rooms[&code].members.iter().filter(|m| **m == b2).count(), 1); }
        assert_eq!(texts(&mut rx2)[0]["t"].as_str(), Some("start"));
    }

    #[test]
    fn public_list_shows_only_public_lobbies_and_no_secrets() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        assert!(hub.public_rooms().is_empty(), "a new room is private");
        hub.handle(b, r#"{"t":"public","v":true}"#); hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(b, r#"{"t":"public","v":true}"#);
        assert!(hub.public_rooms().is_empty(), "only the host may list the room");
        hub.handle(a, r#"{"t":"public","v":true}"#);
        let list = hub.public_rooms();
        assert_eq!(list.len(), 1);
        assert_eq!((list[0]["code"].as_str(), list[0]["host"].as_str(), list[0]["dun"].as_str()), (Some(code.as_str()), Some("Anna"), Some("m1")));
        assert_eq!((list[0]["players"].as_u64(), list[0]["max"].as_u64()), (Some(2), Some(crate::data::data().consts.max_players as u64)));
        let keys: Vec<&str> = list[0].as_object().unwrap().keys().map(|k| k.as_str()).collect();
        let mut keys = keys; keys.sort();
        assert_eq!(keys, vec!["code", "dun", "host", "max", "players"], "no ids, tokens or addresses in the list");
        // a running run is not listed; the lobby comes back when the run ends
        hub.lock().rooms.get_mut(&code).unwrap().running = true;
        assert!(hub.public_rooms().is_empty(), "running rooms are hidden");
        hub.lock().rooms.get_mut(&code).unwrap().running = false;
        assert_eq!(hub.public_rooms().len(), 1);
        // the host can take the room back to private
        hub.handle(a, r#"{"t":"public","v":false}"#);
        assert!(hub.public_rooms().is_empty());
        // the guest leaves: the room stays listed for the host alone, and is gone once empty
        hub.handle(b, r#"{"t":"leave"}"#); hub.handle(a, r#"{"t":"public","v":true}"#);
        assert_eq!(hub.public_rooms().len(), 1);
        hub.handle(a, r#"{"t":"leave"}"#);
        assert!(hub.public_rooms().is_empty(), "an emptied room is gone");
    }

    #[test]
    fn a_silent_socket_is_cleaned_up_like_a_closed_one() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, r#"{"t":"public","v":true}"#);                       // (ignored: not the host)
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"public","v":true}"#);
        let silent = |id: u64| { let mut s = hub.lock(); s.members.get_mut(&id).unwrap().last_seen = Instant::now() - std::time::Duration::from_secs(HEARTBEAT_SECS + 1); };
        // b's socket goes silent: no closed(b) is ever called. The heartbeat must clean it up as a close would.
        silent(b);
        hub.heartbeat();
        { let s = hub.lock(); assert!(!s.members.contains_key(&b), "the silent member is gone"); assert_eq!(s.rooms[&code].members, vec![a]); }
        assert_eq!(hub.stats(), (1, 1));
        // the host goes silent too, in the lobby: the room is removed with its last member, and no ghost stays in the list
        silent(a);
        hub.heartbeat();
        assert!(hub.lock().members.is_empty() && hub.lock().rooms.is_empty(), "no ghost member or room");
        assert_eq!(hub.stats(), (0, 0));
        assert!(hub.public_rooms().is_empty(), "no ghost lobby in the Co-op list");
        // a new account can open a room again once the old one is cleaned up
        let (c, _, _rc) = player(&hub, &db, "Cyril");
        hub.handle(c, r#"{"t":"open"}"#);
        assert!(hub.lock().members[&c].room.is_some());
    }

    #[tokio::test]
    async fn a_silent_coop_player_in_a_run_gets_the_same_reconnect_grace_as_a_close() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, ub, _rb) = player(&hub, &db, "Bara");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"start"}"#);
        let pid = hub.lock().members[&b].pid; assert!(pid != 0);
        { let mut s = hub.lock(); s.members.get_mut(&b).unwrap().last_seen = Instant::now() - std::time::Duration::from_secs(HEARTBEAT_SECS + 1); }
        hub.heartbeat();
        { let s = hub.lock(); assert!(s.members.contains_key(&b) && s.members[&b].dropped.is_some(), "slot is held like a normal drop"); assert_eq!(s.members.get(&b).map(|m| m.pid), Some(pid)); }
        // the phone comes back within the grace period and takes the slot
        let (tx, _rx2) = tokio::sync::mpsc::channel(64);
        let b2 = hub.connect(tx, Who { user_id: Some(ub), name: "Bara".into(), cls: "perun".into(), char_id: 0, ip: "t".into() });
        assert_eq!(hub.lock().members[&b2].pid, pid);
        // a silent player whose grace has run out is removed for good
        hub.closed(b2);
        { let mut s = hub.lock(); s.members.get_mut(&b2).unwrap().dropped = Some(Instant::now() - std::time::Duration::from_secs(RECONNECT_SECS + 1)); }
        hub.heartbeat();
        assert!(!hub.lock().members.contains_key(&b2) && hub.lock().rooms[&code].members == vec![a]);
    }

    #[tokio::test]
    async fn lobby_ready_flag_and_host_kick() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna"); let (b, _, mut rb) = player(&hub, &db, "Bara"); let (c, _, mut rc) = player(&hub, &db, "Cyril");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        for m in [b, c] { hub.handle(m, &format!(r#"{{"t":"join","code":"{code}"}}"#)); }
        hub.handle(b, r#"{"t":"ready","v":true}"#);
        let last = texts(&mut ra).pop().unwrap();
        let ready: Vec<bool> = last["members"].as_array().unwrap().iter().map(|m| m["ready"].as_bool().unwrap()).collect();
        assert_eq!(ready, vec![false, true, false]);
        hub.handle(c, &format!(r#"{{"t":"kick","id":{b}}}"#));            // only the host may kick
        assert_eq!(hub.lock().rooms[&code].members.len(), 3);
        hub.handle(a, &format!(r#"{{"t":"kick","id":{a}}}"#));            // not oneself
        assert_eq!(hub.lock().rooms[&code].members.len(), 3);
        let _ = texts(&mut rb);
        hub.handle(a, &format!(r#"{{"t":"kick","id":{b}}}"#));
        assert_eq!(texts(&mut rb)[0]["code"].as_str(), Some("kicked"));
        { let s = hub.lock(); assert_eq!(s.rooms[&code].members.len(), 2); assert!(s.members[&b].room.is_none()); }
        let last = texts(&mut rc).pop().unwrap(); assert_eq!(last["members"].as_array().unwrap().len(), 2);
        hub.handle(a, r#"{"t":"start"}"#);                                 // starting clears the flags
        assert!(hub.lock().members.values().all(|m| !m.ready));
    }

    /// Protocol: the lobby and the run start carry a member's worn skin only when it is a known skin id.
    #[tokio::test]
    async fn worn_skin_reaches_the_lobby_and_the_run_only_when_known() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, ua, mut ra) = player(&hub, &db, "Anna"); let (b, ub, mut rb) = player(&hub, &db, "Bara");
        let mut pa = db.load_profile(ua).unwrap(); pa.skins.sel = "zlaty".into(); db.save_profile(ua, &pa).unwrap();
        let mut pb = db.load_profile(ub).unwrap(); pb.skins.sel = "nahodny-kod".into(); db.save_profile(ub, &pb).unwrap();   // junk in the row: not a known skin
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        let lobby = texts(&mut ra).pop().unwrap();
        let mem = |name: &str| lobby["members"].as_array().unwrap().iter().find(|m| m["name"] == name).unwrap().clone();
        assert_eq!(mem("Anna")["skin"], "zlaty");
        assert!(mem("Bara").get("skin").is_none(), "an unknown id is dropped, the key is missing");
        hub.handle(a, r#"{"t":"start"}"#);
        let start = texts(&mut rb).into_iter().find(|v| v["t"] == "start").expect("the run starts");
        let pl = start["players"].as_array().unwrap();
        let of = |name: &str| pl.iter().find(|p| p["name"] == name).unwrap().clone();
        assert_eq!(of("Anna")["skin"], "zlaty");
        assert!(of("Bara").get("skin").is_none());
        assert!(of("Anna").get("arm").is_some(), "the old fields are still there");
    }

    /// Anna opens a room, Bara joins, the run starts. Returns the room code.
    fn start_pair(hub: &Hub, a: u64, b: u64) -> String {
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"start"}"#);
        code
    }
    /// The real way through: the last boss falls, the scheduler runs the last 4 s, everybody gets the result and the room is a lobby again, ready for a fresh run.
    #[tokio::test]
    async fn a_won_coop_run_ends_by_itself_and_returns_everybody_to_the_lobby() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let mk = |name: &str| { let uid = db.create_user(name, "x").unwrap(); db.insert_char(uid, name, "perun"); let (tx, rx) = tokio::sync::mpsc::channel(512); (hub.connect(tx, Who { user_id: Some(uid), name: name.into(), cls: "perun".into(), char_id: 0, ip: "t".into() }), uid, rx) };
        let (a, ua, mut ra) = mk("Anna"); let (b, _, mut rb) = mk("Bara");
        let code = start_pair(&hub, a, b);
        let gen = { let mut s = hub.lock(); let r = s.rooms.get_mut(&code).unwrap(); let sim = r.sim.as_mut().unwrap(); for p in sim.players.iter_mut() { p.kills = 5; } sim.win(); r.gen };
        let mut n = 0;
        while hub.lock().rooms[&code].running && n < 200 { hub.lock().rooms.get_mut(&code).unwrap().last = Instant::now() - std::time::Duration::from_millis(60); hub.tick(&code, gen); n += 1; }
        assert!(n > 20, "the run went on for a moment: {n}");
        for rx in [&mut ra, &mut rb] {
            let got = texts(rx); let end = got.iter().position(|m| m["t"] == "end").expect("a result");
            assert_eq!(got[end]["over"]["cleared"], true); assert!(got[end]["over"].get("endless").is_none());
            assert_eq!(got[end + 1..].iter().find(|m| m["t"] == "room").expect("the lobby")["state"], "lobby");
        }
        assert_eq!(db.load_profile(ua).unwrap().multi, 2, "the clear opens the next team map");
        { let s = hub.lock(); assert_eq!(s.rooms[&code].members, vec![a, b]); }
        hub.handle(a, r#"{"t":"dun","dun":"m2"}"#); hub.handle(b, r#"{"t":"ready","v":true}"#); hub.handle(a, r#"{"t":"start"}"#);
        let s = hub.lock(); let r = &s.rooms[&code]; assert!(r.running && r.dun == "m2" && r.sim.as_ref().is_some_and(|q| q.over.is_none() && q.tick < 5 && q.players.iter().all(|p| p.kills == 0)), "a fresh run");
    }
    /// A guest who only watches (no account needed).
    fn spectator(hub: &Hub, ip: &str) -> (u64, tokio::sync::mpsc::Receiver<Out>) {
        let (tx, rx) = tokio::sync::mpsc::channel(256);
        (hub.connect(tx, Who { user_id: None, name: "Watcher".into(), cls: "perun".into(), char_id: 0, ip: ip.into() }), rx)
    }

    #[tokio::test]
    async fn a_spectator_watches_a_running_room_and_gets_the_snapshots_of_player_one() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna"); let (b, _, mut rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        let _ = texts(&mut ra); let _ = texts(&mut rb);
        let (w, mut rw) = spectator(&hub, "w");
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"{code}"}}"#));
        let got = texts(&mut rw);
        assert_eq!((got[0]["t"].as_str(), got[0]["you"].as_u64(), got[0]["spectate"].as_bool()), (Some("start"), Some(0), Some(true)));
        assert_eq!(got[0]["players"].as_array().unwrap().len(), 2, "the run's players are listed");
        // ticks of the real server loop: the watcher gets exactly what player 1 gets
        let gen = hub.lock().rooms[&code].gen;
        let (mut watched, mut seen) = (vec![], vec![]);
        for _ in 0..12 {
            hub.lock().rooms.get_mut(&code).unwrap().last = Instant::now() - std::time::Duration::from_millis(200);
            hub.tick(&code, gen);
            watched.extend(texts(&mut rw).into_iter().filter(|m| m["t"] == "s").map(|m| m["s"].clone()));
            seen.extend(texts(&mut ra).into_iter().filter(|m| m["t"] == "s").map(|m| m["s"].clone()));
            let _ = texts(&mut rb);
        }
        assert!(!seen.is_empty(), "player 1 gets snapshots");
        assert_eq!(watched, seen, "the watcher sees the same snapshots as player 1");
        assert_eq!(hub.lock().members[&w].pid, 0, "a watcher has no player slot");
    }

    #[tokio::test]
    async fn a_spectators_input_and_actions_are_ignored() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna"); let (b, _, mut rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        let (w, mut rw) = spectator(&hub, "w");
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"{code}"}}"#));
        let _ = texts(&mut rw); let _ = texts(&mut ra); let _ = texts(&mut rb);
        for msg in [r#"{"t":"in","dx":1,"dy":0}"#, r#"{"t":"pick","i":0}"#, r#"{"t":"reroll"}"#, r#"{"t":"banish","i":0}"#, r#"{"t":"mark","k":0}"#, r#"{"t":"say","k":0}"#, r#"{"t":"emo","k":0}"#,
                    r#"{"t":"pause"}"#, r#"{"t":"loot"}"#, r#"{"t":"ready","v":true}"#, r#"{"t":"public","v":true}"#, r#"{"t":"dun","dun":"m2"}"#, r#"{"t":"kick","id":1}"#, r#"{"t":"start"}"#,
                    r#"{"t":"open"}"#, r#"{"t":"solo","dun":"s1"}"#, r#"{"t":"join","code":"ZZZ"}"#, r#"{"t":"spectate","code":"ZZZ"}"#, r#"{"t":"char","id":1}"#] {
            hub.handle(w, msg);
        }
        assert!(texts(&mut rw).is_empty(), "no answer, no error: the watcher's messages do nothing");
        assert!(texts(&mut ra).is_empty() && texts(&mut rb).is_empty(), "nothing reaches the players");
        let s = hub.lock();
        assert!(s.rooms[&code].running && !s.rooms[&code].public && s.rooms[&code].dun == "m1", "the run and the lobby settings are untouched");
        assert_eq!(s.rooms[&code].members, vec![a, b]);
        assert_eq!(s.rooms[&code].spectators, vec![w]);
        assert!(s.rooms.contains_key(&code) && s.rooms.len() == 1, "no room was opened or joined");
    }

    #[tokio::test]
    async fn a_spectator_is_not_counted_as_a_player_and_never_hosts() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        let (w1, _rw1) = spectator(&hub, "w"); let (w2, _rw2) = spectator(&hub, "w");
        hub.handle(w1, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); hub.handle(w2, &format!(r#"{{"t":"spectate","code":"{code}"}}"#));
        assert_eq!(hub.stats(), (1, 2), "two players, watchers not counted");
        let s = hub.lock();
        assert_eq!(s.rooms[&code].members, vec![a, b]);
        assert_eq!(s.rooms[&code].spectators, vec![w1, w2]);
        assert_eq!(hub.host_id(&s, &s.rooms[&code]), Some(a), "the host stays the room owner");
    }

    #[tokio::test]
    async fn a_closed_or_silent_spectator_is_cleaned_up_and_the_run_goes_on() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        let (w1, _rw1) = spectator(&hub, "w"); let (w2, _rw2) = spectator(&hub, "w");
        hub.handle(w1, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); hub.handle(w2, &format!(r#"{{"t":"spectate","code":"{code}"}}"#));
        hub.closed(w1);                                                       // the socket closes
        { let s = hub.lock(); assert!(!s.members.contains_key(&w1) && s.rooms[&code].spectators == vec![w2]); }
        { let mut s = hub.lock(); s.members.get_mut(&w2).unwrap().last_seen = Instant::now() - std::time::Duration::from_secs(HEARTBEAT_SECS + 1); }
        hub.heartbeat();                                                      // the socket goes silent
        { let s = hub.lock(); assert!(!s.members.contains_key(&w2) && s.rooms[&code].spectators.is_empty(), "silent watcher removed");
          assert!(s.rooms[&code].running && s.rooms[&code].members == vec![a, b], "the players and the run are untouched"); }
        assert_eq!(hub.stats(), (1, 2));
        // a watcher who leaves on purpose is gone too
        let (w3, _rw3) = spectator(&hub, "w");
        hub.handle(w3, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); hub.handle(w3, r#"{"t":"leave"}"#);
        assert!(hub.lock().rooms[&code].spectators.is_empty() && hub.lock().members[&w3].room.is_none());
    }

    #[tokio::test]
    async fn spectating_is_refused_for_a_lobby_a_solo_run_and_an_unknown_code() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna");
        hub.handle(a, r#"{"t":"open"}"#);
        let lobby = hub.lock().members[&a].room.clone().unwrap();
        let (w, mut rw) = spectator(&hub, "w");
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"{lobby}"}}"#));
        assert_eq!(texts(&mut rw)[0]["code"], "not_running", "a lobby is not watchable");
        hub.handle(w, r#"{"t":"spectate","code":"QQQ"}"#);
        assert_eq!(texts(&mut rw)[0]["code"], "not_found");
        let (c, _, mut rc) = player(&hub, &db, "Cyril");
        hub.handle(c, r#"{"t":"solo","dun":"s1"}"#); let _ = texts(&mut rc);
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"~{c}"}}"#));
        assert_eq!(texts(&mut rw)[0]["code"], "not_found", "a private solo run is not watchable");
        assert!(hub.lock().rooms[&lobby].spectators.is_empty());
        let _ = texts(&mut ra);
    }

    #[tokio::test]
    async fn at_most_eight_spectators_watch_a_room() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        let mut ws = vec![];
        for i in 0..MAX_SPECTATORS + 1 { let (w, rx) = spectator(&hub, &format!("w{i}")); ws.push((w, rx)); }
        for (w, _) in ws.iter().take(MAX_SPECTATORS) { hub.handle(*w, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); }
        assert_eq!(hub.lock().rooms[&code].spectators.len(), MAX_SPECTATORS);
        let (ninth, ref mut r9) = ws[MAX_SPECTATORS];
        hub.handle(ninth, &format!(r#"{{"t":"spectate","code":"{code}"}}"#));
        assert_eq!(texts(r9)[0]["code"], "spec_full");
        assert_eq!(hub.lock().rooms[&code].spectators.len(), MAX_SPECTATORS);
        assert_eq!(hub.stats(), (1, 2));
        // one leaves, the ninth gets in
        hub.closed(ws[0].0);
        hub.handle(ninth, &format!(r#"{{"t":"spectate","code":"{code}"}}"#));
        assert_eq!(hub.lock().rooms[&code].spectators.len(), MAX_SPECTATORS);
    }

    #[tokio::test]
    async fn the_end_of_the_run_and_an_empty_room_tell_the_spectators() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        let (w, mut rw) = spectator(&hub, "w");
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); let _ = texts(&mut rw);
        { let mut s = hub.lock();
          s.rooms.get_mut(&code).unwrap().sim.as_mut().unwrap().over = Some(crate::sim::Over { cleared: true, time: 61.0,
              players: vec![crate::sim::OverPlayer { kills: 7, kinds: Default::default(), evo: 0, coins: 12.0, reward: 1.0, dmg: 0.0, taken: 0.0, revs: 0, relics: vec![], seen: vec![] }] });
          hub.end_run(&mut s, &code); }
        let ended = texts(&mut rw);
        assert_eq!(ended.last().unwrap()["code"], "ended", "the watch ends with the run");
        { let s = hub.lock(); assert!(s.members[&w].room.is_none() && !s.members[&w].spectator && s.rooms[&code].spectators.is_empty()); assert!(!s.rooms[&code].running); }
        // a second run: the watcher joins, then both players leave: the room is gone and so is the watch
        hub.handle(a, r#"{"t":"start"}"#);
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); let _ = texts(&mut rw);
        hub.handle(a, r#"{"t":"leave"}"#); hub.handle(b, r#"{"t":"leave"}"#);
        assert_eq!(texts(&mut rw).last().unwrap()["code"], "gone");
        assert!(!hub.lock().rooms.contains_key(&code));
    }

    #[tokio::test]
    async fn a_spectator_on_a_player_account_does_not_take_over_a_player_slot() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, _ra) = player(&hub, &db, "Anna"); let (b, _, _rb) = player(&hub, &db, "Bara");
        let code = start_pair(&hub, a, b);
        // Dana (an account with no seat in the run) watches, then a second socket of Dana's account connects
        let ud = db.create_user("Dana", "x").unwrap(); db.insert_char(ud, "Dana", "perun");
        let (tx, mut rw) = tokio::sync::mpsc::channel(64);
        let w = hub.connect(tx, Who { user_id: Some(ud), name: "Dana".into(), cls: "perun".into(), char_id: 0, ip: "w".into() });
        hub.handle(w, &format!(r#"{{"t":"spectate","code":"{code}"}}"#)); let _ = texts(&mut rw);
        let (tx3, _rx3) = tokio::sync::mpsc::channel(64);
        let w3 = hub.connect(tx3, Who { user_id: Some(ud), name: "Dana".into(), cls: "perun".into(), char_id: 0, ip: "w".into() });
        let s = hub.lock();
        assert!(!s.members[&w3].spectator && s.members[&w3].room.is_none() && s.members[&w3].pid == 0, "the new socket is not put in the run");
        assert!(!s.members.contains_key(&w), "the old watching socket is closed like any second connection");
        assert_eq!(s.rooms[&code].members, vec![a, b], "the player slot is untouched");
        assert!(s.rooms[&code].spectators.is_empty());
    }

    /// Two clients: join, play 60 s of real server ticks, one leaves. Slow, so `cargo test -- --ignored`.
    #[tokio::test]
    #[ignore]
    async fn two_clients_join_play_60_seconds_and_leave() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (a, _, mut ra) = player(&hub, &db, "Anna"); let (b, _, mut rb) = player(&hub, &db, "Bara");
        hub.handle(a, r#"{"t":"open"}"#);
        let code = hub.lock().members[&a].room.clone().unwrap();
        hub.handle(b, &format!(r#"{{"t":"join","code":"{code}"}}"#));
        hub.handle(a, r#"{"t":"start"}"#);
        let (mut sa, mut sb) = (0, 0);
        for _ in 0..60 {
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
            hub.handle(a, r#"{"t":"in","dx":1,"dy":0}"#); hub.handle(b, r#"{"t":"in","dx":-1,"dy":0}"#);
            sa += texts(&mut ra).iter().filter(|m| m["t"] == "s").count(); sb += texts(&mut rb).iter().filter(|m| m["t"] == "s").count();
        }
        assert!(sa > 600 && sb > 600, "snapshots flow to both: {sa} {sb}");      // 20 Hz nominal, allow for slack
        hub.handle(b, r#"{"t":"leave"}"#);
        assert_eq!(hub.lock().rooms[&code].members, vec![a]);
        hub.handle(a, r#"{"t":"leave"}"#); assert_eq!(hub.stats(), (0, 0));
    }

    /// A logged-in solo run on the server: moves, a reroll and a pick go into the input log, and the result message
    /// (the 'end' sent when the run is quit) carries the log with its hash, ready for the client's replay.
    #[tokio::test]
    async fn a_solo_run_sends_its_input_log_with_the_result() {
        let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
        let (id, _uid, mut rx) = player(&hub, &db, "Replayer");
        hub.handle(id, r#"{"t":"solo","dun":"s1"}"#); let _ = texts(&mut rx);
        let code = format!("~{id}");
        hub.handle(id, r#"{"t":"in","dx":1,"dy":0}"#);
        hub.lock().rooms.get_mut(&code).unwrap().sim.as_mut().unwrap().step();
        hub.lock().rooms.get_mut(&code).unwrap().sim.as_mut().unwrap().step();
        hub.handle(id, r#"{"t":"in","dx":0,"dy":-1}"#);                       // a move change, same tick as the next step
        hub.lock().rooms.get_mut(&code).unwrap().sim.as_mut().unwrap().step();
        { let mut s = hub.lock(); let sim = s.rooms.get_mut(&code).unwrap().sim.as_mut().unwrap();
          sim.players[0].pending = vec![vec![crate::sim::Choice('h', "heal".into(), 0), crate::sim::Choice('h', "heal".into(), 0), crate::sim::Choice('h', "heal".into(), 0)]]; }
        hub.handle(id, r#"{"t":"reroll"}"#);                                  // a reroll of the open card: logged
        hub.handle(id, r#"{"t":"pick","i":1}"#);                              // a pick: logged
        hub.handle(id, r#"{"t":"pick","i":9}"#);                              // no card 9: refused, not logged
        hub.closed(id);                                                        // the socket closes: the run is paid out and ends
        let end = texts(&mut rx).into_iter().find(|m| m["t"] == "end").expect("end message");
        let log = &end["replay"];
        assert_eq!(log["v"], 1);
        assert_eq!(log["dun"], "s1");
        assert_eq!(log["char"]["name"], "Replayer");
        assert_eq!(log["hash"].as_str().map(|h| h.len()), Some(8));
        assert!(log["ticks"].as_u64().unwrap_or(0) >= 3, "the steps are counted");
        let ev = log["ev"].as_array().expect("ev");
        assert_eq!(ev[0], json!([0, "d", 1.0, 0.0]), "the first move, at tick 0");
        assert!(ev.iter().any(|e| e[1] == "d" && e[3] == -1.0), "the move change");
        assert!(ev.iter().any(|e| e[1] == "r"), "the reroll");
        assert_eq!(ev.iter().filter(|e| e[1] == "c").count(), 1, "one pick, the refused one is not in the log");
    }

    /// A real cleared solo run (the same end_run every mode goes through): the tier-1 boss drop is
    /// sold on the spot when the setting is on and waits in the bag when it is off.
    #[tokio::test]
    async fn a_cleared_solo_run_auto_sells_the_common_boss_drop_when_the_setting_is_on() {
        let tier1_sell: Vec<i64> = data().arms.iter().filter(|a| a.tier == 1 && a.legend.is_none()).map(|a| crate::meta::arm_sell(a, 0)).collect();
        for auto_sell in [true, false] {
            let db = Arc::new(Db::open(":memory:").unwrap()); let hub = Hub::new(db.clone());
            let (id, uid, _rx) = player(&hub, &db, "Seller");
            { let mut p = db.load_profile(uid).unwrap(); p.auto_sell_common = auto_sell; db.save_profile(uid, &p).unwrap(); }
            hub.handle(id, r#"{"t":"solo","dun":"s1"}"#);                      // a real private one-player room, the sim runs on the server
            let before = db.load_profile(uid).unwrap();
            let code = format!("~{id}");
            { let mut s = hub.lock();
              let room = s.rooms.get_mut(&code).unwrap();
              room.sim.as_mut().unwrap().over = Some(crate::sim::Over { cleared: true, time: 61.0,     // the last boss is down: the run counts as cleared
                  players: vec![crate::sim::OverPlayer { kills: 7, kinds: Default::default(), evo: 0, coins: 12.0, reward: 1.0, dmg: 0.0, taken: 0.0, revs: 0, relics: vec![], seen: vec![] }] });
              hub.end_run(&mut s, &code);
            }
            let after = db.load_profile(uid).unwrap();
            let rew = crate::meta::run_reward(&RunResult { dungeon_id: "s1", kills: 7.0, coins_picked: 12.0, time_sec: 61.0, cleared: true, reward_mul: 1.0, curses: &[], mutator: "" });
            let granted: i64 = after.ach.iter().filter_map(|id| data().achievements.iter().find(|a| &a.id == id)).map(|a| a.coins).sum();   // a clear can unlock achievements, which pay coins too
            let sold = after.coins - before.coins - rew.coins - granted;     // the drop's share of the payout
            let drop = after.bag.first().cloned();
            if auto_sell {
                assert!(after.bag.is_empty(), "ON: the tier-1 drop was sold, no bag slot");
                assert!(tier1_sell.contains(&sold), "ON: coins += the drop rate, got {sold}");
            } else {
                assert_eq!(after.bag.len(), 1, "OFF: the same drop waits in the bag");
                assert!(crate::meta::is_common_weapon(drop.as_deref().unwrap()), "OFF: the tier-1 drop that ON would sell");
                assert_eq!(sold, 0, "OFF: only the run reward, no sale");
            }
        }
    }
}
