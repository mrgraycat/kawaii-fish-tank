// How to play: what the run is for, how it levels, the controls, and what lives
// in the swamp, a page at a time so that every word of it reads at an easy size.
import { sfx } from '../sound.js';

const FONT = '-apple-system, system-ui, sans-serif';
const GOLD = 0xf2c230;

// One page each: the run, the levels and the boss frog, the controls, and the
// swamp's creatures. The body is a few short paragraphs, wrapped to the card.
const PAGES = [
  {
    title: 'The swamp',
    body:
      'You are a frog in a dark swamp. Lash the bugs with your tongue to score ' +
      'points and to heal.\n\n' +
      'Bugs heal a little, predators bite, and the gems felled creatures leave ' +
      'behind buy tongue upgrades at this pause screen.\n\n' +
      'Hunt down the boss frog to raise the level of the run. Frogs caught by a ' +
      'predator spend a life: three lives, and the run is over when they are gone.'
  },
  {
    title: 'Levels and the boss frog',
    body:
      'Taking out the boss frog raises the level. It comes back ten seconds later, ' +
      'far across the swamp, bigger than the one you felled and in another ' +
      'colour, so take the time to scavenge and to heal.\n\n' +
      'Each level brings more predators and more food, and you grow bigger with ' +
      'more health of your own.\n\n' +
      'From level 5 it walks out of the water onto the land after you. From level ' +
      '10 it lashes a tongue of its own, which does less than its bite. At level ' +
      '100 it stops roaming and hunts you down across the whole swamp.'
  },
  {
    title: 'The controls',
    body:
      'Touch: drag the pad on the left to move. Tap the crosshair to lash your ' +
      'tongue, or hold it to wind a longer lash. The up chevrons hop, the down ' +
      'chevrons dive.\n\n' +
      'Keys: the arrows or WASD to move, Space to lash (held, to wind a longer ' +
      'one), Shift hops, hold C to dive.\n\n' +
      'Dive under the water to hide from everything, but watch the breath meter: ' +
      'when it runs out you start to lose health.\n\n' +
      'P or Esc pauses the run, and M turns the sound on and off.'
  },
  {
    title: 'The creatures',
    body:
      'Fly: slow, easy food that heals a little.\n' +
      'Dragonfly: quick, worth more. Firefly: worth more again at night.\n' +
      'Beetle: rare, and heals a lot.\n\n' +
      'Leech: a slow bite in the deep water.\n' +
      'Snake: fast on the land, and bites hard.\n' +
      'Crocodile: huge, and it bites hard, but it ignores you until you are ' +
      'close. Felling one leaves gems.\n' +
      'Snapping turtle: slow on the mud, and bites if you touch it.\n' +
      'Heron: stands still, and only flies at you if you come right up to it.\n' +
      'Duck: taking one of her ducklings is worth a gem, but it rouses her.\n' +
      'Rival frog: eats the bugs before you and keeps out of your way.\n' +
      'Boss frog: the giant bullfrog, many tongue hits to take it out.'
  }
];

export class InstructionsScene extends Phaser.Scene {
  constructor() {
    super('Instructions');
  }

  // Opened from the pause card or from the title screen, and back to whichever
  // of them asked for it.
  init(data) {
    this.from = (data && data.from) || 'Hud';
  }

