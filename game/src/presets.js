// presets.js — ready-made structures the player can drop in one click, and the
// showcase scenes the screenshots are taken from. Every preset is built only
// from the parts in parts.js, so the player can take it apart and rebuild it.

import { makeBeam, makeBeamFromParticles, makeBlock, makeWheel, makeRope, makeRopeBetween, makeBall, makeAnchor } from './parts.js';
import { WORLD, Particle } from './physics.js';

// A tall truss tower: vertical posts, horizontal beams and diagonal braces,
// all sharing their joint particles, so it stands as one structure until a
// hit snaps its beams and it comes down in pieces. (Stacked blocks alone
// shove each other apart on point contacts; a truss does not.)
export function presetTower(engine, baseX = 180, baseY = WORLD.groundY) {
  const parts = [];
  const half = 44;
  const step = 48;
  const levels = 6;
  const left = [];
  const right = [];
  for (let i = 0; i <= levels; i++) {
    const y = baseY - 6 - i * step;
    left.push(engine.addParticle(new Particle(baseX - half, y, 6, 1.6, { kind: 'wood' })));
    right.push(engine.addParticle(new Particle(baseX + half, y, 6, 1.6, { kind: 'wood' })));
  }
  for (let i = 0; i < levels; i++) {
    parts.push(makeBeamFromParticles(engine, left[i], left[i + 1], i % 2 ? 'steel' : 'wood'));
    parts.push(makeBeamFromParticles(engine, right[i], right[i + 1], i % 2 ? 'steel' : 'wood'));
    parts.push(makeBeamFromParticles(engine, left[i + 1], right[i + 1], 'wood'));
    // diagonal brace, alternating direction each level
    if (i % 2 === 0) parts.push(makeBeamFromParticles(engine, left[i], right[i + 1], 'wood'));
    else parts.push(makeBeamFromParticles(engine, right[i], left[i + 1], 'wood'));
  }
  parts.push(makeBeamFromParticles(engine, left[0], right[0], 'steel'));
  return parts;
}

// A beam bridge across the gap in the ground: one chain of deck beams sharing
// their joint particles, hung from two high anchors by ropes. It sags, sways
// and snaps under weight.
export function presetBridge(engine) {
  const parts = [];
  const y = WORLD.groundY - 150;
  parts.push(makeAnchor(engine, WORLD.gapStart - 40, 120));
  parts.push(makeAnchor(engine, WORLD.gapEnd + 40, 120));
  const span = WORLD.gapEnd - WORLD.gapStart + 40;
  const n = 7;
  const joints = [];
  for (let i = 0; i <= n; i++) {
    const x = WORLD.gapStart - 20 + (i * span) / n;
    joints.push(engine.addParticle(new Particle(x, y, 6, 1.6, { kind: 'wood' })));
  }
  for (let i = 0; i < n; i++) {
    parts.push(makeBeamFromParticles(engine, joints[i], joints[i + 1], i % 2 ? 'steel' : 'wood'));
  }
  // cross-bracing triangulates the deck so it sags a little instead of
  // hanging like a hammock
  for (let i = 0; i < n - 1; i++) {
    parts.push(makeBeamFromParticles(engine, joints[i], joints[i + 2], 'wood'));
  }
  // the ropes run from the anchor particles themselves to the deck's end
  // joints, so they really hold the bridge
  parts.push(makeRopeBetween(engine, parts[0].points[0], joints[0], 6));
  parts.push(makeRopeBetween(engine, parts[1].points[0], joints[n], 6));
  return parts;
}

