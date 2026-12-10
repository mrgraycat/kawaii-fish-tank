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

// The pause button sits in the top-right corner, shared by the HUD and the swamp.
export function onPauseButton(x, y, width) {
  return Math.hypot(x - (width - 36), y - 36) < 28;
}
