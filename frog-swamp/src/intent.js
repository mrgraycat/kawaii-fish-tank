// What the player asks for. The controls (keyboard and touch) write it, and the
// swamp reads it, so gameplay never looks at a device.

// `charge` is held down to wind the lash back; `fire` is the one-shot let-go.
// `hopCharge` is held down to wind a hop; `hop` is the one-shot let-go.
export const intent = {
  move: { x: 0, y: 0 },
  fire: false,
  charge: false,
  hop: false,
  hopCharge: false,
  dive: false
};

// This Home Screen build always shows the on-screen controls, including when
// the same URL is opened on a desktop.
export function isTouch() {
  return true;
}

// Height kept clear at the bottom of the panel for the on-screen controls.
export const CONTROL_BAND = 190;

// The size of the controls and of the readings the panel asks for: a tablet is
// wide enough for a pad and buttons a thumb can find at arm's length, and a
// phone's are exactly the size they have always been. A phone turned sideways
// is still that phone: the shorter side decides, so the controls do not grow
// to a tablet's just because the screen is wide. Upright, the width decides,
// as it always has. Never smaller than 1, so nothing is shrunk, and never more
// than 1.6, so nothing is grown past a tablet.
export function uiScale(width, height) {
  const basis = typeof height === 'number' && height > 0 && height < width ? height : width;
  return basis >= 600 ? Math.min(1.6, basis / 450) : 1;
}

// True when the panel is wider than it is tall. The controls then float on the
// playfield instead of reserving a band across the bottom.
export function isLandscape(width, height) {
  return typeof height === 'number' && height > 0 && width > height;
}

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

// Where the pad and the buttons sit, and how much of the foot the camera keeps
// clear. Upright, that is the band the phone has always had. Sideways, the
// camera uses the whole panel and the controls sit in the lower corners.
export function controlLayout(width, height) {
  const ui = uiScale(width, height);
  if (!isLandscape(width, height)) {
    const band = Math.round(CONTROL_BAND * ui);
    const edge = ui > 1 ? 24 : 14;
    const btnR = clamp(Math.min(CONTROL_BAND * 0.19, width * 0.085), 20, 34) * ui;
    const gap = Math.max(10 * ui, btnR * 0.5);
    const rightX = width - edge - btnR;
    const diveX = rightX - (btnR * 2 + gap) * 2;
    const joyR = Math.max(24 * ui, Math.min(52 * ui, band * 0.3, (diveX - btnR - 26 * ui) / 2));
    const y = height - band / 2;
    return {
      overlay: false,
      band,
      ui,
      btnR,
      joyR,
      joyX: edge + joyR,
      joyY: y,
      tongueX: rightX,
      hopX: rightX - btnR * 2 - gap,
      diveX,
      tongueY: y,
      hopY: y,
      diveY: y
    };
  }
  const edge = 16;
  const bottom = Math.max(12, Math.round(height * 0.035));
  // Stay below the readings at the top of the screen.
  const joyR = Math.min(clamp(height * 0.15, 36, 56), Math.max(28, (height - bottom - 168) / 2));
  const btnR = clamp(height * 0.09, 24, 34);
  const gap = Math.max(10, Math.round(btnR * 0.42));
  const y = height - bottom - joyR;
  const rightX = width - edge - btnR;
  return {
    overlay: true,
    band: 0,
    ui,
    btnR,
    joyR,
    joyX: edge + joyR,
    joyY: y,
    tongueX: rightX,
    hopX: rightX - btnR * 2 - gap,
    diveX: rightX - (btnR * 2 + gap) * 2,
    tongueY: y,
    hopY: y,
    diveY: y
  };
}

// The band the touch controls sit in. Sideways it is zero: the swamp is drawn
// behind the controls, which float in the corners.
export function bandHeight(width, height) {
  return controlLayout(width, height).band;
}

// True when a point belongs to the pad, a button, or the portrait control band,
// so the swamp does not take it as a lash.
export function onControl(x, y, width, height) {
  const c = controlLayout(width, height);
  if (!c.overlay && y > height - c.band) return true;
  const hit = (cx, cy, r) => Math.hypot(x - cx, y - cy) < r;
  return (
    hit(c.joyX, c.joyY, c.joyR * 1.2) ||
    hit(c.tongueX, c.tongueY, (c.btnR + 5) * 1.25) ||
    hit(c.hopX, c.hopY, c.btnR * 1.25) ||
    hit(c.diveX, c.diveY, c.btnR * 1.3)
  );
}

// The pause button sits in the top-right corner, shared by the HUD and the swamp.
export function onPauseButton(x, y, width, height) {
  const ui = uiScale(width, height);
  return Math.hypot(x - (width - 36 * ui), y - 36 * ui) < 28 * ui;
}
