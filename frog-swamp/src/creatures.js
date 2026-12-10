// The swamp's creatures: where each kind lives, how it moves, and what happens
// when the tongue reaches it or when it reaches the frog. The swamp scene is
// passed in as `swamp`, and gives access to the frog, the terrain and the state.
import { terrainAt, randomPoint, isWater, isLand, SPEED, worldDepth, WORLD_W, WORLD_H, bossScale } from './world.js';
import { ANIMS } from './art.js';
import { haptic } from './haptics.js';
import { sfx } from './sound.js';

export const KINDS = {
  fly: { key: 'fly', depth: 60, r: 10, points: 10, heal: 6, hp: 1, speed: 70 },
  dragonfly: { key: 'dragonfly', depth: 60, r: 14, points: 15, heal: 3, hp: 1, speed: 125 },
  firefly: { key: 'firefly', depth: 60, r: 10, points: 25, heal: 0, hp: 1, speed: 28 },
  // A beetle is rarer than a fly and heals far more when eaten, so it is worth
  // seeking out once the swamp's predators have grown.
  beetle: { key: 'beetle', depth: 60, r: 11, points: 30, heal: 50, hp: 1, speed: 60 },
  leech: { key: 'leech', depth: 13, r: 12, points: 20, heal: 10, hp: 1, speed: 22 },
  snake: { key: 'snake', depth: 15, r: 14, points: 40, heal: 15, hp: 2, speed: 50 },
  gator: { key: 'gator', depth: 14, r: 80, points: 150, heal: 0, hp: 5, speed: 22 },
  bullfrog: { key: 'bullfrog', depth: 20, r: 60, points: 1000, heal: 0, hp: 12, speed: 40 },
  heron: { key: 'heron', depth: 12, r: 26, points: 80, heal: 0, hp: 2, speed: 0 },
  duck: { key: 'duck', depth: 13, r: 26, points: 120, heal: 0, hp: 3, speed: 60 },
  duckling: { key: 'duckling', depth: 13, r: 12, points: 25, heal: 2, hp: 1, speed: 60 },
  rival: { key: 'rival', depth: 20, r: 16, points: 0, heal: 0, hp: 3, speed: 90 },
  turtle: { key: 'turtle', depth: 12, r: 26, points: 70, heal: 0, hp: 2, speed: 12 },
  mosquito: { key: 'mosquito', depth: 61, r: 5, points: 2, heal: 0, hp: 1, speed: 55 },
};

// Each creature that moves has a looping animation to play while it is about.
const KIND_ANIM = {
  fly: 'fly-flap',
  dragonfly: 'dragonfly-flap',
  firefly: 'firefly-flap',
  leech: 'leech-squirm',
  snake: 'snake-slither',
  gator: 'gator-swim',
  duck: 'duck-paddle',
  duckling: 'duckling-paddle',
  turtle: 'turtle-walk',
  mosquito: 'mosquito-hover'
};

// Every creature's art is drawn at twice the size it is shown at, so its edges
// and scales stay sharp when the camera zooms in. The sprites are placed at half
// scale, and anything that grows or shrinks one works from that half.
const HALF = 0.5;

// Snakes, crocodiles and turtles come in a few skins each, so no two of them
// look alike.
const SKINS = {
  gator: ['a', 'b', 'c'],
  snake: ['a', 'b', 'c'],
  turtle: ['a', 'b', 'c']
};
// The animation a skin plays, named after its kind and its skin: `gator-b-swim`.
const SKIN_ANIM = { gator: 'swim', snake: 'slither', turtle: 'walk' };

export function createCreature(swamp, kind, x, y) {
  const def = KINDS[kind];
  const skins = SKINS[kind];
  const skin = skins ? skins[Phaser.Math.Between(0, skins.length - 1)] : '';
  // A beetle is one of four colours, picked when it is made.
  const beetle = kind === 'beetle' ? Phaser.Math.Between(0, 3) : -1;
  // A sprite rather than an image, so it can play its animation.
  const sprite = swamp.add
    .sprite(x, y, skin ? `${def.key}-${skin}-0` : beetle >= 0 ? `beetle-${beetle}` : def.key)
    .setDepth(def.depth);
  // The frog's own art is drawn at its own size, so a rival and the bullfrog are
  // placed at full scale. Everything else is drawn at twice the size it is shown
  // at and placed at half, so its edges stay sharp when the camera zooms in.
  const base = kind === 'rival' || kind === 'bullfrog' ? 1 : HALF;
  // Some snakes are a little longer than the others, and stay as slim.
  const length = kind === 'snake' ? Phaser.Math.FloatBetween(0.9, 1.35) : 1;
  sprite.setScale(base * length, base);
  const c = {
    kind, def, skin, sprite, hp: def.hp, vx: 0, vy: 0, timer: 0, cool: 0,
    grabbed: false, dead: false, glow: Math.random() * 6, night: false
  };
  // A beetle flutters in its own colour's wing cases.
  const anim =
    skin && SKIN_ANIM[kind]
      ? `${def.key}-${skin}-${SKIN_ANIM[kind]}`
      : beetle >= 0
        ? `beetle-${beetle}-flap`
        : KIND_ANIM[kind];
  if (anim && ANIMS.has(anim)) sprite.play(anim);
  wander(c);
  return c;
}

// Night's fireflies leave at dawn. One the tongue is holding stays behind as an
// ordinary firefly, and is eaten or lets go as usual.
export function fadeAway(swamp, c) {
  if (c.grabbed) {
    c.night = false;
    return;
  }
  c.dead = true;
  swamp.tweens.add({
    targets: c.sprite,
    alpha: 0,
    duration: 1200,
    onComplete: () => c.sprite.destroy()
  });
}

// Fireflies pulse. At night the pulse is brighter and a little larger.
function glow(swamp, c, dt) {
  c.glow += dt;
  const n = swamp.state.night;
  const pulse = 0.5 + 0.5 * Math.sin(c.glow * 5);
  const floor = 0.3 + 0.3 * n;
  c.sprite.setAlpha(floor + (1 - floor) * pulse);
  c.sprite.setScale(HALF * (1 + 0.4 * n * pulse));
}

