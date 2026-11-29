// ui.js — the DOM around the canvas: the build toolbar, the control bar, the
// challenge list, the help panel and the score line. All styling lives in
// style.css; this file only builds elements and wires them to callbacks the
// game passes in.

export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'Drag to lay a wooden beam' },
  { id: 'steel', label: 'Steel Beam', key: '2', hint: 'Drag to lay a strong steel beam' },
  { id: 'block', label: 'Block', key: '3', hint: 'Click to drop a block' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'Click to place a wheel (motorised on rovers)' },
  { id: 'rope', label: 'Rope', key: '5', hint: 'Drag to string a rope between two points' },
  { id: 'ball', label: 'Ball', key: '6', hint: 'Click to drop a heavy wrecking ball' },
  { id: 'anchor', label: 'Anchor', key: '7', hint: 'Click to bolt a fixed anchor point' },
  { id: 'grab', label: 'Grab', key: '8', hint: 'Drag parts around with the mouse' },
  { id: 'erase', label: 'Erase', key: '9', hint: 'Click a part to remove it' },
  { id: 'bomb', label: 'Bomb', key: '0', hint: 'Click to detonate an explosion' },
];

export const PRESETS = [
  { id: 'tower', label: 'Tower' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'catapult', label: 'Catapult' },
  { id: 'rover', label: 'Rover' },
  { id: 'wrecking', label: 'Wrecking Ball' },
  { id: 'ramp', label: 'Ramp' },
];

export function buildToolbar(container, onTool) {
  const bar = document.createElement('div');
  bar.id = 'toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Build tools');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = t.id;
    b.title = `${t.label}  [${t.key}] — ${t.hint}`;
    b.innerHTML = `<span class="tool-key">${t.key}</span><span class="tool-label">${t.label}</span>`;
    b.addEventListener('click', () => onTool(t.id));
    bar.appendChild(b);
  }
  container.appendChild(bar);
  return bar;
}

export function buildControls(container, cbs) {
  const bar = document.createElement('div');
  bar.id = 'controls';
  const mk = (id, label, title) => {
    const b = document.createElement('button');
    b.id = id; b.className = 'ctl';
    b.textContent = label; b.title = title;
    bar.appendChild(b);
    return b;
  };
  const play = mk('btn-play', '⏸ Pause', 'Play / pause the simulation [Space]');
  play.addEventListener('click', cbs.onPlayPause);
  const fire = mk('btn-fire', '💥 FIRE!', 'Launch the catapult ball [F]');
  fire.addEventListener('click', cbs.onFire);
  const drive = mk('btn-drive', '🚗 Drive: OFF', 'Toggle rover motors [D]');
  drive.addEventListener('click', cbs.onDrive);
  const grav = document.createElement('label');
  grav.className = 'ctl slider';
  grav.innerHTML = 'Gravity <input id="gravity" type="range" min="0" max="2000" step="50" value="900"> <span id="gravity-val">900</span>';
  bar.appendChild(grav);
  const wind = document.createElement('label');
  wind.className = 'ctl slider';
  wind.innerHTML = 'Wind <input id="wind" type="range" min="-100" max="100" step="5" value="0"> <span id="wind-val">0</span>';
  bar.appendChild(wind);
  const sound = mk('btn-sound', '🔊 Sound', 'Mute / unmute [M]');
  sound.addEventListener('click', cbs.onSound);
  const clear = mk('btn-clear', '🗑 Clear', 'Remove everything [C]');
  clear.addEventListener('click', cbs.onClear);
  container.appendChild(bar);
  return { play, fire, drive, sound };
}

export function buildPresets(container, onPreset) {
  const bar = document.createElement('div');
  bar.id = 'presets';
  const label = document.createElement('span');
  label.className = 'presets-label';
  label.textContent = 'Spawn:';
  bar.appendChild(label);
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'preset';
    b.dataset.preset = p.id;
    b.textContent = p.label;
    b.title = `Drop a ready-made ${p.label.toLowerCase()}`;
    b.addEventListener('click', () => onPreset(p.id));
    bar.appendChild(b);
  }
  container.appendChild(bar);
  return bar;
}

export const CHALLENGES = [
  { id: 'bridge', title: 'Bridge the Gap', text: 'Get 3 parts resting over the gap for 2 seconds.' },
  { id: 'tower', title: 'Topple the Tower', text: 'Knock the tower flat — scatter its blocks.' },
  { id: 'rover', title: 'Rover Run', text: 'Drive a rover past the FINISH flag.' },
];

export function buildChallenges(container) {
  const panel = document.createElement('aside');
  panel.id = 'challenges';
  panel.innerHTML = '<h2>Challenges</h2>';
  const items = {};
  for (const c of CHALLENGES) {
    const div = document.createElement('div');
    div.className = 'challenge';
    div.id = `challenge-${c.id}`;
    div.innerHTML = `<span class="ch-badge">○</span><div><strong>${c.title}</strong><p>${c.text}</p></div>`;
    panel.appendChild(div);
    items[c.id] = div;
  }
  container.appendChild(panel);
  return items;
}

export function buildHelp(container) {
  const help = document.createElement('div');
  help.id = 'help';
  help.innerHTML = `
    <h1>TUMBLEWORKS</h1>
    <p class="tagline">A physics sandbox. Build it. Break it. Build it better.</p>
    <ul>
      <li><b>Mouse:</b> pick a tool above, then click / drag on the canvas.</li>
      <li><b>Space:</b> play / pause &nbsp; <b>D:</b> drive rovers &nbsp; <b>F:</b> fire catapult</li>
      <li><b>1–0:</b> switch tools &nbsp; <b>C:</b> clear &nbsp; <b>M:</b> mute &nbsp; <b>R:</b> reset scene</li>
      <li><b>Goal:</b> bridge the gap, topple the tower, drive the rover home — or just make a glorious mess.</li>
    </ul>
    <button id="btn-start">Start building</button>`;
  container.appendChild(help);
  return help;
}

export function setActiveTool(bar, toolId) {
  for (const b of bar.querySelectorAll('.tool')) {
    b.classList.toggle('active', b.dataset.tool === toolId);
  }
}
