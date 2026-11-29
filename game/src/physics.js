// physics.js — a small deterministic Verlet physics engine written for Tumbleworks.
// Particles move by Verlet integration; distance constraints hold parts together;
// rods resist stretch and squash, ropes only resist stretch, and a constraint
// snaps when it is strained past its material limit. Fixed timestep, seeded
// randomness, no wall clock: the same inputs always replay the same scene.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD = {
  width: 1280,
  height: 720,
  groundY: 648,
  pitFloorY: 700,
  gapStart: 560,
  gapEnd: 720,
  wallLeft: 8,
  wallRight: 1272,
  ceiling: 8,
};

export class Particle {
  constructor(x, y, radius, mass, opts = {}) {
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.r = radius;
    this.mass = mass;
    this.pinned = !!opts.pinned;
    // a pinned particle never moves: its inverse mass is zero whatever its
    // nominal mass is, so constraints and collisions cannot drag it
    this.invMass = (mass > 0 && !this.pinned) ? 1 / mass : 0;
    this.partId = opts.partId ?? -1;
    this.kind = opts.kind ?? 'wood';
    this.motor = !!opts.motor;      // wheel hub: receives drive torque
    this.motorDir = opts.motorDir ?? 1;
    this.dead = false;
  }
}

export class Constraint {
  constructor(a, b, type, material) {
    this.a = a; this.b = b;
    this.type = type;               // 'rod' | 'rope'
    this.material = material;       // 'wood' | 'steel' | 'rope'
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.broken = false;
    this.strain = 0;                // 0 calm .. 1 about to snap
    // breaking stretch: steel is strong, wood snaps sooner, rope stretches far
    this.breakStretch = material === 'steel' ? 1.3 : material === 'rope' ? 2.2 : 1.45;
    this.stiffness = material === 'steel' ? 1 : material === 'rope' ? 0.85 : 0.9;
  }
}

export class Engine {
  constructor(seed = 1) {
    this.particles = [];
    this.constraints = [];
    this.parts = [];                // every buildable part, for drawing/erasing
    this.rand = mulberry32(seed);
    this.gravity = 900;             // px / s^2
    this.wind = 0;                  // px / s^2, -1 .. 1 scaled
    this.time = 0;
    this.stepCount = 0;
    this.brokenCount = 0;
    this.driveOn = false;           // rover motors only run while Drive is on
    this.impactEvents = [];         // {x, y, strength} filled by collisions
    this.iterations = 10;
  }

  addParticle(p) { this.particles.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }
  registerPart(part) { this.parts.push(part); return part; }

  removeParticle(p) {
    p.dead = true;
    this.constraints = this.constraints.filter(c => c.a !== p && c.b !== p);
    this.particles = this.particles.filter(q => q !== p);
  }

  step(dt) {
    const g = this.gravity * dt * dt;
    const w = this.wind * 260 * dt * dt;
    const damp = 0.999;
    for (const p of this.particles) {
      if (p.pinned || p.dead) continue;
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y;
      p.x += vx + w;
      p.y += vy + g;
    }
    this.applyMotors(dt);
    for (let i = 0; i < this.iterations; i++) this.satisfyConstraints();
    this.collide(dt);
    this.time += dt;
    this.stepCount++;
  }

  applyMotors(dt) {
    if (!this.driveOn) return;
    // A motorised wheel hub drives its rover two ways: it spins its rim
    // (so the wheels visibly roll) and it pushes the hub itself forward, up
    // to a top speed. The push is what actually climbs a ramp: point contacts
    // alone slip too much to carry a car up a steep slope. Both are capped,
    // so the rover tops out at a fast roll instead of flipping over.
    for (const p of this.particles) {
      if (!p.motor || p.pinned) continue;
      // hub push, capped at 5.5 px/step (~330 px/s: enough to clear the gap)
      const hvx = p.x - p.px;
      if (hvx * p.motorDir < 5.5) {
        p.x += 1200 * dt * dt * p.motorDir;
      }
      const rim = this.particles.filter(q => q.partId === p.partId && q !== p && !q.pinned);
      if (rim.length === 0) continue;
      // current spin of this wheel, in radians per step
      const q0 = rim[0];
      const rx = q0.x - p.x, ry = q0.y - p.y;
      const rvx = (q0.x - q0.px) - (p.x - p.px);
      const rvy = (q0.y - q0.py) - (p.y - p.py);
      const r2 = rx * rx + ry * ry || 1;
      const omega = (rx * rvy - ry * rvx) / r2;
      if (omega * p.motorDir >= 0.22) continue;
      for (const q of rim) {
        const dx = q.x - p.x, dy = q.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const tx = -dy / len, ty = dx / len;
        const f = 1800 * dt * dt * p.motorDir;
        q.x += tx * f; q.y += ty * f;
      }
    }
  }

