// The swamp's art. Every sprite and ground tile is drawn here with Graphics and
// baked into a texture once, at boot. Nothing is loaded from disk.
//
// Creatures that move are baked as a few frames under keys like `snake-0`,
// `snake-1`, and makeAnims() below turns each set into a looping animation.
import { TILE } from './world.js';

const FROG = 0x6cc23e;
const FROG_DARK = 0x2f6b22;
const FROG_LIGHT = 0xb7e26a;
const GOLD = 0xf2c230;

// The ground's palettes. Neighbouring grounds are kept close in tone and hue so
// where one meets another the change reads as a soft shift rather than a line.
const GROUND = {
  mud: { base: [0x584734, 0x5d4c38], speck: 0x40301f, light: 0x7a6448, ripples: 2 },
  moss: { base: [0x4c5f30, 0x516535], speck: 0x33421c, light: 0x6f8a46, ripples: 2 },
  shallow: { base: [0x3c6d63, 0x407369], speck: 0x2c5a52, light: 0x74a89a, ripples: 6 },
  deep: { base: [0x2a5560, 0x2d5a66], speck: 0x1c4250, light: 0x3f7d8c, ripples: 6 }
};

// A colour as a CSS hex string, for the canvas API.
const css = (c) => `#${c.toString(16).padStart(6, '0')}`;

// A ground tile drawn on a canvas so its edges can be feathered. The scene draws
// the tiles slightly larger than a cell, so the soft edges of neighbours overlap
// and the colours bleed into one another instead of meeting at a hard seam.
function tileCanvas(p, v) {
  const cv = document.createElement('canvas');
  cv.width = TILE;
  cv.height = TILE;
  const d = cv.getContext('2d');

  d.fillStyle = css(p.base[v]);
  d.fillRect(0, 0, TILE, TILE);

  // Broad, soft patches of light and dark, so no tile is one flat colour.
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * TILE;
    const y = Math.random() * TILE;
    const r = 18 + Math.random() * 40;
    const g = d.createRadialGradient(x, y, 0, x, y, r);
    const light = Math.random() < 0.5;
    const col = css(light ? p.light : p.speck);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.globalAlpha = light ? 0.1 : 0.12;
    d.fillStyle = g;
    d.fillRect(x - r, y - r, r * 2, r * 2);
  }
  d.globalAlpha = 1;

  // Fine speckles of grit.
  d.fillStyle = css(p.speck);
  for (let i = 0; i < 30; i++) {
    d.globalAlpha = 0.25 + Math.random() * 0.25;
    d.beginPath();
    d.arc(Math.random() * TILE, Math.random() * TILE, 1 + Math.random() * 2.5, 0, Math.PI * 2);
    d.fill();
  }
  d.globalAlpha = 1;

  // Ripples on the water.
  if (p.ripples) {
    d.strokeStyle = css(p.light);
    for (let i = 0; i < p.ripples; i++) {
      d.globalAlpha = 0.18 + Math.random() * 0.14;
      d.lineWidth = 1.5;
      d.beginPath();
      d.ellipse(
        10 + Math.random() * (TILE - 20),
        10 + Math.random() * (TILE - 20),
        9 + Math.random() * 13,
        3 + Math.random() * 3.5,
        0,
        0,
        Math.PI * 2
      );
      d.stroke();
    }
    d.globalAlpha = 1;
  }

  // The feather: the outer band of the tile fades to nothing. It is kept
  // narrower than the overlap the scene draws with, so at every seam one tile is
  // still solid under the other's fade: no gap, just a soft blend.
  const f = 8;
  d.globalCompositeOperation = 'destination-out';
  const edges = [
    [0, 0, f, TILE, 1, 0],
    [TILE - f, 0, f, TILE, -1, 0],
    [0, 0, TILE, f, 0, 1],
    [0, TILE - f, TILE, f, 0, -1]
  ];
  for (const [x, y, w, h, dx, dy] of edges) {
    const gx = dx ? (dx > 0 ? x : x + w) : x + w / 2;
    const gy = dy ? (dy > 0 ? y : y + h) : y + h / 2;
    const ex = gx + dx * f;
    const ey = gy + dy * f;
    const g = d.createLinearGradient(gx, gy, ex, ey);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(x, y, w, h);
  }
  d.globalCompositeOperation = 'source-over';

  return cv;
}

