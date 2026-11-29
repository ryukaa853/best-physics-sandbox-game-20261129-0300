// parts.js — the buildable parts of Tumbleworks. Every part is a small family of
// particles joined by constraints, so beams bend, blocks crumple and wheels roll
// with the same engine. Materials: wood (light, snaps sooner), steel (heavy,
// strong), rope (stretchy, slack under compression), rubber (bouncy wheels).
// Each part registers itself on the engine so the renderer and the eraser can
// find it by its own particles, even when parts share a joint.

import { Particle, Constraint } from './physics.js';

let nextPartId = 1;

export function resetPartIds() { nextPartId = 1; }

function materialMass(material) {
  return material === 'steel' ? 3.2 : material === 'rope' ? 0.5 : 1.6;
}

// A beam: two end particles joined by a rod. `material` is 'wood' or 'steel'.
export function makeBeam(engine, x1, y1, x2, y2, material = 'wood') {
  const id = nextPartId++;
  const m = materialMass(material);
  const a = engine.addParticle(new Particle(x1, y1, 6, m, { partId: id, kind: material }));
  const b = engine.addParticle(new Particle(x2, y2, 6, m, { partId: id, kind: material }));
  engine.addConstraint(new Constraint(a, b, 'rod', material));
  const part = { id, kind: 'beam', material, points: [a, b], x1, y1, x2, y2, restLen: Math.hypot(x2 - x1, y2 - y1) };
  return engine.registerPart(part);
}

// A beam between two particles that already exist, so chains can share joints
// instead of stacking two particles on the same spot.
export function makeBeamFromParticles(engine, a, b, material = 'wood') {
  const id = nextPartId++;
  engine.addConstraint(new Constraint(a, b, 'rod', material));
  const part = { id, kind: 'beam', material, points: [a, b], x1: a.x, y1: a.y, x2: b.x, y2: b.y, restLen: Math.hypot(b.x - a.x, b.y - a.y) };
  return engine.registerPart(part);
}

// A block: four corner particles, edge rods plus both diagonals, so it holds
// its shape until it is hit hard enough to crumple.
export function makeBlock(engine, cx, cy, size = 44, material = 'wood') {
  const id = nextPartId++;
  const m = materialMass(material);
  const h = size / 2;
  const corners = [
    engine.addParticle(new Particle(cx - h, cy - h, 3, m, { partId: id, kind: material })),
    engine.addParticle(new Particle(cx + h, cy - h, 3, m, { partId: id, kind: material })),
    engine.addParticle(new Particle(cx + h, cy + h, 3, m, { partId: id, kind: material })),
    engine.addParticle(new Particle(cx - h, cy + h, 3, m, { partId: id, kind: material })),
  ];
  const link = (i, j) => engine.addConstraint(new Constraint(corners[i], corners[j], 'rod', material));
  link(0, 1); link(1, 2); link(2, 3); link(3, 0); link(0, 2); link(1, 3);
  const part = { id, kind: 'block', material, points: corners, cx, cy, size };
  return engine.registerPart(part);
}

// A wheel: a hub plus 8 rim particles, spokes and a rim ring. The hub can be
// motorised (see Engine.applyMotors) so rovers drive.
export function makeWheel(engine, cx, cy, radius = 26, motor = false) {
  const id = nextPartId++;
  const hub = engine.addParticle(new Particle(cx, cy, 7, 2.4, { partId: id, kind: 'rubber', motor, motorDir: 1 }));
  const rim = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rim.push(engine.addParticle(new Particle(
      cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 6, 0.9,
      { partId: id, kind: 'rubber' },
    )));
  }
  for (let i = 0; i < 8; i++) {
    engine.addConstraint(new Constraint(hub, rim[i], 'rod', 'steel'));
    engine.addConstraint(new Constraint(rim[i], rim[(i + 1) % 8], 'rod', 'steel'));
  }
  const part = { id, kind: 'wheel', material: 'rubber', points: [hub, ...rim], hub, cx, cy, radius };
  return engine.registerPart(part);
}

