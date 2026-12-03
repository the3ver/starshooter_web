// Scrapyard opponents (scrapyard-spawns.js): drone swarm, tug with container, spawner and online
const { test, expect } = require('@playwright/test');
const { setGameState, startGame } = require('./helpers');

test.beforeEach(async ({ page }) => {
  await page.route('**/api/highscores*', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, mode: 'single', highscores: [] }),
    }),
  );
  await setGameState(page);
  await page.goto('/');
  await startGame(page);
  await page.waitForFunction(() => window.__game.state.gameRunning);
  await page.evaluate(async () => {
    const { state, arrays, config } = await import('./js/state.js');
    const Display = await import('./js/display.js');
    for (const name of Object.keys(arrays)) {
      if (name === 'stars') continue;
      arrays[name].forEach(o => o.el && Display.remove(o));
      arrays[name].length = 0;
    }
    state.frameCounter = 1;
    state.x = 185;
    state.y = 560;
    state.invulnerableTimer = 0;
    state.godMode = true;
    window.__sy = {
      S: await import('./js/scrapyard-spawns.js'),
      Opp: await import('./js/opponents.js'),
      Loop: await import('./js/loop.js'),
      L: await import('./js/level.js'),
      Display,
      state,
      arrays,
      config,
    };
  });
});

test('Swarm: wedge around the anchor, all drones share the swarm; then each dives in turn at the player', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { S, Opp } = window.__sy;
    const swarm = S.createSwarm(5);
    const first = swarm.map(f => ({ x: f.x, y: f.y }));
    for (let i = 0; i < 20; i++) Opp.updateEnemies();
    // Wedge: tip (slot 2) lowest, outer slots highest, equal horizontal distances
    const ys = swarm.map(f => Math.round(f.y));
    const dxs = swarm.slice(1).map((f, i) => Math.round(f.x - swarm[i].x));
    const sameSwarm = new Set(swarm.map(f => f.swarmId)).size === 1;
    const diveStart = [];
    for (let step = 20; step < S.FORMATION_STEPS + 5 * S.DIVE_STAGGER + 2; step++) {
      Opp.updateEnemies();
      swarm.forEach((f, k) => {
        if (f.dive && diveStart[k] === undefined) diveStart[k] = step;
      });
    }
    return {
      first,
      ys,
      dxs,
      sameSwarm,
      diveStart,
      open: swarm.every(f => f.open),
      down: swarm.every(f => f.vy >= 1),
      speed: Math.hypot(swarm[0].vx, swarm[0].vy),
    };
  });
  expect(r.sameSwarm).toBe(true);
  expect(r.ys[2]).toBeGreaterThan(r.ys[1]);
  expect(r.ys[1]).toBeGreaterThan(r.ys[0]);
  expect(r.ys[0]).toBe(r.ys[4]);
  expect(new Set(r.dxs)).toEqual(new Set([26]));
  // Dive staggered by DIVE_STAGGER per slot
  const gaps = r.diveStart.slice(1).map((s, i) => s - r.diveStart[i]);
  expect(new Set(gaps)).toEqual(new Set([8]));
  expect(r.open).toBe(true);
  expect(r.down).toBe(true);
  expect(r.speed).toBeCloseTo(4.2, 1);
});

test('Diving drone hits the player like a fighter and is gone (kamikaze)', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { S, Opp, state, arrays } = window.__sy;
    state.godMode = false;
    state.shieldTier = 0;
    state.lives = 3;
    const [d] = S.createSwarm(5);
    for (let i = 0; i < 400 && arrays.enemies.includes(d); i++) Opp.updateEnemies();
    return { gone: !arrays.enemies.includes(d), hit: state.invulnerableTimer > 0 };
  });
  expect(r).toEqual({ gone: true, hit: true });
});

