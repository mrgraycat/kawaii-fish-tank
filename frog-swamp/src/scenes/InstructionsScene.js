// How to play: what the run is for, how it levels, the controls, and what lives
// in the swamp, a page at a time so that every word of it reads at an easy size.
import { sfx } from '../sound.js';
import { replayTutorial } from '../tutorial.js';
import { fitCamera } from '../sharp.js';

const FONT = '-apple-system, system-ui, sans-serif';
const GOLD = 0xf2c230;

// One page each: the run, the levels and the boss frog, the controls, moving and
// hiding, the food and the predators. The words are kept short enough to fit the
// card at an easy size on a phone, and the layout shrinks them further if a page
// ever needs it, so no page runs into the arrows at the foot.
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
      'Each level brings more predators and more food. Every bullfrog you take ' +
      'out grows you: bigger, with more health, and a lash that bites harder. ' +
      'Bugs only heal you, so it is the boss frog that makes you stronger.\n\n' +
      'From level 5 it walks out of the water onto the land after you. From level ' +
      '10 it lashes a tongue of its own. At level 100 it hunts you down.'
  },
  {
    title: 'The controls',
    body:
      'Touch: drag the pad on the left to move. Tap the crosshair to lash your ' +
      'tongue, or hold it to wind a longer lash. Tap the up chevrons to hop, or ' +
      'hold them to wind a longer, faster hop. The down chevrons dive.\n\n' +
      'Keys: the arrows or WASD to move, Space to lash (held, to wind a longer ' +
      'one), Shift hops (held, to wind a longer one), hold C to dive.\n\n' +
      'P or Esc pauses the run, and M turns the sound on and off. The pause card ' +
      'has a restart and a way home to the start screen, where the frog\'s skin ' +
      'is picked.'
  },
  {
    title: 'Moving and hiding',
    body:
      'The ground sets your pace: the moss is quick, the mud a little slower, the ' +
      'shallows slow and the deep water slower still.\n\n' +
      'A wound hop leaps further and stays in the air longer, so it crosses a ' +
      'channel, and nothing can bite you while you are over it.\n\n' +
      'Dive under the water to hide from everything, but watch the breath meter: ' +
      'when it runs out you start to lose health. A bush hides you as well.'
  },
  {
    title: 'The food',
    body:
      'Fly: slow, easy food that heals a little.\n' +
      'Dragonfly: quick, worth more.\n' +
      'Firefly: worth more again at night.\n' +
      'Beetle: rare, and it heals a lot.\n' +
      'Mosquito: a cloud of them over the water, a point or two each, and a tiny ' +
      'bite of health.\n\n' +
      'Eating quickly chains them: every creature taken within four seconds of ' +
      'the last is worth more, up to five times.'
  },
  {
    title: 'The predators',
    body:
      'Leech: a slow bite in the deep water.\n' +
      'Snake: fast on the land, and it bites hard.\n' +
      'Crocodile: huge, and it bites hard, but it ignores you until you are ' +
      'close. Felling one leaves gems.\n' +
      'Snapping turtle: slow on the mud, and slower still in the water, and it ' +
      'bites if you touch it.\n' +
      'Heron: stands still, and only flies at you if you come right up to it.\n' +
      'Duck: taking a duckling is worth a gem, but it rouses her.\n' +
      'Rival frog: eats the bugs before you, and keeps out of your way.\n' +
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

    // The page dots between the arrows at the foot of the card. The arrows' own
    // circles are drawn first and their symbols over them, so a chevron is never
    // hidden behind the dark of the button it sits on.
    this.dots = this.add.graphics();
    this.arrowsGfx = this.add.graphics().setDepth(1);
    this.leftIcon = this.add.image(0, 0, 'icon-chevron-left').setDepth(2).setTint(0xd9f5c5);
    this.rightIcon = this.add.image(0, 0, 'icon-chevron-right').setDepth(2).setTint(0xd9f5c5);
    // The round close button at the top right.
    this.closeGfx = this.add.graphics();
    this.closeIcon = this.add.image(0, 0, 'icon-x').setDisplaySize(20, 20).setTint(0xeef8e8);
    // The replay button under the card: it teaches the lessons again, from a
    // fresh swamp, since a guided first run only comes once.
    this.replayGfx = this.add.graphics();
    this.replayIcon = this.add.image(0, 0, 'icon-rotate-ccw').setDisplaySize(16, 16).setTint(0xf2c230);
    this.replayText = this.add
      .text(0, 0, 'Replay tutorial', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: '700',
        color: '#eef8e8'
      })
      .setOrigin(0.5);

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);

    this.input.on('pointerdown', this.onTap, this);
    const kb = this.input.keyboard;
    kb.on('keydown-LEFT', () => this.turn(-1), this);
    kb.on('keydown-RIGHT', () => this.turn(1), this);
    // R replays the lessons, as the button under the card does.
    kb.on('keydown-R', this.replay, this);
    kb.on('keydown-ESC', this.close, this);
    kb.on('keydown-ENTER', this.close, this);
    kb.on('keydown-SPACE', this.close, this);
  }

  layout({ width: w, height: h }) {
    fitCamera(this.cameras.main, w, h);
    this.w = w;
    this.h = h;
    // A tall phone keeps the card centred with the room it has always had. A
    // shorter one uses the space between the title and the replay button, so
    // the words, the arrows and the replay all stay on the panel.
    this.shortPage = h < 700;
    if (this.shortPage) this.layoutShort(w, h);
    else this.layoutTall(w, h);
    this.drawCard();
    this.showPage();
  }

  layoutTall(w, h) {
    this.closeX = w - 40;
    this.closeY = 44;
    // The card takes the middle of the panel within the side margins, and its
    // words are measured from the top of it, inside its edge.
    const cw = Math.min(w - 32, 380);
    const ch = Math.min(h - 160, 500);
    const cx = w / 2;
    const top = Math.max(84, h / 2 - ch / 2);
    this.cardBox = { x: cx - cw / 2, y: top, w: cw, h: ch };
    this.title.setPosition(cx, 40).setFontSize('32px');
    this.heading.setPosition(cx, top + 34);
    this.body.setPosition(this.cardBox.x + 22, top + 62);
    // The arrows either side of the page dots, above the foot of the card. They
    // stand far enough apart for the dots to sit between them, and each chevron is
    // placed from its own button, so a symbol always sits on the button it turns
    // the page with and is never left behind by it.
    const r = 22;
    const y = top + ch - 32;
    this.turnButtons = [
      { key: 'left', x: cx - 64, y, r },
      { key: 'right', x: cx + 64, y, r }
    ];
    const size = 22;
    for (const btn of this.turnButtons) {
      const icon = btn.key === 'left' ? this.leftIcon : this.rightIcon;
      icon.setPosition(btn.x, btn.y).setDisplaySize(size, size);
    }

    // The replay button under the card, so the lessons can be asked for again.
    const rbW = Math.min(206, w - 60);
    const rbH = 40;
    this.replayBox = { x: cx - rbW / 2, y: top + ch + 30, w: rbW, h: rbH };
    this.replayIcon.setPosition(this.replayBox.x + 30, this.replayBox.y + rbH / 2);
    this.replayText
      .setPosition(this.replayBox.x + rbW / 2 + 14, this.replayBox.y + rbH / 2)
      .setFontSize(`${Math.round(15 * Math.min(1, cw / 360))}px`);
    this.closeR = 22;
  }

  layoutShort(w, h) {
    const margin = 10;
    const closeR = 18;
    this.closeR = closeR;
    this.closeX = w - margin - closeR;
    this.closeY = margin + closeR;
    const cx = w / 2;
    this.title.setPosition(cx, Math.min(this.closeY, 28)).setFontSize(h < 420 ? '22px' : '26px');
    const cardTop = this.closeY + closeR + 8;
    const replayH = h < 420 ? 34 : 40;
    const cardBottom = h - margin - replayH - 10;
    const ch = Math.max(110, cardBottom - cardTop);
    const cw = Math.min(w - margin * 2, 440);
    this.cardBox = { x: cx - cw / 2, y: cardTop, w: cw, h: ch };
    this.heading.setPosition(cx, cardTop + 26);
    this.body.setPosition(this.cardBox.x + 16, cardTop + 46);
    const r = h < 420 ? 16 : 18;
    const y = cardTop + ch - r - 10;
    const spread = Math.min(72, cw * 0.28);
    this.turnButtons = [
      { key: 'left', x: cx - spread, y, r },
      { key: 'right', x: cx + spread, y, r }
    ];
    for (const btn of this.turnButtons) {
      const icon = btn.key === 'left' ? this.leftIcon : this.rightIcon;
      icon.setPosition(btn.x, btn.y).setDisplaySize(r, r);
    }
    const rbW = Math.min(206, w - 40);
    this.replayBox = { x: cx - rbW / 2, y: cardTop + ch + 8, w: rbW, h: replayH };
    this.replayIcon.setPosition(this.replayBox.x + 28, this.replayBox.y + replayH / 2);
    this.replayText
      .setPosition(this.replayBox.x + rbW / 2 + 12, this.replayBox.y + replayH / 2)
      .setFontSize(`${Math.max(12, Math.round(15 * Math.min(1, cw / 360)))}px`);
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
    // A dot for each page, the one being read lit in gold. The dots are packed
    // close enough to stay between the arrows however many pages there are, so
    // they never reach either button.
    const dg = this.dots;
    const step = Math.min(14, 44 / PAGES.length);
    const x0 = cx - ((PAGES.length - 1) * step) / 2;
    dg.clear();
    for (let i = 0; i < PAGES.length; i++) {
      const on = i === this.page;
      dg.fillStyle(on ? GOLD : 0x9fe3a0, on ? 1 : 0.3);
      dg.fillCircle(x0 + i * step, this.turnButtons[0].y, on ? 4 : 3);
    }
    // The round close button, top right.
    this.closeGfx.clear();
    this.closeGfx.fillStyle(0x1d3b33, 0.95);
    const closeR = this.closeR || 22;
    this.closeGfx.fillCircle(this.closeX, this.closeY, closeR);
    this.closeGfx.lineStyle(2, 0x9fe3a0, 0.55);
    this.closeGfx.strokeCircle(this.closeX, this.closeY, closeR);
    this.closeIcon.setPosition(this.closeX, this.closeY);

    // The replay button: a pill under the card, in the swamp's greens and ringed
    // in gold, so it reads as a way in rather than a note on the page.
    const rb = this.replayBox;
    this.replayGfx.clear();
    if (!rb) return;
    this.replayGfx.fillStyle(0x1d4a38, 0.95);
    this.replayGfx.fillRoundedRect(rb.x, rb.y, rb.w, rb.h, rb.h / 2);
    this.replayGfx.lineStyle(2, 0xf2c230, 0.55);
    this.replayGfx.strokeRoundedRect(rb.x, rb.y, rb.w, rb.h, rb.h / 2);
  }

  showPage() {
    const p = PAGES[this.page];
    this.heading.setText(p.title.toUpperCase());
    this.body.setText(p.body);
    this.fitBody();
    this.drawCard();
  }

  // The words of a page, fitted into the card: they are drawn at the easy size
  // and shrunk only as far as they must be to stand above the arrows at the
  // foot, so no line of a page ever reaches them or runs past the card's edge.
  fitBody() {
    const b = this.cardBox;
    if (!b) return;
    const room = this.shortPage
      ? this.turnButtons[0].y - this.turnButtons[0].r - this.body.y - 8
      : b.h - 62 - 46;
    const floor = this.shortPage ? 9 : 11;
    let size = Math.min(15, 15 * Math.min(1, b.w / 360));
    this.body.setFontSize(`${size}px`).setWordWrapWidth(b.w - (this.shortPage ? 32 : 44));
    while (this.body.height > room && size > floor) {
      size -= 0.5;
      this.body.setFontSize(`${size}px`);
    }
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
    if (hit) {
      this.turn(hit.key === 'left' ? -1 : 1);
      return;
    }
    const rb = this.replayBox;
    if (rb && p.x > rb.x - 6 && p.x < rb.x + rb.w + 6 && p.y > rb.y - 6 && p.y < rb.y + rb.h + 6) {
      this.replay();
    }
  }

  // The lessons again from the first: the guided first run is asked for, and it
  // is taught from a fresh swamp, so the run these pages were opened from is
  // given up along with its score, its gems and the bullfrog's level.
  replay() {
    sfx.tap();
    replayTutorial();
    this.registry.set('lives', 3);
    this.registry.set('bossLevel', 1);
    this.registry.remove('score');
    this.registry.remove('gems');
    this.registry.remove('upgrades');
    this.registry.remove('lesson');
    // The lessons are taught in a swamp of the player's own, never in a Daily
    // Swamp, whose seed would be left over from the day.
    this.registry.remove('daily');
    this.registry.remove('seed');
    this.scene.start('Swamp');
  }

  // Back to wherever they were opened from: the pause card, with the swamp still
  // paused where it was left, or the title screen.
  close() {
    sfx.tap();
    this.scene.start(this.from === 'Title' ? 'Title' : 'Hud');
  }
}
