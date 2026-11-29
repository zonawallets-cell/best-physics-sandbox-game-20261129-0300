// Tumbleworks scenes — deterministic preset builds.
// Used for the screenshot shots (?shot=cover|tower|blast|challenge) and for
// the starter build a fresh player sees on first load. Everything is built
// from the same spawn helpers the player uses, so the shots show real play.

import { makeBody } from './physics.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = ['#ff8a5c', '#5ec8e6', '#5ee6a8', '#ffcf3f', '#c99aff', '#ff5e7a', '#7fa8d8'];

export function addGround(world) {
  const { floorY } = world.bounds;
  const g = makeBody({ shape: 'box', x: world.bounds.w / 2, y: floorY + 40, w: world.bounds.w, h: 80, static: true, player: false, color: '#5d6b52', label: 'ground' });
  g.ground = true;
  world.add(g);
  return g;
}

export function buildBoxTower(world, x, baseY, rows, rng) {
  // Stack rows of boxes with a plank floor every third row. A cursor tracks
  // the exact top of the stack, so nothing spawns overlapping (overlaps
  // explode on the first step and the tower falls apart).
  const colors = PALETTE;
  let cursor = baseY; // y of the current top surface
  for (let r = 0; r < rows; r++) {
    const n = 4 - Math.min(2, Math.floor(r / 2));
    const y = cursor - 17;
    const off = (4 - n) * 17;
    for (let i = 0; i < n; i++) {
      world.add(makeBody({
        shape: 'box', x: x + off + i * 34, y,
        w: 32, h: 32, angle: (rng() - 0.5) * 0.02,
        color: colors[(r + i) % colors.length], friction: 0.6,
      }));
    }
    cursor -= 34;
    if (r % 3 === 2 && r < rows - 1) {
      // Plank floor only as wide as the row it sits on (plus a small lip):
      // a wide plank on a narrow row overhangs, tips at the first nudge and
      // takes the tower with it.
      world.add(makeBody({ shape: 'box', x, y: cursor - 6, w: n * 34 + 8, h: 12, color: '#c98f4e', friction: 0.7 }));
      cursor -= 12;
    }
  }
  return cursor; // y of the tower's top surface
}

export function buildSpringCar(world, x, y) {
  // A plank body on two wheels, joined by springs: the classic sandbox car.
  const body = makeBody({ shape: 'box', x, y: y - 26, w: 110, h: 18, color: '#ffcf3f', friction: 0.5 });
  const w1 = makeBody({ shape: 'circle', x: x - 38, y, r: 20, color: '#9b7ede', wheel: true, friction: 0.9, restitution: 0.2 });
  const w2 = makeBody({ shape: 'circle', x: x + 38, y, r: 20, color: '#9b7ede', wheel: true, friction: 0.9, restitution: 0.2 });
  world.add(body); world.add(w1); world.add(w2);
  world.addJoint(body, w1, -38, 6, 0, 0, 0.95);
  world.addJoint(body, w2, 38, 6, 0, 0, 0.95);
  world.addJoint(w1, w2, 0, 0, 0, 0, 0.4);
  return { body, w1, w2 };
}

export function scatterBalls(world, rng, n, x0, x1, y) {
  for (let i = 0; i < n; i++) {
    world.add(makeBody({
      shape: 'circle', x: x0 + rng() * (x1 - x0), y: y - rng() * 160,
      r: 14 + rng() * 16, color: PALETTE[Math.floor(rng() * PALETTE.length)],
      restitution: 0.45, vx: (rng() - 0.5) * 120,
    }));
  }
}

// The cover shot: a bridge mid-collapse, a spring car flying over it, balls
// in the air, a bomb blast going off — the busiest honest frame of the game.
export function sceneCover(world) {
  const rng = mulberry32(20261129);
  const { floorY } = world.bounds;
  addGround(world);
  world.targetLineY = floorY - 210;
  // Bridge of planks over a low ramp, already sagging.
  for (let i = 0; i < 7; i++) {
    world.add(makeBody({ shape: 'box', x: 420 + i * 62, y: floorY - 120 - i * 4, w: 66, h: 12, angle: (rng() - 0.5) * 0.25, color: '#c98f4e', friction: 0.7 }));
  }
  // Two towers flanking the bridge.
  buildBoxTower(world, 300, floorY, 5, rng);
  buildBoxTower(world, 940, floorY, 4, rng);
  // The car, launched: give it a big push so it is mid-flight in the shot.
  const car = buildSpringCar(world, 560, floorY - 200);
  car.body.vx = 420; car.body.vy = -260; car.body.angVel = 1.2;
  car.w1.vx = 420; car.w1.vy = -260;
  car.w2.vx = 420; car.w2.vy = -260;
  scatterBalls(world, rng, 8, 200, 1100, floorY - 60);
  // A bomb mid-blast near the left tower.
  world.add(makeBody({ shape: 'circle', x: 240, y: floorY - 90, r: 18, color: '#3a3f4d', label: 'bomb' }));
  world.pendingBlast = { x: 240, y: floorY - 90, radius: 220, power: 650 };
}

