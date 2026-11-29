// Tumbleworks physics engine — a small original 2D rigid-body engine.
// Bodies are circles or boxes. Collisions: circle-circle, circle-box and
// box-box (SAT). Contacts are solved with sequential impulses, Coulomb
// friction and Baumgarte positional correction. Distance joints act as
// springs/rods that hold builds together (cars, bridges, cranes).

export const TAU = Math.PI * 2;

let nextBodyId = 1;

export function makeBody(opts) {
  const b = {
    id: nextBodyId++,
    shape: opts.shape || 'box', // 'circle' | 'box'
    x: opts.x || 0, y: opts.y || 0,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, angVel: opts.angVel || 0,
    r: opts.r || 0, w: opts.w || 0, h: opts.h || 0,
    density: opts.density ?? 1,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.45,
    color: opts.color || '#7fa8d8',
    label: opts.label || '',
    static: !!opts.static,
    player: opts.player !== false, // player-placed (counted, clearable)
    born: opts.born || 0,
    sleepTimer: 0,
    target: !!opts.target, // knockdown target crate
    wheel: !!opts.wheel,
  };
  if (b.shape === 'circle') {
    b.mass = Math.PI * b.r * b.r * b.density;
    b.inertia = 0.5 * b.mass * b.r * b.r;
  } else {
    b.mass = b.w * b.h * b.density;
    b.inertia = (b.mass * (b.w * b.w + b.h * b.h)) / 12;
  }
  if (b.static) { b.mass = Infinity; b.inertia = Infinity; }
  b.invMass = b.mass === Infinity ? 0 : 1 / b.mass;
  b.invInertia = b.inertia === Infinity ? 0 : 1 / b.inertia;
  return b;
}

// Corners of a box body in world space.
export function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({ x: b.x + px * c - py * s, y: b.y + px * s + py * c }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function projectBox(corners, ax) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax.x + p.y * ax.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function closestPointOnBox(b, px, py) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = px - b.x, dy = py - b.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const cx = Math.max(-b.w / 2, Math.min(b.w / 2, lx));
  const cy = Math.max(-b.h / 2, Math.min(b.h / 2, ly));
  const wc = Math.cos(b.angle), ws = Math.sin(b.angle);
  return { x: b.x + cx * wc - cy * ws, y: b.y + cx * ws + cy * wc, localX: lx, localY: ly };
}

// One contact: normal from A to B, penetration depth, contact point.
function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const pen = a.r + b.r - dist;
  if (pen <= 0) return [];
  return [{ ax: a, bx: b, nx: dx / dist, ny: dy / dist, pen, px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r }];
}

function collideCircleBox(circle, box) {
  const cp = closestPointOnBox(box, circle.x, circle.y);
  let dx = circle.x - cp.x, dy = circle.y - cp.y;
  let dist = Math.hypot(dx, dy);
  const inside = cp.localX === Math.max(-box.w / 2, Math.min(box.w / 2, cp.localX)) &&
    cp.localY === Math.max(-box.h / 2, Math.min(box.h / 2, cp.localY)) &&
    Math.abs(cp.localX) < box.w / 2 && Math.abs(cp.localY) < box.h / 2;
  if (dist < 0.0001) {
    // Circle centre is inside the box: push out along the smallest penetration axis.
    const px = box.w / 2 - Math.abs(cp.localX), py = box.h / 2 - Math.abs(cp.localY);
    const c = Math.cos(box.angle), s = Math.sin(box.angle);
    if (px < py) { dx = (cp.localX >= 0 ? c : -c); dy = (cp.localX >= 0 ? s : -s); dist = 1; return [{ ax: box, bx: circle, nx: dx, ny: dy, pen: px + circle.r, px: cp.x, py: cp.y }]; }
    dx = cp.localY >= 0 ? -s : s; dy = cp.localY >= 0 ? c : -c; dist = 1;
    return [{ ax: box, bx: circle, nx: dx, ny: dy, pen: py + circle.r, px: cp.x, py: cp.y }];
  }
  if (dist >= circle.r) return [];
  // Normal must point from box (A) to circle (B).
  return [{ ax: box, bx: circle, nx: dx / dist, ny: dy / dist, pen: circle.r - dist, px: cp.x, py: cp.y }];
}

