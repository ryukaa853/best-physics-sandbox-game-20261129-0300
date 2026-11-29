// main.js — Tumbleworks: the game itself. Wires the engine, the renderer, the
// toolbar and the challenges together, owns the mouse/keyboard tools, the
// score, the explosion effects and the deterministic screenshot scenes
// (?shot=cover|collapse|flight|build runs a fixed number of fixed steps).

import { Engine, WORLD, Particle, mulberry32 } from './physics.js';
import { makeBeam, makeBeamFromParticles, makeBlock, makeWheel, makeRope, makeRopeBetween, makeBall, makeAnchor, removePart, partOf, nearestParticle, resetPartIds } from './parts.js';
import { presetTower, presetBridge, presetCatapult, presetRover, presetWreckingBall, presetRamp } from './presets.js';
import { Renderer } from './renderer.js';
import { SoundBank } from './audio.js';
import { buildToolbar, buildControls, buildPresets, buildChallenges, buildHelp, setActiveTool, TOOLS } from './ui.js';

const DT = 1 / 60;
const SEED = 20261129;

class Game {
  constructor() {
    this.engine = new Engine(SEED);
    this.engine.driveOn = false;
    this.renderer = new Renderer(document.getElementById('game'));
    this.sound = new SoundBank();
    this.rand = mulberry32(SEED);
    this.running = true;
    this.tool = 'beam';
    this.score = 0;
    this.partsBuilt = 0;
    this.snaps = 0;
    this.fx = [];               // explosion / impact sparks
    this.mouse = { x: 0, y: 0, down: false };
    this.dragStart = null;
    this.grabbed = null;
    this.ghost = null;
    this.grabLine = null;
    this.catapult = null;
    this.towerMarks = [];       // {p, x, y} spawn positions of tower particles
    this.bridgeHold = 0;
    this.challengeDone = { bridge: false, tower: false, rover: false };
    this.shotMode = new URLSearchParams(location.search).get('shot');
    this.acc = 0;
    this.lastTime = 0;
    this.buildUi();
    this.bindInput();
    if (this.shotMode) this.runShotScene(this.shotMode);
    else this.resetScene();
    this.lastTime = performance.now();
    window.__tumbleworks = this;   // debug hook: lets tests step and inspect the sim
    window.__presetTower = presetTower;
    window.__presetBridge = presetBridge;
    window.__presetRamp = presetRamp;
    window.__presetRover = presetRover;
    window.__presetCatapult = presetCatapult;
    requestAnimationFrame((t) => this.frame(t));
  }

  buildUi() {
    const app = document.getElementById('app');
    this.toolbar = buildToolbar(app, (id) => this.selectTool(id));
    const ctrls = buildControls(app, {
      onPlayPause: () => this.togglePlay(),
      onFire: () => this.fireCatapult(),
      onDrive: () => this.toggleDrive(),
      onSound: () => this.toggleSound(),
      onClear: () => this.clearAll(),
    });
    this.btnPlay = ctrls.play; this.btnDrive = ctrls.drive; this.btnSound = ctrls.sound;
    buildPresets(app, (id) => this.spawnPreset(id));
    this.challengeEls = buildChallenges(app);
    this.help = buildHelp(app);
    this.help.querySelector('#btn-start').addEventListener('click', () => {
      this.help.classList.add('hidden');
      this.sound.ensure();
    });
    if (this.shotMode) this.help.classList.add('hidden');
    document.getElementById('gravity').addEventListener('input', (e) => {
      this.engine.gravity = Number(e.target.value);
      document.getElementById('gravity-val').textContent = e.target.value;
    });
    document.getElementById('wind').addEventListener('input', (e) => {
      this.engine.wind = Number(e.target.value) / 100;
      document.getElementById('wind-val').textContent = e.target.value;
    });
    setActiveTool(this.toolbar, this.tool);
  }

  // ---- scene setup -------------------------------------------------------