function wander(c, scale = 1) {
  const a = Math.random() * Math.PI * 2;
  c.vx = Math.cos(a) * c.def.speed * scale;
  c.vy = Math.sin(a) * c.def.speed * scale;
  c.timer = 1 + Math.random() * 2;
}

function aim(c, x, y, speed) {
  const a = Phaser.Math.Angle.Between(c.sprite.x, c.sprite.y, x, y);
  c.vx = Math.cos(a) * speed;
  c.vy = Math.sin(a) * speed;
}

// Moves the creature, and turns it round where its kind may not go.
function move(swamp, c, dt, allowed) {
  const s = c.sprite;
  const nx = s.x + c.vx * dt;
  const ny = s.y + c.vy * dt;
  const inside = nx > 0 && nx < WORLD_W && ny > 0 && ny < WORLD_H;
  if (inside && (!allowed || allowed(terrainAt(swamp.terrain, nx, ny)))) {
    s.x = nx;
    s.y = ny;
  } else {
    c.vx = -c.vx;
    c.vy = -c.vy;
    c.timer = 0;
  }
  if (c.kind !== 'fly' && c.kind !== 'firefly' && (c.vx || c.vy)) {
    s.rotation = Math.atan2(c.vy, c.vx);
  }
}

function flier(swamp, c, dt, dist) {
  const frog = swamp.frog;
  // The firefly lure draws nearby food toward it while it glows.
  const lure = swamp.lureAt ? swamp.lureAt() : null;
  if (lure && Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, lure.x, lure.y) < lure.radius) {
    aim(c, lure.x, lure.y, c.def.speed * 0.9);
    c.timer = 0.3;
    move(swamp, c, dt);
    return;
  }
  if (c.kind !== 'firefly' && dist < 70) {
    // Flies and dragonflies shy away only when the frog is almost on them, and
    // slowly, so they can still be caught with the tongue. At the lure's third
    // level they are slower still to bolt.
    const s = c.sprite;
    const bolt = lure && swamp.state.lure >= 3 ? 0.45 : 1.1;
    aim(c, 2 * s.x - frog.x, 2 * s.y - frog.y, c.def.speed * bolt);
    c.timer = 0.4;
  } else if (c.timer <= 0) {
    wander(c);
  }
  move(swamp, c, dt);
}

// A predator's chase is clearly slower than the frog on the same ground, so the
// frog can pull away from it: the frog moves at 185 times the ground's SPEED, so
// the snake and the leech come on at 110 times it.
const CHASE = 110;

function leech(swamp, c, dt, dist) {
  // It latches onto the nearest frog, ours or a rival, and bites there.
  const prey = nearestPrey(swamp, c, LEECH_SEEK);
  if (prey && !swamp.isAirborne()) {
    const pace = CHASE * SPEED[terrainAt(swamp.terrain, c.sprite.x, c.sprite.y)];
    approach(swamp, c, prey, dt, pace, (t) => t === 'deep', LEECH_TOUCH);
    c.sprite.rotation = Math.atan2(c.vy, c.vx);
    const reach = Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, prey.x, prey.y);
    if (reach < LEECH_BITE_RANGE) {
      if (c.biteT === undefined) c.biteT = LEECH_BITE_EVERY;
      c.biteT -= dt;
      if (c.biteT <= 0) {
        // Each bite is a chunk of health, with a twitch so it reads as a bite.
        c.biteT = LEECH_BITE_EVERY;
        bitePrey(swamp, prey, LEECH_BITE);
        flinch(swamp, c);
      }
    }
  } else if (c.timer <= 0) {
    wander(c);
  } else {
    move(swamp, c, dt, (t) => t === 'deep');
  }
}

function snake(swamp, c, dt, dist) {
  // It crawls at the nearest frog, ours or a rival, nose first, and keeps
  // coming: it never backs off, so it bumps into its prey and bites.
  const prey = nearestPrey(swamp, c, SNAKE_SIGHT);
  if (prey && !swamp.isAirborne()) {
    const pace = CHASE * SPEED[terrainAt(swamp.terrain, c.sprite.x, c.sprite.y)];
    approach(swamp, c, prey, dt, pace, isLand, SNAKE_TOUCH);
    c.sprite.rotation = Math.atan2(c.vy, c.vx);
    const reach = Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, prey.x, prey.y);
    if (reach < SNAKE_BITE && c.cool <= 0) {
      c.cool = 1;
      bitePrey(swamp, prey, 10);
    }
  } else if (c.timer <= 0) {
    wander(c);
  } else {
    move(swamp, c, dt, isLand);
  }
}

// A predator comes straight at the frog and stops only when it is touching it,
// so it bumps into the frog and bites. It never backs away from the frog: a frog
// that swims into it is simply overlapping it, and it stays where it is.
function approach(swamp, c, frog, dt, speed, allowed, stopAt) {
  const s = c.sprite;
  const a = Phaser.Math.Angle.Between(s.x, s.y, frog.x, frog.y);
  const dist = Phaser.Math.Distance.Between(s.x, s.y, frog.x, frog.y);
  c.vx = Math.cos(a) * speed;
  c.vy = Math.sin(a) * speed;
  if (dist <= stopAt) return;
  const step = Math.min(dist - stopAt, speed * dt);
  const nx = s.x + Math.cos(a) * step;
  const ny = s.y + Math.sin(a) * step;
  // It keeps to the ground it may cross, so a gator stays in the water.
  if (nx > 0 && nx < WORLD_W && ny > 0 && ny < WORLD_H && (!allowed || allowed(terrainAt(swamp.terrain, nx, ny)))) {
    s.x = nx;
    s.y = ny;
  }
}

// How close each predator comes before it stops: close enough to be touching the
// frog and biting it, never held off at a distance. The crocodile's mouth is out
// at the end of its long snout, so it stops that much further from its middle.
const GATOR_TOUCH = 92;
const GATOR_BITE = 100;
const SNAKE_SIGHT = 200;
const SNAKE_TOUCH = 18;
const SNAKE_BITE = 34;
const DUCK_TOUCH = 24;
const DUCK_BITE = 44;
const LEECH_SEEK = 150;
const LEECH_TOUCH = 14;
const LEECH_BITE_RANGE = 40;
const LEECH_BITE = 5;
const LEECH_BITE_EVERY = 0.7;

