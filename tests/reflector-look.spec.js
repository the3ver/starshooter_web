// Prisma (pattern 'reflector') visuals, audio, and bot behavior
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
});

test('Reflector SVG renders shield arc and toggles offen and reflector-flash classes from model', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays } = await import('./js/state.js');
    const enemy = {
      id: 'reflector-test-1',
      x: 180,
      y: 140,
      size: 36,
      pattern: 'reflector',
      rot: 35,
      open: false,
      reflectFlash: 0,
    };
    Display.create(enemy, 'enemy');
    arrays.enemies.push(enemy);
    Display.drawWorld();
    const initial = {
      hasShield: !!enemy.el.querySelector('.reflector-shield'),
      hasOpen: enemy.el.classList.contains('offen'),
      hasFlash: enemy.el.classList.contains('reflector-flash'),
      transform: enemy.el.style.transform,
    };

    enemy.open = true;
    enemy.reflectFlash = 8;
    Display.drawWorld();
    const active = {
      hasOpen: enemy.el.classList.contains('offen'),
      hasFlash: enemy.el.classList.contains('reflector-flash'),
    };

    enemy.open = false;
    enemy.reflectFlash = 0;
    Display.drawWorld();
    const reset = {
      hasOpen: enemy.el.classList.contains('offen'),
      hasFlash: enemy.el.classList.contains('reflector-flash'),
    };

    Display.remove(enemy);
    arrays.enemies.length = 0;
    return { initial, active, reset };
  });

  expect(r.initial.hasShield).toBe(true);
  expect(r.initial.hasOpen).toBe(false);
  expect(r.initial.hasFlash).toBe(false);
  expect(r.initial.transform).toBe('rotate(35deg)');
  expect(r.active.hasOpen).toBe(true);
  expect(r.active.hasFlash).toBe(true);
  expect(r.reset.hasOpen).toBe(false);
  expect(r.reset.hasFlash).toBe(false);
});

test('Audio.playReflect records a reflect sound event', async ({ page }) => {
  const recorded = await page.evaluate(async () => {
    const Audio = await import('./js/audio.js');
    Audio.clearAudioHistory();
    Audio.playReflect();
    return Audio.audioHistory.map(e => e.name);
  });
  expect(recorded).toEqual(['reflect']);
});

test('Reflector shield cone boundary at 49 vs 51 degrees around +-50 degree arc', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Bot = await import('./js/bot.js');
    const enemy = { x: 100, y: 100, size: 36, pattern: 'reflector', rot: 0, open: false };
    const ex = enemy.x + 18;
    const ey = enemy.y + 18;
    const dist = 200;
    const at49 = Bot.isReflectorShieldBlocking(
      enemy,
      ex + Math.sin((49 * Math.PI) / 180) * dist,
      ey + Math.cos((49 * Math.PI) / 180) * dist,
    );
    const at51 = Bot.isReflectorShieldBlocking(
      enemy,
      ex + Math.sin((51 * Math.PI) / 180) * dist,
      ey + Math.cos((51 * Math.PI) / 180) * dist,
    );
    const whenOpen = Bot.isReflectorShieldBlocking({ ...enemy, open: true }, ex, ey + dist);
    return { at49, at51, whenOpen };
  });
  expect(r.at49).toBe(true);
  expect(r.at51).toBe(false);
  expect(r.whenOpen).toBe(false);
});

test('Bot holds laser against closed reflector shield, fires missiles, and fires laser when open or flanked', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const Bot = await import('./js/bot.js');
    const { state, arrays, config } = await import('./js/state.js');

    state.gameRunning = true;
    state.gameMode = 'coop';
    state.p2IsBot = true;
    state.p2BotDifficulty = 'hard';
    const p2 = state.p2;
    p2.selectedShipModel = 'viper';
    p2.x = 200;
    p2.y = 400;
    p2.missileCooldown = 0;

    const enemy = {
      id: 'reflector-bot-test',
      x: 200 + config.playerSize / 2 - 18,
      y: 150,
      size: 36,
      pattern: 'reflector',
      rot: 0,
      open: false,
      hp: 40,
      maxHp: 40,
    };
    arrays.enemies.push(enemy);

    Bot.updateBot();
    const closedFront = { laser: p2.botFireLaser, missile: p2.botFireMissile };

    enemy.open = true;
    Bot.updateBot();
    const openFront = { laser: p2.botFireLaser };

    enemy.open = false;
    enemy.rot = 90;
    Bot.updateBot();
    const closedFlank = { laser: p2.botFireLaser };

    arrays.enemies.length = 0;
    return { closedFront, openFront, closedFlank };
  });

  expect(r.closedFront.laser).toBe(false);
  expect(r.closedFront.missile).toBe(true);
  expect(r.openFront.laser).toBe(true);
  expect(r.closedFlank.laser).toBe(true);
});