// A frog from above, facing up: a broad head with its eyes on top, the body
// tapering away behind it, and legs that change with the pose. `k` scales the
// whole drawing, so the bullfrog is the same frog drawn larger.
//
// The pose is what the legs are doing:
//   'idle'  crouched, legs folded, ready to spring
//   'walk0' / 'walk1'  a crawl, the legs stepping in turn
//   'crouch'  gathered in, about to push off
//   'hop'  kicked out behind, mid-air
//   'swim0' / 'swim1'  paddling, the feet sculling out and in
function drawFrog(d, pal, pose, k = 1) {
  const u = (v) => v * k;
  const cx = u(28);
  const dark = pal.dark;
  // A gathered frog is a little shorter and rounder; a leaping one is stretched.
  const stretch = pose === 'hop' ? 1.06 : pose === 'crouch' ? 0.94 : 1;
  const head = { x: cx, y: u(19), rx: u(15.5) * stretch, ry: u(11.5) };
  const body = { x: cx, y: u(33), rx: u(15) * stretch, ry: u(17) * stretch };
  const origin = { x: cx, y: u(29) };

  // The one outline round the head and body together, sampled as the rim of the
  // two ellipses merged, so it follows the frog rather than cutting across it.
  const fate = (e, dx, dy) => {
    const fx = origin.x - e.x;
    const fy = origin.y - e.y;
    const a = (dx * dx) / (e.rx * e.rx) + (dy * dy) / (e.ry * e.ry);
    const b = 2 * ((fx * dx) / (e.rx * e.rx) + (fy * dy) / (e.ry * e.ry));
    const c = (fx * fx) / (e.rx * e.rx) + (fy * fy) / (e.ry * e.ry) - 1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return 0;
    return Math.max(0, (-b + Math.sqrt(disc)) / (2 * a));
  };
  const rim = [];
  for (let i = 0; i < 56; i++) {
    const t = (i / 56) * Math.PI * 2;
    const dx = Math.cos(t);
    const dy = Math.sin(t);
    const r = Math.max(fate(head, dx, dy), fate(body, dx, dy)) + u(1.3);
    rim.push({ x: origin.x + dx * r, y: origin.y + dy * r });
  }

  // The back legs, drawn as jointed limbs rather than as shapes laid beside the
  // body: a hip under the body, a knee out to the side, and an ankle folded
  // back in, each with a webbed fan of toes on the end.
  //
  // A pair of legs per pose, the right one first and the left mirrored from
  // it. [hip x, hip y, knee x, knee y, ankle x, ankle y, the way the foot
  // faces], where x is out from the middle of the frog and y down from the top.
  const leg = pal.leg || pal.body;
  const HIND = {
    // At rest: the thighs out and back, the shins folded in again.
    idle: [11, 31, 21, 39, 12, 46, 0.9],
    // A crawl: one leg pushing back, the other drawn forward.
    push: [11, 32, 20, 41, 12, 49, 1.15],
    draw: [11, 31, 17, 28, 13, 38, 0.45],
    // Gathered in, about to push off.
    crouch: [11, 32, 20, 38, 12, 43, 0.8],
    // Kicked out behind, in the air.
    hop: [11, 34, 17, 44, 15, 53, 1.75],
    // Swimming: both feet sculled wide, then drawn back in together.
    kick: [11, 33, 20, 42, 16, 50, 1.5],
    tuck: [11, 33, 22, 36, 13, 45, 0.85]
  };
  const hind = {
    idle: ['idle', 'idle'],
    walk0: ['push', 'draw'],
    walk1: ['draw', 'push'],
    crouch: ['crouch', 'crouch'],
    hop: ['hop', 'hop'],
    swim0: ['kick', 'kick'],
    swim1: ['tuck', 'tuck']
  }[pose] || ['idle', 'idle'];

  // A limb drawn as one joined piece: a thick dark line under a lighter one,
  // rounded at each bend, with the webbing of the foot filled in a fan of three
  // toes. The joints are round so the bends of the leg are not notches.
  const limb = (a, b, c, fa, w, toes) => {
    for (const [col, width] of [
      [dark, w + u(2.6)],
      [leg, w]
    ]) {
      d.lineStyle(width, col, 1);
      d.lineBetween(a.x, a.y, b.x, b.y);
      d.lineBetween(b.x, b.y, c.x, c.y);
      d.fillStyle(col, 1);
      d.fillCircle(a.x, a.y, width / 2);
      d.fillCircle(b.x, b.y, width / 2);
      d.fillCircle(c.x, c.y, width / 2);
    }
    const tips = [-0.55, 0, 0.55].map((s) => ({
      x: c.x + Math.cos(fa + s) * toes,
      y: c.y + Math.sin(fa + s) * toes
    }));
    d.fillStyle(leg, 1);
    for (let i = 0; i < tips.length - 1; i++) {
      d.fillTriangle(c.x, c.y, tips[i].x, tips[i].y, tips[i + 1].x, tips[i + 1].y);
    }
    for (const t of tips) d.fillCircle(t.x, t.y, u(1.9));
    d.lineStyle(u(1.6), dark, 1);
    for (let i = 0; i < tips.length - 1; i++) {
      d.lineBetween(tips[i].x, tips[i].y, tips[i + 1].x, tips[i + 1].y);
    }
    d.lineBetween(tips[0].x, tips[0].y, c.x, c.y);
    d.lineBetween(tips[2].x, tips[2].y, c.x, c.y);
    // A crease down the middle toe, so the fan reads as toes and webbing.
    d.lineStyle(u(1), dark, 0.45);
    d.lineBetween(c.x, c.y, tips[1].x, tips[1].y);
  };

  hind.forEach((name, side) => {
    const [hx, hy, kx, ky, ax, ay, fa] = HIND[name];
    // The left leg is the right one mirrored across the middle of the frog.
    const m = side === 0 ? 1 : -1;
    limb(
      { x: cx + m * u(hx), y: u(hy) },
      { x: cx + m * u(kx), y: u(ky) },
      { x: cx + m * u(ax), y: u(ay) },
      side === 0 ? fa : Math.PI - fa,
      u(6),
      u(11)
    );
  });

  // The front legs, small and short, which step with the crawl and brace on
  // the hop. [hip x, hip y, elbow x, elbow y, wrist x, wrist y, foot facing]
  const FRONT = {
    idle: [13, 22, 17, 26, 15, 31, -0.35],
    step: [13, 21, 17, 25, 16, 28, -0.5],
    brace: [13, 23, 17, 27, 14, 32, -0.25],
    hop: [13, 21, 18, 25, 16, 30, -0.55]
  };
  const front = {
    idle: ['idle', 'idle'],
    walk0: ['step', 'brace'],
    walk1: ['brace', 'step'],
    crouch: ['brace', 'brace'],
    hop: ['hop', 'hop'],
    swim0: ['brace', 'brace'],
    swim1: ['step', 'step']
  }[pose] || ['idle', 'idle'];
  front.forEach((name, side) => {
    const [hx, hy, kx, ky, ax, ay, fa] = FRONT[name];
    const m = side === 0 ? 1 : -1;
    limb(
      { x: cx + m * u(hx), y: u(hy) },
      { x: cx + m * u(kx), y: u(ky) },
      { x: cx + m * u(ax), y: u(ay) },
      side === 0 ? fa : Math.PI - fa,
      u(4.4),
      u(6)
    );
  });

  // The head and body, then their outline over the join.
  d.fillStyle(pal.body, 1);
  d.fillEllipse(body.x, body.y, body.rx * 2, body.ry * 2);
  d.fillEllipse(head.x, head.y, head.rx * 2, head.ry * 2);
  d.lineStyle(u(2), dark, 1);
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i];
    const b = rim[(i + 1) % rim.length];
    d.lineBetween(a.x, a.y, b.x, b.y);
  }

  // A pale back, and a few darker spots over it.
  d.fillStyle(pal.light, 0.4);
  d.fillEllipse(cx, u(30), u(11), u(24) * stretch);
  d.fillStyle(dark, 0.4);
  d.fillCircle(cx - u(7), u(35), u(2.4));
  d.fillCircle(cx + u(6), u(39), u(2));
  d.fillCircle(cx, u(26), u(1.8));
  d.fillCircle(cx + u(9), u(31), u(1.6));

  // The eyes, raised on the head, each ringed with a gold iris.
  for (const x of [cx - u(9.5), cx + u(9.5)]) {
    d.fillStyle(pal.body, 1);
    d.fillCircle(x, u(11), u(7.5));
    d.lineStyle(u(1.8), dark, 1);
    d.strokeCircle(x, u(11), u(7.5));
    d.fillStyle(GOLD, 1);
    d.fillCircle(x, u(10), u(5));
    d.fillStyle(0x0b0f08, 1);
    d.fillCircle(x, u(10), u(2.4));
    d.fillStyle(0xffffff, 0.9);
    d.fillCircle(x - u(1.4), u(8.6), u(1.1));
  }

  // The nostrils, and the line of the mouth.
  d.fillStyle(dark, 0.9);
  d.fillCircle(cx - u(3), u(15), u(1));
  d.fillCircle(cx + u(3), u(15), u(1));
  d.lineStyle(u(1.5), dark, 0.75);
  d.lineBetween(cx - u(8), u(19), cx + u(8), u(19));
}

