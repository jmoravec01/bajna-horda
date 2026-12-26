// Map-card modifiers (pure, no DOM): a dungeon's mechanic (data `mech`), if it has one.
// Shown as icon + label chips on the dungeon card; labels are i18n keys mod_<id>.
export const MOD_ICON = {
  peat: '💧', piles: '💀', gust: '💨', gates: '🌀', mud: '🟤', bell: '🔔', shards: '💎',
  fog: '🌫', lava: '🔥', thorns: '🌵', night: '🌙', tide: '🌊', mark: '🎯', quad: '✚',
  echo: '🔁', flood: '💦', storm: '⚡', gravity: '🧲', chain: '🔗', geyser: '🌋', thicket: '🌿', spoke: '☀', quake: '⛰',
};
export function dunModifiers(d) {
  return d.mech ? [d.mech] : [];
}
export const modIcon = (id) => MOD_ICON[id] ?? '✦';
