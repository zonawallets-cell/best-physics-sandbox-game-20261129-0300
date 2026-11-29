// Tumbleworks main — game loop, spawning, dragging, bombs, springs,
// challenges, HUD, and the screenshot shot mode (?shot=...).
// Plain ES modules, no build step, no network requests.

import { PhysicsWorld, makeBody } from './physics.js';
import { drawScene } from './render.js';
import { Particles } from './particles.js';
import { CHALLENGES } from './challenges.js';
import { sceneStarter, addGround } from './scenes.js';
import { attachInput } from './input.js';
import { setupShot } from './shots.js';
import * as audio from './audio.js';

const WORLD_W = 1280;
const WORLD_H = 720;
const FLOOR_Y = 660;
const FIXED_DT = 1 / 60;

const SIZES = {
  ball: [16, 24, 36],
  box: [28, 44, 64],
  plank: [90, 130, 180],
  wheel: [16, 24, 34],
};
const COLORS = {
  ball: '#ff8a5c', box: '#5ec8e6', plank: '#c98f4e', wheel: '#9b7ede',
};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

export const game = {
  world: null,
  particles: new Particles(),
  tool: 'grab',
  sizeIndex: 0,
  rotateAngle: 0,
  paused: false,
  slowMo: false,
  gravityScale: 1,
  gravSign: 1,
  challengeId: 'free',
  challengeState: { hold: 0, done: false, progress: 0, message: '' },
  score: 0,
  elapsed: 0,
  dragBody: null,
  dragPoint: null,
  springFrom: null,
  ghost: null,
  time: 0,
  shotMode: false,
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  game.dpr = dpr;
}
window.addEventListener('resize', () => {
  resize();
  // In shot mode there is no game loop, so a resize that clears the canvas
  // must be followed by an immediate redraw of the single frame.
  if (game.shotMode) render();
});
resize();

function newWorld() {
  const world = new PhysicsWorld();
  world.bounds = { w: WORLD_W, h: WORLD_H, floorY: FLOOR_Y };
  world.gravity = 900;
  return world;
}

function setupChallenge(challengeId) {
  game.world = newWorld();
  ctrl.world = game.world;
  game.challengeId = challengeId;
  game.challengeState = { hold: 0, done: false, progress: 0, message: '' };
  game.elapsed = 0;
  game.dragBody = null;
  game.springFrom = null;
  game.particles = new Particles();
  const chal = CHALLENGES[challengeId];
  if (challengeId === 'free') {
    sceneStarter(game.world);
  } else {
    addGround(game.world);
    chal.setup(game.world);
  }
  updateChallengePanel();
  updateHud();
}

function updateChallengePanel() {
  const chal = CHALLENGES[game.challengeId];
  document.getElementById('chal-title').textContent = chal.title;
  document.getElementById('chal-desc').textContent = chal.desc;
  document.getElementById('chal-goal').textContent = chal.goal ? 'Goal: ' + chal.goal : '';
  document.getElementById('chal-hint').textContent = chal.hint || '';
  document.getElementById('hud-chal').textContent = chal.title;
  document.querySelectorAll('#challenge .chal-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.chal === game.challengeId);
  });
}

function updateHud() {
  document.getElementById('hud-score').textContent = game.score;
  const parts = game.world.bodies.filter((b) => b.player).length;
  document.getElementById('hud-parts').textContent = parts;
  const m = Math.floor(game.elapsed / 60), s = Math.floor(game.elapsed % 60);
  document.getElementById('hud-time').textContent = `${m}:${String(s).padStart(2, '0')}`;
}

let bannerTimer = null;
function showBanner(title, sub) {
  const el = document.getElementById('banner');
  document.getElementById('banner-title').textContent = title;
  document.getElementById('banner-sub').textContent = sub;
  el.style.display = 'block';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.style.display = 'none'; }, 4200);
}

let toastTimer = null;
function showToast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2200);
}

function setStatus(text) {
  document.getElementById('status').textContent = text;
}

