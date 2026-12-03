// Scrapyard levels (docs/plan-schrottwerft-level.md): level rhythm, girder walls, online profile marker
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
    state.frameCounter = 1;
    state.godMode = true;
    window.__fe = {
      Rock,
      Display,
      state,
      arrays,
      config,
      L: await import('./js/level.js'),
      Loop: await import('./js/loop.js'),
      Growths: await import('./js/growths.js'),
    };
  });
});

test('Level rhythm: scrapyard in 5, 9, 13; rock levels stay the even ones from 4 on', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { L } = window.__fe;
    return Array.from({ length: 13 }, (_, i) => {
      const p = L.levelPlan(i + 1);
      return [i + 1, p.theme, p.rock, p.rock ? p.terrain : null, p.installations, p.spawner, p.boss];
    });
  });
  const kinds = r.map(([level, theme]) => `${level}:${theme}`);
  expect(kinds).toEqual([
    '1:standard',
    '2:standard',
    '3:standard',
    '4:biozone',
    '5:scrapyard',
    '6:biozone',
    '7:standard',
    '8:biozone',
    '9:scrapyard',
    '10:biozone',
    '11:standard',
    '12:biozone',
    '13:scrapyard',
  ]);
  // Scrapyard: girder walls, own installations, opponents and boss
  expect(r[4].slice(2)).toEqual([true, 'girder', 'scrapyard', 'scrapyard', 'dockcrane']);
  expect(r[3].slice(2)).toEqual([true, 'rock', 'bio', 'bio', 'island']);
});

test('Scrapyard has half as many asteroids as a standard level of the same tier', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { L } = window.__fe;
    const standard = L.levelPlan(5).asteroidsCadence.map(([, t]) => t / 2);
    // Same formula as a standard level: max(40, 120 - tier * 10) for tier 4
    return { cadence: standard, first: Math.max(40, 120 - 4 * 10) };
  });
  expect(r.cadence[0]).toBe(r.first);
});

test('Girder sections: straight steps, girder marker on every point, corridor rules at width 400 and 600', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { Rock, arrays, config, Display } = window.__fe;
    const error = [];
    const widthBeforehand = config.playfieldWidth;
    let jumps = 0;
    for (const width of [400, 600]) {
      config.playfieldWidth = width;
      Rock.reset();
      for (let round = 0; round < 80; round++) {
        Rock.createSupply(true, Rock.GIRDER_SECTIONS);
        for (const s of arrays.rock) s.y += Rock.SEGMENT_HEIGHT;
      }
      for (const s of arrays.rock) {
        const p = s.top;
        if (!p.girder) error.push(`${width}: Punkt ohne girder`);
        const corridor = width - p.l - p.r;
        if (corridor < Rock.minimumCorridor(p) - 0.001) error.push(`${width}: Gang ${corridor}`);
        if (p.ib > 0) {
          const gap = Math.min(p.inner - p.ib / 2 - p.l, width - p.r - (p.inner + p.ib / 2));
          if (gap < Rock.MIN_PASSAGE) error.push(`${width}: Spalt ${gap}`);
        }
        // No jitter: every change of the wall width is a step, not noise
        const dl = Math.abs(s.top.l - s.bottom.l);
        if (dl > 0 && dl < 5) error.push(`${width}: Rauschen ${dl}`);
        if (dl >= 5) jumps++;
      }
      arrays.rock.forEach(Display.remove);
      arrays.rock.length = 0;
    }
    config.playfieldWidth = widthBeforehand;
    return { error, jumps, names: Object.keys(Rock.GIRDER_SECTIONS) };
  });
  expect(r.error).toEqual([]);
  expect(r.jumps).toBeGreaterThan(0);
  expect(r.names).toEqual(expect.arrayContaining(['dock', 'steps', 'strut', 'pylon']));
});

