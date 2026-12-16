// The optional rewards of a run. The rest of the game asks for a reward, waits
// for the answer, and gives it when the answer is yes. With no publisher ID and
// without ?ads=test, a request shows a short "Bonus!" moment and comes back
// true, exactly as it did before ads existed. With ads on, the same request
// plays a rewarded ad: watched to the end is a yes, closed early is a no, and
// anything else (nothing to show, blocked, capped, an error) is the same
// "Bonus!" yes, so a failed ad does not quietly take the reward away.

import { adsEnabled, placeAd, rewardGranted } from './ads.js';

// How long the moment of a reward lasts before it is given.
const MOMENT = 900;

// The game's own way of showing the moment of a reward, set by the HUD once it is
// built: a line said on the screen for a couple of seconds.
let moment = null;

export function onRewardMoment(fn) {
  moment = fn;
}

// The short moment a reward is given when no ad was shown: the same wait, and
// the same "Bonus!" line, as the game has always used.
function grantWithMoment(kind) {
  return new Promise((resolve) => {
    if (moment) moment(kind);
    setTimeout(() => resolve(true), MOMENT);
  });
}

// Ask for a reward of a kind ('revive', 'gems'): true when the player has earned
// it. Closing a rewarded ad early comes back false, and the run is left exactly
// as it was. No ad, or an ad that cannot be shown, still comes back true.
export function requestReward(kind) {
  if (!adsEnabled()) return grantWithMoment(kind);
  const name = kind === 'revive' ? 'revive_heart' : 'bonus_gems';
  return placeAd({ type: 'reward', name }).then((info) => {
    const status = info && info.breakStatus;
    if (status === 'viewed') return true;
    if (!rewardGranted(status)) return false;
    return grantWithMoment(kind);
  });
}