function gator(swamp, c, dt, dist) {
  // Gators go for whatever is closest: the frog, or a rival frog in the water.
  // At night they strike from further off and bite more often. They cannot
  // reach a frog that is riding on a log.
  const n = swamp.state.night;
  const prey = swamp.riding() ? null : nearestPrey(swamp, c, 130 + 110 * n);
  if (prey && !swamp.isAirborne()) {
    approach(swamp, c, prey, dt, 70 + 25 * n, isWater, GATOR_TOUCH);
    c.sprite.rotation = Math.atan2(c.vy, c.vx);
    const reach = Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, prey.x, prey.y);
    if (reach < GATOR_BITE + 20 * n && c.cool <= 0) {
      c.cool = 1.6 - 0.6 * n;
      bitePrey(swamp, prey, 25);
    }
  } else if (c.timer <= 0) {
    wander(c);
  } else {
    move(swamp, c, dt, isWater);
  }
}

// The bullfrog roams the deep water. When the frog comes within range it crouches,
// leaps at the frog's spot, and on landing croaks a ring of sound that hurts anyone
// on the ground close by. It rests a while between attacks.
const BOSS_RANGE = 260;
const BOSS_SCALE = 1.4;
const BITE_REACH = 78;
const SHOCK_R = 150;
// Each felling makes the bullfrog bigger and stronger, and it comes back in
// another colour. Its bites stop growing after BOSS_GROWTH levels, so the fight
// stays winnable, while its size and health keep rising.
const BOSS_GROWTH = 6;
const BOSS_COLOURS = [0xffffff, 0xa8d8ff, 0xffc8a0, 0xd8a8ff, 0xa8ffb0, 0xfff0a0, 0xc8e8ff];
// From BOSS_LAND level on it walks out of the deep water onto the land after the
// frog, so backing away onto the mud is no escape from it. From BOSS_TONGUE level
// on it also lashes a heavy tongue of its own, which does less than its bite.
const BOSS_LAND = 5;
const BOSS_TONGUE = 10;
const BOSS_TONGUE_RANGE = 250;
const BOSS_LASH = 520;
// At BOSS_HUNTER it stops roaming and hunts the frog down across the whole swamp.
const BOSS_HUNTER = 100;
const BOSS_HUNT = 46;

// A bullfrog of a given level: bigger, tougher and in another colour for each
// level, with five gems left behind when it is felled.
export function spawnBullfrog(swamp, x, y, level) {
  const c = createCreature(swamp, 'bullfrog', x, y);
  const lv = level || swamp.state.bossLevel || 1;
  const grow = lv - 1;
  const bite = Math.min(grow, BOSS_GROWTH);
  c.level = lv;
  c.gems = 5;
  c.maxHp = c.def.hp + grow;
  c.hp = c.maxHp;
  c.base = bossScale(lv);
  c.power = 20 + 1.5 * bite;
  c.shock = 15 + bite;
  c.dash = 340 + 6 * bite;
  c.tint = BOSS_COLOURS[grow % BOSS_COLOURS.length];
  // It can leave the water after the frog once it is level five, lash its own
  // tongue from level ten, for less than a bite does, and from the hundredth
  // level on it hunts the frog down wherever it is.
  c.land = lv >= BOSS_LAND;
  c.canTongue = lv >= BOSS_TONGUE;
  c.hunter = lv >= BOSS_HUNTER;
  c.tonguePower = 8 + bite;
  c.sprite.setScale(c.base);
  if (c.tint !== 0xffffff) c.sprite.setTint(c.tint);
  Object.assign(c, { phase: 'roam', phaseT: 0, hit: false, lash: null, tongueCool: 0 });
  return c;
}

// The bullfrog texture faces up, like the frog's.
function face(c, angle) {
  c.sprite.rotation = angle + Math.PI / 2;
}

function croak(swamp, c) {
  const { x, y } = c.sprite;
  // The croak is heard only when it happens near the frog.
  const frog = swamp.frog;
  if (Phaser.Math.Distance.Between(x, y, frog.x, frog.y) < 520) sfx.croak();
  const ring = swamp.add.graphics().setDepth(30);
  swamp.tweens.addCounter({
    from: 0,
    to: 1,
    duration: 600,
    ease: 'Quad.easeOut',
    onUpdate: (tw) => {
      const v = tw.getValue();
      ring.clear();
      ring.lineStyle(6, 0xb7e26a, 1 - v);
      ring.strokeCircle(x, y, SHOCK_R * v);
    },
    onComplete: () => ring.destroy()
  });
  if (!swamp.isAirborne() && Phaser.Math.Distance.Between(x, y, frog.x, frog.y) < SHOCK_R) {
    swamp.hurt(c.shock);
  }
}

// The bullfrog's legs move with what it is doing: sculling while it swims about
// the deep water, gathered in to crouch, and stretched out in the leap.
function animateBoss(c, pose) {
  const s = c.sprite;
  if (c.pose === pose) return;
  c.pose = pose;
  if (pose === 'swim' && ANIMS.has('bullfrog-swim')) {
    s.play('bullfrog-swim', true);
  } else if (pose === 'crouch') {
    s.anims.stop();
    s.setTexture('bullfrog-crouch');
  } else if (pose === 'leap') {
    s.anims.stop();
    s.setTexture('bullfrog-hop');
  } else {
    s.anims.stop();
    s.setTexture('bullfrog');
  }
}

