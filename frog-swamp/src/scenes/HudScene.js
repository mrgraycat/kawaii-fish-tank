// The HUD: health, score, a minimap, the pause and run summary screens, and
// the on-screen controls. Keys and touch both write the same intent.
import { intent, isTouch, uiScale, controlLayout, onControl, onPauseButton } from '../intent.js';
import { WORLD_W, COLS, ROWS } from '../world.js';
import { UPGRADES, MAX_LEVEL, MAX_LURE, upgradeCost, lureCost, LURE_LABEL } from '../upgrades.js';
import { rankName, rankIcon } from '../ranks.js';
import { sfx, isMuted, setMuted } from '../sound.js';
import { frogTexture } from '../scores.js';
import { barsOnly, setBarsOnly } from '../settings.js';
import { onRewardMoment } from '../rewards.js';
import { adsEnabled, offerRunSummaryAd } from '../ads.js';
import { resetRunRegistry } from '../run.js';
import { fitCamera } from '../sharp.js';

// The minimap's square, small enough to leave the swamp the screen while it is
// still a map of what is close by.
const MAP = 96;
// The health bar's length, always the same however much health the frog has.
const HEALTH_W = 180;
// What a run is for, said when a swamp starts or the bullfrog comes back.
const QUEST = 'Eat bugs to heal.\nFollow the crown, then take out the boss frog to raise its level.';
// Said at the start of the day's swamp, which is the same one for everyone.
const DAILY = 'Daily Swamp: the same swamp for everyone today.\nFollow the crown, then take out the boss frog to raise its level.';
const SWATCH = { deep: 0x2a5560, shallow: 0x3c6d63, mud: 0x584734, moss: 0x4c5f30 };
const JOY_R = 46;
// How long the run summary stands before anything on it answers. The frog dies
// with a thumb still on the lash, hop or dive button, and letting go of that is
// never a new run: the summary is read for a moment first.
const SUMMARY_LOCK = 1200;
const FONT = '-apple-system, system-ui, sans-serif';

const inCircle = (p, x, y, r) => Math.hypot(p.x - x, p.y - y) < r;

// Whether the run summary is ready to answer: a moment after the frog dies.
function summaryReady(st, now) {
  return !!st && st.over && now - (st.overAt || 0) >= SUMMARY_LOCK;
}

