// The optional rewards of a run, shaped for a rewarded ad. There is no ad in the
// game yet: a request shows a short "Bonus!" moment and comes back with true, so
// that the whole of the reward can be tried before an ad is put behind it. When an
// ad network is added, only this file changes: the rest of the game asks for a
// reward, waits for the answer, and gives it when the answer is yes.

// How long the moment of a reward lasts before it is given.
const MOMENT = 900;

// The game's own way of showing the moment of a reward, set by the HUD once it is
// built: a line said on the screen for a couple of seconds.
let moment = null;

export function onRewardMoment(fn) {
  moment = fn;
}

// Ask for a reward of a kind ('revive', 'gems'): true when the player has earned
// it. A request that is turned down, or that fails, comes back false, and the run
// is left exactly as it was.
export function requestReward(kind) {
  return new Promise((resolve) => {
    if (moment) moment(kind);
    setTimeout(() => resolve(true), MOMENT);
  });
}
