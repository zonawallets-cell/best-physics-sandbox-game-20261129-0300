// Tumbleworks particles — dust puffs, sparks, debris and screen shake.
// Purely cosmetic: they make impacts and explosions feel weighty without
// touching the physics simulation.

export class Particles {
  constructor() {
    this.list = [];
    this.shake = 0; // remaining shake magnitude in px
    this.shakeX = 0;
    this.shakeY = 0;
  }

  burst(x, y, n, color, speed, life, size, gravity) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.list.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25,
        life: life * (0.5 + Math.random() * 0.5),
        maxLife: life,
        size: size * (0.6 + Math.random() * 0.8),
        color, gravity: gravity ?? 500,
      });
    }
  }

  dust(x, y, n = 6) { this.burst(x, y, n, '#cbb98f', 90, 0.6, 4, 120); }
  sparks(x, y, n = 14) { this.burst(x, y, n, '#ffb347', 320, 0.5, 3, 700); }
  explosion(x, y) {
    this.burst(x, y, 42, '#ff9a3d', 520, 0.9, 6, 600);
    this.burst(x, y, 26, '#ff5e3d', 380, 0.7, 5, 500);
    this.burst(x, y, 18, '#5a5f6e', 180, 1.2, 8, 60);
    this.shake = Math.max(this.shake, 16);
  }

  addShake(amount) { this.shake = Math.max(this.shake, amount); }

  update(dt) {
    for (const p of this.list) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.life -= dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
    if (this.shake > 0.2) {
      this.shakeX = (Math.random() - 0.5) * this.shake;
      this.shakeY = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.001, dt); // fast decay
      if (this.shake < 0.2) { this.shake = 0; this.shakeX = 0; this.shakeY = 0; }
    } else { this.shakeX = 0; this.shakeY = 0; }
  }

  draw(ctx) {
    for (const p of this.list) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