test('Cross strut keeps a passage of exactly NARROW_CORRIDOR at a random place', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { Rock, config } = window.__fe;
    const b = config.playfieldWidth;
    const result = [];
    for (const random of [0.1, 0.9]) {
      const orig = Math.random;
      Math.random = () => random;
      try {
        const struts = Rock.GIRDER_SECTIONS.strut().filter(p => p.strut);
        result.push({ n: struts.length, corridor: b - struts[0].l - struts[0].r, l: Math.round(struts[0].l) });
      } finally {
        Math.random = orig;
      }
    }
    return { result, narrow: Rock.NARROW_CORRIDOR };
  });
  for (const e of r.result) {
    expect(e.n).toBe(2);
    expect(e.corridor).toBeCloseTo(r.narrow, 5);
  }
  expect(r.result[0].l).not.toBe(r.result[1].l);
});

test('Level 5 builds girder walls, the theme class and no bio growths; the runout keeps the girder look', async ({
  page,
}) => {
  const r = await page.evaluate(() => {
    const { state, arrays, Loop, L, Growths } = window.__fe;
    state.level = 5;
    state.frameCounter = 1;
    let growths = 0;
    for (let i = 0; i < 900; i++) {
      Loop.simulationStep();
      growths += arrays.enemies.filter(Growths.isGrowth).length;
    }
    const girder = arrays.rock.length > 0 && arrays.rock.every(s => s.top.girder);
    const theme = [...document.getElementById('spielfeld').classList].filter(k => k.startsWith('thema-'));
    const before = new Set(arrays.rock.map(s => s.id));
    state.frameCounter = L.LEVEL_DURATION - L.ROCK_RUNOUT + 1;
    for (let i = 0; i < 60; i++) Loop.simulationStep();
    const runout = arrays.rock.filter(s => !before.has(s.id));
    return { girder, theme, growths, runout: runout.length, runoutGirder: runout.every(s => s.top.girder) };
  });
  expect(r).toMatchObject({ girder: true, theme: ['thema-scrapyard'], growths: 0, runoutGirder: true });
  expect(r.runout).toBeGreaterThan(0);
});

test('Online: girder marker travels as fifth number 2, bone stays 1; the client rebuilds both', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { arrays, state, Display } = window.__fe;
    const Network = await import('./js/network.js');
    const p = { l: 50, r: 70, inner: 200, ib: 0 };
    arrays.rock.push(
      Display.create({ id: 'fe_g', x: 0, y: 200, top: { ...p, girder: true }, bottom: { ...p, girder: true } }, 'rock'),
    );
    arrays.rock.push(Display.create({ id: 'fe_b', x: 0, y: 160, top: { ...p, bone: true }, bottom: { ...p } }, 'rock'));
    const snap = JSON.parse(JSON.stringify(Network.serializeGameState()));
    arrays.rock.forEach(Display.remove);
    arrays.rock.length = 0;
    const network = state.network;
    state.network = { isOnline: true, isHost: false, connected: true };
    Network.applyGameStateSnapshot(snap);
    state.network = network;
    return {
      sent: snap.rock.map(s => s.p),
      client: arrays.rock.map(s => [!!s.top.girder, !!s.bottom.girder, !!s.top.bone, !!s.bottom.bone]),
    };
  });
  expect(r.sent).toEqual(['50 70 200 0 2,50 70 200 0 2', '50 70 200 0 1,50 70 200 0']);
  expect(r.client).toEqual([
    [true, true, false, false],
    [false, false, true, false],
  ]);
});

test('Online: the cross strut marker reaches the client together with girder', async ({ page }) => {
  const r = await page.evaluate(() => {
    const { Rock } = window.__fe;
    const p = { l: 150, r: 150, inner: 200, ib: 0, girder: true, strut: true };
    const text = Rock.profileAsText({ top: p, bottom: { ...p, strut: false } });
    const back = Rock.profileFromText(text);
    return { text, top: [back.top.girder, back.top.strut], bottom: [back.bottom.girder, !!back.bottom.strut] };
  });
  expect(r.text).toBe('150 150 200 0 6,150 150 200 0 2');
  expect(r.top).toEqual([true, true]);
  expect(r.bottom).toEqual([true, false]);
});
