// The records screen: the best run's score, how long it lasted, the most gems
// gathered and the most creatures eaten in one run, kept on the device.
import { loadRecords, frogTexture } from '../scores.js';
import { rankIcon, rankName } from '../ranks.js';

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
    this.cameras.resize(w, h);
    this.w = w;
    this.h = h;
    this.closeX = w - 40;
    this.closeY = 44;
    this.frog.setPosition(w / 2, h / 2 - 170);
    this.title.setPosition(w / 2, h / 2 - 104);
    this.rows.forEach((row, i) => {
      const y = h / 2 - 44 + i * 46;
      row.label.setPosition(w / 2 - 150, y);
      row.value.setPosition(w / 2 + 150, y);
    });
    // The rank line, centred under the rows.
    const rankY = h / 2 - 44 + this.rows.length * 46 + 18;
    this.rankIcon.setPosition(w / 2 - 42, rankY);
    this.rankText.setPosition(w / 2 - 28, rankY);
    this.closeGfx.clear();
    this.closeGfx.fillStyle(0x1d3b33, 0.95);
    this.closeGfx.fillCircle(this.closeX, this.closeY, 22);
    this.closeGfx.lineStyle(2, 0x9fe3a0, 0.55);
    this.closeGfx.strokeCircle(this.closeX, this.closeY, 22);
    this.closeIcon.setPosition(this.closeX, this.closeY);
  }

  onTap(p) {
    if (Math.hypot(p.x - this.closeX, p.y - this.closeY) < 32) this.close();
  }

  close() {
    this.scene.start('Title');
  }
}