function bodyAt(x, y) {
  const bodies = game.world.bodies;
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (b.static && !b.target) {
      // Static perch posts are clickable for springs; ground is not.
      if (b.ground) continue;
    }
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = x - b.x, dy = y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

function spawnPart(tool, x, y) {
  const size = SIZES[tool][game.sizeIndex];
  const opts = { x, y, angle: game.rotateAngle, color: COLORS[tool], friction: 0.5 };
  let body;
  if (tool === 'ball') body = makeBody({ ...opts, shape: 'circle', r: size, restitution: 0.45 });
  else if (tool === 'box') body = makeBody({ ...opts, shape: 'box', w: size, h: size, friction: 0.6 });
  else if (tool === 'plank') body = makeBody({ ...opts, shape: 'box', w: size, h: 12, friction: 0.7, density: 0.7 });
  else if (tool === 'wheel') body = makeBody({ ...opts, shape: 'circle', r: size, wheel: true, friction: 0.9, restitution: 0.2 });
  else return null;
  body.vx = 0; body.vy = 0;
  game.world.add(body);
  audio.playSpawn();
  return body;
}

function detonate(x, y) {
  const R = 260, P = 950;
  game.world.explode(x, y, R, P);
  game.particles.explosion(x, y);
  game.world.blastFlash = { x, y, t: 1 };
  audio.playBoom();
  showToast('BOOM!');
}

const ctrl = {
  world: game.world,
  setTool(t) {
    game.tool = t;
    game.springFrom = null;
    document.querySelectorAll('#toolbar .tool[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === t);
    });
    setStatus(`Tool: ${t}`);
  },
  setSize(i) {
    game.sizeIndex = i;
    document.querySelectorAll('#toolbar .size-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.size) === i);
    });
  },
  rotateStep() { game.rotateAngle = (game.rotateAngle + Math.PI / 8) % (Math.PI * 2); },
  togglePause() {
    game.paused = !game.paused;
    document.getElementById('btn-pause').textContent = game.paused ? '▶ Resume' : '⏸ Pause';
    document.getElementById('btn-pause').classList.toggle('on', game.paused);
  },
  toggleSlow() {
    game.slowMo = !game.slowMo;
    document.getElementById('btn-slow').classList.toggle('on', game.slowMo);
  },
  flipGravity() {
    game.gravSign = -game.gravSign;
    showToast(game.gravSign < 0 ? 'Gravity flipped — everything floats up!' : 'Gravity back to normal');
  },
  setGravityScale(s) { game.gravityScale = s; },
  setWind(v) { game.world.wind = v; },
  clearPlayer() {
    game.world.clearPlayer();
    game.score = 0;
    showToast('Cleared — fresh sky');
    updateHud();
  },
  toggleHelp() {
    const el = document.getElementById('help');
    el.style.display = el.style.display === 'block' ? 'none' : 'block';
  },
  closeHelp() { document.getElementById('help').style.display = 'none'; },
  setChallenge(id) {
    if (id === game.challengeId) return;
    setupChallenge(id);
    showToast(CHALLENGES[id].title + ' — good luck!');
  },
  pointerHover(x, y) {
    if (game.tool === 'grab' || game.tool === 'erase') { game.ghost = null; return; }
    if (game.tool === 'spring' || game.tool === 'bomb') { game.ghost = null; return; }
    const size = SIZES[game.tool][game.sizeIndex];
    game.ghost = game.tool === 'ball' || game.tool === 'wheel'
      ? { shape: 'circle', x, y, r: size, color: COLORS[game.tool], angle: 0 }
      : { shape: 'box', x, y, w: size, h: game.tool === 'plank' ? 12 : size, color: COLORS[game.tool], angle: game.rotateAngle };
  },
  pointerDown(x, y) {
    audio.ensureAudio();
    if (game.tool === 'grab') {
      const b = bodyAt(x, y);
      if (b && !b.static) { game.dragBody = b; game.dragPoint = { x, y }; }
      return;
    }
    if (game.tool === 'erase') {
      const b = bodyAt(x, y);
      if (b && !b.static && !b.ground) { game.world.remove(b); audio.playPop(); }
      return;
    }
    if (game.tool === 'bomb') { detonate(x, y); return; }
    if (game.tool === 'spring') {
      const b = bodyAt(x, y);
      if (!b) { game.springFrom = null; return; }
      if (!game.springFrom) {
        game.springFrom = { body: b, x, y };
        showToast('Spring: now click a second part');
        return;
      }
      if (game.springFrom.body === b) { game.springFrom = null; return; }
      const a = game.springFrom.body;
      const la = localOffset(a, game.springFrom.x, game.springFrom.y);
      const lb = localOffset(b, x, y);
      game.world.addJoint(a, b, la.x, la.y, lb.x, lb.y, 0.9);
      audio.playClick();
      showToast('Spring linked!');
      game.springFrom = null;
      return;
    }
    spawnPart(game.tool, x, y);
  },
  pointerMove(x, y) {
    if (game.dragBody) {
      game.dragPoint = { x, y };
      return;
    }
    ctrl.pointerHover(x, y);
  },
  pointerUp() {
    game.dragBody = null;
    game.dragPoint = null;
  },
};

