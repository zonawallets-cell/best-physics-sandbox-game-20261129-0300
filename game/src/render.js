// Tumbleworks renderer — draws the whole scene on one canvas:
// day sky, sun, drifting clouds, hills, ground, every body, every spring
// joint, the challenge line / flag / gap, and the placement ghost.

import { boxCorners } from './physics.js';

const SKY_TOP = '#7ec3ee';
const SKY_BOTTOM = '#d9efff';
const HILL_FAR = '#a8c98f';
const HILL_NEAR = '#8fb573';

export function drawScene(ctx, W, H, world, view, time) {
  const { floorY } = world.bounds;
  ctx.save();
  ctx.translate(view.shakeX || 0, view.shakeY || 0);

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(0.75, SKY_BOTTOM);
  sky.addColorStop(1, '#f6e7c1');
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, W + 40, H + 40);

  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(W - 150, 92, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath(); ctx.arc(W - 150, 92, 64, 0, Math.PI * 2); ctx.fill();

  // Clouds drift slowly.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 263 + time * 6) % (W + 320)) - 160;
    const cy = 60 + (i % 3) * 52;
    cloud(ctx, cx, cy, 1 + (i % 2) * 0.35);
  }

  // Hills.
  ctx.fillStyle = HILL_FAR;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, floorY - 46 - Math.sin(x * 0.004 + 1.2) * 26);
  ctx.lineTo(W, floorY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = HILL_NEAR;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, floorY - 18 - Math.sin(x * 0.007 + 4) * 14);
  ctx.lineTo(W, floorY); ctx.closePath(); ctx.fill();

  // Ground: draw each ground body as grass-topped earth so the bridge
  // challenge's canyon reads as two cliffs.
  for (const b of world.bodies) {
    if (!b.ground) continue;
    const cs = boxCorners(b);
    ctx.fillStyle = '#6d5a3a';
    ctx.beginPath();
    ctx.moveTo(cs[0].x, cs[0].y); ctx.lineTo(cs[1].x, cs[1].y);
    ctx.lineTo(cs[2].x, cs[2].y); ctx.lineTo(cs[3].x, cs[3].y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#69a84f';
    ctx.fillRect(Math.min(cs[0].x, cs[3].x), Math.min(cs[0].y, cs[1].y) - 2, b.w, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(Math.min(cs[0].x, cs[3].x), Math.min(cs[0].y, cs[1].y) + 10, b.w, 3);
  }

  // Challenge target line (tower) with label.
  if (world.targetLineY) {
    ctx.strokeStyle = '#ffcf3f';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.moveTo(40, world.targetLineY); ctx.lineTo(W - 40, world.targetLineY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#7a5b00';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('▲ TARGET HEIGHT', 180, world.targetLineY - 10);
  }

  // Bridge flag on the far cliff.
  if (world.flagX) {
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(world.flagX, floorY - 64); ctx.lineTo(world.flagX, floorY); ctx.stroke();
    ctx.fillStyle = '#5ee6a8';
    ctx.beginPath();
    ctx.moveTo(world.flagX, floorY - 64); ctx.lineTo(world.flagX + 34, floorY - 54); ctx.lineTo(world.flagX, floorY - 44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1d5c38';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('FINISH', world.flagX - 8, floorY - 72);
  }

  // Spring joints as green cords.
  ctx.strokeStyle = '#2fae6e';
  ctx.lineWidth = 3;
  for (const j of world.joints) {
    const ca = Math.cos(j.a.angle), sa = Math.sin(j.a.angle);
    const cb = Math.cos(j.b.angle), sb = Math.sin(j.b.angle);
    const ax = j.a.x + j.ax * ca - j.ay * sa, ay = j.a.y + j.ax * sa + j.ay * ca;
    const bx = j.b.x + j.bx * cb - j.by * sb, by = j.b.y + j.bx * sb + j.by * cb;
    ctx.beginPath(); ctx.moveTo(ax, ay);
    const mx = (ax + bx) / 2, my = (ay + by) / 2 + 7;
    ctx.quadraticCurveTo(mx, my, bx, by);
    ctx.stroke();
  }

  // Bodies.
  for (const b of world.bodies) {
    if (b.ground) continue;
    drawBody(ctx, b);
  }

  // Bomb blast flash.
  if (world.blastFlash && world.blastFlash.t > 0) {
    const f = world.blastFlash;
    const a = Math.max(0, f.t);
    ctx.fillStyle = `rgba(255, 190, 80, ${0.55 * a})`;
    ctx.beginPath(); ctx.arc(f.x, f.y, 120 * (1.4 - a * 0.4), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 220, ${0.7 * a})`;
    ctx.beginPath(); ctx.arc(f.x, f.y, 55 * (1.3 - a * 0.3), 0, Math.PI * 2); ctx.fill();
  }

  // Placement ghost (the part about to be dropped).
  if (view.ghost) drawGhost(ctx, view.ghost);

  // Dragged-body highlight.
  if (view.dragBody) {
    ctx.strokeStyle = 'rgba(255, 207, 63, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(view.dragBody.x, view.dragBody.y, (view.dragBody.r || 40) + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 48 * s, y, 22 * s, 0, Math.PI * 2);
  ctx.fill();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const dark = shade(b.color, -34);
  const light = shade(b.color, 26);
  if (b.shape === 'circle') {
    const grad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.2, 0, 0, b.r);
    grad.addColorStop(0, light);
    grad.addColorStop(1, b.color);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
    // Spoke so rotation is visible (wheels especially).
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.r * 0.8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-b.r * 0.5, b.r * 0.65); ctx.stroke();
    if (b.label === 'bomb') {
      ctx.fillStyle = '#ff6b5e';
      ctx.beginPath(); ctx.arc(b.r * 0.45, -b.r * 0.55, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (b.target) {
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.max(11, b.r * 0.7)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
  } else {
    const grad = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
    grad.addColorStop(0, light);
    grad.addColorStop(1, b.color);
    ctx.fillStyle = grad;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, Math.min(6, b.h / 3));
    ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
    // Wood grain for planks, bolt dots for boxes.
    if (b.h <= 16) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-b.w / 2 + 6, 0); ctx.lineTo(b.w / 2 - 6, 0); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.arc(-b.w / 2 + 7, -b.h / 2 + 7, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.w / 2 - 7, b.h / 2 - 7, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    if (b.target) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGhost(ctx, g) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle || 0);
  ctx.fillStyle = g.color;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  if (g.shape === 'circle') {
    ctx.beginPath(); ctx.arc(0, 0, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    roundRect(ctx, -g.w / 2, -g.h / 2, g.w, g.h, 4);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
