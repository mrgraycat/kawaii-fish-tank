// The HUD: health, score, alert stars, a minimap, the pause and run summary
// screens, and the on-screen controls. Keys and touch both write the same intent.
import { intent, isTouch, CONTROL_BAND, onPauseButton } from '../intent.js';
import { WORLD_W, COLS, ROWS } from '../world.js';
import { UPGRADES, MAX_LEVEL, MAX_LURE, upgradeCost, lureCost, LURE_LABEL } from '../upgrades.js';
import { rankName, rankIcon } from '../ranks.js';
import { sfx, isMuted, setMuted } from '../sound.js';
import { frogTexture } from '../scores.js';

const MAP = 120;
const SWATCH = { deep: 0x2a5560, shallow: 0x3c6d63, mud: 0x584734, moss: 0x4c5f30 };
const JOY_R = 46;
const FONT = '-apple-system, system-ui, sans-serif';

const inCircle = (p, x, y, r) => Math.hypot(p.x - x, p.y - y) < r;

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
    this.joy = { x: 0, y: 0 };
    this.joyId = null;
    this.diveId = null;
    // The pointer holding the tongue button down, and whether the lash was held
    // on the frame before: letting it go sends the lash out.
    this.lashId = null;
    this.fireHeld = false;

    this.bars = this.add.graphics();
    this.bossBar = this.add.graphics();
    this.bossLv = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#f2c230' })
      .setOrigin(1, 0.5)
      .setVisible(false);
    // What to do, said for a few seconds when a swamp starts or the bullfrog
    // comes back, and an arrow that points the way to the bullfrog.
    this.tip = this.add
      .text(0, 0, 'Eat bugs to heal.\nFollow the crown, then fell the bullfrog to raise its level.', {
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
    this.tipTime = 0;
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
      .text(0, 0, '0', { fontFamily: FONT, fontSize: '18px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0, 0.5);
    // The chain multiplier sits beside the score while a chain holds.
    this.chainText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#f2c230' })
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.chainShown = false;
    this.best = this.add
      .text(0, 0, 'Best 0', { fontFamily: FONT, fontSize: '14px', fontStyle: '600', color: '#9fd4a8' })
      .setOrigin(0, 0.5);
    this.stars = [];
    for (let i = 0; i < 5; i++) {
      this.stars.push(this.add.image(0, 0, 'icon-star').setDisplaySize(18, 18).setTint(0xf2a23a));
    }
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
    // The run summary, which takes the place of the game-over text: the frog,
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
    this.keyDive = kb.addKey('C');
    this.keyMute = kb.addKey('M');

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);
  }

  layout({ width: w, height: h }) {
    this.cameras.resize(w, h);
    const band = this.touch ? CONTROL_BAND : 0;
    this.heartIcon.setPosition(26, 26);
    this.bugIcon.setPosition(26, 58);
    this.score.setPosition(44, 58);
    this.best.setPosition(26, 154);
    this.lives.forEach((h, i) => h.setPosition(26 + i * 22, 180));
    this.stars.forEach((s, i) => s.setPosition(26 + i * 22, 90));
    this.phaseIcon.setPosition(26, 122);
    this.mapX = w - 16 - MAP;
    this.mapY = 72;
    this.bossY = this.mapY + MAP + 10;
    this.bossLv.setPosition(this.mapX - 6, this.bossY + 5);
    this.tip.setPosition(w / 2, h - band - 46);
    this.mapGfx.setPosition(this.mapX, this.mapY);
    this.pauseX = w - 36;
    this.pauseY = 36;
    this.pauseIcon.setPosition(this.pauseX, this.pauseY);
    this.soundX = w - 82;
    this.soundY = 36;
    this.soundIcon.setPosition(this.soundX, this.soundY);
    this.joyX = 84;
    this.joyY = h - band / 2;
    this.tongueX = w - 58;
    this.tongueY = h - band / 2;
    this.hopX = w - 132;
    this.hopY = h - band / 2;
    this.diveX = w - 206;
    this.diveY = h - band / 2;
    this.tongueIcon.setPosition(this.tongueX, this.tongueY);
    this.hopIcon.setPosition(this.hopX, this.hopY);
    this.diveIcon.setPosition(this.diveX, this.diveY);
    this.band.setPosition(0, h - band);
    this.band.width = w;
    this.band.height = band;
    this.dim.width = w;
    this.dim.height = h;
    this.w = w;
    this.h = h;
    this.placeTexts();
    this.layoutSummary();
  }

  // The pause panel: a card down the middle of the playfield, clear of the
  // touch band. It holds the title, the gem count and a card per upgrade.
  placeTexts() {
    const { w, h } = this;
    const cx = w / 2;
    const area = h - (this.touch ? CONTROL_BAND : 0);
    const bw = Math.min(w - 40, 372);
    const bh = Math.min(area - 24, 336);
    this.menuBox = { x: cx - bw / 2, y: area / 2 - bh / 2, w: bw, h: bh };
    const top = this.menuBox.y;
    this.msgTitle.setPosition(cx, top + 34);
    this.gemIcon.setPosition(cx - 34, top + 78);
    this.gemLine.setPosition(cx - 16, top + 78);
    this.pipX = cx + 8;
    // The rows share the card's height, so a short screen still fits them all.
    const gap = Math.min(46, Math.max(34, (bh - 180) / this.rows.length));
    this.rowGap = gap;
    this.rows.forEach((row, i) => {
      row.y = top + 118 + i * gap;
      row.label.setPosition(this.menuBox.x + 22, row.y);
      row.cost.setPosition(this.menuBox.x + bw - 22, row.y);
    });
    this.msgSub.setPosition(cx, top + bh - 18);
  }

  // The pause card: a soft shadow, a dark green panel with a gold rule under the
  // title, a chip for the gem count, and a card for each upgrade row.
  drawPauseMenu(menu) {
    const g = this.menuGfx;
    g.clear();
    if (!menu) return;
    const b = this.menuBox;
    const cx = this.w / 2;
    g.fillStyle(0x04100a, 0.45);
    g.fillRoundedRect(b.x - 4, b.y + 6, b.w + 8, b.h + 4, 26);
    g.fillStyle(0x102a20, 0.97);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, 22);
    g.lineStyle(2, 0x9fe3a0, 0.45);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, 22);
    g.lineStyle(2, 0xf2c230, 0.32);
    g.lineBetween(b.x + 24, b.y + 58, b.x + b.w - 24, b.y + 58);
    // The gem chip.
    g.fillStyle(0x0b1a10, 0.8);
    g.fillRoundedRect(cx - 58, b.y + 62, 116, 32, 16);
    g.lineStyle(1.5, 0x7ef0c0, 0.45);
    g.strokeRoundedRect(cx - 58, b.y + 62, 116, 32, 16);
    // A card per upgrade row, sized to the gap between rows.
    const rh = Math.min(46, (this.rowGap || 46) - 4);
    for (const row of this.rows) {
      g.fillStyle(0x14382c, 0.92);
      g.fillRoundedRect(b.x + 14, row.y - rh / 2, b.w - 28, rh, 12);
      g.lineStyle(1.5, 0x9fe3a0, 0.16);
      g.strokeRoundedRect(b.x + 14, row.y - rh / 2, b.w - 28, rh, 12);
    }
  }

  // The run summary stacked down the middle of the panel, whole above the
  // band the touch controls sit in, within the side margins: the frog, the
  // score and the best, the tallies, then two pill buttons side by side.
  layoutSummary() {
    const { w, h } = this;
    const area = h - (this.touch ? CONTROL_BAND : 0);
    const cx = w / 2;
    const k = Phaser.Math.Clamp(Math.min(area / 620, w / 400), 0.5, 1.2);

    // The frog stays clear of the top edge, however short the panel is.
    const frogScale = 1.8 * k;
    const frogHalf = 28 * frogScale;
    const frogY = Math.max(frogHalf + 4, area * 0.12);
    this.sumFrog.setPosition(cx, frogY).setScale(frogScale);
    // The rank's badge sits above the score, with its name under the badge.
    this.badgeR = 20 * k;
    this.badgeY = frogY + frogHalf + 16 * k + this.badgeR;
    this.sumBadgeIcon.setPosition(cx, this.badgeY).setDisplaySize(this.badgeR * 1.1, this.badgeR * 1.1);
    this.sumRank.setPosition(cx, this.badgeY + this.badgeR + 11 * k).setFontSize(`${Math.round(13 * k)}px`);
    this.sumScore.setPosition(cx, area * 0.4).setFontSize(`${Math.round(54 * k)}px`);
    this.sumBest.setPosition(cx, area * 0.49).setFontSize(`${Math.round(17 * k)}px`);
    this.sumNew.setPosition(cx, area * 0.545).setFontSize(`${Math.round(13 * k)}px`);

    // A label on the left of each row and its number on the right.
    const half = Math.min(w / 2 - 32, 165 * k);
    this.sumRows.forEach((row, i) => {
      const y = area * (0.63 + i * 0.085);
      const size = `${Math.round(16 * k)}px`;
      row.label.setPosition(cx - half, y).setFontSize(size);
      row.value.setPosition(cx + half, y).setFontSize(size);
    });

    const bw = Math.min(150 * k, (w - 96) / 2);
    const bh = Math.min(52 * k, area * 0.11);
    const gap = 16 * k;
    const by = Math.min(area * 0.9, area - bh / 2 - 8);
    this.sumButtons = [
      { key: 'retry', x: cx - bw / 2 - gap / 2, y: by, w: bw, h: bh },
      { key: 'title', x: cx + bw / 2 + gap / 2, y: by, w: bw, h: bh }
    ];
    const icon = bh * 0.55;
    this.retryIcon.setPosition(this.sumButtons[0].x, by).setDisplaySize(icon, icon);
    this.titleIcon.setPosition(this.sumButtons[1].x, by).setDisplaySize(icon, icon);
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
    const hop = Phaser.Input.Keyboard.JustDown(this.cursors.shift);
    const esc = Phaser.Input.Keyboard.JustDown(this.keyEsc);
    const pause = Phaser.Input.Keyboard.JustDown(this.keyP) || esc;
    const retry = Phaser.Input.Keyboard.JustDown(this.keyR) || Phaser.Input.Keyboard.JustDown(this.keyEnter);
    const buy = [
      Phaser.Input.Keyboard.JustDown(this.key1),
      Phaser.Input.Keyboard.JustDown(this.key2),
      Phaser.Input.Keyboard.JustDown(this.key3),
      Phaser.Input.Keyboard.JustDown(this.key4)
    ];

    if (pause) this.togglePause();
    if (Phaser.Input.Keyboard.JustDown(this.keyMute)) this.toggleSound();
    // The run summary's two ways on: escape for the title, anything else to
    // try the swamp again.
    if (over && esc) this.toTitle();
    else if (over && (retry || fire)) this.restart();
    if (paused) buy.forEach((on, i) => on && this.buyRow(swamp, i));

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
      if (hop) intent.hop = true;
      intent.dive = this.keyDive.isDown || this.diveId !== null;
    } else {
      intent.move.x = 0;
      intent.move.y = 0;
      intent.dive = false;
      intent.charge = false;
      this.fireHeld = false;
    }

    this.render(swamp, st, over, paused);
  }

  render(swamp, st, over, paused) {
    this.bars.clear();
    if (st) {
      this.bars.fillStyle(0x0b1a10, 0.6);
      this.bars.fillRoundedRect(46, 18, 180, 16, 6);
      this.bars.fillStyle(st.health > 40 ? 0x7ed957 : 0xf2a23a, 1);
      this.bars.fillRect(46, 18, 180 * (st.health / 100), 16);
      // The breath meter shows under the health bar while the frog is under.
      if (st.breath < 99.5) {
        this.bars.fillStyle(0x0b1a10, 0.6);
        this.bars.fillRoundedRect(46, 36, 180, 8, 4);
        this.bars.fillStyle(0x6fd0e0, 1);
        this.bars.fillRect(46, 36, 180 * (st.breath / 100), 8);
      }
    }

    this.bossBar.clear();
    const boss = swamp.boss;
    // The bullfrog's bar sits under the minimap while it is alive.
    if (boss && !boss.dead) {
      this.bossBar.fillStyle(0x0b1a10, 0.6);
      this.bossBar.fillRoundedRect(this.mapX, this.bossY, MAP, 10, 4);
      this.bossBar.fillStyle(0xc0462e, 1);
      this.bossBar.fillRect(this.mapX, this.bossY, MAP * (boss.hp / boss.maxHp), 10);
      this.bossLv.setText(`Lv ${boss.level}`).setVisible(true);
      this.bossLv.setPosition(this.mapX - 6, this.bossY + 5);
    } else if (st && !over) {
      // While it is away, the time until the next level starts, so the frog knows
      // how long it has to regain its health.
      this.bossLv.setText(`Next level in ${Math.ceil(swamp.bossTimer)}s`).setVisible(true);
      this.bossLv.setPosition(this.mapX + MAP, this.bossY + 5);
    } else {
      this.bossLv.setVisible(false);
    }

    this.score.setText(String(st ? st.score : 0));
    const lives = swamp.registry.get('lives') || 0;
    this.lives.forEach((h, i) => h.setAlpha(i < lives ? 1 : 0.2));
    // What to do for a few seconds, and an arrow to the bullfrog while it is
    // out of view so it can be found and felled.
    this.tip.setVisible(this.tipTime > 0 && !over && !paused);
    this.guide.clear();
    this.guideIcon.setVisible(false);
    if (
      boss &&
      !boss.dead &&
      !over &&
      !paused &&
      !Phaser.Geom.Rectangle.Contains(swamp.cameras.main.worldView, boss.sprite.x, boss.sprite.y)
    ) {
      const a = Math.atan2(boss.sprite.y - swamp.frog.y, boss.sprite.x - swamp.frog.x);
      const viewH = this.h - (this.touch ? CONTROL_BAND : 0);
      const cx = this.w / 2;
      const cy = viewH / 2;
      const r = Math.min(this.w, viewH) / 2 - 48;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      this.guide.fillStyle(0xf2c230, 0.85);
      this.guide.fillTriangle(
        x + Math.cos(a) * 15,
        y + Math.sin(a) * 15,
        x + Math.cos(a + 2.5) * 12,
        y + Math.sin(a + 2.5) * 12,
        x + Math.cos(a - 2.5) * 12,
        y + Math.sin(a - 2.5) * 12
      );
      this.guideIcon.setPosition(x - Math.cos(a) * 20, y - Math.sin(a) * 20).setVisible(true);
    }
    const chain = st && st.chain > 1 ? st.chain : 0;
    if (chain) {
      // The chain multiplier holds beside the score, and fades when it lapses.
      this.tweens.killTweensOf(this.chainText);
      this.chainShown = true;
      this.chainText
        .setText(`×${chain}`)
        .setVisible(true)
        .setAlpha(1)
        .setPosition(46 + this.score.width, 58);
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
    const alert = st ? Math.min(5, Math.floor(st.heat / 20)) : 0;
    this.stars.forEach((s, i) => s.setAlpha(i < alert ? 1 : 0.2));
    if (st) {
      const night = st.phase === 'night';
      this.phaseIcon.setTexture(night ? 'icon-moon' : 'icon-sun').setDisplaySize(20, 20);
      this.phaseIcon.setTint(night ? 0xb9c8ff : 0xf6e27a);
    }

    this.dots.clear();
    if (st && swamp.terrain !== this.mapTerrain) this.drawMap(swamp.terrain);
    if (st) {
      const sx = MAP / WORLD_W;
      const dot = (x, y, r, color) => {
        this.dots.fillStyle(color, 1);
        this.dots.fillCircle(this.mapX + x * sx, this.mapY + y * sx, r);
      };
      // Mist hides the far swamp: only creatures near the frog still show, and
      // in clear weather the whole of the larger map shows.
      const sight = st.rain > 0.05 ? 4000 - 3400 * st.rain : Infinity;
      for (const c of swamp.creatures) {
        if (c.dead) continue;
        if (Phaser.Math.Distance.Between(c.sprite.x, c.sprite.y, swamp.frog.x, swamp.frog.y) > sight) {
          continue;
        }
        if (c.kind === 'gator') dot(c.sprite.x, c.sprite.y, 3, 0xff5555);
        else if (c.kind === 'snake') dot(c.sprite.x, c.sprite.y, 2, 0xf2a23a);
        else if (c.kind === 'turtle') dot(c.sprite.x, c.sprite.y, 2, 0x6b7a3a);
        else if (c.kind === 'firefly') dot(c.sprite.x, c.sprite.y, 1.5, 0xfff27a);
      }
      dot(swamp.frog.x, swamp.frog.y, 3.5, 0xffffff);
    }

    this.ctrl.clear();
    const under = !!st && st.diving;
    if (this.touch) {
      this.ctrl.lineStyle(2, 0x9fe3a0, 0.5);
      this.ctrl.fillStyle(0x1d3b33, 0.45);
      this.ctrl.fillCircle(this.joyX, this.joyY, 60);
      this.ctrl.strokeCircle(this.joyX, this.joyY, 60);
      this.ctrl.fillStyle(0x9fe3a0, 0.5);
      this.ctrl.fillCircle(this.joyX + this.joy.x * JOY_R, this.joyY + this.joy.y * JOY_R, 20);
      this.ctrl.fillStyle(0x1d3b33, 0.45);
      this.ctrl.fillCircle(this.tongueX, this.tongueY, 38);
      this.ctrl.strokeCircle(this.tongueX, this.tongueY, 38);
      this.ctrl.fillCircle(this.hopX, this.hopY, 32);
      this.ctrl.strokeCircle(this.hopX, this.hopY, 32);
      this.ctrl.fillStyle(under ? 0x3f8fbf : 0x1d3b33, 0.45);
      this.ctrl.fillCircle(this.diveX, this.diveY, 32);
      this.ctrl.strokeCircle(this.diveX, this.diveY, 32);
      // The wound lash shows on the tongue button: a warm glow filling it, and a
      // ring of dots round it that light up as the tongue winds back.
      const wound = st ? st.charge || 0 : 0;
      if (wound > 0) {
        this.ctrl.fillStyle(0xf2c230, 0.16 + 0.3 * wound);
        this.ctrl.fillCircle(this.tongueX, this.tongueY, 10 + 26 * wound);
      }
      const dots = 12;
      const lit = Math.round(wound * dots);
      for (let i = 0; i < dots; i++) {
        const a = -Math.PI / 2 + (i / dots) * Math.PI * 2;
        const x = this.tongueX + Math.cos(a) * 47;
        const y = this.tongueY + Math.sin(a) * 47;
        this.ctrl.fillStyle(i < lit ? 0xf2c230 : 0x9fe3a0, i < lit ? 1 : 0.3);
        this.ctrl.fillCircle(x, y, i < lit ? 3 : 2);
      }
      this.tongueIcon.setTint(wound > 0.99 ? 0xf2c230 : 0xeef8e8);
    }

    // The pause screen's text sits over the dim; a dead frog leaves the run
    // summary there instead.
    const show = over || paused;
    this.dim.setVisible(show);
    this.msgTitle.setVisible(paused);
    this.msgSub.setVisible(paused);
    if (paused) {
      this.msgTitle.setText('Paused');
      this.msgSub.setText(
        this.touch
          ? 'Tap a row to buy an upgrade. Tap elsewhere to resume.'
          : 'Press 1 to 4 to buy an upgrade. P resumes.'
      );
    }
    this.renderSummary(st, over);

    // The upgrade menu: its gem count, the pips of each level and its cost.
    const menu = paused && !!st;
    this.drawPauseMenu(menu);
    this.gemIcon.setVisible(menu);
    this.gemLine.setVisible(menu);
    this.pips.clear();
    this.rows.forEach((row) => {
      row.label.setVisible(menu);
      row.cost.setVisible(menu);
    });
    if (menu) {
      this.gemLine.setText(String(st.gems));
      this.rows.forEach((row) => {
        // The lure is its own track, with its own level and cost.
        const isLure = row.key === 'lure';
        const level = isLure ? st.lure : st.upgrades[row.key];
        const max = isLure ? MAX_LURE : MAX_LEVEL;
        for (let j = 0; j < max; j++) {
          const px = this.pipX + j * 24;
          if (j < level) {
            this.pips.fillStyle(isLure ? 0xfff27a : 0x7ef0c0, 1);
            this.pips.fillCircle(px, row.y, 7);
            this.pips.fillStyle(0xffffff, 0.5);
            this.pips.fillCircle(px - 2, row.y - 2, 2.2);
          } else {
            this.pips.lineStyle(1.5, isLure ? 0xfff27a : 0x7ef0c0, 0.4);
            this.pips.strokeCircle(px, row.y, 6);
          }
        }
        const cost = isLure ? lureCost(level) : upgradeCost(level);
        row.cost.setText(level >= max ? 'Max' : `${cost} gems`);
        row.cost.setAlpha(level >= max || st.gems >= cost ? 1 : 0.45);
      });
    }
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

  // A new swamp, or the bullfrog back a level higher, says what to do for a
  // few seconds, so the goal is always out in the open.
  sayQuest(swamp, st, delta) {
    if (!st) return;
    const boss = swamp.boss || null;
    if (st !== this.runState) {
      this.runState = st;
      this.tipTime = 7;
    } else if (boss && boss !== this.bossRef) {
      this.tipTime = 7;
    }
    this.bossRef = boss;
    if (this.tipTime > 0) this.tipTime -= Math.min(delta / 1000, 0.05);
  }

  // The swamp's terrain as a small map. Redrawn only when a new swamp starts.
  drawMap(terrain) {
    this.mapTerrain = terrain;
    const s = MAP / COLS;
    this.mapGfx.clear();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        this.mapGfx.fillStyle(SWATCH[terrain[r][c]], 1);
        this.mapGfx.fillRect(c * s, r * s, s, s);
      }
    }
  }

  onDown(p) {
    const swamp = this.scene.get('Swamp');
    if (!swamp.ready) return;
    if (onPauseButton(p.x, p.y, this.scale.gameSize.width)) {
      this.togglePause();
      return;
    }
    // The sound toggle works at any time, paused or not.
    if (Math.hypot(p.x - this.soundX, p.y - this.soundY) < 26) {
      this.toggleSound();
      return;
    }
    const st = swamp.state;
    if (st.over) {
      // The summary's two buttons try again or go back to the title; a tap
      // anywhere else on the summary tries the swamp again.
      const on = this.sumButtons.find(
        (b) => Math.abs(p.x - b.x) < b.w / 2 + 6 && Math.abs(p.y - b.y) < b.h / 2 + 6
      );
      if (on && on.key === 'title') this.toTitle();
      else this.restart();
      return;
    }
    if (st.paused) {
      const row = this.rows.find((r) => Math.abs(p.y - r.y) < 22 && Math.abs(p.x - this.w / 2) < 170);
      if (row) this.buyRow(swamp, this.rows.indexOf(row));
      else this.togglePause();
      return;
    }
    if (!this.touch) return;
    if (inCircle(p, this.diveX, this.diveY, 40)) {
      this.diveId = p.id;
    } else if (inCircle(p, this.tongueX, this.tongueY, 44)) {
      // Held down it winds the lash back; letting it go lashes out.
      this.lashId = p.id;
    } else if (inCircle(p, this.hopX, this.hopY, 36)) {
      intent.hop = true;
    } else if (inCircle(p, this.joyX, this.joyY, 68)) {
      this.joyId = p.id;
      this.moveJoy(p);
    }
  }

  onMove(p) {
    if (p.id === this.joyId) this.moveJoy(p);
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
  }

  moveJoy(p) {
    const dx = p.x - this.joyX;
    const dy = p.y - this.joyY;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, len / JOY_R) / len;
    this.joy = { x: dx * k, y: dy * k };
  }

  // Drop a held stick, dive, or tongue. The portrait cover takes the finger
  // away, and a pointer-up can be lost while the loop is paused.
  releasePointers() {
    this.joy = { x: 0, y: 0 };
    this.joyId = null;
    this.diveId = null;
    this.lashId = null;
    this.fireHeld = false;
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
  }

  restart() {
    this.scene.get('Swamp').scene.restart();
  }

  // Sound on or off, shown on the speaker by the pause button.
  toggleSound() {
    setMuted(!isMuted());
    this.soundIcon.setTexture(isMuted() ? 'icon-volume-x' : 'icon-volume-2');
    if (!isMuted()) sfx.tap();
  }

  // Back to the title screen: the swamp hands over and the HUD goes with it,
  // so the title shows alone. Starting from it launches the HUD again.
  toTitle() {
    this.scene.get('Swamp').scene.start('Title');
    this.scene.stop();
  }
}
