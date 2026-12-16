// The records screen: the best run's score, how long it lasted, the most gems
// gathered and the most creatures eaten in one run, kept on the device.
import { loadRecords, frogTexture } from '../scores.js';
import { rankIcon, rankName } from '../ranks.js';
import { fitCamera } from '../sharp.js';

const FONT = '-apple-system, system-ui, sans-serif';

// A run's time, as minutes and seconds.
function ranFor(seconds) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class RecordsScene extends Phaser.Scene {
  constructor() {
    super('Records');
  }

  create() {
    this.cameras.main.setBackgroundColor('#0e1d15');
    const records = loadRecords();

    this.frog = this.add.image(0, 0, frogTexture()).setScale(2);
    this.title = this.add
      .text(0, 0, 'Records', { fontFamily: FONT, fontSize: '32px', fontStyle: '700', color: '#d9f5c5' })
      .setOrigin(0.5);

    // Four rows: the label on the left, its value in gold on the right.
    const rows = [
      ['Best score', String(records.best)],
      ['Longest run', ranFor(records.longest)],
      ['Most gems in a run', String(records.gems)],
      ['Most eaten in a run', String(records.eaten)]
    ];
    this.rows = rows.map(([label, value]) => ({
      label: this.add
        .text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#b7d9b0' })
        .setOrigin(0, 0.5),
      value: this.add
        .text(0, 0, value, { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#f2c230' })
        .setOrigin(1, 0.5)
    }));

    // The best rank reached so far, under the rows: its badge and its name.
    this.rankIcon = this.add
      .image(0, 0, rankIcon(this, records.rank))
      .setDisplaySize(20, 20)
      .setTint(0xf2c230);
    this.rankText = this.add
      .text(0, 0, rankName(records.rank).toUpperCase(), {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#f2c230'
      })
      .setOrigin(0, 0.5);

    // The round close button, top right.
    this.closeGfx = this.add.graphics();
    this.closeIcon = this.add.image(0, 0, 'icon-x').setDisplaySize(20, 20).setTint(0xeef8e8);

    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));
    this.layout(this.scale.gameSize);

    this.input.on('pointerdown', this.onTap, this);
    const kb = this.input.keyboard;
    kb.on('keydown-ESC', this.close, this);
    kb.on('keydown-ENTER', this.close, this);
    kb.on('keydown-SPACE', this.close, this);
  }

  layout({ width: w, height: h }) {
    fitCamera(this.cameras.main, w, h);
    this.w = w;
    this.h = h;
    const short = h < 560;
    this.closeX = w - (short ? 28 : 40);
    this.closeY = short ? 28 : 44;
    // The screen is one column, measured from the top: the frog, the name, the
    // four rows and the best rank. It shrinks as a whole on a short screen, so
    // no part of it ever reaches over another.
    const pad = short ? 40 : 56;
    const avail = h - pad * 2;
    const parts = [
      ['frog', 150, 10],
      ['title', 40, 18],
      ['rows', 4 * 44, 20],
      ['rank', 22, 0]
    ];
    const need = parts.reduce((n, p) => n + p[1] + p[2], 0);
    const fitK = avail / need;
    const k = Phaser.Math.Clamp(Math.min(fitK, w / 380), Math.min(0.5, Math.max(0.34, fitK)), 1.1);
    let y = pad + Math.max(0, (avail - need * k) / 2);
    const slot = {};
    for (const [key, hgt, gap] of parts) {
      slot[key] = { top: y, mid: y + (hgt * k) / 2, h: hgt * k };
      y += (hgt + gap) * k;
    }

    this.frog.setPosition(w / 2, slot.frog.mid).setScale((slot.frog.h * 0.9) / 88);
    this.title.setPosition(w / 2, slot.title.mid).setFontSize(`${Math.round(30 * k)}px`);

    // A label on the left of each row and its value in gold on the right.
    const half = Math.min(w / 2 - 28, 150 * k);
    const rowH = slot.rows.h / this.rows.length;
    const size = `${Math.round(15 * k)}px`;
    this.rows.forEach((row, i) => {
      const ry = slot.rows.top + (i + 0.5) * rowH;
      row.label.setPosition(w / 2 - half, ry).setFontSize(size);
      row.value.setPosition(w / 2 + half, ry).setFontSize(size);
    });

    // The best rank, its badge and its name centred together under the rows.
    const badge = 20 * k;
    this.rankText.setFontSize(`${Math.round(13 * k)}px`);
    const total = badge + 8 * k + this.rankText.width;
    const left = w / 2 - total / 2;
    this.rankIcon.setPosition(left + badge / 2, slot.rank.mid).setDisplaySize(badge, badge);
    this.rankText.setPosition(left + badge + 8 * k, slot.rank.mid);

    this.closeGfx.clear();
    this.closeGfx.fillStyle(0x1d3b33, 0.95);
    const closeR = h < 560 ? 18 : 22;
    this.closeGfx.fillCircle(this.closeX, this.closeY, closeR);
    this.closeGfx.lineStyle(2, 0x9fe3a0, 0.55);
    this.closeGfx.strokeCircle(this.closeX, this.closeY, closeR);
    this.closeIcon.setPosition(this.closeX, this.closeY);
  }

  onTap(p) {
    if (Math.hypot(p.x - this.closeX, p.y - this.closeY) < 32) this.close();
  }

  close() {
    this.scene.start('Title');
  }
}
