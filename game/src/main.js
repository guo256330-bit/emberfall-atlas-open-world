// Emberfall Atlas — an original open-world adventure.
// Cross a living valley on foot and by sailboat: recover three lost Embers,
// follow the dashed route between ten landmarks, and relight the Dawn Lighthouse.
import { WORLD, LANDMARKS, SHARDS, NPCS, ROADS, QUESTS, DOCK, ISLE_DOCK, START, biomeAt, isWater, hash2, scatter, landmark } from './world.js';
import { initAudio, toggleMute, sfx, ambientTick } from './audio.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const decor = scatter(seed);

const S = {
  mode: shot ? 'play' : 'title', // title | play | win
  t: 0, dayT: 0.32, // 0 dawn .. 1 night cycle position
  player: { x: START.x, y: START.y, vx: 0, vy: 0, dir: 1, walk: 0, moving: false },
  boat: { x: DOCK.x, y: DOCK.y, angle: 0, vx: 0, vy: 0 },
  inBoat: false, quest: 0, shards: new Set(), coins: new Set(),
  discovered: new Set(['village']), dialogue: null, banner: null, bannerT: 0,
  mapOpen: false, paused: false, zoom: 1, waypoint: null, muted: false,
  startAt: performance.now(), winAt: 0, steps: 0, rain: 0, shake: 0,
  cam: { x: START.x, y: START.y }, confetti: [], particles: [],
};
const keys = new Set();
const animals = [];
for (let i = 0; i < 26; i++) {
  const x = 300 + hash2(i, 3, seed) * 4200, y = 400 + hash2(i, 9, seed) * 2600;
  if (!isWater(x, y)) animals.push({ x, y, home: [x, y], a: hash2(i, 5) * 6.28, kind: i % 3 === 0 ? 'deer' : 'sheep', ph: i });
}
const birds = Array.from({ length: 14 }, (_, i) => ({ x: hash2(i, 21) * WORLD.w, y: 200 + hash2(i, 22) * 1200, s: 26 + hash2(i, 23) * 30, ph: i * 1.7 }));

function questTarget() { return QUESTS[S.quest].target(S); }
function setBanner(text, sub = '') { S.banner = { text, sub }; S.bannerT = 3.6; }
function advanceQuest(n, banner) {
  if (S.quest >= n) return;
  S.quest = n; sfx.quest();
  if (banner) setBanner(banner, QUESTS[n].text);
}

// ---------- screenshot scenes (deterministic) ----------
function setupShot(name) {
  S.dayT = 0.3;
  if (name === 'route') {
    S.quest = 1; S.shards = new Set(['shard-snow']); S.coins = new Set([1, 2, 3, 4, 5, 6]);
    S.discovered = new Set(['village', 'windmill', 'forest', 'observatory']);
    Object.assign(S.player, { x: 1240, y: 1830, dir: -1, walk: 2.2, moving: true });
    S.dialogue = null; setBanner('Three Lost Embers', 'Follow the dashed route to the Forest Ember in Whisperwood'); S.bannerT = 99;
  } else if (name === 'map') {
    S.quest = 2; S.shards = new Set(SHARDS.map((s) => s.id)); S.coins = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    S.discovered = new Set(LANDMARKS.map((l) => l.id));
    Object.assign(S.player, { x: 2150, y: 2020, dir: 1 });
    S.mapOpen = true;
  } else if (name === 'landmark') {
    S.quest = 1; S.shards = new Set(['shard-forest', 'shard-snow', 'shard-desert']); S.coins = new Set([1, 2, 3, 4, 5, 6, 7, 8]);
    S.discovered = new Set(['village', 'forest', 'observatory', 'temple', 'market', 'harbor']);
    Object.assign(S.player, { x: 3910, y: 2920, dir: 1, walk: 1.1 }); S.quest = 2;
    S.dayT = 0.52; setBanner('Dune Ember recovered!', 'All three Embers glow in your satchel — to Ember Harbor'); S.bannerT = 99;
    burst(4050, 2760, '#ffb454', 26);
  } else if (name === 'boat') {
    S.quest = 2; S.shards = new Set(SHARDS.map((s) => s.id)); S.coins = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    S.discovered = new Set(LANDMARKS.map((l) => l.id));
    S.inBoat = true; Object.assign(S.boat, { x: 3320, y: 1660, angle: -0.18 });
    Object.assign(S.player, { x: 3320, y: 1660, dir: 1 });
    S.dayT = 0.66; setBanner('Crossing Mirror Lake', 'Sail east to the Dawn Lighthouse on its isle'); S.bannerT = 99;
  } else if (name === 'win') {
    S.mode = 'win'; S.quest = 4; S.shards = new Set(SHARDS.map((s) => s.id));
    S.discovered = new Set(LANDMARKS.map((l) => l.id));
    Object.assign(S.player, { x: 3980, y: 1540, dir: 1 }); S.dayT = 0.78;
    for (let i = 0; i < 90; i++) S.confetti.push({ x: 3600 + hash2(i, 31) * 760, y: 1050 + hash2(i, 32) * 500, vy: 40, c: ['#ffd166', '#ff8fab', '#7ed491', '#8fe3ff'][i % 4], r: hash2(i, 33) * 6 });
  }
  S.cam.x = S.player.x; S.cam.y = S.player.y;
}
if (shot) setupShot(shot);

function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    S.particles.push({ x, y, vx: Math.cos(a) * (40 + hash2(i, x) * 90), vy: Math.sin(a) * 70 - 50, life: 0.9, color, r: 3 + hash2(i, y) * 4 });
  }
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  initAudio();
  if (S.mode === 'title' && (k === 'enter' || k === ' ')) { S.mode = 'play'; S.startAt = performance.now(); return; }
  if (S.mode === 'win' && (k === 'enter' || k === 'r')) return restart();
  if (k === 'm' || k === 'tab') { e.preventDefault(); S.mapOpen = !S.mapOpen; }
  if (k === 'p' || k === 'escape') S.paused = !S.paused;
  if (k === 'r') restart();
  if (k === 'e' || k === ' ') interact();
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
cv.addEventListener('pointerdown', (e) => {
  initAudio();
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * (W / r.width), my = (e.clientY - r.top) * (H / r.height);
  if (S.mode === 'title') { S.mode = 'play'; S.startAt = performance.now(); return; }
  if (S.mode === 'win') return restart();
  if (S.mapOpen) { S.mapOpen = false; return; }
  // Click the world to drop a waypoint the route guide will point to.
  const wx = S.cam.x + (mx - W / 2) / S.zoom, wy = S.cam.y + (my - H / 2) / S.zoom;
  S.waypoint = { x: wx, y: wy }; burst(wx, wy, '#ffffff', 8); sfx.talk();
});
cv.addEventListener('wheel', (e) => { e.preventDefault(); S.zoom = Math.min(1.45, Math.max(0.72, S.zoom - Math.sign(e.deltaY) * 0.08)); }, { passive: false });

function restart() {
  S.mode = 'play'; S.quest = 0; S.shards.clear(); S.coins.clear(); S.inBoat = false;
  S.discovered = new Set(['village']); S.dialogue = null; S.waypoint = null; S.mapOpen = false; S.paused = false;
  Object.assign(S.player, { x: START.x, y: START.y, vx: 0, vy: 0 });
  Object.assign(S.boat, { x: DOCK.x, y: DOCK.y, angle: 0, vx: 0, vy: 0 });
  S.startAt = performance.now(); S.dayT = 0.32;
  setBanner('Emberfall Atlas', QUESTS[0].text);
}

