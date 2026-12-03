// Dock crane boss of the scrapyard (dockcrane.js): parts, bay, scrap, welding laser enrage, end, online, restart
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
    state.level = 5;
    state.frameCounter = 1;
    state.x = 185;
    state.y = 560;
    state.invulnerableTimer = 0;
    state.godMode = true;
    const D = await import('./js/dockcrane.js');
    const Boss = await import('./js/boss.js');
    const L = await import('./js/level.js');
    L.startBoss();
    // Fly in until the fight starts
    const toFight = () => {
      for (let i = 0; i < 400 && D.phase() === 'entry'; i++) Boss.updateBosses();
    };
    window.__dk = {
      D,
      Boss,
      L,
      Utils: await import('./js/utils.js'),
      Opp: await import('./js/opponents.js'),
      Display,
      state,
      arrays,
      config,
      toFight,
      parts: () => arrays.bosses.filter(b => b.bossId === 'dockcrane'),
    };
  });
});

test('Level 5 starts the dock crane: two arms and the core fly in armored, then the fight begins', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { D, L, Boss, parts, toFight, state } = window.__dk;
    const atStart = parts().map(p => [p.bossType, p.side, p.isIndestructible, p.y < 0]);
    Boss.updateBosses();
    const armoredInEntry = parts().every(p => p.isIndestructible);
    toFight();
    return {
      plan: L.levelPlan(5).boss,
      atStart,
      armoredInEntry,
      phase: D.phase(),
      ys: parts().map(p => p.y),
      bossActive: state.bossActive,
    };
  });
  expect(r.plan).toBe('dockcrane');
  expect(r.atStart).toEqual([
    ['craneArm', 'l', true, true],
    ['craneCore', null, true, true],
    ['craneArm', 'r', true, true],
  ]);
  expect(r.armoredInEntry).toBe(true);
  expect(r.phase).toBe('fight');
  expect(r.ys).toEqual([40, 30, 40]);
  expect(r.bossActive).toBe(true);
});

test('Bay: armored while closed, vulnerable while it builds, a drone swarm leaves it when it closes', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { D, Boss, parts, toFight, arrays } = window.__dk;
    toFight();
    const core = parts().find(p => p.bossType === 'craneCore');
    const closed = [core.open, core.isIndestructible];
    for (let i = 0; i < D.BAY_CLOSED; i++) Boss.updateBosses();
    const open = [core.open, core.isIndestructible];
    const dronesWhileOpen = arrays.enemies.filter(f => f.pattern === 'drone').length;
    for (let i = 0; i < D.BAY_OPEN; i++) Boss.updateBosses();
    const drones = arrays.enemies.filter(f => f.pattern === 'drone');
    const coreMiddle = core.x + core.size / 2;
    return {
      closed,
      open,
      dronesWhileOpen,
      drones: drones.length,
      fromBay: drones.every(f => f.baseX === coreMiddle && f.startY === core.y + core.size),
      closedAgain: core.open,
    };
  });
  expect(r.closed).toEqual([false, true]);
  expect(r.open).toEqual([true, false]);
  expect(r.dronesWhileOpen).toBe(0);
  expect(r.drones).toBe(5);
  expect(r.fromBay).toBe(true);
  expect(r.closedAgain).toBe(false);
});

test('Arms swing sideways, fire aimed shots and throw scrap blocks at the player', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { D, Boss, parts, toFight, arrays } = window.__dk;
    toFight();
    const arm = parts().find(p => p.side === 'l');
    const xs = new Set();
    for (let i = 0; i < D.SCRAP_CADENCE + 110; i++) {
      Boss.updateBosses();
      xs.add(Math.round(arm.x));
    }
    const scrap = arrays.asteroids.filter(a => a.size === D.SCRAP_SIZE);
    return { swing: xs.size > 10, shots: arrays.enemyLaserArray.length, scrap: scrap.length, down: scrap[0]?.vy > 0 };
  });
  expect(r.swing).toBe(true);
  expect(r.shots).toBeGreaterThanOrEqual(2);
  expect(r.scrap).toBe(2);
  expect(r.down).toBe(true);
});

test('Enrage: the last part shows the telegraph, then sweeps the welding laser across the field and hits', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { D, Boss, parts, toFight, Utils, state, config } = window.__dk;
    toFight();
    for (const p of parts().filter(p => p.bossType === 'craneArm')) Utils.destroyTarget(p);
    Boss.updateBosses();
    const [last] = parts();
    const enrage = [D.phase(), last.enragePhaseActive, parts().length];
    state.x = 300; // right half: the sweep runs towards the player from the left
    state.godMode = false;
    state.shieldTier = 0;
    state.lives = 3;
    let telegraph = null;
    let sweepStart = null;
    const xs = [];
    let hitAt = null;
    for (let i = 0; i < 400; i++) {
      Boss.updateBosses();
      const beam = D.weldBeam();
      if (beam && beam.warn && !telegraph) telegraph = { ...beam };
      if (beam && !beam.warn) {
        if (sweepStart === null) sweepStart = i;
        xs.push(beam.x);
      }
      if (hitAt === null && state.invulnerableTimer > 0) hitAt = beam ? beam.x : -1;
    }
    return { enrage, telegraph, sweepSteps: xs.length, first: xs[0], last: xs.at(-1), hitAt, b: config.playfieldWidth };
  });
  expect(r.enrage).toEqual(['enrage', true, 1]);
  expect(r.telegraph).toEqual({ x: 0, warn: true, dir: 1 });
  expect(r.sweepSteps).toBe(120);
  expect(r.first).toBeCloseTo(r.b / 120, 3);
  expect(r.last).toBeCloseTo(r.b, 3);
  // Ship at x 300..330: hit when the beam reaches it
  expect(r.hitAt).toBeGreaterThan(300 - 7);
  expect(r.hitAt).toBeLessThan(330 + 7);
});