  resetScene() {
    this.engine.clear();
    resetPartIds();
    this.fx = [];
    this.score = 0; this.partsBuilt = 0; this.snaps = 0;
    this.bridgeHold = 0;
    this.challengeDone = { bridge: false, tower: false, rover: false };
    this.towerMarks = [];
    this.catapult = null;
    this.engine.gravity = 900; this.engine.wind = 0;
    const tower = presetTower(this.engine);
    for (const part of tower) for (const p of part.points) this.towerMarks.push({ p, x: p.x, y: p.y });
    presetBridge(this.engine);
    presetRamp(this.engine);
    presetRover(this.engine, 830, WORLD.groundY);
    this.catapult = presetCatapult(this.engine, 1080, WORLD.groundY);
    this.updateHud();
  }

  clearAll() {
    this.engine.clear();
    resetPartIds();
    this.fx = [];
    this.towerMarks = [];
    this.catapult = null;
    this.challengeDone = { bridge: false, tower: false, rover: false };
    this.bridgeHold = 0;
    this.score = 0; this.partsBuilt = 0; this.snaps = 0;
    this.updateHud();
  }

  spawnPreset(id) {
    this.sound.ensure();
    if (id === 'tower') {
      const parts = presetTower(this.engine, 300 + Math.floor(this.rand() * 500), WORLD.groundY);
      for (const part of parts) for (const p of part.points) this.towerMarks.push({ p, x: p.x, y: p.y });
      this.partsBuilt += parts.length;
    } else if (id === 'bridge') {
      this.partsBuilt += presetBridge(this.engine).length;
    } else if (id === 'catapult') {
      this.catapult = presetCatapult(this.engine, 900 + Math.floor(this.rand() * 200), WORLD.groundY);
      this.partsBuilt += this.catapult.parts.length;
    } else if (id === 'rover') {
      const r = presetRover(this.engine, 150 + Math.floor(this.rand() * 300), WORLD.groundY);
      this.partsBuilt += r.parts.length;
    } else if (id === 'wrecking') {
      this.partsBuilt += presetWreckingBall(this.engine, 500 + Math.floor(this.rand() * 300), 80).parts.length;
    } else if (id === 'ramp') {
      this.partsBuilt += presetRamp(this.engine).length;
    }
    this.sound.pop();
    this.updateHud();
  }

  // ---- deterministic screenshot scenes -----------------------------------