function collideBoxBox(a, b) {
  const ca = boxCorners(a), cb = boxCorners(b);
  const axesA = boxAxes(a), axesB = boxAxes(b);
  const axes = [...axesA, ...axesB];
  let minOverlap = Infinity, bestAxis = null, bestFromA = true;
  for (let k = 0; k < axes.length; k++) {
    const ax = axes[k];
    const pa = projectBox(ca, ax), pb = projectBox(cb, ax);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = ax; bestFromA = k < 2; }
  }
  // Face the axis from A toward B.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Face clipping (Box2D-lite style): the reference face is the face of the
  // box that owns the separating axis, on the side facing the other box;
  // the incident edge is the edge of the other box facing back. Clipping
  // the incident edge to the reference face's span yields up to two contact
  // points spread across the face — even when one box is tilted, so a
  // resting stack gets a torque-resisting pair instead of a single pivot
  // at the digging corner (the old "corners inside the other box" test
  // returned one point there, and stacks slowly tipped over).
  const ref = bestFromA ? a : b;
  const inc = bestFromA ? b : a;
  const incCorners = bestFromA ? cb : ca;
  const refCorners = bestFromA ? ca : cb;
  // Reference face normal points from the reference box toward the incident.
  const fnx = bestFromA ? nx : -nx, fny = bestFromA ? ny : -ny;
  const tx = -ny, ty = nx; // tangent (same for both; sign irrelevant)
  // Reference face plane: farthest ref corner along the face normal.
  let halfExtent = -Infinity;
  for (const p of refCorners) {
    const d = (p.x - ref.x) * fnx + (p.y - ref.y) * fny;
    if (d > halfExtent) halfExtent = d;
  }
  const faceCx = ref.x + fnx * halfExtent, faceCy = ref.y + fny * halfExtent;
  let halfW = 0;
  for (const p of refCorners) {
    const d = Math.abs((p.x - faceCx) * tx + (p.y - faceCy) * ty);
    if (d > halfW) halfW = d;
  }
  // Incident edge: the two incident corners farthest toward the reference
  // face (smallest projection along n when incident is B, largest when A).
  const alongN = (p) => p.x * nx + p.y * ny;
  const sorted = [...incCorners].sort((p, q) => bestFromA ? alongN(p) - alongN(q) : alongN(q) - alongN(p));
  const edge = sorted.slice(0, 2);
  // Clip the edge to the reference face's tangential span.
  const faceT = faceCx * tx + faceCy * ty;
  const points = [];
  for (const p of edge) {
    const t = Math.max(faceT - halfW, Math.min(faceT + halfW, p.x * tx + p.y * ty));
    // Rebuild the point: keep its normal coordinate, clamp its tangent one.
    const nCoord = p.x * nx + p.y * ny;
    points.push({ x: nx * nCoord + tx * t, y: ny * nCoord + ty * t });
  }
  const uniq = [];
  for (const p of points) {
    if (!uniq.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 3)) uniq.push(p);
  }
  if (uniq.length === 0) uniq.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return uniq.map((p) => ({ ax: a, bx: b, nx, ny, pen: minOverlap, px: p.x, py: p.y }));
}

export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    // collideCircleBox returns contacts with normal from box to circle;
    // flip each so the normal runs A -> B.
    return collideCircleBox(a, b).map((c) => ({ ax: a, bx: b, nx: -c.nx, ny: -c.ny, pen: c.pen, px: c.px, py: c.py }));
  }
  if (a.shape === 'box' && b.shape === 'circle') return collideCircleBox(b, a);
  return collideBoxBox(a, b);
}

function cross2(rx, ry, vx, vy) { return rx * vy - ry * vx; }

function applyImpulse(c, jx, jy) {
  const { ax, bx } = c;
  const rax = c.px - ax.x, ray = c.py - ax.y;
  const rbx = c.px - bx.x, rby = c.py - bx.y;
  ax.vx -= jx * ax.invMass; ax.vy -= jy * ax.invMass;
  ax.angVel -= cross2(rax, ray, jx, jy) * ax.invInertia;
  bx.vx += jx * bx.invMass; bx.vy += jy * bx.invMass;
  bx.angVel += cross2(rbx, rby, jx, jy) * bx.invInertia;
}

