// The swamp: a free-roaming bog with the frog, its ground, scenery and creatures.
// It reads the intent the controls write, and keeps the state the HUD shows.
import { intent, isTouch, uiScale, bandHeight, onPauseButton } from '../intent.js';
import { fitCamera } from '../sharp.js';
import {
  TILE,
  COLS,
  ROWS,
  WORLD_W,
  WORLD_H,
  SPEED,
  buildTerrain,
  terrainAt,
  isWater,
  isLand,
  worldDepth,
  randomPoint,
  frogScale
} from '../world.js';
import {
  createCreature,
  stepCreature,
  tongueHit,
  eatCreature,
  fadeAway,
  spawnBullfrog,
  spawnHeron,
  spawnDuck,
  addDuckling,
  DUCKLINGS,
  spawnRival,
  spawnTurtle,
  spawnMosquitoes,
  addMosquito,
  MOSQUITO_PER_CLOUD
} from '../creatures.js';
import { loadBest, saveBest, recordRun, loadRecords, frogTexture, frogSkin } from '../scores.js';
import { SKINS } from '../skins.js';
import { rankFor } from '../ranks.js';
import { ANIMS } from '../art.js';
import { MAX_LEVEL, MAX_LURE, upgradeCost, lureCost } from '../upgrades.js';
import { LESSONS, GROUND_LESSON, tutorialOn, finishTutorial } from '../tutorial.js';
import { pickGoal } from '../challenge.js';
import { setSeed, clearSeed } from '../seed.js';
import { dailySeed, saveDaily } from '../daily.js';
import { requestReward } from '../rewards.js';
import { resetRunRegistry } from '../run.js';
import { addBonusGems, takeBonusGems } from '../bonus.js';
import { haptic } from '../haptics.js';
import { sfx, loops } from '../sound.js';

const FONT = '-apple-system, system-ui, sans-serif';
const TONGUE_RANGE = 200;
// How far the snout is from the middle of the frog, at its own size: the tongue
// leaves the mouth from there, scaled with the frog as it grows.
const MOUTH = 20;
// Holding the lash winds the tongue back for up to CHARGE_TIME seconds. A fully
// wound lash reaches CHARGE_REACH times as far and flies as much faster, and it
// takes CHARGE_COOL seconds longer to come back to the mouth. The hum of the
// wind-up starts once it has been held past CHARGE_WAKE, so a quick tap of the
// button is still just a lash.
const CHARGE_TIME = 0.9;
const CHARGE_REACH = 1.2;
const CHARGE_COOL = 0.45;
const CHARGE_WAKE = 0.2;
// A hop drives the frog in one direction for HOP_TIME seconds at HOP_SPEED times
// its walking speed, and it cannot hop again for HOP_COOL seconds. Held down, the
// hop winds back for up to HOP_WIND seconds: a wound one leaps longer, faster and
// for longer, and takes HOP_CHARGE_COOL seconds more before the next, so the
// frog cannot leap across the swamp without paying for it.
const HOP_TIME = 0.32;
const HOP_COOL = 0.9;
const HOP_SPEED = 2.4;
const HOP_WIND = 0.8;
const HOP_CHARGE_TIME = 0.3;
const HOP_CHARGE_COOL = 0.5;
const HOP_CHARGE_SPEED = 1.2;
// The hop hums and shows its ring once it has been held past this, so a quick
// tap of its button is still the quick hop it always was.
const HOP_WAKE = 0.22;
const ALL_GROUND = ['mud', 'moss', 'shallow', 'deep'];
// Every level the frog reaches brings a few more of these, so the swamp grows
// harder as the run goes on; the food it feeds on grows too, but far slower, so
// the swamp still feeds everyone. The herons, the worst of them, stop at eight.
const PREDATOR_KINDS = new Set(['leech', 'snake', 'gator', 'turtle', 'heron']);
const FOOD_KINDS = new Set(['fly', 'dragonfly', 'firefly', 'beetle']);
const PREDATOR_GROWTH = 0.01;
const FOOD_GROWTH = 0.005;
const HERON_MAX = 8;
const PHASE_SECONDS = 120;
const FADE_MS = 4000;
const NIGHT_FIREFLIES = 112;
// Seconds before another heron flies back in somewhere else, and how many stand
// in the swamp at once, so one is never far off.
const HERON_RETURN = 20;
const HERONS = 4;
// Rain eases in and out over WEATHER_FADE_MS, and the drops drawn over the view.
const WEATHER_FADE_MS = 2500;
const RAIN_DROPS = 120;
// Diving keeps the frog under for about eight seconds before it loses health.
const BREATH_DRAIN = 12;
const BREATH_REFILL = 20;
const BREATH_HURT = 14;
const DIVE_SPEED = 0.55;
// Logs drift slowly, and the frog climbs on when it swims into one. A log
// carries the frog faster than it can swim, even through the shallows.
const LOGS = 32;
const LOG_SPEED = 130;
const LOG_HALF = 46;
const LOG_GRAB = 30;
const RIDE_STEP = 130;
// Swallowing within CHAIN_SECONDS of the last raises the chain, up to 5 times.
const CHAIN_SECONDS = 4;
const CHAIN_MAX = 5;
// Rivals in different colours, and the seconds before a felled duck comes back.
const RIVAL_VARIANTS = [0, 1, 2];
const DUCK_RETURN = 25;
const RESPAWN_SECONDS = 3;
// Seconds before a felled bullfrog comes back, bigger and in a new spot: long
// enough has to pass to count down, but it comes back quickly.
const BOSS_RETURN = 10;
// Each level the frog grows a little, up to a cap of its own, and its health tops
// out higher, up to a cap too. The health is not refilled when a level ends: the
// frog has to regain it before the next. Its art is drawn at twice the size it is
// shown at, so it stays sharp.
const FROG_HEALTH = 10;
const FROG_HEALTH_MAX = 220;
const maxHealthFor = (level) => Math.min(100 + FROG_HEALTH * (level - 1), FROG_HEALTH_MAX);
// Snapping turtles walk the mud and moss very slowly.
const TURTLES = 15;
// A healing lily opens in the shallows now and then, one at a time.
const BLOOM_HEAL = 30;
const BLOOM_RETURN = [14, 26];
// Down to the last life, a golden lily opens somewhere in the water, and picking
// it gives a life back. It opens one to four screens from the frog's spot, so it
// is out of sight and in water it has to be searched for: nothing ever points
// the way to it, and it never shows on the minimap.
const LIFE_LILY_MIN = 320;
const LIFE_LILY_MAX = 900;
// The firefly lure draws food from this far, and further with each level.
const LURE_RADIUS = 240;
const LURE_WIDEN = 110;
// The lure burns out this many seconds after it is lit, and must be bought again.
const LURE_SECONDS = 60;

// What lives where. `on` is the ground it spawns on; `clear` keeps it away from the frog's start.
// The counts fill the whole map at the same density as the smaller swamp did.
const PLAN = [
  { kind: 'fly', count: 288, on: ALL_GROUND },
  { kind: 'dragonfly', count: 96, on: ALL_GROUND },
  { kind: 'firefly', count: 80, on: ALL_GROUND },
  // Beetles are rare: a few in each swamp, worth seeking out for their health.
  { kind: 'beetle', count: 24, on: ALL_GROUND },
  { kind: 'leech', count: 100, on: ['deep'] },
  { kind: 'snake', count: 45, on: ['mud', 'moss'], clear: 200 },
  { kind: 'gator', count: 35, on: ['shallow', 'deep'], clear: 300 }
];

export class SwampScene extends Phaser.Scene {
  constructor() {
    super('Swamp');
  }

