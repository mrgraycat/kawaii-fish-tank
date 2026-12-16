import { holdSilence, releaseSilence, isMuted, onMuteChange } from './sound.js';
import { intent } from './intent.js';

// Google AdSense H5 Games Ads, through the Ad Placement API (adBreak / adConfig).
//
// The one place to turn ads on is PUBLISHER_ID below. Leave it empty and the
// game loads no Google script: rewards are given exactly as they are today, and
// nothing here pauses the game or touches the sound. Open the game as
// /?ads=test to preview Google's mock ads without a publisher ID. That query is
// never part of the Home Screen start URL, so an installed copy stays on the
// normal path.

// Paste the publisher ID from the AdSense account when it exists, including the
// ca-pub- prefix: 'ca-pub-1234567890123456'. Sixteen digits. Anything else is
// ignored, so a half-written ID cannot start loading ads.
export const PUBLISHER_ID = '';

// The run summary can offer one interstitial, type "next", when the player
// starts another run from that screen. It never runs during play, and it is
// skipped entirely while ads are off. Set this false to keep only the two
// rewarded placements (a heart back, and gems saved for the next run).
export const SUMMARY_INTERSTITIAL = true;

// The game is a general-audience skill game: teens and adults, roughly 8 and
// up, and a younger player may still open it. It is not a site made for
// children, so requests are not tagged child-directed
// (data-tag-for-child-directed-treatment). That tag is a COPPA designation, and
// turning it on would tell Google every request is from a children's site.
// Set this true only if that designation is actually decided.
export const CHILD_DIRECTED = false;

// Tag European Economic Area, UK and Switzerland requests for under-age
// restricted data processing (data-tag-for-under-age-of-consent) only with
// actual knowledge that this player is under the age of consent there. The
// game never asks an age, so this stays off. Non-personalized ads, below,
// already apply to every request.
export const UNDER_AGE_OF_CONSENT = false;

// A hint, in Google's form: ads no more often than about once every two
// minutes. The Ad Placement API may still skip a placement, and a skipped
// reward is given anyway (see rewardGranted).
const FREQUENCY_HINT = '120s';

// The sample publisher ID from Google's Ad Placement API testing snippet. It is
// sent only for /?ads=test while PUBLISHER_ID is empty, together with
// data-adbreak-test="on", which asks for mock ads. A real ID, when one is set,
// is what /?ads=test uses instead, still in test mode.
const TEST_CLIENT = 'ca-pub-1234567890123456';

const PUBLISHER_RE = /^ca-pub-\d{16}$/;

let installed = false;
let scriptFailed = false;
let breaks = 0;
let holds = 0;
let pausedByAd = false;

export function publisherConfigured() {
  return PUBLISHER_RE.test(PUBLISHER_ID);
}

export function testModeRequested() {
  if (typeof location === 'undefined' || !location || !location.search) return false;
  try {
    return new URLSearchParams(location.search).get('ads') === 'test';
  } catch {
    return false;
  }
}

// True only when a real publisher ID is set, or this page was opened with
// ?ads=test. Callers use it to decide whether to load the script and whether
// to ask for an ad.
export function adsEnabled() {
  return publisherConfigured() || testModeRequested();
}

// A rewarded placement grants the reward unless the player closed the ad
// before it finished. No fill, a blocked script, a frequency cap, a timeout
// and any error still grant it: that is what the game does when it has no ad,
// and a failed ad must not quietly take the heart or the gems away.
export function rewardGranted(status) {
  return status !== 'dismissed';
}

// True while a mock or real ad is on screen.
export function adShowing() {
  return holds > 0;
}

// True from the moment a placement is asked for until it has finished, including
// the wait before an ad appears. The summary ignores taps during that wait.
export function adBusy() {
  return breaks > 0;
}

export function installAds() {
  if (installed || !adsEnabled()) return;
  if (typeof document === 'undefined' || !document.head) return;
  installed = true;

  const client = publisherConfigured() ? PUBLISHER_ID : TEST_CLIENT;
  const testing = testModeRequested();
  const queue = (window.adsbygoogle = window.adsbygoogle || []);
  // Non-personalized ads for every request: contextual, not a profile, and not
  // based on activity on other sites. Google still uses a cookie to cap
  // frequency, to count ads in aggregate, and to fight fraud. Where ePrivacy
  // requires consent for that cookie (EEA, UK), turn on AdSense's own privacy
  // messaging before ads go live. This line has to be set before any placement
  // is pushed. adBreak looks up adsbygoogle.push at call time, so a placement
  // made after the H5 script has replaced that function still reaches it.
  queue.requestNonPersonalizedAds = 1;
  const push = (o) => {
    const live = (window.adsbygoogle = window.adsbygoogle || []);
    if (live.requestNonPersonalizedAds !== 1) live.requestNonPersonalizedAds = 1;
    live.push(o);
  };
  window.adBreak = push;
  window.adConfig = push;

  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  script.setAttribute('data-ad-client', client);
  script.setAttribute('data-ad-frequency-hint', FREQUENCY_HINT);
  if (testing) script.setAttribute('data-adbreak-test', 'on');
  if (CHILD_DIRECTED) script.setAttribute('data-tag-for-child-directed-treatment', '1');
  if (UNDER_AGE_OF_CONSENT) script.setAttribute('data-tag-for-under-age-of-consent', '1');
  script.onerror = () => {
    scriptFailed = true;
  };
  document.head.appendChild(script);
  syncAdSound();
  onMuteChange(() => syncAdSound());
}

