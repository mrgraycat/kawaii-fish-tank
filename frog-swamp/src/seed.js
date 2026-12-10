// A seeded random, so a Daily Swamp is the same swamp for everyone who plays it
// on the day. The game asks Math.random for its ground, its scenery, its
// spawns and its weather, so the seed is put in the place of Math.random while
// the run is played, and the system's own is put back when the swamp is left.
//
// It is a small, fast generator of the kind used for demos and tests: the same
// seed always makes the same sequence, on any device.
const SYSTEM_RANDOM = Math.random;

let seeded = false;

export function setSeed(seed) {
  let a = (Number(seed) || 1) >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  seeded = true;
}

// Back to the device's own random: a run that is not the day's is different
// every time it is played.
export function clearSeed() {
  if (!seeded) return;
  Math.random = SYSTEM_RANDOM;
  seeded = false;
}
