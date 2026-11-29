// Tumbleworks shot mode — deterministic scenes for the entry's screenshots.
// ?shot=cover|tower|blast|challenge builds a scene from scenes.js, fast-
// forwards the physics so the frame shows motion (a collapse, a flight, a
// blast), then renders one frame and stops. The shots are real renders of
// the game's own code, never edited or composited.

import { PhysicsWorld } from './physics.js';
import { Particles } from './particles.js';
import { CHALLENGES } from './challenges.js';
import { sceneCover, sceneTower, sceneBlast, sceneChallenge } from './scenes.js';

const FIXED_DT = 1 / 60;

const SHOTS = {
  // Busy cover: bridge mid-collapse, spring car mid-flight, balls in the air.
  cover: { build: sceneCover, steps: 26, blastAt: 16, score: 240, time: 87, chal: 'tower',
    title: 'Tower Test', desc: 'Build a tower that reaches the gold line and holds it for 4 seconds.',
    goal: 'Goal: Reach the gold line and hold 4s' },
  // A tall tower standing under the gold line.
  tower: { build: sceneTower, steps: 110, score: 180, time: 143, chal: 'tower',
    title: 'Tower Test', desc: 'Build a tower that reaches the gold line and holds it for 4 seconds.',
    goal: 'Goal: Reach the gold line and hold 4s' },
  // Explosion mid-blast, tower coming apart.
  blast: { build: sceneBlast, steps: 26, blastAt: 0, score: 95, time: 52, chal: 'free',
    title: 'Free Play', desc: 'Build anything. Stack it, smash it, launch it. No rules — just physics.',
    goal: '' },
  // Knockdown challenge mid-action: targets flying off the perch.
  challenge: { build: sceneChallenge, steps: 30, blastAt: 8, score: 320, time: 201, chal: 'knockdown',
    title: "Knock 'Em Down", desc: 'Six target crates sit on a high perch. Knock every one off — balls, bombs, anything.',
    goal: 'Goal: Knock all 6 targets off the perch' },
};

export function setupShot(game, params, hooks) {
  const name = params.get('shot') || 'cover';
  const shot = SHOTS[name] || SHOTS.cover;

  // Fresh world for the scene.
  game.world = new PhysicsWorld();
  game.world.bounds = { w: 1280, h: 720, floorY: 660 };
  game.world.gravity = 900;
  game.particles = new Particles();
  game.challengeId = shot.chal;
  game.challengeState = { hold: 0, done: false, progress: 0, message: '' };
  game.score = shot.score;
  game.elapsed = shot.time;
  game.time = shot.time;

  shot.build(game.world);

  // Fast-forward the physics so the frame shows motion, not a still life.
  const stepOnce = () => {
    if (game.world.pendingBlast) {
      const b = game.world.pendingBlast;
      game.world.pendingBlast = null;
      game.world.explode(b.x, b.y, b.radius, b.power);
      game.particles.explosion(b.x, b.y);
      game.world.blastFlash = { x: b.x, y: b.y, t: 1 };
    }
    game.world.step(FIXED_DT);
    if (game.world.blastFlash) {
      game.world.blastFlash.t -= FIXED_DT * 2.2;
      if (game.world.blastFlash.t <= 0) game.world.blastFlash = null;
    }
    game.particles.update(FIXED_DT);
    for (const ev of game.world.impactEvents) {
      game.particles.dust(ev.x, ev.y, Math.min(8, Math.floor(ev.speed / 120)));
    }
  };
  for (let i = 0; i < shot.steps; i++) {
    if (shot.blastAt !== undefined && i === shot.blastAt && game.world.pendingBlast) {
      // Blast fires mid-flight so debris is still airborne in the frame.
      const b = game.world.pendingBlast;
      game.world.pendingBlast = null;
      game.world.explode(b.x, b.y, b.radius, b.power);
      game.particles.explosion(b.x, b.y);
      game.world.blastFlash = { x: b.x, y: b.y, t: 1 };
    }
    stepOnce();
  }
  // Keep the blast flash visible for the blast shot.
  if (name === 'blast' && game.world.blastFlash) game.world.blastFlash.t = 0.8;

  // Dress the HUD/panels for the shot so the still reads as the game.
  document.getElementById('hud-score').textContent = String(shot.score);
  const m = Math.floor(shot.time / 60), s = Math.floor(shot.time % 60);
  document.getElementById('hud-time').textContent = `${m}:${String(s).padStart(2, '0')}`;
  document.getElementById('hud-parts').textContent = String(game.world.bodies.filter((b) => b.player).length);
  document.getElementById('hud-chal').textContent = shot.title;
  document.getElementById('chal-title').textContent = shot.title;
  document.getElementById('chal-desc').textContent = shot.desc;
  document.getElementById('chal-goal').textContent = shot.goal;
  document.querySelectorAll('#challenge .chal-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.chal === shot.chal);
  });
  // The cover shows the grab tool selected (the default) — no change needed.
  document.title = `Tumbleworks — ${name}`;

  // Render on the next frame so layout has settled (headless browsers can
  // report a 0-size window during module evaluation), then mark ready.
  requestAnimationFrame(() => {
    hooks.render();
    document.body.dataset.shotReady = 'true';
  });
}