function solveContact(c, dt) {
  const { ax, bx } = c;
  const rax = c.px - ax.x, ray = c.py - ax.y;
  const rbx = c.px - bx.x, rby = c.py - bx.y;
  const rvx = (bx.vx - rby * bx.angVel) - (ax.vx - ray * ax.angVel);
  const rvy = (bx.vy + rbx * bx.angVel) - (ax.vy + rax * ax.angVel);
  const vn = rvx * c.nx + rvy * c.ny;
  const rnA = cross2(rax, ray, c.nx, c.ny);
  const rnB = cross2(rbx, rby, c.nx, c.ny);
  const massSum = ax.invMass + bx.invMass + rnA * rnA * ax.invInertia + rnB * rnB * bx.invInertia;
  if (massSum === 0) return 0;
  const e = Math.min(ax.restitution, bx.restitution);
  // Velocity part of the impulse. Contacts only ever push bodies apart:
  // a negative velocity impulse would GLUE separating bodies together, and
  // the solver would then share one body's support with the body above it
  // (a resting stack slowly sinking as a unit). Clamp it at zero.
  // (Penetration itself is fixed by the positional pass below, not by a
  // velocity bias: a Baumgarte bias injects energy and makes stacks tip.)
  const jn = Math.max(0, -(vn - (vn < -1.2 ? -e * vn : 0)) / massSum);
  const jx = jn * c.nx, jy = jn * c.ny;
  applyImpulse(c, jx, jy);
  // Friction, from the relative velocity AFTER the normal impulse: using
  // the pre-impulse velocity here can apply friction in the wrong
  // direction and spin resting boxes. Effective mass along the tangent.
  const rvx2 = (bx.vx - rby * bx.angVel) - (ax.vx - ray * ax.angVel);
  const rvy2 = (bx.vy + rbx * bx.angVel) - (ax.vy + rax * ax.angVel);
  const tx = -c.ny, ty = c.nx;
  const vt = rvx2 * tx + rvy2 * ty;
  const rtA = cross2(rax, ray, tx, ty);
  const rtB = cross2(rbx, rby, tx, ty);
  const massSumT = ax.invMass + bx.invMass + rtA * rtA * ax.invInertia + rtB * rtB * bx.invInertia;
  const mu = Math.sqrt(ax.friction * bx.friction);
  let jt = massSumT === 0 ? 0 : -vt / massSumT;
  jt = Math.max(-mu * Math.abs(jn), Math.min(mu * Math.abs(jn), jt));
  applyImpulse(c, jt * tx, jt * ty);
  return Math.abs(vn);
}

export class PhysicsWorld {
  constructor() {
    this.bodies = [];
    this.joints = []; // {a, b, ax, ay, bx, by, rest, stiffness}
    this.gravity = 900; // px/s^2, scaled by slider
    this.wind = 0; // px/s^2 horizontal
    this.bounds = { w: 1280, h: 720, floorY: 660 };
    this.impactEvents = []; // {x, y, speed} filled each step for particles/sound
  }

  add(body) { this.bodies.push(body); return body; }
  remove(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
  }
  addJoint(a, b, ax, ay, bx, by, stiffness = 0.9) {
    const rest = Math.hypot((b.x + bx) - (a.x + ax), (b.y + by) - (a.y + ay));
    const j = { a, b, ax, ay, bx, by, rest, stiffness };
    this.joints.push(j);
    return j;
  }
  clearPlayer() {
    for (const b of [...this.bodies]) if (b.player) this.remove(b);
    this.joints = [];
  }

  explode(x, y, radius, power) {
    for (const b of this.bodies) {
      if (b.static) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const f = power * fall;
      b.vx += (dx / d) * f;
      b.vy += (dy / d) * f - power * 0.25 * fall;
      b.angVel += (Math.random() - 0.5) * 14 * fall;
      b.sleepTimer = 0;
    }
  }