test('Defeat: the last part ends the boss, drones explode, the crane is gone', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { D, Boss, parts, toFight, Utils, arrays } = window.__dk;
    toFight();
    const core = parts().find(p => p.bossType === 'craneCore');
    core.phaseTimer = 1;
    Boss.updateBosses(); // bay opens
    for (const p of parts().filter(p => p.bossType === 'craneArm')) Utils.destroyTarget(p);
    // A swarm in the field
    arrays.enemies.length || Boss.updateBosses();
    Utils.destroyTarget(core);
    Boss.updateBosses();
    return {
      active: D.isActive(),
      parts: parts().length,
      drones: arrays.enemies.filter(f => f.pattern === 'drone').length,
    };
  });
  expect(r).toEqual({ active: false, parts: 0, drones: 0 });
});

test('Online: parts, bay and welding laser reach the client', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { Boss, parts, toFight, arrays, state, Display } = window.__dk;
    const Network = await import('./js/network.js');
    toFight();
    const [arm] = parts();
    Object.assign(arm, { weld: 2, weldX: 123.45, weldDir: -1 });
    Boss.updateBosses();
    const snap = JSON.parse(JSON.stringify(Network.serializeGameState()));
    arrays.bosses.forEach(Display.remove);
    arrays.bosses.length = 0;
    const network = state.network;
    state.network = { isOnline: true, isHost: false, connected: true };
    Network.applyGameStateSnapshot(snap);
    state.network = network;
    return arrays.bosses.map(b => [b.bossType, b.side ?? null, b.weld, b.bossId]);
  });
  expect(r.map(p => p[0])).toEqual(['craneArm', 'craneCore', 'craneArm']);
  expect(r[0]).toEqual(['craneArm', 'l', 2, 'dockcrane']);
  expect(r[2][1]).toBe('r');
});

test('Restart clears the crane', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { D, Utils, parts } = window.__dk;
    Utils.restartGame();
    return { active: D.isActive(), parts: parts().length };
  });
  expect(r).toEqual({ active: false, parts: 0 });
});

test('Sounds: scrap throw, bay opens, welding laser charges and fires', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { D, Boss, parts, toFight, Utils } = window.__dk;
    const Audio = await import('./js/audio.js');
    toFight();
    Audio.clearAudioHistory();
    for (let i = 0; i < D.BAY_CLOSED + 1; i++) Boss.updateBosses();
    for (const p of parts().filter(p => p.bossType === 'craneArm')) Utils.destroyTarget(p);
    for (let i = 0; i < 120; i++) Boss.updateBosses();
    const names = new Set(Audio.audioHistory.map(s => s.name));
    return ['scrapThrow', 'bayOpen', 'weldCharge', 'weldBeam'].filter(n => names.has(n));
  });
  expect(r).toEqual(['scrapThrow', 'bayOpen', 'weldCharge', 'weldBeam']);
});

test('Arms are vulnerable after the entry, only the closed core stays armored', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { Boss, parts, toFight } = window.__dk;
    toFight();
    Boss.updateBosses();
    return parts().map(p => [p.bossType, p.isIndestructible]);
  });
  expect(r).toEqual([
    ['craneArm', false],
    ['craneCore', true],
    ['craneArm', false],
  ]);
});

test('Online client hears the welding telegraph and beam from the snapshot', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { parts, toFight, state } = window.__dk;
    const Network = await import('./js/network.js');
    const Audio = await import('./js/audio.js');
    toFight();
    const [arm] = parts();
    const snaps = [0, 1, 1, 2].map(w => {
      arm.weld = w;
      return JSON.parse(JSON.stringify(Network.serializeGameState()));
    });
    const network = state.network;
    state.network = { isOnline: true, isHost: false, connected: true };
    Network.applyGameStateSnapshot(snaps[0]);
    Audio.clearAudioHistory();
    snaps.slice(1).forEach(s => Network.applyGameStateSnapshot(s));
    state.network = network;
    return Audio.audioHistory.map(s => s.name).filter(n => n.startsWith('weld'));
  });
  expect(r).toEqual(['weldCharge', 'weldBeam']);
});

test('Crane HP: two arms and the core together have 57 % of a standard boss of the level', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { parts, state } = window.__dk;
    const base = (400 + (state.level - 1) * 350) * 1.2;
    return { sum: parts().reduce((n, p) => n + p.maxHp, 0), base };
  });
  expect(r.sum / r.base).toBeCloseTo(0.57, 2);
});
