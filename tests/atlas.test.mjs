// Emberfall Atlas — automated checks on the pure world module.
import assert from 'node:assert';
import { WORLD, LANDMARKS, SHARDS, QUESTS, DOCK, ISLE_DOCK, START, biomeAt, isWater, scatter } from '../game/src/world.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

check('world is large and landmarks are inside it', () => {
  assert.ok(WORLD.w >= 4000 && WORLD.h >= 3000);
  assert.equal(LANDMARKS.length, 10);
  for (const l of LANDMARKS) assert.ok(l.x > 0 && l.x < WORLD.w && l.y > 0 && l.y < WORLD.h, l.name);
});
check('every biome exists somewhere', () => {
  const seen = new Set();
  for (let y = 60; y < WORLD.h; y += 60) for (let x = 60; x < WORLD.w; x += 60) seen.add(biomeAt(x, y));
  for (const b of ['meadow', 'forest', 'snow', 'desert', 'coast', 'water', 'isle']) assert.ok(seen.has(b), b);
});
check('start, shards and docks are reachable terrain', () => {
  assert.equal(isWater(START.x, START.y), false);
  for (const s of SHARDS) assert.equal(isWater(s.x, s.y), false, s.name);
  assert.equal(isWater(DOCK.x, DOCK.y), true, 'boat floats at the harbor dock');
  assert.equal(isWater(ISLE_DOCK.x, ISLE_DOCK.y), true, 'isle landing is water');
  assert.equal(isWater(3980, 1480), false, 'lighthouse stands on land');
});
check('quest chain targets walk the whole world', () => {
  const s = { shards: new Set(), inBoat: false };
  assert.equal(QUESTS[0].target(s).label, 'Elder Mira');
  assert.equal(QUESTS[1].target(s).label, 'Forest Ember');
  s.shards.add('shard-forest');
  assert.equal(QUESTS[1].target(s).label, 'Frost Ember');
  s.shards.add('shard-snow'); s.shards.add('shard-desert');
  assert.equal(QUESTS[2].target(s).label, 'Sailboat');
  s.inBoat = true;
  assert.equal(QUESTS[2].target(s).label, 'Lighthouse Isle');
  assert.equal(QUESTS[3].target(s).label, 'Dawn Lighthouse');
});
check('scatter is deterministic and rich', () => {
  const a = scatter(7), b = scatter(7);
  assert.deepEqual(a.trees.length, b.trees.length);
  assert.ok(a.trees.length > 180, `trees ${a.trees.length}`);
  assert.equal(a.coins.length, 24);
  assert.ok(a.houses.length >= 12);
  for (const c of a.coins) assert.equal(isWater(c.x, c.y), false);
});
check('a foot route exists village -> harbor (grid BFS, no water)', () => {
  const cell = 80, gw = Math.ceil(WORLD.w / cell), gh = Math.ceil(WORLD.h / cell);
  const key = (x, y) => y * gw + x;
  const start = [Math.floor(START.x / cell), Math.floor(START.y / cell)];
  const goal = [Math.floor(2520 / cell), Math.floor(2050 / cell)];
  const seen = new Set([key(...start)]); const queue = [start];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === goal[0] && y === goal[1]) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gh || seen.has(key(nx, ny))) continue;
      if (isWater(nx * cell + cell / 2, ny * cell + cell / 2)) continue;
      seen.add(key(nx, ny)); queue.push([nx, ny]);
    }
  }
  assert.ok(seen.has(key(...goal)), 'harbor reachable on foot');
});
console.log(`\n${passed} checks passed`);