// Ask for one placement and resolve with the placementInfo the API passes to
// adBreakDone. Resolves even when no ad is shown, the script never arrives, or
// the call is not available, so a reward can fall back and a new run can start.
export function placeAd(fields) {
  return new Promise((resolve) => {
    // A landscape viewport skips the placement. The game keeps playing; ads are
    // not turned on by this, and PUBLISHER_ID empty still loads nothing.
    if (!adsEnabled() || typeof window === 'undefined' || typeof window.adBreak !== 'function' || landscape()) {
      resolve({ breakStatus: 'other' });
      return;
    }
    let settled = false;
    let sawAd = false;
    let holding = false;
    let tick = 0;
    const started = Date.now();
    const payload = {
      type: fields.type,
      name: fields.name
    };
    const settle = (info) => {
      if (settled) return;
      settled = true;
      if (tick) clearInterval(tick);
      if (holding) {
        holding = false;
        releaseGame();
      }
      breaks = Math.max(0, breaks - 1);
      resolve(info && info.breakStatus ? info : { breakStatus: (info && info.breakStatus) || 'other' });
    };
    payload.beforeAd = () => {
      if (settled) return;
      sawAd = true;
      if (!holding) {
        holding = true;
        holdGame();
      }
    };
    payload.afterAd = () => {
      if (!holding) return;
      holding = false;
      releaseGame();
    };
    if (fields.type === 'reward') {
      // The summary already asked, and the player already said yes by tapping
      // the offer. beforeReward means a rewarded ad is actually available, so
      // show it now. If this never runs, there was nothing to show.
      payload.beforeReward = (showAdFn) => {
        if (settled) return;
        sawAd = true;
        try {
          showAdFn();
        } catch {
          // adBreakDone still runs, and the reward is decided there.
        }
      };
      payload.adViewed = () => {};
      payload.adDismissed = () => {};
    }
    payload.adBreakDone = (info) => settle(info);

    breaks += 1;
    try {
      window.adBreak(payload);
    } catch {
      settle({ breakStatus: 'error' });
      return;
    }
    if (settled) return;

    tick = setInterval(() => {
      if (settled) return;
      const waited = Date.now() - started;
      // An ad that has started is allowed to finish. The ceiling is only so a
      // lost callback cannot leave the game paused on "Bonus!" forever.
      if (sawAd) {
        if (waited > 120000) {
          dropQueued(payload);
          settle({ breakStatus: 'timeout' });
        }
        return;
      }
      if (scriptFailed || waited > 8000) {
        dropQueued(payload);
        settle({ breakStatus: scriptFailed ? 'error' : 'timeout' });
      }
    }, 300);
  });
}

// The interstitial at the run summary: the player has already chosen to start
// the next run. done() runs when the ad closes, or straight away when there is
// nothing to show, so the next run is never stuck waiting.
export function offerRunSummaryAd(done) {
  const finish = typeof done === 'function' ? done : () => {};
  if (!adsEnabled() || !SUMMARY_INTERSTITIAL) {
    finish();
    return;
  }
  placeAd({ type: 'next', name: 'run_summary' }).then(finish, finish);
}

function syncAdSound() {
  if (typeof window === 'undefined' || typeof window.adConfig !== 'function') return;
  window.adConfig({
    preloadAdBreaks: 'on',
    sound: isMuted() ? 'off' : 'on'
  });
}

function landscape() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(orientation: landscape)').matches
  );
}

function dropQueued(payload) {
  const queue = window.adsbygoogle;
  if (!queue || typeof queue.indexOf !== 'function') return;
  const i = queue.indexOf(payload);
  if (i >= 0) queue.splice(i, 1);
}

function holdGame() {
  holds += 1;
  if (holds !== 1) return;
  holdSilence();
  if (document.documentElement) document.documentElement.setAttribute('data-ad-showing', '');
  releaseInput();
  const game = window.game;
  if (game && !landscape() && !game.isPaused) {
    game.pause();
    pausedByAd = true;
  }
}

function releaseGame() {
  if (holds === 0) return;
  holds -= 1;
  if (holds > 0) return;
  releaseSilence();
  if (document.documentElement) document.documentElement.removeAttribute('data-ad-showing');
  const game = window.game;
  if (pausedByAd && game && !landscape()) game.resume();
  pausedByAd = false;
  releaseInput();
}

// A finger that was down when the ad covered the screen is not still a lash
// or a hop when the game comes back.
function releaseInput() {
  intent.move.x = 0;
  intent.move.y = 0;
  intent.fire = false;
  intent.charge = false;
  intent.hop = false;
  intent.hopCharge = false;
  intent.dive = false;
  const game = window.game;
  if (!game || !game.scene) return;
  if (game.scene.isActive('Hud')) {
    const hud = game.scene.getScene('Hud');
    if (hud && hud.releasePointers) hud.releasePointers();
  }
  if (game.scene.isActive('Swamp')) {
    const swamp = game.scene.getScene('Swamp');
    if (swamp) {
      swamp.aimId = null;
      swamp.aimHeld = false;
    }
  }
}
