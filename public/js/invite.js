// Invite links. Current form: <page>?room=CODE. Older links used <page>#/room/CODE; both still open the room.
// Returns the upper-case room code, or '' when the text holds no valid code.
export function inviteCode(text) {
  let u;
  try { u = new URL(text, 'http://invite.local/'); } catch { return ''; }
  const code = u.searchParams.get('room') || (u.hash.match(/^#\/room\/([A-Za-z0-9]+)/) || [])[1] || '';
  return /^[A-Za-z0-9]{3,12}$/.test(code) ? code.toUpperCase() : '';
}

// The link the lobby copies: the same page with ?room=CODE.
export const inviteLink = (page, code) => `${page}?room=${encodeURIComponent(code)}`;