function near(x, y, d) { return Math.hypot(S.player.x - x, S.player.y - y) < d; }
function interact() {
  if (S.mode !== 'play' || S.paused) return;
  // Lighthouse beacon.
  if (near(3980, 1480, 130)) {
    if (S.quest === 3 && S.shards.size >= 3) {
      S.quest = 4; S.mode = 'win'; S.winAt = performance.now(); sfx.bell(); setTimeout(() => sfx.win(), 250);
      for (let i = 0; i < 120; i++) S.confetti.push({ x: S.player.x - 420 + Math.random() * 840, y: S.player.y - 420 + Math.random() * 200, vy: 50 + Math.random() * 70, c: ['#ffd166', '#ff8fab', '#7ed491', '#8fe3ff', '#c9a7ff'][i % 5], r: Math.random() * 6 });
      burst(3980, 1330, '#ffe9a8', 40);
    } else if (S.quest < 3) setBanner('The beacon is cold', 'It needs the three lost Embers to burn again');
    return;
  }
  // Boat board / disembark.
  if (S.inBoat) {
    const shore = [[S.boat.x - 95, S.boat.y], [S.boat.x + 95, S.boat.y], [S.boat.x, S.boat.y - 95], [S.boat.x, S.boat.y + 95],
      [S.boat.x - 80, S.boat.y - 80], [S.boat.x + 80, S.boat.y + 80], [S.boat.x + 80, S.boat.y - 80], [S.boat.x - 80, S.boat.y + 80]]
      .find(([x, y]) => !isWater(x, y));
    if (shore) {
      S.inBoat = false; S.player.x = shore[0]; S.player.y = shore[1]; sfx.splash();
      if (S.quest === 2 && near(ISLE_DOCK.x, ISLE_DOCK.y, 420)) advanceQuest(3, 'Lighthouse Isle');
      else setBanner('Ashore', 'Your sailboat waits where you left it');
    } else setBanner('Open water', 'Sail to a shore or dock to step off (E)');
    return;
  }
  if (near(S.boat.x, S.boat.y, 130)) {
    S.inBoat = true; S.player.x = S.boat.x; S.player.y = S.boat.y; sfx.splash();
    setBanner('Under sail', 'WASD / arrows to sail · Shift for a gust · E to step ashore');
    return;
  }
  // NPCs.
  const npc = NPCS.find((n) => near(n.x, n.y, 95));
  if (npc) {
    S.dialogue = { name: npc.name, line: npc.line, until: S.t + 6 }; sfx.talk();
    if (npc.elder && S.quest === 0) advanceQuest(1, 'The Elder\'s Request');
    return;
  }
  S.dialogue = null;
}

// ---------- update ----------
function blocked(x, y, boat) {
  if (x < 40 || y < 40 || x > WORLD.w - 40 || y > WORLD.h - 40) return true;
  const water = isWater(x, y);
  if (boat) {
    if (!water && Math.hypot(x - DOCK.x, y - DOCK.y) > 130 && Math.hypot(x - ISLE_DOCK.x, y - ISLE_DOCK.y) > 130) return true;
    return false;
  }
  if (water) return true;
  for (const t of decor.trees) if (Math.abs(t.x - x) < 26 && Math.abs(t.y - y) < 26 && Math.hypot(t.x - x, t.y - y) < 20 * t.s) return true;
  for (const h of decor.houses) if (Math.abs(h.x - x) < 78 && Math.abs(h.y - y) < 62) return true;
  return false;
}
function moveEntity(e, dx, dy, boat) {
  if (!blocked(e.x + dx, e.y, boat)) e.x += dx;
  if (!blocked(e.x, e.y + dy, boat)) e.y += dy;
}
let stepT = 0;
function update(dt) {
  S.t += dt;
  if (!shot) S.dayT = (S.dayT + dt / 300) % 1;
  S.rain = (!shot && Math.sin(S.t / 47) > 0.86) ? Math.min(1, S.rain + dt) : Math.max(0, S.rain - dt);
  if (S.bannerT > 0 && S.bannerT < 90) S.bannerT -= dt;
  if (S.dialogue && S.t > S.dialogue.until) S.dialogue = null;
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0);
  for (const c of S.confetti) { c.y += c.vy * dt; c.r += dt * 3; if (c.y > S.cam.y + 460) c.y = S.cam.y - 460; }
  for (const a of animals) {
    a.a += (hash2(Math.floor(S.t / 3), a.ph) - 0.5) * dt * 1.6;
    const nx = a.x + Math.cos(a.a) * 16 * dt, ny = a.y + Math.sin(a.a) * 16 * dt;
    if (!isWater(nx, ny) && Math.hypot(nx - a.home[0], ny - a.home[1]) < 260) { a.x = nx; a.y = ny; }
  }
  for (const b of birds) { b.x += b.s * dt; if (b.x > WORLD.w + 60) b.x = -60; }
  ambientTick(performance.now());
  if (S.mode !== 'play' || S.paused || S.mapOpen) { followCam(dt); return; }

  let ix = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  let iy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  const len = Math.hypot(ix, iy) || 1; ix /= len; iy /= len;
  const sprint = keys.has('shift');
  const p = S.player;
  if (S.inBoat) {
    const speed = sprint ? 430 : 300;
    S.boat.vx += (ix * speed - S.boat.vx) * Math.min(1, dt * 2.2);
    S.boat.vy += (iy * speed - S.boat.vy) * Math.min(1, dt * 2.2);
    moveEntity(S.boat, S.boat.vx * dt, S.boat.vy * dt, true);
    if (Math.hypot(S.boat.vx, S.boat.vy) > 24) S.boat.angle = Math.atan2(S.boat.vy, S.boat.vx);
    p.x = S.boat.x; p.y = S.boat.y; p.moving = Math.hypot(S.boat.vx, S.boat.vy) > 30;
    if (p.moving && Math.random() < 0.5) S.particles.push({ x: S.boat.x - Math.cos(S.boat.angle) * 46, y: S.boat.y - Math.sin(S.boat.angle) * 46, vx: -S.boat.vx * 0.25, vy: -S.boat.vy * 0.25, life: 0.8, color: '#dff6ff', r: 4 });
  } else {
    const speed = sprint ? 340 : 228;
    p.vx += (ix * speed - p.vx) * Math.min(1, dt * 10);
    p.vy += (iy * speed - p.vy) * Math.min(1, dt * 10);
    moveEntity(p, p.vx * dt, p.vy * dt, false);
    p.moving = Math.hypot(p.vx, p.vy) > 26;
    if (p.moving) {
      p.walk += dt * (sprint ? 13 : 9.5); if (Math.abs(p.vx) > 12) p.dir = Math.sign(p.vx);
      stepT -= dt; if (stepT <= 0) { stepT = sprint ? 0.24 : 0.34; S.steps++; if (!shot) sfx.step(); }
    }
  }
  // Pickups.
  for (const sh of SHARDS) {
    if (!S.shards.has(sh.id) && near(sh.x, sh.y, 58)) {
      S.shards.add(sh.id); sfx.shard(); burst(sh.x, sh.y, sh.color, 30);
      if (S.shards.size >= 3) advanceQuest(2, `${sh.name} recovered!`);
      else setBanner(`${sh.name} recovered!`, `${S.shards.size} of 3 Embers in your satchel`);
    }
  }
  for (const c of decor.coins) {
    if (!S.coins.has(c.id) && near(c.x, c.y, 42)) { S.coins.add(c.id); sfx.coin(); burst(c.x, c.y, '#ffd166', 10); }
  }
  for (const l of LANDMARKS) {
    if (!S.discovered.has(l.id) && near(l.x, l.y, 330)) {
      S.discovered.add(l.id); setBanner(`Discovered: ${l.name}`, `${S.discovered.size} of ${LANDMARKS.length} landmarks charted`);
    }
  }
  if (S.waypoint && near(S.waypoint.x, S.waypoint.y, 46)) S.waypoint = null;
  followCam(dt);
}
function followCam(dt) {
  const k = shot ? 1 : Math.min(1, dt * 4.5);
  S.cam.x += (S.player.x - S.cam.x) * k;
  S.cam.y += (S.player.y - S.cam.y) * k;
}

// ---------- drawing helpers ----------
const TILE_COLORS = {
  meadow: ['#79c25f', '#83cb67', '#6fb657'], forest: ['#4d8f57', '#558f4e', '#477f50'],
  snow: ['#eef4fb', '#e2edf8', '#f7fbff'], desert: ['#eec27a', '#e6b96a', '#f4d18d'],
  coast: ['#eed9a0', '#e8cf8e', '#f4e3b0'], isle: ['#8fce6e', '#7fc461', '#9ad67c'],
  water: ['#2f93c9', '#2c8ac0', '#339bd2'],
};
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(str, x, y, size = 16, color = '#fff', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,30,20,0.45)'; ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function panel(x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(18,32,38,${alpha})`; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5; rr(x, y, w, h, 14); ctx.stroke();
}
const toScreen = (x, y) => [(x - S.cam.x) * S.zoom + W / 2, (y - S.cam.y) * S.zoom + H / 2];
function inView(x, y, m = 140) { const [sx, sy] = toScreen(x, y); return sx > -m && sx < W + m && sy > -m && sy < H + m; }

