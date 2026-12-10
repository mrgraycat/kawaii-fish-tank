// The frog's skins: one for each rank, so the frog a player wears is a record of
// how far they have ever got. Every skin is drawn in code like the frog always
// was: a colour and a pattern of its own, and nothing else. No skin changes a
// number: the frog is exactly as fast, as strong and as hard to kill in one as in
// another.
//
// The frames are baked under each skin's prefix, so `frog`, `frog-walk-0` and the
// rest are the plain green frog, and every other skin has its own, such as
// `mottled-frog-walk-0`. A skin is unlocked by the best rank the device has
// reached, which is kept with the run's records.
const KEY = 'frog-swamp-colour';

// The colours the frog was picked in before it had skins, kept so a saved choice
// still means something rather than falling back to the plain frog.
const LEGACY = { green: 'tadpole', blue: 'duskback', brown: 'mottled' };

export const SKINS = [
  {
    key: 'tadpole',
    prefix: '',
    name: 'Swamp green',
    rank: 0,
    pal: { body: 0x6cc23e, dark: 0x2f6b22, light: 0xb7e26a, leg: 0x4f9a30, pattern: 'spots' }
  },
  {
    key: 'mottled',
    prefix: 'mottled-',
    name: 'Mottled brown',
    rank: 1,
    pal: { body: 0x8a6a3e, dark: 0x3e2a14, light: 0xd8b07a, leg: 0x6a4c2a, pattern: 'blotch' }
  },
  {
    key: 'reedstripe',
    prefix: 'reedstripe-',
    name: 'Reed stripe',
    rank: 2,
    pal: { body: 0x4f8a6a, dark: 0x1e4033, light: 0xa8e0c0, leg: 0x3a6a52, pattern: 'stripes' }
  },
  {
    key: 'mudspot',
    prefix: 'mudspot-',
    name: 'Mud speckle',
    rank: 3,
    pal: { body: 0x6a5a7a, dark: 0x2c2440, light: 0xc0b0d8, leg: 0x4f4462, pattern: 'spots' }
  },
  {
    key: 'duskback',
    prefix: 'duskback-',
    name: 'Dusk back',
    rank: 4,
    pal: { body: 0x3f5a86, dark: 0x18243a, light: 0x9fc0e8, leg: 0x2f4568, pattern: 'chevron' }
  },
  {
    key: 'goldcrown',
    prefix: 'goldcrown-',
    name: 'Gold crown',
    rank: 5,
    pal: {
      body: 0x8a9a2e,
      dark: 0x3a4010,
      light: 0xe8d86a,
      leg: 0x6a7a22,
      pattern: 'crown',
      mark: 0xf2c230
    }
  }
];

// The skin a name stands for, with the colours the frog used to be picked in
// taken as the skins they are nearest to.
export function skinFor(key) {
  const name = LEGACY[key] || key;
  return SKINS.find((s) => s.key === name) || SKINS[0];
}

// The skin the device has earned furthest, which is what a frog wears when the
// skin saved on it has not been earned.
export function highestSkin(bestRank) {
  return SKINS.reduce((skin, s) => (s.rank <= bestRank ? s : skin), SKINS[0]);
}

// The skin the frog wears: the one saved, if its rank has been reached, or the
// best one the device has earned.
export function chosenSkin(bestRank) {
  const saved = skinFor(loadSkinKey());
  return saved.rank <= bestRank ? saved : highestSkin(bestRank);
}

export function loadSkinKey() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveSkinKey(key) {
  try {
    localStorage.setItem(KEY, key);
  } catch {
    // Storage is unavailable: the skin lasts until the page is closed.
  }
}

// The texture key of a skin's still pose, and of one of its frames, so every
// screen draws the frog in the skin its player picked.
export const skinTexture = (key) => `${skinFor(key).prefix}frog`;
export const skinFrame = (key, frame) => `${skinFor(key).prefix}frog-${frame}`;
