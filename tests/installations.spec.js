// Scrapyard installations (installations.js): turret, laser fence, magnet; logic, level supply and online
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
    const Rock = await import('./js/rock.js');
    for (const name of Object.keys(arrays)) {
      if (name === 'stars') continue;
      arrays[name].forEach(o => o.el && Display.remove(o));
      arrays[name].length = 0;
    }
    Rock.reset();
    Rock.setSpeed(0); // segments stand still, installations keep their height
    state.frameCounter = 1;
    state.x = 185;
    state.y = 500;
    state.invulnerableTimer = 0;
    state.shieldTier = 0;
    state.lives = 3;
    // Girder segment with a fixed profile (top = bottom) at height y
    const segment = (y, l = 60, r = 60) => {
      const p = { l, r, inner: config.playfieldWidth / 2, ib: 0, girder: true };
      const s = Display.create({ id: 'fe_i' + y, x: 0, y, top: { ...p }, bottom: { ...p } }, 'rock');
      arrays.rock.push(s);
      return s;
    };
    window.__in = {
      I: await import('./js/installations.js'),
      Opp: await import('./js/opponents.js'),
      Rock,
      Display,
      state,
      arrays,
      config,
      segment,
    };
  });
});

test('Turret turns to the player, aims with the visor open, then fires a 3 shot salvo and rests', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { I, Opp, arrays, state, segment } = window.__in;
    state.godMode = true;
    const t = I.createInstallation('turret', segment(200), 'l');
    const steps = [];
    for (let i = 0; i < I.TURRET_IDLE + I.TURRET_AIM + I.TURRET_SALVO * I.TURRET_SALVO_GAP + 5; i++) {
      Opp.updateEnemies();
      steps.push({ phase: t.phase, open: t.open, shots: arrays.enemyLaserArray.length });
    }
    // Player right below and to the right: barrel points down-right (rot between -90 and 0)
    return {
      rot: t.rot,
      side: t.side,
      firstAim: steps.findIndex(s => s.open),
      openSteps: steps.filter(s => s.open).length,
      shots: arrays.enemyLaserArray.length,
      turretShot: arrays.enemyLaserArray.every(l => l.turretShot),
      end: steps.at(-1).phase,
    };
  });
  expect(r.side).toBe('l');
  expect(r.rot).toBeGreaterThan(-90);
  expect(r.rot).toBeLessThan(0);
  expect(r.firstAim).toBe(119);
  expect(r.openSteps).toBe(40);
  expect(r.shots).toBe(3);
  expect(r.turretShot).toBe(true);
  expect(r.end).toBe('idle');
});

test('Laser fence: pair with a common gateId, cycle off, warning, beam; the beam hits only inside its band', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { I, Opp, state, segment, config } = window.__in;
    const pair = I.createGate(segment(300));
    const [left] = pair;
    const beamY = left.y + left.size / 2;
    const g = config.playerSize;
    state.y = 100; // far away from the beam
    const gates = [];

    for (let i = 0; i < I.GATE_OFF + I.GATE_WARN - 1; i++) {
      Opp.updateEnemies();
      gates.push(left.gate);
    }
    const hitOutside = state.invulnerableTimer > 0;
    const beams = I.activeBeams();
    Opp.updateEnemies(); // beam switches on
    const on = left.gate;
    state.y = beamY - g / 2;
    Opp.updateEnemies();
    return {
      sides: pair.map(f => f.side),
      sameId: pair[0].gateId === pair[1].gateId,
      firstWarn: gates.indexOf(1),
      hitOutside,
      warnBeam: beams.length === 1 && beams[0].warn,
      beamWidth: Math.round(beams[0].right - beams[0].left),
      on,
      hit: state.invulnerableTimer > 0,
      inSync: pair[0].gate === pair[1].gate,
    };
  });
  expect(r.sides).toEqual(['l', 'r']);
  expect(r.sameId).toBe(true);
  expect(r.firstWarn).toBe(89);
  expect(r.hitOutside).toBe(false);
  expect(r.warnBeam).toBe(true);
  expect(r.beamWidth).toBeGreaterThan(250);
  expect(r.on).toBe(2);
  expect(r.hit).toBe(true);
  expect(r.inSync).toBe(true);
});

