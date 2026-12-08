// The title screen: the frog, the name, the best score, and how to start.
import { isTouch } from '../intent.js';
import { loadRecords, loadColour, saveColour, frogTexture, FROG_COLOURS } from '../scores.js';
import { rankIcon } from '../ranks.js';
import { sfx } from '../sound.js';

const FONT = '-apple-system, system-ui, sans-serif';
// The swatch colour of each frog, the same as the body colour it is baked in.
const SWATCH = { green: 0x6cc23e, blue: 0x4f86b8, brown: 0x8a6a3e };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    this.started = false;
    this.cameras.main.setBackgroundColor('#1b2a22');

    this.frog = this.add.image(0, 0, frogTexture()).setScale(2.4);
    this.title = this.add
      .text(0, 0, 'Frog Swamp', { fontFamily: FONT, fontSize: '44px', fontStyle: '700', color: '#d9f5c5' })
      .setOrigin(0.5);
    // The best score on this device, once there is one, with the badge of the
    // best rank reached so far to its left.
    const best = loadRecords().best;
    this.best = this.add
      .text(0, 0, best > 0 ? `Best ${best}` : '', {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: '600',
        color: '#f2c230'
      })
      .setOrigin(0.5);
    this.bestBadge = this.add
      .image(0, 0, rankIcon(this, loadRecords().rank))
      .setDisplaySize(18, 18)
      .setTint(0xf2c230)
      .setVisible(best > 0);
    // A small button under the best score opens the records screen.
    this.recordsGfx = this.add.graphics();
    this.records = this.add
      .text(0, 0, 'Records', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#eef8e8' })
      .setOrigin(0.5);
    // What the run is for.
    this.goal = this.add
      .text(0, 0, 'Eat bugs to heal.\nFell the bullfrog to raise its level.', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '600',
        color: '#f2c230',
        align: 'center',
        wordWrap: { width: 320 }
      })
      .setOrigin(0.5);
    this.prompt = this.add
      .text(0, 0, isTouch() ? 'Tap to start' : 'Press Space to start', {
        fontFamily: FONT,
        fontSize: '18px',
        fontStyle: '600',
        color: '#9fd4a8'
      })
      .setOrigin(0.5);
    this.hint = this.add
      .text(
        0,
        0,
        isTouch()
          ? 'Drag the pad to move. Tap the crosshair to lash your tongue, or hold it to wind a long lash. The up chevrons hop, the down chevrons dive.'
          : 'Arrows or WASD to move. Space lashes your tongue, and holding it winds a long lash. Shift hops, hold C to dive.',
        { fontFamily: FONT, fontSize: '14px', color: '#8fb08a', align: 'center', wordWrap: { width: 320 } }
      )
      .setOrigin(0.5);

    // RESIZE mode: the camera and the layout follow the panel's size.
    this.swatchGfx = this.add.graphics();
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
    // A tap on the records button opens the records; a swatch picks the frog's
    // colour; anywhere else starts.
    this.input.on('pointerdown', (p) => {
      if (this.onRecords(p.x, p.y)) {
        this.scene.start('Records');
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

  // True when a point is on the records button.
  onRecords(x, y) {
    return Math.abs(x - this.w / 2) < 70 && Math.abs(y - this.recordsY) < 22;
  }

  // The colour of the swatch under a point, if any.
  swatchAt(x, y) {
    const hit = this.swatchXs.findIndex((sx) => Math.hypot(x - sx, y - this.swatchY) < 20);
    return hit < 0 ? null : FROG_COLOURS[hit];
  }

  // Three round swatches, one per frog colour, the chosen one ringed in gold.
  drawSwatches() {
    const current = loadColour();
    this.swatchGfx.clear();
    FROG_COLOURS.forEach((colour, i) => {
      const sx = this.swatchXs[i];
      this.swatchGfx.fillStyle(SWATCH[colour], 1);
      this.swatchGfx.fillCircle(sx, this.swatchY, 16);
      this.swatchGfx.lineStyle(colour === current ? 3 : 1.5, colour === current ? 0xf2c230 : 0x9fe3a0, 0.9);
      this.swatchGfx.strokeCircle(sx, this.swatchY, colour === current ? 20 : 17);
    });
  }

  layout({ width: w, height: h }) {
    this.cameras.resize(w, h);
    this.w = w;
    this.frog.setPosition(w / 2, h / 2 - 140);
    this.title.setPosition(w / 2, h / 2 - 66);
    // The swatches sit between the title and the best score, spread evenly.
    this.swatchY = h / 2 - 30;
    this.swatchXs = FROG_COLOURS.map((_, i) => w / 2 + (i - (FROG_COLOURS.length - 1) / 2) * 52);
    this.best.setPosition(w / 2, h / 2 + 4);
    // The badge sits to the left of the best line, sharing its centre line.
    const bestW = this.best.width || 0;
    this.bestBadge.setPosition(w / 2 - bestW / 2 - 16, h / 2 + 4);
    this.recordsY = h / 2 + 30;
    this.records.setPosition(w / 2, this.recordsY);
    this.recordsGfx.clear();
    this.recordsGfx.fillStyle(0x1d3b33, 0.95);
    this.recordsGfx.fillRoundedRect(w / 2 - 62, this.recordsY - 16, 124, 32, 16);
    this.recordsGfx.lineStyle(2, 0x9fe3a0, 0.5);
    this.recordsGfx.strokeRoundedRect(w / 2 - 62, this.recordsY - 16, 124, 32, 16);
    this.goal.setPosition(w / 2, h / 2 + 62);
    this.prompt.setPosition(w / 2, h / 2 + 100);
    this.hint.setPosition(w / 2, h / 2 + 140);
    this.drawSwatches();
  }
}