function drawTerrain() {
  const tile = 64;
  const x0 = Math.floor((S.cam.x - W / 2 / S.zoom) / tile) * tile;
  const y0 = Math.floor((S.cam.y - H / 2 / S.zoom) / tile) * tile;
  for (let y = y0; y < S.cam.y + H / 2 / S.zoom + tile; y += tile) {
    for (let x = x0; x < S.cam.x + W / 2 / S.zoom + tile; x += tile) {
      const b = biomeAt(x + tile / 2, y + tile / 2);
      const cols = TILE_COLORS[b];
      ctx.fillStyle = cols[Math.floor(hash2(x / tile, y / tile, seed) * 3)];
      const [sx, sy] = toScreen(x, y);
      ctx.fillRect(sx - 1, sy - 1, tile * S.zoom + 2, tile * S.zoom + 2);
      if (b === 'water') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        const wob = Math.sin(S.t * 1.6 + x / 90 + y / 130) * 5;
        ctx.beginPath(); ctx.arc(sx + tile * S.zoom * 0.5 + wob, sy + tile * S.zoom * 0.55, 13 * S.zoom, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      } else if (hash2(x, y, seed + 4) > 0.72) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath(); ctx.ellipse(sx + 20 * S.zoom, sy + 40 * S.zoom, 16 * S.zoom, 6 * S.zoom, 0, 0, 7); ctx.fill();
      }
    }
  }
  // Sandy shore rim where land meets water.
  ctx.fillStyle = 'rgba(244,227,176,0.85)';
  for (let y = y0; y < S.cam.y + H / 2 / S.zoom + tile; y += 32) {
    for (let x = x0; x < S.cam.x + W / 2 / S.zoom + tile; x += 32) {
      if (!isWater(x, y) && (isWater(x + 34, y) || isWater(x - 34, y) || isWater(x, y + 34) || isWater(x, y - 34))) {
        const [sx, sy] = toScreen(x, y); ctx.beginPath(); ctx.arc(sx, sy, 15 * S.zoom, 0, 7); ctx.fill();
      }
    }
  }
  // Roads.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [[30, 'rgba(196,154,96,0.55)'], [20, '#dcb87e'], [3, 'rgba(255,244,214,0.7)']]) {
    ctx.strokeStyle = pass[1]; ctx.lineWidth = pass[0] * S.zoom;
    if (pass[0] === 3) ctx.setLineDash([16 * S.zoom, 20 * S.zoom]); else ctx.setLineDash([]);
    for (const road of ROADS) {
      ctx.beginPath();
      road.forEach(([x, y], i) => { const [sx, sy] = toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}

function drawRoute() {
  if (S.mode !== 'play') return;
  const tgt = S.waypoint ? { ...S.waypoint, label: 'Waypoint' } : questTarget();
  const [px, py] = toScreen(S.player.x, S.player.y);
  const [tx, ty] = toScreen(tgt.x, tgt.y);
  // Beacon pillar at the objective.
  if (tx > -80 && tx < W + 80) {
    const grad = ctx.createLinearGradient(0, ty - 330, 0, ty);
    grad.addColorStop(0, 'rgba(255,209,102,0)'); grad.addColorStop(1, 'rgba(255,209,102,0.5)');
    ctx.fillStyle = grad; ctx.fillRect(tx - 13, ty - 330, 26, 330);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(tx, ty - 6 + Math.sin(S.t * 3) * 5, 9, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  // Dashed route with a gentle curve.
  const mx = (px + tx) / 2, my = (py + ty) / 2 - Math.min(130, Math.hypot(tx - px, ty - py) * 0.16);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 4.5;
  ctx.setLineDash([13, 11]); ctx.lineDashOffset = -S.t * 46;
  ctx.beginPath(); ctx.moveTo(px, py - 8); ctx.quadraticCurveTo(mx, my, tx, ty - 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,170,60,0.95)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, py - 8); ctx.quadraticCurveTo(mx, my, tx, ty - 8); ctx.stroke();
  ctx.setLineDash([]);
  // Edge arrow when the objective is off-screen.
  if (tx < 30 || tx > W - 30 || ty < 30 || ty > H - 30) {
    const a = Math.atan2(ty - py, tx - px);
    const ex = Math.max(46, Math.min(W - 46, px + Math.cos(a) * 520));
    const ey = Math.max(46, Math.min(H - 46, py + Math.sin(a) * 300));
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
    ctx.fillStyle = '#ffb454'; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-6, 0); ctx.lineTo(-12, 13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    const dist = Math.round(Math.hypot(tgt.x - S.player.x, tgt.y - S.player.y) / 10);
    text(`${tgt.label} · ${dist}m`, ex, ey + 30, 14, '#ffe9a8', 'center');
  }
}

function shadow(x, y, rx, ry = rx * 0.36) {
  ctx.fillStyle = 'rgba(20,40,25,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
}
function drawTree(t) {
  const [x, y] = toScreen(t.x, t.y); const s = t.s * S.zoom;
  shadow(x, y + 4 * s, 30 * s);
  ctx.fillStyle = '#7a4a2b'; ctx.fillRect(x - 4 * s, y - 18 * s, 8 * s, 22 * s);
  if (t.kind === 'cactus') {
    ctx.fillStyle = '#4e9a51'; rr(x - 8 * s, y - 58 * s, 16 * s, 58 * s, 8 * s); ctx.fill();
    rr(x - 24 * s, y - 44 * s, 10 * s, 26 * s, 5 * s); ctx.fill(); rr(x + 14 * s, y - 52 * s, 10 * s, 30 * s, 5 * s); ctx.fill();
    ctx.fillStyle = '#ff8fab'; ctx.beginPath(); ctx.arc(x, y - 60 * s, 6 * s, 0, 7); ctx.fill(); return;
  }
  if (t.kind === 'pine' || t.kind === 'snowpine') {
    const cols = t.kind === 'pine' ? ['#2f6b3c', '#3a7d47', '#478f52'] : ['#3d7a5c', '#4c8a68', '#eef4fb'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      const wdt = (46 - i * 11) * s, top = y - (34 + i * 30) * s;
      ctx.beginPath(); ctx.moveTo(x - wdt / 2, top + 34 * s); ctx.lineTo(x, top); ctx.lineTo(x + wdt / 2, top + 34 * s); ctx.closePath(); ctx.fill();
    }
    return;
  }
  const cols = t.kind === 'blossom' ? ['#ffb7d5', '#ff9ec4', '#ffd3e4'] : ['#4e9a51', '#5cab5f', '#71bd6b'];
  [[0, -52, 30], [-24, -36, 22], [24, -36, 22], [0, -30, 26]].forEach(([dx, dy, r], i) => {
    ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, 7); ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(x - 10 * s, y - 58 * s, 11 * s, 0, 7); ctx.fill();
}
function drawHouse(h) {
  const [x, y] = toScreen(h.x, h.y); const s = S.zoom;
  shadow(x, y + 34 * s, 62 * s, 16 * s);
  ctx.fillStyle = '#f7ead2'; rr(x - 52 * s, y - 34 * s, 104 * s, 68 * s, 6 * s); ctx.fill();
  ctx.fillStyle = `hsl(${h.hue} 55% 48%)`;
  ctx.beginPath(); ctx.moveTo(x - 62 * s, y - 30 * s); ctx.lineTo(x, y - 78 * s); ctx.lineTo(x + 62 * s, y - 30 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.moveTo(x - 62 * s, y - 30 * s); ctx.lineTo(x, y - 78 * s); ctx.lineTo(x, y - 30 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a2b'; rr(x - 11 * s, y - 2 * s, 22 * s, 36 * s, 9 * s); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  rr(x - 40 * s, y - 18 * s, 18 * s, 18 * s, 3 * s); ctx.fill();
  rr(x + 22 * s, y - 18 * s, 18 * s, 18 * s, 3 * s); ctx.fill();
  ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 2 * s;
  ctx.strokeRect(x - 40 * s, y - 18 * s, 18 * s, 18 * s); ctx.strokeRect(x + 22 * s, y - 18 * s, 18 * s, 18 * s);
}
function drawPerson(x, y, dir, walk, moving, opts = {}) {
  const s = S.zoom * (opts.scale || 1);
  const bob = moving ? Math.abs(Math.sin(walk)) * 4 * s : Math.sin(S.t * 2 + (opts.ph || 0)) * 1.2 * s;
  const swing = moving ? Math.sin(walk) * 11 * s : 0;
  shadow(x, y + 4 * s, 17 * s);
  ctx.strokeStyle = opts.legs || '#3c4a6b'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 18 * s - bob); ctx.lineTo(x + swing, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 18 * s - bob); ctx.lineTo(x - swing, y); ctx.stroke();
  // Cloak / tunic.
  ctx.fillStyle = opts.cloak || '#e4572e';
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y - 12 * s - bob); ctx.quadraticCurveTo(x - 16 * s, y - 44 * s - bob, x, y - 46 * s - bob);
  ctx.quadraticCurveTo(x + 16 * s, y - 44 * s - bob, x + 14 * s, y - 12 * s - bob);
  ctx.quadraticCurveTo(x, y - 6 * s - bob, x - 14 * s, y - 12 * s - bob); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x - 3 * s, y - 44 * s - bob, 6 * s, 32 * s);
  // Satchel + scarf.
  ctx.fillStyle = '#8a5a33'; rr(x + dir * 9 * s - 7 * s, y - 28 * s - bob, 14 * s, 13 * s, 3 * s); ctx.fill();
  ctx.fillStyle = opts.scarf || '#ffd166'; rr(x - 11 * s, y - 50 * s - bob, 22 * s, 8 * s, 4 * s); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - dir * 10 * s, y - 46 * s - bob);
  ctx.quadraticCurveTo(x - dir * (24 + Math.sin(S.t * 5) * 4) * s, y - 38 * s - bob, x - dir * 18 * s, y - 28 * s - bob);
  ctx.lineTo(x - dir * 8 * s, y - 34 * s - bob); ctx.closePath(); ctx.fill();
  // Head + hood / hair.
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(x, y - 60 * s - bob, 12.5 * s, 0, 7); ctx.fill();
  ctx.fillStyle = opts.hair || '#5b3a29';
  ctx.beginPath(); ctx.arc(x, y - 64 * s - bob, 13 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(x - 13 * s, y - 66 * s - bob, 5 * s, 16 * s); ctx.fillRect(x + 8 * s, y - 66 * s - bob, 5 * s, 16 * s);
  ctx.fillStyle = '#2b2b2b';
  ctx.beginPath(); ctx.arc(x + dir * 4.5 * s - 3.5 * s, y - 59 * s - bob, 1.7 * s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + dir * 4.5 * s + 3.5 * s, y - 59 * s - bob, 1.7 * s, 0, 7); ctx.fill();
  ctx.strokeStyle = '#a86a4a'; ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.arc(x + dir * 3 * s, y - 54 * s - bob, 4 * s, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (opts.name) {
    ctx.fillStyle = 'rgba(18,32,38,0.72)'; const wdt = ctx.measureText(opts.name).width;
    rr(x - (opts.name.length * 4.4 + 12) * s, y - 96 * s - bob, (opts.name.length * 8.8 + 24) * s, 20 * s, 10 * s); ctx.fill();
    text(opts.name, x, y - 86 * s - bob, 13 * s, '#fff', 'center');
    if (opts.bang) text('!', x, y - 112 * s - bob + Math.sin(S.t * 4) * 3, 24 * s, '#ffd166', 'center', 900);
  }
}

function drawLandmark(l) {
  const [x, y] = toScreen(l.x, l.y); const s = S.zoom;
  if (l.id === 'windmill') {
    shadow(x, y + 40 * s, 46 * s, 14 * s);
    ctx.fillStyle = '#f2e4c4'; ctx.beginPath();
    ctx.moveTo(x - 34 * s, y + 40 * s); ctx.lineTo(x - 20 * s, y - 70 * s); ctx.lineTo(x + 20 * s, y - 70 * s); ctx.lineTo(x + 34 * s, y + 40 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5522f'; ctx.beginPath(); ctx.moveTo(x - 28 * s, y - 66 * s); ctx.lineTo(x, y - 98 * s); ctx.lineTo(x + 28 * s, y - 66 * s); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x, y - 62 * s); ctx.rotate(S.t * 0.7);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2); ctx.fillStyle = '#fff6e0';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(10 * s, -66 * s); ctx.lineTo(26 * s, -60 * s); ctx.lineTo(8 * s, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2 * s; ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#7a4a2b'; ctx.beginPath(); ctx.arc(x, y - 62 * s, 8 * s, 0, 7); ctx.fill();
    rr(x - 10 * s, y + 4 * s, 20 * s, 36 * s, 9 * s); ctx.fill();
  } else if (l.id === 'observatory') {
    shadow(x, y + 42 * s, 58 * s, 15 * s);
    ctx.fillStyle = '#dfe7f5'; rr(x - 46 * s, y - 30 * s, 92 * s, 72 * s, 8 * s); ctx.fill();
    ctx.fillStyle = '#5b7bb4'; ctx.beginPath(); ctx.arc(x, y - 30 * s, 48 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2e4470'; rr(x - 6 * s, y - 82 * s, 34 * s, 12 * s, 6 * s); ctx.fill();
    ctx.save(); ctx.translate(x + 8 * s, y - 62 * s); ctx.rotate(-0.6);
    ctx.fillStyle = '#c9a86a'; rr(0, -7 * s, 66 * s, 14 * s, 7 * s); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ffe9a8'; rr(x - 12 * s, y - 6 * s, 24 * s, 48 * s, 10 * s); ctx.fill();
  } else if (l.id === 'temple') {
    shadow(x, y + 66 * s, 120 * s, 24 * s);
    ctx.fillStyle = '#e8cf9e'; ctx.fillRect(x - 110 * s, y + 34 * s, 220 * s, 26 * s);
    ctx.fillStyle = '#dcb87e'; ctx.fillRect(x - 88 * s, y + 10 * s, 176 * s, 26 * s);
    for (let i = -3; i <= 3; i++) {
      const px = x + i * 28 * s;
      ctx.fillStyle = '#f7ead2'; ctx.fillRect(px - 8 * s, y - 66 * s, 16 * s, 78 * s);
      ctx.fillStyle = '#c9a86a'; ctx.fillRect(px - 11 * s, y - 74 * s, 22 * s, 10 * s); ctx.fillRect(px - 11 * s, y + 4 * s, 22 * s, 9 * s);
    }
    ctx.fillStyle = '#b5522f'; ctx.beginPath();
    ctx.moveTo(x - 112 * s, y - 72 * s); ctx.lineTo(x, y - 132 * s); ctx.lineTo(x + 112 * s, y - 72 * s); ctx.closePath(); ctx.fill();
    const pulse = 1 + Math.sin(S.t * 2.4) * 0.08;
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y - 98 * s, 20 * s * pulse, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 4 * s;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + S.t * 0.3;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 27 * s, y - 98 * s + Math.sin(a) * 27 * s);
      ctx.lineTo(x + Math.cos(a) * 38 * s, y - 98 * s + Math.sin(a) * 38 * s); ctx.stroke();
    }
  } else if (l.id === 'lighthouse') {
    shadow(x, y + 58 * s, 56 * s, 16 * s);
    ctx.fillStyle = '#8d99ae';
    ctx.beginPath(); ctx.ellipse(x, y + 52 * s, 86 * s, 26 * s, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e4572e' : '#fff6e8';
      const wdt = (54 - i * 5) * s, top = y + 46 * s - (i + 1) * 42 * s;
      ctx.beginPath(); ctx.moveTo(x - wdt / 2 - 3 * s, top + 42 * s); ctx.lineTo(x - wdt / 2, top);
      ctx.lineTo(x + wdt / 2, top); ctx.lineTo(x + wdt / 2 + 3 * s, top + 42 * s); ctx.closePath(); ctx.fill();
    }
    const ly = y - 182 * s;
    ctx.fillStyle = '#2e4470'; rr(x - 24 * s, ly - 12 * s, 48 * s, 34 * s, 6 * s); ctx.fill();
    const lit = S.quest >= 4;
    ctx.fillStyle = lit ? '#ffe9a8' : '#9fb6c9'; ctx.beginPath(); ctx.arc(x, ly + 5 * s, 15 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#b5522f'; ctx.beginPath(); ctx.moveTo(x - 30 * s, ly - 10 * s); ctx.lineTo(x, ly - 44 * s); ctx.lineTo(x + 30 * s, ly - 10 * s); ctx.closePath(); ctx.fill();
    if (lit || shot === 'boat') {
      const a = S.t * 0.55;
      const grad = ctx.createRadialGradient(x, ly + 5 * s, 10, x, ly + 5 * s, 460 * s);
      grad.addColorStop(0, 'rgba(255,233,168,0.5)'); grad.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(x, ly + 5 * s);
      ctx.lineTo(x + Math.cos(a - 0.16) * 460 * s, ly + 5 * s + Math.sin(a - 0.16) * 460 * s);
      ctx.lineTo(x + Math.cos(a + 0.16) * 460 * s, ly + 5 * s + Math.sin(a + 0.16) * 460 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5b3a29'; rr(x - 10 * s, y + 8 * s, 20 * s, 38 * s, 9 * s); ctx.fill();
  } else if (l.id === 'harbor') {
    // Dock planks reaching into the lake + crates and barrels.
    ctx.fillStyle = '#9a6a3f';
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 60 * s + i * 26 * s, y - 46 * s, 22 * s, 64 * s);
    ctx.fillStyle = '#7a4a2b'; ctx.fillRect(x - 64 * s, y - 50 * s, 170 * s, 8 * s); ctx.fillRect(x - 64 * s, y + 12 * s, 170 * s, 8 * s);
    for (const [dx, dy] of [[-86, 30], [-52, 44], [70, 36]]) {
      ctx.fillStyle = '#c98d54'; rr(x + dx * s, y + dy * s, 34 * s, 34 * s, 4 * s); ctx.fill();
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3 * s; ctx.strokeRect(x + dx * s, y + dy * s, 34 * s, 34 * s);
      ctx.beginPath(); ctx.moveTo(x + dx * s, y + dy * s); ctx.lineTo(x + (dx + 34) * s, y + (dy + 34) * s); ctx.stroke();
    }
    ctx.fillStyle = '#8a5a33'; ctx.beginPath(); ctx.ellipse(x + 30 * s, y + 52 * s, 17 * s, 22 * s, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.ellipse(x + 30 * s, y + 44 * s, 17 * s, 6 * s, 0, 0, 7); ctx.stroke();
  } else if (l.id === 'waterfall') {
    ctx.fillStyle = '#8d99ae';
    ctx.beginPath(); ctx.moveTo(x - 110 * s, y + 70 * s); ctx.lineTo(x - 70 * s, y - 90 * s); ctx.lineTo(x + 80 * s, y - 90 * s); ctx.lineTo(x + 115 * s, y + 70 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8b6c9'; ctx.beginPath(); ctx.moveTo(x - 70 * s, y - 90 * s); ctx.lineTo(x + 10 * s, y - 90 * s); ctx.lineTo(x - 20 * s, y + 70 * s); ctx.lineTo(x - 110 * s, y + 70 * s); ctx.closePath(); ctx.fill();
    const grad = ctx.createLinearGradient(0, y - 90 * s, 0, y + 80 * s);
    grad.addColorStop(0, '#bdf0ff'); grad.addColorStop(1, '#4db8e8');
    ctx.fillStyle = grad; rr(x - 26 * s, y - 92 * s, 52 * s, 168 * s, 20 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3 * s;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 15 * s, y - 80 * s);
      ctx.lineTo(x + i * 15 * s, y + 60 * s); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(x - 40 * s + i * 14 * s, y + 78 * s + Math.sin(S.t * 4 + i) * 3 * s, 10 * s, 0, 7); ctx.fill(); }
  } else if (l.id === 'cave') {
    ctx.fillStyle = '#6b5b8f';
    ctx.beginPath(); ctx.moveTo(x - 100 * s, y + 56 * s); ctx.lineTo(x - 60 * s, y - 76 * s); ctx.lineTo(x + 30 * s, y - 104 * s); ctx.lineTo(x + 100 * s, y + 56 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#241a38'; ctx.beginPath(); ctx.ellipse(x, y + 14 * s, 38 * s, 46 * s, 0, 0, 7); ctx.fill();
    for (const [dx, dy, hgt] of [[-78, 40, 52], [72, 44, 64], [96, 52, 36]]) {
      ctx.fillStyle = '#c9a7ff';
      ctx.beginPath(); ctx.moveTo(x + (dx - 13) * s, y + dy * s); ctx.lineTo(x + dx * s, y + (dy - hgt) * s); ctx.lineTo(x + (dx + 13) * s, y + dy * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(x + dx * s, y + (dy - hgt) * s); ctx.lineTo(x + (dx + 13) * s, y + dy * s); ctx.lineTo(x + dx * s, y + dy * s); ctx.closePath(); ctx.fill();
    }
  } else if (l.id === 'market') {
    for (const [dx, col] of [[-90, '#ff8fab'], [0, '#ffd166'], [90, '#7ed491']]) {
      shadow(x + dx * s, y + 34 * s, 52 * s, 13 * s);
      ctx.fillStyle = '#f7ead2'; ctx.fillRect(x + (dx - 44) * s, y - 6 * s, 88 * s, 40 * s);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#fff6e8' : col; ctx.fillRect(x + (dx - 52 + i * 21) * s, y - 34 * s, 21 * s, 30 * s); }
      ctx.fillStyle = '#e4572e';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + (dx - 30 + i * 20) * s, y + 8 * s, 8 * s, 0, 7); ctx.fill(); }
    }
  } else if (l.id === 'village') {
    // Lantern posts around the square.
    for (const [dx, dy] of [[-150, -70], [150, -70], [-150, 90], [150, 90], [0, -110]]) {
      const lx = x + dx * s, ly = y + dy * s;
      ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 62 * s); ctx.stroke();
      const glow = ctx.createRadialGradient(lx, ly - 70 * s, 2, lx, ly - 70 * s, 44 * s);
      glow.addColorStop(0, 'rgba(255,209,102,0.85)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly - 70 * s, 44 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd166'; rr(lx - 9 * s, ly - 82 * s, 18 * s, 24 * s, 6 * s); ctx.fill();
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 2 * s; rr(lx - 9 * s, ly - 82 * s, 18 * s, 24 * s, 6 * s); ctx.stroke();
    }
    ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.ellipse(x, y + 26 * s, 46 * s, 16 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#4db8e8'; ctx.beginPath(); ctx.ellipse(x, y + 22 * s, 38 * s, 12 * s, 0, 0, 7); ctx.fill();
  } else if (l.id === 'forest') {
    for (const [dx, dy, sc] of [[-70, 20, 1.5], [66, 26, 1.35], [0, -6, 1.7]]) {
      drawTree({ x: l.x + dx, y: l.y + dy, s: sc, kind: 'pine' });
    }
  }
  // Floating name plate for charted landmarks nearby.
  if (S.discovered.has(l.id) && Math.hypot(S.player.x - l.x, S.player.y - l.y) < 620) {
    const label = `${l.icon} ${l.name}`;
    ctx.font = `700 ${15 * s}px "Trebuchet MS", Verdana, sans-serif`;
    const wdt = ctx.measureText(label).width + 26 * s;
    ctx.fillStyle = 'rgba(18,32,38,0.66)'; rr(x - wdt / 2, y - 168 * s, wdt, 28 * s, 14 * s); ctx.fill();
    text(label, x, y - 153 * s, 15 * s, '#ffe9a8', 'center');
  }
}

function drawBoat() {
  const [x, y] = toScreen(S.boat.x, S.boat.y); const s = S.zoom;
  const bob = Math.sin(S.t * 2.2) * 3 * s;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(S.boat.angle); ctx.scale(s * 1.3, s * 1.3);
  ctx.fillStyle = 'rgba(20,60,80,0.3)'; ctx.beginPath(); ctx.ellipse(0, 16, 58, 17, 0, 0, 7); ctx.fill();
  // Hull.
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath(); ctx.moveTo(-52, -14); ctx.quadraticCurveTo(0, 26, 58, -8); ctx.quadraticCurveTo(30, 2, -30, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9713f'; ctx.beginPath(); ctx.moveTo(-52, -14); ctx.quadraticCurveTo(0, 8, 58, -8); ctx.lineTo(46, -16); ctx.quadraticCurveTo(0, -2, -40, -18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e'; ctx.fillRect(-46, -20, 96, 6);
  // Mast + sail.
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(2, -12); ctx.lineTo(2, -104); ctx.stroke();
  const billow = 16 + Math.sin(S.t * 3) * 5;
  ctx.fillStyle = '#fff6e8';
  ctx.beginPath(); ctx.moveTo(6, -100); ctx.quadraticCurveTo(6 + billow + 34, -58, 6, -18); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e0cfa8'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(24, -58, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff8fab';
  ctx.beginPath(); ctx.moveTo(-2, -96); ctx.quadraticCurveTo(-34, -78, -4, -20); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.moveTo(2, -104); ctx.lineTo(30, -96 + Math.sin(S.t * 6) * 3); ctx.lineTo(2, -88); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (!S.inBoat && near(S.boat.x, S.boat.y, 240)) text('⛵ Sailboat — press E to board', x, y - 128 * s, 15 * s, '#fff', 'center');
}

function drawAnimal(a) {
  const [x, y] = toScreen(a.x, a.y); const s = S.zoom;
  const dir = Math.cos(a.a) >= 0 ? 1 : -1;
  const graze = Math.sin(S.t * 0.9 + a.ph * 2) > 0.55;
  shadow(x, y + 3 * s, 20 * s);
  ctx.strokeStyle = a.kind === 'deer' ? '#9a6a3f' : '#d9d2c4'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
  for (const dx of [-12, 12]) { ctx.beginPath(); ctx.moveTo(x + dx * s, y - 12 * s); ctx.lineTo(x + dx * s, y); ctx.stroke(); }
  ctx.fillStyle = a.kind === 'deer' ? '#b5814e' : '#f7f2e6';
  ctx.beginPath(); ctx.ellipse(x, y - 20 * s, 24 * s, 15 * s, 0, 0, 7); ctx.fill();
  if (a.kind === 'sheep') {
    ctx.fillStyle = '#fffdf6';
    for (const [dx, dy] of [[-14, -28], [0, -33], [14, -28], [-6, -22], [8, -22]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, 10 * s, 0, 7); ctx.fill(); }
  } else {
    ctx.fillStyle = '#fff3d6';
    for (const [dx, dy] of [[-10, -24], [4, -18], [12, -26]]) { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, 3.4 * s, 0, 7); ctx.fill(); }
  }
  const hx = x + dir * 26 * s, hy = y + (graze ? -8 : -32) * s;
  ctx.strokeStyle = a.kind === 'deer' ? '#9a6a3f' : '#d9d2c4'; ctx.lineWidth = 7 * s;
  ctx.beginPath(); ctx.moveTo(x + dir * 18 * s, y - 24 * s); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.fillStyle = a.kind === 'deer' ? '#c08d57' : '#6b5b4a';
  ctx.beginPath(); ctx.ellipse(hx, hy, 10 * s, 7.5 * s, dir * 0.3, 0, 7); ctx.fill();
  if (a.kind === 'deer') {
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 2.6 * s;
    for (const m of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(hx - dir * 2 * s, hy - 6 * s);
      ctx.lineTo(hx + m * 8 * s, hy - 22 * s); ctx.moveTo(hx + m * 5 * s, hy - 16 * s); ctx.lineTo(hx + m * 13 * s, hy - 20 * s); ctx.stroke();
    }
  }
  ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(hx + dir * 5 * s, hy - 2 * s, 1.8 * s, 0, 7); ctx.fill();
}

function drawWorld() {
  drawTerrain();
  // Flowers + coins under everything.
  for (const f of decor.flowers) {
    if (!inView(f.x, f.y, 40)) continue;
    const [x, y] = toScreen(f.x, f.y);
    ctx.fillStyle = f.c;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + Math.cos(i * 1.57) * 4 * S.zoom, y + Math.sin(i * 1.57) * 4 * S.zoom, 3.4 * S.zoom, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y, 2.6 * S.zoom, 0, 7); ctx.fill();
  }
  for (const c of decor.coins) {
    if (S.coins.has(c.id) || !inView(c.x, c.y, 60)) continue;
    const [x, y] = toScreen(c.x, c.y + Math.sin(S.t * 3 + c.id) * 4);
    shadow(x, y + 14 * S.zoom, 11 * S.zoom);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.ellipse(x, y, 10 * S.zoom * Math.abs(Math.cos(S.t * 2.6 + c.id)) + 3, 12 * S.zoom, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d99a26'; ctx.lineWidth = 2.4 * S.zoom; ctx.stroke();
    text('✦', x, y + 1, 12 * S.zoom, '#b57708', 'center');
  }
  drawRoute();
  // Y-sorted entities.
  const ents = [];
  for (const t of decor.trees) if (inView(t.x, t.y, 180)) ents.push({ y: t.y, draw: () => drawTree(t) });
  for (const r of decor.rocks) if (inView(r.x, r.y, 120)) ents.push({ y: r.y, draw: () => {
    const [x, y] = toScreen(r.x, r.y); const s = r.s * S.zoom;
    shadow(x, y + 6 * s, 26 * s);
    ctx.fillStyle = '#98a4b5'; ctx.beginPath();
    ctx.moveTo(x - 26 * s, y + 8 * s); ctx.lineTo(x - 14 * s, y - 20 * s); ctx.lineTo(x + 10 * s, y - 28 * s); ctx.lineTo(x + 27 * s, y + 8 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8c4d4'; ctx.beginPath();
    ctx.moveTo(x - 14 * s, y - 20 * s); ctx.lineTo(x + 10 * s, y - 28 * s); ctx.lineTo(x + 4 * s, y + 8 * s); ctx.lineTo(x - 18 * s, y + 8 * s); ctx.closePath(); ctx.fill();
  } });
  for (const h of decor.houses) if (inView(h.x, h.y, 220)) ents.push({ y: h.y + 34, draw: () => drawHouse(h) });
  for (const l of LANDMARKS) if (inView(l.x, l.y, 520)) ents.push({ y: l.y + (l.id === 'lighthouse' ? 58 : 40), draw: () => drawLandmark(l) });
  for (const a of animals) if (inView(a.x, a.y, 120)) ents.push({ y: a.y, draw: () => drawAnimal(a) });
  for (const n of NPCS) if (inView(n.x, n.y, 160)) ents.push({ y: n.y, draw: () => {
    const [x, y] = toScreen(n.x, n.y);
    drawPerson(x, y, S.player.x >= n.x ? 1 : -1, 0, false, { cloak: n.color, scarf: '#fff6e8', name: n.name, bang: n.elder && S.quest === 0, ph: n.x });
    if (near(n.x, n.y, 110)) text('E — talk', x, y + 26 * S.zoom, 13 * S.zoom, '#ffe9a8', 'center');
  } });
  ents.push({ y: S.boat.y + 10, draw: drawBoat });
  if (!S.inBoat) ents.push({ y: S.player.y, draw: () => {
    const [x, y] = toScreen(S.player.x, S.player.y);
    drawPerson(x, y, S.player.dir, S.player.walk, S.player.moving, { cloak: '#e4572e', scarf: '#ffd166' });
  } });
  ents.sort((a, b) => a.y - b.y).forEach((e) => e.draw());
  if (S.inBoat) {
    const [x, y] = toScreen(S.player.x, S.player.y);
    drawPerson(x, y - 6 * S.zoom, S.player.dir, 0, false, { cloak: '#e4572e', scarf: '#ffd166', scale: 0.92 });
  }
  // Ember shards: floating crystals with a light pillar.
  for (const sh of SHARDS) {
    if (S.shards.has(sh.id) || !inView(sh.x, sh.y, 300)) continue;
    const [x, y] = toScreen(sh.x, sh.y + Math.sin(S.t * 2.4) * 7);
    const grad = ctx.createLinearGradient(0, y - 240, 0, y);
    grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(1, sh.color + '88');
    ctx.fillStyle = grad; ctx.fillRect(x - 9, y - 240, 18, 240);
    ctx.save(); ctx.translate(x, y - 34 * S.zoom); ctx.rotate(Math.sin(S.t * 2) * 0.22); ctx.scale(S.zoom, S.zoom);
    ctx.fillStyle = sh.color;
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(17, 0); ctx.lineTo(0, 34); ctx.lineTo(-17, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(17, 0); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(`◆ ${sh.name}`, x, y - 86 * S.zoom, 15 * S.zoom, '#fff', 'center');
  }
  // Particles, birds, confetti.
  for (const p of S.particles) {
    const [x, y] = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, p.r * S.zoom, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(40,60,80,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const b of birds) {
    if (!inView(b.x, b.y, 80)) continue;
    const [x, y] = toScreen(b.x, b.y + Math.sin(S.t * 2 + b.ph) * 12);
    const flap = Math.sin(S.t * 9 + b.ph) * 7;
    ctx.beginPath(); ctx.moveTo(x - 13, y + flap); ctx.quadraticCurveTo(x - 4, y - 5, x, y);
    ctx.quadraticCurveTo(x + 4, y - 5, x + 13, y + flap); ctx.stroke();
  }
  for (const c of S.confetti) {
    const [x, y] = toScreen(c.x, c.y);
    ctx.save(); ctx.translate(x, y); ctx.rotate(c.r); ctx.fillStyle = c.c; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
  }
  // Day / dusk / night tint + rain.
  const day = S.dayT;
  let tint = null;
  if (day > 0.58 && day < 0.74) tint = `rgba(255,140,60,${Math.max(0, 0.30 - Math.abs(day - 0.66) * 2.2)})`;
  else if (day >= 0.74) tint = 'rgba(16,24,64,0.42)';
  else if (day < 0.1) tint = 'rgba(255,180,90,0.16)';
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H); }
  if (S.rain > 0.03) {
    ctx.strokeStyle = `rgba(200,230,255,${0.5 * S.rain})`; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = (hash2(i, 41) * W + S.t * 260) % W, ry = (hash2(i, 42) * H + S.t * 620) % H;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 17);
    }
    ctx.stroke();
  }
  // Soft vignette.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,20,30,0.30)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

// ---------- HUD, minimap, full map ----------
function drawMinimap() {
  const mw = 252, mh = 189, mx = W - mw - 18, my = 18;
  panel(mx - 8, my - 8, mw + 16, mh + 40, 0.82);
  text('🗺  EMBERFALL ATLAS', mx + 4, my + mh + 15, 13, '#ffe9a8');
  text('M — full map', mx + mw - 4, my + mh + 15, 12, '#bcd6e8', 'right');
  ctx.save(); rr(mx, my, mw, mh, 10); ctx.clip();
  const cell = 12;
  for (let gy = 0; gy < mh / cell; gy++) for (let gx = 0; gx < mw / cell; gx++) {
    const wx = gx / (mw / cell) * WORLD.w, wy = gy / (mh / cell) * WORLD.h;
    ctx.fillStyle = TILE_COLORS[biomeAt(wx, wy)][1];
    ctx.fillRect(mx + gx * cell, my + gy * cell, cell + 1, cell + 1);
  }
  ctx.strokeStyle = '#dcb87e'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => { const sx = mx + x / WORLD.w * mw, sy = my + y / WORLD.h * mh; i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.stroke();
  }
  // Route on the minimap.
  const tgt = S.waypoint || questTarget();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -S.t * 22;
  ctx.beginPath();
  ctx.moveTo(mx + S.player.x / WORLD.w * mw, my + S.player.y / WORLD.h * mh);
  ctx.lineTo(mx + tgt.x / WORLD.w * mw, my + tgt.y / WORLD.h * mh); ctx.stroke(); ctx.setLineDash([]);
  for (const l of LANDMARKS) {
    const sx = mx + l.x / WORLD.w * mw, sy = my + l.y / WORLD.h * mh;
    ctx.fillStyle = S.discovered.has(l.id) ? l.color : 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.arc(sx, sy, 4.6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(18,32,38,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  const px = mx + S.player.x / WORLD.w * mw, py = my + S.player.y / WORLD.h * mh;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fill();
  const tx = mx + tgt.x / WORLD.w * mw, ty = my + tgt.y / WORLD.h * mh;
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(tx, ty - 4 + Math.sin(S.t * 4) * 2, 5.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; rr(mx, my, mw, mh, 10); ctx.stroke();
}

function nearestLandmarkName() {
  let best = null, bd = 1e9;
  for (const l of LANDMARKS) { const d = Math.hypot(l.x - S.player.x, l.y - S.player.y); if (d < bd) { bd = d; best = l; } }
  const b = biomeAt(S.player.x, S.player.y);
  const biomeName = { meadow: 'Clover Meadows', forest: 'Whisperwood', snow: 'Frostveil Peaks', desert: 'Amber Dunes', coast: 'South Shore', isle: 'Lighthouse Isle', water: 'Mirror Lake' }[b];
  return bd < 520 ? best.name : biomeName;
}
function clockLabel() {
  const hrs = (6 + S.dayT * 18) % 24;
  const hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60);
  const icon = S.dayT < 0.55 ? '☀' : S.dayT < 0.74 ? '🌇' : '🌙';
  return `${icon} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function drawHUD() {
  if (S.mode === 'title') return;
  const q = QUESTS[S.quest];
  panel(18, 18, 372, 104, 0.8);
  text('EMBERFALL ATLAS', 38, 42, 15, '#ffd166');
  text(`◆ ${q.title}`, 38, 68, 20, '#fff');
  ctx.font = '600 14.5px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#cfe6f5'; ctx.textAlign = 'left';
  wrapText(q.text, 38, 94, 336, 19);
  drawMinimap();
  // Satchel: shards, coins, landmarks.
  panel(18, H - 86, 330, 68, 0.8);
  SHARDS.forEach((sh, i) => {
    const x = 48 + i * 44, y = H - 52;
    ctx.globalAlpha = S.shards.has(sh.id) ? 1 : 0.3;
    ctx.fillStyle = sh.color;
    ctx.beginPath(); ctx.moveTo(x, y - 17); ctx.lineTo(x + 11, y); ctx.lineTo(x, y + 19); ctx.lineTo(x - 11, y); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  });
  text(`Embers ${S.shards.size}/3`, 48, H - 30, 12, '#bcd6e8');
  text(`✦ ${S.coins.size}/24 coins`, 196, H - 62, 16, '#ffd166');
  text(`⌂ ${S.discovered.size}/10 landmarks`, 196, H - 38, 14, '#cfe6f5');
  // Location + clock + controls.
  panel(W - 348, H - 86, 330, 68, 0.8);
  text(`📍 ${nearestLandmarkName()}`, W - 328, H - 62, 16, '#fff');
  text(clockLabel(), W - 38, H - 62, 15, '#ffe9a8', 'right');
  text(S.inBoat ? '⛵ WASD sail · Shift gust · E ashore · M map' : 'WASD move · Shift sprint · E talk/board · M map', W - 328, H - 38, 12.5, '#bcd6e8');
  // Banner.
  if (S.banner && S.bannerT > 0) {
    const a = Math.min(1, S.bannerT);
    ctx.globalAlpha = a;
    panel(W / 2 - 300, H - 222, 600, 74, 0.82);
    text(S.banner.text, W / 2, H - 196, 25, '#ffe9a8', 'center');
    if (S.banner.sub) text(S.banner.sub, W / 2, H - 168, 15, '#e8f4fc', 'center');
    ctx.globalAlpha = 1;
  }
  // Dialogue.
  if (S.dialogue) {
    panel(W / 2 - 360, H - 196, 720, 92, 0.9);
    text(S.dialogue.name, W / 2 - 330, H - 168, 18, '#ffd166');
    ctx.font = '600 16.5px "Trebuchet MS", Verdana, sans-serif'; ctx.fillStyle = '#fff';
    wrapText(`“${S.dialogue.line}”`, W / 2 - 330, H - 140, 660, 23);
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(10,20,30,0.55)'; ctx.fillRect(0, 0, W, H);
    text('Paused', W / 2, H / 2 - 20, 44, '#fff', 'center');
    text('P / Esc to resume · R to restart', W / 2, H / 2 + 26, 17, '#cfe6f5', 'center');
  }
}
function wrapText(str, x, y, maxW, lh) {
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawFullMap() {
  ctx.fillStyle = 'rgba(10,22,32,0.72)'; ctx.fillRect(0, 0, W, H);
  const mw = 1060, mh = 600, mx = (W - mw) / 2, my = 66;
  panel(mx - 14, my - 14, mw + 28, mh + 58, 0.94);
  text('🗺  THE EMBERFALL ATLAS', mx + 6, my + mh + 22, 19, '#ffe9a8');
  text('Dashed line = your route · M / click to close', mx + mw - 6, my + mh + 22, 14, '#bcd6e8', 'right');
  ctx.save(); rr(mx, my, mw, mh, 14); ctx.clip();
  const cell = 20;
  for (let gy = 0; gy < mh / cell; gy++) for (let gx = 0; gx < mw / cell; gx++) {
    const wx = gx / (mw / cell) * WORLD.w, wy = gy / (mh / cell) * WORLD.h;
    ctx.fillStyle = TILE_COLORS[biomeAt(wx, wy)][gy % 3 === 0 ? 0 : 1];
    ctx.fillRect(mx + gx * cell, my + gy * cell, cell + 1, cell + 1);
  }
  // Region labels.
  const regions = [['FROSTVEIL PEAKS', 1500, 300], ['WHISPERWOOD', 620, 1500], ['CLOVER MEADOWS', 1900, 1850], ['MIRROR LAKE', 3350, 2050], ['AMBER DUNES', 4050, 3150], ['THE SOUTH SEA', 1900, 3450]];
  for (const [name, x, y] of regions) text(name, mx + x / WORLD.w * mw, my + y / WORLD.h * mh, 17, 'rgba(255,255,255,0.85)', 'center', 800);
  ctx.strokeStyle = '#dcb87e'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => { const sx = mx + x / WORLD.w * mw, sy = my + y / WORLD.h * mh; i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.stroke();
  }
  const tgt = S.waypoint || questTarget();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.setLineDash([11, 9]); ctx.lineDashOffset = -S.t * 34;
  ctx.beginPath();
  ctx.moveTo(mx + S.player.x / WORLD.w * mw, my + S.player.y / WORLD.h * mh);
  ctx.quadraticCurveTo(mx + (S.player.x + tgt.x) / 2 / WORLD.w * mw, my + (S.player.y + tgt.y) / 2 / WORLD.h * mh - 46,
    mx + tgt.x / WORLD.w * mw, my + tgt.y / WORLD.h * mh);
  ctx.stroke(); ctx.setLineDash([]);
  for (const sh of SHARDS) {
    if (S.shards.has(sh.id)) continue;
    const sx = mx + sh.x / WORLD.w * mw, sy = my + sh.y / WORLD.h * mh;
    ctx.fillStyle = sh.color;
    ctx.beginPath(); ctx.moveTo(sx, sy - 15); ctx.lineTo(sx + 10, sy); ctx.lineTo(sx, sy + 17); ctx.lineTo(sx - 10, sy); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(sh.name, sx, sy + 30, 13, '#fff', 'center');
  }
  for (const l of LANDMARKS) {
    const sx = mx + l.x / WORLD.w * mw, sy = my + l.y / WORLD.h * mh;
    const known = S.discovered.has(l.id);
    ctx.fillStyle = known ? l.color : 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(sx, sy, 13, 0, 7); ctx.fill();
    ctx.strokeStyle = '#22303a'; ctx.lineWidth = 2.4; ctx.stroke();
    text(l.icon, sx, sy + 1, 15, '#22303a', 'center', 900);
    text(known ? l.name : '???', sx, sy + 27, 13.5, '#fff', 'center');
  }
  // Boat + player markers.
  text('⛵', mx + S.boat.x / WORLD.w * mw, my + S.boat.y / WORLD.h * mh - 18, 20, '#fff', 'center');
  const px = mx + S.player.x / WORLD.w * mw, py = my + S.player.y / WORLD.h * mh;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(px, py, 8.5, 0, 7); ctx.fill();
  text('YOU', px, py - 24, 13, '#fff', 'center', 900);
  const tx = mx + tgt.x / WORLD.w * mw, ty = my + tgt.y / WORLD.h * mh;
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(tx, ty, 17 + Math.sin(S.t * 4) * 3, 0, 7); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; rr(mx, my, mw, mh, 14); ctx.stroke();
  text(`◆ ${QUESTS[S.quest].title} — ${QUESTS[S.quest].text}`, W / 2, 34, 18, '#ffe9a8', 'center');
}

function drawTitle() {
  // Live world behind a soft scrim.
  ctx.fillStyle = 'rgba(12,26,36,0.38)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 430, 96, 860, 470, 0.86);
  text('✦ EMBERFALL ATLAS ✦', W / 2, 168, 56, '#ffe9a8', 'center', 900);
  text('An open-world adventure across one living valley', W / 2, 216, 20, '#cfe6f5', 'center');
  const lines = [
    '🗺  Chart 10 landmarks — snow peaks, whispering forest, amber dunes, Mirror Lake',
    '◆  Recover the three lost Embers the Elder asks for',
    '⛵  Sail your own boat across the lake to the Dawn Lighthouse',
    '♜  Relight the beacon and make the Atlas whole again',
  ];
  lines.forEach((l, i) => text(l, W / 2, 276 + i * 40, 18.5, '#fff', 'center', 600));
  text('WASD / arrows move · Shift sprint · E talk & board · M full map · click sets a waypoint', W / 2, 458, 15, '#bcd6e8', 'center');
  const pulse = 1 + Math.sin(S.t * 3.4) * 0.04;
  ctx.save(); ctx.translate(W / 2, 512); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e4572e'; rr(-170, -27, 340, 54, 27); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; rr(-170, -27, 340, 54, 27); ctx.stroke();
  text('▶  BEGIN THE JOURNEY', 0, 1, 21, '#fff', 'center', 900);
  ctx.restore();
}

function drawWin() {
  ctx.fillStyle = 'rgba(12,26,36,0.34)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 400, 110, 800, 430, 0.88);
  text('♜ THE DAWN BURNS AGAIN', W / 2, 182, 44, '#ffe9a8', 'center', 900);
  text('The beacon sweeps Mirror Lake, and every road home is lit.', W / 2, 230, 19, '#cfe6f5', 'center');
  const secs = Math.max(1, Math.round(((S.winAt || performance.now()) - S.startAt) / 1000));
  const mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
  const rows = [
    ['◆ Embers recovered', `${S.shards.size} / 3`],
    ['⌂ Landmarks charted', `${S.discovered.size} / 10`],
    ['✦ Star coins found', `${S.coins.size} / 24`],
    ['👣 Journey time', `${mm}:${ss}`],
  ];
  rows.forEach(([k, v], i) => {
    text(k, W / 2 - 220, 292 + i * 44, 19, '#fff');
    text(v, W / 2 + 220, 292 + i * 44, 19, '#ffd166', 'right');
  });
  text('Press Enter / click to roam the valley again', W / 2, 492, 16, '#bcd6e8', 'center');
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  ctx.clearRect(0, 0, W, H);
  drawWorld();
  if (S.mode === 'title') drawTitle();
  else if (S.mapOpen) drawFullMap();
  else { drawHUD(); if (S.mode === 'win') drawWin(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated play tests.
window.__emberfall = { S, interact, restart, questTarget };