test('Laser fence: a destroyed emitter switches the fence off for good; no fence on a thin wall', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { I, Opp, arrays, Display, state, segment } = window.__in;
    state.godMode = true;
    const pair = I.createGate(segment(300));
    const right = pair[1];
    Display.remove(right);
    arrays.enemies.splice(arrays.enemies.indexOf(right), 1);
    const states = new Set();
    for (let i = 0; i < 400; i++) {
      Opp.updateEnemies();
      states.add(pair[0].gate);
    }
    const thin = I.createGate(segment(200, 10, 60));
    return { states: [...states], beams: I.activeBeams().length, thin };
  });
  expect(r).toEqual({ states: [0], beams: 0, thin: null });
});

test('Magnet: pulls sideways only while open and within range, weaker than every ship; pulls powerups', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const { I, Opp, arrays, state, segment, Display } = window.__in;
    const Entities = await import('./js/entities.js');
    state.godMode = true;
    const m = I.createInstallation('magnet', segment(300), 'l');
    const my = m.y + m.size / 2;
    const closed = I.magnetPullAt(300, my);
    for (let i = 0; i < I.MAGNET_OFF; i++) Opp.updateEnemies();
    const open = m.open;
    const pull = I.magnetPullAt(300, my);
    const outside = I.magnetPullAt(300, my + I.MAGNET_RANGE + 1);
    state.x = 250;
    state.y = my - 15;
    I.pullAll();
    const shipX = state.x;
    const p = Display.create({ id: 'pu1', x: 250, y: my - 10, size: 20, type: 'L' }, 'powerup');
    arrays.powerups.push(p);
    I.pullAll();
    const ships = ['viper', 'phantom', 'gleve', 'sniper'].map(k => Entities.SHIP_MODELS?.[k]?.speed).filter(Boolean);
    return { closed, open, pull, outside, shipX, powerupX: p.x, slowest: Math.min(3.8, ...ships) };
  });
  expect(r.closed).toBe(0);
  expect(r.open).toBe(true);
  expect(r.pull).toBeCloseTo(-1.2, 5); // magnet on the left wall pulls left
  expect(r.outside).toBe(0);
  expect(r.shipX).toBeCloseTo(250 - 1.2, 5);
  expect(r.powerupX).toBeCloseTo(250 - 1.2, 5);
  expect(r.pull * -1).toBeLessThan(r.slowest);
});

test('Scrapyard level places installations on the girders, a biozone level places none', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { I, arrays, state, Rock, Display } = window.__in;
    const Loop = await import('./js/loop.js');
    const Growths = await import('./js/growths.js');
    state.godMode = true;
    const run = level => {
      for (const name of ['enemies', 'rock', 'asteroids', 'enemyLaserArray']) {
        arrays[name].forEach(Display.remove);
        arrays[name].length = 0;
      }
      Rock.reset();
      state.level = level;
      state.frameCounter = 1;
      const kinds = new Set();
      const orig = Math.random;
      let seed = 7;
      Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      try {
        for (let i = 0; i < 1600; i++) {
          Loop.simulationStep();
          for (const f of arrays.enemies) if (I.isInstallation(f) || Growths.isGrowth(f)) kinds.add(f.pattern);
        }
      } finally {
        Math.random = orig;
      }
      return [...kinds].sort();
    };
    return { scrapyard: run(5), bio: run(4) };
  });
  expect(r.scrapyard.length).toBeGreaterThan(0);
  expect(r.scrapyard.every(k => ['turret', 'gate', 'magnet'].includes(k))).toBe(true);
  expect(r.bio.some(k => ['turret', 'gate', 'magnet'].includes(k))).toBe(false);
});

test('Online: gate, gateId, side and turretShot reach the client; the client predicts the magnet pull', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const { I, arrays, state, segment, Display, Opp } = window.__in;
    const Network = await import('./js/network.js');
    const Utils = await import('./js/utils.js');
    Utils.setGameMode('coop');
    state.godMode = true;
    const pair = I.createGate(segment(300));
    pair.forEach(f => (f.gate = 1));
    const m = I.createInstallation('magnet', segment(500), 'r');
    m.open = true;
    const t = I.createInstallation('turret', segment(200), 'l');
    t.phase = 'salvo';
    t.salvoLeft = 1;
    t.phaseTimer = 1;
    Opp.updateEnemies();
    const snap = JSON.parse(JSON.stringify(Network.serializeGameState()));
    for (const name of ['enemies', 'enemyLaserArray']) {
      arrays[name].forEach(Display.remove);
      arrays[name].length = 0;
    }
    const network = state.network;
    state.network = { isOnline: true, isHost: false, connected: true };
    Network.applyGameStateSnapshot(snap);
    state.network = network;
    const gates = arrays.enemies.filter(f => f.pattern === 'gate');
    const ship = { x: 200, y: m.y };
    I.pullShip(ship);
    return {
      gates: gates.map(f => [f.side, f.gate, f.gateId === pair[0].gateId]),
      magnetOpen: arrays.enemies.find(f => f.pattern === 'magnet').open,
      turretShot: arrays.enemyLaserArray.some(l => l.turretShot),
      shipX: ship.x,
    };
  });
  expect(r.gates).toEqual([
    ['l', 1, true],
    ['r', 1, true],
  ]);
  expect(r.magnetOpen).toBe(true);
  expect(r.turretShot).toBe(true);
  expect(r.shipX).toBeCloseTo(201.2, 5);
});

