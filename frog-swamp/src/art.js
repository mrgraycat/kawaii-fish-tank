// The swamp's art. Every sprite and ground tile is drawn here with Graphics and
// baked into a texture once, at boot. Nothing is loaded from disk.
//
// Creatures that move are baked as a few frames under keys like `snake-0`,
// `snake-1`, and makeAnims() below turns each set into a looping animation.
import { TILE } from './world.js';
import { SKINS } from './skins.js';

const FROG = 0x6cc23e;
const FROG_DARK = 0x2f6b22;
const FROG_LIGHT = 0xb7e26a;
const GOLD = 0xf2c230;

// Snakes and crocodiles come in a few skins each, so no two of them look alike.
// The colours are the ones the animals really wear: olive, grey-brown and slate
// for the snakes, olive, grey and dry-season brown for the crocodiles.
const SNAKES = [
  { body: 0x8a9a38, band: 0x5f6f24, dark: 0x232b12, light: 0xd7d86a, head: 0xb9c24e, eye: 0xc9a24a },
  { body: 0x7a6a3a, band: 0x564a26, dark: 0x211a0e, light: 0xc9b070, head: 0x9a8a4a, eye: 0xc9a24a },
  { body: 0x56684a, band: 0x37452f, dark: 0x161f16, light: 0xa8b88a, head: 0x76885c, eye: 0xd8b44a }
];
const GATORS = [
  { back: 0x3f5330, side: 0x33452a, dark: 0x121a0c, light: 0x7a9a52, scute: 0x1f2b14, tooth: 0xefe8cc, eye: 0xc9a24a },
  { back: 0x4a544c, side: 0x39423b, dark: 0x151a18, light: 0x84948a, scute: 0x222a26, tooth: 0xe6ece6, eye: 0xd8b44a },
  { back: 0x5e5030, side: 0x463a22, dark: 0x1c150b, light: 0x99814f, scute: 0x2a2212, tooth: 0xf0ead2, eye: 0xc9a24a }
];
// Turtles wear a few shells too: olive, brown and a dark river green.
const TURTLES = [
  { shell: 0x4a5a3a, scute: 0x37452a, skin: 0x6f8452, dark: 0x1c2414, eye: 0xc9a24a },
  { shell: 0x6b4f2e, scute: 0x4a351c, skin: 0x8a6a4a, dark: 0x241a0e, eye: 0xd8b44a },
  { shell: 0x2f4a44, scute: 0x1f332f, skin: 0x466a5f, dark: 0x121c1a, eye: 0xc9a24a }
];

// The ground's palettes. Neighbouring grounds are kept close in tone and hue so
// where one meets another the change reads as a soft shift rather than a line.
// The water also has its own floor showing through it, the silt of the shallows,
// and the light of the sky caught on its surface.
const GROUND = {
  mud: { base: [0x584734, 0x594935, 0x574633, 0x5a4a36], speck: 0x40301f, light: 0x7a6448, dark: 0x35281a, wet: 0x3b3324, ripples: 0 },
  moss: { base: [0x4c5f30, 0x4d6031, 0x4b5e2f, 0x4e6133], speck: 0x33421c, light: 0x6f8a46, dark: 0x2b3a1a, wet: 0x3f5230, ripples: 0 },
  shallow: { base: [0x3c6d63, 0x3d6e64, 0x3b6c62, 0x3e6f65], speck: 0x2c5a52, light: 0x74a89a, dark: 0x23463f, glint: 0xd6f2ea, silt: 0x6f6a48, ripples: 6 },
  deep: { base: [0x2a5560, 0x2b5661, 0x29545f, 0x2c5762], speck: 0x1c4250, light: 0x3f7d8c, dark: 0x17333c, glint: 0xa8dce8, silt: 0x2f5048, ripples: 6 }
};

// A soft white glow, fading out from its middle, which takes its colour from a
// tint: a few hundred of them are washed over the ground, so the tiles flow into
// one another instead of reading as a grid of squares.
function hazeCanvas() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const d = cv.getContext('2d');
  const g = d.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  d.fillStyle = g;
  d.fillRect(0, 0, 128, 128);
  return cv;
}

// A colour as a CSS hex string, for the canvas API.
const css = (c) => `#${c.toString(16).padStart(6, '0')}`;

// A ground tile drawn on a canvas so its edges can be feathered. The scene draws
// the tiles slightly larger than a cell, so the soft edges of neighbours overlap
// and the colours bleed into one another instead of meeting at a hard seam.
//
// Each kind of ground carries its own detail: the water deepens and shallows in
// patches, its surface broken by wavelets, the light of the sky and rings where
// something has touched it; the mud has damp hollows, cracks and pebbles; and the
// moss is clumped, with fine blades of grass standing over it.
function tileCanvas(p, v, type) {
  const cv = document.createElement('canvas');
  cv.width = TILE;
  cv.height = TILE;
  const d = cv.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const patch = (x, y, r, col, alpha) => {
    const g = d.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(col));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.globalAlpha = alpha;
    d.fillStyle = g;
    d.fillRect(x - r, y - r, r * 2, r * 2);
    d.globalAlpha = 1;
  };

  d.fillStyle = css(p.base[v]);
  d.fillRect(0, 0, TILE, TILE);

  if (type === 'deep' || type === 'shallow') {
    // The water deepens and shallows: a floor of it, seen through the surface.
    for (let i = 0; i < 6; i++) {
      patch(rnd(0, TILE), rnd(0, TILE), rnd(26, 66), i % 2 ? p.dark : p.light, rnd(0.07, 0.16));
    }
    // In the shallows the silt of the bottom shows through the water.
    if (type === 'shallow') {
      for (let i = 0; i < 4; i++) {
        patch(rnd(0, TILE), rnd(0, TILE), rnd(16, 40), p.silt, rnd(0.08, 0.18));
      }
      d.fillStyle = css(p.silt);
      for (let i = 0; i < 10; i++) {
        d.globalAlpha = rnd(0.1, 0.28);
        d.beginPath();
        d.ellipse(rnd(0, TILE), rnd(0, TILE), rnd(2, 5), rnd(1.5, 3.5), rnd(0, 3), 0, Math.PI * 2);
        d.fill();
      }
    } else {
      // In the deep water a darker bed of it lies well below the surface.
      for (let i = 0; i < 3; i++) {
        patch(rnd(0, TILE), rnd(0, TILE), rnd(20, 48), p.silt, rnd(0.05, 0.12));
      }
    }
    // Wavelets: the short crests of small waves, lit along their tops.
    d.strokeStyle = css(p.light);
    for (let i = 0; i < 12; i++) {
      d.globalAlpha = rnd(0.07, 0.18);
      d.lineWidth = rnd(1, 1.8);
      d.beginPath();
      d.ellipse(rnd(0, TILE), rnd(0, TILE), rnd(9, 26), rnd(2.5, 5), rnd(-0.4, 0.4), 0.3, Math.PI - 0.3);
      d.stroke();
    }
    // The light of the sky, caught in little specks on the water.
    d.fillStyle = css(p.glint);
    for (let i = 0; i < 9; i++) {
      d.globalAlpha = rnd(0.1, 0.26);
      d.beginPath();
      d.ellipse(rnd(0, TILE), rnd(0, TILE), rnd(1, 3), rnd(0.6, 1.6), rnd(0, 3), 0, Math.PI * 2);
      d.fill();
    }
    d.globalAlpha = 1;
    // Rings where something touched the water, and the light about them.
    d.strokeStyle = css(p.light);
    for (let i = 0; i < (p.ripples || 0); i++) {
      d.globalAlpha = rnd(0.1, 0.2);
      d.lineWidth = 1.2;
      d.beginPath();
      d.ellipse(rnd(10, TILE - 10), rnd(10, TILE - 10), rnd(7, 13), rnd(3, 5), 0, 0, Math.PI * 2);
      d.stroke();
    }
    d.globalAlpha = 1;
  } else if (type === 'mud') {
    // Damp hollows sunk into the mud, and the cracks of the mud dried about them.
    for (let i = 0; i < 5; i++) {
      patch(rnd(0, TILE), rnd(0, TILE), rnd(18, 44), p.wet, rnd(0.12, 0.24));
    }
    d.strokeStyle = css(p.dark);
    d.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      d.globalAlpha = rnd(0.16, 0.34);
      let x = rnd(0, TILE);
      let y = rnd(0, TILE);
      d.beginPath();
      d.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += rnd(-8, 8);
        y += rnd(4, 11);
        d.lineTo(x, y);
      }
      d.stroke();
    }
    d.globalAlpha = 1;
    // Pebbles, each with a lit top of its own.
    for (let i = 0; i < 8; i++) {
      const x = rnd(0, TILE);
      const y = rnd(0, TILE);
      const rx = rnd(2, 4.5);
      const ry = rnd(1.6, 3.2);
      const a = rnd(0, Math.PI);
      d.fillStyle = css(p.speck);
      d.globalAlpha = rnd(0.35, 0.65);
      d.beginPath();
      d.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
      d.fill();
      d.fillStyle = css(p.light);
      d.globalAlpha = 0.28;
      d.beginPath();
      d.ellipse(x - rx * 0.2, y - ry * 0.4, rx * 0.5, ry * 0.5, a, 0, Math.PI * 2);
      d.fill();
    }
    d.globalAlpha = 1;
  } else {
    // Clumps of moss, dark under their lit tops.
    for (let i = 0; i < 7; i++) {
      patch(rnd(0, TILE), rnd(0, TILE), rnd(20, 46), i % 2 ? p.dark : p.light, rnd(0.07, 0.17));
    }
    // Fine blades of grass standing over it, in every shade of the moss.
    for (let i = 0; i < 34; i++) {
      const x = rnd(0, TILE);
      const y = rnd(0, TILE);
      const h = rnd(3, 8);
      d.strokeStyle = css(Math.random() < 0.5 ? p.light : p.speck);
      d.globalAlpha = rnd(0.16, 0.4);
      d.lineWidth = 1;
      d.beginPath();
      d.moveTo(x, y + h);
      d.quadraticCurveTo(x + rnd(-2, 2), y + h * 0.5, x + rnd(-4, 4), y);
      d.stroke();
    }
    d.globalAlpha = 1;
  }

  // Fine speckles of grit over the whole tile.
  d.fillStyle = css(p.speck);
  for (let i = 0; i < 26; i++) {
    d.globalAlpha = 0.18 + Math.random() * 0.22;
    d.beginPath();
    d.arc(Math.random() * TILE, Math.random() * TILE, 0.8 + Math.random() * 2.2, 0, Math.PI * 2);
    d.fill();
  }
  d.globalAlpha = 1;

  // The feather: the outer band of the tile fades to nothing, and it is wider
  // than a seam so neighbouring grounds melt into one another. It is still kept
  // narrower than half the overlap the scene draws with, so at every seam one tile
  // is solid under the other's fade: no gap, just a soft blend.
  const f = 12;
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

