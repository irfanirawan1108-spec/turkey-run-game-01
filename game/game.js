/* Turkey Run — The Great Thanksgiving Escape.
   A tiny original canvas runner, no libraries, no network, no assets:
   everything on screen is drawn with canvas shapes and every sound is
   synthesized with WebAudio. You are Tom the turkey. The farmer is
   coming for Thanksgiving dinner. Run 1000 metres to the Wild Woods
   before he catches you: jump the ovens and hay bales, duck the
   swinging carving knives, and grab corn on the way. */
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 960, H = 540;
const GROUND_Y = 468;
const GOAL_M = 1000;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');           // start | play | end | win (screenshot mode)
const SEED = Number(params.get('seed') || 7);

// Small deterministic random helper so screenshots are reproducible.
let seedState = (SEED * 2654435761) >>> 0;
function rnd() {
  seedState = (seedState * 1664525 + 1013904223) >>> 0;
  return seedState / 4294967296;
}
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }

const game = {
  state: 'title',        // title | playing | paused | caught | escaped
  frame: 0,
  speed: 0,
  distance: 0,
  score: 0,
  corn: 0,
  hearts: 3,
  best: 0,
  shake: 0,
  flash: 0,
  muted: false,
  frozen: false,         // screenshot mode: render one fixed scene
  message: '',
  messageT: 0,
};

try { game.best = Number(localStorage.getItem('turkey-run-best') || 0) || 0; }
catch (e) { game.best = 0; }

const turkey = {
  x: 215, y: GROUND_Y, vy: 0, jumping: false, ducking: false,
  runPhase: 0, squash: 0, invuln: 0,
};

let obstacles = [];   // {kind:'oven'|'knife'|'hay', x, y, w, h, phase, passed}
let pickups = [];     // {kind:'corn'|'feather', x, y, got}
let leaves = [];      // drifting autumn leaves
let clouds = [];
let spawnIn = 55;
let nextFeatherAt = 320;

for (let i = 0; i < 26; i++) {
  leaves.push({ x: rnd() * W, y: rnd() * H, s: 4 + rnd() * 6, v: 0.4 + rnd() * 0.9, sway: rnd() * 6.28, c: pick(['#e07a2f', '#d9a441', '#b8452a', '#c96f2e']) });
}
for (let i = 0; i < 5; i++) {
  clouds.push({ x: rnd() * W, y: 40 + rnd() * 110, s: 0.7 + rnd() * 0.9, v: 0.2 + rnd() * 0.25 });
}

/* ---------------- sound: tiny synthesized blips, no audio files ---------------- */
let audioCtx = null;
function beep(freq, dur, type, vol, slide) {
  if (game.muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is optional */ }
}
const sfx = {
  jump()   { beep(280, 0.16, 'square', 0.04, 560); },
  corn()   { beep(660, 0.09, 'sine', 0.06, 990); },
  feather(){ beep(520, 0.22, 'sine', 0.06, 1240); },
  hit()    { beep(160, 0.3, 'sawtooth', 0.08, 70); },
  win()    { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.07), i * 130)); },
  lose()   { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.06), i * 150)); },
};

/* ---------------- input ---------------- */
function startGame() {
  if (game.state === 'playing') return;
  obstacles = []; pickups = []; spawnIn = 55; nextFeatherAt = 320;
  game.state = 'playing';
  featherBonus = 0;
  game.speed = 5.2; game.distance = 0; game.score = 0;
  game.corn = 0; game.hearts = 3; game.shake = 0; game.flash = 0;
  turkey.y = GROUND_Y; turkey.vy = 0; turkey.jumping = false;
  turkey.ducking = false; turkey.invuln = 0;
  showMessage('RUN, TOM, RUN!');
}
function doJump() {
  if (game.state === 'title' || game.state === 'caught' || game.state === 'escaped') { startGame(); return; }
  if (game.state === 'paused') { game.state = 'playing'; return; }
  if (!turkey.jumping) {
    turkey.vy = -13.5; turkey.jumping = true; turkey.ducking = false; sfx.jump();
  }
}
function doDuck(on) {
  if (game.state === 'playing' && !turkey.jumping) turkey.ducking = on;
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); doJump(); }
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); doDuck(true); }
  else if (e.code === 'Enter') { startGame(); }
  else if (e.code === 'KeyR') { startGame(); }
  else if (e.code === 'KeyP') {
    if (game.state === 'playing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'playing';
  }
  else if (e.code === 'KeyM') { game.muted = !game.muted; showMessage(game.muted ? 'SOUND OFF' : 'SOUND ON'); }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown' || e.code === 'KeyS') doDuck(false);
});
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height * H;
  if (y > H * 0.72 && game.state === 'playing' && !turkey.jumping) doDuck(true);
  else doJump();
});
canvas.addEventListener('pointerup', () => doDuck(false));