function bullfrog(swamp, c, dt, dist) {
  const frog = swamp.frog;
  const s = c.sprite;
  c.phaseT -= dt;
  c.tongueCool -= dt;
  // With its heavy tongue out it holds still, so the lash reads as a lash.
  if (c.lash) {
    bossLash(swamp, c, dt);
    return;
  }
  if (c.phase === 'roam') {
    // From the tenth level it lashes its tongue at a frog that is out of reach of
    // its bite, and only while it is at rest.
    if (
      c.canTongue &&
      c.tongueCool <= 0 &&
      dist > BITE_REACH + 20 &&
      dist < BOSS_TONGUE_RANGE &&
      !swamp.hidden()
    ) {
      c.lash = {
        angle: Phaser.Math.Angle.Between(s.x, s.y, frog.x, frog.y),
        len: 0,
        reach: dist + 24,
        phase: 'out'
      };
      c.tongueCool = 2.6;
      c.vx = 0;
      c.vy = 0;
      return;
    }
    if (dist < BOSS_RANGE && c.cool <= 0) {
      c.phase = 'windup';
      c.phaseT = 0.7;
      c.vx = 0;
      c.vy = 0;
      animateBoss(c, 'crouch');
      return;
    }
    // From the hundredth level it stops roaming and hunts the frog down, walking
    // straight at it over the water and the land until it is close enough to leap.
    if (c.hunter && !swamp.hidden()) {
      const a = Phaser.Math.Angle.Between(s.x, s.y, frog.x, frog.y);
      const nx = s.x + Math.cos(a) * BOSS_HUNT * dt;
      const ny = s.y + Math.sin(a) * BOSS_HUNT * dt;
      if (nx > 0 && nx < WORLD_W && ny > 0 && ny < WORLD_H) {
        s.x = nx;
        s.y = ny;
        face(c, a);
      }
      animateBoss(c, 'swim');
      return;
    }
    if (c.timer <= 0) wander(c);
    // From the fifth level it walks out of the deep water onto the land.
    move(swamp, c, dt, (t) => c.land || t === 'deep');
    face(c, Math.atan2(c.vy, c.vx));
    animateBoss(c, 'swim');
  } else if (c.phase === 'windup') {
    // Crouch and turn to the frog before the leap.
    face(c, Phaser.Math.Angle.Between(s.x, s.y, frog.x, frog.y));
    s.setScale(c.base * (0.85 + (0.15 * Math.max(0, c.phaseT)) / 0.7));
    if (c.phaseT <= 0) {
      c.phase = 'leap';
      c.phaseT = 0.5;
      c.hit = false;
      s.setScale(c.base);
      aim(c, frog.x, frog.y, c.dash);
      animateBoss(c, 'leap');
    }
  } else {
    // The leap lands on the frog's spot and bites once if the frog is still
    // there. A leap that reaches the edge of the water lands there.
    const nx = s.x + c.vx * dt;
    const ny = s.y + c.vy * dt;
    const ground = nx > 0 && nx < WORLD_W && ny > 0 && ny < WORLD_H ? terrainAt(swamp.terrain, nx, ny) : null;
    if (isWater(ground) || c.land) {
      s.x = nx;
      s.y = ny;
    } else {
      c.phaseT = 0;
    }
    face(c, Math.atan2(c.vy, c.vx));
    if (!c.hit && !swamp.isAirborne() && dist < BITE_REACH) {
      c.hit = true;
      swamp.hurt(c.power);
    }
    if (c.phaseT <= 0) {
      c.phase = 'roam';
      c.cool = 2.5;
      c.timer = 0;
      c.vx = 0;
      c.vy = 0;
      croak(swamp, c);
    }
  }
}

// The bullfrog's own tongue: a heavy lash let out at the frog. It does less than
// its bite does, and the frog can hop or swim out of its way while the tongue is
// out, since the lash goes where the frog was when it was let go.
function bossLash(swamp, c, dt) {
  const t = c.lash;
  const s = c.sprite;
  const g = swamp.rivalTongueGfx;
  const m = {
    x: s.x + Math.cos(t.angle) * 34 * c.base,
    y: s.y + Math.sin(t.angle) * 34 * c.base
  };
  if (t.phase === 'out') {
    t.len = Math.min(t.reach, t.len + BOSS_LASH * dt);
    if (t.len >= t.reach) t.phase = 'back';
  } else {
    t.len -= BOSS_LASH * dt;
    if (t.len <= 0) {
      c.lash = null;
      return;
    }
  }
  const tip = { x: m.x + Math.cos(t.angle) * t.len, y: m.y + Math.sin(t.angle) * t.len };
  // The tip takes the frog if it is still where the lash went.
  if (t.phase === 'out' && !swamp.isAirborne() && !swamp.hidden()) {
    const frog = swamp.frog;
    if (Phaser.Math.Distance.Between(tip.x, tip.y, frog.x, frog.y) < 20) {
      swamp.hurt(c.tonguePower);
      t.phase = 'back';
    }
  }
  g.lineStyle(7, 0xff6f8e, 0.92);
  g.lineBetween(m.x, m.y, tip.x, tip.y);
  g.fillStyle(0xff9fb4, 1);
  g.fillCircle(tip.x, tip.y, 7 * c.base);
}

// The heron stands in the shallows among the reeds with its wings folded. Only a
// frog that comes right up to it rouses it: then it takes wing, flapping at the
// frog, and stabs with its beak when it has caught up before landing again.
const HERON_TAKE = 190;
const HERON_FLY = 125;
const HERON_PECK = 30;
const HERON_PECK_TIME = 0.32;
const HERON_STAND = 2.2;
const HERON_HOME = 460;
const HERON_BITE = 18;

export function spawnHeron(swamp, x, y) {
  const c = createCreature(swamp, 'heron', x, y);
  Object.assign(c, { phase: 'stand', phaseT: 0 });
  return c;
}

// The beak stabs down at its own feet, at the end of its head, and hurts what is
// beneath it there: a short jab, never a line stretched across the swamp.
function heronStrike(swamp, c) {
  const s = c.sprite;
  const a = s.rotation - Math.PI / 2;
  const bx = s.x + Math.cos(a) * 16;
  const by = s.y + Math.sin(a) * 16;
  const beak = swamp.add.graphics().setDepth(17);
  beak.lineStyle(5, 0xcfd8c4, 1);
  beak.lineBetween(s.x, s.y, bx, by);
  beak.fillStyle(0x2b3339, 1);
  beak.fillCircle(bx, by, 4);
  swamp.tweens.add({ targets: beak, alpha: 0, duration: 240, onComplete: () => beak.destroy() });
  const frog = swamp.frog;
  const reach = Phaser.Math.Distance.Between(bx, by, frog.x, frog.y);
  if (!swamp.isAirborne() && !swamp.hidden() && reach < HERON_PECK) {
    swamp.hurt(HERON_BITE);
  }
}