// A frog from directly above, facing up: a broad rounded head at the front of a
// teardrop body, with its back showing — never its belly — a lit stripe down the
// spine with darker spots either side of it, two eye bumps standing out past the
// head, and its legs folded out beside the body. `k` scales the whole drawing, so
// the bullfrog is the same frog drawn larger.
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
  // A leaping frog is stretched out down its length; a gathered one is drawn in.
  const stretch = pose === 'hop' ? 1.08 : pose === 'crouch' ? 0.95 : 1;
  const head = { x: cx, y: u(18), rx: u(13.5), ry: u(10.5) * stretch };
  const body = { x: cx, y: u(35), rx: u(11), ry: u(16) * stretch };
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

  // The back legs, folded in a Z beside the rump: a hip under the body, a knee
  // out to the side, and an ankle brought back in, each with a webbed fan of toes
  // on the end. [hip x, hip y, knee x, knee y, ankle x, ankle y, the way the
  // foot faces], where x is out from the middle of the frog and y down from the
  // top.
  const leg = pal.leg || pal.body;
  const HIND = {
    // At rest: the thighs out and back, the shins folded in again.
    idle: [9, 34, 19, 41, 11, 48, 1.15],
    // A crawl: one leg pushing back, the other drawn forward.
    push: [9, 35, 19, 44, 12, 51, 1.45],
    draw: [9, 33, 16, 30, 12, 39, 0.7],
    // Gathered in, about to push off.
    crouch: [9, 35, 18, 41, 10, 46, 1.0],
    // Kicked out behind, in the air.
    hop: [9, 36, 17, 47, 14, 54, 2.0],
    // Swimming: both feet sculled wide, then drawn back in together.
    kick: [9, 35, 19, 45, 15, 52, 1.8],
    tuck: [9, 34, 20, 38, 11, 46, 1.05]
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

  // The front legs, short and held forward beside the head, which step with the
  // crawl and brace on the hop. [hip x, hip y, elbow x, elbow y, wrist x,
  // wrist y, foot facing]
  const FRONT = {
    idle: [11, 21, 15, 25, 13, 29, -0.45],
    step: [11, 20, 15, 24, 14, 27, -0.6],
    brace: [11, 22, 15, 26, 12, 30, -0.3],
    hop: [11, 20, 16, 24, 14, 28, -0.7]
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

  // The back, and the pattern the frog's skin wears over it: a lit stripe down
  // the spine with darker spots either side of it, so the back reads as the back
  // seen from above and the way it faces is plain.
  d.fillStyle(pal.light, 0.42);
  d.fillEllipse(cx, u(30), u(6.5), u(26) * stretch);
  d.fillEllipse(cx, u(18), u(4.5), u(9));
  const pattern = pal.pattern || 'spots';
  if (pattern === 'blotch') {
    // Broad dark patches over the back, half sunk into its sides.
    d.fillStyle(dark, 0.5);
    d.fillEllipse(cx - u(6), u(28), u(8), u(11));
    d.fillEllipse(cx + u(6), u(36), u(7), u(9));
    d.fillEllipse(cx + u(1), u(43), u(6), u(6));
  } else if (pattern === 'stripes') {
    // Pale bands across the back, from one flank to the other.
    d.lineStyle(u(2.2), pal.light, 0.7);
    for (let i = 0; i < 4; i++) {
      const y = u(25) + i * u(6);
      d.lineBetween(cx - u(9.5), y, cx + u(9.5), y);
    }
  } else if (pattern === 'chevron') {
    // Dark chevrons down the back, pointing away from the head.
    d.lineStyle(u(2.2), dark, 0.6);
    for (let i = 0; i < 3; i++) {
      const y = u(26) + i * u(7);
      d.lineBetween(cx - u(8.5), y, cx, y + u(5));
      d.lineBetween(cx + u(8.5), y, cx, y + u(5));
    }
  } else if (pattern === 'crown') {
    // The gold of the swamp's boss, lit along the ridge of its back.
    d.fillStyle(pal.mark || GOLD, 0.35);
    d.fillEllipse(cx, u(30), u(5), u(24) * stretch);
  } else {
    // The darker spots either side of the lit spine.
    d.fillStyle(dark, 0.42);
    d.fillCircle(cx - u(6.5), u(24), u(2.6));
    d.fillCircle(cx + u(6), u(29), u(2.2));
    d.fillCircle(cx - u(5.5), u(36), u(2.4));
    d.fillCircle(cx + u(4.5), u(42), u(1.9));
    d.fillCircle(cx - u(2.5), u(44), u(1.6));
  }

  // The eye bumps, standing out past the outline of the head, each a frog's eye:
  // a gold iris in a dark rim, lit at its top, with a black pupil turned forward
  // along the aim, so the frog reads as looking where it is going and the lash
  // leaves from between them.
  for (const x of [cx - u(10), cx + u(10)]) {
    d.fillStyle(dark, 0.9);
    d.fillCircle(x, u(10.5), u(6.4));
    d.fillStyle(0xe8b93a, 1);
    d.fillCircle(x, u(10.5), u(5.3));
    d.fillStyle(0xffe07a, 0.9);
    d.fillCircle(x - u(0.4), u(9.4), u(3.4));
    d.fillStyle(0xf2c230, 0.55);
    d.fillCircle(x + u(1.6), u(12), u(2));
    d.fillStyle(0x0b0f08, 1);
    d.fillEllipse(x, u(8.4), u(2.6), u(3.4));
    d.fillStyle(0xfffbe8, 0.85);
    d.fillCircle(x - u(1.2), u(7.2), u(0.9));
  }

  // The nostrils, at the very front of the snout.
  d.fillStyle(dark, 0.85);
  d.fillCircle(cx - u(2.6), u(7.8), u(0.9));
  d.fillCircle(cx + u(2.6), u(7.8), u(0.9));

  // The boss of the swamp: a rough warty back, a pale scar across it, and the
  // gold crown on its head, so it reads as a bigger, older frog than the player.
  if (pal.warts) {
    d.fillStyle(pal.light, 0.5);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const x = cx + Math.cos(a) * u(4 + (i % 4) * 1.7);
      const y = u(22) + (i / 14) * u(24) + Math.sin(a) * u(2.4);
      d.fillCircle(x, y, u(1.1 + (i % 3) * 0.5));
    }
  }
  if (pal.scar) {
    d.lineStyle(u(1.6), 0xe0d0a8, 0.55);
    d.lineBetween(cx - u(8), u(25), cx + u(3), u(40));
    d.lineStyle(u(1.2), 0xe0d0a8, 0.4);
    d.lineBetween(cx - u(5), u(28), cx + u(6), u(38));
  }
  if (pal.crown) {
    // The gold crown: a band across the head behind the eyes, with its points
    // standing up over it and a stone in the middle.
    const gold = pal.mark || GOLD;
    d.fillStyle(gold, 1);
    d.fillRoundedRect(cx - u(7), u(14.5), u(14), u(3.8), u(1.6));
    for (let i = 0; i < 3; i++) {
      const x = cx - u(4.4) + i * u(4.4);
      d.fillTriangle(x - u(2), u(15), x + u(2), u(15), x, u(11.4));
    }
    d.fillStyle(0xfff4c0, 1);
    d.fillCircle(cx, u(16.4), u(1.3));
  }
}