  create() {
    this.page = 0;
    this.cameras.main.setBackgroundColor('#0e1d15');

    // The card behind the words, and the words themselves.
    this.cardGfx = this.add.graphics().setDepth(-1);
    this.title = this.add
      .text(0, 0, 'How to play', { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: '#d9f5c5' })
      .setOrigin(0.5);
    this.heading = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '19px', fontStyle: '700', color: '#f2c230' })
      .setOrigin(0.5);
    this.body = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '15px', color: '#c8e4c0', lineSpacing: 5 })
      .setOrigin(0, 0);

    // The page dots between the arrows at the foot of the card.
    this.dots = this.add.graphics();
    this.leftIcon = this.add.image(0, 0, 'icon-chevron-left').setTint(0xd9f5c5);
    this.rightIcon = this.add.image(0, 0, 'icon-chevron-right').setTint(0xd9f5c5);
    this.arrowsGfx = this.add.graphics();
    // The round close button at the top right.
    this.closeGfx = this.add.graphics();
    this.closeIcon = this.add.image(0, 0, 'icon-x').setDisplaySize(20, 20).setTint(0xeef8e8);

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);

    this.input.on('pointerdown', this.onTap, this);
    const kb = this.input.keyboard;
    kb.on('keydown-LEFT', () => this.turn(-1), this);
    kb.on('keydown-RIGHT', () => this.turn(1), this);
    kb.on('keydown-ESC', this.close, this);
    kb.on('keydown-ENTER', this.close, this);
    kb.on('keydown-SPACE', this.close, this);
  }

  layout({ width: w, height: h }) {
    this.cameras.resize(w, h);
    this.w = w;
    this.h = h;
    this.closeX = w - 40;
    this.closeY = 44;
    // The card takes the middle of the panel within the side margins, and its
    // words are measured from the top of it, inside its edge. The creatures
    // page wraps past a fixed card on a phone, so the card grows to the longest
    // page, and the type only shrinks when the screen itself is too short to
    // hold it above the page arrows.
    const cw = Math.min(w - 32, 380);
    const cx = w / 2;
    const maxCh = h - 108;
    let fontPx = Math.round(15 * Math.min(1, cw / 360));
    let textH = 0;
    const measure = () => {
      this.body.setFontSize(`${fontPx}px`).setWordWrapWidth(cw - 44);
      textH = 0;
      for (const page of PAGES) {
        this.body.setText(page.body);
        textH = Math.max(textH, this.body.height);
      }
    };
    measure();
    const chrome = 148;
    while (textH + chrome > maxCh && fontPx > 12) {
      fontPx -= 1;
      measure();
    }
    const ch = Math.min(maxCh, Math.max(textH + chrome, 420));
    const top = Math.max(76, (h - ch) / 2);
    this.cardBox = { x: cx - cw / 2, y: top, w: cw, h: ch };
    this.title.setPosition(cx, 40);
    this.heading.setPosition(cx, top + 34);
    this.body.setPosition(this.cardBox.x + 22, top + 62).setFontSize(`${fontPx}px`);
    // The arrows either side of the page dots, above the foot of the card.
    const r = 22;
    const y = top + ch - 32;
    this.turnButtons = [
      { key: 'left', x: cx - 56, y, r },
      { key: 'right', x: cx + 56, y, r }
    ];
    const size = 22;
    this.leftIcon.setPosition(cx - 56, y).setDisplaySize(size, size);
    this.rightIcon.setPosition(cx + 56, y).setDisplaySize(size, size);

    this.drawCard();
    this.showPage();
  }

  // The card: a dark green panel, ringed in green, with a gold rule under the
  // heading and a round page dot for each page.
  drawCard() {
    const g = this.cardGfx;
    const b = this.cardBox;
    const cx = this.w / 2;
    g.clear();
    g.fillStyle(0x04100a, 0.45);
    g.fillRoundedRect(b.x - 4, b.y + 6, b.w + 8, b.h + 4, 26);
    g.fillStyle(0x102a20, 0.97);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, 22);
    g.lineStyle(2, 0x9fe3a0, 0.45);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, 22);
    g.lineStyle(2, GOLD, 0.32);
    g.lineBetween(b.x + 24, b.y + 54, b.x + b.w - 24, b.y + 54);
    // The arrows: a small round button for each that a page can be turned with.
    const ag = this.arrowsGfx;
    ag.clear();
    for (const btn of this.turnButtons) {
      ag.fillStyle(0x14382c, 0.92);
      ag.fillCircle(btn.x, btn.y, btn.r);
      ag.lineStyle(1.5, 0x9fe3a0, 0.35);
      ag.strokeCircle(btn.x, btn.y, btn.r);
    }
    this.leftIcon.setAlpha(this.page > 0 ? 1 : 0.25);
    this.rightIcon.setAlpha(this.page < PAGES.length - 1 ? 1 : 0.25);
    // A dot for each page, the one being read lit in gold.
    const dg = this.dots;
    const step = 18;
    const x0 = cx - ((PAGES.length - 1) * step) / 2;
    dg.clear();
    for (let i = 0; i < PAGES.length; i++) {
      const on = i === this.page;
      dg.fillStyle(on ? GOLD : 0x9fe3a0, on ? 1 : 0.3);
      dg.fillCircle(x0 + i * step, this.turnButtons[0].y, on ? 5 : 3.5);
    }
    // The round close button, top right.
    this.closeGfx.clear();
    this.closeGfx.fillStyle(0x1d3b33, 0.95);
    this.closeGfx.fillCircle(this.closeX, this.closeY, 22);
    this.closeGfx.lineStyle(2, 0x9fe3a0, 0.55);
    this.closeGfx.strokeCircle(this.closeX, this.closeY, 22);
    this.closeIcon.setPosition(this.closeX, this.closeY);
  }

  showPage() {
    const p = PAGES[this.page];
    this.heading.setText(p.title.toUpperCase());
    this.body.setText(p.body);
    this.drawCard();
  }

  turn(step) {
    const next = Phaser.Math.Clamp(this.page + step, 0, PAGES.length - 1);
    if (next === this.page) return;
    this.page = next;
    sfx.tap();
    this.showPage();
  }

  onTap(p) {
    if (Math.hypot(p.x - this.closeX, p.y - this.closeY) < 32) {
      this.close();
      return;
    }
    const hit = this.turnButtons.find((b) => Math.hypot(p.x - b.x, p.y - b.y) < b.r + 8);
    if (hit) this.turn(hit.key === 'left' ? -1 : 1);
  }

  // Back to wherever they were opened from: the pause card, with the swamp still
  // paused where it was left, or the title screen.
  close() {
    sfx.tap();
    this.scene.start(this.from === 'Title' ? 'Title' : 'Hud');
  }
}
