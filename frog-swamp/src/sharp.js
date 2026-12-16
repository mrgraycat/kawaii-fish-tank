// The screen's own pixels. The page lays the game out in CSS pixels, and the
// screen draws each of them as more than one of its own: the game is drawn at that
// density so its words and its edges are as sharp as the screen, never more than
// twice the pixels, since a 3x screen costs more than it can show at a frame rate
// a phone cannot spare.
export function pixelRatio() {
  return Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
}

// A camera that draws the panel at the screen's own density: its viewport is the
// panel's size in device pixels and its zoom is the density times the zoom it was
// given, so the same world is seen across the same CSS pixels of the panel and
// only the number of pixels it is drawn with changes. A camera that is not
// following a sprite is pulled back to the world's corner: a zoomed camera with
// scroll 0 looks at the middle of its viewport, so the picture would sit in a
// corner unless the scroll is pulled back to world (0, 0). A following camera
// keeps its own scroll, since what it shows is decided by the sprite it follows.
export function fitCamera(camera, cssWidth, cssHeight, zoom = 1) {
  const dpr = pixelRatio();
  const pw = Math.round(cssWidth * dpr);
  const ph = Math.round(cssHeight * dpr);
  const z = zoom * dpr;
  camera.setViewport(0, 0, pw, ph);
  camera.setZoom(z);
  if (!camera._follow) {
    camera.scrollX = (pw / 2) * (1 / z - 1);
    camera.scrollY = (ph / 2) * (1 / z - 1);
  }
}

// The canvas' backing store is the panel's size in device pixels, while the page
// still shows it at the panel's size in CSS pixels, so the density is sharpness
// and never size. The scale manager's base size is raised with it, since that is
// what it multiplies a tap by: a tap at CSS x lands at x * dpr, and the camera's
// zoom divides by the same dpr, so it still hits what was laid out there. The game
// size the scenes read is untouched: they lay out in CSS pixels as they always
// did. The scale manager sizes the canvas back to CSS pixels whenever the panel
// changes size, so the backing store is put back after each of those.
export function installBackingStore(game) {
  const fit = () => {
    const { width: cssW, height: cssH } = game.scale.gameSize;
    if (!cssW || !cssH || !game.canvas) return;
    const dpr = pixelRatio();
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    const canvas = game.canvas;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    // A resize can leave a centering margin from the previous canvas size.
    // The canvas is the panel, so that margin is always cleared.
    canvas.style.marginLeft = '0px';
    canvas.style.marginTop = '0px';
    game.scale.baseSize.setSize(w, h);
    game.scale.updateBounds();
    // Refresh measures the canvas before this puts it back, so the scale it
    // stored is the new game size over the previous canvas. A tap would then
    // miss. The picture is laid out in CSS pixels, and the backing store is
    // only sharper, so a tap at CSS x has to land at x.
    const bounds = game.scale.canvasBounds;
    if (bounds.width && bounds.height) {
      game.scale.displayScale.set(cssW / bounds.width, cssH / bounds.height);
    }
  };
  // The scale manager sizes the canvas back to CSS pixels before this listener
  // runs, and the scenes have already fitted their cameras to the previous
  // backing store. Fit the canvas first, then lay the cameras out again so the
  // scroll and the viewport match the store that will actually be drawn.
  const relayout = () => {
    const { width, height } = game.scale.gameSize;
    if (!width || !height) return;
    for (const scene of game.scene.getScenes(true)) {
      if (typeof scene.layout === 'function') scene.layout(game.scale.gameSize);
    }
  };
  const apply = () => {
    const { width, height } = game.scale.gameSize;
    if (!width || !height) return;
    fit();
    // Phaser finishes the resize, and can put a camera's scroll back, after the
    // listeners return. Laying out now and again on the next frame catches that.
    relayout();
    window.requestAnimationFrame(relayout);
  };
  game.scale.on('resize', apply);
  if (game.isBooted) apply();
  else game.events.once('ready', apply);
}
