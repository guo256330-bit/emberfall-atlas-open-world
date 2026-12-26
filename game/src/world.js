// Emberfall Atlas — world data and terrain. Pure module: also imported by tests.
export const WORLD = { w: 4800, h: 3600 };

export function hash2(x, y, seed = 7) {
  let n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// The great lake sits east-centre; the lighthouse isle floats inside it.
export const LAKE = { x: 3500, y: 1750, rx: 980, ry: 760 };
export const ISLE = { x: 3980, y: 1500, rx: 330, ry: 250 };

export function inEllipse(x, y, e, pad = 0) {
  const dx = (x - e.x) / (e.rx + pad), dy = (y - e.y) / (e.ry + pad);
  return dx * dx + dy * dy < 1;
}
export function isWater(x, y) {
  if (y > 3320 + Math.sin(x / 420) * 60) return true;              // southern sea
  if (inEllipse(x, y, ISLE, 6)) return false;                       // lighthouse isle
  if (inEllipse(x, y, LAKE)) return true;                           // Mirror Lake
  // River Serpentine running from the northern snowfield to the lake.
  const rx = 2550 + Math.sin(y / 380) * 260;
  if (y < 1500 && Math.abs(x - rx) < 58) return true;
  return false;
}
export function biomeAt(x, y) {
  if (isWater(x, y)) return 'water';
  if (inEllipse(x, y, ISLE, 30)) return 'isle';
  if (y < 640 + Math.sin(x / 500) * 90) return 'snow';
  if (x > 3300 && y > 2450) return 'desert';
  if (x < 1250 && y > 700) return 'forest';
  if (y > 3050) return 'coast';
  return 'meadow';
}

export const LANDMARKS = [
  { id: 'village', name: 'Lantern Village', x: 1500, y: 2050, icon: '⌂', color: '#ffb454' },
  { id: 'windmill', name: 'Old Windmill', x: 1050, y: 1500, icon: '✳', color: '#f4e3b2' },
  { id: 'forest', name: 'Whisperwood', x: 620, y: 1150, icon: '♣', color: '#7ed491' },
  { id: 'observatory', name: 'Star Observatory', x: 1750, y: 520, icon: '✦', color: '#b7c9ff' },
  { id: 'waterfall', name: 'Veil Falls', x: 2620, y: 760, icon: '≈', color: '#8fe3ff' },
  { id: 'temple', name: 'Sun Temple', x: 4050, y: 2850, icon: '☀', color: '#ffd166' },
  { id: 'harbor', name: 'Ember Harbor', x: 2720, y: 2050, icon: '⚓', color: '#ff9e7d' },
  { id: 'lighthouse', name: 'Dawn Lighthouse', x: 3980, y: 1420, icon: '♜', color: '#ffe9a8' },
  { id: 'cave', name: 'Crystal Hollow', x: 700, y: 2750, icon: '◆', color: '#c9a7ff' },
  { id: 'market', name: 'Clover Market', x: 2050, y: 2600, icon: '❀', color: '#ffb7d5' },
];
export const landmark = (id) => LANDMARKS.find((l) => l.id === id);

export const SHARDS = [
  { id: 'shard-forest', name: 'Forest Ember', x: 620, y: 1080, color: '#7ed491' },
  { id: 'shard-snow', name: 'Frost Ember', x: 1750, y: 600, color: '#b7e6ff' },
  { id: 'shard-desert', name: 'Dune Ember', x: 4050, y: 2760, color: '#ffb454' },
];
export const DOCK = { x: 2620, y: 1980 };       // boat waits here (west shore)
export const ISLE_DOCK = { x: 3610, y: 1650 };  // landing on the isle
export const START = { x: 1430, y: 2370 };

export const QUESTS = [
  { title: 'The Elder\'s Request', text: 'Speak with Elder Mira in Lantern Village', target: () => ({ x: 1520, y: 2020, label: 'Elder Mira' }) },
  { title: 'Three Lost Embers', text: 'Recover the Forest, Frost and Dune Embers', target: (s) => { const n = SHARDS.find((sh) => !s.shards.has(sh.id)); return n ? { x: n.x, y: n.y, label: n.name } : QUESTS[2].target(s); } },
  { title: 'Cross Mirror Lake', text: 'Board the sailboat at Ember Harbor (E) and sail east', target: (s) => s.inBoat ? { x: ISLE_DOCK.x, y: ISLE_DOCK.y, label: 'Lighthouse Isle' } : { x: DOCK.x, y: DOCK.y, label: 'Sailboat' } },
  { title: 'Light the Dawn', text: 'Climb to the Dawn Lighthouse and light the beacon (E)', target: () => ({ x: 3980, y: 1480, label: 'Dawn Lighthouse' }) },
  { title: 'The Atlas Is Whole', text: 'The beacon burns again. The world is yours to roam.', target: () => ({ x: 3980, y: 1480, label: 'Beacon' }) },
];

export const NPCS = [
  { name: 'Elder Mira', x: 1520, y: 2020, color: '#c86dd7', elder: true, line: 'The Dawn Lighthouse went dark three nights ago. Bring me its three lost Embers, cross Mirror Lake by sail, and light it again, cartographer.' },
  { name: 'Pip the Baker', x: 1420, y: 2060, color: '#ffb454', line: 'Warm rolls! The road east smells of rain and adventure.' },
  { name: 'Fenn', x: 1600, y: 2080, color: '#7ed491', line: 'Whisperwood hides a green ember. Follow the fireflies.' },
  { name: 'Captain Rho', x: 2700, y: 2100, color: '#ff9e7d', line: 'My sailboat is yours. Press E at the dock — mind the shallows near the isle.' },
  { name: 'Sella', x: 2060, y: 2560, color: '#ffb7d5', line: 'Clover Market trades in stories. Yours is getting good.' },
  { name: 'Old Tobin', x: 1060, y: 1560, color: '#f4e3b2', line: 'The windmill turns even when the wind forgets. Like me.' },
  { name: 'Nova', x: 1760, y: 580, color: '#b7c9ff', line: 'I chart stars. You chart everything under them.' },
];

// Roads: polylines the route guide snaps its dashed line along.
export const ROADS = [
  [[620, 1150], [1050, 1500], [1500, 2050], [2050, 2600], [3300, 2920], [4050, 2850]],
  [[1500, 2050], [1750, 1300], [1750, 560]],
  [[1500, 2050], [2150, 2000], [2660, 2000]],
  [[1500, 2050], [1000, 2450], [700, 2750]],
  [[2050, 2600], [2620, 2300], [2720, 2050]],
];

// Deterministic decoration + colliders.
export function scatter(seed = 7) {
  const rand = rng(seed * 1000 + 17);
  const trees = [], rocks = [], flowers = [], coins = [], houses = [];
  for (let i = 0; i < 900; i++) {
    const x = 80 + rand() * (WORLD.w - 160), y = 80 + rand() * (WORLD.h - 160);
    const b = biomeAt(x, y);
    if (b === 'water') continue;
    const nearLm = LANDMARKS.some((l) => Math.hypot(l.x - x, l.y - y) < 170);
    if (b === 'forest' && rand() < 0.92 && !nearLm) trees.push({ x, y, s: 0.8 + rand() * 0.7, kind: 'pine' });
    else if ((b === 'meadow' || b === 'coast' || b === 'isle') && rand() < 0.42 && !nearLm) trees.push({ x, y, s: 0.7 + rand() * 0.8, kind: rand() < 0.3 ? 'blossom' : 'oak' });
    else if (b === 'snow' && rand() < 0.5 && !nearLm) trees.push({ x, y, s: 0.8 + rand() * 0.6, kind: 'snowpine' });
    else if (b === 'desert' && rand() < 0.35) trees.push({ x, y, s: 0.7 + rand() * 0.6, kind: 'cactus' });
    else if (rand() < 0.3) rocks.push({ x, y, s: 0.6 + rand() * 1.1 });
    if ((b === 'meadow' || b === 'forest') && rand() < 0.8) flowers.push({ x: x + 30, y: y + 20, c: ['#ff8fab', '#ffd166', '#c9a7ff', '#ffffff'][Math.floor(rand() * 4)] });
  }
  for (let i = 0; i < 24; i++) {
    let x, y, tries = 0;
    do { x = 200 + rand() * (WORLD.w - 400); y = 200 + rand() * (WORLD.h - 500); tries++; } while (isWater(x, y) && tries < 20);
    if (!isWater(x, y)) coins.push({ id: i, x, y });
  }
  const village = [[1360, 1960], [1500, 1920], [1640, 1980], [1380, 2140], [1620, 2180], [1500, 2240]];
  const harbor = [[2620, 2180], [2760, 2220], [2680, 2320]];
  const market = [[1960, 2500], [2140, 2500], [2050, 2720]];
  for (const [x, y] of [...village, ...harbor, ...market]) houses.push({ x, y, hue: Math.floor(rand() * 360) });
  return { trees, rocks, flowers, coins, houses };
}