function localOffset(body, wx, wy) {
  const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
  const dx = wx - body.x, dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

function render() {
  // Keep the backing store in sync with the window: a shot-mode render
  // that runs before layout settles would otherwise draw into a 0-size
  // canvas and show nothing.
  const wantW = Math.floor(window.innerWidth * (game.dpr || 1));
  const wantH = Math.floor(window.innerHeight * (game.dpr || 1));
  if (canvas.width !== wantW || canvas.height !== wantH) {
    canvas.width = wantW;
    canvas.height = wantH;
  }
  const cw = canvas.width, ch = canvas.height;
  const dpr = game.dpr || 1;
  ctx.setTransform((cw / WORLD_W), 0, 0, (ch / WORLD_H), 0, 0);
  drawScene(ctx, WORLD_W, WORLD_H, game.world, {
    shakeX: game.particles.shakeX,
    shakeY: game.particles.shakeY,
    ghost: game.ghost,
    dragBody: game.dragBody,
  }, game.time);
  game.particles.draw(ctx);
  void dpr;
}

function stepGame(dt) {
  const world = game.world;
  world.gravity = 900 * game.gravityScale * game.gravSign;
  // Dragged body follows the pointer with a stiff spring.
  if (game.dragBody && game.dragPoint) {
    const b = game.dragBody;
    const k = 14;
    b.vx = (game.dragPoint.x - b.x) * k;
    b.vy = (game.dragPoint.y - b.y) * k;
    b.vx = Math.max(-900, Math.min(900, b.vx));
    b.vy = Math.max(-900, Math.min(900, b.vy));
    b.angVel *= 0.9;
  }
  world.step(dt);
  if (world.blastFlash) {
    world.blastFlash.t -= dt * 2.2;
    if (world.blastFlash.t <= 0) world.blastFlash = null;
  }
  game.particles.update(dt);
  // Impact feedback.
  for (const ev of world.impactEvents) {
    game.particles.dust(ev.x, ev.y, Math.min(8, Math.floor(ev.speed / 120)));
    audio.playThud(ev.speed);
    if (ev.speed > 500) game.particles.addShake(3);
  }
  // Challenge progress.
  const chal = CHALLENGES[game.challengeId];
  if (chal.check && !game.challengeState.done) {
    const res = chal.check(world, game.challengeState, dt);
    game.challengeState.progress = res.progress;
    if (res.done) {
      game.challengeState.done = true;
      const bonus = game.challengeId === 'tower' ? 100 : game.challengeId === 'bridge' ? 150 : 200;
      game.score += bonus;
      audio.playWin();
      showBanner('CHALLENGE COMPLETE!', `${res.message}  +${bonus} points`);
      setStatus(`Challenge complete: ${res.message}`);
    } else if (res.message) {
      document.getElementById('chal-goal').textContent = res.message;
    }
  }
  game.elapsed += dt;
}

let last = performance.now();
let acc = 0;
let hudTimer = 0;

function loop(now) {
  if (game.shotMode) return;
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  game.time += dt;
  if (!game.paused) {
    const scale = game.slowMo ? 0.4 : 1;
    acc += dt * scale;
    let n = 0;
    while (acc >= FIXED_DT && n < 5) {
      stepGame(FIXED_DT);
      acc -= FIXED_DT;
      n++;
    }
    if (n === 5) acc = 0;
  }
  render();
  hudTimer += dt;
  if (hudTimer > 0.15) { hudTimer = 0; updateHud(); }
}

// Boot.
setupChallenge('free');
ctrl.world = game.world;
attachInput(canvas, ctrl);

// Shot mode: deterministic scenes for the screenshots, no game loop.
const params = new URLSearchParams(location.search);
if (params.get('shot')) {
  game.shotMode = true;
  setupShot(game, params, { render, updateHud, setScore: (s) => { game.score = s; } });
} else {
  requestAnimationFrame(loop);
}

// Expose a tiny debug handle for headless verification (not a game feature).
window.__tumbleworks = {
  game,
  bodyCount: () => game.world.bodies.length,
  step: (n) => { for (let i = 0; i < n; i++) stepGame(FIXED_DT); },
  state: () => ({
    bodies: game.world.bodies.length,
    moving: game.world.bodies.filter((b) => Math.hypot(b.vx, b.vy) > 20).length,
    score: game.score,
    challenge: game.challengeId,
  }),
};