// A tall tower standing under the gold challenge line. Built clean on
// purpose: no angle jitter, no plank floors — a showcase stack that reads
// as "built and holding" instead of mid-collapse (the cover already shows
// the collapse).
export function sceneTower(world) {
  const rng = mulberry32(77);
  const { floorY } = world.bounds;
  addGround(world);
  world.targetLineY = floorY - 210;
  const colors = PALETTE;
  let cursor = floorY;
  for (let r = 0; r < 7; r++) {
    const n = 4 - Math.min(2, Math.floor(r / 2));
    const y = cursor - 17;
    const off = (4 - n) * 17;
    for (let i = 0; i < n; i++) {
      world.add(makeBody({
        shape: 'box', x: 640 + off + i * 34, y,
        w: 32, h: 32, color: colors[(r + i) % colors.length], friction: 0.6,
      }));
    }
    cursor -= 34;
  }
  // Gold ball on the very top: the top row (2 boxes) is centred at x=691.
  world.add(makeBody({ shape: 'circle', x: 691, y: cursor - 16, r: 16, color: '#ffcf3f', restitution: 0.4 }));
  scatterBalls(world, rng, 4, 200, 420, floorY - 40);
  const car = buildSpringCar(world, 1020, floorY - 20);
  car.body.vx = -60;
}

// An explosion mid-blast: debris flying, tower coming apart.
export function sceneBlast(world) {
  const rng = mulberry32(4242);
  const { floorY } = world.bounds;
  addGround(world);
  buildBoxTower(world, 640, floorY, 6, rng);
  scatterBalls(world, rng, 10, 300, 1000, floorY - 40);
  const car = buildSpringCar(world, 300, floorY - 20);
  car.body.vx = 200;
  world.pendingBlast = { x: 640, y: floorY - 120, radius: 340, power: 1100 };
  world.blastFlash = { x: 640, y: floorY - 120, t: 1 };
}

// A knockdown challenge mid-action: targets flying off the perch.
export function sceneChallenge(world) {
  const rng = mulberry32(99);
  const { floorY } = world.bounds;
  addGround(world);
  const post1 = makeBody({ shape: 'box', x: 860, y: floorY - 90, w: 26, h: 180, static: true, player: false, color: '#8a6b45', label: 'perch' });
  const post2 = makeBody({ shape: 'box', x: 1060, y: floorY - 90, w: 26, h: 180, static: true, player: false, color: '#8a6b45', label: 'perch' });
  const shelf = makeBody({ shape: 'box', x: 960, y: floorY - 190, w: 260, h: 18, static: true, player: false, color: '#a8835a', label: 'perch' });
  world.add(post1); world.add(post2); world.add(shelf);
  world.perchTopY = floorY - 200;
  const colors = ['#ff5e7a', '#ffb347', '#5ee6a8', '#5ec8e6', '#c99aff', '#ff8a5c'];
  for (let i = 0; i < 6; i++) {
    const t = makeBody({ shape: 'box', x: 880 + i * 32, y: world.perchTopY - 18, w: 30, h: 30, color: colors[i], target: true, label: 'target' });
    t.vx = (rng() - 0.2) * 260; t.vy = -120 - rng() * 160; t.angVel = (rng() - 0.5) * 9;
    world.add(t);
  }
  for (let i = 0; i < 3; i++) {
    world.add(makeBody({ shape: 'circle', x: 480 + i * 70, y: floorY - 100 - i * 30, r: 22, color: '#ff8a5c', restitution: 0.45, vx: 520 + i * 60, vy: -60, label: 'ball' }));
  }
  // Blast right under the perch so the targets are visibly airborne.
  world.add(makeBody({ shape: 'circle', x: 960, y: floorY - 120, r: 18, color: '#3a3f4d', label: 'bomb' }));
  world.pendingBlast = { x: 960, y: floorY - 160, radius: 300, power: 950 };
}

// The starter build a new player sees: a small pyramid, a car, a few balls.
export function sceneStarter(world) {
  const rng = mulberry32(7);
  const { floorY } = world.bounds;
  addGround(world);
  buildBoxTower(world, 900, floorY, 4, rng);
  buildSpringCar(world, 300, floorY - 20);
  scatterBalls(world, rng, 3, 520, 700, floorY - 40);
}