test('Sounds: turret aims, fence warns and fires once per pair, magnet switches on', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { I, Opp, state, segment } = window.__in;
    const Audio = await import('./js/audio.js');
    state.godMode = true;
    I.createInstallation('turret', segment(200), 'l');
    I.createGate(segment(300));
    I.createInstallation('magnet', segment(400), 'r');
    Audio.clearAudioHistory();
    for (let i = 0; i < I.GATE_OFF + I.GATE_WARN + 1; i++) Opp.updateEnemies();
    const names = Audio.audioHistory.map(s => s.name);
    const count = n => names.filter(k => k === n).length;
    return {
      turretCharge: count('turretCharge'),
      gateWarn: count('gateWarn'),
      gateOn: count('gateOn'),
      magnetHum: count('magnetHum'),
    };
  });
  expect(r).toEqual({ turretCharge: 1, gateWarn: 1, gateOn: 1, magnetHum: 1 });
});

test('Online client hears the fence warning and beam from the snapshot, once per fence', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { I, state, segment } = window.__in;
    const Network = await import('./js/network.js');
    const Audio = await import('./js/audio.js');
    const pair = I.createGate(segment(300));
    const snap0 = JSON.parse(JSON.stringify(Network.serializeGameState()));
    pair.forEach(f => (f.gate = 1));
    const snap1 = JSON.parse(JSON.stringify(Network.serializeGameState()));
    pair.forEach(f => (f.gate = 2));
    const snap2 = JSON.parse(JSON.stringify(Network.serializeGameState()));
    const network = state.network;
    state.network = { isOnline: true, isHost: false, connected: true };
    Network.applyGameStateSnapshot(snap0);
    Audio.clearAudioHistory();
    Network.applyGameStateSnapshot(snap1);
    Network.applyGameStateSnapshot(snap1);
    Network.applyGameStateSnapshot(snap2);
    state.network = network;
    return Audio.audioHistory.map(s => s.name).filter(n => n.startsWith('gate'));
  });
  expect(r).toEqual(['gateWarn', 'gateOn']);
});

test('Fence beam band: hits exactly while the ship overlaps beam y +- BEAM_HALF_HEIGHT', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { I, Opp, state, segment, config, Display, arrays } = window.__in;
    const g = config.playerSize;
    const hitAt = shipY => {
      for (const name of ['enemies']) {
        arrays[name].forEach(Display.remove);
        arrays[name].length = 0;
      }
      const [left, right] = I.createGate(segment(300));
      [left, right].forEach(f => {
        f.gate = 1;
        f.phaseTimer = 1;
      });
      const beamY = left.y + left.size / 2;
      state.invulnerableTimer = 0;
      state.x = 185;
      state.y = shipY(beamY);
      Opp.updateEnemies();
      return state.invulnerableTimer > 0;
    };
    const h = I.BEAM_HALF_HEIGHT;
    return {
      topInside: hitAt(y => y + h - 0.5), // ship top edge just above the lower band edge
      topOutside: hitAt(y => y + h + 0.5),
      bottomInside: hitAt(y => y - h + 0.5 - g), // ship bottom edge just below the upper band edge
      bottomOutside: hitAt(y => y - h - 0.5 - g),
    };
  });
  expect(r).toEqual({ topInside: true, topOutside: false, bottomInside: true, bottomOutside: false });
});

test('Magnet range: pulls just inside MAGNET_RANGE, not at it', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { I, segment } = window.__in;
    const m = I.createInstallation('magnet', segment(300), 'l');
    m.open = true;
    const my = m.y + m.size / 2;
    return [I.magnetPullAt(300, my + I.MAGNET_RANGE - 0.5), I.magnetPullAt(300, my - I.MAGNET_RANGE)];
  });
  expect(r[0]).toBeCloseTo(-1.2, 5);
  expect(r[1]).toBe(0);
});
