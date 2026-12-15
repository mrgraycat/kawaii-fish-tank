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
import { pixelRatio, installBackingStore } from './sharp.js';

// Every word of the game is drawn at the screen's own density: a Text is a picture
// of its letters, and the camera zooms that picture up with the rest of the panel,
// so one baked at 1x would only be stretched and soft. A style that names its own
// resolution is left alone, so a screen can ask for something else.
const makeText = Phaser.GameObjects.GameObjectFactory.prototype.text;
if (typeof makeText === 'function') {
  Phaser.GameObjects.GameObjectFactory.prototype.text = function (x, y, value, style) {
    const sharp =
      style && style.resolution !== undefined ? style : { ...(style || {}), resolution: pixelRatio() };
    return makeText.call(this, x, y, value, sharp);
  };
}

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

// The panel is drawn at the screen's own density while it is still shown at the
// panel's size, so the game lays out and the taps land exactly as they always
// have: only the number of pixels behind them changed.
installPortraitLock(window.game);
installBackingStore(window.game);