// Felled, it takes wing and leaves the swamp.
function flyOff(swamp, c) {
  swamp.tweens.add({
    targets: c.sprite,
    x: c.sprite.x + Phaser.Math.Between(-140, 140),
    y: c.sprite.y - 260,
    scale: c.sprite.scale * 0.7,
    alpha: 0,
    duration: 900,
    ease: 'Sine.easeIn',
    onComplete: () => c.sprite.destroy()
  });
}

function heron(swamp, c, dt, dist) {
  const frog = swamp.frog;
  const s = c.sprite;
  c.phaseT -= dt;
  if (c.phase === 'peck') {
    if (c.phaseT <= 0) {
      // It lands again, folds its wings and stands among the reeds.
      c.phase = 'stand';
      c.phaseT = HERON_STAND;
      s.anims.stop();
      s.setTexture('heron');
    }
    return;
  }
  if (c.phase === 'stand') {
    if (c.phaseT > 0) return;
    // Only the frog coming right up to it sets it flying.
    if (dist < HERON_TAKE && !swamp.hidden()) {
      c.phase = 'fly';
      if (ANIMS.has('heron-flap')) s.play('heron-flap', true);
    }
    return;
  }
  // Flying, it flaps at the frog over whatever is below it, and stabs its beak
  // at the frog when it has caught up. Being a bird it has no tongue to reach
  // with, so the frog can outrun it on the moss and the mud.
  const a = Phaser.Math.Angle.Between(s.x, s.y, frog.x, frog.y);
  s.rotation = a + Math.PI / 2;
  if (dist > HERON_HOME) {
    // The frog has got clean away: it lands and stands again.
    c.phase = 'stand';
    c.phaseT = HERON_STAND;
    s.anims.stop();
    s.setTexture('heron');
    return;
  }
  if (dist > HERON_PECK) {
    const step = Math.min(dist - HERON_PECK, HERON_FLY * dt);
    s.x += Math.cos(a) * step;
    s.y += Math.sin(a) * step;
    return;
  }
  c.phase = 'peck';
  c.phaseT = HERON_PECK_TIME;
  heronStrike(swamp, c);
}

// A duck paddles the deep water with her ducklings in a line behind her. Taking
// one of them rouses her, and she paddles at the frog to peck it.
export const DUCKLINGS = 5;
const DUCK_LINE = 40;
const DUCK_CHARGE = 150;
const DUCK_CALM = 2.5;

export function spawnDuck(swamp) {
  const p = randomPoint(swamp.terrain, ['deep'], { x: swamp.frog.x, y: swamp.frog.y, r: 600 });
  if (!p) return false;
  const duck = createCreature(swamp, 'duck', p.x, p.y);
  duck.phase = 'paddle';
  duck.phaseT = 0;
  duck.heading = Math.atan2(duck.vy, duck.vx);
  swamp.duck = duck;
  swamp.creatures.push(duck);
  // A new duck tops the line back up to its length.
  const line = swamp.creatures.filter((c) => c.kind === 'duckling' && !c.dead).length;
  for (let i = line; i < DUCKLINGS; i++) addDuckling(swamp);
  return true;
}

// A new duckling climbs in at the back of the line behind the duck.
export function addDuckling(swamp) {
  const duck = swamp.duck;
  if (!duck || duck.dead) return;
  const h = duck.heading;
  const line = swamp.creatures.filter((c) => c.kind === 'duckling' && !c.dead).length;
  const x = Phaser.Math.Clamp(duck.sprite.x - Math.cos(h) * DUCK_LINE * (line + 1), 24, WORLD_W - 24);
  const y = Phaser.Math.Clamp(duck.sprite.y - Math.sin(h) * DUCK_LINE * (line + 1), 24, WORLD_H - 24);
  const c = createCreature(swamp, 'duckling', x, y);
  c.index = line;
  swamp.creatures.push(c);
}

function duckling(swamp, c, dt) {
  const duck = swamp.duck;
  const s = c.sprite;
  if (!duck || duck.dead) {
    if (c.timer <= 0) wander(c);
    move(swamp, c, dt, isWater);
    return;
  }
  // It holds its place in the line, swimming to fill its slot behind the duck.
  const h = duck.heading;
  const tx = Phaser.Math.Clamp(duck.sprite.x - Math.cos(h) * DUCK_LINE * (c.index + 1), 24, WORLD_W - 24);
  const ty = Phaser.Math.Clamp(duck.sprite.y - Math.sin(h) * DUCK_LINE * (c.index + 1), 24, WORLD_H - 24);
  if (Phaser.Math.Distance.Between(s.x, s.y, tx, ty) > 14) {
    aim(c, tx, ty, c.def.speed * 1.6);
  } else {
    c.vx = 0;
    c.vy = 0;
  }
  move(swamp, c, dt, isWater);
  if (c.vx || c.vy) s.rotation = Math.atan2(c.vy, c.vx) + Math.PI / 2;
}

function duck(swamp, c, dt, dist) {
  const frog = swamp.frog;
  c.phaseT -= dt;
  if (c.phase === 'charge') {
    // Roused, she breaks from her line and paddles right at the frog, pecking
    // when she reaches it.
    approach(swamp, c, frog, dt, DUCK_CHARGE, isWater, DUCK_TOUCH);
    if (c.vx || c.vy) c.heading = Math.atan2(c.vy, c.vx);
    c.sprite.rotation = c.heading + Math.PI / 2;
    if (dist < DUCK_BITE && c.cool <= 0) {
      c.cool = 1.4;
      if (!swamp.isAirborne()) swamp.hurt(28);
      // A peck settles her, and she paddles back to her line.
      c.phase = 'calm';
      c.phaseT = DUCK_CALM;
      c.vx = 0;
      c.vy = 0;
    }
    return;
  }
  // Calm or paddling, she cruises the deep water with the line behind her.
  if (c.phase === 'calm' && c.phaseT <= 0) c.phase = 'paddle';
  if (c.timer <= 0) wander(c);
  move(swamp, c, dt, isWater);
  if (c.vx || c.vy) c.heading = Math.atan2(c.vy, c.vx);
  c.sprite.rotation = c.heading + Math.PI / 2;
}

