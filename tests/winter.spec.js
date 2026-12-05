// Winter look: snowfall over the playfield and frost on the panels, December to February or by
// the switch in the controls dialog (AUTO / AN / AUS, stored in the browser)
const { test, expect } = require('@playwright/test');
const { setGameState } = require('./helpers');

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"success":false}' }),
  );
  await setGameState(page, { winterOff: false });
});

async function openAt(page, isoDate) {
  await page.clock.install({ time: new Date(isoDate).getTime() });
  await page.goto('/');
  await page.waitForFunction(() => window.__game && window.__game.state);
}

const looksWintry = page =>
  page.evaluate(() => ({
    body: document.body.classList.contains('winter'),
    snow: getComputedStyle(document.getElementById('schnee')).display !== 'none',
  }));

test('winter season: 1 December to the end of February', async ({ page }) => {
  await openAt(page, '2026-07-01T12:00:00');
  const r = await page.evaluate(async () => {
    const { isWinterSeason } = await import('./js/winter.js');
    const days = ['2026-11-30', '2026-12-01', '2027-01-15', '2028-02-29', '2027-03-01', '2026-07-01'];
    return days.map(d => isWinterSeason(new Date(d + 'T12:00:00')));
  });
  expect(r).toEqual([false, true, true, true, false, false]);
});

test('AUTO shows snow and frost in December, not in July', async ({ page }) => {
  await openAt(page, '2026-07-01T12:00:00');
  expect(await looksWintry(page)).toEqual({ body: false, snow: false });
  await openAt(page, '2026-12-05T12:00:00');
  expect(await looksWintry(page)).toEqual({ body: true, snow: true });
});

test('switch: AUTO -> AN -> AUS -> AUTO, takes effect at once and is remembered', async ({ page }) => {
  await openAt(page, '2026-07-01T12:00:00');
  await page.click('#btn-open-steuerung');
  const sw = page.locator('#btn-winter');
  const stored = () => page.evaluate(() => localStorage.getItem('starshooter_winter'));
  await expect(sw).toHaveText('WINTER-LOOK: AUTO');
  await sw.click();
  await expect(sw).toHaveText('WINTER-LOOK: AN');
  expect(await stored()).toBe('on');
  expect(await looksWintry(page)).toEqual({ body: true, snow: true });

  await page.reload();
  await page.waitForFunction(() => window.__game && window.__game.state);
  expect(await looksWintry(page)).toEqual({ body: true, snow: true });

  await page.click('#btn-open-steuerung');
  await sw.click();
  await expect(sw).toHaveText('WINTER-LOOK: AUS');
  expect(await stored()).toBe('off');
  expect(await looksWintry(page)).toEqual({ body: false, snow: false });
  await sw.click();
  await expect(sw).toHaveText('WINTER-LOOK: AUTO');
  expect(await stored()).toBeNull();
});

test('AUS hides the winter look in December', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('starshooter_winter', 'off'));
  await openAt(page, '2026-12-24T12:00:00');
  expect(await looksWintry(page)).toEqual({ body: false, snow: false });
});

// Snow falls over the start menu, pause and game over on purpose (as in the reference video);
// only the dialogs (what's new, controls) cover it, so their text stays readable
test('the snow layer lets clicks through, covers the menus and lies below the dialogs', async ({ page }) => {
  await openAt(page, '2026-12-05T12:00:00');
  const r = await page.evaluate(() => {
    const z = id => Number(getComputedStyle(document.getElementById(id)).zIndex);
    return {
      events: getComputedStyle(document.getElementById('schnee')).pointerEvents,
      snow: z('schnee'),
      covers: ['start-screen', 'pause-overlay', 'game-over-screen'].map(z),
      dialogs: ['whats-new-overlay', 'steuerung-overlay'].map(z),
    };
  });
  expect(r.events).toBe('none');
  for (const z of r.covers) expect(r.snow).toBeGreaterThan(z);
  for (const z of r.dialogs) expect(r.snow).toBeLessThan(z);
});

test('an unknown stored value counts as AUTO', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('starshooter_winter', 'garbage'));
  await openAt(page, '2026-12-05T12:00:00');
  await expect(page.locator('#btn-winter')).toHaveText('WINTER-LOOK: AUTO');
  expect(await looksWintry(page)).toEqual({ body: true, snow: true });
});

test('flakes move by transform (no repaint per frame) and rest with reduced motion', async ({ page }) => {
  await openAt(page, '2026-12-05T12:00:00');
  const keyframeProps = () =>
    page.evaluate(() => {
      const props = new Set();
      for (const el of document.querySelectorAll('#schnee .flocken'))
        for (const a of el.getAnimations())
          for (const k of /** @type {KeyframeEffect} */ (a.effect).getKeyframes())
            for (const p of Object.keys(k))
              if (!['offset', 'computedOffset', 'easing', 'composite'].includes(p)) props.add(p);
      return [...props];
    });
  expect(await keyframeProps()).toEqual(['transform']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await keyframeProps()).toEqual([]);
});

test('during play the flakes are dimmed, in the menu they are not', async ({ page }) => {
  await openAt(page, '2026-12-05T12:00:00');
  const opacity = () => page.evaluate(() => getComputedStyle(document.querySelector('#schnee .flocken')).opacity);
  expect(await opacity()).toBe('1');
  await page.evaluate(async () => {
    const { state } = await import('./js/state.js');
    const { simulationStep } = await import('./js/loop.js');
    state.godMode = true;
    state.gameRunning = true;
    simulationStep();
  });
  expect(await opacity()).toBe('0.5');
});

test('the winter look survives restartGame', async ({ page }) => {
  await openAt(page, '2026-12-05T12:00:00');
  const r = await page.evaluate(async () => {
    const { state } = await import('./js/state.js');
    const { simulationStep } = await import('./js/loop.js');
    const Utils = await import('./js/utils.js');
    state.godMode = true;
    state.gameRunning = true;
    simulationStep();
    Utils.restartGame();
    simulationStep();
    return document.body.classList.contains('winter');
  });
  expect(r).toBe(true);
  expect(await looksWintry(page)).toEqual({ body: true, snow: true });
});