// A snake from above, head to the right, its long body waving. `phase` shifts the
// wave so the frames read as a slither, and `pal` gives it its colours. The long
// body, the bands down it and the brow ridges over its eyes read as a snake.
function drawSnake(d, phase, pal) {
  const n = 22;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({ x: 8 + t * 62, y: 13 + Math.sin(t * Math.PI * 2.4 + phase) * 4.4, t });
  }
  // Thick through the middle, thin at the tail and at the neck.
  const width = (t) => 1.4 + Math.sin(t * Math.PI * 0.92) * 4.6;
  // The outline rings the whole snake, a little wider than its body.
  d.fillStyle(pal.dark, 1);
  for (const p of pts) d.fillCircle(p.x, p.y, width(p.t) + 1.5);
  for (const p of pts) {
    d.fillStyle(Math.floor((p.x - 8) / 11) % 2 ? pal.band : pal.body, 1);
    d.fillCircle(p.x, p.y, width(p.t));
  }
  // A lit scale along the ridge of its back.
  d.fillStyle(pal.light, 0.4);
  for (const p of pts) d.fillCircle(p.x, p.y - width(p.t) * 0.5, 1.5);
  // The head, wider than the neck, with a brow ridge over each eye.
  const h = pts[pts.length - 1];
  d.fillStyle(pal.head, 1);
  d.fillEllipse(h.x + 7, h.y, 17, 12);
  d.lineStyle(1.8, pal.dark, 1);
  d.strokeEllipse(h.x + 7, h.y, 17, 12);
  d.fillStyle(pal.head, 1);
  d.fillEllipse(h.x + 6, h.y - 4.4, 8, 4.4);
  d.fillEllipse(h.x + 6, h.y + 4.4, 8, 4.4);
  d.fillStyle(pal.eye, 1);
  d.fillCircle(h.x + 6, h.y - 4.6, 2.3);
  d.fillCircle(h.x + 6, h.y + 4.6, 2.3);
  d.fillStyle(0x0a0d06, 1);
  d.fillEllipse(h.x + 6, h.y - 4.6, 0.9, 2.8);
  d.fillEllipse(h.x + 6, h.y + 4.6, 0.9, 2.8);
  // The tongue, flicking out ahead of it.
  d.lineStyle(1.3, 0xd8566a, 1);
  d.lineBetween(h.x + 15, h.y, h.x + 21, h.y);
  d.lineBetween(h.x + 21, h.y, h.x + 24, h.y - 2.8);
  d.lineBetween(h.x + 21, h.y, h.x + 24, h.y + 2.8);
}

// A crocodile from above, snout to the right and a tail as long as its body to
// the left. `sway` sweeps the tip of the tail from side to side and `pal` gives
// the skin its colours. What makes it read as a crocodile rather than a floating
// log: the long narrow snout with its teeth out along it, the eyes raised high at
// the back of the skull, the rows of scutes down its back and its tail, and the
// four short legs held out to the sides.
function drawGator(d, sway, pal) {
  // The shadow it lies in, and the four legs held out either side of it.
  d.fillStyle(0x07120a, 0.22);
  d.fillEllipse(100, 38, 172, 24);
  // [shoulder x, shoulder y, foot x, foot y]: the legs drawn under the body, so
  // they read as set into it rather than laid on top of it.
  for (const [sx, sy, fx, fy] of [
    [72, 20, 64, 6],
    [72, 44, 64, 58],
    [126, 22, 134, 8],
    [126, 42, 134, 56]
  ]) {
    const out = Math.sign(fy - 32);
    d.lineStyle(11, pal.dark, 1);
    d.lineBetween(sx, sy, fx, fy);
    d.lineStyle(8, pal.side, 1);
    d.lineBetween(sx, sy, fx, fy);
    // The webbed foot, with three claws along its edge.
    d.fillStyle(pal.side, 1);
    d.fillEllipse(fx, fy, 16, 8);
    d.lineStyle(1.8, pal.dark, 1);
    d.strokeEllipse(fx, fy, 16, 8);
    for (let i = -1; i <= 1; i++) {
      d.lineBetween(fx + i * 4.2, fy + out * 2.6, fx + i * 5.6, fy + out * 6.4);
    }
  }

  // The tail: as long as the body, deep at its root and tapering to a tip that
  // sweeps from side to side as it swims, with its crest of scutes over it.
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const x = 64 - i * 6;
    const y = 32 + sway * t * t;
    const w = 26 - i * 2;
    const h = 34 - i * 2.9;
    d.fillStyle(pal.dark, 1);
    d.fillEllipse(x, y, w + 2.6, h + 2.6);
    d.fillStyle(i % 2 ? pal.side : pal.back, 1);
    d.fillEllipse(x, y, w, h);
  }
  d.fillStyle(pal.scute, 0.95);
  for (let i = 1; i < 10; i++) {
    const t = i / 9;
    d.fillCircle(64 - i * 6, 32 + sway * t * t, 2.6 - i * 0.18);
  }

  // The rim of the body, skull and snout drawn first, so their fills cover its
  // inner lines: one silhouette with no seams across the joins.
  d.lineStyle(4.6, pal.dark, 1);
  d.strokeEllipse(98, 32, 80, 38);
  d.strokeEllipse(144, 32, 32, 26);
  d.strokeEllipse(166, 32, 40, 18);
  d.fillStyle(pal.back, 1);
  d.fillEllipse(98, 32, 80, 38);
  d.fillEllipse(144, 32, 32, 26);
  d.fillEllipse(166, 32, 40, 18);

  // The lit ridge down the back, the shaded flanks under it, and the scales.
  d.fillStyle(pal.light, 0.3);
  d.fillEllipse(96, 24, 66, 12);
  d.fillEllipse(164, 28, 30, 6);
  d.fillStyle(pal.side, 0.55);
  d.fillEllipse(104, 43, 62, 12);
  d.fillStyle(pal.dark, 0.18);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 8; i++) {
      d.fillCircle(64 + i * 9 + (r % 2) * 4, 27 + r * 5, 1.5);
    }
  }
  // The rows of scutes either side of the spine.
  d.fillStyle(pal.scute, 0.9);
  for (let i = 0; i < 8; i++) {
    const x = 64 + i * 9;
    d.fillTriangle(x - 3.4, 19, x + 3.4, 19, x, 28);
    d.fillTriangle(x - 3.4, 45, x + 3.4, 45, x, 36);
  }

  // The long jaw either side of the snout, with its teeth pointing in.
  d.lineStyle(1.8, pal.dark, 0.9);
  d.lineBetween(150, 26, 186, 28);
  d.lineBetween(150, 38, 186, 36);
  d.fillStyle(pal.tooth, 0.95);
  for (let i = 0; i < 8; i++) {
    const x = 154 + i * 3.6;
    d.fillTriangle(x, 26.4, x + 2.8, 26.4, x + 1.4, 30.6);
    d.fillTriangle(x, 37.6, x + 2.8, 37.6, x + 1.4, 33.4);
  }

  // The nostrils, on a raised bump at the very tip of the snout.
  d.fillStyle(pal.back, 1);
  d.fillEllipse(183, 32, 10, 12);
  d.lineStyle(2, pal.dark, 1);
  d.strokeEllipse(183, 32, 10, 12);
  d.fillStyle(pal.dark, 0.9);
  d.fillCircle(185, 29, 1.5);
  d.fillCircle(185, 35, 1.5);

  // The eyes, raised high at the back of the skull, each under a brow ridge.
  for (const y of [19, 45]) {
    const up = y < 32 ? -1 : 1;
    d.fillStyle(pal.scute, 0.9);
    d.fillEllipse(140, y + up * 6, 14, 6);
    d.fillStyle(pal.back, 1);
    d.fillCircle(140, y, 7.5);
    d.lineStyle(2, pal.dark, 1);
    d.strokeCircle(140, y, 7.5);
    d.fillStyle(pal.eye, 1);
    d.fillCircle(140, y, 4.2);
    d.fillStyle(0x0a0d06, 1);
    d.fillEllipse(140, y, 1.8, 5.2);
    d.fillStyle(0xffffff, 0.85);
    d.fillCircle(138.6, y - 1.8, 1.3);
  }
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

