// Invite links: ?room=CODE (current) and #/room/CODE (older) open the same room; anything else is no code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { inviteCode, inviteLink } = await import('../public/js/invite.js');

const page = 'https://jmoravec01.github.io/bajna-horda/';

test('the query form gives the upper-case code', () => {
  assert.equal(inviteCode(page + '?room=abc'), 'ABC');
  assert.equal(inviteCode(page + '?room=Ab12&lang=en'), 'AB12');
  assert.equal(inviteCode('http://127.0.0.1:8080/?room=XYZ#/home'), 'XYZ');
});

test('the old hash form still works', () => {
  assert.equal(inviteCode(page + '#/room/QWE'), 'QWE');
  assert.equal(inviteCode(page + '#/room/qwe'), 'QWE');
});

test('no code, a short code or junk gives an empty string', () => {
  assert.equal(inviteCode(page), '');
  assert.equal(inviteCode(page + '?room=ab'), '');
  assert.equal(inviteCode(page + '?room=' + 'a'.repeat(13)), '');
  assert.equal(inviteCode(page + '?room=<script>'), '');
  assert.equal(inviteCode(page + '?room=A%20B'), '');
  assert.equal(inviteCode(page + '#/room/'), '');
  assert.equal(inviteCode('not a url ??'), '');
});

test('a pasted bare code is not a link', () => {
  assert.equal(inviteCode('ABC'), '');
});

test('the lobby link round-trips through the parser', () => {
  const link = inviteLink(page, 'KLM');
  assert.equal(link, page + '?room=KLM');
  assert.equal(inviteCode(link), 'KLM');
});