  runShotScene(name) {
    this.engine.clear();
    resetPartIds();
    this.fx = [];
    this.score = 0; this.partsBuilt = 0; this.snaps = 0;
    this.challengeDone = { bridge: false, tower: false, rover: false };
    this.towerMarks = [];
    if (name === 'cover') {
      // the whole game at a glance: tower, bridge, ramp, rover, catapult
      const tower = presetTower(this.engine, 170, WORLD.groundY);
      for (const part of tower) for (const p of part.points) this.towerMarks.push({ p, x: p.x, y: p.y });
      presetBridge(this.engine);
      presetRamp(this.engine);
      presetRover(this.engine, 830, WORLD.groundY);
      this.catapult = presetCatapult(this.engine, 1090, WORLD.groundY);
      makeBall(this.engine, 640, 300, 15);
      makeBall(this.engine, 700, 220, 15);
      this.stepFixed(110);          // ~1.8 s: bridge sags, balls still falling, rover rolling
      this.selectTool('beam');
      // HUD numbers are the real ones: score/snaps accumulated by the sim
      // during the scene, parts counted from the engine
      this.partsBuilt = this.engine.parts.length;
    } else if (name === 'collapse') {
      // wrecking ball swung into the tower, captured mid-collapse. The ball
      // starts pulled far back (170, 360) so its arc meets the tower at
      // mid-height instead of swinging over the top.
      const tower = presetTower(this.engine, 620, WORLD.groundY);
      for (const part of tower) for (const p of part.points) this.towerMarks.push({ p, x: p.x, y: p.y });
      presetWreckingBall(this.engine, 500, 60, [170, 360]);
      this.stepFixed(215);
      this.explodeFx(600, 470, 26);
      this.selectTool('bomb');
      this.partsBuilt = this.engine.parts.length;
    } else if (name === 'flight') {
      // rover launched off the ramp, mid-flight over the gap
      presetRamp(this.engine);
      presetBridge(this.engine);
      const r = presetRover(this.engine, 300, WORLD.groundY);
      this.engine.driveOn = true;
      this.btnDrive.textContent = '🚗 Drive: ON';
      this.stepFixed(92);           // rover climbs the ramp and is airborne
      // …over the gap, nose-down, wheels in the air
      this.selectTool('grab');
      this.partsBuilt = this.engine.parts.length;
      void r;
    } else if (name === 'build') {
      // a player's own construction: a crane of beams over the gap plus a
      // half-built tower, paused with the beam ghost showing the next piece.
      // The crane's beams share their joint particles, so it stands as one,
      // and its rope ends on the ball it lifts.
      presetTower(this.engine, 150, WORLD.groundY);
      const jL = this.engine.addParticle(new Particle(480, 500, 6, 1.6, { kind: 'wood' }));
      const jT = this.engine.addParticle(new Particle(640, 420, 6, 1.6, { kind: 'wood' }));
      const jR = this.engine.addParticle(new Particle(800, 500, 6, 1.6, { kind: 'wood' }));
      const fL = this.engine.addParticle(new Particle(480, WORLD.groundY, 6, 1.6, { kind: 'steel' }));
      const fR = this.engine.addParticle(new Particle(800, WORLD.groundY, 6, 1.6, { kind: 'steel' }));
      makeBeamFromParticles(this.engine, jL, jT, 'wood');
      makeBeamFromParticles(this.engine, jT, jR, 'wood');
      makeBeamFromParticles(this.engine, jL, fL, 'steel');
      makeBeamFromParticles(this.engine, jR, fR, 'steel');
      const liftBall = makeBall(this.engine, 640, 580, 14);
      makeRopeBetween(this.engine, jT, liftBall.points[0], 5);
      makeBlock(this.engine, 300, 626, 44, 'steel');
      this.stepFixed(90);
      this.selectTool('beam');
      // the dashed ghost shows the next beam the player is about to lay
      this.ghost = { kind: 'beam', x1: 640, y1: 420, x2: 760, y2: 330 };
      this.partsBuilt = this.engine.parts.length;
    }
    this.running = false;
    this.btnPlay.textContent = '▶ Play';
    this.updateHud();
  }

  stepFixed(n) {
    for (let i = 0; i < n; i++) {
      this.engine.step(DT);
      this.drainImpactEvents();
      this.updateFx(DT);
    }
  }

  // ---- tools --------------------------------------------------------------

  selectTool(id) {
    this.tool = id;
    setActiveTool(this.toolbar, id);
    this.ghost = null;
    this.grabbed = null;
    this.grabLine = null;
    document.getElementById('tool-hint').textContent = (TOOLS.find(t => t.id === id) || {}).hint || '';
  }

  snap(v) { return Math.round(v / 20) * 20; }