// A beetle from above, its domed wing cases in one of the swamp's beetle colours,
// with a dark head and six legs. `open` lifts the wing cases a little, so the
// beetle seems to flutter.
const BEETLES = [
  { shell: 0xc23a2a, spot: 0x1b1b1b, dark: 0x2a1410, sheen: 0xf08a6a }, // red
  { shell: 0x2f8a5a, spot: 0x0d2a1c, dark: 0x0d2418, sheen: 0x7fe0a8 }, // jewel green
  { shell: 0x3a5ec2, spot: 0x0c1430, dark: 0x0b1024, sheen: 0x8ab0ff }, // blue
  { shell: 0xb8782a, spot: 0x2a1a08, dark: 0x2a1a08, sheen: 0xf5c77a } // copper
];

function drawBeetle(d, b, open) {
  // The legs, three on each side, stepping in a tripod gait: in one frame the legs
  // on one diagonal reach forward and the others back, and the next frame swaps
  // them, so the beetle visibly walks as it flutters.
  d.lineStyle(1.4, b.dark, 1);
  for (const s of [-1, 1]) {
    [7, 11, 15].forEach((hy, i) => {
      const phase = (i + (s > 0 ? 1 : 0)) % 2;
      const forward = open ? phase === 0 : phase === 1;
      const off = forward ? -2.5 : 2.5;
      const hx = 9 + s * 2.2;
      const kx = 9 + s * 6;
      const fx = 9 + s * 8.6;
      d.lineBetween(hx, hy, kx, hy + off * 0.5);
      d.lineBetween(kx, hy + off * 0.5, fx, hy + off);
      d.fillStyle(b.dark, 1);
      d.fillCircle(fx, hy + off, 0.9);
    });
  }
  // The wing cases. Lifted, the translucent hindwings show out beyond them; closed,
  // the cases lie flat over the body with their seam down the middle.
  if (open) {
    d.fillStyle(0xdff0ff, 0.4);
    d.fillEllipse(9, 11, 18, 11);
    d.fillStyle(b.shell, 1);
    d.fillEllipse(6.2, 11, 6.6, 13.5);
    d.fillEllipse(11.8, 11, 6.6, 13.5);
    d.lineStyle(1.1, b.dark, 1);
    d.strokeEllipse(6.2, 11, 6.6, 13.5);
    d.strokeEllipse(11.8, 11, 6.6, 13.5);
  } else {
    d.fillStyle(b.shell, 1);
    d.fillEllipse(9, 11, 12, 14);
    d.lineStyle(1.2, b.dark, 1);
    d.strokeEllipse(9, 11, 12, 14);
    d.lineBetween(9, 4, 9, 18);
  }
  // Spots on each case, and a lit sheen across the top of them.
  d.fillStyle(b.spot, 0.9);
  d.fillCircle(6, 9, 1.6);
  d.fillCircle(12, 9, 1.6);
  d.fillCircle(6.5, 14, 1.3);
  d.fillCircle(11.5, 14, 1.3);
  d.fillStyle(b.sheen, 0.55);
  d.fillEllipse(6.2, 6.8, 4, 2.4);
  // The head, with two feelers.
  d.fillStyle(b.dark, 1);
  d.fillCircle(9, 4.4, 2.8);
  d.lineStyle(0.9, b.dark, 1);
  d.lineBetween(8, 2.4, 6.4, 0.4);
  d.lineBetween(10, 2.4, 11.6, 0.4);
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

// A snapping turtle from above, head to the right and shell over four legs that
// walk as it goes. `phase` lifts the legs in turn, and `pal` gives it its shell,
// scutes, skin and eye: the colours a snapping turtle wears.
function drawTurtle(d, phase, pal) {
  // The four legs, out at its sides, sliding in and out as it walks.
  const lift = phase ? 2.6 : -2.6;
  for (const [x, y, up] of [[12, 9, 1], [12, 39, 1], [34, 10, -1], [34, 38, -1]]) {
    d.fillStyle(pal.skin, 1);
    d.fillEllipse(x, y + up * lift, 12, 9);
    d.lineStyle(1.5, pal.dark, 1);
    d.strokeEllipse(x, y + up * lift, 12, 9);
    for (let i = -1; i <= 1; i++) {
      const cy = y + up * (lift + 2.6);
      d.lineBetween(x + i * 3, cy, x + i * 4, cy + up * 3);
    }
  }
  // The tail, the head and its hooked beak, out past the shell.
  d.fillStyle(pal.skin, 1);
  d.fillTriangle(8, 24, 2, 20, 2, 28);
  d.fillEllipse(46, 24, 12, 12);
  d.lineStyle(1.5, pal.dark, 1);
  d.strokeEllipse(46, 24, 12, 12);
  d.fillStyle(pal.skin, 1);
  d.fillTriangle(50, 24, 56, 21, 56, 27);
  d.lineStyle(1.4, pal.dark, 1);
  d.lineBetween(46, 27, 54, 25);
  // The eyes, raised at the back of its head.
  for (const y of [19, 29]) {
    d.fillStyle(pal.skin, 1);
    d.fillCircle(43, y, 3.6);
    d.lineStyle(1.2, pal.dark, 1);
    d.strokeCircle(43, y, 3.6);
    d.fillStyle(pal.eye, 1);
    d.fillCircle(43, y, 1.9);
    d.fillStyle(0x0a0d06, 1);
    d.fillCircle(43, y, 0.9);
  }
  // The shell, its scutes over it, and the shaded rim behind them.
  d.fillStyle(pal.shell, 1);
  d.fillEllipse(26, 24 + lift * 0.2, 34, 30);
  d.lineStyle(2, pal.dark, 1);
  d.strokeEllipse(26, 24 + lift * 0.2, 34, 30);
  d.fillStyle(pal.skin, 0.3);
  d.fillEllipse(26, 24 + lift * 0.2, 27, 23);
  d.lineStyle(1.4, pal.scute, 0.95);
  d.strokeEllipse(26, 24 + lift * 0.2, 18, 14);
  d.lineBetween(16, 24 + lift * 0.2, 36, 24 + lift * 0.2);
  d.lineBetween(26, 12 + lift * 0.2, 26, 36 + lift * 0.2);
  d.lineBetween(19, 16 + lift * 0.2, 33, 32 + lift * 0.2);
  d.lineBetween(33, 16 + lift * 0.2, 19, 32 + lift * 0.2);
}

// A heron: long legs, a slim body, a long neck and a dagger beak. `wing` is 0
// when it stands with its wings folded along its sides, 1 with them spread wide
// in flight and 2 halfway through a beat, so the frames read as a flap. Every
// part is ringed, so the bird reads as one shape from above.
function drawHeron(d, wing) {
  const dark = 0x2b2f26;
  // The legs, and the feet it stands on.
  d.lineStyle(2.5, dark, 1);
  d.lineBetween(43, 52, 40, 72);
  d.lineBetween(53, 52, 56, 72);
  d.lineBetween(40, 72, 33, 75);
  d.lineBetween(56, 72, 63, 75);
  // The wings: folded along its sides, or spread wide either side of it.
  for (const side of [-1, 1]) {
    const out = wing === 1 ? 1 : wing === 2 ? 0.55 : 0;
    const x = 48 + side * (10 + 13 * out);
    d.fillStyle(0x8b9aa4, 1);
    d.fillEllipse(x, 46, 11 + 22 * out, 26 - 10 * out);
    d.lineStyle(1.6, dark, 1);
    d.strokeEllipse(x, 46, 11 + 22 * out, 26 - 10 * out);
    // The dark tips of its flight feathers.
    d.fillStyle(0x3a4650, 0.85);
    d.fillEllipse(x + side * (4 + 8 * out), 46, 5 + 12 * out, 10 + 4 * out);
  }
  // The body, and its outline.
  d.fillStyle(0x6c7b86, 1);
  d.fillEllipse(48, 46, 26, 32);
  d.lineStyle(2, dark, 1);
  d.strokeEllipse(48, 46, 26, 32);
  d.fillStyle(0x7f8f9a, 1);
  d.fillEllipse(48, 44, 18, 24);
  // The neck, and its outline.
  d.fillStyle(0x8b9aa4, 1);
  d.fillEllipse(48, 26, 13, 26);
  d.lineStyle(1.8, dark, 1);
  d.strokeEllipse(48, 26, 13, 26);
  // The head, its pale cheek and its outline.
  d.fillStyle(0x8b9aa4, 1);
  d.fillCircle(48, 14, 9);
  d.lineStyle(1.8, dark, 1);
  d.strokeCircle(48, 14, 9);
  d.fillStyle(0xd8d2b8, 1);
  d.fillEllipse(48, 14, 13, 11);
  // The crest, streaming back from the back of its head.
  d.fillStyle(0x3a4650, 0.9);
  d.fillTriangle(42, 20, 54, 20, 48, 27);
  // The dagger beak, and its outline.
  d.fillStyle(0x2b3339, 1);
  d.fillTriangle(48, 0, 43, 12, 53, 12);
  d.lineStyle(1.5, 0x14181c, 1);
  d.lineBetween(48, 0, 43, 12);
  d.lineBetween(48, 0, 53, 12);
  d.fillStyle(0xe8e2c8, 1);
  d.fillCircle(44.6, 13, 2.4);
  d.fillCircle(51.4, 13, 2.4);
  d.fillStyle(0x111111, 1);
  d.fillCircle(44.6, 13, 1.1);
  d.fillCircle(51.4, 13, 1.1);
}

// A tuft of grass, its blades bending this way and that in every shade of green.
function drawGrass(d) {
  for (let i = 0; i < 12; i++) {
    const x = 4 + Math.random() * 20;
    const lean = Math.random() * 7 - 3.5;
    const h = 9 + Math.random() * 15;
    const shade = Math.random();
    d.lineStyle(1.6, shade < 0.34 ? 0x84a04c : shade < 0.68 ? 0x5f7d34 : 0x49632a, 1);
    d.lineBetween(x, 25, x + lean, 25 - h);
  }
}

// A stone, mossy over its top and cracked down one side, with its shadow.
function drawStone(d) {
  d.fillStyle(0x0c1a0f, 0.28);
  d.fillEllipse(22, 28, 34, 10);
  d.fillStyle(0x5c6258, 1);
  d.fillEllipse(22, 20, 32, 20);
  d.lineStyle(1.8, 0x2c322b, 1);
  d.strokeEllipse(22, 20, 32, 20);
  d.fillStyle(0x767c70, 0.9);
  d.fillEllipse(18, 15, 18, 8);
  d.fillStyle(0x4c7a34, 0.9);
  d.fillEllipse(24, 13, 17, 7);
  d.fillStyle(0x6f9c48, 0.8);
  d.fillEllipse(21, 11, 9, 4);
  d.lineStyle(1.2, 0x23281f, 0.85);
  d.lineBetween(24, 16, 30, 27);
}

// A snag: a branch of dead wood half sunk, its bark ringed and a forked limb up.
function drawSnag(d) {
  d.fillStyle(0x0b1710, 0.25);
  d.fillEllipse(28, 23, 46, 8);
  d.lineStyle(9, 0x3f2e1e, 1);
  d.lineBetween(7, 19, 49, 13);
  d.lineStyle(6, 0x5a432c, 1);
  d.lineBetween(8, 19, 48, 13);
  d.lineStyle(5, 0x3f2e1e, 1);
  d.lineBetween(31, 15, 37, 3);
  d.lineStyle(3, 0x5a432c, 1);
  d.lineBetween(31, 15, 37, 3);
  d.lineStyle(3.5, 0x3f2e1e, 1);
  d.lineBetween(19, 17, 13, 6);
  d.lineStyle(2, 0x5a432c, 1);
  d.lineBetween(19, 17, 13, 6);
  d.lineStyle(1.2, 0x2e2113, 0.8);
  for (let i = 0; i < 4; i++) d.lineBetween(15 + i * 9, 16 - i * 0.6, 16 + i * 9, 21 - i * 0.6);
}

// A stand of weed under the water, its fronds bending with the current.
function drawWeed(d) {
  for (let i = 0; i < 8; i++) {
    const x = 5 + i * 4;
    const lean = Math.sin(i * 1.7) * 6;
    const h = 16 + (i % 3) * 9;
    d.lineStyle(1.7, i % 2 ? 0x3f6a44 : 0x577c4c, 0.8);
    d.lineBetween(x, 43, x + lean, 43 - h);
    d.lineStyle(1.2, i % 2 ? 0x6f9a58 : 0x4f7040, 0.7);
    d.lineBetween(x + lean, 43 - h, x + lean * 1.6, 43 - h - 5);
  }
}

export function makeArt(scene) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  const bake = (key, w, h, draw) => {
    g.clear();
    draw(g);
    g.generateTexture(key, w, h);
  };
  // Art is drawn at twice the size it is shown at, and the creatures are placed
  // at half scale: their edges, scales and claws stay sharp when the camera
  // zooms in on them instead of blurring into soft blobs. The frog and the
  // bullfrog are left as they are drawn: their frames are the most detailed in
  // the swamp already, and the frog has a physics body measured in its pixels.
  const DETAIL = 2;
  const bakeDetailed = (key, w, h, draw) => {
    bake(key, w * DETAIL, h * DETAIL, (d) => {
      d.save();
      d.scaleCanvas(DETAIL, DETAIL);
      draw(d);
      d.restore();
    });
  };

  // Ground: feathered tiles, so neighbours blend where they meet. Four variants
  // of each, so the swamp never repeats in an obvious grid, and one soft haze for
  // the colours to be washed over them.
  scene.textures.addCanvas('haze', hazeCanvas());
  for (const [type, p] of Object.entries(GROUND)) {
    for (let v = 0; v < 4; v++) {
      scene.textures.addCanvas(`tile-${type}-${v}`, tileCanvas(p, v, type));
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
  // The player's frog in every skin: each is a colour and a pattern of its own,
  // with the frames of its crawl, its gather, its leap and its paddle. The plain
  // green frog keeps the bare keys (`frog`, `frog-walk-0`), and every other skin
  // bakes its own under its prefix, e.g. `mottled-frog-walk-0`.
  for (const skin of SKINS) {
    bakeFrog(`${skin.prefix}frog`, skin.pal, 'idle');
    for (const [frame, pose] of Object.entries(frogFrames)) {
      bakeFrog(`${skin.prefix}frog-${frame}`, skin.pal, pose);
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

  // Snakes: a few skins, each with two frames of the same slither. Their long
  // bodies are what tells them apart from the leeches.
  SNAKES.forEach((pal, v) => {
    const skin = 'abc'[v];
    bakeDetailed(`snake-${skin}-0`, 96, 26, (d) => drawSnake(d, 0, pal));
    bakeDetailed(`snake-${skin}-1`, 96, 26, (d) => drawSnake(d, 2.1, pal));
    bakeDetailed(`snake-${skin}`, 96, 26, (d) => drawSnake(d, 0, pal));
  });

  // Crocodiles: a few skins, with the long tail sweeping either way and straight.
  GATORS.forEach((pal, v) => {
    const skin = 'abc'[v];
    [10, 0, -10].forEach((sway, i) => {
      bakeDetailed(`gator-${skin}-${i}`, 190, 64, (d) => drawGator(d, sway, pal));
    });
    bakeDetailed(`gator-${skin}`, 190, 64, (d) => drawGator(d, 10, pal));
  });

  // Bugs and the rest of the swamp's life, drawn in detail for the same reason.
  bakeDetailed('mosquito-0', 20, 20, (d) => drawMosquito(d, true));
  bakeDetailed('mosquito-1', 20, 20, (d) => drawMosquito(d, false));
  bakeDetailed('mosquito', 20, 20, (d) => drawMosquito(d, true));
  bakeDetailed('fly-0', 20, 20, (d) => drawFly(d, true));
  bakeDetailed('fly-1', 20, 20, (d) => drawFly(d, false));
  bakeDetailed('fly', 20, 20, (d) => drawFly(d, true));
  bakeDetailed('dragonfly-0', 46, 18, (d) => drawDragonfly(d, true));
  bakeDetailed('dragonfly-1', 46, 18, (d) => drawDragonfly(d, false));
  bakeDetailed('dragonfly', 46, 18, (d) => drawDragonfly(d, true));
  bakeDetailed('firefly-0', 18, 18, (d) => drawFirefly(d, true));
  bakeDetailed('firefly-1', 18, 18, (d) => drawFirefly(d, false));
  bakeDetailed('firefly', 18, 18, (d) => drawFirefly(d, true));
  // Beetles come in a few colours, each with two frames of its wing cases lifting
  // and settling, so it flutters as it crawls and flies.
  BEETLES.forEach((b, v) => {
    bakeDetailed(`beetle-${v}-0`, 28, 28, (d) => drawBeetle(d, b, true));
    bakeDetailed(`beetle-${v}-1`, 28, 28, (d) => drawBeetle(d, b, false));
    bakeDetailed(`beetle-${v}`, 28, 28, (d) => drawBeetle(d, b, true));
  });
  bakeDetailed('leech-0', 34, 14, (d) => drawLeech(d, 0));
  bakeDetailed('leech-1', 34, 14, (d) => drawLeech(d, 1.6));
  bakeDetailed('leech', 34, 14, (d) => drawLeech(d, 0));

  // Birds and turtles.
  bakeDetailed('duck-0', 48, 52, (d) => drawDuck(d, 0));
  bakeDetailed('duck-1', 48, 52, (d) => drawDuck(d, 1.6));
  bakeDetailed('duck', 48, 52, (d) => drawDuck(d, 0));
  bakeDetailed('duckling-0', 24, 24, (d) => drawDuckling(d, 0));
  bakeDetailed('duckling-1', 24, 24, (d) => drawDuckling(d, 1.2));
  bakeDetailed('duckling', 24, 24, (d) => drawDuckling(d, 0));
  // Herons: standing with the wings folded, and two frames of their flight.
  bakeDetailed('heron', 96, 76, (d) => drawHeron(d, 0));
  bakeDetailed('heron-0', 96, 76, (d) => drawHeron(d, 1));
  bakeDetailed('heron-1', 96, 76, (d) => drawHeron(d, 2));
  // Turtles: a few shells, each with two frames of its slow walk.
  TURTLES.forEach((pal, v) => {
    const skin = 'abc'[v];
    bakeDetailed(`turtle-${skin}-0`, 58, 48, (d) => drawTurtle(d, 0, pal));
    bakeDetailed(`turtle-${skin}-1`, 58, 48, (d) => drawTurtle(d, 1, pal));
    bakeDetailed(`turtle-${skin}`, 58, 48, (d) => drawTurtle(d, 0, pal));
  });

  // The bullfrog: the same frog from above, drawn larger and darker olive, with
  // a rough warty back, a pale scar across it and a gold crown on its head, so it
  // reads as a bigger, older frog than the player. It has the same set of poses,
  // so its legs move as it walks, swims and leaps.
  const bullPal = {
    body: 0x4a6a26,
    dark: 0x1f2c0c,
    light: 0x7f9a3e,
    leg: 0x3a5a1e,
    pattern: 'blotch',
    mark: GOLD,
    warts: true,
    scar: true,
    crown: true
  };
  const bakeBull = (key, pose) => {
    bake(key, 124, 124, (d) => {
      d.save();
      d.translateCanvas(20, 20);
      drawFrog(d, bullPal, pose, 1.5);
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

  // Trees, in a few kinds, so the swamp is never all one sort of tree: a cypress
  // with a layered crown, a broad swamp oak hung with blossoms, a dead snag of bare
  // wood, and a bald cypress whose crown comes to a dark point.
  // A cypress: roots and a trunk, under a layered crown.
  bake('tree-0', 120, 140, (d) => {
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
    // Crown: an outer ring of clumps, an inner ring filling the middle of it so
    // no bare patch shows through, then the leaves lit from the top-left.
    d.fillStyle(0x1d3316, 1);
    d.fillCircle(60, 54, 44);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const lx = Math.cos(a);
      const ly = Math.sin(a);
      d.fillStyle(lx + ly < 0 ? 0x3a6130 : 0x27441f, 1);
      d.fillCircle(60 + lx * 27, 54 + ly * 25, 15 + (i % 3) * 3);
    }
    d.fillStyle(0x2f5226, 1);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      d.fillCircle(60 + Math.cos(a) * 13, 54 + Math.sin(a) * 12, 13);
    }
    d.fillStyle(0x5d8f45, 0.9);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.5;
      const lx = Math.cos(a);
      const ly = Math.sin(a);
      if (lx + ly > 0.3) continue;
      d.fillEllipse(60 + lx * 17, 46 + ly * 15, 15, 10);
    }
  });

  // A broad swamp oak: a shorter, thicker trunk under a wide, paler crown, hung
  // with small blossoms.
  bake('tree-1', 120, 140, (d) => {
    d.fillStyle(0x08130c, 0.35);
    d.fillEllipse(60, 126, 84, 20);
    d.fillStyle(0x3f2e1c, 1);
    d.fillRoundedRect(50, 84, 20, 44, 7);
    d.fillStyle(0x503a24, 1);
    d.fillEllipse(60, 86, 24, 11);
    d.lineStyle(2, 0x2b1d11, 0.9);
    d.lineBetween(55, 88, 55, 124);
    d.lineBetween(65, 88, 65, 124);
    d.fillStyle(0x3f2e1c, 1);
    d.fillTriangle(50, 122, 34, 132, 56, 126);
    d.fillTriangle(70, 122, 86, 132, 64, 126);
    // A broad crown, its clumps a paler green, lit from the top-left.
    d.fillStyle(0x2f4a20, 1);
    d.fillCircle(60, 58, 46);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const lx = Math.cos(a);
      const ly = Math.sin(a);
      d.fillStyle(lx + ly < 0 ? 0x5b7f3c : 0x3f5f2c, 1);
      d.fillCircle(60 + lx * 30, 58 + ly * 27, 15 + (i % 3) * 4);
    }
    d.fillStyle(0x496b34, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      d.fillCircle(60 + Math.cos(a) * 15, 58 + Math.sin(a) * 13, 15);
    }
    d.fillStyle(0x86ab5c, 0.95);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.4;
      const lx = Math.cos(a);
      const ly = Math.sin(a);
      if (lx + ly > 0.3) continue;
      d.fillEllipse(60 + lx * 20, 50 + ly * 18, 14, 9);
    }
    // Its blossoms, over the leaves.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = 60 + Math.cos(a) * (12 + (i % 3) * 8);
      const y = 56 + Math.sin(a) * (11 + (i % 3) * 7);
      d.fillStyle(0xf6e8f0, 0.9);
      d.fillCircle(x, y, 2.2);
      d.fillStyle(0xf2c230, 0.8);
      d.fillCircle(x, y, 1);
    }
  });

  // A dead snag: bare wood, its limbs spread and its bark broken, with moss
  // creeping up one side of it.
  bake('tree-2', 120, 140, (d) => {
    d.fillStyle(0x08130c, 0.35);
    d.fillEllipse(60, 126, 70, 18);
    d.lineStyle(16, 0x33281c, 1);
    d.lineBetween(60, 126, 62, 40);
    d.lineStyle(11, 0x4a3a28, 1);
    d.lineBetween(60, 126, 62, 40);
    d.lineStyle(7, 0x33281c, 1);
    d.lineBetween(62, 60, 88, 32);
    d.lineBetween(61, 76, 34, 48);
    d.lineStyle(5, 0x4a3a28, 1);
    d.lineBetween(62, 60, 88, 32);
    d.lineBetween(61, 76, 34, 48);
    d.lineStyle(3, 0x33281c, 1);
    d.lineBetween(88, 32, 100, 16);
    d.lineBetween(34, 48, 22, 34);
    d.lineBetween(62, 40, 58, 16);
    d.lineStyle(2, 0x4a3a28, 1);
    d.lineBetween(88, 32, 100, 16);
    d.lineBetween(34, 48, 22, 34);
    d.lineBetween(62, 40, 58, 16);
    // Knots in the wood, and the moss on it.
    d.fillStyle(0x2b2115, 1);
    d.fillCircle(60, 96, 4);
    d.fillCircle(63, 72, 3);
    d.fillStyle(0x4c7a34, 0.7);
    d.fillEllipse(55, 100, 9, 24);
    d.fillStyle(0x6f9c48, 0.5);
    d.fillEllipse(54, 92, 6, 12);
    // Its roots.
    d.lineStyle(8, 0x33281c, 1);
    d.lineBetween(60, 124, 44, 134);
    d.lineBetween(60, 124, 78, 134);
    d.lineStyle(5, 0x4a3a28, 1);
    d.lineBetween(60, 124, 44, 134);
    d.lineBetween(60, 124, 78, 134);
  });

  // A bald cypress: a slim trunk under a narrow, dark crown that comes to a point.
  bake('tree-3', 120, 140, (d) => {
    d.fillStyle(0x08130c, 0.35);
    d.fillEllipse(60, 128, 62, 16);
    d.fillStyle(0x35291a, 1);
    d.fillRoundedRect(54, 76, 12, 52, 5);
    d.fillStyle(0x463622, 0.9);
    d.fillRoundedRect(55, 78, 4, 48, 2);
    d.lineStyle(2, 0x241a10, 0.9);
    d.fillStyle(0x35291a, 1);
    d.fillTriangle(54, 124, 42, 134, 58, 128);
    d.fillTriangle(66, 124, 78, 134, 62, 128);
    // Its crown: dark, feathery clumps narrowing to a point.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const y = 80 - t * 66;
      const w = 20 - t * 12;
      d.fillStyle(i % 2 ? 0x2b4222 : 0x35512a, 1);
      d.fillCircle(60 + Math.sin(i * 1.7) * 4, y, w);
      d.fillStyle(0x466b36, 0.85);
      d.fillEllipse(60 + Math.sin(i * 1.7) * 4 - 3, y - w * 0.4, w * 1.1, w * 0.6);
    }
  });

  // Bushes, in a few kinds of their own, so no two look alike: a round leafy
  // bush, a dark one whose leaves stand up in points, and one hung with flowers.
  bake('bush-0', 92, 84, (d) => {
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
    // The middle of it: a few more leaves, so no bare ring shows through, with
    // the shaded underside at its foot.
    d.fillStyle(0x2c5222, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      d.fillCircle(46 + Math.cos(a) * 7, 44 + Math.sin(a) * 6, 9);
    }
    d.fillStyle(0x4a7d38, 0.9);
    d.fillCircle(42, 39, 6);
    d.fillStyle(0x1b3a14, 0.45);
    d.fillEllipse(52, 52, 30, 18);
  });

  // A dark bush, its leaves standing up in points all round it.
  bake('bush-1', 92, 84, (d) => {
    d.fillStyle(0x0b1a09, 0.45);
    d.fillEllipse(46, 74, 66, 16);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = 46 + Math.cos(a) * 20;
      const y = 44 + Math.sin(a) * 17;
      const tipX = 46 + Math.cos(a) * 40;
      const tipY = 44 + Math.sin(a) * 34;
      d.fillStyle(i % 2 ? 0x1f3a18 : 0x2b4a22, 1);
      d.fillTriangle(
        x + Math.cos(a + 1.4) * 11,
        y + Math.sin(a + 1.4) * 11,
        tipX,
        tipY,
        x + Math.cos(a - 1.4) * 11,
        y + Math.sin(a - 1.4) * 11
      );
    }
    d.fillStyle(0x2b4a22, 1);
    d.fillCircle(46, 44, 22);
    d.fillStyle(0x3d6a2e, 0.9);
    d.fillCircle(42, 40, 12);
  });

  // A bush hung with little white flowers.
  bake('bush-2', 92, 84, (d) => {
    d.fillStyle(0x0d1c0b, 0.4);
    d.fillEllipse(46, 74, 66, 16);
    d.fillStyle(0x2c5222, 1);
    d.fillCircle(46, 44, 34);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      d.fillStyle(i % 3 === 0 ? 0x4a7d38 : i % 3 === 1 ? 0x3a662c : 0x548c3e, 1);
      d.fillCircle(46 + Math.cos(a) * 24, 44 + Math.sin(a) * 21, 12 + (i % 3) * 3);
    }
    d.fillStyle(0x74b052, 0.95);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      d.fillEllipse(46 + Math.cos(a) * 15, 36 + Math.sin(a) * 12, 13, 8);
    }
    // Its flowers, over the leaves.
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.8;
      const x = 46 + Math.cos(a) * (10 + (i % 3) * 8);
      const y = 44 + Math.sin(a) * (9 + (i % 3) * 7);
      d.fillStyle(0xf6f0d8, 1);
      d.fillCircle(x, y, 2.6);
      d.fillStyle(0xf2c230, 0.9);
      d.fillCircle(x, y, 1.1);
    }
    // The middle of it: a few more leaves, so no bare ring shows through.
    d.fillStyle(0x3a662c, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      d.fillCircle(46 + Math.cos(a) * 7, 44 + Math.sin(a) * 6, 9);
    }
    d.fillStyle(0x548c3e, 0.9);
    d.fillCircle(42, 39, 6);
  });

  // Reeds, cattails, ferns and their flowers, in a few kinds: a cattail with its brown head, a
  // bulrush with a soft, feathery one, and a plain clump of blades.
  bake('reed-0', 30, 74, (d) => {
    d.fillStyle(0x0a1810, 0.28);
    d.fillEllipse(15, 71, 18, 6);
    // The blades, each lit down one side.
    const blades = [
      [15, 74, 7, 18],
      [15, 74, 23, 14],
      [16, 72, 13, 40],
      [16, 72, 19, 44]
    ];
    for (let i = 0; i < blades.length; i++) {
      const [x1, y1, x2, y2] = blades[i];
      d.lineStyle(2.6, i % 2 ? 0x5f7a30 : 0x6f8a36, 1);
      d.lineBetween(x1, y1, x2, y2);
      d.lineStyle(1.2, i % 2 ? 0x8fa84c : 0x9bb85a, 1);
      d.lineBetween(x1 - 0.6, y1, x2 - 0.6, y2);
    }
    // The cattail: a stalk with a brown head on it, ringed and tipped pale.
    d.lineStyle(2.4, 0x7f8a3a, 1);
    d.lineBetween(16, 74, 16, 18);
    d.fillStyle(0x6b4a1e, 1);
    d.fillRoundedRect(13, 12, 7, 24, 3.5);
    d.fillStyle(0x8a6228, 0.9);
    d.fillRoundedRect(13.8, 14, 2.2, 20, 1.1);
    d.lineStyle(1, 0x3f2a10, 0.75);
    for (let i = 0; i < 6; i++) d.lineBetween(13, 16 + i * 3.6, 20, 16 + i * 3.6);
    // Its pale tip, where the seed has burst.
    d.fillStyle(0xd8c890, 0.95);
    d.fillEllipse(16.5, 10, 6, 5);
  });

  bake('reed-1', 30, 74, (d) => {
    d.fillStyle(0x0a1810, 0.28);
    d.fillEllipse(15, 71, 18, 6);
    for (let i = 0; i < 5; i++) {
      const lean = (i - 2) * 4;
      d.lineStyle(2.4, i % 2 ? 0x627e33 : 0x728e3a, 1);
      d.lineBetween(15, 74, 15 + lean, 22 + Math.abs(lean) * 0.6);
    }
    d.lineStyle(2.2, 0x7f8a3a, 1);
    d.lineBetween(15, 74, 15, 22);
    // A soft, feathery head, like a bulrush.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      d.lineStyle(1.4, i % 2 ? 0x8a7048 : 0xa08a5c, 0.9);
      d.lineBetween(15, 20, 15 + Math.cos(a) * 7, 20 + Math.sin(a) * 9);
    }
    d.fillStyle(0x7a6238, 0.95);
    d.fillEllipse(15, 20, 8, 12);
  });

  bake('reed-2', 30, 74, (d) => {
    d.fillStyle(0x0a1810, 0.25);
    d.fillEllipse(15, 71, 16, 5);
    for (let i = 0; i < 7; i++) {
      const lean = (i - 3) * 3.4;
      const top = 14 + Math.abs(lean) * 1.6;
      d.lineStyle(2.2, 0x5f7a30, 1);
      d.lineBetween(15 + lean * 0.2, 74, 15 + lean, top);
      d.lineStyle(1, 0x9bb85a, 0.9);
      d.lineBetween(15 + lean * 0.2 - 0.6, 74, 15 + lean - 0.6, top + 1);
      // A lit seed head at the tip of each blade.
      d.fillStyle(0xa8c070, 0.8);
      d.fillCircle(15 + lean, top, 1.4);
    }
  });

  // A fern: one frond curling up from its base, in pairs of leaflets.
  bake('fern', 44, 46, (d) => {
    d.fillStyle(0x0a1810, 0.25);
    d.fillEllipse(22, 44, 22, 5);
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push({ x: 22 + Math.sin(t * 1.9) * 11, y: 44 - t * 40 });
    }
    d.lineStyle(2.2, 0x4f7030, 1);
    for (let i = 0; i < pts.length - 1; i++) {
      d.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const w = 9 - i * 0.55;
      d.fillStyle(i % 2 ? 0x5f8038 : 0x6f9044, 1);
      d.fillEllipse(p.x - w * 0.7, p.y, w, 3.4);
      d.fillEllipse(p.x + w * 0.7, p.y - 1.8, w, 3.4);
    }
  });

  // Their flowers: little white blooms on green stems, with gold in their middles.
  bake('flower', 26, 32, (d) => {
    d.fillStyle(0x0a1810, 0.22);
    d.fillEllipse(13, 30, 14, 4);
    for (const [x, y, col] of [[9, 12, 0xf6f0e0], [17, 8, 0xf2d8e8], [13, 17, 0xf6f0e0]]) {
      d.lineStyle(1.6, 0x4f7030, 1);
      d.lineBetween(13, 31, x, y + 2);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        d.fillStyle(col, 1);
        d.fillCircle(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 1.9);
      }
      d.fillStyle(GOLD, 1);
      d.fillCircle(x, y, 1.2);
    }
  });

  // Lily pads, in two greens: a round pad with a shadow under it, a lit face, its
  // veins out to a darker rim, the notch cut in from its edge, and water beaded
  // on it catching the light.
  for (const [key, pal] of [
    ['lilypad-0', { leaf: 0x3d8f3a, light: 0x58b04e, rim: 0x1f4f22, vein: 0x2a6a2a }],
    ['lilypad-1', { leaf: 0x357a3c, light: 0x4f9a4e, rim: 0x1b3f24, vein: 0x24582c }]
  ]) {
    bake(key, 48, 48, (d) => {
      d.fillStyle(0x08120c, 0.22);
      d.fillCircle(24, 26, 21);
      d.fillStyle(pal.leaf, 1);
      d.fillCircle(24, 24, 21);
      d.fillStyle(pal.light, 0.55);
      d.fillCircle(20, 19, 12);
      // The notch cut in from its edge.
      d.fillStyle(pal.vein, 1);
      d.fillTriangle(24, 24, 44, 14, 44, 34);
      // Its veins, out from the middle to the rim.
      d.lineStyle(1.2, pal.vein, 0.7);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        d.lineBetween(24, 24, 24 + Math.cos(a) * 19, 24 + Math.sin(a) * 19);
      }
      // The water beaded on it, catching the light.
      d.fillStyle(0xe2f4e8, 0.55);
      d.fillCircle(16, 17, 2.2);
      d.fillCircle(31, 22, 1.6);
      d.fillCircle(22, 33, 1.4);
      d.lineStyle(1.6, pal.rim, 0.9);
      d.strokeCircle(24, 24, 21);
    });
  }

  bake('lotus', 18, 18, (d) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      d.fillStyle(0xf6b7d2, 1);
      d.fillEllipse(9 + Math.cos(a) * 3, 9 + Math.sin(a) * 3, 8, 6);
    }
    d.fillStyle(GOLD, 1);
    d.fillCircle(9, 9, 2.6);
  });

  // The small things that dress the ground: tufts of grass, mossy stones, dead
  // branches half sunk, and the weeds standing under the water.
  bake('grass', 28, 26, (d) => drawGrass(d));
  bake('stone', 44, 34, (d) => drawStone(d));
  bake('snag', 56, 26, (d) => drawSnag(d));
  bake('weed', 36, 44, (d) => drawWeed(d));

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

  // The golden lily: a life waiting in the water, which opens only when the frog
  // is down to its last one. A white bloom with a gold heart at its centre and a
  // soft halo round it, so it can be seen once it is found, never told where.
  bake('life-lily', 48, 48, (d) => {
    d.fillStyle(0xfff0a0, 0.12);
    d.fillCircle(24, 24, 23);
    d.fillStyle(0xfff0a0, 0.14);
    d.fillCircle(24, 24, 16);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      d.fillStyle(i % 2 ? 0xffffff : 0xfbf3cc, 0.95);
      d.fillCircle(24 + Math.cos(a) * 8, 24 + Math.sin(a) * 8, 6.5);
    }
    d.fillStyle(0xffffff, 1);
    d.fillCircle(24, 24, 6.5);
    // The heart at its centre: the life it gives back.
    d.fillStyle(GOLD, 1);
    d.fillCircle(21.6, 21.8, 3.4);
    d.fillCircle(26.4, 21.8, 3.4);
    d.fillTriangle(18.4, 22.6, 29.6, 22.6, 24, 29.6);
    d.fillStyle(0xfff8d0, 0.9);
    d.fillCircle(22.4, 20.6, 1.1);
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
    'bullfrog-walk': ['bullfrog-walk-0', 'bullfrog-walk-1'],
    'bullfrog-swim': ['bullfrog-swim-0', 'bullfrog-swim-1'],
    'rival-hop-0': ['rival-0-0', 'rival-0-1', 'rival-0-2'],
    'rival-hop-1': ['rival-1-0', 'rival-1-1', 'rival-1-2'],
    'rival-hop-2': ['rival-2-0', 'rival-2-1', 'rival-2-2'],
    'snake-a-slither': ['snake-a-0', 'snake-a-1'],
    'snake-b-slither': ['snake-b-0', 'snake-b-1'],
    'snake-c-slither': ['snake-c-0', 'snake-c-1'],
    'gator-a-swim': ['gator-a-0', 'gator-a-1', 'gator-a-2'],
    'gator-b-swim': ['gator-b-0', 'gator-b-1', 'gator-b-2'],
    'gator-c-swim': ['gator-c-0', 'gator-c-1', 'gator-c-2'],
    'turtle-a-walk': ['turtle-a-0', 'turtle-a-1'],
    'turtle-b-walk': ['turtle-b-0', 'turtle-b-1'],
    'turtle-c-walk': ['turtle-c-0', 'turtle-c-1'],
    'heron-flap': ['heron-0', 'heron-1'],
    'mosquito-hover': ['mosquito-0', 'mosquito-1'],
    'fly-flap': ['fly-0', 'fly-1'],
    'beetle-0-flap': ['beetle-0-0', 'beetle-0-1'],
    'beetle-1-flap': ['beetle-1-0', 'beetle-1-1'],
    'beetle-2-flap': ['beetle-2-0', 'beetle-2-1'],
    'beetle-3-flap': ['beetle-3-0', 'beetle-3-1'],
    'dragonfly-flap': ['dragonfly-0', 'dragonfly-1'],
    'firefly-flap': ['firefly-0', 'firefly-1'],
    'leech-squirm': ['leech-0', 'leech-1'],
    'duck-paddle': ['duck-0', 'duck-1'],
    'duckling-paddle': ['duckling-0', 'duckling-1']
  };
  const rates = {
    'bullfrog-walk': 4,
    'bullfrog-swim': 3,
    'rival-hop-0': 6,
    'rival-hop-1': 6,
    'rival-hop-2': 6,
    'snake-a-slither': 6,
    'snake-b-slither': 6,
    'snake-c-slither': 6,
    'gator-a-swim': 4,
    'gator-b-swim': 4,
    'gator-c-swim': 4,
    'turtle-a-walk': 3,
    'turtle-b-walk': 3,
    'turtle-c-walk': 3,
    'heron-flap': 9,
    'mosquito-hover': 14,
    'fly-flap': 22,
    'beetle-0-flap': 10,
    'beetle-1-flap': 10,
    'beetle-2-flap': 10,
    'beetle-3-flap': 10,
    'dragonfly-flap': 26,
    'firefly-flap': 8,
    'leech-squirm': 4,
    'duck-paddle': 3,
    'duckling-paddle': 5
  };
  // The player's frog walks, hops and paddles in every skin it can wear, from the
  // frames baked under each skin's own prefix.
  for (const skin of SKINS) {
    const pre = skin.prefix;
    sets[`${pre}frog-hop`] = [`${pre}frog-hop-0`, `${pre}frog-hop-1`, `${pre}frog-hop-2`];
    sets[`${pre}frog-walk`] = [`${pre}frog-walk-0`, `${pre}frog-walk-1`];
    sets[`${pre}frog-swim`] = [`${pre}frog-swim-0`, `${pre}frog-swim-1`];
    rates[`${pre}frog-hop`] = 14;
    rates[`${pre}frog-walk`] = 7;
    rates[`${pre}frog-swim`] = 8;
  }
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