// A snake from above, head to the right, its body waving. `phase` shifts the
// wave so the frames read as a slither.
function drawSnake(d, phase) {
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    pts.push({ x: 6 + t * 44, y: 9 + Math.sin(t * Math.PI * 2.4 + phase) * 4.2, t });
  }
  // The outline first, a little wider than the body, so it rings the whole snake.
  d.fillStyle(0x2a3316, 1);
  for (const p of pts) d.fillCircle(p.x, p.y, 3.2 + Math.sin(p.t * Math.PI) * 3.4);
  for (const p of pts) {
    const r = 1.8 + Math.sin(p.t * Math.PI) * 3.4;
    d.fillStyle(p.t > 0.62 && p.t < 0.86 ? 0xc9c95a : p.t % 0.24 < 0.12 ? 0x6b7a2a : 0x8a9a38, 1);
    d.fillCircle(p.x, p.y, r);
  }
  // A pale stripe down the back, drawn as dots along the same wave.
  d.fillStyle(0xd7d86a, 0.5);
  for (const p of pts) d.fillCircle(p.x, p.y, 1.2);
  // Head, and its outline.
  const head = pts[pts.length - 1];
  d.fillStyle(0xb9c24e, 1);
  d.fillEllipse(head.x + 3, head.y, 15, 12);
  d.lineStyle(1.5, 0x2a3316, 1);
  d.strokeEllipse(head.x + 3, head.y, 15, 12);
  d.fillStyle(0x111111, 1);
  d.fillCircle(head.x + 2, head.y - 3.4, 1.6);
  d.fillCircle(head.x + 2, head.y + 3.4, 1.6);
  d.fillStyle(0xd7d86a, 0.9);
  d.fillCircle(head.x + 6, head.y - 3.4, 0.7);
  d.fillCircle(head.x + 6, head.y + 3.4, 0.7);
  // Forked tongue.
  d.lineStyle(1.2, 0xe86a7a, 1);
  d.lineBetween(head.x + 10, head.y, head.x + 16, head.y);
  d.lineBetween(head.x + 16, head.y, head.x + 19, head.y - 2.5);
  d.lineBetween(head.x + 16, head.y, head.x + 19, head.y + 2.5);
}

// A gator from above, snout to the right, tail to the left. `sway` moves the tail.
function drawGator(d, sway) {
  // A soft shadow, so it sits in the water rather than on it.
  d.fillStyle(0x0b1408, 0.22);
  d.fillEllipse(60, 34, 108, 26);

  // Four legs, tucked out at the sides, each with three claws.
  d.fillStyle(0x33452a, 1);
  for (const [x, y] of [[42, 12], [42, 44], [80, 12], [80, 44]]) {
    d.fillEllipse(x, y, 18, 11);
    d.lineStyle(1.5, 0x1b2614, 1);
    d.strokeEllipse(x, y, 18, 11);
    const up = y < 28;
    for (let i = -1; i <= 1; i++) {
      const cy = up ? y - 3.5 : y + 3.5;
      const tipY = up ? y - 8 : y + 8;
      d.lineBetween(x + i * 5, cy, x + i * 6, tipY);
    }
  }

  // The tail, and the body, snout and head over it.
  d.fillStyle(0x36482a, 1);
  d.fillTriangle(4, 28 + sway, 44, 16, 44, 40);
  d.fillStyle(0x415630, 1);
  d.fillEllipse(58, 28, 88, 30);
  d.fillStyle(0x4a6136, 1);
  d.fillEllipse(96, 28, 44, 24);
  d.fillEllipse(112, 28, 18, 14);

  // A lit ridge down the back, and the scales either side of it.
  d.fillStyle(0x5d7a42, 0.4);
  d.fillEllipse(60, 23, 72, 9);
  d.fillStyle(0x2b3a1e, 0.3);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 9; i++) {
      d.fillCircle(34 + i * 7 + (r % 2) * 3, 22 + r * 5, 1.6);
    }
  }
  // The scutes along the spine.
  d.fillStyle(0x2b3a1e, 0.9);
  for (let i = 0; i < 9; i++) d.fillCircle(34 + i * 7, i % 2 ? 19 : 37, 3);

  // The outline: one line along the back and one along the belly, the whole
  // length from the tail into the snout, with the nose and the tail tip closed.
  d.lineStyle(2.5, 0x1b2614, 1);
  d.lineBetween(6, 22 + sway, 44, 14);
  d.lineBetween(44, 14, 92, 17);
  d.lineBetween(92, 17, 112, 22);
  d.lineBetween(6, 34 + sway, 44, 42);
  d.lineBetween(44, 42, 92, 39);
  d.lineBetween(92, 39, 112, 34);
  d.strokeEllipse(114, 28, 16, 12);
  d.strokeEllipse(8, 28 + sway, 8, 16);

  // The mouth line with its teeth, and a lighter lip over it.
  d.lineStyle(1.5, 0x1b2614, 1);
  d.lineBetween(94, 28, 114, 28);
  d.lineStyle(1.5, 0xe8e2c8, 0.85);
  for (let i = 0; i < 6; i++) {
    const tx = 96 + i * 3.2;
    d.lineBetween(tx, 25, tx, 28);
    d.lineBetween(tx, 31, tx, 28);
  }

  // Raised eyes with a ringed ridge and a slit pupil.
  d.fillStyle(0x415630, 1);
  d.fillCircle(88, 14, 6.5);
  d.fillCircle(88, 42, 6.5);
  d.lineStyle(1.5, 0x1b2614, 1);
  d.strokeCircle(88, 14, 6.5);
  d.strokeCircle(88, 42, 6.5);
  d.fillStyle(0x8f7a3a, 1);
  d.fillCircle(88, 14, 4.5);
  d.fillCircle(88, 42, 4.5);
  d.fillStyle(0x0b0f08, 1);
  d.fillEllipse(88.5, 14, 2, 5);
  d.fillEllipse(88.5, 42, 2, 5);

  // The nostrils at the very tip of the snout.
  d.fillStyle(0x1b2614, 0.9);
  d.fillCircle(116, 25, 1.4);
  d.fillCircle(116, 31, 1.4);
}