// A rope: a chain of small particles with rope constraints. It hangs, swings
// and goes slack, and can tie two points together.
export function makeRope(engine, x1, y1, x2, y2, segments = 8) {
  const id = nextPartId++;
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    pts.push(engine.addParticle(new Particle(
      x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 3.5, 0.5,
      { partId: id, kind: 'rope' },
    )));
  }
  for (let i = 0; i < segments; i++) {
    engine.addConstraint(new Constraint(pts[i], pts[i + 1], 'rope', 'rope'));
  }
  const part = { id, kind: 'rope', material: 'rope', points: pts, x1, y1, x2, y2 };
  return engine.registerPart(part);
}

// A rope that ends on a particle that already exists (a ball, a deck joint),
// so the rope really holds it instead of hanging beside it.
export function makeRopeTo(engine, x1, y1, target, segments = 8) {
  const id = nextPartId++;
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    pts.push(engine.addParticle(new Particle(
      x1 + (target.x - x1) * t, y1 + (target.y - y1) * t, 3.5, 1.0,
      { partId: id, kind: 'rope' },
    )));
  }
  pts.push(target);
  for (let i = 0; i < segments; i++) {
    engine.addConstraint(new Constraint(pts[i], pts[i + 1], 'rope', 'rope'));
  }
  const part = { id, kind: 'rope', material: 'rope', points: pts, x1, y1, x2: target.x, y2: target.y };
  return engine.registerPart(part);
}

// A rope between two particles that already exist (an anchor and a deck
// joint, an anchor and a ball): the chain includes both endpoints, so the
// rope really hangs from one and holds the other.
export function makeRopeBetween(engine, a, b, segments = 8) {
  const id = nextPartId++;
  const pts = [a];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    pts.push(engine.addParticle(new Particle(
      a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 3.5, 1.0,
      { partId: id, kind: 'rope' },
    )));
  }
  pts.push(b);
  for (let i = 0; i < segments; i++) {
    engine.addConstraint(new Constraint(pts[i], pts[i + 1], 'rope', 'rope'));
  }
  const part = { id, kind: 'rope', material: 'rope', points: pts, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  return engine.registerPart(part);
}

// A loose ball: one heavy particle that bounces, rolls and wrecks things.
export function makeBall(engine, x, y, radius = 16) {
  const id = nextPartId++;
  const p = engine.addParticle(new Particle(x, y, radius, radius * 0.28, { partId: id, kind: 'ball' }));
  const part = { id, kind: 'ball', material: 'steel', points: [p], x, y, radius };
  return engine.registerPart(part);
}

// An anchor: a pinned bolt the player can hang ropes and beams from.
export function makeAnchor(engine, x, y) {
  const id = nextPartId++;
  const p = engine.addParticle(new Particle(x, y, 7, 0, { partId: id, kind: 'anchor', pinned: true }));
  const part = { id, kind: 'anchor', material: 'steel', points: [p], x, y };
  return engine.registerPart(part);
}

// Remove every particle (and its constraints) that belongs to a part, and
// drop the part from the engine's registry. Shared joint particles survive
// while another part still uses them.
export function removePart(engine, part) {
  const shared = new Set();
  for (const other of engine.parts) {
    if (other === part) continue;
    for (const p of other.points) shared.add(p);
  }
  for (const p of part.points) {
    if (!shared.has(p)) engine.removeParticle(p);
  }
  engine.parts = engine.parts.filter(q => q !== part);
}

// The part that owns a particle, or null (e.g. a shared bridge joint).
export function partOf(engine, particle) {
  for (const part of engine.parts) {
    if (part.points.includes(particle)) return part;
  }
  return null;
}

// The particle nearest (x, y) within maxDist, or null.
export function nearestParticle(engine, x, y, maxDist = 26) {
  let best = null, bestD = maxDist;
  for (const p of engine.particles) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
