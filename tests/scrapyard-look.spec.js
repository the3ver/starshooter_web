// Scrapyard (M1) visuals, theme CSS, and bot navigation on girder profiles
const { test, expect } = require('@playwright/test');
const { setGameState } = require('./helpers');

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
  await page.waitForFunction(() => window.__game && window.__game.state);
});

test('Scrapyard theme sets dark industrial background and drifting grid on #spielfeld', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const field = document.getElementById('spielfeld');
    field.style.transition = 'none';
    Display.setTheme('scrapyard');
    const active = {
      hasClass: field.classList.contains('thema-scrapyard'),
      background: getComputedStyle(field).backgroundColor,
      gridImage: getComputedStyle(field, '::before').backgroundImage.startsWith('url('),
      animationName: getComputedStyle(field, '::before').animationName,
    };
    Display.setTheme('standard');
    const reset = {
      hasClass: field.classList.contains('thema-scrapyard'),
    };
    return { active, reset };
  });

  expect(r.active.hasClass).toBe(true);
  expect(r.active.background).toBe('rgb(11, 17, 24)');
  expect(r.active.gridImage).toBe(true);
  expect(r.active.animationName).toBe('scrapyardDrift');
  expect(r.reset.hasClass).toBe(false);
});

test('Girder segments draw straight steel walls with rivets, hazard stripes, optional struts, and no filters', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays } = await import('./js/state.js');
    const profile = { l: 60, r: 60, inner: 200, ib: 44, girder: true };
    const plain = Display.create({ id: 'fe_g1', x: 0, y: 100, top: profile, bottom: profile }, 'rock');
    arrays.rock.push(plain);

    const strutProfile = { l: 120, r: 120, inner: 200, ib: 0, girder: true, strut: true };
    const strutSeg = Display.create({ id: 'fe_g2', x: 0, y: 140, top: strutProfile, bottom: strutProfile }, 'rock');
    arrays.rock.push(strutSeg);

    const steelWall = plain.el.querySelector('polygon.fels-traeger');
    const stripe = plain.el.querySelector('polygon.traeger-streifen');
    const edges = [...plain.el.querySelectorAll('polyline.fels-kante')];
    const edgePointCounts = edges.map(e => e.getAttribute('points').trim().split(/\s+/).length);
    const segStyle = getComputedStyle(plain.el);

    const result = {
      steelPattern: !!document.querySelector('#fels-defs pattern#fels-stahl'),
      warnPattern: !!document.querySelector('#fels-defs pattern#traeger-warn'),
      defsOnce: document.querySelectorAll('#fels-defs').length,
      steelFill: getComputedStyle(steelWall).fill.includes('fels-stahl'),
      stripeFill: getComputedStyle(stripe).fill.includes('traeger-warn'),
      wallCount: plain.el.querySelectorAll('polygon.fels-traeger').length,
      rockWallCount: plain.el.querySelectorAll('polygon.fels-wand').length,
      stripeCount: plain.el.querySelectorAll('polygon.traeger-streifen').length,
      edgePointCounts,
      wormholeCount: plain.el.querySelectorAll('.wurmloch, .fels-kugel').length,
      nodeCount: plain.el.querySelectorAll('.fels-knoten').length,
      plainStrutCount: plain.el.querySelectorAll('.traeger-strebe').length,
      strutBarCount: strutSeg.el.querySelectorAll('.traeger-strebe').length,
      filter: segStyle.filter,
      boxShadow: segStyle.boxShadow,
    };

    Display.remove(plain);
    Display.remove(strutSeg);
    arrays.rock.length = 0;
    return result;
  });

  expect(r.steelPattern).toBe(true);
  expect(r.warnPattern).toBe(true);
  expect(r.defsOnce).toBe(1);
  expect(r.steelFill).toBe(true);
  expect(r.stripeFill).toBe(true);
  expect(r.wallCount).toBe(3);
  expect(r.rockWallCount).toBe(0);
  expect(r.stripeCount).toBe(4);
  expect(r.edgePointCounts).toEqual([2, 2, 2, 2]);
  expect(r.wormholeCount).toBe(0);
  expect(r.nodeCount).toBe(0);
  expect(r.plainStrutCount).toBe(0);
  expect(r.strutBarCount).toBe(2);
  expect(r.filter).toBe('none');
  expect(r.boxShadow).toBe('none');
});