function showMessage(text) { game.message = text; game.messageT = 90; }
function saveBest() {
  if (game.score > game.best) {
    game.best = game.score;
    try { localStorage.setItem('turkey-run-best', String(game.best)); } catch (e) {}
  }
}

/* ---------------- spawning ---------------- */
function spawnObstacle() {
  const roll = rnd();
  let kind = 'oven';
  if (roll < 0.42) kind = 'oven';
  else if (roll < 0.72) kind = 'hay';
  else kind = 'knife';
  const x = W + 60;
  if (kind === 'oven')  obstacles.push({ kind, x, w: 66, h: 78, y: GROUND_Y - 78, phase: rnd() * 6.28, passed: false });
  if (kind === 'hay')   obstacles.push({ kind, x, w: 72, h: 54, y: GROUND_Y - 54, phase: rnd() * 6.28, passed: false });
  if (kind === 'knife') obstacles.push({ kind, x, w: 26, h: 150, y: GROUND_Y - 218, phase: rnd() * 6.28, passed: false });
}
function spawnPickup() {
  const roll = rnd();
  if (roll < 0.72) {
    const air = rnd() < 0.4;
    pickups.push({ kind: 'corn', x: W + 40, y: air ? GROUND_Y - 150 : GROUND_Y - 46, got: false });
  } else if (game.distance > nextFeatherAt) {
    pickups.push({ kind: 'feather', x: W + 40, y: GROUND_Y - 170, got: false });
    nextFeatherAt = game.distance + 260 + rnd() * 220;
  }
}