  create() {
    this.ready = false;
    // A Daily Swamp is dealt from the day's seed, so its ground, its creatures
    // and its weather are the same for everyone playing it that day. Every other
    // run asks the device for its own random, so it is different every time.
    this.daily = !!this.registry.get('daily');
    // The day the day's swamp was dealt from: a run started before midnight and
    // finished after it is still that day's run, and its score is kept for that
    // day rather than for the one it was finished on.
    this.dailyDay = this.daily ? this.registry.get('seed') || dailySeed() : 0;
    if (this.daily) setSeed(this.dailyDay);
    else clearSeed();
    this.terrain = buildTerrain(this.daily);
    // Three lives per run. A life spent keeps the run's progress, and the
    // bullfrog's level, so the run only restarts at level one once they are gone.
    if (this.registry.get('lives') === undefined) this.registry.set('lives', 3);
    if (this.registry.get('bossLevel') === undefined) this.registry.set('bossLevel', 1);
    const kept = this.registry.get('score') || 0;
    this.registry.remove('score');
    const level = this.registry.get('bossLevel');
    // The bonus gems a reward at the end of an earlier run saved are taken as
    // this run starts, and the saving is cleared with them, so the reward is
    // given once and the run spends them as its own.
    const bonus = takeBonusGems();
    this.state = {
      health: maxHealthFor(level),
      maxHealth: maxHealthFor(level),
      score: kept,
      over: false,
      paused: false,
      phase: 'day',
      phaseTime: PHASE_SECONDS,
      night: 0,
      best: loadBest(),
      newBest: false,
      // Gems and the upgrades bought with them last for this run only, and the
      // bonus gems a reward saved for it are spent with them.
      gems: (this.registry.get('gems') || 0) + bonus,
      upgrades: this.registry.get('upgrades') || { reach: 0, return: 0, grab: 0, bite: 0 },
      // What the run is tallied as, for the summary when the frog dies.
      gemsFound: 0,
      eaten: 0,
      runTime: 0,
      // The rank the finished run earned, worked out when it ends.
      rank: 0,
      lives: this.registry.get('lives'),
      // The weather clears and rains on its own, by day or by night.
      weather: 'clear',
      weatherTime: Phaser.Math.Between(40, 70),
      rain: 0,
      // Below the surface, and tucked into a bush, the frog is out of sight.
      diving: false,
      inBush: false,
      // The breath meter runs down while the frog is under.
      breath: 100,
      // Quick swallowing raises a chain that multiplies the points.
      chain: 0,
      chainTime: 0,
      // The firefly lure the frog carries, from the pause screen: its level.
      lure: 0,
      // Seconds left before the lit lure burns out.
      lureTime: 0,
      // How far the lash is wound up, 0 to 1, which the on-screen button shows.
      charge: 0,
      // How far the hop is wound up, 0 to 1, which its own button shows.
      hopCharge: 0,
      // The two optional rewards of the run, each offered once: a heart given
      // back when the run is over, and the gems it gathered saved for the next.
      reviveUsed: false,
      bonusUsed: false,
      // Each bullfrog felled raises the level of the next one.
      bossLevel: level
    };
    this.hopTimer = 0;
    this.hopCool = 0;
    this.hopDir = 0;
    // How far the next hop is wound, whether it is being held hard enough to
    // hum, and how fast and how long the leap it has wound will be.
    this.hopWound = 0;
    this.windingHop = false;
    this.hopFull = false;
    this.hopSpeed = HOP_SPEED;
    // The guided first run: the lesson being taught, or -1 once there is nothing
    // left to teach. It must be set before the creatures are placed, since the
    // swamp keeps its predators away until the ground has been taught.
    // The guided first run is taught in a swamp of the player's own: the day's
    // swamp is dealt as it is, with no lesson card over it.
    this.lesson = !this.daily && tutorialOn() ? (this.registry.get('lesson') ?? 0) : -1;
    this.lessonTime = 0;
    this.lessonWater = false;
    this.lessonLand = false;
    // The challenge of this swamp: one short goal, shown under the score, and
    // picked again whenever a level begins. The guided first run is left to its
    // lessons, and its first goal is picked when the last lesson is done.
    this.challenge = null;
    this.challengeLast = '';
    if (this.lesson < 0) this.newChallenge();
    this.tongueCool = 0;
    this.tongue = null;
    // The lash's wind-up: how far it is wound, and whether it has been held
    // long enough to hum and to be fully wound.
    this.charge = 0;
    this.winding = false;
    this.woundFull = false;
    this.gemDrops = [];
    this.heronTimer = 0;
    this.duck = null;
    this.duckTimer = 0;
    this.splashes = [];
    this.splashCool = 0;
    this.logs = [];
    this.rideLog = null;
    this.ride = 0;
    this.spawnTimer = 0;
    this.duckReturn = 0;
    this.bossTimer = 0;
    // Whether the bullfrog of this level has been in sight yet: the challenge of
    // felling it from the water is only watched from that moment on.
    this.bossSeen = false;
    this.bloom = null;
    // The golden lily: only ever open while the frog is down to its last life.
    this.lifeLily = null;
    this.lifeLilyT = 0;
    // The first lily opens a little after the run starts.
    this.bloomTimer = Phaser.Math.Between(6, 12);
    this.drops = [];
    for (let i = 0; i < RAIN_DROPS; i++) {
      this.drops.push({ x: Math.random(), y: Math.random() });
    }
    this.facing = -Math.PI / 2;
    // A finger held on the swamp taps or winds the lash: the pointer holding it,
    // and whether it is still down, so a held tap charges the tongue and letting
    // it go sends it out toward the spot it was holding.
    this.aimId = null;
    this.aimHeld = false;
    // How long before the reeds the frog is pushing through are heard again.
    this.rustleCool = 0;
    // The lure the frog carries, once one is bought at the pause screen.
    this.lureSprite = this.add.image(0, 0, 'lure').setDepth(61).setVisible(false);
    this.tweens.add({
      targets: this.lureSprite,
      scale: 1.2,
      alpha: 0.75,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    // Everything planted on the ground, kept so what is off screen can be hidden.
    this.scenery = [];
    this.cullTimer = 0;
    // The clouds of mosquitoes, which drift across the swamp.
    this.mosquitoClouds = [];
    // The frog's wake, ripples left behind it in open water.
    this.wakes = [];
    this.wakeCool = 0;
    this.wakeGfx = this.add.graphics().setDepth(1);
    // The eye bumps of a frog under the water, and the rings spreading from
    // where it went under: the only parts of it left above the surface.
    this.eyeGfx = this.add.graphics().setDepth(6);
    this.diveCool = 0;
    // The wind-up of a hop, drawn at the frog's feet while its button is held.
    this.hopGfx = this.add.graphics().setDepth(7);

    // A tone between the mud and the deep water, so the ground's soft edges at
    // the very edge of the world fade into something that belongs there.
    this.cameras.main.setBackgroundColor('#2c4a44');
    this.drawGround();
    // Darkens everything standing on the ground — the scenery, the creatures and
    // the frog, which are all sorted into the band below depth 19 by their y. The
    // flying bugs sit above it, so they stay bright at night.
    this.nightShade = this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x0a1030, 0).setOrigin(0).setDepth(19);
    // Rain darkens the ground as well, and its drops fall over the whole view. The
    // drops are drawn in the swamp's own space, like everything else the camera
    // shows: a picture pinned to the screen would be the camera's own zoom away
    // from covering it, since the view is drawn at the screen's density.
    this.rainShade = this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x0c1a22, 0).setOrigin(0).setDepth(19);
    this.rainGfx = this.add.graphics().setDepth(30);
    this.splashGfx = this.add.graphics().setDepth(21);
    this.placeScenery();
    this.spawnLogs();
    // The skin the frog wears for the whole of this swamp, read once as it
    // starts: the still pose and every animation frame are both taken from it, so
    // the frog can never be one colour standing still and another moving — not
    // even when a reward gives the run back after it has been recorded.
    this.skinPrefix = frogSkin().prefix;
    this.frogStill = frogTexture();
    this.createFrog();
    this.placeCreatures();
    this.tongueGfx = this.add.graphics().setDepth(25);
    // The rivals' own tongues, drawn into this each frame.
    this.rivalTongueGfx = this.add.graphics().setDepth(25);

    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.layout(this.scale.gameSize);
    // The follow eases toward the frog, and the view used for culling is only
    // refreshed when the camera renders. Sit on the frog and refresh that view
    // first, or the opening cull hides the ground under the frog.
    this.cameras.main.centerOn(this.frog.x, this.frog.y);
    this.cameras.main.startFollow(this.frog, true, 0.12, 0.12);
    this.cameras.main.preRender();
    this.scale.on('resize', this.layout, this);
    this.input.on('pointerdown', this.onTap, this);
    this.input.on('pointermove', this.onDrag, this);
    this.input.on('pointerup', this.onRelease, this);
    this.events.once('shutdown', this.onShutdown, this);
    // Hide what is far off screen straight away, so the first frame is light.
    this.cullScenery();

    if (!this.scene.isActive('Hud')) this.scene.launch('Hud');
    // The rain and swim loops are made once the run is under way.
    loops.start();
    this.ready = true;
  }

  onShutdown() {
    this.ready = false;
    this.scale.off('resize', this.layout, this);
    this.input.off('pointerdown', this.onTap, this);
    this.input.off('pointermove', this.onDrag, this);
    this.input.off('pointerup', this.onRelease, this);
    // A finger that was winding a lash up leaves with the swamp, so the tap it
    // was holding is never taken for a lash in the swamp that comes after.
    this.aimId = null;
    this.aimHeld = false;
    // The rain and swim loops belong to the swamp, so they go quiet with it, and
    // the day's seed goes with them: nothing else on the device is dealt from it.
    loops.setRain(0);
    loops.setSwim(0);
    clearSeed();
  }

  layout({ width, height }) {
    // The band at the foot is the panel's own size, the same one the HUD keeps
    // its controls in, so the swamp is never seen under them. The camera draws
    // that part of the panel at the screen's own density, so the world view is
    // still about 560 px tall however many pixels are drawn with.
    const viewH = height - (isTouch() ? bandHeight(width) : 0);
    const cam = this.cameras.main;
    fitCamera(cam, width, viewH, Phaser.Math.Clamp(viewH / 560, 0.55, 1.8));
  }