test('Girder position lights are deterministic by segment id and omitted on narrow walls', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const wide = { l: 70, r: 70, inner: 200, ib: 0, girder: true };
    const narrow = { l: 12, r: 12, inner: 200, ib: 0, girder: true };

    const a = Display.create({ id: 'fe_det', x: 0, y: 100, top: wide, bottom: wide }, 'rock');
    const b = Display.create({ id: 'fe_det', x: 0, y: 100, top: wide, bottom: wide }, 'rock');
    const sameHtml = a.el.innerHTML === b.el.innerHTML;
    Display.remove(a);
    Display.remove(b);

    let wideLights = 0;
    let narrowLights = 0;
    for (let i = 0; i < 20; i++) {
      const sWide = Display.create({ id: `fe_lw_${i}`, x: 0, y: 100, top: wide, bottom: wide }, 'rock');
      wideLights += sWide.el.querySelectorAll('.traeger-licht').length;
      Display.remove(sWide);

      const sNarrow = Display.create({ id: `fe_ln_${i}`, x: 0, y: 100, top: narrow, bottom: narrow }, 'rock');
      narrowLights += sNarrow.el.querySelectorAll('.traeger-licht').length;
      Display.remove(sNarrow);
    }
    return { sameHtml, wideLights, narrowLights };
  });

  expect(r.sameHtml).toBe(true);
  expect(r.wideLights).toBeGreaterThan(0);
  expect(r.narrowLights).toBe(0);
});

test('Bot dodges stepped girder walls and cross-struts without hitting the corridor boundary', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Bot = await import('./js/bot.js');
    const Rock = await import('./js/rock.js');
    const { state, arrays, config } = await import('./js/state.js');

    state.gameRunning = true;
    state.gameMode = 'coop';
    state.p2IsBot = true;
    state.p2BotDifficulty = 'hard';
    arrays.rock.length = 0;
    arrays.enemies.length = 0;
    arrays.asteroids.length = 0;
    arrays.powerups.length = 0;
    arrays.enemyLaserArray.length = 0;

    // Stepped girder tunnel narrowing into a cross-strut (corridor width 120 px >= NARROW_CORRIDOR 100)
    const wide = { l: 80, r: 80, inner: 200, ib: 0, girder: true };
    const strut = { l: 140, r: 140, inner: 200, ib: 0, girder: true, strut: true };
    for (let i = 0; i < 6; i++) {
      const y = 320 + i * 40;
      const p = i < 3 ? strut : wide;
      arrays.rock.push({ id: `fe_bot_${i}`, x: 0, y, top: p, bottom: p });
    }

    const p2 = state.p2;
    const g = config.playerSize;
    p2.selectedShipModel = 'viper';
    p2.y = 440;

    // Near the upcoming left strut wall (140 px): dodgeRock must steer right (+1)
    p2.x = 140 + Bot.ROCK_DISTANCE - 1;
    const steerRight = Bot.dodgeRock(p2);

    // Near the upcoming right strut wall (400 - 140 = 260 px): dodgeRock must steer left (-1)
    p2.x = config.playfieldWidth - 140 - g - Bot.ROCK_DISTANCE + 1;
    const steerLeft = Bot.dodgeRock(p2);

    // Run 20 bot steps starting close to the left wall; bot must stay inside the free corridor
    p2.x = 142;
    p2.y = 420;
    let minMarginLeft = Infinity;
    let minMarginRight = Infinity;
    for (let step = 0; step < 20; step++) {
      Bot.updateBot();
      const f = Rock.freeRange(p2.y, p2.x + g / 2);
      minMarginLeft = Math.min(minMarginLeft, p2.x - f.left);
      minMarginRight = Math.min(minMarginRight, f.right - (p2.x + g));
    }

    arrays.rock.length = 0;
    return { steerRight, steerLeft, minMarginLeft, minMarginRight };
  });

  expect(r.steerRight).toBe(1);
  expect(r.steerLeft).toBe(-1);
  expect(r.minMarginLeft).toBeGreaterThanOrEqual(0);
  expect(r.minMarginRight).toBeGreaterThanOrEqual(0);
});