/* ---------------- update ---------------- */
function turkeyBox() {
  const h = turkey.ducking ? 34 : 62;
  const w = 58;
  return { x: turkey.x - w / 2 + 6, y: turkey.y - h, w: w - 12, h };
}
function hurtPlayer() {
  if (turkey.invuln > 0) return;
  game.hearts -= 1;
  turkey.invuln = 110;
  game.shake = 14; game.flash = 12;
  sfx.hit();
  if (game.hearts <= 0) {
    game.state = 'caught';
    saveBest();
    sfx.lose();
  } else {
    showMessage(game.hearts === 2 ? 'OUCH! THE FARMER IS CLOSER!' : 'ONE MORE HIT AND YOU ARE DINNER!');
  }
}
function update() {
  game.frame++;
  if (game.messageT > 0) game.messageT--;
  if (game.shake > 0) game.shake--;
  if (game.flash > 0) game.flash--;
  if (turkey.invuln > 0) turkey.invuln--;

  for (const l of leaves) {
    l.x -= l.v + game.speed * 0.25; l.y += l.v * 0.5; l.sway += 0.03;
    if (l.x < -12) { l.x = W + 10; l.y = rnd() * H * 0.6; }
    if (l.y > H) l.y = -10;
  }
  for (const c of clouds) { c.x -= c.v; if (c.x < -140) { c.x = W + 60; c.y = 40 + rnd() * 110; } }

  if (game.state !== 'playing') return;

  game.speed = Math.min(9.6, 5.2 + game.distance * 0.0042);
  game.distance += game.speed * 0.045;
  game.score = Math.floor(game.distance * 10) + game.corn * 100 + featherBonus;
  turkey.runPhase += game.speed * 0.09;
  if (turkey.squash > 0) turkey.squash--;

  // gravity
  if (turkey.jumping) {
    turkey.vy += 0.62;
    turkey.y += turkey.vy;
    if (turkey.y >= GROUND_Y) { turkey.y = GROUND_Y; turkey.jumping = false; turkey.vy = 0; turkey.squash = 8; }
  }

  // spawn
  spawnIn -= game.speed * 0.55;
  if (spawnIn <= 0) {
    spawnObstacle();
    if (rnd() < 0.55) spawnPickup();
    spawnIn = 95 + rnd() * 85 - Math.min(40, game.distance * 0.02);
  }

  const box = turkeyBox();
  for (const o of obstacles) {
    o.x -= game.speed;
    o.phase += 0.06;
    let ox = o.x, oy = o.y, ow = o.w, oh = o.h;
    if (o.kind === 'knife') { // swinging blade: duck under it
      const swing = Math.sin(o.phase) * 26;
      ox = o.x + swing; oy = o.y; ow = 22; oh = 128;
    }
    if (!o.passed && o.x + o.w < turkey.x - 30) { o.passed = true; }
    const blink = turkey.invuln > 0 && (game.frame % 8 < 4);
    if (!blink && box.x < ox + ow - 6 && box.x + box.w > ox + 6 && box.y < oy + oh - 4 && box.y + box.h > oy + 6) {
      hurtPlayer();
      o.x = -999; // each obstacle only bites once
    }
  }
  obstacles = obstacles.filter(o => o.x > -140);

  for (const p of pickups) {
    p.x -= game.speed;
    p.y += Math.sin(game.frame * 0.08 + p.x * 0.02) * 0.4;
    if (!p.got && box.x < p.x + 20 && box.x + box.w > p.x - 20 && box.y < p.y + 20 && box.y + box.h > p.y - 20) {
      p.got = true;
      if (p.kind === 'corn') { game.corn++; sfx.corn(); showMessage(pick(['YUM! CORN!', 'GOBBLE!', 'TASTY CORN!'])); }
      else { featherBonus += 250; sfx.feather(); showMessage('GOLDEN FEATHER! +250'); }
    }
  }
  pickups = pickups.filter(p => p.x > -60 && !p.got);

  if (game.distance >= GOAL_M) {
    game.state = 'escaped';
    game.distance = GOAL_M;
    saveBest();
    sfx.win();
  }
}
let featherBonus = 0;

