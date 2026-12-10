// The canvas is drawn at CSS pixels by default, so a phone stretches every pixel
// across two or three device pixels and the picture goes soft. The backing store
// is this many times the CSS size, and each camera is zoomed by the same amount
// so a point laid out in CSS pixels still lands on the same place on the screen.
// Two is the cap: three fills nine times as many pixels, and the swamp is already
// a full screen of scenery.

export function pixelRatio() {
  const ratio = window.devicePixelRatio || 1;
  return Math.max(1, Math.min(2, ratio));
}

// The camera shows `cssWidth` by `cssHeight` of the scene, rasterised into the
// larger backing store. `zoom` is any extra zoom the scene already wanted.
export function fitCamera(camera, cssWidth, cssHeight, zoom = 1) {
  const dpr = pixelRatio();
  const pw = Math.round(cssWidth * dpr);
  const ph = Math.round(cssHeight * dpr);
  const z = zoom * dpr;
  camera.setViewport(0, 0, pw, ph);
  camera.setZoom(z);
  // A camera that is not following something looks at world (0, 0). The viewport
  // is the backing-store size and the zoom shrinks the world it shows, so the
  // scroll has to move the view back to the origin or the picture sits in a corner.
  if (!camera._follow) {
    camera.scrollX = (pw / 2) * (1 / z - 1);
    camera.scrollY = (ph / 2) * (1 / z - 1);
  }
}

// Phaser sizes the canvas to the CSS box. After it does, the backing store is
// raised and the display size is put back, and the scale manager is told the
// backing store is larger so a tap is multiplied into that space. The cameras
// divide by the same amount, so the tap still meets the button it was aimed at.
export function installBackingStore(game) {
  const apply = () => {
    const canvas = game.canvas;
    const scale = game.scale;
    if (!canvas || !scale) return;
    const dpr = pixelRatio();
    const cssW = scale.gameSize.width;
    const cssH = scale.gameSize.height;
    if (!cssW || !cssH) return;
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    scale.baseSize.setSize(pw, ph);
    scale.updateBounds();
  };

  game.scale.on('resize', apply);
  if (game.isBooted) apply();
  else game.events.once('ready', apply);
}