// A mosquito, long legs and proboscis, its wings up or down.
function drawMosquito(d, open) {
  d.fillStyle(0xd8e8f0, 0.45);
  if (open) {
    d.fillEllipse(5, 3, 10, 4);
    d.fillEllipse(15, 3, 10, 4);
  } else {
    d.fillEllipse(6, 6, 9, 3);
    d.fillEllipse(14, 6, 9, 3);
  }
  // Long legs.
  d.lineStyle(1, 0x3a3a34, 1);
  d.lineBetween(7, 11, 2, 17);
  d.lineBetween(10, 12, 8, 18);
  d.lineBetween(13, 11, 18, 17);
  d.lineBetween(10, 12, 12, 18);
  // Body and head.
  d.fillStyle(0x4a4a40, 1);
  d.fillEllipse(10, 12, 5, 10);
  d.fillStyle(0x2f2f26, 1);
  d.fillCircle(10, 6, 3);
  d.lineStyle(1.2, 0x2f2f26, 1);
  d.lineBetween(10, 4, 10, 0);
  d.fillStyle(0xd8e8f0, 0.8);
  d.fillCircle(8.6, 5.4, 0.9);
  d.fillCircle(11.4, 5.4, 0.9);
}

// A fly, wings to the sides. `open` lifts them.
function drawFly(d, open) {
  d.fillStyle(0xdff0ff, 0.55);
  if (open) {
    d.fillEllipse(4, 6, 8, 5);
    d.fillEllipse(16, 6, 8, 5);
  } else {
    d.fillEllipse(5, 9, 8, 4);
    d.fillEllipse(15, 9, 8, 4);
  }
  d.fillStyle(0x1b1b1b, 1);
  d.fillEllipse(10, 10, 8, 11);
  d.fillStyle(0x333333, 1);
  d.fillCircle(10, 6, 4);
  d.fillStyle(0xd6463c, 1);
  d.fillCircle(8.2, 5.4, 1.4);
  d.fillCircle(11.8, 5.4, 1.4);
  d.lineStyle(1, 0x0b0b0b, 1);
  d.lineBetween(8, 14, 6, 17);
  d.lineBetween(12, 14, 14, 17);
}

// A dragonfly, head to the right, four wings. `open` sweeps them.
function drawDragonfly(d, open) {
  d.fillStyle(0xbfe6ff, 0.4);
  if (open) {
    d.fillEllipse(18, 2, 22, 6);
    d.fillEllipse(18, 16, 22, 6);
    d.fillEllipse(28, 3, 18, 5);
    d.fillEllipse(28, 15, 18, 5);
  } else {
    d.fillEllipse(22, 5, 24, 5);
    d.fillEllipse(22, 13, 24, 5);
  }
  d.fillStyle(0x2f7fd0, 1);
  d.fillEllipse(22, 9, 30, 4);
  d.fillStyle(0x2465a8, 1);
  d.fillEllipse(34, 9, 10, 7);
  d.fillStyle(0x9fe0ff, 1);
  d.fillCircle(40, 9, 4.5);
  d.fillStyle(0x0b1a2a, 1);
  d.fillCircle(41, 8, 1.6);
}

// A firefly: dark body with a glowing tail.
function drawFirefly(d, open) {
  d.fillStyle(0xfff27a, 0.16);
  d.fillCircle(9, 9, 9);
  d.fillStyle(0xfff27a, 0.42);
  d.fillCircle(9, 11, 5.5);
  if (open) {
    d.fillStyle(0xdff0ff, 0.5);
    d.fillEllipse(4, 5, 6, 4);
    d.fillEllipse(14, 5, 6, 4);
  }
  d.fillStyle(0x2a2a1a, 1);
  d.fillEllipse(9, 7, 5, 7);
  d.fillStyle(0xfffbe0, 1);
  d.fillCircle(9, 12, 2.6);
  d.fillStyle(0xfff27a, 0.7);
  d.fillCircle(9, 12, 4);
}

// A leech: segmented, with a sucker at each end.
function drawLeech(d, phase) {
  // The outline first, a little wider, so the whole worm is ringed.
  d.fillStyle(0x24122a, 1);
  for (let i = 0; i < 7; i++) {
    const x = 5 + i * 4;
    const y = 7 + Math.sin(i * 0.9 + phase) * 1.6;
    d.fillCircle(x, y, 4.6 - Math.abs(i - 3) * 0.25);
  }
  d.fillStyle(0x3e2140, 1);
  for (let i = 0; i < 7; i++) {
    const x = 5 + i * 4;
    const y = 7 + Math.sin(i * 0.9 + phase) * 1.6;
    d.fillCircle(x, y, 3.6 - Math.abs(i - 3) * 0.25);
  }
  d.fillStyle(0x5a2f5e, 1);
  d.fillEllipse(6, 7, 6, 8);
  d.fillEllipse(28, 7, 6, 8);
  d.lineStyle(1, 0x24122a, 1);
  d.strokeEllipse(6, 7, 6, 8);
  d.strokeEllipse(28, 7, 6, 8);
  d.lineStyle(1, 0x8a5a92, 0.55);
  for (let i = 0; i < 5; i++) d.lineBetween(9 + i * 4, 3, 9 + i * 4, 11);
}

