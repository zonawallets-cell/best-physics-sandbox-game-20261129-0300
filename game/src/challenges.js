// Tumbleworks challenges — the goals beyond free play.
// Each challenge defines its setup (static terrain + starter parts) and a
// per-frame check that reports progress 0..1 and whether it is complete.
// The game loop turns a completion into score, stars and a banner.

import { makeBody } from './physics.js';

export const CHALLENGES = {
  free: {
    title: 'Free Play',
    desc: 'Build anything. Stack it, smash it, launch it. No rules — just physics.',
    goal: '',
    hint: 'Try a spring-linked car: two wheels + a plank + springs, then push it with a bomb.',
  },
  tower: {
    title: 'Tower Test',
    desc: 'Build a tower that reaches the gold line and holds it for 4 seconds.',
    goal: 'Reach the gold line and hold 4s',
    hint: 'Wide base, boxes flat, planks as floors. Slow, careful drops beat fast ones.',
    targetLineY(world) { return world.bounds.floorY - 210; },
    setup(world) {
      world.targetLineY = world.bounds.floorY - 210;
    },
    check(world, state, dt) {
      const line = world.targetLineY;
      let top = world.bounds.floorY;
      let topSpeed = 0;
      for (const b of world.bodies) {
        if (!b.player || b.static) continue;
        const y = b.shape === 'circle' ? b.y - b.r : b.y - b.h / 2;
        if (y < top) { top = y; topSpeed = Math.hypot(b.vx, b.vy); }
      }
      const height = Math.max(0, world.bounds.floorY - top);
      const progress = Math.min(1, height / 210);
      if (top < line) {
        state.hold += dt;
        if (topSpeed < 60 && state.hold >= 4) return { progress: 1, done: true, message: 'Tower held above the line!' };
      } else state.hold = 0;
      return { progress, done: false };
    },
  },
  bridge: {
    title: 'Bridge the Gap',
    desc: 'A canyon splits the ground. Span it with planks and roll a ball across to the far side.',
    goal: 'Get a ball past the far cliff',
    hint: 'One Big plank spans the gap — lay it flat across both lips, then give the ball a good push.',
    setup(world) {
      const { floorY } = world.bounds;
      // The gap is 160 wide: one Big plank (180) spans it with both ends
      // on solid ground. A wider gap cannot be spanned by loose planks —
      // a plank supported at one end only is a cantilever and tips into
      // the canyon — so the gap is sized to the longest plank.
      world.gap = { x0: 600, x1: 760, floorY };
      // Replace the full ground with two cliffs (the gap is the challenge).
      world.bodies = world.bodies.filter((b) => !b.ground);
      const left = makeBody({ shape: 'box', x: 300, y: floorY + 40, w: 600, h: 80, static: true, player: false, color: '#5d6b52', label: 'ground' });
      const right = makeBody({ shape: 'box', x: 1020, y: floorY + 40, w: 520, h: 80, static: true, player: false, color: '#5d6b52', label: 'ground' });
      left.ground = true; right.ground = true;
      world.add(left); world.add(right);
      // A ball waiting on the left cliff, and a flag on the right.
      world.add(makeBody({ shape: 'circle', x: 180, y: floorY - 30, r: 26, color: '#ff8a5c', label: 'ball', restitution: 0.4 }));
      world.flagX = 980;
    },
    check(world, state, dt) {
      let best = 0;
      for (const b of world.bodies) {
        if (b.shape === 'circle' && b.label === 'ball') best = Math.max(best, b.x);
      }
      const x0 = world.gap ? world.gap.x0 : 560;
      const progress = Math.min(1, Math.max(0, (best - x0) / (world.flagX - x0)));
      if (best >= world.flagX) return { progress: 1, done: true, message: 'Ball crossed the canyon!' };
      return { progress, done: false };
    },
  },
  knockdown: {
    title: "Knock 'Em Down",
    desc: 'Six target crates sit on a high perch. Knock every one off — balls, bombs, anything.',
    goal: 'Knock all 6 targets off the perch',
    hint: 'A bomb under the perch works. So does a fast ball from the left.',
    setup(world) {
      const { floorY } = world.bounds;
      // Perch: two posts + a shelf.
      const post1 = makeBody({ shape: 'box', x: 860, y: floorY - 90, w: 26, h: 180, static: true, player: false, color: '#8a6b45', label: 'perch' });
      const post2 = makeBody({ shape: 'box', x: 1060, y: floorY - 90, w: 26, h: 180, static: true, player: false, color: '#8a6b45', label: 'perch' });
      const shelf = makeBody({ shape: 'box', x: 960, y: floorY - 190, w: 260, h: 18, static: true, player: false, color: '#a8835a', label: 'perch' });
      world.add(post1); world.add(post2); world.add(shelf);
      world.perchTopY = floorY - 200;
      const colors = ['#ff5e7a', '#ffb347', '#5ee6a8', '#5ec8e6', '#c99aff', '#ff8a5c'];
      for (let i = 0; i < 6; i++) {
        const x = 880 + i * 32;
        const crate = makeBody({ shape: 'box', x, y: world.perchTopY - 18, w: 30, h: 30, color: colors[i], target: true, label: 'target' });
        world.add(crate);
        if (i % 2 === 0) {
          world.add(makeBody({ shape: 'box', x, y: world.perchTopY - 48, w: 30, h: 30, color: colors[(i + 3) % 6], target: true, label: 'target' }));
        }
      }
      world.targetTotal = world.bodies.filter((b) => b.target).length;
      // Starter ammo: three balls on the left.
      for (let i = 0; i < 3; i++) {
        world.add(makeBody({ shape: 'circle', x: 120 + i * 60, y: floorY - 24, r: 22, color: '#ff8a5c', restitution: 0.45, label: 'ball' }));
      }
    },
    check(world, state, dt) {
      let remaining = 0;
      for (const b of world.bodies) {
        if (!b.target) continue;
        // A target counts as down once it has left the perch (fallen or
        // been shoved off the shelf) and is near the ground or out wide.
        const offShelf = b.y > world.perchTopY + 60 || b.x < 820 || b.x > 1100;
        if (!offShelf) remaining++;
      }
      const down = world.targetTotal - remaining;
      const progress = world.targetTotal ? down / world.targetTotal : 0;
      if (remaining === 0) return { progress: 1, done: true, message: 'All targets knocked down!' };
      return { progress, done: false, message: `${down}/${world.targetTotal} targets down` };
    },
  },
};

export function challengeList() {
  return Object.entries(CHALLENGES).map(([id, c]) => ({ id, ...c }));
}
