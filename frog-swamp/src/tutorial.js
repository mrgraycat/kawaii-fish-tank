// The guided first run: a player who has never finished it is taught one thing
// at a time, each lesson waiting until the thing it is about has been done. The
// lessons are done once, and kept as a flag on the device, so a player who has
// learned them is never taught again. The how-to-play pages replay them.

// The lessons, in the order they are taught. Each is one short line, said at the
// top of the screen while the run is playing.
export const LESSONS = [
  'Drag the pad to move',
  'Tap the crosshair to lash a fly',
  'Hold the crosshair to wind a long lash',
  'Water slows you down. Mud is faster',
  'Tap the down chevrons to dive and hide',
  'The crown arrow points at the bullfrog: take it out to grow bigger, stronger and harder to kill'
];

// The lesson the ground is taught at: until it is done, no predator is out in
// the swamp, so a new player learns the tongue before anything can bite them.
export const GROUND_LESSON = 3;

const KEY = 'frog-swamp-tutorial';

// True until the first run has taught everything, which is when the flag is
// written. A browser that refuses storage is taught again on every run.
export function tutorialOn() {
  try {
    return localStorage.getItem(KEY) !== 'done';
  } catch {
    return true;
  }
}

// The lessons have all been done: no run is taught again unless it is asked for.
export function finishTutorial() {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    // Storage is unavailable: the flag is forgotten with the page.
  }
}

// The lessons turned on or off from the title screen, so a run can be started
// taught or simply hunting. Turning them on asks for them again from the first
// lesson, exactly as the how-to-play pages do; turning them off is the same as
// having finished them, and is kept on the device.
export function setTutorial(on) {
  if (on) replayTutorial();
  else finishTutorial();
}

// Asking for the lessons again, from the how-to-play pages: the next run starts
// them from the first, and the player is taught as a new player is.
export function replayTutorial() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage is unavailable: nothing was saved to forget.
  }
}