// A duck from above, head forward, with a wing on each side.
function drawDuck(d, tilt) {
  const dark = 0x4a3620;
  // The wings, each ringed.
  d.fillStyle(0x6f5335, 1);
  for (const x of [14, 34]) {
    d.fillEllipse(x, 30, 11, 18);
    d.lineStyle(1.5, dark, 1);
    d.strokeEllipse(x, 30, 11, 18);
  }
  // The tail and the body.
  d.fillStyle(0x5a4023, 1);
  d.fillTriangle(24, 44, 18, 50, 30, 50);
  d.fillStyle(0x8a6a44, 1);
  d.fillEllipse(24, 28 + tilt, 30, 33);
  d.lineStyle(2, dark, 1);
  d.strokeEllipse(24, 28 + tilt, 30, 33);
  d.lineStyle(1.5, dark, 1);
  d.lineBetween(24, 44, 18, 50);
  d.lineBetween(24, 44, 30, 50);
  d.lineBetween(18, 50, 30, 50);
  // The lit back, and the head with its bill, all ringed.
  d.fillStyle(0xa8875c, 0.7);
  d.fillEllipse(24, 26, 15, 20);
  d.fillStyle(0x2f7a4a, 1);
  d.fillCircle(24, 11, 9);
  d.lineStyle(1.5, 0x1d4a2e, 1);
  d.strokeCircle(24, 11, 9);
  d.fillStyle(0x3d9a5e, 0.7);
  d.fillCircle(21, 9, 5);
  d.fillStyle(0xf2c230, 1);
  d.fillEllipse(24, 2.5, 10, 7);
  d.fillStyle(0x0b0f08, 1);
  d.fillCircle(20, 10, 2);
  d.fillCircle(28, 10, 2);
  d.lineStyle(1.5, 0xf2f8ff, 0.8);
  d.lineBetween(17, 12, 31, 12);
}

function drawDuckling(d, tilt) {
  const dark = 0x8a6a24;
  // The tail, then the body and its outline.
  d.fillStyle(0x5a4a1a, 1);
  d.fillTriangle(12, 20, 8, 23, 16, 23);
  d.fillStyle(0xd8b352, 1);
  d.fillEllipse(12, 13 + tilt, 14, 15);
  d.lineStyle(1.5, dark, 1);
  d.strokeEllipse(12, 13 + tilt, 14, 15);
  d.lineStyle(1.2, dark, 1);
  d.lineBetween(12, 20, 8, 23);
  d.lineBetween(12, 20, 16, 23);
  // A lit back, and the head with its bill.
  d.fillStyle(0xf0d36a, 0.8);
  d.fillEllipse(12, 12, 8, 10);
  d.fillStyle(0xf2c230, 1);
  d.fillCircle(12, 5.5, 5);
  d.lineStyle(1.2, dark, 1);
  d.strokeCircle(12, 5.5, 5);
  d.fillStyle(0x2a2410, 1);
  d.fillCircle(10, 5, 1.5);
  d.fillCircle(14, 5, 1.5);
}

// A snapping turtle: a scuted shell with its head out.
function drawTurtle(d) {
  // The legs and head, each ringed, behind the shell.
  d.fillStyle(0x2f3a22, 1);
  const parts = [
    [10, 22, 12, 10],
    [42, 22, 12, 10],
    [14, 40, 12, 9],
    [38, 40, 12, 9],
    [26, 7, 17, 14]
  ];
  for (const [x, y, w, h] of parts) {
    d.fillEllipse(x, y, w, h);
    d.lineStyle(1.5, 0x1c2414, 1);
    d.strokeEllipse(x, y, w, h);
  }
  // Its beak.
  d.fillStyle(0x5f7346, 1);
  d.fillTriangle(26, 0, 21, 8, 31, 8);
  d.lineStyle(1.5, 0x1c2414, 1);
  d.lineBetween(26, 0, 21, 8);
  d.lineBetween(26, 0, 31, 8);
  d.lineBetween(21, 8, 31, 8);
  d.fillStyle(0x2a2a1a, 1);
  d.fillCircle(21, 5, 2);
  d.fillCircle(31, 5, 2);
  // The shell, and its outline.
  d.fillStyle(0x4a5a3a, 1);
  d.fillEllipse(26, 27, 44, 34);
  d.fillStyle(0x5f7346, 1);
  d.fillEllipse(26, 25, 36, 26);
  d.lineStyle(2, 0x2f3a22, 1);
  d.strokeEllipse(26, 27, 44, 34);
  // Scutes.
  d.lineStyle(1.5, 0x37452a, 0.95);
  d.strokeEllipse(26, 25, 22, 16);
  d.lineBetween(4, 27, 48, 27);
  d.lineBetween(26, 9, 26, 43);
  d.lineBetween(12, 14, 40, 36);
  d.lineBetween(40, 14, 12, 36);
}

// A heron: long legs, slim body, long neck and a dagger beak. Every part is
// ringed, so the bird reads as one shape from above.
function drawHeron(d) {
  const dark = 0x2b2f26;
  d.lineStyle(2.5, dark, 1);
  d.lineBetween(19, 46, 16, 62);
  d.lineBetween(29, 46, 32, 62);
  d.lineBetween(16, 62, 10, 64);
  d.lineBetween(32, 62, 38, 64);
  // The body, and its outline.
  d.fillStyle(0x6c7b86, 1);
  d.fillEllipse(24, 40, 24, 30);
  d.lineStyle(2, dark, 1);
  d.strokeEllipse(24, 40, 24, 30);
  d.fillStyle(0x7f8f9a, 1);
  d.fillEllipse(24, 38, 16, 22);
  // The neck, and its outline.
  d.fillStyle(0x8b9aa4, 1);
  d.fillEllipse(24, 20, 12, 26);
  d.lineStyle(1.8, dark, 1);
  d.strokeEllipse(24, 20, 12, 26);
  // The head, its pale cheek and its outline.
  d.fillStyle(0x8b9aa4, 1);
  d.fillCircle(24, 10, 8);
  d.lineStyle(1.8, dark, 1);
  d.strokeCircle(24, 10, 8);
  d.fillStyle(0xd8d2b8, 1);
  d.fillEllipse(24, 10, 12, 10);
  // The dagger beak, and its outline.
  d.fillStyle(0x2b3339, 1);
  d.fillTriangle(24, 0, 20, 10, 28, 10);
  d.lineStyle(1.5, 0x14181c, 1);
  d.lineBetween(24, 0, 20, 10);
  d.lineBetween(24, 0, 28, 10);
  d.fillStyle(0xe8e2c8, 1);
  d.fillCircle(21, 9, 2.2);
  d.fillCircle(27, 9, 2.2);
  d.fillStyle(0x111111, 1);
  d.fillCircle(21, 9, 1);
  d.fillCircle(27, 9, 1);
}