  satisfyConstraints() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const ratio = dist / c.rest;
      // Joints fail under stretch, never under ordinary squash: a beam that is
      // squeezed settles instead of shattering. Only a severe crush snaps one.
      c.strain = Math.max(0, Math.min(1, (ratio - 1) / (c.breakStretch - 1)));
      // Ropes go slack under compression; rods push back both ways.
      if (c.type === 'rope' && ratio < 1) continue;
      // A rope never breaks by bunching up — only a rod snaps when crushed.
      if (ratio > c.breakStretch || (c.type === 'rod' && ratio < 0.4)) {
        c.broken = true;
        this.brokenCount++;
        this.impactEvents.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: 0.9, kind: 'snap' });
        continue;
      }
      const wa = a.invMass, wb = b.invMass;
      const sum = wa + wb;
      if (sum === 0) continue;
      const diff = (dist - c.rest) / dist;
      const k = c.stiffness * diff;
      const ox = dx * k, oy = dy * k;
      a.x += ox * (wa / sum); a.y += oy * (wa / sum);
      b.x -= ox * (wb / sum); b.y -= oy * (wb / sum);
    }
  }

  collide(dt) {
    const pts = this.particles;
    // particle vs particle
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      if (a.dead) continue;
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        // Coincident particles get a fixed nudge direction instead of an
        // exploding divide-by-zero push.
        const d = d2 < 0.25 ? 0.5 : Math.sqrt(d2);
        const nx = d2 < 0.25 ? 1 : dx / d;
        const ny = d2 < 0.25 ? 0 : dy / d;
        // A little slop (0.5 px) keeps resting stacks from jittering apart.
        const push = min - d - 0.5;
        if (push <= 0) continue;
        const wa = a.invMass, wb = b.invMass;
        const sum = wa + wb;
        if (sum === 0) continue;
        // Positional correction only: move each particle's previous position
        // by the same amount, so a resting contact injects no velocity and a
        // stack of blocks settles instead of shaking itself apart. A fast
        // ball still ploughs through, shoving particles aside step by step.
        const ox = nx * push, oy = ny * push;
        a.x -= ox * (wa / sum); a.y -= oy * (wa / sum);
        a.px -= ox * (wa / sum); a.py -= oy * (wa / sum);
        b.x += ox * (wb / sum); b.y += oy * (wb / sum);
        b.px += ox * (wb / sum); b.py += oy * (wb / sum);
        // Friction: damp the relative velocity along the contact tangent, so
        // stacked blocks stay stacked instead of sliding off each other.
        const rvx = (b.x - b.px) - (a.x - a.px);
        const rvy = (b.y - b.py) - (a.y - a.py);
        const tx = -ny, ty = nx;
        const vt = rvx * tx + rvy * ty;
        const damp = 0.5 * vt;
        a.px -= tx * damp * (wa / sum); a.py -= ty * damp * (wa / sum);
        b.px += tx * damp * (wb / sum); b.py += ty * damp * (wb / sum);
        const impact = Math.abs((b.x - b.px) - (a.x - a.px)) + Math.abs((b.y - b.py) - (a.y - a.py));
        if (impact > 2.2 && this.impactEvents.length < 24) {
          this.impactEvents.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: Math.min(1, impact / 9), kind: 'hit' });
        }
      }
    }
    // walls, ceiling and ground (the ground has a gap the player must bridge)
    for (const p of pts) {
      if (p.pinned || p.dead) continue;
      if (p.x < WORLD.wallLeft + p.r) { p.px += (WORLD.wallLeft + p.r) - p.x; p.x = WORLD.wallLeft + p.r; }
      if (p.x > WORLD.wallRight - p.r) { p.px += (WORLD.wallRight - p.r) - p.x; p.x = WORLD.wallRight - p.r; }
      if (p.y < WORLD.ceiling + p.r) { p.py += (WORLD.ceiling + p.r) - p.y; p.y = WORLD.ceiling + p.r; }
      if (p.y + p.r > WORLD.groundY) {
        const overGap = p.x > WORLD.gapStart && p.x < WORLD.gapEnd;
        if (!overGap) {
          // land with a small bounce: keep a quarter of the falling speed
          const vy = p.y - p.py;
          p.y = WORLD.groundY - p.r;
          p.py = p.y - vy * 0.25;
          // ground friction: wood and steel grip, balls and wheels keep rolling
          const grip = (p.kind === 'wood' || p.kind === 'steel') ? 0.6 : 0.96;
          p.px = p.x - (p.x - p.px) * grip;
        } else if (p.y + p.r > WORLD.pitFloorY) {
          // the pit under the gap has a floor: fallen parts land in it
          const vy = p.y - p.py;
          p.y = WORLD.pitFloorY - p.r;
          p.py = p.y - vy * 0.25;
          const grip = (p.kind === 'wood' || p.kind === 'steel') ? 0.6 : 0.96;
          p.px = p.x - (p.x - p.px) * grip;
        }
      }
    }
  }

  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.pinned || p.dead) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 1) continue;
      const f = (1 - d / radius) * power;
      p.x += (dx / d) * f;
      p.y += (dy / d) * f - f * 0.35;
    }
    // blasts also strain nearby joints so structures really come apart
    for (const c of this.constraints) {
      if (c.broken) continue;
      const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < radius * 0.7 && this.rand() < 0.55) {
        c.broken = true;
        this.brokenCount++;
      }
    }
    this.impactEvents.push({ x, y, strength: 1, kind: 'boom' });
  }

  clear() {
    this.particles = [];
    this.constraints = [];
    this.parts = [];
    this.brokenCount = 0;
    this.impactEvents = [];
    this.time = 0;
    this.stepCount = 0;
  }
}