test('Tug drags its container across; the container is an indestructible obstacle and drifts on at half speed', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { S, Opp, Loop, arrays, Display, state } = window.__sy;
    state.x = 0;
    state.y = 0; // out of the way (top left), container passes elsewhere
    const { tug, container } = S.createTug(true);
    const start = container.x - tug.x;
    for (let i = 0; i < 60; i++) {
      Opp.updateAsteroids();
      Opp.updateEnemies();
      S.releaseContainers();
    }
    const together = Math.abs(container.x - tug.x - start) < 0.001;
    const towedSpeed = container.vx;
    Display.remove(tug);
    arrays.enemies.splice(arrays.enemies.indexOf(tug), 1);
    Loop.simulationStep();
    return {
      together,
      inField: container.x >= 0,
      towedSpeed,
      after: [container.vx, container.vy, container.towed],
      indestructible: container.isIndestructible,
      rot: tug.rot,
    };
  });
  expect(r.together).toBe(true);
  expect(r.inField).toBe(true);
  expect(r.towedSpeed).toBeCloseTo(1.1, 5);
  expect(r.after[0]).toBeCloseTo(0.55, 5);
  expect(r.after[1]).toBeCloseTo(0.35, 5);
  expect(r.after[2]).toBe(false);
  expect(r.indestructible).toBe(true);
  expect(r.rot).toBe(-90);
});

test('Scrapyard spawner: only drones and tugs, at most one tug; level 5 plan uses it', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { L, Loop, arrays, state } = window.__sy;
    const orig = Math.random;
    let seed = 11;
    Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const kinds = new Set();
    let maxTugs = 0;
    try {
      state.level = 5;
      state.frameCounter = 1;
      for (let i = 0; i < 2400; i++) {
        Loop.simulationStep();
        for (const f of arrays.enemies) kinds.add(f.pattern);
        maxTugs = Math.max(maxTugs, arrays.enemies.filter(f => f.pattern === 'tug').length);
      }
    } finally {
      Math.random = orig;
    }
    const plan = L.levelPlan(5);
    return { kinds: [...kinds].sort(), maxTugs, spawner: plan.spawner, start: plan.enemyStart, bio: L.BIO_ENEMY_START };
  });
  const opponents = r.kinds.filter(k => !['turret', 'gate', 'magnet'].includes(k));
  expect(opponents).toEqual(['drone', 'tug']);
  expect(r.maxTugs).toBe(1);
  expect(r.spawner).toBe('scrapyard');
  expect(r.start).toBe(r.bio);
});

test('Online: drones in the dive and the container reach the client', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { S, Opp, arrays, state, Display } = window.__sy;
    const Network = await import('./js/network.js');
    const swarm = S.createSwarm(5);
    swarm[0].time = S.FORMATION_STEPS;
    Opp.updateEnemies();
    S.createTug(false);
    const snap = JSON.parse(JSON.stringify(Network.serializeGameState()));
    for (const name of ['enemies', 'asteroids']) {
      arrays[name].forEach(Display.remove);
      arrays[name].length = 0;
    }
    const network = state.network;
    state.network = { isOnline: true, isHost: false, connected: true };
    Network.applyGameStateSnapshot(snap);
    state.network = network;
    const drones = arrays.enemies.filter(f => f.pattern === 'drone');
    const container = arrays.asteroids.find(a => a.container);
    return {
      drones: drones.length,
      diving: drones.filter(f => f.open).length,
      container: !!container,
      magma: container ? container.isMagma : null,
      tug: arrays.enemies.some(f => f.pattern === 'tug'),
    };
  });
  expect(r).toEqual({ drones: 5, diving: 1, container: true, magma: false, tug: true });
});

test('Sounds: one dive sound per swarm, the tug horn when it appears', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { S, Opp } = window.__sy;
    const Audio = await import('./js/audio.js');
    Audio.clearAudioHistory();
    S.createTug(true);
    S.createSwarm(5);
    for (let i = 0; i < S.FORMATION_STEPS + 5 * S.DIVE_STAGGER; i++) Opp.updateEnemies();
    const names = Audio.audioHistory.map(s => s.name);
    return { dive: names.filter(n => n === 'droneDive').length, horn: names.filter(n => n === 'tugHorn').length };
  });
  expect(r).toEqual({ dive: 1, horn: 1 });
});

// Counter-check 2026-12-03: without 'tug' in the list this test is red
test('Own fire patterns cover all installations and scrapyard opponents', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const I = await import('./js/installations.js');
    const { S } = window.__sy;
    const res = await fetch('./js/opponents.js').then(x => x.text());
    const list = res.match(/OWN_FIRE_PATTERNS = new Set\(\[([^\]]*)\]/)[1];
    return [...I.KINDS, ...S.PATTERNS].filter(k => !list.includes(`'${k}'`));
  });
  expect(r).toEqual([]);
});