export function makeArt(scene) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  const bake = (key, w, h, draw) => {
    g.clear();
    draw(g);
    g.generateTexture(key, w, h);
  };

  // Ground: feathered tiles, so neighbours blend where they meet. Three
  // variants of each, so the swamp never repeats in an obvious grid.
  for (const [type, p] of Object.entries(GROUND)) {
    for (let v = 0; v < 3; v++) {
      scene.textures.addCanvas(`tile-${type}-${v}`, tileCanvas(p, v % 2));
    }
  }

  // The player's frog: still, crawling, gathering to leap, mid-air and paddling.
  // The hop is a gather, a stretch and a landing; the crawl steps one side then
  // the other; the paddle sculls its feet out and back.
  //
  // The frames are baked on a canvas wider than the frog, shifted so the frog
  // sits at its centre: its legs reach well outside its body, and on a tight
  // canvas their feet would be cut off.
  const FROG_FRAME = 88;
  const FROG_SHIFT = 16;
  const bakeFrog = (key, pal, pose, k = 1, size = FROG_FRAME, shift = FROG_SHIFT) => {
    bake(key, size, size, (d) => {
      d.save();
      d.translateCanvas(shift, shift);
      drawFrog(d, pal, pose, k);
      d.restore();
    });
  };
  const frogPal = { body: FROG, dark: FROG_DARK, light: FROG_LIGHT, leg: 0x4f9a30 };
  const frogFrames = {
    idle: 'idle',
    'hop-0': 'crouch',
    'hop-1': 'hop',
    'hop-2': 'idle',
    'walk-0': 'walk0',
    'walk-1': 'walk1',
    'swim-0': 'swim0',
    'swim-1': 'swim1'
  };
  // The player's frog in each colour: the green frog keeps the plain keys, and the
  // others bake their frames under a colour prefix, e.g. `blue-frog-walk-0`.
  const frogColours = {
    '': frogPal,
    'blue-': { body: 0x4f86b8, dark: 0x1f3d5a, light: 0xa8d4f0, leg: 0x3c6f98 },
    'brown-': { body: 0x8a6a3e, dark: 0x3e2a14, light: 0xd8b07a, leg: 0x6a4c2a }
  };
  for (const [prefix, pal] of Object.entries(frogColours)) {
    bakeFrog(`${prefix}frog`, pal, 'idle');
    for (const [frame, pose] of Object.entries(frogFrames)) {
      bakeFrog(`${prefix}frog-${frame}`, pal, pose);
    }
  }

  // Rival frogs: the same shape in other colours, walking and hopping.
  const rivals = [
    { body: 0x8c9a4c, dark: 0x3d4a1e, light: 0xc9a24a, leg: 0x6f8038 },
    { body: 0x6f8fb0, dark: 0x2c4257, light: 0xa8cfe8, leg: 0x54769a },
    { body: 0xb07a4a, dark: 0x5a3518, light: 0xe0a878, leg: 0x946038 }
  ];
  rivals.forEach((pal, i) => {
    bakeFrog(`rival-${i}-0`, pal, 'walk0');
    bakeFrog(`rival-${i}-1`, pal, 'walk1');
    bakeFrog(`rival-${i}-2`, pal, 'hop');
  });
  bakeFrog('rival', rivals[0], 'idle');

  // Snakes, three frames of the same wave.
  bake('snake-0', 64, 18, (d) => drawSnake(d, 0));
  bake('snake-1', 64, 18, (d) => drawSnake(d, 2.1));
  bake('snake-2', 64, 18, (d) => drawSnake(d, 4.2));
  bake('snake', 64, 18, (d) => drawSnake(d, 0));

  // Gators, tail swaying either way.
  bake('gator-0', 120, 56, (d) => drawGator(d, 6));
  bake('gator-1', 120, 56, (d) => drawGator(d, -6));
  bake('gator', 120, 56, (d) => drawGator(d, 6));

  // Bugs.
  bake('mosquito-0', 20, 20, (d) => drawMosquito(d, true));
  bake('mosquito-1', 20, 20, (d) => drawMosquito(d, false));
  bake('mosquito', 20, 20, (d) => drawMosquito(d, true));
  bake('fly-0', 20, 20, (d) => drawFly(d, true));
  bake('fly-1', 20, 20, (d) => drawFly(d, false));
  bake('fly', 20, 20, (d) => drawFly(d, true));
  bake('dragonfly-0', 46, 18, (d) => drawDragonfly(d, true));
  bake('dragonfly-1', 46, 18, (d) => drawDragonfly(d, false));
  bake('dragonfly', 46, 18, (d) => drawDragonfly(d, true));
  bake('firefly-0', 18, 18, (d) => drawFirefly(d, true));
  bake('firefly-1', 18, 18, (d) => drawFirefly(d, false));
  bake('firefly', 18, 18, (d) => drawFirefly(d, true));
  bake('leech-0', 34, 14, (d) => drawLeech(d, 0));
  bake('leech-1', 34, 14, (d) => drawLeech(d, 1.6));
  bake('leech', 34, 14, (d) => drawLeech(d, 0));

  // Birds and turtles.
  bake('duck-0', 48, 52, (d) => drawDuck(d, 0));
  bake('duck-1', 48, 52, (d) => drawDuck(d, 1.6));
  bake('duck', 48, 52, (d) => drawDuck(d, 0));
  bake('duckling-0', 24, 24, (d) => drawDuckling(d, 0));
  bake('duckling-1', 24, 24, (d) => drawDuckling(d, 1.2));
  bake('duckling', 24, 24, (d) => drawDuckling(d, 0));
  bake('heron', 48, 66, (d) => drawHeron(d));
  bake('turtle', 52, 46, (d) => drawTurtle(d));

  // The bullfrog: the same frog drawn larger, darker and warty. It is the boss.
  // It has a set of poses too, so its legs move as it walks, swims and leaps.
  const bullPal = { body: 0x4f7a2c, dark: 0x24340f, light: 0x7f9a3e, leg: 0x3d6122 };
  const warts = (d) => {
    d.fillStyle(0x6b4a22, 0.85);
    for (let i = 0; i < 11; i++) {
      d.fillCircle(Phaser.Math.Between(26, 58), Phaser.Math.Between(34, 68), Phaser.Math.Between(2, 4));
    }
  };
  const bakeBull = (key, pose) => {
    bake(key, 124, 124, (d) => {
      d.save();
      d.translateCanvas(20, 20);
      drawFrog(d, bullPal, pose, 1.5);
      warts(d);
      d.restore();
    });
  };
  bakeBull('bullfrog', 'idle');
  bakeBull('bullfrog-walk-0', 'walk0');
  bakeBull('bullfrog-walk-1', 'walk1');
  bakeBull('bullfrog-crouch', 'crouch');
  bakeBull('bullfrog-hop', 'hop');
  bakeBull('bullfrog-swim-0', 'swim0');
  bakeBull('bullfrog-swim-1', 'swim1');

  // A cypress tree: roots and a trunk, under a layered crown.
  bake('tree', 120, 140, (d) => {
    d.fillStyle(0x08130c, 0.35);
    d.fillEllipse(60, 126, 76, 20);
    // Trunk with roots.
    d.fillStyle(0x3b2a1a, 1);
    d.fillRoundedRect(52, 78, 16, 48, 6);
    d.fillStyle(0x4a3624, 1);
    d.fillEllipse(60, 80, 20, 10);
    d.lineStyle(2, 0x2b1d11, 0.9);
    d.lineBetween(56, 84, 56, 122);
    d.lineBetween(64, 84, 64, 122);
    d.fillStyle(0x3b2a1a, 1);
    d.fillTriangle(52, 120, 40, 132, 58, 124);
    d.fillTriangle(68, 120, 80, 132, 62, 124);
    // Crown: dark base, then layered clumps, then lit leaves on top.
    d.fillStyle(0x24401e, 1);
    d.fillCircle(60, 54, 44);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      d.fillStyle(i % 3 === 0 ? 0x33552a : i % 3 === 1 ? 0x2b4a23 : 0x3d6330, 1);
      d.fillCircle(60 + Math.cos(a) * 27, 54 + Math.sin(a) * 25, 15 + (i % 3) * 3);
    }
    d.fillStyle(0x4a7a38, 0.95);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.5;
      d.fillEllipse(60 + Math.cos(a) * 17, 46 + Math.sin(a) * 15, 15, 10);
    }
    d.fillStyle(0x5d8f45, 0.9);
    d.fillEllipse(52, 40, 14, 9);
    d.lineStyle(2, 0x1a2f16, 0.7);
    d.strokeCircle(60, 54, 44);
  });

  // A leafy bush the frog can sink into.
  bake('bush', 92, 84, (d) => {
    d.fillStyle(0x0d1c0b, 0.4);
    d.fillEllipse(46, 74, 66, 16);
    d.fillStyle(0x24461e, 1);
    d.fillCircle(46, 44, 34);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      d.fillStyle(i % 3 === 0 ? 0x4a7d38 : i % 3 === 1 ? 0x37602c : 0x548c3e, 1);
      d.fillCircle(46 + Math.cos(a) * 24, 44 + Math.sin(a) * 21, 12 + (i % 3) * 3);
    }
    // Lit leaf tips on top.
    d.fillStyle(0x74b052, 0.95);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      d.fillEllipse(46 + Math.cos(a) * 15, 36 + Math.sin(a) * 12, 13, 8);
    }
    d.fillStyle(0x24461e, 1);
    d.fillCircle(46, 44, 11);
    d.lineStyle(2, 0x14280f, 0.85);
    d.strokeCircle(46, 44, 34);
  });

  // Reeds: blades and a cattail.
  bake('reed', 24, 66, (d) => {
    d.lineStyle(2.5, 0x6f8a36, 1);
    d.lineBetween(6, 66, 3, 10);
    d.lineBetween(12, 66, 12, 4);
    d.lineBetween(18, 66, 21, 10);
    d.lineStyle(2, 0x9bb85a, 1);
    d.lineBetween(12, 44, 3, 30);
    d.lineBetween(12, 50, 21, 34);
    d.fillStyle(0x7a5a2a, 1);
    d.fillRoundedRect(9, 3, 6, 18, 3);
    d.fillStyle(0x8f6b34, 1);
    d.fillRoundedRect(10, 4, 2, 16, 1);
  });

  // A lily pad with its notch and veins.
  bake('lilypad', 48, 48, (d) => {
    d.fillStyle(0x3d8f3a, 1);
    d.fillCircle(24, 24, 21);
    d.fillStyle(0x58b04e, 0.55);
    d.fillCircle(20, 19, 12);
    d.fillStyle(0x2a6a2a, 1);
    d.fillTriangle(24, 24, 44, 14, 44, 34);
    d.lineStyle(1.2, 0x2a6a2a, 0.7);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      d.lineBetween(24, 24, 24 + Math.cos(a) * 19, 24 + Math.sin(a) * 19);
    }
    d.lineStyle(2, 0x1f4f22, 0.9);
    d.strokeCircle(24, 24, 21);
  });

  bake('lotus', 18, 18, (d) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      d.fillStyle(0xf6b7d2, 1);
      d.fillEllipse(9 + Math.cos(a) * 3, 9 + Math.sin(a) * 3, 8, 6);
    }
    d.fillStyle(GOLD, 1);
    d.fillCircle(9, 9, 2.6);
  });

  bake('fog', 256, 160, (d) => {
    d.fillStyle(0xbfd8c8, 0.09);
    for (let i = 0; i < 12; i++) {
      d.fillCircle(Phaser.Math.Between(60, 196), Phaser.Math.Between(50, 110), Phaser.Math.Between(36, 70));
    }
  });

  // A gem dropped by a slain creature.
  bake('gem', 18, 18, (d) => {
    d.fillStyle(0x2fb691, 1);
    d.fillTriangle(9, 2, 16, 9, 9, 16);
    d.fillTriangle(9, 2, 2, 9, 9, 16);
    d.fillStyle(0x9ef2d4, 0.9);
    d.fillTriangle(9, 4, 13, 9, 9, 10);
    d.lineStyle(1.5, 0x0e6b52, 1);
    d.strokeTriangle(9, 2, 16, 9, 9, 16);
    d.strokeTriangle(9, 2, 2, 9, 9, 16);
  });

  // A fallen log seen from above.
  bake('log', 96, 34, (d) => {
    d.fillStyle(0x0d1c0b, 0.3);
    d.fillEllipse(48, 26, 92, 10);
    d.fillStyle(0x6b5133, 1);
    d.fillRoundedRect(2, 7, 92, 20, 9);
    d.fillStyle(0x86663f, 0.8);
    d.fillRoundedRect(7, 10, 82, 7, 4);
    d.lineStyle(1.5, 0x4a3622, 0.7);
    for (let i = 0; i < 5; i++) d.lineBetween(16 + i * 15, 10, 20 + i * 15, 24);
    d.fillStyle(0x4a3622, 1);
    d.fillEllipse(8, 17, 13, 21);
    d.fillEllipse(88, 17, 13, 21);
    d.fillStyle(0xa08350, 1);
    d.fillEllipse(8, 17, 6, 10);
    d.fillEllipse(88, 17, 6, 10);
    d.lineStyle(1.5, 0x8a7040, 0.9);
    d.strokeEllipse(88, 17, 6, 10);
    d.lineStyle(2, 0x3a2a18, 1);
    d.strokeRoundedRect(2, 7, 92, 20, 9);
  });

  // A lily flower in bloom: white petals round a gold heart, with a soft halo.
  bake('bloom', 36, 36, (d) => {
    d.fillStyle(0xf6fbff, 0.22);
    d.fillCircle(18, 18, 17);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      d.fillStyle(i % 2 ? 0xf2f8ff : 0xffffff, 0.95);
      d.fillEllipse(18 + Math.cos(a) * 7, 18 + Math.sin(a) * 7, 12, 8);
    }
    d.fillStyle(0xffffff, 1);
    d.fillCircle(18, 18, 5);
    d.fillStyle(GOLD, 1);
    d.fillCircle(18, 18, 3);
  });

  // The firefly lure: a bright lantern-bug the frog carries ahead of it.
  bake('lure', 32, 32, (d) => {
    d.fillStyle(0xfff27a, 0.1);
    d.fillCircle(16, 16, 16);
    d.fillStyle(0xfff27a, 0.2);
    d.fillCircle(16, 16, 11);
    d.fillStyle(0xfff27a, 0.45);
    d.fillCircle(16, 17, 7);
    d.fillStyle(0xdff0ff, 0.5);
    d.fillEllipse(9, 9, 8, 5);
    d.fillEllipse(23, 9, 8, 5);
    d.fillStyle(0x2a2a1a, 1);
    d.fillEllipse(16, 12, 6, 8);
    d.lineStyle(1, 0x2a2a1a, 1);
    d.lineBetween(16, 8, 16, 5);
    d.fillStyle(0xfffbe0, 1);
    d.fillCircle(16, 18, 4);
    d.fillStyle(0xfff27a, 0.8);
    d.fillCircle(16, 18, 6);
  });

  // The collider for a tree is a small invisible trunk patch.
  bake('trunk', 40, 40, (d) => {
    d.fillStyle(0x3b2a1a, 1);
    d.fillCircle(20, 20, 16);
  });

  g.destroy();
}