  step(dt) {
    this.impactEvents.length = 0;
    const sub = 4;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h);
    // Kill plane: anything that fell through a gap (bridge canyon) or off
    // the world is gone. Ground bodies sit above this line; resting bodies
    // never reach it.
    const killY = this.bounds.floorY + 300;
    for (const b of [...this.bodies]) {
      if (!b.static && b.y > killY) this.remove(b);
    }
  }

  substep(dt) {
    const g = this.gravity, wind = this.wind;
    for (const b of this.bodies) {
      if (b.static) continue;
      b.vy += g * dt;
      b.vx += wind * dt;
      // Mild air drag keeps stacks calm and throws readable.
      b.vx *= (1 - 0.02 * dt * 60 * 0.016);
      b.vy *= (1 - 0.005 * dt * 60 * 0.016);
      b.angVel *= (1 - 0.05 * dt * 60 * 0.016);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.angVel * dt;
    }
    // World bounds: side walls and ceiling only, using real shape extents.
    // There is deliberately NO floor clamp here: the ground is a real static
    // body (see scenes.js addGround), and a second, corner-based floor clamp
    // fights the ground body's own contacts and slowly tips resting stacks.
    // Bodies that fall through a gap (bridge challenge) are removed by the
    // kill plane in step().
    const { w } = this.bounds;
    for (const b of this.bodies) {
      if (b.static) continue;
      let rad, leftmost, rightmost;
      if (b.shape === 'circle') {
        rad = b.r; leftmost = b.x - b.r; rightmost = b.x + b.r;
      } else {
        const cs = boxCorners(b);
        leftmost = Math.min(...cs.map((p) => p.x));
        rightmost = Math.max(...cs.map((p) => p.x));
        rad = Math.max(b.w, b.h) / 2;
      }
      if (leftmost < 0) { b.x -= leftmost; if (b.vx < 0) b.vx = -b.vx * b.restitution; }
      if (rightmost > w) { b.x -= rightmost - w; if (b.vx > 0) b.vx = -b.vx * b.restitution; }
      if (b.y - rad < -400) { b.y = -400 + rad; b.vy = Math.abs(b.vy) * 0.5; }
    }
    // Collisions, solved a few iterations for stable stacks.
    const bodies = this.bodies;
    for (let iter = 0; iter < 6; iter++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i], b = bodies[j];
          if (a.static && b.static) continue;
          if (a.invMass === 0 && b.invMass === 0) continue;
          const contacts = collide(a, b);
          for (const c of contacts) {
            const impact = solveContact(c, dt);
            if (iter === 0 && impact > 320) {
              this.impactEvents.push({ x: c.px, y: c.py, speed: impact });
            }
          }
        }
      }
    }
    // Positional correction: push overlapping bodies apart along the
    // contact normal (40% of the penetration past a 0.5px slop). This moves
    // positions only — no velocity is injected — so resting stacks settle
    // instead of gaining energy and tipping over.
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.static && b.static) continue;
        const total = a.invMass + b.invMass;
        if (total === 0) continue;
        for (const c of collide(a, b)) {
          const corr = Math.max(0, c.pen - 0.5) * 0.4;
          if (corr <= 0) continue;
          const fa = (a.invMass / total) * corr, fb = (b.invMass / total) * corr;
          a.x -= c.nx * fa; a.y -= c.ny * fa;
          b.x += c.nx * fb; b.y += c.ny * fb;
        }
      }
    }
    // Joints: pull anchor points toward their rest length.
    for (let iter = 0; iter < 3; iter++) {
      for (const j of this.joints) {
        const ca = Math.cos(j.a.angle), sa = Math.sin(j.a.angle);
        const cb = Math.cos(j.b.angle), sb = Math.sin(j.b.angle);
        const ax = j.a.x + j.ax * ca - j.ay * sa, ay = j.a.y + j.ax * sa + j.ay * ca;
        const bx = j.b.x + j.bx * cb - j.by * sb, by = j.b.y + j.bx * sb + j.by * cb;
        let dx = bx - ax, dy = by - ay;
        const d = Math.hypot(dx, dy) || 0.0001;
        dx /= d; dy /= d;
        const diff = (d - j.rest) * j.stiffness * 0.5;
        const total = j.a.invMass + j.b.invMass;
        if (total === 0) continue;
        const fa = (j.a.invMass / total) * diff, fb = (j.b.invMass / total) * diff;
        j.a.x += dx * fa; j.a.y += dy * fa;
        j.b.x -= dx * fb; j.b.y -= dy * fb;
      }
    }
    // Calm snap (sleeping): a body that has been nearly still for a while
    // gets its velocities zeroed outright. Sequential-impulse solvers leave
    // a few px/s of residual velocity in resting stacks, and that jitter
    // accumulates through a tall stack into a slow tip-over. Snapping it
    // away keeps towers standing; a body that is pushed, grabbed or
    // exploded wakes instantly because its speed jumps past the threshold.
    for (const b of this.bodies) {
      if (b.static) continue;
      const sp = Math.hypot(b.vx, b.vy) + Math.abs(b.angVel) * 20;
      if (sp < 5 && Math.abs(b.angVel) < 0.06) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.5) { b.vx = 0; b.vy = 0; b.angVel = 0; }
      } else b.sleepTimer = 0;
    }
  }
}