// A rival frog wanders the swamp lashing its own tongue at the flies and
// dragonflies before the frog can, so they are scarcer nearby. It never attacks,
// and drifts away to another stretch now and then.
const RIVAL_TONGUE = 130;
const RIVAL_LASH = 420;
const RIVAL_REST = 1.1;
const RIVAL_DRIFT = 18;
const RIVAL_AWAY = 3.5;

export function spawnRival(swamp, variant = 0) {
  const p = randomPoint(swamp.terrain, ['mud', 'moss'], {
    x: swamp.frog.x,
    y: swamp.frog.y,
    r: 500
  });
  if (!p) return;
  const c = createCreature(swamp, 'rival', p.x, p.y);
  // Each rival wears its own colour, from its own frames.
  const anim = `rival-hop-${variant % 3}`;
  if (ANIMS.has(anim)) {
    c.sprite.play(anim);
  } else {
    c.sprite.setTexture(`rival-${variant % 3}-0`);
  }
  Object.assign(c, { phase: 'wander', phaseT: RIVAL_DRIFT, tongue: null });
  swamp.creatures.push(c);
}

// It lashes at the nearest bug it can see, and the bug is gone when the tip of
// its tongue reaches it.
function lashBug(swamp, c) {
  const s = c.sprite;
  let best = null;
  let bestD = RIVAL_TONGUE;
  for (const b of swamp.creatures) {
    if ((b.kind !== 'fly' && b.kind !== 'dragonfly') || b.dead || b.grabbed) continue;
    const d = Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, s.x, s.y);
    if (d > bestD) continue;
    // It cannot see a bug a frog hidden under the water is going for.
    if (swamp.hidden()) {
      const fd = Phaser.Math.Distance.Between(b.sprite.x, b.sprite.y, swamp.frog.x, swamp.frog.y);
      if (fd < d) continue;
    }
    bestD = d;
    best = b;
  }
  if (!best) return false;
  c.tongue = {
    bug: best,
    angle: Phaser.Math.Angle.Between(s.x, s.y, best.sprite.x, best.sprite.y),
    len: 0,
    reach: bestD + 8,
    phase: 'out'
  };
  return true;
}

// The rival's own tongue, let out after the bug and drawn back again.
function rivalTongue(swamp, c, dt) {
  const t = c.tongue;
  const s = c.sprite;
  const g = swamp.rivalTongueGfx;
  const m = { x: s.x + Math.cos(t.angle) * 10, y: s.y + Math.sin(t.angle) * 10 };
  if (t.phase === 'out') {
    t.len = Math.min(t.reach, t.len + RIVAL_LASH * dt);
    if (t.len >= t.reach) t.phase = 'back';
  } else {
    t.len -= RIVAL_LASH * dt;
    if (t.len <= 0) {
      c.tongue = null;
      c.cool = RIVAL_REST;
      return;
    }
  }
  const tip = { x: m.x + Math.cos(t.angle) * t.len, y: m.y + Math.sin(t.angle) * t.len };
  // The tip takes the bug it was after, and the bug is gone.
  const b = t.bug;
  if (
    t.phase === 'out' &&
    b &&
    !b.dead &&
    Phaser.Math.Distance.Between(tip.x, tip.y, b.sprite.x, b.sprite.y) < 15
  ) {
    b.dead = true;
    swamp.tweens.add({
      targets: b.sprite,
      alpha: 0,
      scale: b.sprite.scale * 0.8,
      duration: 200,
      onComplete: () => b.sprite.destroy()
    });
    t.phase = 'back';
  }
  g.lineStyle(2.5, 0xff6f8e, 0.9);
  g.lineBetween(m.x, m.y, tip.x, tip.y);
  g.fillStyle(0xff9fb4, 1);
  g.fillCircle(tip.x, tip.y, 3);
}

function rival(swamp, c, dt) {
  const frog = swamp.frog;
  // With its tongue out it holds still, so the lash reads as a lash.
  if (c.tongue) {
    rivalTongue(swamp, c, dt);
    return;
  }
  // It hops about at an easy pace, well short of the frog's own speed.
  const pace = SPEED[terrainAt(swamp.terrain, c.sprite.x, c.sprite.y)];
  c.phaseT -= dt;
  if (c.phase !== 'drift' && c.phaseT <= 0) {
    // It drifts away from the frog to another stretch of the swamp.
    c.phase = 'drift';
    c.phaseT = RIVAL_AWAY;
    c.timer = RIVAL_AWAY;
    aim(c, 2 * c.sprite.x - frog.x, 2 * c.sprite.y - frog.y, c.def.speed * pace);
    hopPulse(swamp, c);
  } else if (c.phase === 'drift' && c.phaseT <= 0) {
    c.phase = 'wander';
    c.phaseT = RIVAL_DRIFT;
    c.timer = 0;
  } else if (c.phase !== 'drift' && c.timer <= 0) {
    wander(c, pace);
    hopPulse(swamp, c);
  }
  move(swamp, c, dt);
  c.sprite.rotation = Math.atan2(c.vy, c.vx) + Math.PI / 2;
  // Between hops it looks for a bug to lash at, a few times a second.
  if (c.cool <= 0) {
    c.cool = 0.25;
    if (lashBug(swamp, c)) {
      c.vx = 0;
      c.vy = 0;
    }
  }
}

// A small stretch and settle, so a rival reads as hopping rather than gliding.
function hopPulse(swamp, c) {
  swamp.tweens.add({ targets: c.sprite, scale: c.sprite.scale * 1.18, duration: 130, yoyo: true });
}

// The nearest thing a predator can go for: the frog, or a rival frog out in the
// open. A frog hidden in a bush or under the water is not a target.
function nearestPrey(swamp, c, range) {
  let best = null;
  let bestD = range;
  const frog = swamp.frog;
  if (!swamp.hidden()) {
    const d = Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, frog.x, frog.y);
    if (d < bestD) {
      bestD = d;
      best = { x: frog.x, y: frog.y, rival: null };
    }
  }
  // Only the rivals are worth searching, not the whole swamp.
  for (const o of swamp.rivalList || []) {
    if (o === c || o.dead || o.hp <= 0) continue;
    const d = Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, o.sprite.x, o.sprite.y);
    if (d < bestD) {
      bestD = d;
      best = { x: o.sprite.x, y: o.sprite.y, rival: o };
    }
  }
  return best;
}