// Every looping animation the creatures use, built from the baked frames. A set
// whose textures are missing is skipped rather than breaking the boot, and the
// keys that were built are listed in ANIMS so the creatures can ask.
export const ANIMS = new Set();

export function makeAnims(scene) {
  const sets = {
    'frog-hop': ['frog-hop-0', 'frog-hop-1', 'frog-hop-2'],
    'frog-walk': ['frog-walk-0', 'frog-walk-1'],
    'frog-swim': ['frog-swim-0', 'frog-swim-1'],
    'blue-frog-hop': ['blue-frog-hop-0', 'blue-frog-hop-1', 'blue-frog-hop-2'],
    'blue-frog-walk': ['blue-frog-walk-0', 'blue-frog-walk-1'],
    'blue-frog-swim': ['blue-frog-swim-0', 'blue-frog-swim-1'],
    'brown-frog-hop': ['brown-frog-hop-0', 'brown-frog-hop-1', 'brown-frog-hop-2'],
    'brown-frog-walk': ['brown-frog-walk-0', 'brown-frog-walk-1'],
    'brown-frog-swim': ['brown-frog-swim-0', 'brown-frog-swim-1'],
    'bullfrog-walk': ['bullfrog-walk-0', 'bullfrog-walk-1'],
    'bullfrog-swim': ['bullfrog-swim-0', 'bullfrog-swim-1'],
    'rival-hop-0': ['rival-0-0', 'rival-0-1', 'rival-0-2'],
    'rival-hop-1': ['rival-1-0', 'rival-1-1', 'rival-1-2'],
    'rival-hop-2': ['rival-2-0', 'rival-2-1', 'rival-2-2'],
    'snake-slither': ['snake-0', 'snake-1', 'snake-2'],
    'gator-swim': ['gator-0', 'gator-1'],
    'mosquito-hover': ['mosquito-0', 'mosquito-1'],
    'fly-flap': ['fly-0', 'fly-1'],
    'dragonfly-flap': ['dragonfly-0', 'dragonfly-1'],
    'firefly-flap': ['firefly-0', 'firefly-1'],
    'leech-squirm': ['leech-0', 'leech-1'],
    'duck-paddle': ['duck-0', 'duck-1'],
    'duckling-paddle': ['duckling-0', 'duckling-1']
  };
  const rates = {
    'frog-hop': 14,
    'frog-walk': 7,
    'frog-swim': 8,
    'blue-frog-hop': 14,
    'blue-frog-walk': 7,
    'blue-frog-swim': 8,
    'brown-frog-hop': 14,
    'brown-frog-walk': 7,
    'brown-frog-swim': 8,
    'bullfrog-walk': 4,
    'bullfrog-swim': 3,
    'rival-hop-0': 6,
    'rival-hop-1': 6,
    'rival-hop-2': 6,
    'snake-slither': 6,
    'gator-swim': 3,
    'mosquito-hover': 14,
    'fly-flap': 22,
    'dragonfly-flap': 26,
    'firefly-flap': 8,
    'leech-squirm': 4,
    'duck-paddle': 3,
    'duckling-paddle': 5
  };
  for (const [key, frames] of Object.entries(sets)) {
    if (!frames.every((f) => scene.textures.exists(f))) continue;
    scene.anims.create({
      key,
      frames: frames.map((f) => ({ key: f })),
      frameRate: rates[key] || 8,
      repeat: -1
    });
    ANIMS.add(key);
  }
}
