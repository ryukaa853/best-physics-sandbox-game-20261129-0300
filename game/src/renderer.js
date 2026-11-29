// renderer.js — draws the whole world on one canvas: sky, hills, the ground
// with its gap, every part with its material look, stress colours on straining
// joints, explosion sparks and the build ghost. All art is drawn from code;
// there are no image assets anywhere in the game.

import { WORLD } from './physics.js';

const WOOD = ['#b07a3e', '#8a5a28', '#d9a05b'];
const STEEL = ['#7d94a8', '#5b7286', '#a9bccd'];
const ROPE_C = '#c9a86a';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.shake = 0;
    this.flash = 0;
  }

  addShake(amount) { this.shake = Math.min(14, this.shake + amount); }
  addFlash(amount) { this.flash = Math.min(0.5, this.flash + amount); }

  draw(engine, view) {
    const ctx = this.ctx;
    const W = WORLD.width, H = WORLD.height;
    ctx.save();
    if (this.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.86;
    }
    this.drawSky(ctx, W, H);
    this.drawGrid(ctx, W, H);
    this.drawGround(ctx, W, H);
    this.drawConstraints(ctx, engine);
    this.drawParts(ctx, engine);
    this.drawParticles(ctx, view.particles);
    if (view.ghost) this.drawGhost(ctx, view.ghost);
    if (view.grabLine) this.drawGrabLine(ctx, view.grabLine);
    ctx.restore();
    if (this.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 240, 200, ${this.flash})`;
      ctx.fillRect(0, 0, W, H);
      this.flash *= 0.8;
    }
  }

  drawSky(ctx, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1c2f4d');
    sky.addColorStop(0.55, '#2c4a6e');
    sky.addColorStop(1, '#3d5a74');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // sun and clouds, drawn once per frame from fixed positions
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(1120, 92, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 217, 138, 0.25)';
    ctx.beginPath(); ctx.arc(1120, 92, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220, 235, 250, 0.10)';
    for (const [x, y, r] of [[220, 90, 46], [520, 60, 60], [830, 120, 40]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + r * 0.7, y + 8, r * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    // distant hills
    ctx.fillStyle = '#24405e';
    ctx.beginPath();
    ctx.moveTo(0, WORLD.groundY);
    ctx.quadraticCurveTo(300, 520, 640, WORLD.groundY);
    ctx.quadraticCurveTo(980, 560, 1280, WORLD.groundY);
    ctx.closePath(); ctx.fill();
  }

  drawGrid(ctx, W, H) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 40; y < H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }

  drawGround(ctx, W, H) {
    const gy = WORLD.groundY;
    ctx.fillStyle = '#4a3b2c';
    ctx.fillRect(0, gy, WORLD.gapStart, H - gy);
    ctx.fillRect(WORLD.gapEnd, gy, W - WORLD.gapEnd, H - gy);
    // grassy top edge
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(0, gy, WORLD.gapStart, 8);
    ctx.fillRect(WORLD.gapEnd, gy, W - WORLD.gapEnd, 8);
    // dirt speckles
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 90; i++) {
      const x = (i * 137) % W;
      const y = gy + 14 + ((i * 53) % 56);
      if (x > WORLD.gapStart - 6 && x < WORLD.gapEnd + 6) continue;
      ctx.fillRect(x, y, 4, 3);
    }
    // the gap: a pit with a floor, so fallen parts land in it, visible
    ctx.fillStyle = '#241d16';
    ctx.fillRect(WORLD.gapStart, gy, WORLD.gapEnd - WORLD.gapStart, WORLD.pitFloorY - gy);
    ctx.fillStyle = '#3a2f24';
    ctx.fillRect(WORLD.gapStart, WORLD.pitFloorY, WORLD.gapEnd - WORLD.gapStart, H - WORLD.pitFloorY);
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(WORLD.gapStart, WORLD.pitFloorY, WORLD.gapEnd - WORLD.gapStart, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 10; i++) {
      const x = WORLD.gapStart + 12 + i * 15;
      ctx.fillRect(x, gy + 10 + ((i * 37) % 40), 5, 4);
    }
    // warn the player with chevrons and a label
    ctx.fillStyle = 'rgba(255, 190, 80, 0.85)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('— THE GAP — bridge it!', (WORLD.gapStart + WORLD.gapEnd) / 2, gy + 34);
    ctx.fillStyle = 'rgba(255, 190, 80, 0.5)';
    for (let i = 0; i < 3; i++) {
      const x = WORLD.gapStart + 24 + i * 52;
      ctx.beginPath();
      ctx.moveTo(x, gy + 52); ctx.lineTo(x + 14, gy + 62); ctx.lineTo(x, gy + 72);
      ctx.closePath(); ctx.fill();
    }
    // goal flag on the far side
    const fx = 1190;
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(fx, gy); ctx.lineTo(fx, gy - 64); ctx.stroke();
    ctx.fillStyle = '#ff5a5a';
    ctx.beginPath();
    ctx.moveTo(fx, gy - 64); ctx.lineTo(fx + 44, gy - 52); ctx.lineTo(fx, gy - 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('FINISH', fx + 22, gy + 22);
  }

  drawConstraints(ctx, engine) {
    for (const c of engine.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      if (c.type === 'rope') {
        ctx.strokeStyle = ROPE_C;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        continue;
      }
      // rods are drawn as part of their beam/block; only the stress tint here
      if (c.strain > 0.45) {
        ctx.strokeStyle = c.strain > 0.8 ? 'rgba(255, 70, 50, 0.9)' : 'rgba(255, 190, 60, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }

  drawParts(ctx, engine) {
    // Draw from the engine's part registry, so shared joints (bridge deck)
    // and multi-particle parts each draw exactly once.
    for (const part of engine.parts) {
      const pts = part.points.filter(p => !p.dead);
      if (pts.length === 0) continue;
      if (part.kind === 'beam') this.drawBeam(ctx, part, pts);
      else if (part.kind === 'block') this.drawBlock(ctx, engine, part, pts);
      else if (part.kind === 'wheel') this.drawWheel(ctx, part, pts);
      else if (part.kind === 'ball') this.drawBall(ctx, pts[0]);
      else if (part.kind === 'anchor') this.drawAnchor(ctx, pts[0]);
      else if (part.kind === 'rope') this.drawRopeKnots(ctx, pts);
    }
  }

  // A beam stretched past 1.5x its built length has torn loose: draw its ends
  // as dots instead of a beam spanning the screen.
  drawBeam(ctx, part, pts) {
    const [a, b] = pts;
    if (!a || !b) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const cols = part.material === 'steel' ? STEEL : WOOD;
    if (len > part.restLen * 1.5 || len < part.restLen * 0.3) {
      ctx.fillStyle = cols[1];
      for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(ang);
    ctx.fillStyle = cols[0];
    ctx.fillRect(0, -7, len, 14);
    ctx.fillStyle = cols[1];
    ctx.fillRect(0, 3, len, 4);
    ctx.fillStyle = cols[2];
    ctx.fillRect(0, -7, len, 3);
    ctx.fillStyle = '#2c2118';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(len, 0, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // A block whose corners have been flung apart is rubble: draw its surviving
  // joints as thin lines and its corners as dots, never a giant quad.
  drawBlock(ctx, engine, part, pts) {
    const cols = part.material === 'steel' ? STEEL : WOOD;
    if (pts.length === 4) {
      const size = part.size;
      let intact = true;
      for (let i = 0; i < 4; i++) {
        const e = Math.hypot(pts[(i + 1) % 4].x - pts[i].x, pts[(i + 1) % 4].y - pts[i].y);
        if (e > size * 1.5 || e < size * 0.4) { intact = false; break; }
      }
      if (intact) {
        ctx.fillStyle = cols[0];
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = cols[1];
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y);
        ctx.moveTo(pts[1].x, pts[1].y); ctx.lineTo(pts[3].x, pts[3].y);
        ctx.stroke();
        ctx.fillStyle = cols[2];
        for (const p of pts) {
          ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
        }
        return;
      }
      // rubble: surviving joints as lines, corners as dots
      ctx.strokeStyle = cols[1];
      ctx.lineWidth = 2;
      for (const c of engine.constraints) {
        if (c.broken || !pts.includes(c.a) || !pts.includes(c.b)) continue;
        ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
      }
    }
    ctx.fillStyle = cols[1];
    for (const p of pts) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawWheel(ctx, part, pts) {
    const hub = part.hub || pts[0];
    const rim = pts.filter(p => p !== hub);
    if (rim.length === 0) return;
    const cx = rim.reduce((s, p) => s + p.x, 0) / rim.length;
    const cy = rim.reduce((s, p) => s + p.y, 0) / rim.length;
    const r = Math.hypot(rim[0].x - cx, rim[0].y - cy);
    // A wheel whose rim has burst draws as loose dots, never a giant tyre.
    if (r > part.radius * 1.5 || r < part.radius * 0.5) {
      ctx.fillStyle = '#8d97a3';
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    // tyre
    ctx.fillStyle = '#26262b';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d3d44';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.stroke();
    // spokes
    ctx.strokeStyle = '#8d97a3';
    ctx.lineWidth = 3;
    for (const p of rim) {
      ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    // hub cap
    ctx.fillStyle = hub.motor ? '#ffb02e' : '#5b7286';
    ctx.beginPath(); ctx.arc(hub.x, hub.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(hub.x, hub.y, 3, 0, Math.PI * 2); ctx.fill();
  }

  drawBall(ctx, p) {
    const grad = ctx.createRadialGradient(p.x - 5, p.y - 6, 3, p.x, p.y, p.r);
    grad.addColorStop(0, '#ff8a7a');
    grad.addColorStop(0.6, '#e8442e');
    grad.addColorStop(1, '#8f1d10');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.22, 0, Math.PI * 2); ctx.fill();
  }

  drawAnchor(ctx, p) {
    ctx.fillStyle = '#c8d2dc';
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a5a68';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#4a5a68';
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
  }

  drawRopeKnots(ctx, pts) {
    ctx.fillStyle = ROPE_C;
    for (const p of pts) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawParticles(ctx, particles) {
    for (const pt of particles) {
      const life = pt.life / pt.maxLife;
      ctx.globalAlpha = Math.max(0, life);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * life + 1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGhost(ctx, ghost) {
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    if (ghost.kind === 'beam' || ghost.kind === 'rope') {
      ctx.beginPath(); ctx.moveTo(ghost.x1, ghost.y1); ctx.lineTo(ghost.x2, ghost.y2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(ghost.x1, ghost.y1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ghost.x2, ghost.y2, 4, 0, Math.PI * 2); ctx.fill();
    } else if (ghost.kind === 'block') {
      ctx.strokeRect(ghost.x - 22, ghost.y - 22, 44, 44);
    } else if (ghost.kind === 'wheel') {
      ctx.beginPath(); ctx.arc(ghost.x, ghost.y, 26, 0, Math.PI * 2); ctx.stroke();
    } else if (ghost.kind === 'ball') {
      ctx.beginPath(); ctx.arc(ghost.x, ghost.y, 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  drawGrabLine(ctx, line) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(line.x1, line.y1); ctx.lineTo(line.x2, line.y2); ctx.stroke();
    ctx.restore();
  }
}