/* ---------------- drawing ---------------- */
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7c3f6e'); g.addColorStop(0.45, '#d96f3c'); g.addColorStop(0.75, '#f7b267'); g.addColorStop(1, '#f9d976');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // low autumn sun
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(790, 120, 46, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255, 233, 168, 0.25)';
  ctx.beginPath(); ctx.arc(790, 120, 70, 0, 6.29); ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255, 235, 220, 0.85)';
  for (const c of clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52 * c.s, 17 * c.s, 0, 0, 6.29);
    ctx.ellipse(c.x + 34 * c.s, c.y + 6, 36 * c.s, 13 * c.s, 0, 0, 6.29);
    ctx.ellipse(c.x - 36 * c.s, c.y + 7, 32 * c.s, 12 * c.s, 0, 0, 6.29);
    ctx.fill();
  }
  // distant barn and silo
  ctx.fillStyle = '#8c2f26';
  ctx.fillRect(96, 330, 150, 92);
  ctx.beginPath(); ctx.moveTo(82, 332); ctx.lineTo(171, 272); ctx.lineTo(260, 332); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d1d17'; ctx.fillRect(158, 372, 26, 50);
  ctx.fillStyle = '#e8dcc8'; ctx.fillRect(268, 300, 44, 122);
  ctx.beginPath(); ctx.ellipse(290, 300, 22, 14, 0, Math.PI, 0); ctx.fill();
  // rolling hills
  ctx.fillStyle = '#7a9a4d';
  ctx.beginPath(); ctx.moveTo(0, 420); ctx.quadraticCurveTo(240, 360, 480, 412);
  ctx.quadraticCurveTo(720, 458, 960, 402); ctx.lineTo(960, 540); ctx.lineTo(0, 540); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5f7f3a';
  ctx.beginPath(); ctx.moveTo(0, 448); ctx.quadraticCurveTo(300, 408, 620, 446);
  ctx.quadraticCurveTo(820, 468, 960, 440); ctx.lineTo(960, 540); ctx.lineTo(0, 540); ctx.closePath(); ctx.fill();
}
function drawGround() {
  ctx.fillStyle = '#a8763e'; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#8a5f2c'; ctx.fillRect(0, GROUND_Y, W, 5);
  ctx.fillStyle = '#c99a5b';
  for (let i = 0; i < 40; i++) {
    const x = ((i * 173 + game.frame * game.speed) % (W + 40)) - 20;
    ctx.fillRect(x, GROUND_Y + 14 + (i % 4) * 14, 26, 3);
  }
  // fence scrolling past
  ctx.fillStyle = '#6b4423';
  const off = (game.frame * game.speed) % 120;
  for (let x = -off; x < W + 120; x += 120) ctx.fillRect(x, GROUND_Y - 52, 8, 52);
  ctx.fillRect(0, GROUND_Y - 46, W, 5); ctx.fillRect(0, GROUND_Y - 28, W, 5);
  // leaves
  for (const l of leaves) {
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(Math.sin(l.sway) * 0.6);
    ctx.fillStyle = l.c; ctx.fillRect(-l.s / 2, -l.s / 4, l.s, l.s / 2);
    ctx.restore();
  }
}
function drawTurkey(x, y, opts) {
  const o = opts || {};
  const duck = !!o.duck, run = o.runPhase || 0, sq = o.squash || 0;
  const blink = o.blink;
  if (blink) return;
  ctx.save();
  ctx.translate(x, y);
  if (sq > 0) ctx.scale(1 + sq * 0.012, 1 - sq * 0.012);
  const legSwing = duck ? 0 : Math.sin(run) * 9;
  // legs
  ctx.strokeStyle = '#e07b39'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-8 + legSwing, 0); ctx.moveTo(8, -14); ctx.lineTo(8 - legSwing, 0); ctx.stroke();
  // tail fan
  ctx.fillStyle = '#7a4a21';
  for (let i = -2; i <= 2; i++) {
    ctx.save(); ctx.translate(-26, -46); ctx.rotate(i * 0.42);
    ctx.beginPath(); ctx.ellipse(0, -20, 9, 24, 0, 0, 6.29); ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = '#a8642c';
  for (let i = -1; i <= 1; i++) {
    ctx.save(); ctx.translate(-24, -44); ctx.rotate(i * 0.42);
    ctx.beginPath(); ctx.ellipse(0, -16, 7, 19, 0, 0, 6.29); ctx.fill(); ctx.restore();
  }
  // body
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.ellipse(0, duck ? -22 : -34, 34, duck ? 20 : 30, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a9743f';
  ctx.beginPath(); ctx.ellipse(4, duck ? -20 : -30, 22, duck ? 14 : 20, 0, 0, 6.29); ctx.fill();
  // wing
  ctx.fillStyle = '#6d4420';
  ctx.beginPath(); ctx.ellipse(-4, duck ? -24 : -34, 18, 10, -0.4 + (duck ? 0.2 : Math.sin(run * 0.5) * 0.1), 0, 6.29); ctx.fill();
  // head + neck
  ctx.fillStyle = '#c98d5f';
  ctx.beginPath(); ctx.ellipse(26, duck ? -30 : -62, 8, duck ? 8 : 16, 0.3, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#d9a06b';
  ctx.beginPath(); ctx.arc(30, duck ? -36 : -76, 13, 0, 6.29); ctx.fill();
  // beak + wattle + eye
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.moveTo(40, duck ? -38 : -78); ctx.lineTo(54, duck ? -34 : -74); ctx.lineTo(40, duck ? -31 : -70); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d33a2c';
  ctx.beginPath(); ctx.ellipse(36, duck ? -28 : -66, 4, 7, 0.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath(); ctx.arc(33, duck ? -40 : -80, 2.6, 0, 6.29); ctx.fill();
  ctx.restore();
}
function drawFarmer(x, run) {
  ctx.save(); ctx.translate(x, GROUND_Y);
  const sw = Math.sin(run) * 8;
  ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(-6 + sw, 0); ctx.moveTo(6, -34); ctx.lineTo(6 - sw, 0); ctx.stroke();
  // overalls + shirt
  ctx.fillStyle = '#2f5d8a'; ctx.fillRect(-14, -62, 28, 30);
  ctx.fillStyle = '#c0392b'; ctx.fillRect(-15, -84, 30, 24);
  ctx.fillStyle = '#2f5d8a'; ctx.fillRect(-13, -84, 6, 22); ctx.fillRect(7, -84, 6, 22);
  // head + hat
  ctx.fillStyle = '#e8b88a'; ctx.beginPath(); ctx.arc(2, -96, 12, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5b3a1e'; ctx.fillRect(-12, -108, 28, 7); ctx.fillRect(-6, -122, 16, 15);
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath(); ctx.arc(6, -98, 2, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#1d1d1d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -88); ctx.lineTo(12, -86); ctx.stroke();
  // pitchfork, raised and ready
  ctx.save(); ctx.translate(16, -70); ctx.rotate(-0.5 + Math.sin(run * 0.5) * 0.08);
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52); ctx.stroke();
  ctx.strokeStyle = '#c0c0c0'; ctx.lineWidth = 3;
  for (const dx of [-7, 0, 7]) { ctx.beginPath(); ctx.moveTo(dx, -52); ctx.lineTo(dx, -66); ctx.stroke(); }
  ctx.restore();
  ctx.restore();
}
function drawObstacle(o) {
  if (o.kind === 'oven') {
    ctx.fillStyle = '#3d3d3d'; roundRect(o.x, o.y, o.w, o.h, 8); ctx.fill();
    ctx.fillStyle = '#565656'; roundRect(o.x + 6, o.y + 8, o.w - 12, 30, 5); ctx.fill();
    ctx.fillStyle = '#ff7b24';
    ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + 52, 12 + Math.sin(o.phase * 2) * 3, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(o.x + o.w / 2, o.y + 52, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1d1d1d';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(o.x + 18 + i * 15, o.y + 20, 3, 0, 6.29); ctx.fill(); }
    ctx.fillStyle = '#e8e8e8'; ctx.font = 'bold 11px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('OVEN', o.x + o.w / 2, o.y + o.h - 6);
  } else if (o.kind === 'hay') {
    ctx.fillStyle = '#d9a441'; roundRect(o.x, o.y, o.w, o.h, 12); ctx.fill();
    ctx.strokeStyle = '#b07f2a'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(o.x + 8, o.y + 10 + i * 12); ctx.lineTo(o.x + o.w - 8, o.y + 8 + i * 12); ctx.stroke(); }
    ctx.fillStyle = '#8a5f2c'; ctx.font = 'bold 12px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('HAY', o.x + o.w / 2, o.y + o.h / 2 + 4);
  } else { // swinging carving knife
    const swing = Math.sin(o.phase) * 26;
    const kx = o.x + swing;
    ctx.strokeStyle = '#4a2f1d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(o.x + 11, GROUND_Y - 218); ctx.lineTo(kx + 11, o.y + 8); ctx.stroke();
    ctx.save(); ctx.translate(kx + 11, o.y + 60); ctx.rotate(Math.sin(o.phase) * 0.12);
    ctx.fillStyle = '#d7dde3';
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(11, 34); ctx.lineTo(0, 52); ctx.lineTo(-11, 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b3a1e'; ctx.fillRect(-5, -70, 10, 20);
    ctx.restore();
    ctx.fillStyle = '#d33a2c'; ctx.font = 'bold 11px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('DUCK!', kx + 11, o.y + 118);
  }
}
function drawPickup(p) {
  if (p.kind === 'corn') {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(game.frame * 0.05 + p.x) * 0.15);
    ctx.fillStyle = '#f7c948';
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 17, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e8a91c';
    for (let i = -1; i <= 1; i++) for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.arc(i * 6, j * 6, 1.6, 0, 6.29); ctx.fill(); }
    ctx.fillStyle = '#5f9e3a';
    ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(0, 26); ctx.lineTo(8, 12); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else {
    ctx.save(); ctx.translate(p.x, p.y);
    const glow = 0.5 + Math.sin(game.frame * 0.1) * 0.3;
    ctx.fillStyle = 'rgba(255, 215, 0, ' + glow + ')';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd700';
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 16, 0.4, 0, 6.29); ctx.fill();
    ctx.restore();
  }
}

/* ---------------- HUD and screens ---------------- */
function drawHUD() {
  ctx.fillStyle = 'rgba(43, 22, 8, 0.55)'; roundRect(12, 10, 936, 52, 12); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = 'bold 20px Verdana';
  ctx.fillText('SCORE ' + game.score, 26, 34);
  ctx.fillText('🌽 ' + game.corn, 250, 34);
  // hearts
  for (let i = 0; i < 3; i++) {
    ctx.font = '22px Verdana';
    ctx.fillText(i < game.hearts ? '❤️' : '🖤', 360 + i * 30, 36);
  }
  // distance progress to the Wild Woods
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; roundRect(470, 22, 300, 16, 8); ctx.fill();
  ctx.fillStyle = '#7bc96f'; roundRect(470, 22, 300 * Math.min(1, game.distance / GOAL_M), 16, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Verdana'; ctx.textAlign = 'left';
  ctx.fillText(Math.floor(game.distance) + 'm / ' + GOAL_M + 'm 🌲', 470, 56);
  ctx.fillText('BEST ' + game.best, 800, 34);
  if (game.messageT > 0) {
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 26px Verdana'; ctx.textAlign = 'center';
    ctx.fillText(game.message, W / 2, 110);
  }
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(43, 22, 8, 0.82)'; roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#f7b267'; ctx.lineWidth = 3; roundRect(x, y, w, h, 18); ctx.stroke();
}
function drawTitle() {
  panel(180, 84, 600, 372);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7b267'; ctx.font = 'bold 64px Verdana';
  ctx.fillText('🦃 TURKEY RUN', W / 2, 160);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 24px Verdana';
  ctx.fillText('The Great Thanksgiving Escape', W / 2, 200);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '19px Verdana';
  ctx.fillText('Thanksgiving is tomorrow and the farmer', W / 2, 248);
  ctx.fillText('has the oven hot and the carving knife out.', W / 2, 274);
  ctx.fillText('Run 1000 m to the Wild Woods — jump the ovens,', W / 2, 310);
  ctx.fillText('duck the knives, grab the corn, don\'t get caught!', W / 2, 336);
  ctx.fillStyle = '#7bc96f'; ctx.font = 'bold 22px Verdana';
  ctx.fillText(game.frame % 70 < 40 ? '▶  PRESS SPACE OR CLICK TO RUN' : '▶  SPACE / CLICK — JUMP    ↓ — DUCK', W / 2, 392);
  ctx.fillStyle = '#f9d976'; ctx.font = '17px Verdana';
  ctx.fillText(game.best > 0 ? 'Best score: ' + game.best : 'No turkey has escaped yet. Be the first!', W / 2, 428);
  drawTurkey(208, GROUND_Y - 2, { runPhase: 0 });
  drawFarmer(112, 0);
}
function drawEnd(escaped) {
  panel(200, 96, 560, 330);
  ctx.textAlign = 'center';
  if (escaped) {
    ctx.fillStyle = '#7bc96f'; ctx.font = 'bold 52px Verdana';
    ctx.fillText('🎉 ESCAPED!', W / 2, 168);
    ctx.fillStyle = '#fff'; ctx.font = '20px Verdana';
    ctx.fillText('Tom made it to the Wild Woods —', W / 2, 212);
    ctx.fillText('no Thanksgiving dinner this year!', W / 2, 240);
  } else {
    ctx.fillStyle = '#ff6b5e'; ctx.font = 'bold 52px Verdana';
    ctx.fillText('😱 CAUGHT!', W / 2, 168);
    ctx.fillStyle = '#fff'; ctx.font = '20px Verdana';
    ctx.fillText('The farmer got Tom... the oven was hot,', W / 2, 212);
    ctx.fillText('the knife was sharp. So close!', W / 2, 240);
  }
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 22px Verdana';
  ctx.fillText('Score ' + game.score + '   •   ' + Math.floor(game.distance) + ' m   •   🌽 ' + game.corn, W / 2, 292);
  ctx.fillStyle = '#f9d976'; ctx.font = '18px Verdana';
  ctx.fillText('Best score: ' + game.best, W / 2, 326);
  ctx.fillStyle = '#7bc96f'; ctx.font = 'bold 22px Verdana';
  ctx.fillText(game.frame % 70 < 40 ? 'PRESS SPACE TO RUN AGAIN' : '', W / 2, 380);
}
function render() {
  ctx.save();
  if (game.shake > 0) ctx.translate((rnd() - 0.5) * game.shake, (rnd() - 0.5) * game.shake);
  drawSky();
  drawGround();
  if (game.state === 'title') {
    drawTitle();
  } else {
    for (const p of pickups) drawPickup(p);
    for (const o of obstacles) drawObstacle(o);
    // the farmer always trails the turkey: closer with every lost heart
    const gap = 46 + game.hearts * 26;
    drawFarmer(turkey.x - gap - 40, turkey.runPhase);
    const blink = turkey.invuln > 0 && (game.frame % 8 < 4);
    drawTurkey(turkey.x, turkey.y, { duck: turkey.ducking, runPhase: turkey.runPhase, squash: turkey.squash, blink });
    drawHUD();
    if (game.state === 'paused') {
      panel(330, 200, 300, 120);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 34px Verdana'; ctx.textAlign = 'center';
      ctx.fillText('PAUSED', W / 2, 252);
      ctx.font = '17px Verdana'; ctx.fillText('Press P to keep running', W / 2, 288);
    }
    if (game.state === 'caught') drawEnd(false);
    if (game.state === 'escaped') drawEnd(true);
  }
  ctx.restore();
  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255, 40, 30, ' + (game.flash / 40) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

/* ---------------- screenshot mode: fixed scenes for ?shot= ---------------- */
function setupShot() {
  if (!SHOT) return;
  game.frozen = true;
  if (SHOT === 'start') {
    game.state = 'title'; game.best = 1250;
  } else if (SHOT === 'play') {
    game.state = 'playing';
    game.distance = 412; game.score = 5120; game.corn = 9; game.hearts = 2;
    game.speed = 6.4; game.best = 1250;
    turkey.y = GROUND_Y - 96; turkey.jumping = true; turkey.vy = -4; turkey.runPhase = 2.4;
    obstacles = [
      { kind: 'oven', x: 560, w: 66, h: 78, y: GROUND_Y - 78, phase: 1.2, passed: false },
      { kind: 'knife', x: 760, w: 26, h: 150, y: GROUND_Y - 218, phase: 0.8, passed: false },
      { kind: 'hay', x: 880, w: 72, h: 54, y: GROUND_Y - 54, phase: 2.1, passed: false },
    ];
    pickups = [
      { kind: 'corn', x: 430, y: GROUND_Y - 150, got: false },
      { kind: 'corn', x: 660, y: GROUND_Y - 46, got: false },
      { kind: 'feather', x: 830, y: GROUND_Y - 170, got: false },
    ];
    game.message = 'GOBBLE!'; game.messageT = 99999;
  } else if (SHOT === 'end' || SHOT === 'win') {
    game.state = SHOT === 'win' ? 'escaped' : 'caught';
    game.distance = SHOT === 'win' ? 1000 : 643;
    game.score = SHOT === 'win' ? 12480 : 7310;
    game.corn = SHOT === 'win' ? 14 : 11;
    game.hearts = SHOT === 'win' ? 2 : 0;
    game.best = 7310;
    turkey.runPhase = 1.1;
  }
}

/* ---------------- main loop ---------------- */
setupShot();
function loop() {
  if (!game.frozen) update();
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