// A bite lands on the frog or on a rival frog, whichever the predator caught.
function bitePrey(swamp, prey, n) {
  if (prey.rival) hurtRival(swamp, prey.rival);
  else swamp.hurt(n);
}

// A rival frog bitten by a predator flinches, and after a few bites it is gone.
function hurtRival(swamp, r) {
  r.hp -= 1;
  flinch(swamp, r);
  if (r.hp > 0) return;
  r.dead = true;
  swamp.tweens.killTweensOf(r.sprite);
  swamp.tweens.add({
    targets: r.sprite,
    alpha: 0,
    scale: 0.8,
    duration: 300,
    onComplete: () => r.sprite.destroy()
  });
}

// A turtle walks the mud and moss and paddles the water, very slowly, and bites
// hard if it catches the frog. It has no tongue to reach with: it has to close on
// it first, and then it rests a moment before it can bite again.
const TURTLE_SEEK = 300;
const TURTLE_PACE = 12;
// In the water it paddles slower than it walks, carrying its shell.
const TURTLE_SWIM = 0.7;
const TURTLE_REACH = 22;
const TURTLE_BITE = 30;
const TURTLE_BITE_TIME = 0.3;
const TURTLE_REST = 1.2;

export function spawnTurtle(swamp, x, y) {
  const c = createCreature(swamp, 'turtle', x, y);
  Object.assign(c, { phase: 'wait', phaseT: 0 });
  return c;
}

function turtle(swamp, c, dt, dist) {
  const s = c.sprite;
  c.phaseT -= dt;
  if (c.phase === 'bite') {
    if (c.phaseT <= 0) c.phase = 'wait';
    return;
  }
  // It is slowest in the water, where it paddles under the weight of its shell.
  const wet = isWater(terrainAt(swamp.terrain, s.x, s.y));
  const pace = wet ? TURTLE_PACE * TURTLE_SWIM : TURTLE_PACE;
  // It goes at the nearest frog, slowly, over the land or through the water.
  const prey = nearestPrey(swamp, c, TURTLE_SEEK);
  if (prey && c.cool <= 0) {
    const a = Phaser.Math.Angle.Between(s.x, s.y, prey.x, prey.y);
    s.rotation = a;
    const reach = Phaser.Math.Distance.Between(s.x, s.y, prey.x, prey.y);
    if (reach > TURTLE_REACH) {
      // One slow step, on whatever ground it is on: the mud, the moss, the
      // shallows or the deep water.
      const step = Math.min(reach - TURTLE_REACH, pace * dt);
      const nx = s.x + Math.cos(a) * step;
      const ny = s.y + Math.sin(a) * step;
      if (nx > 0 && nx < WORLD_W && ny > 0 && ny < WORLD_H) {
        s.x = nx;
        s.y = ny;
      }
      c.timer = 2;
      return;
    }
    // Close enough: it bites hard, then rests before the next one.
    c.phase = 'bite';
    c.phaseT = TURTLE_BITE_TIME;
    c.cool = TURTLE_REST;
    if (!swamp.isAirborne()) bitePrey(swamp, prey, TURTLE_BITE);
    swamp.tweens.add({ targets: s, scale: s.scale * 1.2, duration: 90, yoyo: true });
    return;
  }
  // Nothing to go for, it wanders very slowly over the land and the water.
  if (c.timer <= 0) wander(c, 0.25);
  move(swamp, c, dt);
}

// Mosquitoes hang in the air in clouds that drift across the swamp. A cloud is
// thick over the water and thin over the dry ground, and each mosquito gives a
// tiny bite to the frog it lands on.
const MOSQUITO_CLOUDS = 6;
export const MOSQUITO_PER_CLOUD = 10;
const MOSQUITO_THICK = 26;
const MOSQUITO_THIN = 110;
const MOSQUITO_BITE = 1;
const MOSQUITO_BITE_EVERY = 1;

export function spawnMosquitoes(swamp) {
  swamp.mosquitoClouds = [];
  for (let i = 0; i < MOSQUITO_CLOUDS; i++) {
    const p = randomPoint(swamp.terrain, ['shallow', 'deep'], {
      x: swamp.frog.x,
      y: swamp.frog.y,
      r: 500
    });
    if (!p) continue;
    const cloud = {
      x: p.x,
      y: p.y,
      heading: Math.random() * Math.PI * 2,
      speed: 14
    };
    swamp.mosquitoClouds.push(cloud);
    for (let j = 0; j < MOSQUITO_PER_CLOUD; j++) addMosquito(swamp, cloud);
  }
}

// A new mosquito drifts into a cloud, at its own place in it.
export function addMosquito(swamp, cloud) {
  const spot = Math.random() * Math.PI * 2;
  const r = MOSQUITO_THICK * Math.sqrt(Math.random());
  const x = cloud.x + Math.cos(spot) * r;
  const y = cloud.y + Math.sin(spot) * r;
  const c = createCreature(swamp, 'mosquito', x, y);
  c.cloud = cloud;
  c.spot = spot;
  swamp.creatures.push(c);
}

function mosquito(swamp, c, dt, dist) {
  const cloud = c.cloud;
  if (!cloud) {
    if (c.timer <= 0) wander(c);
    move(swamp, c, dt);
    return;
  }
  // Its place in the cloud: tight over the water, loose over the dry ground.
  const wet = isWater(terrainAt(swamp.terrain, cloud.x, cloud.y));
  const spread = wet ? MOSQUITO_THICK : MOSQUITO_THIN;
  aim(c, cloud.x + Math.cos(c.spot) * spread, cloud.y + Math.sin(c.spot) * spread, c.def.speed);
  move(swamp, c, dt);
  // A tiny bite of health when one lands on the frog.
  if (dist < 22) {
    if (c.biteT === undefined) c.biteT = MOSQUITO_BITE_EVERY;
    c.biteT -= dt;
    if (c.biteT <= 0) {
      c.biteT = MOSQUITO_BITE_EVERY;
      swamp.damage(MOSQUITO_BITE);
    }
  }
}