// A catapult: a lever beam resting on a block fulcrum, a ball on the long arm
// and a counterweight on the short arm. Press FIRE to launch the ball.
export function presetCatapult(engine, baseX = 980, baseY = WORLD.groundY) {
  const parts = [];
  parts.push(makeBlock(engine, baseX, baseY - 22, 44, 'steel'));
  parts.push(makeBlock(engine, baseX, baseY - 66, 44, 'steel'));
  const lever = makeBeam(engine, baseX - 130, baseY - 118, baseX + 60, baseY - 78, 'wood');
  parts.push(lever);
  const ball = makeBall(engine, baseX - 108, baseY - 144, 15);
  parts.push(ball);
  parts.push(makeBlock(engine, baseX + 45, baseY - 102, 34, 'steel'));
  return { parts, lever, ball, fulcrum: null };
}

// A rover: a wooden chassis on two motorised wheels. The chassis beams run
// from hub to hub, so the car holds together. Hold DRIVE (or press D) and it
// rolls; off a ramp it flies.
export function presetRover(engine, x = 300, y = WORLD.groundY) {
  const parts = [];
  const wheelR = 26;
  const w1 = makeWheel(engine, x, y - wheelR, wheelR, true);
  const w2 = makeWheel(engine, x + 110, y - wheelR, wheelR, true);
  parts.push(w1, w2);
  const h1 = w1.hub, h2 = w2.hub;
  parts.push(makeBeamFromParticles(engine, h1, h2, 'steel'));
  const c1 = engine.addParticle(new Particle(x - 10, y - 62, 6, 1.6, { kind: 'steel' }));
  const c2 = engine.addParticle(new Particle(x + 120, y - 62, 6, 1.6, { kind: 'steel' }));
  parts.push(makeBeamFromParticles(engine, c1, c2, 'steel'));
  parts.push(makeBeamFromParticles(engine, c1, h1, 'steel'));
  parts.push(makeBeamFromParticles(engine, c2, h2, 'steel'));
  parts.push(makeBlock(engine, x + 55, y - 92, 40, 'wood'));
  return { parts, wheels: [w1, w2] };
}

// A wrecking ball on a long rope, hung from a high anchor and ready to swing.
// The rope ends on the ball itself, so it really swings it. `pull` starts the
// ball pulled back to that spot, rope and all, ready to be let go.
export function presetWreckingBall(engine, x = 500, y = 60, pull = null) {
  const parts = [];
  parts.push(makeAnchor(engine, x, y));
  const bx = pull ? pull[0] : x;
  const by = pull ? pull[1] : y + 360;
  const ball = makeBall(engine, bx, by, 26);
  parts.push(ball);
  parts.push(makeRopeBetween(engine, parts[0].points[0], ball.points[0], 12));
  return { parts, ball };
}

// A ramp on the left side of the gap, for launching rovers and balls over it.
// The slope is a chain of short beams with a joint every ~30 px, so a wheel
// actually has something to roll on (a two-point beam has no surface), held
// by two pinned support posts underneath. Nothing blocks the driving line.
export function presetRamp(engine) {
  const parts = [];
  const joints = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const x = 430 + (545 - 430) * t;
    // the first joint sits 6 px below the ground and is pinned there, so its
    // top is flush with the ground: a wheel rolls onto the slope with no bump
    // to climb over (a pinned point sticking up tears wheels apart)
    const y = i === 0 ? WORLD.groundY + 6 : WORLD.groundY + (WORLD.groundY - 110 - WORLD.groundY) * t;
    joints.push(engine.addParticle(new Particle(
      x, y, i === 0 ? 6 : 4, 3.2,
      { kind: 'steel', pinned: i === 0 },
    )));
  }
  for (let i = 0; i < 4; i++) {
    parts.push(makeBeamFromParticles(engine, joints[i], joints[i + 1], i === 0 ? 'steel' : 'wood'));
  }
  for (const [jx, jy] of [[487, 593], [516, 565], [545, 538]]) {
    const foot = engine.addParticle(new Particle(jx, WORLD.groundY, 6, 3.2, { kind: 'steel', pinned: true }));
    const top = joints.find(j => Math.abs(j.x - jx) < 2 && Math.abs(j.y - jy) < 2);
    if (top) parts.push(makeBeamFromParticles(engine, foot, top, 'steel'));
  }
  return parts;
}
