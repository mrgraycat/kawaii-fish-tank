// Starts the game: draws the swamp's art once, registers the icons, then shows
// the title screen.
import { makeArt, makeAnims } from '../art.js';
import { registerIcons } from '../icons.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeArt(this);
    makeAnims(this);
    registerIcons(this, [
      'heart',
      'bug',
      'star',
      'pause',
      'crosshair',
      'chevrons-up',
      'chevrons-down',
      'crown',
      'x',
      'sun',
      'moon',
      'gem',
      'rotate-ccw',
      'home',
      'circle-dot',
      'leaf',
      'droplets',
      'flame',
      'volume-2',
      'volume-x',
      'play',
      'trophy',
      'book-open',
      'lock',
      'eye',
      'eye-off',
      'chevron-left',
      'chevron-right'
    ]);
    this.scene.start('Title');
  }
}
