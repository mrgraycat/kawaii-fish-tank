// The panel fills the visible viewport, in a browser tab or a Home Screen app.
// iOS Safari's toolbars change the visual viewport without a reliable window
// resize, and a rotation reports the new size late, so the stage is pinned to
// visualViewport and measured again as that viewport settles. Turning the
// phone releases a finger that was down. It does not pause the game.

import { intent } from './intent.js';

export function installScreenFit(game) {
  const stage = document.getElementById('stage');
  const query = window.matchMedia('(orientation: landscape)');
  let landscape = query.matches;
  let timers = [];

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

  const turned = () => {
    const now = query.matches;
    if (now === landscape) return;
    landscape = now;
    release();
  };

  const px = (name) => {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : 0;
  };

  // Pin #stage to the visible viewport, inside the notch. A fixed box with an
  // explicit size does not grow when the canvas still has the previous size,
  // which is what left the game as a strip after Safari rotated.
  const pin = () => {
    if (!stage) return null;
    const vv = window.visualViewport;
    const width = Math.round(vv ? vv.width : window.innerWidth);
    const height = Math.round(vv ? vv.height : window.innerHeight);
    if (width < 50 || height < 50) return null;
    const pad = getComputedStyle(document.body);
    const leftInset = Math.max(parseFloat(pad.paddingLeft) || 0, px('--sal'));
    const topInset = Math.max(parseFloat(pad.paddingTop) || 0, px('--sat'));
    const rightInset = Math.max(parseFloat(pad.paddingRight) || 0, px('--sar'));
    const bottomInset = Math.max(parseFloat(pad.paddingBottom) || 0, px('--sab'));
    const ox = vv ? vv.offsetLeft : 0;
    const oy = vv ? vv.offsetTop : 0;
    const w = Math.max(1, Math.round(width - leftInset - rightInset));
    const h = Math.max(1, Math.round(height - topInset - bottomInset));
    stage.style.position = 'fixed';
    stage.style.left = `${Math.round(ox + leftInset)}px`;
    stage.style.top = `${Math.round(oy + topInset)}px`;
    stage.style.right = 'auto';
    stage.style.bottom = 'auto';
    stage.style.width = `${w}px`;
    stage.style.height = `${h}px`;
    return { w, h };
  };

  const refit = () => {
    const box = pin();
    if (!box || !game.isBooted || !game.scale || !game.canvas) return;
    const canvas = game.canvas;
    canvas.style.marginLeft = '0px';
    canvas.style.marginTop = '0px';
    const sized =
      game.scale.gameSize.width !== box.w || game.scale.gameSize.height !== box.h;
    // Measure before refresh. Refreshing first would apply the previous size
    // and only record the new one.
    if (sized) {
      game.scale.getParentBounds();
      game.scale.refresh();
      return;
    }
    // The toolbars moved the panel without changing its size. Input follows
    // the canvas; the picture does not need to be laid out again.
    game.scale.updateBounds();
  };

  const clearTimers = () => {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  };

  // Safari applies the rotated viewport over the next second, and a Home
  // Screen app may not fire window resize at all. Measuring on the frames
  // after the turn, and again on a short schedule, catches the settled size.
  const settle = () => {
    turned();
    refit();
    clearTimers();
    let frames = 0;
    const frame = () => {
      refit();
      frames += 1;
      if (frames < 8) window.requestAnimationFrame(frame);
    };
    window.requestAnimationFrame(frame);
    [80, 200, 400, 700, 1200].forEach((ms) => {
      timers.push(window.setTimeout(refit, ms));
    });
  };

  settle();
  query.addEventListener('change', settle);
  window.addEventListener('resize', settle);
  window.addEventListener('orientationchange', settle);
  window.addEventListener('pageshow', refit);
  window.addEventListener('focus', refit);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', refit);
    window.visualViewport.addEventListener('scroll', refit);
  }
  if (!game.isBooted) game.events.once('ready', refit);
}