// A run's time survived, as minutes and seconds, for the summary.
function ranFor(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class HudScene extends Phaser.Scene {
  constructor() {
    super('Hud');
  }

  create() {
    this.touch = isTouch();
    // Whether the screen shows all of the swamp's readings or only the health
    // bars, which is a matter of taste and is kept on the device.
    this.lite = barsOnly();
    // The panel's own size for the controls and the readings, and the band it
    // keeps at the foot: the layout sets all three for the panel in hand.
    this.ui = 1;
    this.bandH = 0;
    this.mapSize = MAP;
    this.joy = { x: 0, y: 0 };
    this.joyId = null;
    this.diveId = null;
    // The pointer holding the tongue button down, and whether the lash was held
    // on the frame before: letting it go sends the lash out. The hop works the
    // same way: held down it winds, and letting it go leaps.
    this.lashId = null;
    this.fireHeld = false;
    this.hopId = null;
    this.hopHeld = false;

    this.bars = this.add.graphics();
    this.bossBar = this.add.graphics();
    this.bossLv = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#f2c230',
        stroke: '#06120c',
        strokeThickness: 3
      })
      .setOrigin(1, 0.5)
      .setVisible(false);
    // What to do, said for a few seconds when a swamp starts or the bullfrog
    // comes back, and an arrow that points the way to the bullfrog.
    this.tip = this.add
      .text(0, 0, QUEST, {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: '700',
        color: '#f2e7a0',
        align: 'center',
        wordWrap: { width: 320 }
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.guide = this.add.graphics().setDepth(5);
    this.guideIcon = this.add
      .image(0, 0, 'icon-crown')
      .setDisplaySize(20, 20)
      .setTint(0xf2c230)
      .setDepth(6)
      .setVisible(false);
    // The guided first run's lesson: a card near the top of the playfield, said
    // one line at a time until each lesson has been done.
    this.lessonGfx = this.add.graphics().setDepth(13);
    this.lessonText = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#f2e7a0',
        align: 'center'
      })
      .setOrigin(0.5, 0)
      .setDepth(14)
      .setVisible(false);
    this.tipTime = 0;
    // A line the swamp said before this HUD was built is said once the run has
    // begun, after the line that says what the run is for, so the first thing the
    // player reads is never a line that has no context.
    if (this.pendingTip) {
      const { text, seconds } = this.pendingTip;
      this.pendingTip = null;
      this.time.delayedCall(2600, () => this.say(text, seconds));
    }
    this.runState = null;
    this.bossRef = null;
    this.dots = this.add.graphics().setDepth(2);
    this.mapGfx = this.add.graphics();
    this.mapTerrain = null;
    this.band = this.add.rectangle(0, 0, 10, 10, 0x10201a, 1).setOrigin(0).setDepth(-1);
    this.ctrl = this.add.graphics();
    this.dim = this.add.rectangle(0, 0, 10, 10, 0x06100b, 0.6).setOrigin(0).setVisible(false).setDepth(10);
    // The pause panel: a card behind the upgrade menu, drawn over the dim.
    this.menuGfx = this.add.graphics().setDepth(10);

    this.heartIcon = this.add.image(0, 0, 'icon-heart').setDisplaySize(20, 20).setTint(0xff6b6b);
    this.bugIcon = this.add.image(0, 0, 'icon-bug').setDisplaySize(20, 20).setTint(0xf2c230);
    this.score = this.add
      .text(0, 0, '0', {
        fontFamily: FONT,
        fontSize: '18px',
        fontStyle: '700',
        color: '#eef8e8',
        stroke: '#06120c',
        strokeThickness: 3
      })
      .setOrigin(0, 0.5);
    // The chain multiplier sits beside the score while a chain holds.
    this.chainText = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#f2c230',
        stroke: '#06120c',
        strokeThickness: 3
      })
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.chainShown = false;
    this.best = this.add
      .text(0, 0, 'Best 0', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '600',
        color: '#b7e2c0',
        stroke: '#06120c',
        strokeThickness: 3
      })
      .setOrigin(0, 0.5);
    this.phaseIcon = this.add.image(0, 0, 'icon-sun').setDisplaySize(20, 20).setTint(0xf6e27a);
    // Lives left: a heart for each, drawn dim once spent.
    this.lives = [0, 1, 2].map(() => this.add.image(0, 0, 'icon-heart').setDisplaySize(18, 18).setTint(0xff6b6b));
    this.pauseIcon = this.add.image(0, 0, 'icon-pause').setDisplaySize(24, 24).setTint(0xeef8e8).setDepth(12);
    // The sound toggle sits beside the pause button.
    this.soundIcon = this.add
      .image(0, 0, 'icon-volume-2')
      .setDisplaySize(22, 22)
      .setTint(0xeef8e8)
      .setDepth(12);
    this.tongueIcon = this.add
      .image(0, 0, 'icon-crosshair')
      .setDisplaySize(30, 30)
      .setTint(0xeef8e8)
      .setVisible(this.touch);
    this.hopIcon = this.add
      .image(0, 0, 'icon-chevrons-up')
      .setDisplaySize(24, 24)
      .setTint(0xeef8e8)
      .setVisible(this.touch);
    this.diveIcon = this.add
      .image(0, 0, 'icon-chevrons-down')
      .setDisplaySize(24, 24)
      .setTint(0xeef8e8)
      .setVisible(this.touch);
    this.msgTitle = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '36px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.msgSub = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '18px',
        color: '#b7d9b0',
        align: 'center',
        wordWrap: { width: 320 }
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    // The swamp's challenge, on the pause card: what this level asks for, how far
    // the run has got with it, and its gems. It is said briefly at the foot of the
    // screen when it is picked, and read here after that, so the playfield is
    // never taken up by it.
    this.goalHead = this.add
      .text(0, 0, 'CHALLENGE', {
        fontFamily: FONT,
        fontSize: '11px',
        fontStyle: '700',
        color: '#7fbf8f'
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.goalLine = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '600',
        color: '#f2e7a0',
        align: 'center'
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    // The settings of what the screen shows: all of the readings, or only the
    // health bars, so the swamp has the screen to itself.
    this.viewBtn = { x: 0, y: 0, w: 0, h: 0 };
    this.viewGfx = this.add.graphics().setDepth(11);
    this.viewIcon = this.add.image(0, 0, 'icon-eye').setDepth(12).setVisible(false);
    this.viewLabel = this.add
      .text(0, 0, 'Screen', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    // The challenge of the swamp is said at the foot of the screen when it is
    // picked, and read on the pause card after that, so nothing of it stays on
    // the playfield. The run summary, which takes the place of the game-over text: the frog,
    // the run's score and the best, the run's tallies, then two buttons.
    this.sumGfx = this.add.graphics().setDepth(11);
    this.sumFrog = this.add.image(0, 0, frogTexture()).setDepth(11).setVisible(false);
    // The run's rank: a round badge with its symbol, and its name under it.
    this.sumBadge = this.add.graphics().setDepth(11);
    this.sumBadgeIcon = this.add
      .image(0, 0, 'icon-star')
      .setDisplaySize(22, 22)
      .setTint(0xf2c230)
      .setDepth(11)
      .setVisible(false);
    this.sumRank = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#f2c230' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.sumScore = this.add
      .text(0, 0, '0', { fontFamily: FONT, fontSize: '54px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.sumBest = this.add
      .text(0, 0, 'Best 0', { fontFamily: FONT, fontSize: '17px', fontStyle: '600', color: '#f2c230' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.sumNew = this.add
      .text(0, 0, 'New best', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#7ef0c0' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    // A run that reached a rank the device had never reached earns its skin, and
    // the summary says so under the new-best line.
    this.sumSkin = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#f2c230' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    this.sumRows = ['Gems collected', 'Creatures eaten', 'Time survived'].map((label) => ({
      label: this.add
        .text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#b7d9b0' })
        .setOrigin(0, 0.5)
        .setDepth(11)
        .setVisible(false),
      value: this.add
        .text(0, 0, '0', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#eef8e8' })
        .setOrigin(1, 0.5)
        .setDepth(11)
        .setVisible(false)
    }));
    this.sumButtons = [];
    this.retryIcon = this.add.image(0, 0, 'icon-rotate-ccw').setTint(0xd9f5c5).setDepth(12).setVisible(false);
    this.titleIcon = this.add.image(0, 0, 'icon-home').setTint(0xd9f5c5).setDepth(12).setVisible(false);
    // The optional reward on the run summary, one at a time: the offer in gold,
    // and "No thanks" beside it. It is answered by these two taps alone, so no
    // card of its own ever stops the run to ask.
    this.rewardGfx = this.add.graphics().setDepth(11);
    this.rewardBtn = { x: 0, y: 0, w: 0, h: 0 };
    this.noThanksBtn = { x: 0, y: 0, w: 0, h: 0 };
    this.rewardText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#12241b' })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    this.noThanks = this.add
      .text(0, 0, 'No thanks', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    // A line flashed over the middle of the screen, for what has just happened
    // and would be lost in the tip at the foot: a heart given back is news the
    // player must see, and the tip's line belongs to the guided first run.
    this.flashText = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '20px',
        fontStyle: '700',
        color: '#f2c230',
        stroke: '#06120c',
        strokeThickness: 4,
        align: 'center'
      })
      .setOrigin(0.5)
      .setDepth(13)
      .setVisible(false);
    this.flashTween = null;
    // The gems a reward saved, counted up in the offer's own pill as soon as it
    // is given, and the moment that count stops being shown.
    this.gemShown = 0;
    this.gemFlashUntil = 0;
    this.gemFlash = 0;
    // The offer on the summary, and when the one now standing appeared: a fresh
    // offer takes the place of the one just answered, in the same spot, so its
    // buttons wait a moment before they take a tap.
    this.offerKindSeen = null;
    this.offerAt = 0;
    // Set while the summary's interstitial is open, so a second tap cannot
    // start another run underneath it. Stays false when ads are off.
    this.summaryBreak = false;
    this.sumK = 1;
    // Everything the run summary draws, so the whole of it can be drawn quieter
    // for the moment after the frog dies, while none of it answers yet.
    this.sumParts = [
      this.sumGfx,
      this.sumFrog,
      this.sumBadge,
      this.sumBadgeIcon,
      this.sumRank,
      this.sumScore,
      this.sumBest,
      this.sumNew,
      this.sumSkin,
      this.retryIcon,
      this.titleIcon,
      this.rewardGfx,
      this.rewardText,
      this.noThanks,
      ...this.sumRows.flatMap((row) => [row.label, row.value])
    ];
    this.sumAlpha = 1;
    // The moment a reward is given is said in the tip, so nothing of it stands
    // on the screen but the offer itself.
    onRewardMoment(() => {
      this.say('Bonus!', 2);
      sfx.chime();
    });

    // The pause screen's upgrade menu: the gem count, then a row per upgrade
    // with its pips of levels and what the next one costs.
    this.gemIcon = this.add.image(0, 0, 'icon-gem').setDisplaySize(18, 18).setTint(0x7ef0c0);
    this.gemIcon.setDepth(11).setVisible(false);
    this.gemLine = this.add
      .text(0, 0, '0', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0, 0.5)
      .setDepth(11)
      .setVisible(false);
    this.pips = this.add.graphics().setDepth(11);
    // The card's two ends: how to play and the restart side by side at its left,
    // and the way out of the menu at its right. Restart asked before it started
    // the run again, and a tap meant for the way out used to start it by mistake,
    // so the way out stands alone in the corner that is not restart's, with the X
    // that every screen closes with. The restart asks before it does.
    this.helpBtn = { x: 0, y: 0, r: 0 };
    this.helpIcon = this.add
      .image(0, 0, 'icon-book-open')
      .setTint(0xd9f5c5)
      .setDepth(12)
      .setVisible(false);
    this.restartBtn = { x: 0, y: 0, r: 0 };
    this.restartIcon = this.add
      .image(0, 0, 'icon-rotate-ccw')
      .setTint(0xd9f5c5)
      .setDepth(12)
      .setVisible(false);
    this.exitBtn = { x: 0, y: 0, r: 0 };
    this.exitIcon = this.add
      .image(0, 0, 'icon-x')
      .setTint(0xd9f5c5)
      .setDepth(12)
      .setVisible(false);
    // Beside the way out, the way home: the start screen, where the frog's skin
    // is picked. It ends the run, so it asks before it goes.
    this.homeBtn = { x: 0, y: 0, r: 0 };
    this.homeIcon = this.add.image(0, 0, 'icon-home').setTint(0xd9f5c5).setDepth(12).setVisible(false);
    this.confirming = false;
    // Which of the card's two ends asked: 'restart' the run again, or 'title' the
    // start screen.
    this.confirmKind = 'restart';
    this.confirmGfx = this.add.graphics().setDepth(12);
    this.confirmTitle = this.add
      .text(0, 0, 'Restart the run?', {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: '700',
        color: '#eef8e8'
      })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    this.confirmSub = this.add
      .text(0, 0, 'This swamp starts again from the beginning.', {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#b7d9b0',
        align: 'center'
      })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    this.confirmButtons = [];
    this.confirmYes = this.add
      .text(0, 0, 'Restart', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#12241b' })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    this.confirmNo = this.add
      .text(0, 0, 'Cancel', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5)
      .setDepth(12)
      .setVisible(false);
    // A quiet heading over the rows, so the card reads from the top down.
    this.section = this.add
      .text(0, 0, 'SPEND GEMS', { fontFamily: FONT, fontSize: '11px', fontStyle: '700', color: '#7fbf8f' })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);
    // The tongue upgrades, then the firefly lure, each on its own row.
    this.rows = [...UPGRADES, { key: 'lure', label: LURE_LABEL }].map((u) => ({
      key: u.key,
      y: 0,
      label: this.add
        .text(0, 0, u.label, { fontFamily: FONT, fontSize: '16px', color: '#b7d9b0' })
        .setOrigin(0, 0.5)
        .setDepth(11)
        .setVisible(false),
      cost: this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '600', color: '#f2c230' })
        .setOrigin(1, 0.5)
        .setDepth(11)
        .setVisible(false)
    }));

    const kb = this.input.keyboard;
    kb.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
    this.cursors = kb.createCursorKeys();
    this.wasd = kb.addKeys('W,A,S,D');
    this.keyP = kb.addKey('P');
    this.keyEsc = kb.addKey('ESC');
    this.keyR = kb.addKey('R');
    this.keyEnter = kb.addKey('ENTER');
    this.key1 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    this.key2 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    this.key3 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE);
    this.key4 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR);
    this.key5 = kb.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE);
    this.keyDive = kb.addKey('C');
    this.keyMute = kb.addKey('M');
    this.keyHelp = kb.addKey('H');
    this.keyTitle = kb.addKey('T');
    this.keyView = kb.addKey('V');
    // The optional reward of the run summary is answered from the keyboard as by
    // a tap: yes, or no thanks.
    this.keyNo = kb.addKey('N');

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);
  }

  layout({ width: w, height: h }) {
    fitCamera(this.cameras.main, w, h);
    // The panel's own size for the controls and the readings: a tablet gets a
    // bigger pad, bigger buttons and bigger words, and a phone gets exactly what
    // it has always had.
    const ui = uiScale(w, h);
    this.ui = ui;
    const controls = this.touch ? controlLayout(w, h) : null;
    const band = controls ? controls.band : 0;
    this.bandH = band;
    this.overlay = !!(controls && controls.overlay);
    const play = Math.max(1, h - band);
    // The readings and the map are drawn for a tall phone. A short one scales
    // that cluster down so it stays above the controls. At full size the cluster
    // wants about 230px, which every portrait phone here has to spare.
    const chrome = Math.min(ui, play / 230);
    this.chrome = chrome;
    const pauseClear = 64 * ui + 4;
    this.mapSize = Math.min(MAP * chrome, Math.max(52 * chrome, w - 240 * chrome));
    // The map is drawn again at the new size, since the swamp itself is the same
    // one it was: a tablet's map is the bigger for its bigger screen.
    this.mapTerrain = null;
    // The readings at the top left, in one column, sized to the panel. Every
    // icon and every word in the corner starts on the same left edge — the heart
    // and the health bar, the bug and the score, the day, the best and the lives
    // — so the corner reads straight down the screen instead of stepping in and
    // out of line.
    const ink = 16 * chrome;
    this.heartIcon.setOrigin(0, 0.5).setPosition(ink, 26 * chrome).setDisplaySize(20 * chrome, 20 * chrome);
    this.bugIcon.setOrigin(0, 0.5).setPosition(ink, 58 * chrome).setDisplaySize(20 * chrome, 20 * chrome);
    this.score.setPosition(ink + 28 * chrome, 58 * chrome).setFontSize(`${Math.round(18 * chrome)}px`);
    this.phaseIcon.setOrigin(0, 0.5).setPosition(ink, 90 * chrome).setDisplaySize(20 * chrome, 20 * chrome);
    this.best.setPosition(ink, 122 * chrome).setFontSize(`${Math.round(14 * chrome)}px`);
    this.chainText.setFontSize(`${Math.round(14 * chrome)}px`);
    this.lives.forEach((heart, i) => {
      heart
        .setOrigin(0, 0.5)
        .setPosition(ink + i * 22 * chrome, 146 * chrome)
        .setDisplaySize(18 * chrome, 18 * chrome);
    });
    this.mapX = w - 16 * chrome - this.mapSize;
    this.mapY = Math.max(72 * chrome, pauseClear);
    // The health bar stays left of the map. On a narrow phone it shortens
    // instead of running under the map; on a normal phone it stays 180.
    const barX = 44 * chrome;
    let barW = HEALTH_W * chrome;
    if (barX + barW > this.mapX - 8) barW = Math.max(64 * chrome, this.mapX - 8 - barX);
    this.barX = barX;
    this.barW = barW;
    // With the map put away, the bullfrog's bar rises to the top of the panel,
    // in the corner the map had, rather than hanging in the middle of the view.
    // It keeps below the pause and sound buttons, so it reaches over neither.
    this.bossY = this.lite ? 64 * chrome : this.mapY + this.mapSize + 10 * chrome;
    this.bossLv
      .setPosition(this.mapX - 6 * ui, this.bossY + 5 * chrome)
      .setFontSize(`${Math.round(14 * chrome)}px`);
    const tipY = controls && controls.overlay ? controls.joyY - controls.joyR - 36 * ui : h - band - 46 * ui;
    if (controls && controls.overlay) {
      const left = controls.joyX + controls.joyR + 12;
      // The countdown sits just left of the map, so the tip stops before it.
      const countdownLeft = this.mapX - 190 * chrome;
      const right = Math.min(controls.diveX - controls.btnR - 12, countdownLeft - 8);
      const room = Math.max(96, right - left);
      this.tip.setWordWrapWidth(room).setPosition(left + room / 2, tipY);
    } else if (play < 280) {
      const countdownLeft = this.mapX - 148 * chrome;
      const room = Math.max(96, countdownLeft - 20);
      this.tip.setWordWrapWidth(room).setPosition(16 + room / 2, tipY);
    } else {
      this.tip.setWordWrapWidth(Math.min(w - 40, 340 * ui)).setPosition(w / 2, tipY);
    }
    this.tip.setFontSize(`${Math.max(11, Math.round(12.5 * Math.min(ui, chrome + 0.15)))}px`);
    // The flashed line sits over the middle of the swamp, above the controls and
    // clear of the tip and of the guided first run's lesson, which is at the foot.
    this.flashText
      .setPosition(w / 2, (h - band) / 2)
      .setFontSize(`${Math.round(Phaser.Math.Clamp(w / 19, 15, 24) * Math.min(1.3, ui))}px`)
      .setWordWrapWidth(Math.min(w - 48, 360));
    // The map is drawn slightly transparent, so the swamp shows through it: it is
    // a hint of where things are, not a screen of its own.
    this.mapGfx.setAlpha(0.78).setPosition(this.mapX, this.mapY);
    this.pauseX = w - 36 * ui;
    this.pauseY = 36 * ui;
    this.pauseIcon.setPosition(this.pauseX, this.pauseY).setDisplaySize(24 * ui, 24 * ui);
    this.soundX = w - 82 * ui;
    this.soundY = 36 * ui;
    this.soundIcon.setPosition(this.soundX, this.soundY).setDisplaySize(22 * ui, 22 * ui);
    // The pad on the left and the lash, hop and dive on the right. Upright they
    // sit in the band. Sideways they float in the lower corners so the swamp
    // keeps the middle of the screen.
    const c = controls || {
      btnR: 32,
      joyR: 48,
      joyX: 60,
      joyY: h - 95,
      tongueX: w - 40,
      hopX: w - 110,
      diveX: w - 180,
      tongueY: h - 95,
      hopY: h - 95,
      diveY: h - 95
    };
    this.btnR = c.btnR;
    this.joyR = c.joyR;
    this.joyX = c.joyX;
    this.joyY = c.joyY;
    this.tongueX = c.tongueX;
    this.tongueY = c.tongueY;
    this.hopX = c.hopX;
    this.hopY = c.hopY;
    this.diveX = c.diveX;
    this.diveY = c.diveY;
    this.tongueIcon
      .setPosition(this.tongueX, this.tongueY)
      .setDisplaySize(this.btnR * 0.9, this.btnR * 0.9);
    this.hopIcon.setPosition(this.hopX, this.hopY).setDisplaySize(this.btnR * 0.75, this.btnR * 0.75);
    this.diveIcon.setPosition(this.diveX, this.diveY).setDisplaySize(this.btnR * 0.75, this.btnR * 0.75);
    this.band.setPosition(0, h - band);
    this.band.width = w;
    this.band.height = band;
    this.band.setVisible(band > 0);
    this.dim.width = w;
    this.dim.height = h;
    this.w = w;
    this.h = h;
    this.placeTexts();
    this.layoutSummary();
    // The question's words are sized from the card that holds them, so a screen
    // measured again makes them again.
    this.confirmLabel = null;
  }

  // A short panel stacks the pause card in order. Each part is given its own
  // band, and the next part starts after that band, so nothing can overlap.
  placeStacked(cx, bw) {
    const { w, h } = this;
    const rows = this.rows.length;
    const ideal = [32, 8, 28, 8, 46, 8, 16, 6, rows * 24 + (rows - 1) * 4, 12, 44, 8, 30];
    const need = ideal.reduce((n, v) => n + v, 0);
    const margin = 8;
    const k = Math.min(1, Math.max(0.55, (h - margin * 2) / need));
    const s = (n) => n * k;
    let y = Math.max(margin, (h - need * k) / 2);
    const cardTop = y;
    const titleY = y + s(32) / 2;
    y += s(32) + s(8);
    const gemY = y + s(28) / 2;
    y += s(28) + s(8);
    const goalHeadY = y + s(14);
    const goalLineY = y + s(32);
    y += s(46) + s(8);
    const sectionY = y + s(16) / 2;
    y += s(16) + s(6);
    const rowH = s(24);
    const rowGap = rowH + s(4);
    this.rowH = rowH - 2;
    this.rowGap = rowGap;
    this.rowHit = rowH / 2;
    this.rows.forEach((row, i) => {
      row.y = y + rowH / 2 + i * rowGap;
      row.label.setPosition(cx - bw / 2 + 16, row.y).setFontSize(`${Math.max(11, Math.round(15 * k))}px`);
      row.cost.setPosition(cx + bw / 2 - 16, row.y).setFontSize(`${Math.max(10, Math.round(13 * k))}px`);
    });
    y += rows * rowGap - s(4) + s(12);
    const subY = y + s(44) / 2;
    y += s(44) + s(8);
    const viewH = s(30);
    const viewY = y;
    y += viewH;
    const cardH = y - cardTop;
    this.menuK = k;
    this.menuStacked = true;
    this.menuSpec = null;
    this.menuBox = { x: cx - bw / 2, y: cardTop, w: bw, h: cardH };
    this.msgTitle.setPosition(cx, titleY).setFontSize(`${Math.max(16, Math.round(26 * k))}px`);
    const br = Math.max(14, 16 * k);
    this.helpBtn = { x: cx - bw / 2 + 22, y: titleY, r: br };
    this.helpIcon.setPosition(this.helpBtn.x, this.helpBtn.y).setDisplaySize(br, br);
    this.restartBtn = { x: cx - bw / 2 + 22 + br * 2 + 8, y: titleY, r: br };
    this.restartIcon.setPosition(this.restartBtn.x, this.restartBtn.y).setDisplaySize(br, br);
    this.exitBtn = { x: cx + bw / 2 - 22, y: titleY, r: br };
    this.exitIcon.setPosition(this.exitBtn.x, this.exitBtn.y).setDisplaySize(br * 0.9, br * 0.9);
    this.homeBtn = { x: cx + bw / 2 - 22 - br * 2 - 8, y: titleY, r: br };
    this.homeIcon.setPosition(this.homeBtn.x, this.homeBtn.y).setDisplaySize(br, br);
    this.gemIcon.setPosition(cx - 36 * k, gemY).setDisplaySize(16 * k, 16 * k);
    this.gemLine.setPosition(cx - 18 * k, gemY).setFontSize(`${Math.max(12, Math.round(15 * k))}px`);
    this.goalHead
      .setPosition(cx, goalHeadY)
      .setFontSize(`${Math.max(9, Math.round(11 * k))}px`)
      .setLetterSpacing(1);
    this.goalLine
      .setPosition(cx, goalLineY)
      .setFontSize(`${Math.max(10, Math.round(13 * k))}px`)
      .setWordWrapWidth(bw - 36);
    this.section
      .setPosition(cx, sectionY)
      .setFontSize(`${Math.max(9, Math.round(11 * k))}px`)
      .setLetterSpacing(1);
    this.pipX = cx + 8;
    this.msgSub
      .setPosition(cx, subY)
      .setFontSize(`${Math.max(10, Math.round(12 * k))}px`)
      .setWordWrapWidth(bw - 28);
    const vw = Math.min(220, bw - 36);
    this.viewBtn = { x: cx - vw / 2, y: viewY, w: vw, h: viewH };
    this.viewIcon.setPosition(this.viewBtn.x + 18, viewY + viewH / 2).setDisplaySize(14, 14);
    this.viewLabel
      .setPosition(this.viewBtn.x + vw / 2 + 8, viewY + viewH / 2)
      .setFontSize(`${Math.max(11, Math.round(12 * k))}px`);
    this.placeConfirm(cx, k);
  }

  placeConfirm(cx, k) {
    const { w, h } = this;
    const cbw = Math.min(w - 36, 320);
    const cbh = Math.min(220 * k, h - 16);
    let ctop = h / 2 - cbh / 2;
    if (ctop < 8) ctop = 8;
    if (ctop + cbh > h - 8) ctop = Math.max(8, h - 8 - cbh);
    this.confirmBox = { x: cx - cbw / 2, y: ctop, w: cbw, h: cbh };
    this.confirmTitle.setPosition(cx, ctop + cbh * 0.22).setFontSize(`${Math.max(16, Math.round(24 * k))}px`);
    this.confirmSub
      .setPosition(cx, ctop + cbh * 0.46)
      .setFontSize(`${Math.max(11, Math.round(14 * k))}px`)
      .setWordWrapWidth(cbw - 36);
    const btnW = Math.min(120 * k, (cbw - 48) / 2);
    const btnH = Math.min(44 * k, cbh * 0.22);
    const btnY = ctop + cbh - btnH / 2 - 12;
    this.confirmButtons = [
      { key: 'restart', x: cx - btnW / 2 - 8, y: btnY, w: btnW, h: btnH },
      { key: 'cancel', x: cx + btnW / 2 + 8, y: btnY, w: btnW, h: btnH }
    ];
    this.confirmYes.setPosition(this.confirmButtons[0].x, btnY).setFontSize(`${Math.max(12, Math.round(16 * k))}px`);
    this.confirmNo.setPosition(this.confirmButtons[1].x, btnY).setFontSize(`${Math.max(12, Math.round(16 * k))}px`);
  }

  // The pause panel: a card down the middle of the playfield, clear of the touch
  // band. It holds the title, the gem count and a card per upgrade. Its parts
  // are measured in turn from the top of the card, and the whole of it shrinks
  // on a short screen, so no line of it ever reaches another.
  placeTexts() {
    const { w, h } = this;
    const cx = w / 2;
    // The card is the panel's own size: a tablet's card is wider, so its rows
    // and its words have the room a thumb and an eye need at that size.
    const area = h - this.bandH;
    const bw = Math.min(w - 36, 360 * this.ui);
    // A short screen stacks the card from the top with a gap after every part,
    // so a row can never land on the line under it. A tall phone keeps the
    // original column.
    if (h < 560) {
      this.placeStacked(cx, bw);
      return;
    }
    // The column of the card, measured from its top: the title, the gem chip,
    // the challenge, the rows to buy, the hint, and the screen setting at the
    // foot. Every part sits inside the card, and the card is sized from them.
    const need = 500;
    const TOP = 72;
    const spec = { title: 32, gem: 93, rule: 60, gemChip: 76, goalH: 124, goalL: 152, section: 210, row0: 238, row1: 384, sub: 416, view: 448, viewH: 34 };
    this.menuSpec = spec;
    this.menuStacked = false;
    this.rowH = 0;
    this.rowHit = 0;
    // The card fills what the panel can give it, at the panel's own size: a
    // tablet's card is the bigger for its bigger screen, and a phone's is exactly
    // what it has always been. On a short screen it may cover the control band,
    // which is not used while the game is paused, so the card stays on screen.
    const raw = (area - TOP - 8) / need;
    const fit = (h - TOP - 8) / need;
    const k = Phaser.Math.Clamp(Math.max(raw, Math.min(fit, this.ui || 1)), 0.42, this.ui || 1);
    const bh = need * k;
    const top = Math.max(TOP, area / 2 - bh / 2);
    this.menuK = k;
    this.menuBox = { x: cx - bw / 2, y: top, w: bw, h: bh };
    this.msgTitle.setPosition(cx, top + spec.title * k).setFontSize(`${Math.round(30 * k)}px`);
    // The card's two ends: how to play and the restart side by side at its left,
    // and the way out of the menu alone at its right, which no tap of a restart
    // can reach by mistake.
    this.helpBtn = { x: cx - bw / 2 + 30 * k, y: top + spec.title * k, r: 17 * k };
    this.helpIcon.setPosition(this.helpBtn.x, this.helpBtn.y).setDisplaySize(19 * k, 19 * k);
    this.restartBtn = { x: cx - bw / 2 + 72 * k, y: top + spec.title * k, r: 17 * k };
    this.restartIcon.setPosition(this.restartBtn.x, this.restartBtn.y).setDisplaySize(19 * k, 19 * k);
    this.exitBtn = { x: cx + bw / 2 - 30 * k, y: top + spec.title * k, r: 17 * k };
    this.exitIcon.setPosition(this.exitBtn.x, this.exitBtn.y).setDisplaySize(17 * k, 17 * k);
    this.homeBtn = { x: cx + bw / 2 - 72 * k, y: top + spec.title * k, r: 17 * k };
    this.homeIcon.setPosition(this.homeBtn.x, this.homeBtn.y).setDisplaySize(18 * k, 18 * k);
    this.gemIcon.setPosition(cx - 40 * k, top + spec.gem * k).setDisplaySize(18 * k, 18 * k);
    this.gemLine.setPosition(cx - 22 * k, top + spec.gem * k).setFontSize(`${Math.round(16 * k)}px`);
    // The challenge of this swamp, under the gem count: what it asks for and what
    // it pays, kept here rather than on the playfield.
    this.goalHead
      .setPosition(cx, top + spec.goalH * k)
      .setFontSize(`${Math.round(11 * k)}px`)
      .setLetterSpacing(Math.max(1, 2 * k));
    this.goalLine
      .setPosition(cx, top + spec.goalL * k)
      .setFontSize(`${Math.round(14 * k)}px`)
      .setWordWrapWidth(bw - 48 * k);
    this.section
      .setPosition(cx, top + spec.section * k)
      .setFontSize(`${Math.round(11 * k)}px`)
      .setLetterSpacing(Math.max(1, 2 * k));
    this.pipX = cx + 10 * k;
    // The rows fill the card between the challenge and the hint at its foot, so
    // they always fit however short the screen is.
    const first = top + spec.row0 * k;
    const last = top + spec.row1 * k;
    this.rowGap = (last - first) / Math.max(1, this.rows.length - 1);
    this.rows.forEach((row, i) => {
      row.y = first + i * this.rowGap;
      row.label.setPosition(this.menuBox.x + 22 * k, row.y).setFontSize(`${Math.round(16 * k)}px`);
      row.cost.setPosition(this.menuBox.x + bw - 22 * k, row.y).setFontSize(`${Math.round(14 * k)}px`);
    });
    this.msgSub
      .setPosition(cx, top + spec.sub * k)
      .setFontSize(`${Math.round(13 * k)}px`)
      .setWordWrapWidth(bw - 44 * k);
    // The screen setting, at the card's foot: all of the readings, or only the
    // health bars, so the player can give the swamp more of the screen.
    const vw = Math.min(246 * k, bw - 40);
    const vh = spec.viewH * k;
    this.viewBtn = { x: cx - vw / 2, y: top + spec.view * k, w: vw, h: vh };
    this.viewIcon
      .setPosition(this.viewBtn.x + 22 * k, this.viewBtn.y + vh / 2)
      .setDisplaySize(16 * k, 16 * k);
    this.viewLabel
      .setPosition(this.viewBtn.x + vw / 2 + 10 * k, this.viewBtn.y + vh / 2)
      .setFontSize(`${Math.round(12 * k)}px`);

    // The card that asks before the run is started again, over the pause card.
    const cbw = Math.min(w - 48, 320);
    const cbh = 220 * k;
    let ctop = area / 2 - cbh / 2;
    if (ctop < 8) ctop = 8;
    if (ctop + cbh > h - 8) ctop = Math.max(8, h - 8 - cbh);
    this.confirmBox = { x: cx - cbw / 2, y: ctop, w: cbw, h: cbh };
    this.confirmTitle.setPosition(cx, ctop + 44 * k).setFontSize(`${Math.round(26 * k)}px`);
    this.confirmSub
      .setPosition(cx, ctop + 96 * k)
      .setFontSize(`${Math.round(14 * k)}px`)
      .setWordWrapWidth(cbw - 48 * k);
    const btnW = Math.min(120 * k, (cbw - 60) / 2);
    const btnH = 44 * k;
    const btnY = ctop + cbh - 44 * k;
    this.confirmButtons = [
      { key: 'restart', x: cx - btnW / 2 - 8 * k, y: btnY, w: btnW, h: btnH },
      { key: 'cancel', x: cx + btnW / 2 + 8 * k, y: btnY, w: btnW, h: btnH }
    ];
    this.confirmYes
      .setPosition(this.confirmButtons[0].x, btnY)
      .setFontSize(`${Math.round(16 * k)}px`);
    this.confirmNo
      .setPosition(this.confirmButtons[1].x, btnY)
      .setFontSize(`${Math.round(16 * k)}px`);
  }

  // The pause card: a soft shadow, a dark green panel with a gold rule under the
  // title, a chip for the gem count, and a card for each upgrade row.
  drawPauseMenu(menu) {
    const g = this.menuGfx;
    g.clear();
    if (!menu) return;
    const b = this.menuBox;
    const k = this.menuK || 1;
    const cx = this.w / 2;
    g.fillStyle(0x04100a, 0.45);
    g.fillRoundedRect(b.x - 4, b.y + 6, b.w + 8, b.h + 4, 26 * k);
    g.fillStyle(0x102a20, 0.97);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, 22 * k);
    g.lineStyle(2, 0x9fe3a0, 0.45);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, 22 * k);
    g.lineStyle(2, 0xf2c230, 0.32);
    const rule = this.menuStacked
      ? (this.msgTitle.y - b.y + this.gemIcon.y - b.y) / 2
      : ((this.menuSpec && this.menuSpec.rule) || 60) * k;
    const ch = this.menuStacked ? Math.max(22, 34 * k) : 34 * k;
    const chipTop = this.menuStacked
      ? this.gemIcon.y - ch / 2
      : b.y + ((this.menuSpec && this.menuSpec.gemChip) || 76) * k;
    g.lineBetween(b.x + 24 * k, b.y + rule, b.x + b.w - 24 * k, b.y + rule);
    // The gem chip.
    const cw = 118 * k;
    g.fillStyle(0x0b1a10, 0.8);
    g.fillRoundedRect(cx - cw / 2, chipTop, cw, ch, ch / 2);
    g.lineStyle(1.5, 0x7ef0c0, 0.45);
    g.strokeRoundedRect(cx - cw / 2, chipTop, cw, ch, ch / 2);
    // A card per upgrade row, sized to the gap between rows.
    const rh = this.rowH > 0 ? this.rowH : Math.min(46, (this.rowGap || 46) - 6 * k);
    for (const row of this.rows) {
      g.fillStyle(0x14382c, 0.92);
      g.fillRoundedRect(b.x + 14 * k, row.y - rh / 2, b.w - 28 * k, rh, 12);
      g.lineStyle(1.5, 0x9fe3a0, 0.16);
      g.strokeRoundedRect(b.x + 14 * k, row.y - rh / 2, b.w - 28 * k, rh, 12);
    }
    // The card's four small round buttons: how to play and the restart side by
    // side at its left, and the way home beside the way out at its right. The way
    // out is ringed in gold, since closing the menu is what a thumb reaches for
    // most.
    for (const btn of [this.helpBtn, this.restartBtn, this.homeBtn, this.exitBtn]) {
      const out = btn === this.exitBtn;
      g.fillStyle(0x0b1a10, 0.85);
      g.fillCircle(btn.x, btn.y, btn.r);
      g.lineStyle(1.8, out ? 0xf2c230 : 0x9fe3a0, out ? 0.75 : 0.5);
      g.strokeCircle(btn.x, btn.y, btn.r);
    }
    // The challenge's panel, under the gem chip: its own dark card so the goal
    // reads as what this swamp asks for, and not as one more row to buy. It is
    // sized to the two lines it holds, so neither reaches its edge.
    if (this.goalHead.visible) {
      const gy = this.goalHead.y - 13 * k;
      const gb = this.goalLine.y + this.goalLine.height / 2 + 9 * k;
      g.fillStyle(0x1d3b33, 0.7);
      g.fillRoundedRect(b.x + 14 * k, gy, b.w - 28 * k, gb - gy, 12);
      g.lineStyle(1.5, 0xf2c230, 0.3);
      g.strokeRoundedRect(b.x + 14 * k, gy, b.w - 28 * k, gb - gy, 12);
    }
    // The screen setting at the card's foot: a pill that says what the screen
    // shows, and switches between all of the readings and only the health bars.
    const vb = this.viewBtn;
    if (vb && vb.w) {
      g.fillStyle(0x1d4a38, 0.9);
      g.fillRoundedRect(vb.x, vb.y, vb.w, vb.h, vb.h / 2);
      g.lineStyle(1.5, 0x9fe3a0, 0.4);
      g.strokeRoundedRect(vb.x, vb.y, vb.w, vb.h, vb.h / 2);
    }
  }

  // The card that asks before the run is started again: a question, a line under
  // it, and two buttons, one to start the swamp again and one to go back.
  drawConfirm(show) {
    const g = this.confirmGfx;
    g.clear();
    if (!show) return;
    const b = this.confirmBox;
    const k = this.menuK || 1;
    g.fillStyle(0x04100a, 0.55);
    g.fillRoundedRect(b.x - 4, b.y + 6, b.w + 8, b.h + 4, 26 * k);
    g.fillStyle(0x102a20, 0.99);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, 22 * k);
    g.lineStyle(2, 0x9fe3a0, 0.45);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, 22 * k);
    g.lineStyle(2, 0xf2c230, 0.32);
    g.lineBetween(b.x + 24 * k, b.y + 66 * k, b.x + b.w - 24 * k, b.y + 66 * k);
    for (const btn of this.confirmButtons) {
      const gold = btn.key === 'restart';
      g.fillStyle(gold ? 0xf2c230 : 0x1d4a38, 0.95);
      g.fillRoundedRect(btn.x - btn.w / 2, btn.y - btn.h / 2, btn.w, btn.h, btn.h / 2);
      g.lineStyle(2, gold ? 0xfff0b0 : 0x9fe3a0, 0.6);
      g.strokeRoundedRect(btn.x - btn.w / 2, btn.y - btn.h / 2, btn.w, btn.h, btn.h / 2);
    }
  }

  // The run summary stacked down the middle of the panel, whole above the band
  // the touch controls sit in: the frog, the rank, the score and the best, the
  // tallies, then two pill buttons. Its parts are measured in turn from the top
  // and the whole column shrinks on a short screen, so none sits on another.
  layoutSummary() {
    const { w, h } = this;
    const area = h - this.bandH;
    const cx = w / 2;
    const parts = [
      ['frog', 120, 8],
      ['badge', 44, 4],
      ['rank', 16, 2],
      ['score', 54, 4],
      ['best', 20, 4],
      ['new', 16, 4],
      ['skin', 16, 10],
      ['rows', 96, 18],
      ['reward', 48, 8],
      ['buttons', 52, 0]
    ];
    const need = parts.reduce((n, p) => n + p[1] + p[2], 0);
    // The summary starts below the readings at the top of the screen — the health
    // bar and the lives — so its frog never reaches over them, and its whole
    // column is scaled to fit between that line and the band the touch controls
    // sit in, so every part of it stays inside the panel.
    const TOP = 70;
    const room = Math.max(120, area - TOP - 6);
    // The column is as wide as the panel can take: a tablet's summary is the
    // bigger for the bigger screen, and a phone's is exactly as it was.
    const ui = this.ui || 1;
    let k = Phaser.Math.Clamp(Math.min(room / need, (w / 380) * ui), 0.4, 1.15 * ui);
    let y = Math.max(TOP, area / 2 - (need * k) / 2);
    // A short panel cannot keep the summary above the band and on the screen
    // at the usual scale, so the column shrinks until its foot is on the panel.
    if (y + need * k > h - 8) {
      k = Math.max(0.32, (h - 8 - TOP) / need);
      y = TOP;
    }
    this.sumK = k;
    const slot = {};
    for (const [key, hgt, gap] of parts) {
      slot[key] = { top: y, mid: y + (hgt * k) / 2, h: hgt * k };
      y += (hgt + gap) * k;
    }

    // The frog at the top, drawn at the size its band has for it.
    const frogScale = (slot.frog.h * 0.92) / 88;
    this.sumFrog.setPosition(cx, slot.frog.mid).setScale(frogScale);
    // The rank's badge, with its name in small gold under it.
    this.badgeR = slot.badge.h * 0.45;
    this.badgeY = slot.badge.mid;
    const icon = this.badgeR * 1.1;
    this.sumBadgeIcon.setPosition(cx, this.badgeY).setDisplaySize(icon, icon);
    this.sumRank.setPosition(cx, slot.rank.mid).setFontSize(`${Math.round(13 * k)}px`);
    // The score in large type, the best under it, and the new-best line.
    this.sumScore.setPosition(cx, slot.score.mid).setFontSize(`${Math.round(40 * k)}px`);
    this.sumBest.setPosition(cx, slot.best.mid).setFontSize(`${Math.round(16 * k)}px`);
    this.sumNew.setPosition(cx, slot.new.mid).setFontSize(`${Math.round(12 * k)}px`);
    this.sumSkin
      .setPosition(cx, slot.skin.mid)
      .setFontSize(`${Math.round(12 * k)}px`)
      .setWordWrapWidth(Math.min(w - 56, 320));

    // A label on the left of each row and its number on the right.
    const half = Math.min(w / 2 - 28, 150 * k);
    const rowH = slot.rows.h / this.sumRows.length;
    const size = `${Math.round(15 * k)}px`;
    this.sumRows.forEach((row, i) => {
      const ry = slot.rows.top + (i + 0.5) * rowH;
      row.label.setPosition(cx - half, ry).setFontSize(size);
      row.value.setPosition(cx + half, ry).setFontSize(size);
    });

    // The optional reward, above the two pills: the offer in gold, and "No thanks"
    // beside it, side by side and clear of both. The offer's words are a whole
    // sentence, so the row gives it most of the width, and its words are shrunk
    // to fit it rather than ever reaching past its ends.
    const noW = Math.min(96 * k, (w - 40) / 3.4);
    const rgap = 10 * k;
    const offerW = Math.min(250 * k, w - 28 - noW - rgap);
    const rowW = offerW + rgap + noW;
    const rx = cx - rowW / 2;
    const rh = Math.min(42 * k, slot.reward.h * 0.86);
    const ry = slot.reward.mid - rh / 2;
    this.rewardBtn = { x: rx, y: ry, w: offerW, h: rh };
    this.noThanksBtn = { x: rx + offerW + rgap, y: ry, w: noW, h: rh };
    this.rewardSize = Math.max(9, Math.round(12 * k));
    this.rewardLabel = '';
    this.rewardText
      .setPosition(rx + offerW / 2, ry + rh / 2)
      .setFontSize(`${this.rewardSize}px`);
    this.noThanks
      .setPosition(rx + offerW + rgap + noW / 2, ry + rh / 2)
      .setFontSize(`${Math.max(9, Math.round(11 * k))}px`);

    // The two pills side by side, with their symbols drawn on them.
    const bw = Math.min(150 * k, (w - 96) / 2);
    const bh = Math.min(52 * k, slot.buttons.h * 0.9);
    const gap = 16 * k;
    const by = slot.buttons.mid;
    this.sumButtons = [
      { key: 'retry', x: cx - bw / 2 - gap / 2, y: by, w: bw, h: bh },
      { key: 'title', x: cx + bw / 2 + gap / 2, y: by, w: bw, h: bh }
    ];
    const s = bh * 0.55;
    this.retryIcon.setPosition(this.sumButtons[0].x, by).setDisplaySize(s, s);
    this.titleIcon.setPosition(this.sumButtons[1].x, by).setDisplaySize(s, s);
    this.drawSummary();
  }

  // The two pills, drawn in the swamp's greens like the on-screen controls.
  drawSummary() {
    this.sumGfx.clear();
    // The rank's badge: a green disc ringed in gold, like the rest of the game.
    this.sumBadge.clear();
    const r = this.badgeR || 20;
    this.sumBadge.fillStyle(0x1d3b33, 0.95);
    this.sumBadge.fillCircle(this.w / 2, this.badgeY || 0, r);
    this.sumBadge.lineStyle(2, 0xf2c230, 0.8);
    this.sumBadge.strokeCircle(this.w / 2, this.badgeY || 0, r);
    for (const b of this.sumButtons) {
      this.sumGfx.fillStyle(0x1d3b33, 0.95);
      this.sumGfx.fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
      this.sumGfx.lineStyle(2, 0x9fe3a0, 0.55);
      this.sumGfx.strokeRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
    }
  }

  update(time, delta) {
    const swamp = this.scene.get('Swamp');
    const st = swamp.ready ? swamp.state : null;
    const over = !!st && st.over;
    const paused = !!st && st.paused;
    const playing = !!st && !over && !paused;
    this.sayQuest(swamp, st, delta);

    // Read the one-press keys every frame, so a press made while paused does not linger.
    const fire = Phaser.Input.Keyboard.JustDown(this.cursors.space);
    const esc = Phaser.Input.Keyboard.JustDown(this.keyEsc);
    const pause = Phaser.Input.Keyboard.JustDown(this.keyP) || esc;
    const retry = Phaser.Input.Keyboard.JustDown(this.keyR) || Phaser.Input.Keyboard.JustDown(this.keyEnter);
    const buy = [
      Phaser.Input.Keyboard.JustDown(this.key1),
      Phaser.Input.Keyboard.JustDown(this.key2),
      Phaser.Input.Keyboard.JustDown(this.key3),
      Phaser.Input.Keyboard.JustDown(this.key4),
      Phaser.Input.Keyboard.JustDown(this.key5)
    ];

    if (pause) this.togglePause();
    if (Phaser.Input.Keyboard.JustDown(this.keyMute)) this.toggleSound();
    // How to play opens from the pause card by key as by a tap, and the run is
    // left paused where it was.
    if (paused && !this.confirming && Phaser.Input.Keyboard.JustDown(this.keyHelp)) {
      sfx.tap();
      this.scene.start('Instructions', { from: 'Hud' });
      return;
    }
    // V switches what the screen shows, as its pill on the pause card does.
    if (paused && !this.confirming && Phaser.Input.Keyboard.JustDown(this.keyView)) this.toggleView();
    // The run summary's ways on, once it is ready to answer: escape for the
    // title, Space, Enter or R to try the swamp again, and N to turn down a
    // reward. For a moment after the frog dies none of them is read, so a key
    // still held from the run is never taken as a new run, and while a reward is
    // being given none of them is read either, so the moment is never thrown away.
    const ready = summaryReady(st, this.time.now);
    const busy = !!swamp.rewarding || !!this.summaryBreak;
    // A fresh offer stands where the last one was answered, so for a moment it
    // takes no answer at all: a thumb double-tapping "No thanks" never declines
    // the offer that has just replaced it.
    const fresh = this.offerFresh();
    const offer = ready && !busy && !fresh ? swamp.offerKind() : null;
    const no = Phaser.Input.Keyboard.JustDown(this.keyNo);
    if (ready && !busy && esc) this.toTitle();
    else if (offer && no) {
      sfx.tap();
      swamp.declineOffer();
      // The next offer takes this one's place in the same spot, so it waits a
      // moment before it takes an answer of its own.
      this.offerAt = this.time.now || 0;
    } else if (offer && (retry || fire)) {
      sfx.tap();
      swamp.takeOffer();
    } else if (ready && !busy && (retry || fire)) this.restart();
    // The restart button asks before it starts the swamp again, from the keyboard
    // as from a tap, so a key pressed by mistake cannot lose the run.
    if (paused && (retry || fire)) {
      if (this.confirming) {
        this.confirming = false;
        if (this.confirmKind === 'title') this.toTitle();
        else this.restart();
      } else {
        this.confirming = true;
        this.confirmKind = 'restart';
      }
    }
    // T asks the way back to the start screen, as the round home button on the
    // pause card does, so the frog's skin can be picked again.
    if (paused && !this.confirming && Phaser.Input.Keyboard.JustDown(this.keyTitle)) {
      this.confirming = true;
      this.confirmKind = 'title';
      sfx.tap();
    }
    if (paused && !this.confirming) buy.forEach((on, i) => on && this.buyRow(swamp, i));

    if (playing) {
      const k = this.cursors;
      const w = this.wasd;
      let x = (k.right.isDown || w.D.isDown ? 1 : 0) - (k.left.isDown || w.A.isDown ? 1 : 0) + this.joy.x;
      let y = (k.down.isDown || w.S.isDown ? 1 : 0) - (k.up.isDown || w.W.isDown ? 1 : 0) + this.joy.y;
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      intent.move.x = x;
      intent.move.y = y;
      // The lash winds up while Space or the tongue button is held, and goes out
      // when it is let go, so both hands do the same thing.
      const held = k.space.isDown || this.lashId !== null;
      if (this.fireHeld && !held) intent.fire = true;
      this.fireHeld = held;
      intent.charge = held;
      // The hop winds up while Shift or the hop button is held, and leaps when
      // it is let go, so a tap of either is the quick hop it always was.
      const jump = k.shift.isDown || this.hopId !== null;
      if (this.hopHeld && !jump) intent.hop = true;
      this.hopHeld = jump;
      intent.hopCharge = jump;
      intent.dive = this.keyDive.isDown || this.diveId !== null;
    } else {
      intent.move.x = 0;
      intent.move.y = 0;
      intent.dive = false;
      intent.charge = false;
      intent.hopCharge = false;
      this.fireHeld = false;
      this.hopHeld = false;
    }

    this.render(swamp, st, over, paused);
  }

  // The bullfrog's line hangs under the map, its top clear of the map. When
  // that would land on the controls, it sits to the map's left instead.
  placeBossLabel() {
    const s = this.chrome || 1;
    const textH = 18 * s;
    const below = this.mapY + this.mapSize + 8 * s;
    const controlTop = this.overlay ? this.joyY - this.joyR - 6 : this.h - this.bandH - 6;
    // Sideways the tip sits in the same band as a line hung under the map, so
    // the line stays beside the map instead.
    if (this.overlay || below + textH > controlTop) {
      this.bossLv.setOrigin(1, 0.5).setPosition(this.mapX - 16 * s, this.mapY + 14 * s);
      return;
    }
    this.bossLv.setOrigin(1, 0).setPosition(this.mapX + this.mapSize, below);
  }

  render(swamp, st, over, paused) {
    // In the spare screen the player asked for, only the health bars stand: the
    // frog's, its breath and the bullfrog's, with the controls. Everything else
    // is put away, and the swamp gets the rest of the screen.
    const lite = this.lite;
    this.bars.clear();
    // Nothing is drawn behind the readouts: a plate at the top left took up more
    // of the swamp than it gave back, and it hid what the frog was swimming
    // under. Each line is edged in a dark stroke instead, so it reads over the
    // palest water and the brightest shallows with nothing behind it.
    // The bars and the lives belong to the run, not to its summary: the run is
    // over, so the health, the breath and the lives are put away and the summary
    // has the top of the screen to itself.
    if (st && !over) {
      // The bar is always the same length, and the frog's health fills that much
      // of it: a frog with more health of its own loses a smaller part of the
      // bar to the same bite, and the bar never grows past its place. Its place
      // and its length are the panel's own size, so a tablet's reads at the size
      // a screen that big needs.
      const ui = this.ui || 1;
      // The bar starts where the score's number does, on the line below the
      // heart: the heart and the bug are the same size and the same gap from
      // their words, so the two rows read down one edge.
      const chrome = this.chrome || ui;
      const barX = this.barX != null ? this.barX : 44 * chrome;
      const barY = 18 * chrome;
      const barH = 16 * chrome;
      const barW = this.barW != null ? this.barW : HEALTH_W * chrome;
      const max = st.maxHealth || 100;
      const health = Phaser.Math.Clamp(st.health / max, 0, 1);
      this.bars.fillStyle(0x0b1a10, 0.6);
      this.bars.fillRoundedRect(barX, barY, barW, barH, 6 * ui);
      this.bars.fillStyle(health > 0.4 ? 0x7ed957 : 0xf2a23a, 1);
      this.bars.fillRect(barX, barY, barW * health, barH);
      // The breath meter shows under the health bar while the frog is under.
      if (st.breath < 99.5) {
        const breathY = barY + barH + 2 * ui;
        this.bars.fillStyle(0x0b1a10, 0.6);
        this.bars.fillRoundedRect(barX, breathY, barW, 8 * ui, 4 * ui);
        this.bars.fillStyle(0x6fd0e0, 1);
        this.bars.fillRect(barX, breathY, barW * (st.breath / 100), 8 * ui);
      }
    }

    this.bossBar.clear();
    const boss = swamp.boss;
    // The bullfrog's bar sits under the minimap while it is alive. It is always
    // the same length, like the frog's own: the boss has more health at every
    // level, so a tongue hit takes a smaller part of the bar and it never grows.
    // The bar and the level beside it are the panel's own size, whether the
    // bullfrog is out or the time until the next one is counted.
    const ui = this.ui || 1;
    if (boss && !boss.dead) {
      const max = boss.maxHp || boss.def.hp;
      const health = Phaser.Math.Clamp(boss.hp / max, 0, 1);
      this.bossBar.fillStyle(0x0b1a10, 0.6);
      this.bossBar.fillRoundedRect(this.mapX, this.bossY, this.mapSize, 10 * ui, 4 * ui);
      this.bossBar.fillStyle(0xc0462e, 1);
      this.bossBar.fillRect(this.mapX, this.bossY, this.mapSize * health, 10 * ui);
      // Its level stays beside the bar even when the map is put away: the level
      // is the fight, and the map is only the swamp around it.
      this.bossLv.setText(`Lv ${boss.level}`).setVisible(!paused && !over);
      if (!paused && !over) this.placeBossLabel();
    } else if (st && !over && !paused) {
      // While it is away, the time until the next level starts, so the frog knows
      // how long it has to regain its health. It hangs under the map, and steps
      // aside when the controls would cover that spot.
      this.bossLv.setText(`Next level in ${Math.ceil(swamp.bossTimer)}s`).setVisible(true);
      this.placeBossLabel();
    } else {
      this.bossLv.setVisible(false);
    }

    this.score.setText(String(st ? st.score : 0));
    const lives = swamp.registry.get('lives') || 0;
    this.lives.forEach((h, i) => h.setAlpha(i < lives ? 1 : 0.2));
    // The lesson of the guided first run, which is put away while the run is
    // paused or over.
    const lesson = over || paused ? '' : swamp.lessonHint || '';
    // What to do for a few seconds, and an arrow to the bullfrog while it is
    // out of view so it can be found and felled. The tip gives way to the
    // lesson, so only one line is ever said at the foot of the screen.
    this.tip.setVisible(this.tipTime > 0 && !over && !paused && !lesson);
    // The readings the player can put away: the score, the best, the phase, the
    // lives and the minimap all go in the spare screen, and the frog's health
    // and the bullfrog's health are what is left of them. The bullfrog's level
    // stays beside its bar, since that is the fight and not a reading.
    this.score.setVisible(!lite);
    this.best.setVisible(!lite);
    this.phaseIcon.setVisible(!lite);
    // The lives and the heart of the health bar are the run's, so they go with
    // the bars while the summary stands instead of it.
    this.lives.forEach((h) => h.setVisible(!lite && !over));
    this.heartIcon.setVisible(!over);
    this.mapGfx.setVisible(!lite);
    this.guide.clear();
    this.guideIcon.setVisible(false);
    // The arrow is drawn from the swamp's own camera, so it is only drawn while
    // the swamp is still running: the run that ended may have handed the world
    // over already, and its camera with it.
    const swampLive = this.scene.isActive('Swamp');
    if (
      boss &&
      !boss.dead &&
      !over &&
      !paused &&
      swampLive &&
      !Phaser.Geom.Rectangle.Contains(swamp.cameras.main.worldView, boss.sprite.x, boss.sprite.y)
    ) {
      const a = Math.atan2(boss.sprite.y - swamp.frog.y, boss.sprite.x - swamp.frog.x);
      const gu = this.ui || 1;
      const viewH = this.h - this.bandH;
      const cx = this.w / 2;
      const cy = viewH / 2;
      const r = Math.min(this.w, viewH) / 2 - 48 * gu;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      this.guide.fillStyle(0xf2c230, 0.85);
      this.guide.fillTriangle(
        x + Math.cos(a) * 15 * gu,
        y + Math.sin(a) * 15 * gu,
        x + Math.cos(a + 2.5) * 12 * gu,
        y + Math.sin(a + 2.5) * 12 * gu,
        x + Math.cos(a - 2.5) * 12 * gu,
        y + Math.sin(a - 2.5) * 12 * gu
      );
      this.guideIcon
        .setPosition(x - Math.cos(a) * 20 * gu, y - Math.sin(a) * 20 * gu)
        .setDisplaySize(18 * gu, 18 * gu)
        .setVisible(true);
    }
    const chain = !lite && st && st.chain > 1 ? st.chain : 0;
    if (chain) {
      // The chain multiplier holds beside the score, and fades when it lapses.
      this.tweens.killTweensOf(this.chainText);
      this.chainShown = true;
      this.chainText
        .setText(`×${chain}`)
        .setVisible(true)
        .setAlpha(1)
        .setPosition(this.score.x + this.score.width + 2 * (this.ui || 1), 58 * (this.ui || 1));
    } else if (this.chainShown) {
      this.chainShown = false;
      this.tweens.add({
        targets: this.chainText,
        alpha: 0,
        duration: 400,
        onComplete: () => this.chainText.setVisible(false)
      });
    }
    this.best.setText(`Best ${st ? st.best : 0}`);
    if (st) {
      const night = st.phase === 'night';
      this.phaseIcon
        .setTexture(night ? 'icon-moon' : 'icon-sun')
        .setDisplaySize(20 * (this.ui || 1), 20 * (this.ui || 1));
      this.phaseIcon.setTint(night ? 0xb9c8ff : 0xf6e27a);
    }

    this.dots.clear();
    if (!lite && st && swamp.terrain !== this.mapTerrain) this.drawMap(swamp.terrain);
    if (!lite && st) {
      const gu = this.ui || 1;
      const sx = this.mapSize / WORLD_W;
      const dot = (x, y, r, color) => {
        this.dots.fillStyle(color, 1);
        this.dots.fillCircle(this.mapX + x * sx, this.mapY + y * sx, r * gu);
      };
      // The map is a small map of what matters close by, not of the whole swamp:
      // the frog, the bullfrog, and the predators that can hurt it, within a
      // little more than a screen of it. Mist closes that range in further. The
      // food, the fireflies and the creatures that cannot bite are left off, so
      // the map stays quiet enough to read at a glance.
      const near = st.rain > 0.05 ? 3200 - 2600 * st.rain : 2200;
      for (const c of swamp.creatures) {
        if (c.dead) continue;
        if (Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, swamp.frog.x, swamp.frog.y) > near) {
          continue;
        }
        if (c.kind === 'gator') dot(c.sprite.x, c.sprite.y, 2.6, 0xff5555);
        else if (c.kind === 'snake') dot(c.sprite.x, c.sprite.y, 1.9, 0xf2a23a);
        else if (c.kind === 'heron') dot(c.sprite.x, c.sprite.y, 2, 0xe8f0d8);
        else if (c.kind === 'turtle') dot(c.sprite.x, c.sprite.y, 1.9, 0x6b7a3a);
        else if (c.kind === 'bullfrog') dot(c.sprite.x, c.sprite.y, 3.2, 0xf2c230);
      }
      dot(swamp.frog.x, swamp.frog.y, 3.2, 0xffffff);
    }

    this.ctrl.clear();
    const under = !!st && st.diving;
    if (this.touch) {
      const r = this.btnR || 32;
      const joy = this.joyR || 48;
      this.ctrl.lineStyle(2, 0x9fe3a0, 0.5);
      this.ctrl.fillStyle(0x1d3b33, 0.45);
      this.ctrl.fillCircle(this.joyX, this.joyY, joy);
      this.ctrl.strokeCircle(this.joyX, this.joyY, joy);
      this.ctrl.fillStyle(0x9fe3a0, 0.5);
      this.ctrl.fillCircle(
        this.joyX + this.joy.x * joy * 0.78,
        this.joyY + this.joy.y * joy * 0.78,
        joy * 0.35
      );
      this.ctrl.fillStyle(0x1d3b33, 0.45);
      this.ctrl.fillCircle(this.tongueX, this.tongueY, r + 5);
      this.ctrl.strokeCircle(this.tongueX, this.tongueY, r + 5);
      this.ctrl.fillCircle(this.hopX, this.hopY, r);
      this.ctrl.strokeCircle(this.hopX, this.hopY, r);
      this.ctrl.fillStyle(under ? 0x3f8fbf : 0x1d3b33, 0.45);
      this.ctrl.fillCircle(this.diveX, this.diveY, r);
      this.ctrl.strokeCircle(this.diveX, this.diveY, r);
      // The wound lash shows on the tongue button: a warm glow filling it, and a
      // ring of dots round it that light up as the tongue winds back.
      const wound = st ? st.charge || 0 : 0;
      if (wound > 0) {
        this.ctrl.fillStyle(0xf2c230, 0.16 + 0.3 * wound);
        this.ctrl.fillCircle(this.tongueX, this.tongueY, (r + 5) * (0.5 + 0.5 * wound));
      }
      const dots = 12;
      const lit = Math.round(wound * dots);
      for (let i = 0; i < dots; i++) {
        const a = -Math.PI / 2 + (i / dots) * Math.PI * 2;
        const x = this.tongueX + Math.cos(a) * (r + 13);
        const y = this.tongueY + Math.sin(a) * (r + 13);
        this.ctrl.fillStyle(i < lit ? 0xf2c230 : 0x9fe3a0, i < lit ? 1 : 0.3);
        this.ctrl.fillCircle(x, y, i < lit ? 3 : 2);
      }
      this.tongueIcon.setTint(wound > 0.99 ? 0xf2c230 : 0xeef8e8);
      // The hop winds the same way on its own button: a glow filling it, and a
      // ring of dots that light up as the leap is wound.
      const leap = st ? st.hopCharge || 0 : 0;
      if (leap > 0) {
        this.ctrl.fillStyle(0xf2c230, 0.14 + 0.3 * leap);
        this.ctrl.fillCircle(this.hopX, this.hopY, r * (0.5 + 0.5 * leap));
      }
      const jdots = 10;
      const jlit = Math.round(leap * jdots);
      for (let i = 0; i < jdots; i++) {
        const a = -Math.PI / 2 + (i / jdots) * Math.PI * 2;
        const x = this.hopX + Math.cos(a) * (r + 12);
        const y = this.hopY + Math.sin(a) * (r + 12);
        this.ctrl.fillStyle(i < jlit ? 0xf2c230 : 0x9fe3a0, i < jlit ? 1 : 0.26);
        this.ctrl.fillCircle(x, y, i < jlit ? 2.8 : 1.8);
      }
      this.hopIcon.setTint(leap > 0.99 ? 0xf2c230 : 0xeef8e8);
    }

    // The pause screen's text sits over the dim; a dead frog leaves the run
    // summary there instead.
    const show = over || paused;
    this.dim.setVisible(show);
    // While it is being asked, the pause card is put away and only the question
    // stands, so there is no row to tap by mistake.
    const ask = paused && this.confirming;
    const menu = paused && !!st && !ask;
    this.msgTitle.setVisible(paused && !ask);
    this.msgSub.setVisible(paused && !ask);
    if (paused) {
      this.msgTitle.setText('Paused');
      this.msgSub.setText(
        this.touch
          ? 'Tap a row to buy it.\nThe house goes to the start screen. The X closes.'
          : 'Press 1 to 5 to buy it.\nT goes to the start screen. P or the X closes.'
      );
    }
    this.renderSummary(st, over);
    // The optional reward of the summary, over its two pills: the offer and the
    // way to say no, each once in a run.
    this.renderReward(swamp, st, over);
    // Until the summary is ready to answer it is drawn quieter, so a thumb still
    // letting go of a button can see that nothing of it is a way on yet.
    const sumAlpha = !over || summaryReady(st, this.time.now) ? 1 : 0.4;
    if (sumAlpha !== this.sumAlpha) {
      this.sumAlpha = sumAlpha;
      for (const part of this.sumParts) part.setAlpha(sumAlpha);
    }
    // The offer is drawn dimmer while its reward is being given, so the "Bonus!"
    // moment reads as the answer on its way: nothing on the summary is pressed
    // twice while it waits.
    const offerAlpha = sumAlpha * (over && swamp.rewarding ? 0.55 : 1);
    this.rewardGfx.setAlpha(offerAlpha);
    this.rewardText.setAlpha(offerAlpha);
    this.noThanks.setAlpha(offerAlpha);

    // The challenge of this swamp and the setting of what the screen shows are
    // read before the card is drawn, so the challenge's panel is sized to the
    // words it is holding on this frame.
    this.drawGoal(menu, swamp, st);
    // The upgrade menu: its gem count, the pips of each level and its cost.
    this.drawPauseMenu(menu);
    this.gemIcon.setVisible(menu);
    this.gemLine.setVisible(menu);
    this.section.setVisible(menu);
    this.restartIcon.setVisible(menu);
    this.helpIcon.setVisible(menu);
    this.homeIcon.setVisible(menu);
    this.exitIcon.setVisible(menu);
    this.viewIcon.setVisible(menu);
    this.viewLabel.setVisible(menu);
    if (menu) {
      this.viewLabel.setText(this.lite ? 'Health bars only' : 'All readings');
      this.viewIcon.setTexture(this.lite ? 'icon-eye-off' : 'icon-eye');
    }
    this.pips.clear();
    this.rows.forEach((row) => {
      row.label.setVisible(menu);
      row.cost.setVisible(menu);
    });
    // The question, over where the card was, with its two buttons.
    this.drawConfirm(ask);
    this.confirmTitle.setVisible(ask);
    this.confirmSub.setVisible(ask);
    this.confirmYes.setVisible(ask);
    this.confirmNo.setVisible(ask);
    if (ask) {
      // The question says which of the card's two ends it was asked from: the run
      // started again, or the start screen. The words are only remade when the
      // question changes, so a standing question costs nothing to draw.
      const home = this.confirmKind === 'title';
      const label = home ? 'start screen' : 'restart';
      if (this.confirmLabel !== label) {
        this.confirmLabel = label;
        this.confirmTitle.setText(home ? 'Back to the start screen?' : 'Restart the run?');
        this.confirmSub.setText(
          home
            ? 'This run ends, and the frog goes back to the start screen.'
            : 'This swamp starts again from the beginning.'
        );
        // The question's words and the gold button's are both shrunk to fit what
        // they stand in, so neither ever reaches past an edge.
        const k = this.menuK || 1;
        const cbw = this.confirmBox ? this.confirmBox.w : 320;
        const tbase = Math.max(11, Math.round(26 * k));
        this.confirmTitle.setFontSize(`${tbase}px`);
        if (this.confirmTitle.width > cbw - 40) {
          this.confirmTitle.setFontSize(
            `${Math.max(10, Math.floor((tbase * (cbw - 40)) / this.confirmTitle.width))}px`
          );
        }
        this.confirmYes.setText(home ? 'Start screen' : 'Restart');
        const base = Math.max(9, Math.round(16 * k));
        const room = this.confirmButtons[0].w - 14;
        this.confirmYes.setFontSize(`${base}px`);
        if (this.confirmYes.width > room) {
          this.confirmYes.setFontSize(`${Math.max(8, Math.floor((base * room) / this.confirmYes.width))}px`);
        }
      }
    }
    if (menu) {
      this.gemLine.setText(String(st.gems));
      this.rows.forEach((row) => {
        // The lure is its own track, with its own level and cost.
        const isLure = row.key === 'lure';
        const level = isLure ? st.lure : st.upgrades[row.key];
        const max = isLure ? MAX_LURE : MAX_LEVEL;
        const u = this.menuK || 1;
        for (let j = 0; j < max; j++) {
          const px = this.pipX + j * 24 * u;
          if (j < level) {
            this.pips.fillStyle(isLure ? 0xfff27a : 0x7ef0c0, 1);
            this.pips.fillCircle(px, row.y, 7 * u);
            this.pips.fillStyle(0xffffff, 0.5);
            this.pips.fillCircle(px - 2 * u, row.y - 2 * u, 2.2 * u);
          } else {
            this.pips.lineStyle(1.5, isLure ? 0xfff27a : 0x7ef0c0, 0.4);
            this.pips.strokeCircle(px, row.y, 6 * u);
          }
        }
        const cost = isLure ? lureCost(level) : upgradeCost(level);
        row.cost.setText(level >= max ? 'Max' : `${cost} gems`);
        row.cost.setAlpha(level >= max || st.gems >= cost ? 1 : 0.45);
      });
    }
    // The guided first run's lesson, which is put away while the run is paused
    // or over, so nothing it says stands over the cards.
    this.drawLesson(lesson);
  }

  // The guided first run: one short lesson in a card at the foot of the
  // playfield, where the eye is not working and nothing is being aimed at. It
  // sits above the band the touch controls sit in, so it never covers the pad,
  // the buttons or the minimap, and the tip at the foot gives way to it.
  drawLesson(text) {
    const g = this.lessonGfx;
    g.clear();
    this.lessonText.setVisible(!!text);
    if (!text) return;
    if (this.lessonText.text !== text) this.lessonText.setText(text);
    // The card at the foot is the panel's own size, so a tablet's lesson reads
    // as easily as a phone's.
    const ui = this.ui || 1;
    const floor = this.overlay ? this.joyY - this.joyR - 8 : this.h - this.bandH;
    let w = Math.min(this.w - 28, 420 * ui);
    let left = (this.w - w) / 2;
    if (this.overlay) {
      const leftLimit = this.joyX + this.joyR + 8;
      const rightLimit = Math.min(this.diveX - this.btnR - 8, this.mapX - 190 * ui);
      w = Math.max(120, Math.min(w, rightLimit - leftLimit));
      left = leftLimit;
    }
    this.lessonText
      .setFontSize(`${Math.max(12, Math.round(14 * ui))}px`)
      .setWordWrapWidth(w - 30 * ui);
    const h = this.lessonText.height + 22 * ui;
    const top = floor - h - 12 * ui;
    g.fillStyle(0x0b1a10, 0.82);
    g.fillRoundedRect(left, top, w, h, 12 * ui);
    g.lineStyle(1.5, 0xf2c230, 0.45);
    g.strokeRoundedRect(left, top, w, h, 12 * ui);
    // A gold rule down its left edge, so it reads as something the swamp says.
    g.fillStyle(0xf2c230, 0.85);
    g.fillRoundedRect(left, top + 8 * ui, 3, h - 16 * ui, 2);
    this.lessonText.setPosition(left + w / 2, top + 11 * ui);
  }

  // The swamp's challenge, read on the pause card: what this level asks for, how
  // far the run has got with it, and what it pays. It is said once at the foot of
  // the screen when it is picked, and it never stands on the playfield.
  drawGoal(menu, swamp, st) {
    const info = menu && st ? swamp.challengeInfo() : null;
    this.goalHead.setVisible(!!info);
    this.goalLine.setVisible(!!info);
    if (!info) return;
    this.goalLine.setText(`${info.text}${info.progress ? `  ${info.progress}` : ''}\nWorth ${info.gems} gems`);
  }

  // The run summary: the frog, the score in large type with the best under it,
  // a line when the run beat the best, and what the run gathered and lasted.
  renderSummary(st, over) {
    const shown = over && !!st;
    this.sumGfx.setVisible(shown);
    this.sumFrog.setVisible(shown);
    this.sumBadge.setVisible(shown);
    this.sumBadgeIcon.setVisible(shown);
    this.sumRank.setVisible(shown);
    this.sumScore.setVisible(shown);
    this.sumBest.setVisible(shown);
    this.retryIcon.setVisible(shown);
    this.titleIcon.setVisible(shown);
    this.sumRows.forEach((row) => {
      row.label.setVisible(shown);
      row.value.setVisible(shown);
    });
    this.sumNew.setVisible(shown && st.newBest);
    // A skin the run unlocked by reaching a rank for the first time.
    this.sumSkin.setVisible(shown && !!st.newSkin);
    if (shown) this.sumSkin.setText(st.newSkin ? `New skin: ${st.newSkin}` : '');
    if (!shown) return;
    // The rank the run earned, as a badge and its name in gold capitals.
    const rank = st.rank || 0;
    this.sumBadgeIcon.setTexture(rankIcon(this, rank));
    const size = (this.badgeR || 20) * 1.1;
    this.sumBadgeIcon.setDisplaySize(size, size);
    this.sumRank.setText(rankName(rank).toUpperCase());
    this.sumScore.setText(String(st.score));
    this.sumBest.setText(`Best ${st.best}`);
    this.sumRows[0].value.setText(String(st.gemsFound));
    this.sumRows[1].value.setText(String(st.eaten));
    this.sumRows[2].value.setText(ranFor(st.runTime));
  }

  // The optional reward on the summary: one offer at a time, the heart that gives
  // the run back or the gems it gathered saved for the next run, with "No thanks"
  // beside it. Only these two buttons answer it, and a tap anywhere else on the
  // summary is never taken as a yes. While the reward is asked for the pill says
  // "Bonus!" and waits, and once the gems are saved it counts them up in gold.
  renderReward(swamp, st, over) {
    const kind = over && st ? swamp.offerKind() : null;
    // The reward being asked for right now. While it is on its way the offer is
    // not a button: it is drawn as the wait it is, and saying no waits with it.
    const busy = !!kind && !!swamp.rewarding;
    // The gems of a reward just given, counted up in the pill where the offer
    // stood, so a reward is seen being given and not only said.
    const counting = !kind && over && (this.gemFlashUntil || 0) > (this.time.now || 0);
    const show = !!kind || counting;
    const gold = !!kind && !busy;
    this.rewardGfx.setVisible(show);
    this.rewardText.setVisible(show);
    this.noThanks.setVisible(show && !!kind && !busy);
    if (!show) return;
    const b = this.rewardBtn;
    const n = this.noThanksBtn;
    const g = this.rewardGfx;
    g.clear();
    // The offer: gold, like the way into a run, with its words dark on it, and
    // the swamp's own greens while the reward is being given or counted, so the
    // wait and the count read as news rather than as buttons.
    g.fillStyle(gold ? 0xf2c230 : 0x1d4a38, 1);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
    g.lineStyle(2, gold ? 0xfff0b0 : 0x9fe3a0, gold ? 0.55 : 0.45);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
    // Saying no: the swamp's greens, so it is there and plainly not the offer.
    if (kind) {
      g.fillStyle(0x14382c, 0.92);
      g.fillRoundedRect(n.x, n.y, n.w, n.h, n.h / 2);
      g.lineStyle(2, 0x9fe3a0, 0.4);
      g.strokeRoundedRect(n.x, n.y, n.w, n.h, n.h / 2);
    }
    // What the pill says: the heart given back, the gems this run gathered saved
    // for the next run, the wait while that is on its way, or the gems counted
    // up as they are saved. The words are drawn only when they change, and
    // shrunk to fit the pill.
    const label = busy
      ? 'Bonus!'
      : counting
        ? `+${Math.round(this.gemShown)} gems for the next run`
        : kind === 'revive'
          ? 'Revive with 1 heart'
          : `Start your next run with ${st.gemsFound} bonus gems`;
    if (label !== this.rewardLabel) {
      this.rewardLabel = label;
      const base = this.rewardSize || 12;
      const color = gold ? '#12241b' : counting ? '#f2c230' : '#eef8e8';
      this.rewardText.setColor(color).setText(label).setFontSize(`${base}px`);
      const room = b.w - 18;
      if (room > 0 && this.rewardText.width > room) {
        this.rewardText.setFontSize(`${Math.max(8, Math.floor((base * room) / this.rewardText.width))}px`);
      }
    }
  }

  // A new swamp, or the bullfrog back a level higher, says what to do for a
  // few seconds, so the goal is always out in the open.
  sayQuest(swamp, st, delta) {
    if (!st) return;
    const boss = swamp.boss || null;
    if (st !== this.runState) {
      this.runState = st;
      this.tipTime = 7;
      // A Daily Swamp is the same swamp for everyone today, and says so.
      this.tip.setText(swamp.daily ? DAILY : QUEST);
    } else if (boss && boss !== this.bossRef) {
      this.tipTime = 7;
      this.tip.setText(QUEST);
    }
    this.bossRef = boss;
    if (this.tipTime > 0) this.tipTime -= Math.min(delta / 1000, 0.05);
  }

  // A line of the swamp's own, said in the tip for a few seconds: what has just
  // happened, such as a lily found or a life given back. The swamp can say a line
  // before this HUD is built, so it is kept until the tip exists and said then.
  say(text, seconds = 5) {
    if (!this.tip) {
      this.pendingTip = { text, seconds };
      return;
    }
    this.tip.setText(text);
    this.tipTime = seconds;
  }

  // A line flashed over the middle of the screen for a couple of seconds: the tip
  // at the foot gives way to the guided first run's lesson, so the news of a
  // reward must be said here, where the eye already is.
  flash(text, seconds = 2) {
    const t = this.flashText;
    if (!t) return;
    if (this.flashTween) this.flashTween.remove();
    this.tweens.killTweensOf(t);
    t.setVisible(true).setAlpha(1).setText(text).setColor('#f2c230');
    this.flashTween = this.tweens.add({
      targets: t,
      alpha: 0,
      delay: seconds * 1000,
      duration: 350,
      onComplete: () => t.setVisible(false)
    });
  }

  // The gems a reward saved for the next run, counted up to their number in the
  // offer's own pill, where the offer stood a moment before: the count is what
  // shows the reward being given, and it is flashed gold to be seen.
  flashGems(n) {
    const total = Math.max(0, Math.round(n || 0));
    this.gemShown = 0;
    this.gemFlash = total;
    this.gemFlashUntil = (this.time.now || 0) + 2000;
    this.tweens.addCounter({
      from: 0,
      to: total,
      duration: 700,
      ease: 'Cubic.easeOut',
      onUpdate: (tw) => {
        this.gemShown = tw.getValue();
      }
    });
  }

  // The swamp's terrain as a small map. Redrawn only when a new swamp starts.
  drawMap(terrain) {
    this.mapTerrain = terrain;
    const s = (this.mapSize || MAP) / COLS;
    this.mapGfx.clear();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        this.mapGfx.fillStyle(SWATCH[terrain[r][c]], 1);
        this.mapGfx.fillRect(c * s, r * s, s, s);
      }
    }
  }

  // Whether the offer standing on the summary has only just appeared. An offer
  // that is answered is replaced by the next one in the very same spot, so for a
  // moment the reward buttons take no answer: a thumb double-tapping "No thanks"
  // never declines the offer that has just taken its place.
  offerFresh() {
    const swamp = this.scene.get('Swamp');
    const kind = swamp.ready ? swamp.offerKind() : null;
    if (kind !== this.offerKindSeen) {
      this.offerKindSeen = kind;
      this.offerAt = this.time.now || 0;
    }
    return (this.time.now || 0) - (this.offerAt || 0) < 600;
  }

  onDown(p) {
    const swamp = this.scene.get('Swamp');
    if (!swamp.ready) return;
    if (onPauseButton(p.x, p.y, this.scale.gameSize.width, this.scale.gameSize.height)) {
      this.togglePause();
      return;
    }
    // The sound toggle works at any time, paused or not.
    if (Math.hypot(p.x - this.soundX, p.y - this.soundY) < 26 * (this.ui || 1)) {
      this.toggleSound();
      return;
    }
    const st = swamp.state;
    if (st.over) {
      // The interstitial between runs has the screen. The summary answers again
      // when that placement is over and the next run has been asked to start.
      if (this.summaryBreak) return;
      // For a moment after the frog dies the summary answers nothing at all: a
      // thumb is still letting go of the lash, the hop or the dive, and that let
      // go must never be taken as a new run.
      if (!summaryReady(st, this.time.now)) return;
      // The summary's two pills try the swamp again or go back to the title.
      const on = this.sumButtons.find(
        (b) => Math.abs(p.x - b.x) < b.w / 2 + 6 && Math.abs(p.y - b.y) < b.h / 2 + 6
      );
      // An optional reward standing on the summary, or being asked for right now:
      // only its own two buttons and the two pills answer. While the reward is
      // being given, Retry and Home wait too, so the moment it is waiting for is
      // never thrown away by a thumb on the summary.
      const kind = swamp.offerKind();
      const busy = !!swamp.rewarding;
      // An offer that has only just taken the place of the one answered takes
      // no answer itself for a moment, so a thumb still on "No thanks" never
      // declines the offer that replaced it.
      const fresh = this.offerFresh();
      if (kind || busy) {
        const r = this.rewardBtn;
        const n = this.noThanksBtn;
        if (r && p.x > r.x - 4 && p.x < r.x + r.w + 4 && p.y > r.y - 4 && p.y < r.y + r.h + 4) {
          if (!busy && !fresh) {
            sfx.tap();
            swamp.takeOffer();
          }
          return;
        }
        if (n && p.x > n.x - 4 && p.x < n.x + n.w + 4 && p.y > n.y - 4 && p.y < n.y + n.h + 4) {
          if (!busy && !fresh) {
            sfx.tap();
            swamp.declineOffer();
            // The next offer takes this one's place in the same spot, and it
            // waits a moment before it takes any answer of its own.
            this.offerAt = this.time.now || 0;
          }
          return;
        }
        if (on && on.key === 'title') this.toTitle();
        else if (on && !busy) this.restart();
        return;
      }
      // With no reward on the summary, its two pills are the ways on, and so is
      // anywhere else above the band the touch controls sit in: a thumb still
      // coming off the lash, the hop or the dive never starts a new run.
      if (on) {
        if (on.key === 'title') this.toTitle();
        else this.restart();
        return;
      }
      if (this.touch && onControl(p.x, p.y, this.scale.gameSize.width, this.scale.gameSize.height)) return;
      this.restart();
      return;
    }
    if (st.paused) {
      // While the question stands, only its own button starts the run again: any
      // other tap puts the question away, safe.
      if (this.confirming) {
        const on = this.confirmButtons.find(
          (b) => Math.abs(p.x - b.x) < b.w / 2 + 4 && Math.abs(p.y - b.y) < b.h / 2 + 4
        );
        const wasHome = this.confirmKind === 'title';
        this.confirming = false;
        if (on && on.key === 'restart') {
          if (wasHome) this.toTitle();
          else this.restart();
        }
        return;
      }
      // The card's right end has two rings side by side: the way out, which closes
      // the menu and the run goes on where it was, and beside it the way home to
      // the start screen, where the frog's skin is picked. Whichever ring the tap
      // is nearer answers it, so neither takes the other's taps. The run ends on
      // the way home, so it asks first as the restart does.
      const dExit = Math.hypot(p.x - this.exitBtn.x, p.y - this.exitBtn.y);
      const dHome = Math.hypot(p.x - this.homeBtn.x, p.y - this.homeBtn.y);
      if (dHome < this.homeBtn.r + 8 && dHome < dExit) {
        this.confirming = true;
        this.confirmKind = 'title';
        sfx.tap();
        return;
      }
      if (dExit < this.exitBtn.r + 10) {
        this.togglePause();
        return;
      }
      // The restart at the card's other end, beside how to play, asks first, so a
      // tap meant for it never starts the swamp again by mistake either.
      if (Math.hypot(p.x - this.restartBtn.x, p.y - this.restartBtn.y) < this.restartBtn.r + 8) {
        this.confirming = true;
        this.confirmKind = 'restart';
        sfx.tap();
        return;
      }
      // How to play opens the instructions, with the swamp left as it is.
      if (Math.hypot(p.x - this.helpBtn.x, p.y - this.helpBtn.y) < this.helpBtn.r + 8) {
        sfx.tap();
        this.scene.start('Instructions');
        return;
      }
      // The screen setting: all of the readings, or only the health bars.
      const vb = this.viewBtn;
      if (vb.w && p.x > vb.x - 6 && p.x < vb.x + vb.w + 6 && p.y > vb.y - 6 && p.y < vb.y + vb.h + 6) {
        this.toggleView();
        return;
      }
      const row = this.rows.find(
        (r) =>
          Math.abs(p.y - r.y) < (this.rowHit || (this.rowGap || 46) / 2) &&
          Math.abs(p.x - this.w / 2) < this.menuBox.w / 2
      );
      if (row) this.buyRow(swamp, this.rows.indexOf(row));
      else this.togglePause();
      return;
    }
    if (!this.touch) return;
    const r = this.btnR || 32;
    if (inCircle(p, this.diveX, this.diveY, r * 1.3)) {
      this.diveId = p.id;
    } else if (inCircle(p, this.tongueX, this.tongueY, (r + 5) * 1.3)) {
      // Held down it winds the lash back; letting it go lashes out.
      this.lashId = p.id;
    } else if (inCircle(p, this.hopX, this.hopY, r * 1.2)) {
      // Held down it winds the hop; letting it go leaps.
      this.hopId = p.id;
    } else if (inCircle(p, this.joyX, this.joyY, (this.joyR || 48) * 1.15)) {
      this.joyId = p.id;
      this.moveJoy(p);
    }
  }

  onMove(p) {
    if (p.id === this.joyId) this.moveJoy(p);
  }

  // The screen setting: all of the swamp's readings, or only its health bars,
  // which gives the swamp itself more of the screen. It is kept on the device, so
  // it is the same the next time the game is opened. The screen is measured
  // again at once, so the bullfrog's bar moves with the map as it is put away,
  // and the map is drawn afresh when it comes back.
  toggleView() {
    this.lite = !this.lite;
    setBarsOnly(this.lite);
    this.mapTerrain = null;
    this.layout(this.scale.gameSize);
    this.viewLabel.setText(this.lite ? 'Health bars only' : 'All readings');
    this.viewIcon.setTexture(this.lite ? 'icon-eye-off' : 'icon-eye');
    sfx.tap();
  }

  // Buying one row of the pause menu: the lure, or a tongue upgrade.
  buyRow(swamp, i) {
    const row = this.rows[i];
    if (!row) return;
    if (row.key === 'lure') swamp.buyLure();
    else swamp.buyUpgrade(row.key);
  }

  onUp(p) {
    if (p.id === this.diveId) this.diveId = null;
    // Letting the tongue button go lashes out, however quickly it was tapped,
    // unless the run is paused or over.
    if (p.id === this.lashId) {
      this.lashId = null;
      const st = this.scene.get('Swamp').state;
      if (st && !st.paused && !st.over) intent.fire = true;
    }
    if (p.id === this.joyId) {
      this.joyId = null;
      this.joy = { x: 0, y: 0 };
    }
    // Letting the hop button go leaps with whatever wind it gathered, however
    // quickly it was tapped, unless the run is paused or over.
    if (p.id === this.hopId) {
      this.hopId = null;
      const st = this.scene.get('Swamp').state;
      if (st && !st.paused && !st.over) intent.hop = true;
    }
  }

  moveJoy(p) {
    const dx = p.x - this.joyX;
    const dy = p.y - this.joyY;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, len / JOY_R) / len;
    this.joy = { x: dx * k, y: dy * k };
  }

  // Drop a held stick, dive, hop, or tongue. Turning the phone takes the finger
  // away, and a pointer-up can be lost while the loop is paused.
  releasePointers() {
    this.joy = { x: 0, y: 0 };
    this.joyId = null;
    this.diveId = null;
    this.lashId = null;
    this.hopId = null;
    this.fireHeld = false;
    this.hopHeld = false;
  }

  togglePause() {
    const swamp = this.scene.get('Swamp');
    const st = swamp.ready ? swamp.state : null;
    if (!st || st.over) return;
    st.paused = !st.paused;
    sfx.tap();
    if (st.paused) this.scene.pause('Swamp');
    else this.scene.resume('Swamp');
    this.joy = { x: 0, y: 0 };
    this.joyId = null;
    this.diveId = null;
    this.lashId = null;
    this.hopId = null;
    // The question is put away with the pause, however it is closed.
    this.confirming = false;
  }

  // The swamp started again, from the pause card or from the run summary: both
  // begin a new run, so nothing of the one before is carried over — not the lives
  // it had left, its gems, the tongue it bought or the bullfrog's level. Only the
  // day's swamp is kept as it is, since its flag and its seed are the swamp's
  // own: a Daily Swamp restarted is still the day's.
  restart() {
    const swamp = this.scene.get('Swamp');
    const over = !!(swamp && swamp.ready && swamp.state && swamp.state.over);
    const go = () => {
      resetRunRegistry(this.registry);
      swamp.scene.restart();
    };
    // With ads off this is the same immediate restart as before. With ads on,
    // the one interstitial sits in this break, after the summary and before the
    // next run, and never during play. Revive does not come through here.
    if (over && adsEnabled()) {
      if (this.summaryBreak) return;
      this.summaryBreak = true;
      offerRunSummaryAd(() => {
        this.summaryBreak = false;
        go();
      });
      return;
    }
    go();
  }

  // Sound on or off, shown on the speaker by the pause button.
  toggleSound() {
    setMuted(!isMuted());
    this.soundIcon.setTexture(isMuted() ? 'icon-volume-x' : 'icon-volume-2');
    if (!isMuted()) sfx.tap();
  }

  // Back to the title screen: the swamp hands over and the HUD goes with it,
  // so the title shows alone. Starting from it launches the HUD again. It is
  // reached from the run summary and from the pause card's way home, where the
  // swamp was paused, so a paused swamp is let go before it is handed over.
  toTitle() {
    const swamp = this.scene.get('Swamp');
    if (swamp && swamp.state && swamp.state.paused) {
      swamp.state.paused = false;
      this.scene.resume('Swamp');
    }
    swamp.scene.start('Title');
    this.scene.stop();
  }
}
