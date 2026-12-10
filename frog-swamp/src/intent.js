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
// phone's are exactly the size they have always been. Never smaller than 1, so
// nothing is shrunk, and never more than 1.6, so nothing is grown past a tablet.
export function uiScale(width) {
  return width >= 600 ? Math.min(1.6, width / 450) : 1;
}

// The band the touch controls sit in, at that size: the panel's width decides it,
// so the controls and the screen the swamp is seen on always agree.
export function bandHeight(width) {
  return Math.round(CONTROL_BAND * uiScale(width));
}

// The pause button sits in the top-right corner, shared by the HUD and the swamp.
export function onPauseButton(x, y, width) {
  const ui = uiScale(width);
  return Math.hypot(x - (width - 36 * ui), y - 36 * ui) < 28 * ui;
}
