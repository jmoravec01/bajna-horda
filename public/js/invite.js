// Invite links. Current form: <page>?room=CODE. Older links used <page>#/room/CODE; both still open the room.
// Spectator links: <page>?spectate=CODE watch a running co-op room, read-only (see spectateCode).
const validCode = (c) => (/^[A-Za-z0-9]{3,12}$/.test(c) ? c.toUpperCase() : '');

// Returns the upper-case room code, or '' when the text holds no valid code.
export function inviteCode(text) {
  let u;
  try { u = new URL(text, 'http://invite.local/'); } catch { return ''; }
  return validCode(u.searchParams.get('room') || (u.hash.match(/^#\/room\/([A-Za-z0-9]+)/) || [])[1] || '');
}

// The upper-case code of a spectator link (?spectate=CODE), or ''. A join link gives '' here, and a spectator link gives '' to inviteCode.
export function spectateCode(text) {
  let u;
  try { u = new URL(text, 'http://invite.local/'); } catch { return ''; }
  return validCode(u.searchParams.get('spectate') || '');
}

// Quick match: the code of the room to join from the public list (GET /api/rooms rows), or '' when every room is full.
// Fullest non-full room first (fills lobbies up), ties by code. Rows without a usable count are skipped.
export function quickPick(rooms) {
  const open = (Array.isArray(rooms) ? rooms : []).filter((r) => r && validCode(String(r.code || '')) && Number(r.players) < Number(r.max));
  open.sort((a, b) => (Number(b.players) - Number(a.players)) || String(a.code).localeCompare(String(b.code)));
  return open.length ? validCode(String(open[0].code)) : '';
}

// The link the lobby copies: the same page with ?room=CODE.
export const inviteLink = (page, code) => `${page}?room=${encodeURIComponent(code)}`;

// The link the host copies while the run is active: the same page with ?spectate=CODE.
export const spectateLink = (page, code) => `${page}?spectate=${encodeURIComponent(code)}`;
