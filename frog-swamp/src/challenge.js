// The challenge of a swamp: one short goal at a time, picked when a level
// starts. A goal that is done gives its gems with a gold line; one that can no
// longer be done is cleared without a word, so the swamp never scolds a player
// for it. Every goal is drawn from what the run itself is doing: what it eats,
// the chain it holds, and the night it lasts.
export const GOALS = [
  { key: 'flies', text: 'Eat ten flies without being bitten', gems: 6 },
  { key: 'boss', text: 'Fell the bullfrog without touching land', gems: 8 },
  { key: 'night', text: 'Survive a whole night', gems: 6 },
  { key: 'chain', text: 'Chain eight bugs', gems: 8 },
  { key: 'dragonflies', text: 'Eat three dragonflies', gems: 5 }
];

// A goal picked at random, never the one that has just been decided, so two
// swamps in a row never ask for the same thing.
export function pickGoal(last) {
  const pool = GOALS.filter((g) => g.key !== last);
  return pool[Math.floor(Math.random() * pool.length)];
}