const AI = {
  fly: flier,
  dragonfly: flier,
  firefly: flier,
  beetle: flier,
  leech,
  snake,
  gator,
  bullfrog,
  heron,
  duck,
  duckling,
  rival,
  turtle,
  mosquito
};

export function stepCreature(swamp, c, dt) {
  if (c.grabbed || c.dead) return;
  // Below the surface the frog is hidden, so nothing in the swamp can find it.
  const dist = swamp.hidden()
    ? Infinity
    : Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, swamp.frog.x, swamp.frog.y);
  c.timer -= dt;
  c.cool -= dt;
  AI[c.kind](swamp, c, dt, dist);
  // Anything on the ground is sorted by its y with the trees and the frog, so
  // it is drawn behind what is above it. The fliers stay over everything.
  if (c.def.depth < 30) c.sprite.setDepth(worldDepth(c.sprite.y));
  if (c.kind === 'firefly') glow(swamp, c, dt);
}

function flinch(swamp, c) {
  c.sprite.setTint(0xff7070);
  swamp.time.delayedCall(140, () => {
    if (!c.sprite.active) return;
    // A creature with a colour of its own keeps it after flinching.
    if (c.tint) c.sprite.setTint(c.tint);
    else c.sprite.clearTint();
  });
}

// The tongue touched a creature. A lash that was wound up hits harder than a
// quick flick: a fully wound one does two hits' worth of damage. The lash bought
// with gems at the pause screen adds a hit for each of its levels, and every
// bullfrog the run takes out makes the lash bite a little harder of its own, so
// the frog grows in strength as it grows in size and health. Returns 'grab' when
// the tongue can hold it, or 'hurt' when it only wounded it.
export function tongueHit(swamp, c, wound = 0) {
  const upgrades = (swamp.state && swamp.state.upgrades) || {};
  const level = (swamp.state && swamp.state.bossLevel) || 1;
  const grown = Math.floor((level - 1) / 5);
  const hits = 1 + Math.round(Phaser.Math.Clamp(wound, 0, 1)) + (upgrades.bite || 0) + grown;
  c.hp -= hits;
  // A heavy lash lands heavily, and the swamp shows it.
  if (hits > 1) {
    swamp.cameras.main.shake(90, 0.004);
    haptic('impact');
  }
  if (c.kind === 'gator' || c.kind === 'bullfrog') {
    flinch(swamp, c);
    if (c.hp <= 0) {
      c.dead = true;
      // Felling the bullfrog clears the swamp's alert: it comes back later,
      // bigger, stronger and in another colour.
      if (c.kind === 'bullfrog') {
        swamp.bossDefeated();
        sfx.bossDown();
      }
      swamp.award(c.def.points, c.sprite.x, c.sprite.y);
      // Big creatures leave gems behind for the tongue upgrades, and the second
      // bullfrog carries twice as many as the first.
      swamp.dropGems(c.sprite.x, c.sprite.y, c.kind === 'bullfrog' ? c.gems || 5 : 2);
      swamp.tweens.add({
        targets: c.sprite,
        alpha: 0,
        scale: c.sprite.scale * 1.6,
        duration: 400,
        onComplete: () => c.sprite.destroy()
      });
    }
    return 'hurt';
  }
  if (c.kind === 'duck') {
    flinch(swamp, c);
    if (c.hp > 0) return 'hurt';
    c.dead = true;
    swamp.award(c.def.points, c.sprite.x, c.sprite.y);
    swamp.dropGems(c.sprite.x, c.sprite.y, 2);
    swamp.tweens.add({
      targets: c.sprite,
      alpha: 0,
      scale: c.sprite.scale * 1.6,
      duration: 400,
      onComplete: () => c.sprite.destroy()
    });
    return 'hurt';
  }
  if (c.kind === 'turtle') {
    flinch(swamp, c);
    if (c.hp > 0) return 'hurt';
    // Two hits fell it, and it leaves two gems behind.
    c.dead = true;
    swamp.award(c.def.points, c.sprite.x, c.sprite.y);
    swamp.dropGems(c.sprite.x, c.sprite.y, 2);
    swamp.tweens.add({
      targets: c.sprite,
      alpha: 0,
      scale: c.sprite.scale * 1.4,
      duration: 400,
      onComplete: () => c.sprite.destroy()
    });
    return 'hurt';
  }
  if (c.kind === 'heron') {
    if (c.hp > 0) {
      flinch(swamp, c);
      return 'hurt';
    }
    // Two hits and it takes wing, dropping gems as it goes.
    c.dead = true;
    swamp.award(c.def.points, c.sprite.x, c.sprite.y);
    swamp.dropGems(c.sprite.x, c.sprite.y, 3);
    flyOff(swamp, c);
    return 'hurt';
  }
  // A mosquito is never held on the tongue: the sweep swallows it outright.
  if (c.kind === 'mosquito') return 'grab';
  if (c.hp > 0) {
    flinch(swamp, c);
    return 'hurt';
  }
  return 'grab';
}

// The creature reached the frog's mouth and is swallowed.
export function eatCreature(swamp, c) {
  const def = c.def;
  c.dead = true;
  swamp.state.eaten += 1;
  // The swamp's challenge keeps count of what the frog is asked to eat.
  swamp.challengeEaten(c.kind);
  swamp.swallow(def.points, c.sprite.x, c.sprite.y);
  if (c.kind === 'snake') swamp.dropGems(c.sprite.x, c.sprite.y, 1);
  if (c.kind === 'duckling') {
    // Taking a duckling is worth a gem and rouses the duck.
    swamp.dropGems(c.sprite.x, c.sprite.y, 1);
    swamp.rouseDuck();
  }
  swamp.heal(def.heal);
  // A swarm is a cloud of tiny bites, so mosquitoes make one shimmer for the
  // whole mouthful, played by the tongue's sweep, rather than a gulp each.
  if (c.kind !== 'mosquito') {
    haptic('gulp');
    sfx.gulp();
  }
  swamp.tweens.add({
    targets: c.sprite,
    x: swamp.frog.x,
    y: swamp.frog.y,
    scale: c.sprite.scale * 0.4,
    alpha: 0,
    duration: 160,
    onComplete: () => c.sprite.destroy()
  });
}
