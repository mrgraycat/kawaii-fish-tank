// The title screen: the frog over its lily pad, the name, the best run, the
// frog's colour and the way into the swamp. Everything sits in one column
// measured from the top, so no part of it ever reaches over another, however
// short or narrow the panel is.
import { isTouch, CONTROL_BAND } from '../intent.js';
import { loadRecords, loadColour, saveColour, frogTexture, FROG_COLOURS } from '../scores.js';
import { rankIcon } from '../ranks.js';
import { sfx } from '../sound.js';

const FONT = '-apple-system, system-ui, sans-serif';
const GOLD = 0xf2c230;
// The swatch colour of each frog, the same as the body colour it is baked in.
const SWATCH = { green: 0x6cc23e, blue: 0x4f86b8, brown: 0x8a6a3e };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    this.started = false;
    this.touch = isTouch();
    this.cameras.main.setBackgroundColor('#0c1a14');

    // The backdrop: the swamp's greens, with the mist drifting over them.
    this.backGfx = this.add.graphics().setDepth(-3);
    this.wisps = [];
    for (let i = 0; i < 3; i++) {
      const wisp = this.add.graphics().setDepth(-1).setAlpha(0.09 + i * 0.035);
      this.wisps.push(wisp);
      this.tweens.add({
        targets: wisp,
        x: Phaser.Math.Between(-90, 90),
        duration: Phaser.Math.Between(8000, 14000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }

    // The frog, over a gold halo and its lily pad, floating in place.
    this.haloGfx = this.add.graphics().setDepth(0);
    this.padGfx = this.add.graphics().setDepth(1);
    this.frog = this.add.image(0, 0, frogTexture()).setDepth(2);
    this.bob = 0;
    this.tweens.add({ targets: this, bob: 1, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.kicker = this.add
      .text(0, 0, 'THE SWAMP IS WAITING', {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: '700',
        color: '#7fbf8f'
      })
      .setOrigin(0.5);
    this.title = this.add
      .text(0, 0, 'Frog Swamp', {
        fontFamily: FONT,
        fontSize: '46px',
        fontStyle: '700',
        color: '#eafbe0',
        stroke: '#08130e',
        strokeThickness: 6
      })
      .setOrigin(0.5);
    this.tag = this.add
      .text(0, 0, 'Hunt the swamp. Grow. Take out the boss frog.', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: '600',
        color: '#9fd4a8',
        align: 'center'
      })
      .setOrigin(0.5);

    // The best run so far, in a card of its own with the rank it earned.
    const records = loadRecords();
    this.hasBest = records.best > 0;
    this.bestGfx = this.add.graphics();
    this.bestBadge = this.add
      .image(0, 0, rankIcon(this, records.rank))
      .setTint(GOLD)
      .setVisible(this.hasBest);
    this.best = this.add
      .text(0, 0, this.hasBest ? `Best ${records.best}` : 'No run yet', {
        fontFamily: FONT,
        fontSize: '18px',
        fontStyle: '700',
        color: this.hasBest ? '#f2c230' : '#8fb08a'
      })
      .setOrigin(0.5);

    // The frog's colour, picked from the swatches under the title.
    this.colourLabel = this.add
      .text(0, 0, 'YOUR FROG', { fontFamily: FONT, fontSize: '11px', fontStyle: '700', color: '#7fbf8f' })
      .setOrigin(0.5);
    this.swatchGfx = this.add.graphics();

    // The way in: the gold pill, and the records pill under it.
    this.buttonGfx = this.add.graphics();
    this.startIcon = this.add.image(0, 0, 'icon-play').setTint(0x12241b);
    this.start = this.add
      .text(0, 0, 'Start hunting', { fontFamily: FONT, fontSize: '19px', fontStyle: '700', color: '#12241b' })
      .setOrigin(0.5);
    this.recordsIcon = this.add.image(0, 0, 'icon-trophy').setTint(0xd9f5c5);
    this.records = this.add
      .text(0, 0, 'Records', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5);
    this.tweens.add({ targets: this.buttonGfx, alpha: 0.84, duration: 1600, yoyo: true, repeat: -1 });
    // The how-to-play button, round in the top-right corner.
    this.helpGfx = this.add.graphics();
    this.helpIcon = this.add.image(0, 0, 'icon-book-open').setDisplaySize(20, 20).setTint(0xeef8e8);

    this.hint = this.add
      .text(
        0,
        0,
        this.touch
          ? 'Drag the pad to move. Tap the crosshair to lash, hold it to wind a long lash. The up chevrons hop, the down chevrons dive.'
          : 'Arrows or WASD to move. Space lashes, and holding it winds a long lash. Shift hops, hold C to dive.',
        { fontFamily: FONT, fontSize: '12px', color: '#87a883', align: 'center' }
      )
      .setOrigin(0.5);

    // RESIZE mode: the camera and the layout follow the panel's size.
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);
    this.drawSwatches();

    const go = () => {
      if (this.started) return;
      this.started = true;
      sfx.tap();
      // A fresh run from the title: three lives, and the bullfrog back at level one.
      this.registry.set('lives', 3);
      this.registry.set('bossLevel', 1);
      this.registry.remove('score');
      this.registry.remove('gems');
      this.registry.remove('upgrades');
      this.scene.start('Swamp');
    };
    this.input.keyboard.on('keydown-SPACE', go);
    this.input.keyboard.on('keydown-ENTER', go);
    // H opens how to play, as the round book button in the corner does.
    this.input.keyboard.on('keydown-H', () => {
      if (this.started) return;
      this.started = true;
      sfx.tap();
      this.scene.start('Instructions', { from: 'Title' });
    });
    // A tap on the records opens them, a tap on the how-to-play button opens the
    // instructions, a tap on a swatch picks the frog's colour, and a tap anywhere
    // else starts the hunt.
    this.input.on('pointerdown', (p) => {
      if (this.onRecords(p.x, p.y)) {
        this.scene.start('Records');
        return;
      }
      if (this.onHelp(p.x, p.y)) {
        this.scene.start('Instructions', { from: 'Title' });
        return;
      }
      const swatch = this.swatchAt(p.x, p.y);
      if (swatch) {
        saveColour(swatch);
        this.frog.setTexture(frogTexture());
        this.drawSwatches();
        sfx.tap();
        return;
      }
      go();
    });
  }

  update() {
    // The frog floats gently over its pad.
    if (this.frogY !== undefined) this.frog.y = this.frogY - 6 * this.bob;
  }

  // True when a point is on the records pill.
  onRecords(x, y) {
    const b = this.recordsBox;
    return !!b && x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8;
  }

  // True when a point is on the how-to-play button in the top-right corner.
  onHelp(x, y) {
    if (this.helpX === undefined) return false;
    return Math.hypot(x - this.helpX, y - this.helpY) < 32;
  }

  // The colour of the swatch under a point, if any.
  swatchAt(x, y) {
    if (!this.swatchXs) return null;
    const hit = this.swatchXs.findIndex((sx) => Math.hypot(x - sx, y - this.swatchY) < this.swatchR + 10);
    return hit < 0 ? null : FROG_COLOURS[hit];
  }

  // The column, from the top: the frog on its pad, the name, what the run is
  // for, the best run, the frog's colour, the way in, and the controls at the
  // foot. Every part is measured in turn, and the whole column shrinks together
  // on a short screen, so no part of it ever reaches over another.
  layout({ width: w, height: h }) {
    this.cameras.resize(w, h);
    this.w = w;
    this.h = h;
    this.drawBackdrop();

    const pad = 18;
    const band = this.touch ? CONTROL_BAND : 0;
    const avail = h - band - pad * 2;
    const parts = [
      ['hero', 190, 6],
      ['kicker', 16, 8],
      // The name is drawn with a stroke, and the line under it can wrap on a
      // narrow phone, so those slots are taller than a single line of type.
      ['title', 68, 10],
      ['tag', 44, 10],
      ['best', 40, 14],
      ['colour', 54, 16],
      ['start', 56, 10],
      ['records', 40, 12],
      ['hint', 52, 0]
    ];
    const need = parts.reduce((n, p) => n + p[1] + p[2], 0);
    const k = Phaser.Math.Clamp(avail / need, 0.44, 1.12);
    let y = pad + Math.max(0, (avail - need * k) / 2);
    const slot = {};
    for (const [key, hgt, gap] of parts) {
      slot[key] = { top: y, mid: y + (hgt * k) / 2, h: hgt * k };
      y += (hgt + gap) * k;
    }

    // The frog, its halo and the lily pad it sits on.
    const hero = slot.hero;
    this.frogY = hero.mid;
    this.frog.setPosition(w / 2, hero.mid).setScale((hero.h * 0.94) / 88);
    this.haloBox = { x: w / 2, y: hero.mid - 2 * k, r: hero.h * 0.45 };
    this.padBox = { x: w / 2, y: hero.mid + hero.h * 0.28, w: hero.h * 0.8, h: hero.h * 0.19 };
    this.drawHero();

    this.kicker
      .setPosition(w / 2, slot.kicker.mid)
      .setFontSize(`${Math.round(12 * k)}px`)
      .setLetterSpacing(Math.max(1, 2.5 * k));
    this.title.setPosition(w / 2, slot.title.mid).setFontSize(`${Math.round(46 * k)}px`);
    this.tag
      .setPosition(w / 2, slot.tag.mid)
      .setFontSize(`${Math.round(14.5 * k)}px`)
      .setWordWrapWidth(Math.min(w - 56, 340));

    // The best run's card, sized to the words it holds.
    this.best.setFontSize(`${Math.round(17 * k)}px`);
    const bestW = Math.min(w - 56, Math.max(this.best.width + 76, 200));
    const bestH = slot.best.h;
    this.bestBox = { x: w / 2 - bestW / 2, y: slot.best.top, w: bestW, h: bestH };
    this.best.setPosition(w / 2 + 8 * k, slot.best.mid);
    this.bestBadge
      .setPosition(w / 2 - bestW / 2 + 24 * k, slot.best.mid)
      .setDisplaySize(18 * k, 18 * k);
    this.drawBest();

    // The frog's colours, and the swatch that is chosen.
    this.colourLabel
      .setPosition(w / 2, slot.colour.top + 9 * k)
      .setFontSize(`${Math.round(11 * k)}px`)
      .setLetterSpacing(Math.max(1, 2 * k));
    this.swatchY = slot.colour.mid + 12 * k;
    this.swatchR = 13 * k;
    const step = Math.min(52 * k, (w - 90) / FROG_COLOURS.length);
    this.swatchXs = FROG_COLOURS.map((_, i) => w / 2 + (i - (FROG_COLOURS.length - 1) / 2) * step);
    this.drawSwatches();

    // The gold pill into the swamp, and the records under it.
    const startH = slot.start.h;
    const startW = Math.min(w - 56, 288 * k);
    this.startBox = { x: w / 2 - startW / 2, y: slot.start.top, w: startW, h: startH };
    this.start.setPosition(w / 2 + 12 * k, slot.start.mid).setFontSize(`${Math.round(18 * k)}px`);
    this.startIcon
      .setPosition(w / 2 - startW / 2 + 34 * k, slot.start.mid)
      .setDisplaySize(startH * 0.4, startH * 0.4);
    const recH = slot.records.h;
    const recW = Math.min(w - 56, 200 * k);
    this.recordsBox = { x: w / 2 - recW / 2, y: slot.records.top, w: recW, h: recH };
    this.records.setPosition(w / 2 + 10 * k, slot.records.mid).setFontSize(`${Math.round(14 * k)}px`);
    this.recordsIcon
      .setPosition(w / 2 - recW / 2 + 30 * k, slot.records.mid)
      .setDisplaySize(recH * 0.5, recH * 0.5);
    this.drawButtons();

    // The how-to-play button sits in the corner, clear of the column.
    const helpR = 22;
    this.helpX = w - pad - helpR;
    this.helpY = pad + helpR;
    this.helpIcon.setPosition(this.helpX, this.helpY).setDisplaySize(helpR * 0.9, helpR * 0.9);
    this.drawHelp();

    this.hint
      .setPosition(w / 2, slot.hint.mid)
      .setFontSize(`${Math.round(12 * k)}px`)
      .setWordWrapWidth(Math.min(w - 56, 340));
  }

  // The backdrop: a deep green wash lit behind the frog and dark at the foot,
  // with the reeds and the mist over it.
  drawBackdrop() {
    const { w, h } = this;
    const g = this.backGfx;
    g.clear();
    g.fillGradientStyle(0x1b3a2a, 0x1b3a2a, 0x07130e, 0x07130e, 1);
    g.fillRect(0, 0, w, h);
    g.fillStyle(0x2f7a52, 0.16);
    g.fillCircle(w / 2, h * 0.26, Math.max(w, h) * 0.45);
    g.fillStyle(0x08170f, 0.5);
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * w;
      g.fillTriangle(x - 4, h, x + 4, h, x + (i % 2 ? 14 : -10), h - 40 - (i % 3) * 26);
    }
    for (const wisp of this.wisps) {
      wisp.clear();
      wisp.fillStyle(0xa8d8bc, 0.4);
      wisp.fillEllipse(w / 2, h * 0.58, Math.max(w * 1.3, 420), 70);
      wisp.fillEllipse(w * 0.3, h * 0.72, w, 50);
    }
  }

  // The frog's halo, and the lily pad it sits on, drawn under it.
  drawHero() {
    const halo = this.haloBox;
    const pad = this.padBox;
    const g = this.haloGfx;
    g.clear();
    g.fillStyle(0x9fe3a0, 0.05);
    g.fillCircle(halo.x, halo.y, halo.r);
    g.lineStyle(2, GOLD, 0.3);
    g.strokeCircle(halo.x, halo.y, halo.r);
    g.lineStyle(1.2, GOLD, 0.14);
    g.strokeCircle(halo.x, halo.y, halo.r * 0.78);
    const p = this.padGfx;
    p.clear();
    p.fillStyle(0x2f7a3a, 1);
    p.fillEllipse(pad.x, pad.y, pad.w, pad.h);
    p.lineStyle(2, 0x6cc23e, 0.6);
    p.strokeEllipse(pad.x, pad.y, pad.w, pad.h);
    // The pad's notch, cut in from its right, and the shadow on it.
    p.fillStyle(0x0c1a14, 1);
    p.fillTriangle(pad.x, pad.y, pad.x + pad.w * 0.3, pad.y - pad.h * 0.32, pad.x + pad.w * 0.3, pad.y + pad.h * 0.32);
    p.fillStyle(0x0a1a12, 0.45);
    p.fillEllipse(pad.x, pad.y + 2, pad.w * 0.5, pad.h * 0.7);
  }

  // The best run's card, ringed in gold once there is a best.
  drawBest() {
    const b = this.bestBox;
    const g = this.bestGfx;
    g.clear();
    if (!b) return;
    g.fillStyle(0x0e241a, 0.9);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
    g.lineStyle(2, this.hasBest ? GOLD : 0x9fe3a0, this.hasBest ? 0.55 : 0.22);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
  }

  // Three round swatches, one per frog colour, the chosen one ringed in gold.
  drawSwatches() {
    if (!this.swatchXs) return;
    const current = loadColour();
    const g = this.swatchGfx;
    const r = this.swatchR || 13;
    g.clear();
    FROG_COLOURS.forEach((colour, i) => {
      const sx = this.swatchXs[i];
      g.fillStyle(SWATCH[colour], 1);
      g.fillCircle(sx, this.swatchY, r);
      g.lineStyle(colour === current ? 3 : 1.5, colour === current ? GOLD : 0x9fe3a0, 0.9);
      g.strokeCircle(sx, this.swatchY, colour === current ? r + 4 : r + 1.5);
    });
  }

  // The gold pill into the swamp, and the records pill under it.
  drawButtons() {
    const s = this.startBox;
    const r = this.recordsBox;
    const g = this.buttonGfx;
    g.clear();
    if (!s || !r) return;
    g.fillStyle(0x06120c, 0.5);
    g.fillRoundedRect(s.x, s.y + 4, s.w, s.h, s.h / 2);
    g.fillStyle(GOLD, 1);
    g.fillRoundedRect(s.x, s.y, s.w, s.h, s.h / 2);
    g.lineStyle(2, 0xfff0b0, 0.5);
    g.strokeRoundedRect(s.x, s.y, s.w, s.h, s.h / 2);
    g.fillStyle(0x14382c, 0.9);
    g.fillRoundedRect(r.x, r.y, r.w, r.h, r.h / 2);
    g.lineStyle(2, 0x9fe3a0, 0.4);
    g.strokeRoundedRect(r.x, r.y, r.w, r.h, r.h / 2);
  }

  // The round how-to-play button in the top-right corner, in the swamp's own
  // greens and gold, so it reads as part of the screen.
  drawHelp() {
    const g = this.helpGfx;
    g.clear();
    if (this.helpX === undefined) return;
    g.fillStyle(0x06120c, 0.45);
    g.fillCircle(this.helpX, this.helpY + 2, 22);
    g.fillStyle(0x1d3b33, 0.95);
    g.fillCircle(this.helpX, this.helpY, 22);
    g.lineStyle(2, 0x9fe3a0, 0.55);
    g.strokeCircle(this.helpX, this.helpY, 22);
  }
}