  // The ground is drawn a texture at a time rather than a tile at a time, so the
  // renderer batches the whole swamp into a handful of draws. Every tile is kept
  // so the ones far off screen can be hidden. Each tile is drawn a little larger
  // than its cell, so its feathered edges overlap its neighbours and the ground
  // colours blend where one kind meets another.
  drawGround() {
    this.tiles = [];
    const types = ['mud', 'moss', 'shallow', 'deep'];
    for (const t of types) {
      for (let v = 0; v < 4; v++) {
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (this.terrain[r][c] !== t) continue;
            if (Phaser.Math.Between(0, 3) !== v) continue;
            const img = this.add
              .image(c * TILE + TILE / 2, r * TILE + TILE / 2, `tile-${t}-${v}`)
              .setScale(1.35)
              .setDepth(-10);
            this.tiles.push(img);
          }
        }
      }
    }
  }

  placeScenery() {
    const clearing = { x: WORLD_W / 2, y: WORLD_H / 2, r: 160 };
    this.obstacles = this.physics.add.staticGroup();
    // The scenery fills the larger map at the density of the smaller one.
    this.trees = [];
    for (let i = 0; i < 900; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss'], clearing);
      if (!p) continue;
      // A whole tree of one of a few kinds, sorted by its base so the frog can
      // pass behind it. Its picture is lifted so the foot of its trunk stands on
      // the spot it grew in.
      const scale = Phaser.Math.FloatBetween(0.85, 1.25);
      const tree = this.add
        .image(p.x, p.y - 56 * scale, `tree-${Phaser.Math.Between(0, 3)}`)
        .setDepth(worldDepth(p.y))
        .setScale(scale);
      this.obstacles.create(p.x, p.y, 'trunk').setVisible(false);
      this.trees.push(p);
      this.scenery.push(tree);
    }
    // Reeds, cattails, ferns and their flowers, kept so the frog's passing can
    // bend them: every one of them leans away and springs back.
    this.reeds = [];
    this.pads = [];
    for (let i = 0; i < 2100; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss', 'shallow']);
      if (!p) continue;
      const scale = Phaser.Math.FloatBetween(0.8, 1.3);
      const reed = this.add
        .image(p.x, p.y - 37 * scale, `reed-${Phaser.Math.Between(0, 2)}`)
        .setDepth(2)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.24, 0.24));
      reed.restRot = reed.rotation;
      reed.sway = 0;
      reed.lean = 0;
      this.reeds.push(reed);
      this.scenery.push(reed);
    }
    for (let i = 0; i < 520; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss'], { ...clearing, r: 120 });
      if (!p) continue;
      const scale = Phaser.Math.FloatBetween(0.7, 1.3);
      const fern = this.add
        .image(p.x, p.y - 22 * scale, 'fern')
        .setDepth(2)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.3, 0.3));
      fern.restRot = fern.rotation;
      fern.sway = 0;
      fern.lean = 0;
      this.reeds.push(fern);
      this.scenery.push(fern);
    }
    for (let i = 0; i < 700; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss']);
      if (!p || this.nearTree(p, 30)) continue;
      const scale = Phaser.Math.FloatBetween(0.8, 1.3);
      const flower = this.add
        .image(p.x, p.y - 15.5 * scale, 'flower')
        .setDepth(2)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.25, 0.25));
      flower.restRot = flower.rotation;
      flower.sway = 0;
      flower.lean = 0;
      this.reeds.push(flower);
      this.scenery.push(flower);
    }
    // Lily pads float on the shallows and the deep water, each a little apart
    // from the others so they never pile up one on another. They are kept in
    // small grid cells, so finding the pads near a new one is quick.
    const taken = new Map();
    const CELL = 56;
    const near = (p) => {
      const gx = Math.floor(p.x / CELL);
      const gy = Math.floor(p.y / CELL);
      for (let y = gy - 1; y <= gy + 1; y++) {
        for (let x = gx - 1; x <= gx + 1; x++) {
          const list = taken.get(`${x},${y}`);
          if (!list) continue;
          for (const q of list) if (Math.hypot(q.x - p.x, q.y - p.y) < 54) return true;
        }
      }
      return false;
    };
    for (let i = 0; i < 1150; i++) {
      const p = randomPoint(this.terrain, ['shallow', 'deep']);
      if (!p || near(p)) continue;
      const key = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`;
      if (!taken.has(key)) taken.set(key, []);
      taken.get(key).push(p);
      const base = Phaser.Math.FloatBetween(0.85, 1.15);
      const pad = this.add
        .image(p.x, p.y, `lilypad-${Phaser.Math.Between(0, 1)}`)
        .setDepth(1)
        .setScale(base)
        .setRotation(Math.random() * Math.PI * 2);
      pad.dip = 0;
      pad.base = base;
      this.pads.push(pad);
      this.scenery.push(pad);
      if (Math.random() < 0.3) {
        this.scenery.push(this.add.image(p.x + 8, p.y - 6, 'lotus').setDepth(1));
      }
    }
    // Leafy bushes grow among the mud and moss, and the frog can push into one.
    // They keep clear of the trees, so a bush never covers a trunk or its crown.
    this.bushes = [];
    for (let i = 0; i < 440; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss'], { ...clearing, r: 240 });
      if (!p || this.nearTree(p)) continue;
      // Just above the frog at the same y, so pushing in sinks it into the leaves.
      // A bush of one of a few kinds, each a little different in size, its foot
      // standing on the spot it grew in.
      const base = Phaser.Math.FloatBetween(0.9, 1.2);
      const leaf = this.add
        .image(p.x, p.y - 32 * base, `bush-${Phaser.Math.Between(0, 2)}`)
        .setDepth(worldDepth(p.y) + 0.4)
        .setScale(base);
      this.bushes.push({ x: p.x, y: p.y, sprite: leaf, hide: 1, base });
      this.scenery.push(leaf);
    }
    // Tufts of grass and mossy stones dress the land, so the mud and the moss are
    // never bare, and dead branches lie half sunk at the water's edge.
    // A wash of the swamp's own colours goes over the whole of it, so the ground
    // flows from one colour to the next instead of reading as a grid of tiles.
    const tints = { mud: 0x6a5636, moss: 0x5c7638, shallow: 0x4a7f70, deep: 0x35626e };
    for (let i = 0; i < 520; i++) {
      const x = Phaser.Math.Between(0, WORLD_W);
      const y = Phaser.Math.Between(0, WORLD_H);
      const haze = this.add
        .image(x, y, 'haze')
        .setDepth(-9.5)
        .setTint(tints[terrainAt(this.terrain, x, y)])
        .setAlpha(Phaser.Math.FloatBetween(0.05, 0.12))
        .setScale(Phaser.Math.FloatBetween(2, 5));
      this.scenery.push(haze);
    }
    for (let i = 0; i < 1500; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss']);
      if (!p || this.nearTree(p, 40)) continue;
      const scale = Phaser.Math.FloatBetween(0.7, 1.4);
      const tuft = this.add
        .image(p.x, p.y - 12 * scale, 'grass')
        .setDepth(2)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.25, 0.25));
      this.scenery.push(tuft);
    }
    for (let i = 0; i < 160; i++) {
      const p = randomPoint(this.terrain, ['mud', 'moss']);
      if (!p || this.nearTree(p, 60)) continue;
      const scale = Phaser.Math.FloatBetween(0.8, 1.5);
      const stone = this.add
        .image(p.x, p.y - 11 * scale, 'stone')
        .setDepth(worldDepth(p.y) + 0.1)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.2, 0.2));
      this.scenery.push(stone);
    }
    for (let i = 0; i < 90; i++) {
      const p = randomPoint(this.terrain, ['mud', 'shallow']);
      if (!p) continue;
      const scale = Phaser.Math.FloatBetween(0.8, 1.3);
      const snag = this.add
        .image(p.x, p.y - 10 * scale, 'snag')
        .setDepth(worldDepth(p.y) + 0.1)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.7, 0.7));
      this.scenery.push(snag);
    }
    // Weeds stand under the water, dim below the surface.
    for (let i = 0; i < 600; i++) {
      const p = randomPoint(this.terrain, ['shallow', 'deep']);
      if (!p) continue;
      const scale = Phaser.Math.FloatBetween(0.8, 1.5);
      const weed = this.add
        .image(p.x, p.y - 21 * scale, 'weed')
        .setDepth(0.5)
        .setAlpha(0.6)
        .setScale(scale)
        .setRotation(Phaser.Math.FloatBetween(-0.3, 0.3));
      this.scenery.push(weed);
    }
    for (let i = 0; i < 64; i++) {
      const fog = this.add
        .image(Phaser.Math.Between(0, WORLD_W), Phaser.Math.Between(0, WORLD_H), 'fog')
        .setDepth(50)
        .setAlpha(0.7)
        .setScale(Phaser.Math.FloatBetween(1.2, 2));
      this.tweens.add({
        targets: fog,
        x: fog.x + Phaser.Math.Between(-160, 160),
        duration: Phaser.Math.Between(9000, 14000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  // The prefix of the chosen skin's textures: '' for the plain green frog, or
  // the skin's own, such as 'mottled-'. It is the very skin the still pose is
  // drawn in, so the frog moving and the frog standing still are never two
  // different frogs: a saved skin that has not been earned falls back the same
  // way in both.
  frogPrefix() {
    return this.skinPrefix;
  }

  // The texture of the frog in the skin the player picked on the title screen.
  frogKey() {
    return this.frogStill;
  }

  createFrog() {
    this.frog = this.physics.add.sprite(WORLD_W / 2, WORLD_H / 2, this.frogKey()).setDepth(worldDepth(WORLD_H / 2));
    this.frog.body.setCircle(14, 30, 31);
    this.frog.setScale(frogScale(this.state.bossLevel));
    this.frog.setCollideWorldBounds(true);
    this.physics.add.collider(this.frog, this.obstacles);
  }

  // How many of a creature the swamp holds: every level the frog reaches brings
  // a few more predators with it, and a little more food, so the swamp is harder
  // the higher the run goes without ever starving the frog. The herons stop at 8.
  kindCount(kind, count) {
    const level = this.state ? this.state.bossLevel || 1 : 1;
    const grow = level - 1;
    if (PREDATOR_KINDS.has(kind)) {
      const n = Math.round(count * (1 + PREDATOR_GROWTH * grow));
      return kind === 'heron' ? Math.min(n, HERON_MAX) : n;
    }
    if (FOOD_KINDS.has(kind)) return Math.round(count * (1 + FOOD_GROWTH * grow));
    return count;
  }

  // Everything the swamp holds: the food it lives on, and the predators that
  // hunt the food. The guided first run's opening swamp is food only, so that a
  // new player learns the tongue before anything can bite them.
  placeCreatures() {
    this.creatures = [];
    this.placeFood();
    if (!this.predatorsAway()) this.placePredators();
  }

  placeFood() {
    const spawn = { x: WORLD_W / 2, y: WORLD_H / 2 };
    for (const { kind, count, on, clear } of PLAN) {
      if (PREDATOR_KINDS.has(kind)) continue;
      for (let i = 0; i < this.kindCount(kind, count); i++) {
        const avoid = clear ? { ...spawn, r: clear } : null;
        const p = randomPoint(this.terrain, on, avoid);
        if (p) this.creatures.push(createCreature(this, kind, p.x, p.y));
      }
    }
    // Rivals in different colours share the same food, far more of them than
    // there were: a swamp is busy with frogs hunting the same bugs.
    for (let i = 0; i < 8; i++) {
      for (const v of RIVAL_VARIANTS) spawnRival(this, v);
    }
  }

  // Every predator the swamp keeps: the leeches, snakes and gators of the plan,
  // one bullfrog, the herons, the duck and her line, the turtles, and the
  // clouds of mosquitoes.
  placePredators() {
    const spawn = { x: WORLD_W / 2, y: WORLD_H / 2 };
    for (const { kind, count, on, clear } of PLAN) {
      if (!PREDATOR_KINDS.has(kind)) continue;
      for (let i = 0; i < this.kindCount(kind, count); i++) {
        const avoid = clear ? { ...spawn, r: clear } : null;
        const p = randomPoint(this.terrain, on, avoid);
        if (p) this.creatures.push(createCreature(this, kind, p.x, p.y));
      }
    }
    // One bullfrog per swamp, in the deep water away from the spawn point.
    this.placeBoss();
    for (let i = 0; i < this.kindCount('heron', HERONS); i++) this.placeHeron();
    spawnDuck(this);
    // Snapping turtles lie half buried in the mud and moss, and paddle the water.
    for (let i = 0; i < this.kindCount('turtle', TURTLES); i++) {
      const p = randomPoint(this.terrain, ALL_GROUND, { ...spawn, r: 200 });
      if (p) this.creatures.push(spawnTurtle(this, p.x, p.y));
    }
    // Clouds of mosquitoes hang over the shallows.
    spawnMosquitoes(this);
  }

  // True while the guided first run keeps every predator away: until the lesson
  // about the ground has shown the player where they are safe and where they are
  // slow. Nothing can bite them before that, and nothing is respawned.
  predatorsAway() {
    return this.lesson >= 0 && this.lesson <= GROUND_LESSON;
  }

  // Mosquito clouds drift across the swamp, turning away from the edges.
  updateMosquitoClouds(dt) {
    for (const cloud of this.mosquitoClouds) {
      cloud.heading += Math.sin(cloud.x * 0.003 + cloud.y * 0.002) * 0.4 * dt;
      const nx = cloud.x + Math.cos(cloud.heading) * cloud.speed * dt;
      const ny = cloud.y + Math.sin(cloud.heading) * cloud.speed * dt;
      if (nx > 0 && nx < WORLD_W && ny > 0 && ny < WORLD_H) {
        cloud.x = nx;
        cloud.y = ny;
      } else {
        cloud.heading += Math.PI * 0.7;
      }
    }
  }

  // A big swamp holds far more than fits on screen, so the ground tiles and the
  // scenery well outside the view are hidden. Hidden objects cost nothing to
  // draw, which keeps the larger map running smoothly. It is done a few times a
  // second rather than every frame.
  cullScenery() {
    const view = this.cameras.main.worldView;
    const m = 900;
    const left = view.x - m;
    const right = view.right + m;
    const top = view.y - m;
    const bottom = view.bottom + m;
    const show = (o) => {
      const on = o.x > left && o.x < right && o.y > top && o.y < bottom;
      if (o.visible !== on) o.setVisible(on);
    };
    for (const o of this.scenery) show(o);
    for (const o of this.tiles) show(o);
  }

  // True when a point falls inside a tree's spread, so a bush or a creature is
  // not put there. A tree is 120 wide and its crown rises well above its base.
  nearTree(p, pad = 0) {
    for (const t of this.trees) {
      const dx = (p.x - t.x) / (104 + pad);
      const dy = (p.y - (t.y - 18)) / (98 + pad);
      if (dx * dx + dy * dy < 1) return true;
    }
    return false;
  }

  // The scenery reacts to the frog. Reeds lean away from it and spring back, lily
  // pads dip under it and bob up with a ripple, and open water shows a wake
  // behind it. Only looks change: the terrain and the creatures are untouched.
  reactScenery(dt) {
    const fx = this.frog.x;
    const fy = this.frog.y;
    const moving = Math.hypot(this.frog.body.velocity.x, this.frog.body.velocity.y) > 20;
    // Whether the frog is pushing through the reeds as it goes, which is heard.
    let brushing = false;

    for (const reed of this.reeds) {
      const dist = Phaser.Math.Distance.Between(reed.x, reed.y, fx, fy);
      if (dist < 70) {
        // Lean away from the frog: the side it passes pushes the reed over.
        const away = Math.atan2(reed.y - fy, reed.x - fx);
        reed.sway = Math.max(reed.sway, 0.55 * (1 - dist / 70));
        reed.lean = away;
        if (dist < 60 && moving) brushing = true;
      }
      if (reed.sway > 0) {
        reed.sway = Math.max(0, reed.sway - dt * 1.6);
        const pull = reed.sway * Math.cos(reed.lean - reed.restRot) * 0.8;
        reed.setRotation(reed.restRot + pull);
      } else if (reed.rotation !== reed.restRot) {
        reed.setRotation(reed.restRot);
      }
    }

    // Pushing through the reeds, or through the leaves of a bush, is heard as a
    // dry rustle: no more than a few times a second, and louder the faster the
    // frog is going through them.
    this.rustleCool -= dt;
    if (moving && (brushing || this.state.inBush) && this.rustleCool <= 0) {
      this.rustleCool = 0.22;
      const speed = Math.hypot(this.frog.body.velocity.x, this.frog.body.velocity.y);
      sfx.rustle(Phaser.Math.Clamp(speed / 240, 0.3, 1));
    }

    for (const pad of this.pads) {
      const dist = Phaser.Math.Distance.Between(pad.x, pad.y, fx, fy);
      if (dist < 44 && pad.dip < 0.05) this.wakes.push({ x: pad.x, y: pad.y, t: 0, ring: true });
      if (dist < 44) pad.dip = Math.max(pad.dip, 1 - dist / 44);
      if (pad.dip > 0) {
        pad.dip = Math.max(0, pad.dip - dt * 1.4);
        // Dipping squashes the pad a little, and its bob settles back to rest.
        const squash = 1 - pad.dip * 0.18;
        pad.setScale(pad.base * (1 + pad.dip * 0.12), pad.base * squash);
      } else if (pad.scaleY !== pad.base) {
        pad.setScale(pad.base, pad.base);
      }
    }

    // A bush the frog pushes into hides it: it sinks into the leaves and goes
    // dim, and the leaves close a little over it. Out in the open, the bush
    // settles back and the frog shows again.
    let inBush = false;
    for (const bush of this.bushes) {
      const inside = Phaser.Math.Distance.Between(bush.x, bush.y, fx, fy) < 34;
      if (inside) inBush = true;
      const want = inside ? 0 : 1;
      bush.hide += (want - bush.hide) * Math.min(1, dt * 4);
      bush.sprite.setScale(bush.base * (1 + (1 - bush.hide) * 0.16));
      bush.sprite.setAlpha(0.82 + bush.hide * 0.18);
    }
    this.state.inBush = inBush;
    // Hidden in the leaves the frog shows less of itself, but a dive's own fade
    // still holds. Scale is left alone so a hop's stretch is not fought.
    if (!this.state.diving) this.frog.setAlpha(inBush ? 0.45 : 1);

    // A wake ripples out behind the frog while it swims through open water.
    this.wakeCool -= dt;
    const inOpen = !this.hidden() && !this.rideLog && moving && isWater(terrainAt(this.terrain, fx, fy));
    if (inOpen && this.wakeCool <= 0) {
      this.wakeCool = 0.28;
      const back = Math.atan2(this.frog.body.velocity.y, this.frog.body.velocity.x) + Math.PI;
      const wx = fx + Math.cos(back) * 18;
      const wy = fy + Math.sin(back) * 18;
      this.wakes.push({ x: wx, y: wy, t: 0 });
    }
    this.wakes = this.wakes.filter((w) => {
      w.t += dt;
      return w.t < 0.9;
    });
    this.wakeGfx.clear();
    for (const w of this.wakes) {
      const k = w.t / 0.9;
      const reach = w.ring ? 16 : 22;
      this.wakeGfx.lineStyle(2, 0xd8f0e8, 0.5 * (1 - k));
      this.wakeGfx.strokeCircle(w.x, w.y, 6 + k * reach);
    }
  }

  // Food and predators come back as they are eaten or killed, so the swamp
  // never empties. Food returns anywhere, but a predator never appears by the frog.
  // While the guided first run keeps the predators away, only the food comes back.
  respawnCreatures(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = RESPAWN_SECONDS;
    const away = this.predatorsAway();
    for (const { kind, count, on } of PLAN) {
      if (away && PREDATOR_KINDS.has(kind)) continue;
      if (this.creatures.filter((c) => c.kind === kind).length >= this.kindCount(kind, count)) continue;
      const food = kind === 'fly' || kind === 'dragonfly' || kind === 'firefly' || kind === 'beetle';
      const avoid = food ? null : { x: this.frog.x, y: this.frog.y, r: 380 };
      const p = randomPoint(this.terrain, on, avoid);
      if (p) this.creatures.push(createCreature(this, kind, p.x, p.y));
    }
    // Turtles keep to their own number, and never appear by the frog.
    if (!away && this.creatures.filter((c) => c.kind === 'turtle').length < this.kindCount('turtle', TURTLES)) {
      const p = randomPoint(this.terrain, ALL_GROUND, { x: this.frog.x, y: this.frog.y, r: 380 });
      if (p) this.creatures.push(spawnTurtle(this, p.x, p.y));
    }
    // A rival frog taken by a predator is replaced by another one, until the
    // swamp is as busy with them as it started.
    const rivals = this.creatures.filter((c) => c.kind === 'rival').length;
    const wanted = RIVAL_VARIANTS.length * 8;
    if (rivals < wanted) spawnRival(this, RIVAL_VARIANTS[rivals % RIVAL_VARIANTS.length]);
    // A mosquito cloud thickens back up as its numbers are swept up.
    if (away) return;
    for (const cloud of this.mosquitoClouds || []) {
      const n = this.creatures.filter((c) => c.kind === 'mosquito' && c.cloud === cloud).length;
      if (n < MOSQUITO_PER_CLOUD) addMosquito(this, cloud);
    }
  }

  // The bullfrog waits in the deep water, well away from the frog's spot. One
  // that has been felled comes back far across the swamp, so the frog has time to
  // scavenge and to heal before it has to fight again. From the hundredth level
  // it is a hunter instead, and the swamp says so.
  placeBoss(far = false) {
    const away = far ? 2000 : 400;
    const p = randomPoint(this.terrain, ['deep'], { x: this.frog.x, y: this.frog.y, r: away });
    if (!p) return false;
    this.boss = spawnBullfrog(this, p.x, p.y);
    this.creatures.push(this.boss);
    if (this.boss.hunter) {
      this.time.delayedCall(600, () => {
        this.say('The bullfrog has become a hunter: it will find you.', 7);
      });
    }
    return true;
  }

  // A new level starts: the frog grows, and its health tops out higher.
  growFrog() {
    const level = this.state.bossLevel;
    this.state.maxHealth = maxHealthFor(level);
    this.frog.setScale(frogScale(level));
  }

  // Felling the bullfrog clears the alert. It comes back ten seconds later, far
  // across the swamp, as a bigger and stronger frog of another colour, so the frog
  // has a moment to scavenge and to heal.
  bossDefeated() {
    this.boss = null;
    this.bossTimer = BOSS_RETURN;
    // The challenge of felling the bullfrog is decided by the felling itself:
    // from the water it is done, from the land it is quietly lost.
    const ch = this.challenge;
    if (ch && ch.key === 'boss') {
      if (isWater(terrainAt(this.terrain, this.frog.x, this.frog.y))) this.completeChallenge();
      else this.failChallenge();
    }
    this.state.bossLevel += 1;
    // A new level of the swamp begins, and with it a new challenge.
    this.newChallenge();
  }

  // The challenge of felling the bullfrog from the water is lost the moment the
  // frog sets foot on land, and not only at the felling: it is watched from the
  // moment the bullfrog first comes into sight, and a step onto the mud or the
  // moss clears the goal there and then. A drifting log is not land.
  watchBossLand() {
    const ch = this.challenge;
    if (!ch || ch.key !== 'boss') return;
    const boss = this.boss;
    if (!boss || boss.dead) return;
    if (!this.bossSeen) {
      const view = this.cameras.main.worldView;
      if (!Phaser.Geom.Rectangle.Contains(view, boss.sprite.x, boss.sprite.y)) return;
      this.bossSeen = true;
    }
    if (this.rideLog) return;
    const frog = this.frog;
    if (isLand(terrainAt(this.terrain, frog.x, frog.y))) this.failChallenge();
  }

  // A new level begins with one challenge of its own, picked at random and never
  // the one that has just been decided. The guided first run keeps its lessons
  // to itself, and its first goal is picked when the last of them is done. The
  // challenge is said once at the foot of the screen, and after that it is read
  // on the pause card, so it never takes up the playfield.
  newChallenge() {
    if (this.lesson >= 0) return;
    const goal = pickGoal(this.challengeLast);
    this.challengeLast = goal.key;
    this.challenge = { ...goal, count: 0, night: false };
    // The bullfrog's goal is watched from the moment the bullfrog is first seen,
    // so a new level starts with it unarmed.
    this.bossSeen = false;
    // The goal is said once at the foot of the screen. The first one of a run is
    // picked before the HUD is built, so it is said a moment later, once the tip
    // is there to say it.
    if (this.ready) this.say(`Challenge: ${goal.text}`, 6);
    else this.time.delayedCall(1200, () => this.say(`Challenge: ${goal.text}`, 6));
  }

  // A challenge that can no longer be done is cleared without a word: a lost
  // goal is never held against the player.
  failChallenge() {
    this.challenge = null;
  }

  // The challenge is done: a gold line says so at the foot of the screen, and its
  // gems are given at once, counted with the gems the run has gathered.
  completeChallenge() {
    const ch = this.challenge;
    if (!ch) return;
    this.challenge = null;
    this.state.gems += ch.gems;
    this.state.gemsFound += ch.gems;
    this.say(`Challenge complete · +${ch.gems} gems`, 5);
    haptic('chime');
    sfx.chime();
    this.popText(this.frog.x, this.frog.y - 26, `+${ch.gems} gems`);
  }

  // What the challenge is counting: the creatures eaten, and the chain they are
  // eaten in. The night and the bullfrog are counted where they happen.
  challengeEaten(kind) {
    const ch = this.challenge;
    if (!ch) return;
    if (ch.key === 'flies' && kind === 'fly') {
      ch.count += 1;
      if (ch.count >= 10) this.completeChallenge();
    } else if (ch.key === 'dragonflies' && kind === 'dragonfly') {
      ch.count += 1;
      if (ch.count >= 3) this.completeChallenge();
    } else if (ch.key === 'chain') {
      ch.count += 1;
      if (ch.count >= 8) this.completeChallenge();
    }
  }

  // What the pause card says of the challenge: its goal, how far the run has got
  // with it, and what it pays. Nothing of it stays on the playfield. The HUD reads
  // this rather than a property of its own, so the two never disagree.
  challengeInfo() {
    const ch = this.challenge;
    if (!ch) return null;
    const of = { flies: 10, dragonflies: 3, chain: 8 }[ch.key];
    return { text: ch.text, gems: ch.gems, progress: of ? `${Math.min(ch.count, of)}/${of}` : '' };
  }

  // The herons stand in the shallows, well away from the frog's spot, and one
  // flies back in at a different stretch whenever one is felled.
  placeHeron() {
    const p = randomPoint(this.terrain, ['shallow'], { x: this.frog.x, y: this.frog.y, r: 500 });
    if (!p) return;
    this.creatures.push(spawnHeron(this, p.x, p.y));
  }

  isAirborne() {
    return this.hopTimer > 0;
  }

  // True while the frog is below the surface or tucked into a bush, where
  // nothing in the swamp can find it.
  hidden() {
    return this.state.diving || this.state.inBush;
  }

  // Taking one of her ducklings rouses the duck, which breaks from her line.
  rouseDuck() {
    const duck = this.duck;
    if (!duck || duck.dead) return;
    duck.phase = 'charge';
  }

  // Logs drift along the deep water, turning a little as they go.
  spawnLogs() {
    for (let i = 0; i < LOGS; i++) {
      const p = randomPoint(this.terrain, ['deep']);
      if (!p) continue;
      const log = {
        sprite: this.add.image(p.x, p.y, 'log').setDepth(6),
        heading: Math.random() * Math.PI * 2,
        speed: LOG_SPEED
      };
      log.sprite.setRotation(log.heading);
      this.logs.push(log);
    }
  }

  updateLogs(dt) {
    for (const log of this.logs) {
      // A log turns as it drifts, and away from any bank it reaches.
      log.heading += Math.sin(log.sprite.x * 0.004 + log.sprite.y * 0.003) * 0.5 * dt;
      const nx = log.sprite.x + Math.cos(log.heading) * log.speed * dt;
      const ny = log.sprite.y + Math.sin(log.heading) * log.speed * dt;
      const dry = nx <= 0 || nx >= WORLD_W || ny <= 0 || ny >= WORLD_H;
      if (!dry && isWater(terrainAt(this.terrain, nx, ny))) {
        log.sprite.setPosition(nx, ny);
      } else {
        log.heading += Math.PI * 0.6;
      }
      log.sprite.setRotation(log.heading);
      // A log is drawn under the frog, never over it: when the frog is over the
      // log, the log is sorted just beneath the frog, whatever their y.
      const under = worldDepth(log.sprite.y);
      const frogDepth = this.frog.depth;
      const onTop = Phaser.Math.Distance.Between(log.sprite.x, log.sprite.y, this.frog.x, this.frog.y) < LOG_HALF + 40;
      log.sprite.setDepth(onTop ? Math.min(under, frogDepth - 0.01) : under);
    }
  }

  // True while the frog is standing on a log.
  riding() {
    return !!this.rideLog;
  }

  // The frog's legs tell you what it is doing: crawling on the mud, paddling in
  // open water, gathering and stretching out in a hop, or tucked in at rest. Its
  // size is its own: a slow breath swells it at rest, and under the water it is
  // smaller and darker, with only its eye bumps left above the surface.
  animateFrog() {
    const frog = this.frog;
    // Sorted by its y, so a tree above it hides it and one below it is hidden.
    frog.setDepth(worldDepth(frog.y));
    // The hop's own stretch and squash is tweened over this, so it is not set
    // while the frog is in the air.
    const base = frogScale(this.state.bossLevel) * (this.state.diving ? 0.8 : 1);
    if (this.hopTimer <= 0) {
      const breathe = 1 + 0.02 * Math.sin((this.time.now / 1000) * 2.2);
      frog.setScale(base * breathe);
    }
    // Under the water only the eye bumps stand above the surface: they are drawn
    // over the dimmed body, so the frog is still seen where it went under.
    const eyes = this.eyeGfx;
    eyes.clear();
    if (this.state.diving) {
      eyes.setDepth(frog.depth + 0.6);
      const a = this.facing;
      const s = frog.scaleX || 1;
      const front = MOUTH * s * 0.8;
      for (const side of [-1, 1]) {
        const x = frog.x + Math.cos(a) * front - Math.sin(a) * side * 7.5 * s;
        const y = frog.y + Math.sin(a) * front + Math.cos(a) * side * 7.5 * s;
        // The frog's gold eye in its dark rim, with the pupil looking ahead.
        eyes.fillStyle(0x18200e, 0.85);
        eyes.fillCircle(x, y, 4.6 * s);
        eyes.fillStyle(0xe8b93a, 1);
        eyes.fillCircle(x, y, 3.5 * s);
        eyes.fillStyle(0x0b0f08, 1);
        eyes.fillCircle(x + Math.cos(a) * 1.2 * s, y + Math.sin(a) * 1.2 * s, 1.5 * s);
      }
    }
    // The lure drifts ahead of the frog, wherever it is heading.
    const lure = this.lureAt();
    if (lure) this.lureSprite.setPosition(lure.x, lure.y);
    const moving = Math.hypot(frog.body.velocity.x, frog.body.velocity.y) > 20;
    const swimming =
      !this.rideLog && moving && isWater(terrainAt(this.terrain, frog.x, frog.y));
    // The animations and the still pose are those of the frog's chosen colour.
    const pre = this.frogPrefix();
    const key =
      this.hopTimer > 0
        ? `${pre}frog-hop`
        : swimming
          ? `${pre}frog-swim`
          : moving && !this.rideLog
            ? `${pre}frog-walk`
            : null;
    // A quiet rush of water follows the frog while it paddles through open water.
    loops.setSwim(swimming ? 1 : 0);
    // On a log the frog hangs on, its legs working against the bark: the swim
    // stroke, played slowly, so the legs visibly move while it rides.
    if (this.rideLog) {
      if (!frog.anims.currentAnim || frog.anims.currentAnim.key !== `${pre}frog-swim` || !frog.anims.isPlaying) {
        frog.play(`${pre}frog-swim`, true);
      }
      frog.anims.timeScale = 0.45;
      return;
    }
    frog.anims.timeScale = 1;
    const cur = frog.anims.currentAnim ? frog.anims.currentAnim.key : null;
    if (!key || !ANIMS.has(key)) {
      // At rest, or riding a log, it holds the still pose.
      if (frog.anims.isPlaying) frog.anims.stop();
      frog.setTexture(this.frogKey());
      return;
    }
    // A stopped animation keeps its key, so a frog that stopped must start it again.
    if (cur !== key || !frog.anims.isPlaying) frog.play(key, true);
  }

  // Swimming into a log climbs the frog onto it.
  climbLog() {
    if (this.rideLog) return;
    const frog = this.frog;
    const log = this.logs.find(
      (l) => Phaser.Math.Distance.Between(l.sprite.x, l.sprite.y, frog.x, frog.y) < LOG_GRAB
    );
    if (!log) return;
    const dx = frog.x - log.sprite.x;
    const dy = frog.y - log.sprite.y;
    this.rideLog = log;
    this.ride = Phaser.Math.Clamp(
      dx * Math.cos(log.heading) + dy * Math.sin(log.heading),
      -LOG_HALF,
      LOG_HALF
    );
  }

  // On a log the frog is carried along it, and steps off the end into the water.
  steerRide(dt) {
    const log = this.rideLog;
    const frog = this.frog;
    const m = intent.move;
    const along = m.x * Math.cos(log.heading) + m.y * Math.sin(log.heading);
    this.ride += along * RIDE_STEP * dt;
    if (Math.abs(this.ride) > LOG_HALF) {
      const dir = Math.sign(this.ride);
      const x = log.sprite.x + Math.cos(log.heading) * dir * (LOG_HALF + 20);
      const y = log.sprite.y + Math.sin(log.heading) * dir * (LOG_HALF + 20);
      this.rideLog = null;
      this.ride = 0;
      frog.setPosition(x, y);
      frog.setVelocity(0, 0);
      return;
    }
    frog.setPosition(
      log.sprite.x + Math.cos(log.heading) * this.ride,
      log.sprite.y + Math.sin(log.heading) * this.ride
    );
    // The log turns the frog with it, unless the frog's tongue is out: the lash
    // was sent from the mouth in the direction it was pointed at, and the body
    // must stay pointed there until it is home, so the tongue never hang out of
    // its flank.
    frog.setRotation((this.tongue ? this.facing : log.heading) + Math.PI / 2);
    frog.setVelocity(0, 0);
  }

  update(time, delta) {
    const st = this.state;
    if (!this.ready || st.over || st.continuing) return;
    const dt = Math.min(delta / 1000, 0.05);
    const frog = this.frog;
    // The run is timed while it lasts, for the summary at the end.
    st.runTime += dt;
    // A lit lure burns out after a while and has to be bought again.
    if (st.lure) {
      st.lureTime -= dt;
      if (st.lureTime <= 0) this.lureOut();
    }

    // Under the water the frog is slower, a dim outline, and out of the sight of
    // everything in the swamp. Its breath drains while it is under.
    const diving = !this.rideLog && intent.dive && isWater(terrainAt(this.terrain, frog.x, frog.y));
    st.diving = diving;
    if (diving) {
      st.breath = Math.max(0, st.breath - BREATH_DRAIN * dt);
      if (st.breath <= 0) this.damage(BREATH_HURT * dt);
    } else {
      st.breath = Math.min(100, st.breath + BREATH_REFILL * dt);
    }
    frog.setAlpha(diving ? 0.35 : 1);
    // Rings spread out from where the frog went under, now and then, so its
    // going under and coming up are seen on the surface.
    if (diving) {
      this.diveCool -= dt;
      if (this.diveCool <= 0) {
        this.diveCool = 0.75;
        this.diveRipple(frog.x, frog.y);
      }
    } else {
      this.diveCool = 0;
    }

    this.hopTimer -= dt;
    this.hopCool -= dt;
    this.tongueCool -= dt;

    // Letting the hop go leaps with whatever wind it has gathered. Held down, it
    // winds back while the frog is on the ground and off its cooldown, and hums
    // once it has been held past a moment, so a quick tap is still a quick hop.
    if (intent.hop) {
      intent.hop = false;
      const wound = this.hopWound;
      this.hopWound = 0;
      this.windingHop = false;
      this.hop(wound);
    }
    if (intent.hopCharge && this.hopTimer <= 0 && this.hopCool <= 0) {
      if (this.hopWound >= HOP_WAKE && !this.windingHop) {
        this.windingHop = true;
        haptic('charge');
        sfx.wind();
      }
      this.hopWound = Math.min(1, this.hopWound + dt / HOP_WIND);
      if (this.hopWound >= 1 && !this.hopFull) {
        this.hopFull = true;
        haptic('tick');
      }
    } else if (!intent.hopCharge) {
      this.hopWound = 0;
      this.windingHop = false;
      this.hopFull = false;
    }
    st.hopCharge = this.hopWound;
    this.drawHopWind();
    // Letting the lash go sends it out with whatever wind it has gathered. This
    // is read before the wind-up below, since the let-go drops the hold in the
    // same frame it fires.
    if (intent.fire) {
      intent.fire = false;
      const wound = this.charge;
      this.charge = 0;
      this.winding = false;
      this.woundFull = false;
      this.fireTongue(this.facing, wound);
      // A lash that was wound up is the third lesson done, however it was let go.
      if (this.lesson === 2 && wound > 0.3) this.nextLesson();
    }
    // Held down, whether by the lash button or by a finger on the swamp itself,
    // the lash winds back, but only while the tongue is at rest and off its
    // cooldown. It hums once it has been held past a moment, so a quick tap is
    // still just a lash.
    const winding = intent.charge || this.aimHeld;
    if (winding && !this.tongue && this.tongueCool <= 0) {
      if (this.charge >= CHARGE_WAKE && !this.winding) {
        this.winding = true;
        haptic('charge');
        sfx.wind();
      }
      this.charge = Math.min(1, this.charge + dt / CHARGE_TIME);
      if (this.charge >= 1 && !this.woundFull) {
        this.woundFull = true;
        haptic('tick');
      }
    } else if (!winding) {
      this.charge = 0;
      this.winding = false;
      this.woundFull = false;
    }
    st.charge = this.charge;

    this.updateLogs(dt);
    this.updateMosquitoClouds(dt);
    this.climbLog();
    if (this.rideLog) {
      // Riding a log, it is carried along and steps off at either end.
      this.steerRide(dt);
    } else {
      const m = intent.move;
      let vx = m.x;
      let vy = m.y;
      let speed = 185 * SPEED[terrainAt(this.terrain, frog.x, frog.y)];
      if (diving) speed *= DIVE_SPEED;
      if (this.hopTimer > 0) {
        vx = Math.cos(this.hopDir);
        vy = Math.sin(this.hopDir);
        speed *= this.hopSpeed || HOP_SPEED;
      } else if ((vx || vy) && !this.tongue && !this.aimHeld) {
        // The frog is not turned while its tongue is out, nor while a finger on
        // the swamp is winding one up: the lash was sent out of its mouth in the
        // direction it was pointed at, and a body that turned under it would
        // leave the tongue hanging out of its flank. Walking again points it where
        // it is going, the moment the lash is home.
        this.facing = Math.atan2(vy, vx);
      }
      frog.setVelocity(vx * speed, vy * speed);
      frog.setRotation(this.facing + Math.PI / 2);
    }
    this.animateFrog();

    // The bullfrog's challenge is watched through the fight, not only at the
    // felling: a frog that sets foot on land has lost it.
    this.watchBossLand();

    this.updateTongue(dt);
    this.reactScenery(dt);
    this.collectGems(frog);
    // The rivals are gathered once, so a predator picking its nearest prey does
    // not have to search the whole swamp.
    this.rivalList = this.creatures.filter((c) => c.kind === 'rival' && !c.dead);
    // The rivals' tongues are drawn fresh each frame, from their own mouths.
    this.rivalTongueGfx.clear();
    for (const c of this.creatures) stepCreature(this, c, dt);
    this.creatures = this.creatures.filter((c) => !c.dead);
    this.respawnCreatures(dt);

    // What is off screen is hidden a few times a second.
    this.cullTimer -= dt;
    if (this.cullTimer <= 0) {
      this.cullTimer = 0.25;
      this.cullScenery();
    }

    // A felled bullfrog comes back a minute later, somewhere new, and the frog
    // grows to match the level it starts. While the guided first run keeps the
    // predators away, nothing is brought back at all: the swamp is food only
    // until the ground has been taught.
    const away = this.predatorsAway();
    if (away) {
      this.bossTimer = BOSS_RETURN;
      this.heronTimer = HERON_RETURN;
      this.duckReturn = DUCK_RETURN;
    }
    if (!this.boss && !away) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) {
        if (this.placeBoss(true)) this.growFrog();
        else this.bossTimer = 5;
      }
    }

    // One lily at a time: it opens in the shallows now and then.
    if (!this.bloom) {
      this.bloomTimer -= dt;
      if (this.bloomTimer <= 0 && !this.spawnBloom()) this.bloomTimer = 5;
    }

    // Down to the last life, one golden lily opens somewhere in the water. The
    // frog is never told where it is: finding it is a search of the swamp.
    if ((this.registry.get('lives') ?? 3) <= 1) {
      if (!this.lifeLily) {
        this.lifeLilyT -= dt;
        if (this.lifeLilyT <= 0 && !this.spawnLifeLily()) this.lifeLilyT = 1;
      }
    } else if (this.lifeLily) {
      // Back to two lives, the golden lily closes and is gone.
      this.removeLifeLily();
    }

    // A felled duck comes back with a new line of ducklings.
    if (this.duck && this.duck.dead) {
      this.duck = null;
      this.duckReturn = DUCK_RETURN;
    }
    if (!this.duck && !away) {
      this.duckReturn -= dt;
      if (this.duckReturn <= 0 && !spawnDuck(this)) this.duckReturn = 5;
    }

    // A felled heron flies off, and another flies in somewhere else later.
    const herons = this.creatures.filter((c) => c.kind === 'heron' && !c.dead).length;
    if (!away && herons < this.kindCount('heron', HERONS)) {
      this.heronTimer -= dt;
      if (this.heronTimer <= 0) {
        this.placeHeron();
        this.heronTimer = HERON_RETURN;
      }
    }

    // The duck's line closes up behind her as ducklings are taken, and new ones
    // trail in at the back every so often.
    if (this.duck && !this.duck.dead) {
      let line = 0;
      for (const c of this.creatures) if (c.kind === 'duckling') c.index = line++;
      this.duckTimer -= dt;
      if (this.duckTimer <= 0 && line < DUCKLINGS) {
        this.duckTimer = 12;
        addDuckling(this);
      }
    }
    st.chainTime -= dt;
    if (st.chainTime <= 0) st.chain = 0;
    // A chain that lapses spoils the challenge of chaining eight.
    const goal = this.challenge;
    if (goal && goal.key === 'chain' && goal.count > 0 && st.chainTime <= 0) this.failChallenge();

    st.phaseTime -= dt;
    if (st.phaseTime <= 0) this.togglePhase();
    this.nightShade.setAlpha(st.night * 0.45);
    this.updateWeather(dt, frog);
    // The guided first run is taught as the run goes, one lesson at a time.
    this.updateLesson(dt);
  }

  // The guided first run: each lesson waits until the player has done the thing
  // it teaches, and only then is the next one said. Moving, the ground, diving
  // and the bullfrog are read here; the lash and the wind-up are read where
  // they happen.
  updateLesson(dt) {
    if (this.lesson < 0) return;
    const st = this.state;
    const m = intent.move;
    const water = isWater(terrainAt(this.terrain, this.frog.x, this.frog.y));
    switch (this.lesson) {
      case 0:
        // Drag the pad, or hold a key, until the frog has clearly moved.
        if (m.x || m.y) this.lessonTime += dt;
        else this.lessonTime = 0;
        if (this.lessonTime > 0.4) this.nextLesson();
        break;
      case GROUND_LESSON:
        // Both grounds, so the frog has felt how differently they carry it.
        if (water) this.lessonWater = true;
        else this.lessonLand = true;
        if (this.lessonWater && this.lessonLand) this.nextLesson();
        break;
      case 4:
        // Under the surface, where nothing in the swamp can find the frog.
        if (st.diving) this.nextLesson();
        break;
      case 5:
        // The bullfrog found by following the crown arrow at the edge of the
        // view: it is the last thing taught, and the swamp goes on as it was.
        if (
          this.boss &&
          !this.boss.dead &&
          Phaser.Geom.Rectangle.Contains(this.cameras.main.worldView, this.boss.sprite.x, this.boss.sprite.y)
        ) {
          this.nextLesson();
        }
        break;
    }
  }

  // The lesson is done: the next is said, and once the last is done the
  // lessons are never shown again. The run carries on as it was, with nothing
  // reset.
  nextLesson() {
    this.lesson += 1;
    this.lessonTime = 0;
    this.lessonWater = false;
    this.lessonLand = false;
    if (this.lesson >= LESSONS.length) {
      this.lesson = -1;
      finishTutorial();
      // The swamp's challenges begin once the lessons are done.
      this.newChallenge();
      return;
    }
    sfx.tap();
    haptic('tick');
    // The predators of the swamp arrive with the lesson about the ground, so
    // the run goes on from a swamp of food to the swamp it really is.
    if (this.lesson === GROUND_LESSON + 1) this.placePredators();
  }

  // The line the HUD says at the top of the screen, while a lesson is being
  // taught. It is empty once the guided first run is over.
  get lessonHint() {
    return this.lesson >= 0 ? LESSONS[this.lesson] || '' : '';
  }

  // Weather changes on its own: a spell of rain sheets down for about a
  // minute, splashing on the water and darkening the ground, then clears. The
  // change eases over WEATHER_FADE_MS, and the mist follows state.rain.
  toggleWeather() {
    const st = this.state;
    const toRain = st.weather === 'clear';
    st.weather = toRain ? 'rain' : 'clear';
    st.weatherTime = toRain ? Phaser.Math.Between(55, 70) : Phaser.Math.Between(40, 70);
    this.tweens.add({
      targets: st,
      rain: toRain ? 1 : 0,
      duration: WEATHER_FADE_MS,
      ease: 'Sine.easeInOut'
    });
  }

  updateWeather(dt, frog) {
    const st = this.state;
    st.weatherTime -= dt;
    if (st.weatherTime <= 0) this.toggleWeather();
    this.rainShade.setAlpha(st.rain * 0.28);
    // The rain is heard as a hiss that rises and falls with it.
    loops.setRain(st.rain);

    // The drops fall down the view, over whatever the camera is showing. They are
    // laid out in the swamp itself, across the stretch of it the camera sees, so
    // the whole of the view is rained on however wide the panel is and however
    // closely the camera is zoomed in.
    this.rainGfx.clear();
    const view = this.cameras.main.worldView;
    if (st.rain > 0.05) {
      // The slant of a drop, in the swamp's own measure, so it looks the same at
      // any zoom.
      const tail = Phaser.Math.Clamp(view.height * 0.032, 8, 26);
      this.rainGfx.lineStyle(1.5, 0xa8c8d8, 0.22 + 0.32 * st.rain);
      for (const d of this.drops) {
        d.y += dt * 1.6;
        if (d.y > 1) d.y -= 1;
        // A drop is a fraction of the view, so it stays on the screen whichever
        // way the camera is turned, and the whole view is rained on.
        const x = view.x + d.x * view.width;
        const y = view.y + d.y * view.height;
        this.rainGfx.lineBetween(x, y, x - tail * 0.28, y + tail);
      }
      // Drops splash rings where they land on the water around the frog.
      this.splashCool -= dt;
      if (this.splashCool <= 0) {
        this.splashCool = 0.06 / st.rain;
        this.dropSplash(frog);
      }
    }

    this.splashGfx.clear();
    this.splashes = this.splashes.filter((s) => {
      s.t += dt;
      if (s.t >= s.life) return false;
      const k = s.t / s.life;
      this.splashGfx.lineStyle(1.5, 0xcfe4ea, 1 - k);
      this.splashGfx.strokeEllipse(s.x, s.y, 10 + 44 * k, 4 + 18 * k);
      return true;
    });
  }

  // A drop lands on the water close to the frog and rings out from there.
  dropSplash(frog) {
    const x = frog.x + Phaser.Math.Between(-620, 620);
    const y = frog.y + Phaser.Math.Between(-420, 420);
    const t = terrainAt(this.terrain, x, y);
    if (t !== 'deep' && t !== 'shallow') return;
    this.splashes.push({ x, y, t: 0, life: Phaser.Math.FloatBetween(0.35, 0.6) });
  }

  // Day and night alternate. The change eases over FADE_MS: the shade, the
  // fireflies' glow and the gators' aggression all follow state.night, a value
  // tweened between 0 (day) and 1 (night).
  togglePhase() {
    const st = this.state;
    const toNight = st.phase === 'day';
    st.phase = toNight ? 'night' : 'day';
    st.phaseTime = PHASE_SECONDS;
    this.tweens.add({ targets: st, night: toNight ? 1 : 0, duration: FADE_MS, ease: 'Sine.easeInOut' });
    if (toNight) {
      this.spawnNightFireflies();
    } else {
      for (const c of this.creatures) if (c.night) fadeAway(this, c);
    }
    // The challenge of surviving a night runs from its nightfall to its dawn.
    const goal = this.challenge;
    if (goal && goal.key === 'night') {
      if (toNight) goal.night = true;
      else if (goal.night) this.completeChallenge();
    }
  }

  spawnNightFireflies() {
    for (let i = 0; i < NIGHT_FIREFLIES; i++) {
      const p = randomPoint(this.terrain, ALL_GROUND);
      if (!p) continue;
      const c = createCreature(this, 'firefly', p.x, p.y);
      c.night = true;
      this.creatures.push(c);
    }
  }

  // A hop is a quick leap of HOP_TIME in the direction the frog is holding, or
  // its facing if it is holding nothing. Wound up, it leaps further, faster and
  // for longer, and takes a moment longer before the next one.
  hop(wound = 0) {
    if (this.hopCool > 0 || this.hopTimer > 0 || this.state.over) return;
    const m = intent.move;
    this.hopDir = m.x || m.y ? Math.atan2(m.y, m.x) : this.facing;
    this.facing = this.hopDir;
    this.hopTimer = HOP_TIME + HOP_CHARGE_TIME * wound;
    this.hopCool = HOP_COOL + HOP_CHARGE_COOL * wound;
    this.hopSpeed = HOP_SPEED + HOP_CHARGE_SPEED * wound;
    sfx.hop();
    haptic(wound > 0.3 ? 'charge' : 'tick');
    this.tweens.add({ targets: this.frog, scale: 1.3 + 0.25 * wound, duration: 160, yoyo: true });
  }

  // The hop's wind-up at the frog's feet: a ring of dots that fills as it is
  // held, the same as the ring the on-screen hop button shows.
  drawHopWind() {
    const g = this.hopGfx;
    g.clear();
    const k = this.hopWound || 0;
    if (k <= 0) return;
    const dots = 12;
    const lit = Math.round(k * dots);
    for (let i = 0; i < dots; i++) {
      const a = -Math.PI / 2 + (i / dots) * Math.PI * 2;
      const x = this.frog.x + Math.cos(a) * 30;
      const y = this.frog.y + Math.sin(a) * 30;
      g.fillStyle(i < lit ? 0xf2c230 : 0x9fe3a0, i < lit ? 1 : 0.35);
      g.fillCircle(x, y, i < lit ? 3.2 : 2.2);
    }
    // A glow gathering under the frog while the leap is wound.
    g.fillStyle(0xf2c230, 0.08 + 0.16 * k);
    g.fillCircle(this.frog.x, this.frog.y, 26 * k + 6);
  }

  // Where the tongue leaves the frog: the front tip of its head, out from the
  // snout and never from the middle of its body, so the lash looks as though it
  // comes out of its mouth. The mouth follows the frog as it turns and grows.
  mouth(angle) {
    const d = MOUTH * (this.frog.scaleX || 1);
    return { x: this.frog.x + Math.cos(angle) * d, y: this.frog.y + Math.sin(angle) * d };
  }

  tongueTip(tg) {
    const m = this.mouth(tg.angle);
    return { x: m.x + Math.cos(tg.angle) * tg.len, y: m.y + Math.sin(tg.angle) * tg.len };
  }

  // The tongue grows with the upgrades bought at the pause screen.
  tongueRange() {
    return TONGUE_RANGE + 60 * this.state.upgrades.reach;
  }

  tongueBack() {
    return 700 * (1 + 0.4 * this.state.upgrades.return);
  }

  // The rings a frog leaves on the surface as it goes under: one after another,
  // spreading out over the water and fading as they go.
  diveRipple(x, y) {
    const g = this.add.graphics().setDepth(worldDepth(y) + 0.2);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 900,
      ease: 'Quad.easeOut',
      onUpdate: (tw) => {
        const k = tw.getValue();
        g.clear();
        g.lineStyle(2, 0xd8f0e8, 0.5 * (1 - k));
        g.strokeCircle(x, y, 6 + 26 * k);
        g.lineStyle(1.4, 0xd8f0e8, 0.3 * (1 - k));
        g.strokeCircle(x, y, 3 + 16 * k);
      },
      onComplete: () => g.destroy()
    });
  }

  grabRadius(c) {
    return c.def.r + 4 + 10 * this.state.upgrades.grab;
  }

  // Slain creatures leave gems where they fell, and the frog picks them up by
  // crawling over them.
  dropGems(x, y, n) {
    for (let i = 0; i < n; i++) {
      const g = this.add
        .image(x + Phaser.Math.Between(-16, 16), y + Phaser.Math.Between(-16, 16), 'gem')
        .setDepth(8);
      this.tweens.add({
        targets: g,
        y: g.y - 7,
        duration: Phaser.Math.Between(700, 1100),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.gemDrops.push(g);
    }
  }

  collectGems(frog) {
    const st = this.state;
    this.gemDrops = this.gemDrops.filter((g) => {
      if (Phaser.Math.Distance.Between(g.x, g.y, frog.x, frog.y) > 30) return true;
      st.gems += 1;
      st.gemsFound += 1;
      haptic('tick');
      sfx.gem();
      g.destroy();
      return false;
    });
  }

  // A glowing lily flower opens on a pad in the shallows, one at a time.
  spawnBloom() {
    const p = randomPoint(this.terrain, ['shallow'], { x: this.frog.x, y: this.frog.y, r: 300 });
    if (!p) return false;
    const sprite = this.add.image(p.x, p.y, 'bloom').setDepth(4);
    this.tweens.add({
      targets: sprite,
      alpha: 0.55,
      scale: 1.15,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    this.bloom = sprite;
    return true;
  }

  // Lashing the lily picks it, heals the frog, and another opens later.
  pickBloom(sprite) {
    this.bloom = null;
    this.bloomTimer = Phaser.Math.Between(BLOOM_RETURN[0], BLOOM_RETURN[1]);
    this.heal(BLOOM_HEAL);
    haptic('chime');
    sfx.chime();
    this.popText(sprite.x, sprite.y, `+${BLOOM_HEAL}`);
    // The picked flower closes and sinks out of sight.
    this.tweens.killTweensOf(sprite);
    this.tweens.add({
      targets: sprite,
      scale: 0.4,
      alpha: 0,
      duration: 260,
      onComplete: () => sprite.destroy()
    });
  }

  // Down to the last life, a golden lily opens somewhere in the water, one to
  // four screens from the frog's spot: out of sight, so it has to be searched
  // for. Nothing points the way to it, and it never shows on the minimap.
  spawnLifeLily() {
    const frog = this.frog;
    for (let i = 0; i < 240; i++) {
      const p = randomPoint(this.terrain, ['deep', 'shallow'], {
        x: frog.x,
        y: frog.y,
        r: LIFE_LILY_MIN
      });
      if (!p) continue;
      const d = Phaser.Math.Distance.Between(p.x, p.y, frog.x, frog.y);
      if (d > LIFE_LILY_MAX) continue;
      const sprite = this.add.image(p.x, p.y, 'life-lily').setDepth(worldDepth(p.y) + 0.3);
      this.tweens.add({
        targets: sprite,
        scale: 1.16,
        alpha: 0.8,
        duration: 1000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
      this.lifeLily = sprite;
      // Said once the swamp's own first line has gone, so it is not overwritten.
      this.time.delayedCall(500, () => {
        if (this.lifeLily === sprite) {
          this.say('On your last life: a golden lily is out in the water somewhere.');
        }
      });
      return true;
    }
    return false;
  }

  // Picking the golden lily gives a life back, so the frog holds two again. It
  // does not come back unless the frog is down to its last life again.
  pickLifeLily() {
    const sprite = this.lifeLily;
    if (!sprite) return;
    this.lifeLily = null;
    this.registry.set('lives', 2);
    this.state.lives = 2;
    this.heal(BLOOM_HEAL);
    haptic('chime');
    sfx.chime();
    this.popText(sprite.x, sprite.y, '+1 life');
    this.say('The golden lily: a life given back.', 4);
    this.tweens.killTweensOf(sprite);
    this.tweens.add({
      targets: sprite,
      scale: 0.3,
      alpha: 0,
      duration: 280,
      onComplete: () => sprite.destroy()
    });
  }

  // The golden lily closes and sinks, once there are two lives again.
  removeLifeLily() {
    const sprite = this.lifeLily;
    this.lifeLily = null;
    if (!sprite) return;
    this.tweens.killTweensOf(sprite);
    this.tweens.add({
      targets: sprite,
      scale: 0.3,
      alpha: 0,
      duration: 260,
      onComplete: () => sprite.destroy()
    });
  }

  // A line in the HUD's tip, for what has just happened in the swamp.
  say(text, seconds = 6) {
    const hud = this.scene.get('Hud');
    if (hud && hud.say) hud.say(text, seconds);
  }

  // A line flashed over the middle of the screen, for news the tip at the foot
  // cannot carry: the guided first run's lesson takes the tip over, so anything
  // said there while a lesson is being taught is never seen.
  flash(text, seconds) {
    const hud = this.scene.get('Hud');
    if (hud && hud.flash) hud.flash(text, seconds);
  }

  // The gems a reward saved for the next run, counted up in gold where the offer
  // stood, so the reward is seen being given rather than only said.
  flashGems(n) {
    const hud = this.scene.get('Hud');
    if (hud && hud.flashGems) hud.flashGems(n);
  }

  // The pause screen spends gems on the firefly lure, if it has a level left and
  // the run can pay for it. Each level brightens it and widens its draw.
  buyLure() {
    const st = this.state;
    if (st.over || !st.paused) return;
    if (st.lure >= MAX_LURE) return;
    const cost = lureCost(st.lure);
    if (st.gems < cost) return;
    st.gems -= cost;
    st.lure += 1;
    st.lureTime = LURE_SECONDS;
    this.lureSprite.setVisible(true);
    // A brighter lure for each level, so it shows what was bought.
    this.lureSprite.setScale(0.85 + 0.15 * st.lure);
    haptic('charge');
    sfx.upgrade();
  }

  // The lure goes out: it no longer draws food, and the pause screen offers it again.
  lureOut() {
    this.state.lure = 0;
    this.state.lureTime = 0;
    this.lureSprite.setVisible(false);
  }

  // Where the lure floats, ahead of the frog, and how far it draws food from.
  lureAt() {
    const st = this.state;
    if (!st.lure) return null;
    const ahead = 42;
    return {
      x: this.frog.x + Math.cos(this.facing) * ahead,
      y: this.frog.y + Math.sin(this.facing) * ahead,
      radius: LURE_RADIUS + (st.lure - 1) * LURE_WIDEN
    };
  }

  // The pause screen spends gems on one upgrade, if it has a level left and the
  // run can pay for it.
  buyUpgrade(key) {
    const st = this.state;
    if (st.over || !st.paused) return;
    const level = st.upgrades[key];
    if (level === undefined || level >= MAX_LEVEL) return;
    const cost = upgradeCost(level);
    if (st.gems < cost) return;
    st.gems -= cost;
    st.upgrades[key] = level + 1;
    haptic('charge');
    sfx.upgrade();
  }

  // A lash let out with no wind is the quick flick it has always been. One let
  // out wound up reaches further and flies faster, and comes back more slowly.
  // The frog turns to face the lash as it goes, so the tongue leaves the snout
  // and the frog is looking at what it strikes.
  fireTongue(angle, wound = 0) {
    if (this.tongue || this.tongueCool > 0 || this.state.over) return;
    this.facing = angle;
    this.frog.setRotation(angle + Math.PI / 2);
    const power = 1 + CHARGE_REACH * wound;
    this.tongue = { angle, len: 0, phase: 'out', grab: null, power, wound };
    haptic('lash');
    sfx.lash(power);
  }

  updateTongue(dt) {
    const tg = this.tongue;
    if (!tg) {
      this.tongueGfx.clear();
      if (this.charge > 0) this.drawWinding();
      return;
    }
    if (tg.phase === 'out') {
      const range = this.tongueRange() * tg.power;
      // The lash is let out in small steps, so a wound lash flying fast cannot
      // pass straight through a creature between two frames.
      let travel = 1000 * tg.power * dt;
      while (travel > 0 && tg.phase === 'out') {
        const step = Math.min(travel, 12);
        travel -= step;
        tg.len = Math.min(range, tg.len + step);
        if (tg.len >= range) tg.phase = 'back';
        this.sweepTongue(tg);
      }
    } else {
      tg.len -= this.tongueBack() * dt;
      if (tg.len <= 0) {
        if (tg.grab) eatCreature(this, tg.grab);
        // A wound lash takes a moment longer before the next one.
        this.tongueCool = 0.25 + CHARGE_COOL * tg.wound;
        this.tongue = null;
        this.tongueGfx.clear();
        return;
      }
    }

    const tip = this.tongueTip(tg);
    if (tg.grab) tg.grab.sprite.setPosition(tip.x, tip.y);
    // Out of the snout and never the middle of the body: a pink lash, thick at
    // the mouth and tapering to a round, sticky tip that snaps straight back.
    const m = this.mouth(tg.angle);
    const mid = {
      x: m.x + Math.cos(tg.angle) * tg.len * 0.35,
      y: m.y + Math.sin(tg.angle) * tg.len * 0.35
    };
    this.tongueGfx.clear();
    this.tongueGfx.lineStyle(7 + 3 * tg.wound, 0xff6f8e, 1);
    this.tongueGfx.lineBetween(m.x, m.y, mid.x, mid.y);
    this.tongueGfx.lineStyle(4 + 2 * tg.wound, 0xff8fa6, 1);
    this.tongueGfx.lineBetween(mid.x, mid.y, tip.x, tip.y);
    this.tongueGfx.fillStyle(0xff6f8e, 1);
    this.tongueGfx.fillCircle(tip.x, tip.y, 6 + 3 * tg.wound);
    this.tongueGfx.fillStyle(0xffd0dc, 0.9);
    this.tongueGfx.fillCircle(tip.x - 1.6, tip.y - 1.6, 2.2 + tg.wound);
  }

  // What the tip of the lash takes as it goes out: the golden lily first, then
  // a lily in bloom, then, out in the open, every mosquito at its tip and the
  // first creature it can grab.
  sweepTongue(tg) {
    const tip = this.tongueTip(tg);
    const life =
      this.lifeLily &&
      Phaser.Math.Distance.Between(this.lifeLily.x, this.lifeLily.y, tip.x, tip.y) <= 30;
    if (life) {
      this.pickLifeLily();
      tg.phase = 'back';
      return;
    }
    const picked =
      this.bloom && Phaser.Math.Distance.Between(this.bloom.x, this.bloom.y, tip.x, tip.y) <= 26;
    if (picked) {
      this.pickBloom(this.bloom);
      tg.phase = 'back';
      return;
    }
    // A frog tucked into a bush or under the water cannot hurt anything with its
    // tongue: the lash still goes out, but it takes nothing.
    if (this.hidden()) return;
    // A sweep of the tongue takes every mosquito at its tip at once, so a
    // thick swarm can give three or four in one lash.
    let swept = 0;
    for (const m of this.creatures) {
      if (m.kind !== 'mosquito' || m.dead) continue;
      if (Phaser.Math.Distance.Between(m.sprite.x, m.sprite.y, tip.x, tip.y) < 22) {
        eatCreature(this, m);
        swept += 1;
      }
    }
    // One shimmer for the whole mouthful, not one per mosquito.
    if (swept > 0) sfx.swarm();
    const hit = this.creatures.find(
      (c) =>
        !c.grabbed &&
        !c.dead &&
        c.kind !== 'rival' &&
        Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, tip.x, tip.y) <= this.grabRadius(c)
    );
    if (hit) {
      tg.phase = 'back';
      if (tongueHit(this, hit, tg.wound) === 'grab') {
        hit.grabbed = true;
        tg.grab = hit;
      }
    }
  }

  // The lash gathered in the mouth: the tip drawn back inside it, a coil of
  // rings behind it, and a glow that widens as the wind reaches full.
  drawWinding() {
    const g = this.tongueGfx;
    const a = this.facing;
    const m = this.mouth(a);
    const k = this.charge;
    g.fillStyle(0xff6f8e, 0.1 + 0.22 * k);
    g.fillCircle(m.x, m.y, 8 + 12 * k);
    // The tip is wound further back the harder the lash is held.
    const back = 18 - 12 * k;
    const tx = m.x - Math.cos(a) * back;
    const ty = m.y - Math.sin(a) * back;
    g.lineStyle(2 + 2 * k, 0xff6f8e, 0.9);
    g.lineBetween(m.x, m.y, tx, ty);
    // One more ring of the coil for every third of the wind.
    const rings = 1 + Math.floor(k * 3);
    for (let i = 0; i < rings; i++) {
      const d = 6 + i * 6;
      g.lineStyle(2, 0xff9fb4, 0.35 + 0.4 * k);
      g.strokeCircle(m.x - Math.cos(a) * d, m.y - Math.sin(a) * d, 3 + i * 1.5 + k * 2);
    }
    g.fillStyle(0xffd6e0, 0.9);
    g.fillCircle(tx, ty, 2.5 + 2 * k);
  }

  // A finger on the swamp winds the lash up toward it: the frog turns to face
  // the spot that was touched straight away, and holding there gathers a long
  // lash that goes when the finger is lifted. A quick tap is the quick lash it
  // has always been. The band at the foot belongs to the controls, and the pause
  // and the sound to the HUD, so a touch there is theirs alone and never a lash.
  onTap(p) {
    const st = this.state;
    if (!this.ready || st.paused || st.over) return;
    const { width, height } = this.scale.gameSize;
    if (onPauseButton(p.x, p.y, width)) return;
    const ui = uiScale(width);
    if (Math.hypot(p.x - (width - 82 * ui), p.y - 36 * ui) < 30 * ui) return;
    if (isTouch() && p.y > height - bandHeight(width)) return;
    this.aimId = p.id;
    this.aimHeld = true;
    this.aimAt(p);
  }

  // A finger still on the swamp keeps the lash pointed where it is held, so a
  // long lash can be aimed across the swamp while it gathers.
  onDrag(p) {
    if (p.id !== this.aimId) return;
    const st = this.state;
    if (!this.ready || st.paused || st.over) return;
    this.aimAt(p);
  }

  // Letting the finger go sends the lash out with whatever wind it gathered: a
  // quick tap is the quick lash it has always been.
  onRelease(p) {
    if (p.id !== this.aimId) return;
    this.aimId = null;
    this.aimHeld = false;
    const st = this.state;
    if (!this.ready || st.paused || st.over) return;
    intent.fire = true;
  }

  // The frog is turned to face a spot on the screen. A touch arrives in the
  // page's own pixels, which is how the screens are laid out, while the camera
  // draws in the screen's own pixels, so it is taken into the camera at the
  // ratio between the two before it is turned into a point in the swamp.
  aimAt(p) {
    const { width } = this.scale.gameSize;
    const cam = this.cameras.main;
    const scale = cam.width / width;
    const at = cam.getWorldPoint(p.x * scale, p.y * scale);
    this.facing = Phaser.Math.Angle.Between(this.frog.x, this.frog.y, at.x, at.y);
    this.frog.setRotation(this.facing + Math.PI / 2);
  }

  // Bites and stings: shake the view and flash the frog. A hit from a gator,
  // snake, heron, duck or the bullfrog breaks the chain at once.
  hurt(n) {
    const st = this.state;
    if (st.over || st.continuing) return;
    st.chain = 0;
    st.chainTime = 0;
    // A bite spoils the challenge of eating flies unbitten, and one of chaining.
    const goal = this.challenge;
    if (goal && (goal.key === 'flies' || goal.key === 'chain')) this.failChallenge();
    this.cameras.main.shake(140, 0.006);
    haptic('bite');
    sfx.bite();
    this.frog.setTint(0xff7070);
    this.time.delayedCall(120, () => {
      if (this.frog.active) this.frog.clearTint();
    });
    this.damage(n);
  }

  damage(n) {
    const st = this.state;
    if (st.over || st.continuing) return;
    st.health = Math.max(0, st.health - n);
    if (st.health <= 0) this.die();
  }

  heal(n) {
    this.state.health = Math.min(this.state.maxHealth, this.state.health + n);
  }

  award(points, x, y) {
    this.state.score += points;
    this.popText(x, y, `+${points}`);
  }

  // A creature swallowed: each one swallowed within CHAIN_SECONDS of the last is
  // worth more, up to CHAIN_MAX times the points.
  swallow(points, x, y) {
    const st = this.state;
    st.chain = st.chainTime > 0 ? Math.min(CHAIN_MAX, st.chain + 1) : 1;
    st.chainTime = CHAIN_SECONDS;
    this.award(points * st.chain, x, y);
    // The first lash that takes a creature is the second lesson done.
    if (this.lesson === 1) this.nextLesson();
  }

  popText(x, y, text) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: '700',
        color: '#f2e7a0',
        stroke: '#0b1a10',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(70);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  die() {
    const st = this.state;
    const lives = this.registry.get('lives') || 1;
    if (lives > 1) {
      // A life is spent: the run carries on from this swamp, keeping the score,
      // the gems, the upgrades and the bullfrog's level, with full health.
      this.registry.set('lives', lives - 1);
      this.registry.set('bossLevel', st.bossLevel);
      this.registry.set('score', st.score);
      this.registry.set('gems', st.gems);
      this.registry.set('upgrades', st.upgrades);
      // The lessons carry on in the swamp that follows, so a life spent in the
      // middle of them does not start them again.
      this.registry.set('lesson', this.lesson);
      this.frog.setVelocity(0, 0);
      this.frog.setTint(0xff7070);
      this.cameras.main.flash(300, 90, 20, 20);
      this.time.delayedCall(900, () => this.scene.restart());
      st.continuing = true;
      return;
    }
    // The run is over, so the next one begins from nothing: what the registry
    // keeps for the swamp that follows a lost life is cleared here too, and a new
    // run never starts with the gems, the tongue and the lessons of this one.
    resetRunRegistry(this.registry);
    st.over = true;
    // When the run ended, so the summary can leave a moment for a thumb to come
    // off the lash, hop or dive button before anything on it answers.
    st.overAt = this.time.now;
    // A score above the stored best becomes the new best, kept on the device.
    st.newBest = st.score > st.best;
    if (st.newBest) {
      st.best = st.score;
      saveBest(st.score);
    }
    // The run's rank comes from its score, the bullfrog level it reached and
    // what it ate, and it goes into the records with the run's tallies. A rank
    // the device had never reached unlocks that rank's skin of the frog.
    st.rank = rankFor(st.score, st.bossLevel, st.eaten);
    const before = loadRecords().rank;
    recordRun({
      score: st.score,
      time: st.runTime,
      gems: st.gemsFound,
      eaten: st.eaten,
      rank: st.rank
    });
    st.newSkin = st.rank > before ? SKINS[st.rank].name : '';
    // A Daily Swamp keeps a best score of its own for the day it was dealt from,
    // so a run finished after midnight is kept under the day it belongs to.
    st.dailyBest = this.daily ? saveDaily(st.score, this.dailyDay) : 0;
    haptic('bite');
    sfx.death();
    this.frog.setVelocity(0, 0);
    this.frog.setTint(0xff7070);
    this.cameras.main.flash(300, 90, 20, 20);
    this.tweens.add({ targets: this.frog, scale: 0.2, alpha: 0.5, duration: 500, ease: 'Back.easeIn' });
  }

  // The optional reward the run can still take, one at a time and each once: a
  // heart given back when the run is over, then the gems it gathered saved for
  // the run after it. It is offered on the summary, never as a card that stops
  // the run on its own.
  offerKind() {
    const st = this.state;
    if (!st || !st.over) return null;
    if (!st.reviveUsed) return 'revive';
    if (!st.bonusUsed) return 'gems';
    return null;
  }

  // The reward was asked for: it is given when the request comes back with a
  // yes, and the run is left exactly as it was when it does not. For now there
  // is no ad behind the request, only a short moment.
  takeOffer() {
    const kind = this.offerKind();
    if (!kind || this.rewarding) return;
    this.rewarding = true;
    requestReward(kind).then((won) => {
      this.rewarding = false;
      if (!won || this.offerKind() !== kind) return;
      if (kind === 'revive') {
        this.state.reviveUsed = true;
        this.revive();
      } else {
        this.state.bonusUsed = true;
        this.bonusGems();
      }
    });
  }

  // The offer was turned down: it is not asked again in this run, and the next
  // one, if there is one, is offered in its place.
  declineOffer() {
    const kind = this.offerKind();
    if (kind === 'revive') this.state.reviveUsed = true;
    else if (kind === 'gems') this.state.bonusUsed = true;
  }

  // A heart was given back: the run carries on from this swamp with its score,
  // its gems, its upgrades and the bullfrog's level, with full health. The frog
  // comes back where it died, so it stands up again out of the water it fell in.
  revive() {
    const st = this.state;
    this.registry.set('lives', 1);
    this.registry.set('bossLevel', st.bossLevel);
    st.lives = 1;
    st.over = false;
    st.newBest = false;
    st.newSkin = '';
    st.dailyBest = 0;
    st.health = st.maxHealth;
    // The frog comes back on the surface with its breath full, whatever it was
    // doing when it was swallowed, so the run is not resumed half under water.
    st.diving = false;
    st.breath = 100;
    this.tweens.killTweensOf(this.frog);
    this.frog.setVelocity(0, 0);
    this.frog.setAlpha(1);
    this.frog.clearTint();
    this.frog.setScale(frogScale(st.bossLevel));
    haptic('chime');
    sfx.chime();
    // Flashed in the middle of the screen, since the tip at the foot belongs to
    // the guided first run's lesson and would replace anything said there.
    this.flash('A heart given back', 2);
  }

  // The gems the run gathered are saved for the run after it, since a run's own
  // gems are spent and lost with it: the next run starts with them, and they are
  // cleared from the device as it takes them, so the reward is given once.
  bonusGems() {
    const st = this.state;
    addBonusGems(st.gemsFound);
    haptic('chime');
    sfx.chime();
    // The number of gems saved is counted up on the summary itself, so the
    // reward is seen being given rather than only said.
    this.flashGems(st.gemsFound);
  }
}