  canvasPos(e) {
    const rect = this.renderer.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (WORLD.width / rect.width),
      y: (e.clientY - rect.top) * (WORLD.height / rect.height),
    };
  }

  bindInput() {
    const cv = this.renderer.canvas;
    cv.addEventListener('mousedown', (e) => {
      this.sound.ensure();
      const pos = this.canvasPos(e);
      this.mouse.down = true;
      this.mouse.x = pos.x; this.mouse.y = pos.y;
      this.onPress(pos.x, pos.y);
    });
    cv.addEventListener('mousemove', (e) => {
      const pos = this.canvasPos(e);
      this.mouse.x = pos.x; this.mouse.y = pos.y;
      this.onMove(pos.x, pos.y);
    });
    window.addEventListener('mouseup', () => {
      if (!this.mouse.down) return;
      this.mouse.down = false;
      this.onRelease(this.mouse.x, this.mouse.y);
    });
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT')) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePlay(); }
      else if (e.key === 'd' || e.key === 'D') this.toggleDrive();
      else if (e.key === 'f' || e.key === 'F') this.fireCatapult();
      else if (e.key === 'c' || e.key === 'C') this.clearAll();
      else if (e.key === 'm' || e.key === 'M') this.toggleSound();
      else if (e.key === 'r' || e.key === 'R') this.resetScene();
      else {
        const t = TOOLS.find(t => t.key === e.key);
        if (t) this.selectTool(t.id);
      }
    });
  }

  onPress(x, y) {
    const t = this.tool;
    if (t === 'beam' || t === 'steel' || t === 'rope') {
      this.dragStart = { x: this.snap(x), y: this.snap(y) };
    } else if (t === 'block') {
      makeBlock(this.engine, this.snap(x), this.snap(y), 44, 'wood');
      this.partsBuilt++; this.sound.pop(); this.updateHud();
    } else if (t === 'wheel') {
      makeWheel(this.engine, this.snap(x), this.snap(y), 26, false);
      this.partsBuilt++; this.sound.pop(); this.updateHud();
    } else if (t === 'ball') {
      makeBall(this.engine, x, y, 16);
      this.partsBuilt++; this.sound.pop(); this.updateHud();
    } else if (t === 'anchor') {
      makeAnchor(this.engine, this.snap(x), this.snap(y));
      this.partsBuilt++; this.sound.pop(); this.updateHud();
    } else if (t === 'grab') {
      this.grabbed = nearestParticle(this.engine, x, y, 34);
    } else if (t === 'erase') {
      const p = nearestParticle(this.engine, x, y, 30);
      if (p) {
        const part = partOf(this.engine, p);
        if (part) removePart(this.engine, part);
        else this.engine.removeParticle(p);
        this.sound.pop();
        this.updateHud();
      }
    } else if (t === 'bomb') {
      this.detonate(x, y);
    }
  }

  onMove(x, y) {
    if (this.dragStart && (this.tool === 'beam' || this.tool === 'steel' || this.tool === 'rope')) {
      this.ghost = { kind: this.tool === 'rope' ? 'rope' : 'beam', x1: this.dragStart.x, y1: this.dragStart.y, x2: this.snap(x), y2: this.snap(y) };
    }
    if (this.grabbed) {
      this.grabbed.x = x; this.grabbed.y = y;
      this.grabbed.px = x; this.grabbed.py = y;
      this.grabLine = { x1: x, y1: y, x2: x, y2: y };
    }
  }

  onRelease(x, y) {
    if (this.dragStart) {
      const { x: x1, y: y1 } = this.dragStart;
      const x2 = this.snap(x), y2 = this.snap(y);
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len >= 24) {
        if (this.tool === 'beam') makeBeam(this.engine, x1, y1, x2, y2, 'wood');
        else if (this.tool === 'steel') makeBeam(this.engine, x1, y1, x2, y2, 'steel');
        else if (this.tool === 'rope') makeRope(this.engine, x1, y1, x2, y2, Math.max(3, Math.round(len / 26)));
        this.partsBuilt++;
        this.sound.pop();
        this.updateHud();
      }
      this.dragStart = null;
      this.ghost = null;
    }
    this.grabbed = null;
    this.grabLine = null;
  }

  // ---- actions ------------------------------------------------------------

  detonate(x, y) {
    this.engine.explode(x, y, 190, 26);
    this.explodeFx(x, y, 46);
    this.renderer.addShake(12);
    this.renderer.addFlash(0.35);
    this.sound.boom();
    this.score += 25;
    this.updateHud();
  }

  explodeFx(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rand() * Math.PI * 2;
      const sp = 60 + this.rand() * 320;
      this.fx.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: 0.5 + this.rand() * 0.5, maxLife: 1,
        size: 2 + this.rand() * 4,
        color: ['#ffb02e', '#ff6a2e', '#ffe08a', '#8a8a8a'][Math.floor(this.rand() * 4)],
      });
    }
  }

  fireCatapult() {
    if (!this.catapult) return;
    this.sound.ensure();
    const ball = this.catapult.ball.points[0];
    const leverTip = this.catapult.lever.points[0];
    // kick the ball up and toward the left, and slam the lever down
    ball.px = ball.x + 4.4; ball.py = ball.y + 8.6;
    leverTip.py = leverTip.y + 6;
    this.explodeFx(ball.x, ball.y, 10);
    this.sound.boom();
    this.renderer.addShake(4);
  }

  togglePlay() {
    this.running = !this.running;
    this.btnPlay.textContent = this.running ? '⏸ Pause' : '▶ Play';
  }

  toggleDrive() {
    this.engine.driveOn = !this.engine.driveOn;
    this.btnDrive.textContent = this.engine.driveOn ? '🚗 Drive: ON' : '🚗 Drive: OFF';
  }

  toggleSound() {
    this.sound.muted = !this.sound.muted;
    this.btnSound.textContent = this.sound.muted ? '🔇 Muted' : '🔊 Sound';
  }

  // ---- simulation frame ---------------------------------------------------

  frame(now) {
    const elapsed = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.running) {
      this.acc += elapsed;
      let n = 0;
      while (this.acc >= DT && n < 5) {
        this.engine.step(DT);
        this.drainImpactEvents();
        this.updateFx(DT);
        this.acc -= DT;
        n++;
      }
      if (n === 5) this.acc = 0;
      this.checkChallenges();
    }
    this.renderer.draw(this.engine, { particles: this.fx, ghost: this.ghost, grabLine: this.grabLine });
    requestAnimationFrame((t) => this.frame(t));
  }

  drainImpactEvents() {
    for (const ev of this.engine.impactEvents) {
      if (ev.kind === 'snap') {
        this.snaps++;
        this.score += 10;
        this.sound.snap();
        this.explodeFx(ev.x, ev.y, 6);
      } else if (ev.kind === 'boom') {
        // already scored by detonate()
      } else if (ev.kind === 'hit' && ev.strength > 0.55) {
        this.sound.knock(ev.strength);
        if (ev.strength > 0.8) this.renderer.addShake(ev.strength * 3);
      }
    }
    this.engine.impactEvents.length = 0;
    this.updateHud();
  }

  updateFx(dt) {
    for (const pt of this.fx) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 500 * dt;
      pt.life -= dt;
    }
    this.fx = this.fx.filter(pt => pt.life > 0);
  }

  // ---- challenges & HUD ---------------------------------------------------

  checkChallenges() {
    // Bridge the Gap: parts resting over the gap, holding still
    if (!this.challengeDone.bridge) {
      let over = 0;
      for (const p of this.engine.particles) {
        if (p.dead || p.pinned) continue;
        if (p.x > WORLD.gapStart + 6 && p.x < WORLD.gapEnd - 6 &&
            p.y > WORLD.groundY - 200 && p.y < WORLD.groundY - 4) {
          const v = Math.hypot(p.x - p.px, p.y - p.py);
          if (v < 0.6) over++;
        }
      }
      if (over >= 3) {
        this.bridgeHold += DT;
        if (this.bridgeHold >= 2) this.completeChallenge('bridge');
      } else this.bridgeHold = Math.max(0, this.bridgeHold - DT * 2);
    }
    // Topple the Tower: most tower particles flung far from where they started
    if (!this.challengeDone.tower && this.towerMarks.length > 0) {
      let scattered = 0;
      for (const m of this.towerMarks) {
        if (m.p.dead) { scattered++; continue; }
        if (Math.hypot(m.p.x - m.x, m.p.y - m.y) > 110) scattered++;
      }
      if (scattered >= Math.floor(this.towerMarks.length * 0.6)) this.completeChallenge('tower');
    }
    // Rover Run: any wheel hub past the FINISH flag
    if (!this.challengeDone.rover) {
      for (const p of this.engine.particles) {
        if (p.motor && p.x > 1160) { this.completeChallenge('rover'); break; }
      }
    }
  }

  completeChallenge(id) {
    this.challengeDone[id] = true;
    this.score += 150;
    const el = this.challengeEls[id];
    el.classList.add('done');
    el.querySelector('.ch-badge').textContent = '✓';
    this.sound.fanfare();
    this.showToast(`Challenge complete: ${el.querySelector('strong').textContent}! +150`);
    this.updateHud();
  }

  showToast(text) {
    let toast = document.getElementById('toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toast';
      document.getElementById('app').appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  updateHud() {
    document.getElementById('score').textContent = `Score ${this.score}`;
    document.getElementById('stats').textContent =
      `${this.partsBuilt} parts built · ${this.snaps} joints snapped · ${this.engine.particles.length} pieces in play`;
  }
}

window.addEventListener('DOMContentLoaded', () => { new Game(); });
