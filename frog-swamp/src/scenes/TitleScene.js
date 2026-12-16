// The title screen: the frog over its lily pad, the name, the best run, the
// frog's skins and the way into the swamp. Everything sits in one column
// measured from the top, so no part of it ever reaches over another, however
// short or narrow the panel is.
import { isTouch } from '../intent.js';
import { loadRecords, frogTexture } from '../scores.js';
import { SKINS, chosenSkin, saveSkinKey } from '../skins.js';
import { rankIcon, rankName } from '../ranks.js';
import { dailySeed, dailyBest } from '../daily.js';
import { tutorialOn, setTutorial } from '../tutorial.js';
import { fitCamera } from '../sharp.js';
import { sfx } from '../sound.js';

const FONT = '-apple-system, system-ui, sans-serif';
const GOLD = 0xf2c230;

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    this.started = false;
    this.touch = isTouch();
    // How a run starts: taught one thing at a time, or straight into the
    // hunting. It is the same flag the guided first run reads, so choosing it
    // here is choosing whether the next run teaches at all.
    this.lessonsOn = tutorialOn();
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
        fontSize: '13px',
        fontStyle: '700',
        color: '#9fd4a8'
      })
      .setOrigin(0.5);
    this.title = this.add
      .text(0, 0, 'Swamp Boss Frog', {
        fontFamily: FONT,
        fontSize: '46px',
        fontStyle: '700',
        color: '#eafbe0',
        stroke: '#08130e',
        strokeThickness: 6
      })
      .setOrigin(0.5);
    // The tagline under the name, in the same small capitals as the line above it.
    this.motto = this.add
      .text(0, 0, 'EAT. HIDE. BECOME THE BOSS.', {
        fontFamily: FONT,
        fontSize: '13px',
        fontStyle: '700',
        color: '#9fd4a8'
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

    // The frog's skins: one for each rank the device has ever reached. The row
    // under the title picks the one the frog wears, and the ones not earned yet
    // are greyed under a lock with the rank they wait for. They are cosmetic:
    // no skin changes how the frog moves, bites or lasts.
    this.bestRank = records.rank;
    this.picked = SKINS.indexOf(chosenSkin(this.bestRank));
    this.colourLabel = this.add
      .text(0, 0, 'YOUR FROG', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#9fd4a8' })
      .setOrigin(0.5);
    this.swatchGfx = this.add.graphics();
    this.locks = SKINS.map(() =>
      this.add.image(0, 0, 'icon-lock').setDisplaySize(14, 14).setTint(0xa8c8a4).setVisible(false)
    );
    this.skinLabel = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#9fd4a8' })
      .setOrigin(0.5);

    // The way in: the gold pill, the day's swamp and the records pill under it.
    // A soft glow breathes behind the gold pill, so it is the brightest thing on
    // the screen without the pill itself ever fading, which made its words hard to
    // read. The two hairlines are drawn with it.
    this.startGlow = this.add.graphics().setAlpha(0.35);
    this.buttonGfx = this.add.graphics();
    this.ruleGfx = this.add.graphics();
    this.startIcon = this.add.image(0, 0, 'icon-play').setTint(0x12241b);
    this.start = this.add
      .text(0, 0, 'Start hunting', { fontFamily: FONT, fontSize: '19px', fontStyle: '700', color: '#12241b' })
      .setOrigin(0, 0.5);
    this.recordsIcon = this.add.image(0, 0, 'icon-trophy').setTint(0xd9f5c5);
    this.records = this.add
      .text(0, 0, 'Records', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0, 0.5);
    // The Daily Swamp, under the gold pill: one swamp a day, the same for
    // everyone, with a best score of its own for that day.
    this.dailyIcon = this.add.image(0, 0, 'icon-sun').setTint(0xd9f5c5);
    this.dailyName = this.add
      .text(0, 0, 'Daily Swamp', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5);
    this.dailyBest = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '11px', fontStyle: '600', color: '#9fd4a8' })
      .setOrigin(0.5);
    // How a run starts, under the day's swamp: taught one thing at a time like a
    // new player, or straight into the hunting. Two small pills, the one chosen
    // in gold, so the choice is read at a glance.
    this.lessonGfx = this.add.graphics();
    this.lessonWith = this.add
      .text(0, 0, 'With tutorial', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#12241b' })
      .setOrigin(0.5);
    this.lessonSkip = this.add
      .text(0, 0, 'No tutorial', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5);
    this.tweens.add({
      targets: this.startGlow,
      alpha: 0.62,
      duration: 2400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    // The how-to-play button, round in the top-right corner.
    this.helpGfx = this.add.graphics();
    this.helpIcon = this.add.image(0, 0, 'icon-book-open').setDisplaySize(20, 20).setTint(0xeef8e8);

    this.hint = this.add
      .text(
        0,
        0,
        this.touch
          ? 'Drag the pad to move. Tap the crosshair to lash, or hold it to wind a long lash. Tap the up chevrons to hop, or hold them to wind a long hop. The down chevrons dive.'
          : 'Arrows or WASD to move. Space lashes, or hold it to wind a long lash. Shift hops, or hold it to wind a long hop. Hold C to dive. T picks whether a run is taught.',
        { fontFamily: FONT, fontSize: '13px', color: '#a8c8a4', align: 'center' }
      )
      .setOrigin(0.5);
    // About and Privacy sit under the hint, on the title only. A run never
    // draws them, so they stay out of the hunt.
    const linkStyle = { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#e7f6d8' };
    this.aboutLink = this.add.text(0, 0, 'About', linkStyle).setOrigin(0.5);
    this.privacyLink = this.add.text(0, 0, 'Privacy', linkStyle).setOrigin(0.5);

    // RESIZE mode: the camera and the layout follow the panel's size.
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);
    this.drawSwatches();
    this.dailyBest.setText(`Today's best: ${dailyBest().toLocaleString('en-US')}`);
    // The day's best is read again as the day turns over, and whenever the
    // screen wakes: a Daily Swamp finished after midnight belongs to the day
    // before, so the card must not keep saying what it said a moment ago.
    const refreshDaily = () => {
      this.dailyBest.setText(`Today's best: ${dailyBest().toLocaleString('en-US')}`);
    };
    this.time.addEvent({ delay: 60000, loop: true, callback: refreshDaily });
    this.events.on('wake', refreshDaily);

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
      // A fresh run teaches from the first lesson, if the lessons are still to be
      // learned at all.
      this.registry.remove('lesson');
      this.registry.remove('daily');
      this.scene.start('Swamp');
    };
    // The Daily Swamp: the same swamp for everyone today, dealt from the day's
    // date, with a best score of its own that the day wipes clean.
    const goDaily = () => {
      if (this.started) return;
      this.started = true;
      sfx.tap();
      this.registry.set('lives', 3);
      this.registry.set('bossLevel', 1);
      this.registry.remove('score');
      this.registry.remove('gems');
      this.registry.remove('upgrades');
      // The lessons are taught in a swamp of the player's own, not in the day's.
      if (this.registry.get('lesson') !== undefined) this.registry.remove('lesson');
      this.registry.set('daily', true);
      this.registry.set('seed', dailySeed());
      this.scene.start('Swamp');
    };
    this.input.keyboard.on('keydown-SPACE', go);
    this.input.keyboard.on('keydown-ENTER', go);
    // D starts the day's swamp, as its button does.
    this.input.keyboard.on('keydown-D', () => goDaily());
    // T turns the lessons on and off, as the two pills under the day's swamp do.
    this.input.keyboard.on('keydown-T', () => {
      if (this.started) return;
      this.setLessons(!this.lessonsOn);
    });
    // H opens how to play, as the round book button in the corner does.
    this.input.keyboard.on('keydown-H', () => {
      if (this.started) return;
      this.started = true;
      sfx.tap();
      this.scene.start('Instructions', { from: 'Title' });
    });
    // A tap on the records opens them, a tap on the how-to-play button opens the
    // instructions, a tap on a skin picks it (or says which rank it waits for),
    // a tap on the Daily Swamp starts the day's, a tap on one of the two ways a
    // run starts picks it, a tap on About or Privacy leaves for that page, and a
    // tap anywhere else starts the hunt.
    this.input.on('pointerdown', (p) => {
      const page = this.onPageLink(p.x, p.y);
      if (page) {
        window.location.href = page + '.html';
        return;
      }
      if (this.onRecords(p.x, p.y)) {
        this.scene.start('Records');
        return;
      }
      if (this.onHelp(p.x, p.y)) {
        this.scene.start('Instructions', { from: 'Title' });
        return;
      }
      if (this.onDaily(p.x, p.y)) {
        goDaily();
        return;
      }
      const lesson = this.onLesson(p.x, p.y);
      if (lesson) {
        this.setLessons(lesson === 'with');
        return;
      }
      const index = this.swatchAt(p.x, p.y);
      if (index >= 0) {
        const skin = SKINS[index];
        this.picked = index;
        // A skin the device has not earned is not worn: the picker says which
        // rank it waits for, and the frog keeps the skin it already has.
        if (skin.rank <= this.bestRank) {
          saveSkinKey(skin.key);
          this.frog.setTexture(frogTexture());
          sfx.gem();
        } else {
          sfx.tap();
        }
        this.drawSwatches();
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

  // 'about' or 'privacy' when a point is on that word, otherwise null. The
  // words sit under the hint, and a tap there leaves the game for the page.
  onPageLink(x, y) {
    const hit = (text) => {
      if (!text) return false;
      const b = text.getBounds();
      return x > b.x - 14 && x < b.right + 14 && y > b.y - 12 && y < b.bottom + 12;
    };
    if (hit(this.aboutLink)) return 'about';
    if (hit(this.privacyLink)) return 'privacy';
    return null;
  }

  // True when a point is on the how-to-play button in the top-right corner.
  onHelp(x, y) {
    if (this.helpX === undefined) return false;
    return Math.hypot(x - this.helpX, y - this.helpY) < 32;
  }

  // True when a point is on the Daily Swamp pill.
  onDaily(x, y) {
    const b = this.dailyBox;
    return !!b && x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8;
  }

  // The pill of the way a run starts that a point is on: 'with' for the guided
  // first run, 'skip' for straight into the hunting, or null between them.
  onLesson(x, y) {
    if (!this.lessonBoxes) return null;
    const on = this.lessonBoxes.find(
      (b) => x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6
    );
    return on ? on.key : null;
  }

  // Choosing how a run starts. The choice is kept on the device, so the next run
  // and every run after it start the same way until it is changed here again.
  setLessons(on) {
    if (this.lessonsOn === on) return;
    this.lessonsOn = on;
    sfx.tap();
    setTutorial(on);
    this.drawLessons();
  }

  // The two pills of how a run starts: the chosen one gold with its words dark
  // on it, the other in the swamp's greens, so the choice reads at a glance.
  drawLessons() {
    const g = this.lessonGfx;
    g.clear();
    if (!this.lessonBoxes) return;
    for (const b of this.lessonBoxes) {
      const on = b.key === 'with' ? this.lessonsOn : !this.lessonsOn;
      g.fillStyle(on ? GOLD : 0x14382c, on ? 1 : 0.9);
      g.fillRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
      g.lineStyle(2, on ? 0xfff0b0 : 0x9fe3a0, on ? 0.55 : 0.35);
      g.strokeRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
    }
    this.lessonWith.setColor(this.lessonsOn ? '#12241b' : '#eef8e8');
    this.lessonSkip.setColor(this.lessonsOn ? '#eef8e8' : '#12241b');
  }

  // The skin under a point, or -1 when the point falls between the swatches.
  // The slop around each swatch is generous, since a swatch is small and a thumb
  // is not.
  swatchAt(x, y) {
    if (!this.swatchXs) return -1;
    return this.swatchXs.findIndex((sx) => Math.hypot(x - sx, y - this.swatchY) < this.swatchR + 12);
  }

  // The column, from the top: the frog on its pad, the name, what the run is
  // for, the best run, the frog's skins, the way in, and the controls at the
  // foot. A tall phone keeps that one column. A short portrait phone shrinks
  // the frog before the words. A short landscape phone splits the column in
  // two, so the words stay large enough to read and the buttons stay tappable.
  layout({ width: w, height: h }) {
    fitCamera(this.cameras.main, w, h);
    this.w = w;
    this.h = h;
    this.drawBackdrop();
    const parts = [
      ['hero', 190, 6],
      ['kicker', 16, 2],
      ['title', 48, 4],
      ['motto', 16, 6],
      ['tag', 42, 8],
      ['best', 40, 14],
      ['colour', 82, 12],
      ['start', 56, 10],
      ['daily', 62, 8],
      ['lesson', 30, 10],
      ['records', 40, 8],
      ['hint', 52, 4],
      ['legal', 22, 0]
    ];
    const pad = 18;
    const avail = h - pad * 2;
    const need = parts.reduce((n, p) => n + p[1] + p[2], 0);
    const ratio = avail / need;
    if (w > h && ratio < 0.84) this.layoutWide(w, h);
    else if (ratio < 0.86) this.layoutCompact(w, h, parts, avail);
    else this.placeColumn(w, h, parts, Phaser.Math.Clamp(ratio, 0.44, 1.12), pad, avail);
  }

  // A short portrait phone. The words and the buttons keep a readable size and
  // the frog gives up the room; if even that does not fit, everything scales
  // down together so nothing overlaps.
  layoutCompact(w, h, parts, avail) {
    const pad = 12;
    const room = h - pad * 2;
    const rest = parts.reduce((n, p) => n + p[2] + (p[0] === 'hero' ? 0 : p[1]), 0);
    let textK = 0.82;
    let heroH = room - rest * textK;
    if (heroH > 190) {
      textK = Math.min(1.12, room / (190 + rest));
      heroH = 190 * textK;
    } else if (heroH < 72) {
      heroH = 72;
      textK = Math.max(0.45, (room - heroH) / rest);
    }
    const fitted = parts.map((p) => (p[0] === 'hero' ? ['hero', heroH / textK, p[2]] : p));
    this.placeColumn(w, h, fitted, textK, pad, room);
  }

  // A phone on its side. The name and the frog take the left half, the ways in
  // take the right, and the hint sits on one line across the bottom.
  layoutWide(w, h) {
    const pad = 12;
    const helpR = 18;
    this.helpX = w - pad - helpR;
    this.helpY = pad + helpR;
    this.helpIcon.setPosition(this.helpX, this.helpY).setDisplaySize(helpR * 0.86, helpR * 0.86);
    this.drawHelp();

    const gutter = 16;
    const colW = (w - pad * 2 - gutter) / 2;
    const leftCx = pad + colW / 2;
    const rightCx = pad + colW + gutter + colW / 2;
    const showHint = h >= 370;
    const foot = showHint ? 74 : 34;
    this.hint.setVisible(showHint);
    const left = this.pack(
      [
        ['hero', 150, 4, 64],
        ['kicker', 15, 2, 12],
        ['title', 40, 2, 22],
        ['motto', 14, 2, 12],
        ['tag', 32, 0, 22]
      ],
      h - pad - foot
    );
    const rightTop = this.helpY + helpR + 4;
    const right = this.pack(
      [
        ['best', 34, 6, 28],
        ['colour', 70, 6, 54],
        ['start', 46, 6, 34],
        ['daily', 48, 6, 36],
        ['lesson', 30, 6, 28],
        ['records', 34, 0, 28]
      ],
      h - rightTop - foot
    );
    const ly = (key) => pad + left.slots[key].top;
    const lm = (key) => pad + left.slots[key].mid;
    const lh = (key) => left.slots[key].h;
    const ry = (key) => rightTop + right.slots[key].top;
    const rm = (key) => rightTop + right.slots[key].mid;
    const rh = (key) => right.slots[key].h;
    const lk = left.k;
    const rk = right.k;

    this.frogY = lm('hero');
    this.frog.setPosition(leftCx, lm('hero')).setScale((lh('hero') * 0.9) / 88);
    this.haloBox = { x: leftCx, y: lm('hero') - 2, r: lh('hero') * 0.42 };
    this.padBox = { x: leftCx, y: lm('hero') + lh('hero') * 0.28, w: lh('hero') * 0.78, h: lh('hero') * 0.18 };
    this.drawHero();

    const fitLine = (text, size, width) => {
      text.setFontSize(`${size}px`);
      if (text.width > width) text.setFontSize(`${Math.max(10, Math.floor((size * width) / text.width))}px`);
    };
    this.kicker.setPosition(leftCx, lm('kicker')).setFontSize(`${Math.max(10, Math.round(12 * lk))}px`).setLetterSpacing(1);
    fitLine(this.title.setPosition(leftCx, lm('title')), Math.max(16, Math.round(34 * lk)), colW - 8);
    this.motto.setPosition(leftCx, lm('motto')).setFontSize(`${Math.max(10, Math.round(12 * lk))}px`).setLetterSpacing(1);
    this.tag
      .setPosition(leftCx, lm('tag'))
      .setFontSize(`${Math.max(11, Math.round(13 * lk))}px`)
      .setWordWrapWidth(colW - 8);

    this.best.setFontSize(`${Math.max(12, Math.round(15 * rk))}px`);
    const badge = Math.max(14, 16 * rk);
    const bestW = Math.min(colW - 8, Math.max(this.best.width + badge + 28, 120));
    this.bestBox = { x: rightCx - bestW / 2, y: ry('best'), w: bestW, h: rh('best') };
    const bestGroup = badge + 8 + this.best.width;
    const bestX = rightCx - bestGroup / 2;
    this.bestBadge.setPosition(bestX + badge / 2, rm('best')).setDisplaySize(badge, badge);
    this.best.setPosition(bestX + badge + 8, rm('best')).setOrigin(0, 0.5);
    this.drawBest();

    this.colourLabel
      .setPosition(rightCx, ry('colour') + 2)
      .setFontSize(`${Math.max(10, Math.round(11 * rk))}px`)
      .setLetterSpacing(1);
    this.swatchR = Math.max(10, Math.min(14, (colW - 24) / SKINS.length / 2));
    this.swatchY = ry('colour') + rh('colour') * 0.48;
    const step = Math.min(this.swatchR * 2.6, (colW - 12) / SKINS.length);
    this.swatchXs = SKINS.map((_, i) => rightCx + (i - (SKINS.length - 1) / 2) * step);
    this.skinLabel
      .setPosition(rightCx, ry('colour') + rh('colour') - 8)
      .setFontSize(`${Math.max(10, Math.round(11 * rk))}px`)
      .setLetterSpacing(1);
    this.drawSwatches();

    const startH = rh('start');
    const startW = Math.min(colW - 8, 280);
    this.startBox = { x: rightCx - startW / 2, y: ry('start'), w: startW, h: startH };
    fitLine(this.start, Math.max(13, Math.round(16 * rk)), startW - 48);
    const playIcon = Math.min(startH * 0.42, 22);
    const startGroup = playIcon + 8 + this.start.width;
    const startX = rightCx - startGroup / 2;
    this.startIcon.setPosition(startX + playIcon / 2, rm('start')).setDisplaySize(playIcon, playIcon);
    this.start.setPosition(startX + playIcon + 8, rm('start')).setOrigin(0, 0.5);

    const dayH = rh('daily');
    const dayW = Math.min(colW - 8, 260);
    this.dailyBox = { x: rightCx - dayW / 2, y: ry('daily'), w: dayW, h: dayH };
    fitLine(this.dailyName, Math.max(12, Math.round(13 * rk)), dayW - 40);
    const iconSize = Math.min(dayH * 0.32, 18);
    const groupW = iconSize + 6 + this.dailyName.width;
    const groupX = rightCx - groupW / 2;
    this.dailyIcon.setPosition(groupX + iconSize / 2, rm('daily') - 6).setDisplaySize(iconSize, iconSize);
    this.dailyName.setPosition(groupX + iconSize + 6, rm('daily') - 6).setOrigin(0, 0.5);
    this.dailyBest.setPosition(rightCx, rm('daily') + 10).setOrigin(0.5).setFontSize(`${Math.max(10, Math.round(11 * rk))}px`);

    const lessonH = rh('lesson');
    const lessonGap = 8;
    const lessonW = Math.min(140, (colW - 8 - lessonGap) / 2);
    const lessonX = rightCx - lessonW - lessonGap / 2;
    this.lessonBoxes = [
      { key: 'with', x: lessonX, y: ry('lesson'), w: lessonW, h: lessonH },
      { key: 'skip', x: lessonX + lessonW + lessonGap, y: ry('lesson'), w: lessonW, h: lessonH }
    ];
    let lessonPx = Math.max(11, Math.round(12 * rk));
    this.lessonWith.setPosition(lessonX + lessonW / 2, rm('lesson')).setFontSize(`${lessonPx}px`);
    if (this.lessonWith.width > lessonW - 10) {
      lessonPx = Math.max(9, Math.floor((lessonPx * (lessonW - 10)) / this.lessonWith.width));
    }
    const lessonSize = `${lessonPx}px`;
    this.lessonWith.setFontSize(lessonSize);
    this.lessonSkip.setPosition(lessonX + lessonW + lessonGap + lessonW / 2, rm('lesson')).setFontSize(lessonSize);
    this.drawLessons();

    const recH = rh('records');
    const recW = Math.min(colW - 8, 200);
    this.recordsBox = { x: rightCx - recW / 2, y: ry('records'), w: recW, h: recH };
    fitLine(this.records, Math.max(12, Math.round(13 * rk)), recW - 40);
    const trophy = Math.min(recH * 0.42, 16);
    const recGroup = trophy + 8 + this.records.width;
    const recX = rightCx - recGroup / 2;
    this.recordsIcon.setPosition(recX + trophy / 2, rm('records')).setDisplaySize(trophy, trophy);
    this.records.setPosition(recX + trophy + 8, rm('records')).setOrigin(0, 0.5);

    if (showHint) {
      this.hint
        .setPosition(w / 2, h - pad - 30)
        .setFontSize('11px')
        .setWordWrapWidth(w - pad * 2);
    }
    const linkSize = '12px';
    this.aboutLink.setFontSize(linkSize);
    this.privacyLink.setFontSize(linkSize);
    const linkGap = 22;
    const linkW = this.aboutLink.width + linkGap + this.privacyLink.width;
    const linkX = w / 2 - linkW / 2;
    const legalY = h - pad - 6;
    this.aboutLink.setPosition(linkX + this.aboutLink.width / 2, legalY);
    this.privacyLink.setPosition(linkX + this.aboutLink.width + linkGap + this.privacyLink.width / 2, legalY);
    this.ruleY = { top: ly('kicker') - 8, bottom: h - foot - 4 };
    this.drawRules();
    this.drawButtons();
  }

  // Scale a list of [key, ideal, gap, min] into the room, never past a little
  // over full size, and never so small that the pieces overlap.
  pack(parts, avail) {
    const ideal = parts.reduce((n, p) => n + p[1] + p[2], 0);
    const minSum = parts.reduce((n, p) => n + p[3] + Math.min(p[2], 3), 0);
    let k = Math.min(1.05, avail / ideal);
    const useMin = ideal * k < minSum;
    const slots = {};
    let y = 0;
    if (useMin) {
      const m = Math.min(1, avail / minSum);
      for (const [key, , gap, minH] of parts) {
        const hgt = minH * m;
        const g = Math.min(gap, 3) * m;
        slots[key] = { top: y, mid: y + hgt / 2, h: hgt };
        y += hgt + g;
      }
      return { slots, k: 0.72 * m };
    }
    for (const [key, hgt, gap] of parts) {
      const H = hgt * k;
      const G = gap * k;
      slots[key] = { top: y, mid: y + H / 2, h: H };
      y += H + G;
    }
    return { slots, k };
  }

  placeColumn(w, h, parts, k, pad, avail) {
    this.hint.setVisible(true);
    const need = parts.reduce((n, p) => n + p[1] + p[2], 0);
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
      .setFontSize(`${Math.round(13 * k)}px`)
      .setLetterSpacing(Math.max(1, 2.5 * k));
    this.title.setPosition(w / 2, slot.title.mid).setFontSize(`${Math.round(46 * k)}px`);
    // The name is the longest line of the column, so it is measured against the
    // panel and shrunk to fit whatever width it is given, never reaching an edge.
    const titleSize = Math.round(46 * k);
    if (this.title.width > w - 32) {
      this.title.setFontSize(`${Math.floor((titleSize * (w - 32)) / this.title.width)}px`);
    }
    this.motto
      .setPosition(w / 2, slot.motto.mid)
      .setFontSize(`${Math.round(13 * k)}px`)
      .setLetterSpacing(Math.max(1, 2.5 * k));
    this.tag
      .setPosition(w / 2, slot.tag.mid)
      .setFontSize(`${Math.round(14.5 * k)}px`)
      .setWordWrapWidth(Math.min(w - 56, 340));

    // The best run's card: its rank badge and its words stood centred together
    // inside it, so the card reads evenly however long the number is.
    this.best.setFontSize(`${Math.round(17 * k)}px`);
    const badge = 18 * k;
    const bestW = Math.min(w - 56, Math.max(this.best.width + badge + 62 * k, 200));
    const bestH = slot.best.h;
    this.bestBox = { x: w / 2 - bestW / 2, y: slot.best.top, w: bestW, h: bestH };
    const bestGroup = badge + 10 * k + this.best.width;
    const bestX = w / 2 - bestGroup / 2;
    this.bestBadge.setPosition(bestX + badge / 2, slot.best.mid).setDisplaySize(badge, badge);
    this.best.setPosition(bestX + badge + 10 * k, slot.best.mid).setOrigin(0, 0.5);
    this.drawBest();

    // The frog's skins, the row of them, and the skin that is worn.
    this.colourLabel
      .setPosition(w / 2, slot.colour.top + 10 * k)
      .setFontSize(`${Math.round(12 * k)}px`)
      .setLetterSpacing(Math.max(1, 2 * k));
    this.swatchR = 14 * k;
    this.swatchY = slot.colour.top + 40 * k;
    const step = Math.min(52 * k, (w - 46) / SKINS.length);
    this.swatchXs = SKINS.map((_, i) => w / 2 + (i - (SKINS.length - 1) / 2) * step);
    this.skinLabel
      .setPosition(w / 2, slot.colour.top + 70 * k)
      .setFontSize(`${Math.round(12 * k)}px`)
      .setLetterSpacing(Math.max(1, 1.5 * k));
    this.drawSwatches();

    // The gold pill into the swamp: its symbol and its words centred together,
    // with a glow behind it, and the day's swamp and the records under it.
    const startH = slot.start.h;
    const startW = Math.min(w - 56, 288 * k);
    this.startBox = { x: w / 2 - startW / 2, y: slot.start.top, w: startW, h: startH };
    this.start.setFontSize(`${Math.round(18 * k)}px`);
    const playIcon = startH * 0.36;
    const startGroup = playIcon + 12 * k + this.start.width;
    const startX = w / 2 - startGroup / 2;
    this.startIcon
      .setPosition(startX + playIcon / 2, slot.start.mid)
      .setDisplaySize(playIcon, playIcon);
    this.start.setPosition(startX + playIcon + 12 * k, slot.start.mid).setOrigin(0, 0.5);
    // The Daily Swamp pill under the gold one: its name, and today's best under
    // it, so the day's run is one tap from the title. Its icon and its name sit
    // on one line, with the best centred under them both.
    const dayH = slot.daily.h;
    const dayW = Math.min(w - 56, 264 * k);
    this.dailyBox = { x: w / 2 - dayW / 2, y: slot.daily.top, w: dayW, h: dayH };
    this.dailyName.setFontSize(`${Math.round(14 * k)}px`);
    const iconSize = dayH * 0.3;
    const groupW = iconSize + 8 * k + this.dailyName.width;
    const groupX = w / 2 - groupW / 2;
    this.dailyIcon
      .setPosition(groupX + iconSize / 2, slot.daily.mid - 6 * k)
      .setDisplaySize(iconSize, iconSize);
    this.dailyName.setPosition(groupX + iconSize + 8 * k, slot.daily.mid - 6 * k).setOrigin(0, 0.5);
    this.dailyBest
      .setPosition(w / 2, slot.daily.mid + 13 * k)
      .setOrigin(0.5)
      .setFontSize(`${Math.round(11.5 * k)}px`);
    // The two ways a run can start, side by side under the day's swamp: taught
    // as a new player is taught, or straight into the hunting. Each pill is sized
    // to half the width that is left, so neither ever reaches an edge on a narrow
    // screen, and they never touch.
    const lessonH = slot.lesson.h;
    const lessonGap = 10 * k;
    const lessonW = Math.min(150 * k, (w - 46 - lessonGap) / 2);
    const lessonX = w / 2 - lessonW - lessonGap / 2;
    this.lessonBoxes = [
      { key: 'with', x: lessonX, y: slot.lesson.top, w: lessonW, h: lessonH },
      { key: 'skip', x: lessonX + lessonW + lessonGap, y: slot.lesson.top, w: lessonW, h: lessonH }
    ];
    const lessonSize = `${Math.round(12 * k)}px`;
    this.lessonWith.setPosition(lessonX + lessonW / 2, slot.lesson.mid).setFontSize(lessonSize);
    this.lessonSkip
      .setPosition(lessonX + lessonW + lessonGap + lessonW / 2, slot.lesson.mid)
      .setFontSize(lessonSize);
    this.drawLessons();
    const recH = slot.records.h;
    const recW = Math.min(w - 56, 220 * k);
    this.recordsBox = { x: w / 2 - recW / 2, y: slot.records.top, w: recW, h: recH };
    this.records.setFontSize(`${Math.round(14 * k)}px`);
    const trophy = recH * 0.42;
    const recGroup = trophy + 10 * k + this.records.width;
    const recX = w / 2 - recGroup / 2;
    this.recordsIcon.setPosition(recX + trophy / 2, slot.records.mid).setDisplaySize(trophy, trophy);
    this.records.setPosition(recX + trophy + 10 * k, slot.records.mid).setOrigin(0, 0.5);
    // The two hairlines: one in the gap under the tagline, which closes the
    // name's lockup, and one in the gap above the controls at the foot.
    this.ruleY = {
      top: slot.best.top - 5 * k,
      bottom: slot.hint.top - 5 * k
    };
    this.drawRules();
    this.drawButtons();

    // The how-to-play button sits in the corner, clear of the column.
    const helpR = 22;
    this.helpX = w - pad - helpR;
    this.helpY = pad + helpR;
    this.helpIcon.setPosition(this.helpX, this.helpY).setDisplaySize(helpR * 0.9, helpR * 0.9);
    this.drawHelp();

    this.hint
      .setPosition(w / 2, slot.hint.mid)
      .setFontSize(`${Math.round(12.5 * k)}px`)
      .setWordWrapWidth(Math.min(w - 56, 340));
    const linkSize = `${Math.round(13 * k)}px`;
    this.aboutLink.setFontSize(linkSize);
    this.privacyLink.setFontSize(linkSize);
    const linkGap = 28 * k;
    const linkW = this.aboutLink.width + linkGap + this.privacyLink.width;
    const linkX = w / 2 - linkW / 2;
    this.aboutLink.setPosition(linkX + this.aboutLink.width / 2, slot.legal.mid);
    this.privacyLink.setPosition(
      linkX + this.aboutLink.width + linkGap + this.privacyLink.width / 2,
      slot.legal.mid
    );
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

  // A round swatch for each skin: its colour and a mark of its pattern, ringed
  // in gold when the frog wears it, and greyed under a lock until its rank has
  // been reached. Under the row, the picker says the skin's name or the rank a
  // locked one is waiting for.
  drawSwatches() {
    if (!this.swatchXs) return;
    const worn = SKINS[this.picked] || SKINS[0];
    const g = this.swatchGfx;
    const r = this.swatchR || 13;
    g.clear();
    SKINS.forEach((skin, i) => {
      const x = this.swatchXs[i];
      const y = this.swatchY;
      const earned = skin.rank <= this.bestRank;
      const on = skin === worn;
      g.fillStyle(0x0e241a, 0.9);
      g.fillCircle(x, y, r + 1.5);
      g.fillStyle(earned ? skin.pal.body : 0x33443a, 1);
      g.fillCircle(x, y, r);
      if (earned) {
        // The pattern the skin wears, as a small mark of its own.
        g.fillStyle(skin.pal.light, 0.85);
        g.fillCircle(x - r * 0.3, y - r * 0.32, r * 0.22);
        g.fillCircle(x + r * 0.34, y + r * 0.26, r * 0.17);
        g.fillStyle(skin.pal.dark, 0.5);
        g.fillCircle(x - r * 0.22, y + r * 0.44, r * 0.16);
      }
      g.lineStyle(on ? 3 : 1.5, on ? GOLD : 0x9fe3a0, on ? 0.95 : earned ? 0.4 : 0.16);
      g.strokeCircle(x, y, on ? r + 4 : r + 1.5);
    });
    // A lock over every skin that has not been earned, with the rank it waits
    // for said under the row.
    this.locks.forEach((lock, i) => {
      lock.setVisible(SKINS[i].rank > this.bestRank).setPosition(this.swatchXs[i], this.swatchY);
    });
    this.skinLabel
      .setText(
        worn.rank <= this.bestRank ? worn.name.toUpperCase() : `${rankName(worn.rank).toUpperCase()} NEEDED`
      )
      .setColor(worn.rank <= this.bestRank ? '#f2c230' : '#a8c8a4');
  }

  // The hairlines of the screen: a gold tick either side of the line above the
  // name, which sets the name as a lockup; one under the tagline that closes it,
  // and one above the controls at the foot that opens them. They are faint, so they
  // part the screen without ruling over the words.
  drawRules() {
    const g = this.ruleGfx;
    g.clear();
    if (!this.ruleY) return;
    const r = this.ruleY;
    const half = Math.min(130, this.w * 0.33);
    g.fillStyle(GOLD, 0.24);
    g.fillRect(this.w / 2 - half, r.top, half * 2, 1);
    g.fillStyle(0x9fe3a0, 0.16);
    g.fillRect(this.w / 2 - half, r.bottom, half * 2, 1);
    // A small gold tick either side of the kicker, so that line reads as part of
    // the name above it rather than as a stray word.
    if (this.kicker && this.kicker.y) {
      const gap = this.kicker.width / 2 + 12;
      const tick = Math.max(8, Math.min(16, this.w * 0.04));
      g.fillStyle(GOLD, 0.45);
      g.fillRect(this.w / 2 - gap - tick, this.kicker.y - 0.75, tick, 1.5);
      g.fillRect(this.w / 2 + gap, this.kicker.y - 0.75, tick, 1.5);
    }
  }

  // The gold pill into the swamp, the Daily Swamp pill under it, and the
  // records pill under that.
  drawButtons() {
    const s = this.startBox;
    const d = this.dailyBox;
    const r = this.recordsBox;
    // The glow behind the gold pill, wider than it and fading out, so the way in
    // is lit without the pill's words ever losing their dark green.
    const sg = this.startGlow;
    sg.clear();
    if (s) {
      sg.fillStyle(GOLD, 0.14);
      sg.fillRoundedRect(s.x - 10, s.y - 10, s.w + 20, s.h + 20, (s.h + 20) / 2);
      sg.lineStyle(2, GOLD, 0.3);
      sg.strokeRoundedRect(s.x - 5, s.y - 5, s.w + 10, s.h + 10, (s.h + 10) / 2);
    }
    const g = this.buttonGfx;
    g.clear();
    if (!s || !r) return;
    g.fillStyle(0x06120c, 0.5);
    g.fillRoundedRect(s.x, s.y + 4, s.w, s.h, s.h / 2);
    g.fillStyle(GOLD, 1);
    g.fillRoundedRect(s.x, s.y, s.w, s.h, s.h / 2);
    g.lineStyle(2, 0xfff0b0, 0.5);
    g.strokeRoundedRect(s.x, s.y, s.w, s.h, s.h / 2);
    // The day's swamp, in the swamp's greens with its corners cut square, so it
    // reads as a second way in rather than another gold start.
    if (d) {
      g.fillStyle(0x1d4a38, 0.95);
      g.fillRoundedRect(d.x, d.y, d.w, d.h, 14);
      g.lineStyle(2, 0x9fe3a0, 0.5);
      g.strokeRoundedRect(d.x, d.y, d.w, d.h, 14);
    }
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
