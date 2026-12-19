// Class select scene (IMPROVEMENT-LIST C2, slice 3): the selected hero walks in next to the campfire and idles.
// The idle is 2 sprite frames (heroSprite frame 0 / 1) swapped every 500 ms; the walk-in is CSS (.cscene .cstep).
// Off (still) under reduced motion and gfx low: the hero stands on frame 0, the flame is drawn once (camp.js frozen).
// idleFrame is pure (tested in node); startClassScene is the DOM part and stops when the screen goes away.
import { startCamp } from './camp.js';

export const IDLE_MS = 500;
export const idleFrame = (t = 0) => Math.floor(t / IDLE_MS) % 2;

// root: the create screen; sprite(frame) returns the hero's frame canvas, same size as the on-screen canvas
export function startClassScene(root, sprite, now = () => Date.now()) {
  const scene = root?.querySelector?.('.cscene');
  const cv = scene?.querySelector?.('canvas.hero');
  if (!cv) return false;
  const frozen = scene.classList.contains('still');
  startCamp(root, undefined, frozen);
  if (frozen) return false;
  let last = -1;
  const tick = () => {
    if (!cv.isConnected) return;                              // the screen is gone: stop
    const f = idleFrame(now());
    if (f !== last && cv.width) {
      last = f;
      const x = cv.getContext('2d');
      x.clearRect(0, 0, cv.width, cv.height);
      x.drawImage(sprite(f), 0, 0);
    }
    setTimeout(tick, 100);
  };
  setTimeout(tick, 100);
  return true;
}
