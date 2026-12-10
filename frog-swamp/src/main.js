// Entry point: the Phaser game configuration. Gameplay lives in scenes under
// src/scenes/. The portrait lock is installed here, after the game exists.

import { BootScene } from './scenes/BootScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { SwampScene } from './scenes/SwampScene.js';
import { HudScene } from './scenes/HudScene.js';
import { RecordsScene } from './scenes/RecordsScene.js';
import { InstructionsScene } from './scenes/InstructionsScene.js';
import { themeValue } from './theme.js';
import { installPortraitLock } from './portrait.js';
import { installBackingStore, pixelRatio } from './sharp.js';

// Text is painted into its own picture. That picture has to be as fine as the
// backing store, or the letters are the soft part of a sharp screen.
const addText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (x, y, text, style) {
  const resolution = pixelRatio();
  const next = style ? Object.assign({ resolution }, style) : { resolution };
  return addText.call(this, x, y, text, next);
};

// On window so the running game can be inspected from outside the module graph.
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  backgroundColor: themeValue('--bg'),

  scale: {
    // The panel can be any shape, a phone's or a wide window's, and can change
    // size, so the game fills whatever it is given rather than assuming a
    // fixed resolution.
    // Scenes read this.scale.gameSize instead of hardcoding width and height.
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },

  // Arcade physics is set up but idle: gravity is zero until a scene asks for
  // it, so a game that does not need physics pays nothing for it being here.
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },
      debug: false
    }
  },

  input: {
    // Phaser tracks one pointer by default, which silently breaks on-screen
    // controls: holding a direction pad and tapping jump is two fingers down
    // at once, and the second tap would never register.
    activePointers: 3
  },

  // The instructions go last, so that they are drawn over the paused swamp when
  // they are opened from the pause card.
  scene: [BootScene, TitleScene, RecordsScene, SwampScene, HudScene, InstructionsScene]
});

installPortraitLock(window.game);
installBackingStore(window.game);
