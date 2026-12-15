// iPhone Safari, including a Home Screen web app, ignores the manifest
// orientation field and does not implement screen.orientation.lock(). The
// manifest still asks for portrait, for clients that honor it. While the
// viewport is sideways, styles/main.css covers the game, and the loop is
// paused here so a run does not keep going underneath. Turning upright
// resumes the same moment.

import { intent } from './intent.js';

export function installPortraitLock(game) {
  const query = window.matchMedia('(orientation: landscape)');
  let held = false;

  // A finger that was down when the phone turned is no longer on a control.
  const release = () => {
    intent.move.x = 0;
    intent.move.y = 0;
    intent.fire = false;
    intent.charge = false;
    intent.hop = false;
    intent.hopCharge = false;
    intent.dive = false;
    if (!game.isBooted) return;
    if (game.scene.isActive('Hud')) game.scene.getScene('Hud').releasePointers();
    // A finger winding a lash on the swamp is not a HUD pointer. Turning the
    // phone takes it away, and the lash must not go out afterwards.
    if (game.scene.isActive('Swamp')) {
      const swamp = game.scene.getScene('Swamp');
      swamp.aimId = null;
      swamp.aimHeld = false;
    }
  };

  const sync = () => {
    if (query.matches) {
      if (held) return;
      release();
      game.pause();
      held = true;
      return;
    }
    if (!held) return;
    game.resume();
    held = false;
  };

  // Rotation on iOS can report the new orientation a frame late, and some
  // standalone builds fire resize or orientationchange without a media-query
  // change. Checking again on the next frame, and once more shortly after,
  // catches the viewport once it has settled.
  const soon = () => {
    sync();
    window.requestAnimationFrame(sync);
  };

  sync();
  query.addEventListener('change', soon);
  window.addEventListener('resize', soon);
  window.addEventListener('orientationchange', () => {
    soon();
    window.setTimeout(sync, 200);
  });
}
