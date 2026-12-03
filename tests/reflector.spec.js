// Prisma (pattern 'reflector'): mirror shield in front, fan of three shots, then the shield opens.
// Everything runs inside one page.evaluate, so the real game loop cannot step in between.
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
});

// Empty playfield, player at the bottom center, a Prisma above it (center x 200, y 118 in the hold phase)
const SETUP = `
  const { state, arrays, config } = await import('./js/state.js');
  const Entities = await import('./js/entities.js');
  const Opponents = await import('./js/opponents.js');
  const Weapons = await import('./js/weapons.js');
  const Display = await import('./js/display.js');
  const Utils = await import('./js/utils.js');
  for (const k of ['enemies', 'asteroids', 'laserArray', 'enemyLaserArray', 'missileArray', 'bombArray']) {
    arrays[k].forEach(o => Display.remove(o));
    arrays[k].length = 0;
  }
  state.level = 3;
  state.x = 185;
  state.y = 500;
  state.invulnerableTimer = 0;
  state.godMode = false;
  state.autolaserActive = false;
  Entities.createReflector(182);
  const f = arrays.enemies[0];
  f.carriesPowerup = false;
  f.y = 100;
  f.stopY = 100;
  const shootLaser = (x, y) => {
    const l = Display.create(
      { id: Entities.newId('l'), color: '#00ffff', x, y, vx: 0, vy: 15, width: 4, height: 20, damage: 16, owner: 'p1' },
      'laser',
    );
    arrays.laserArray.push(l);
    return l;
  };
`;

async function run(page, body) {
  return page.evaluate(new Function(`return (async () => { ${SETUP} ${body} })()`));
}

test('createReflector: Prisma with 40 HP, size 36, own color, shield closed and pointing down', async ({ page }) => {
  const r = await run(
    page,
    `return { pattern: f.pattern, hp: f.hp, size: f.size, color: f.color, rot: f.rot, open: f.open, flash: f.reflectFlash };`,
  );
  expect(r).toEqual({ pattern: 'reflector', hp: 40, size: 36, color: '#7fdbff', rot: 0, open: false, flash: 0 });
});

test('Shield geometry: +-50 degrees around the facing direction, open or other patterns cover nothing', async ({
  page,
}) => {
  const r = await run(
    page,
    `
    const covers = (dx, dy) => Opponents.reflectorShieldCovers(f, dx, dy);
    const deg = a => [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
    const out = {
      below: covers(0, 1),
      above: covers(0, -1),
      inside: covers(...deg(49.5)),
      outside: covers(...deg(50.5)),
    };
    f.rot = 90; // shield points left
    out.leftAt90 = covers(-1, 0);
    out.belowAt90 = covers(0, 1);
    f.rot = 0;
    f.open = true;
    out.open = covers(0, 1);
    out.normalEnemy = Opponents.reflectorShieldCovers({ pattern: 'normal', rot: 0 }, 0, 1);
    return out;
  `,
  );
  expect(r).toEqual({
    below: true,
    above: false,
    inside: true,
    outside: false,
    leftAt90: true,
    belowAt90: false,
    open: false,
    normalEnemy: false,
  });
});

test('Laser on the closed shield: no damage, flies back and hits its shooter', async ({ page }) => {
  const r = await run(
    page,
    `
    const l = shootLaser(198, 140);
    Weapons.updateWeapons(false, false);
    const afterHit = { hp: f.hp, reflected: !!l.prismReflected, down: l.vy < 0, flash: f.reflectFlash, color: l.color };
    let steps = 0;
    while (arrays.laserArray.includes(l) && steps < 120) {
      Weapons.updateWeapons(false, false);
      steps++;
    }
    return { ...afterHit, hpLater: f.hp, gone: !arrays.laserArray.includes(l), playerHit: state.invulnerableTimer > 0 };
  `,
  );
  expect(r).toEqual({
    hp: 40,
    reflected: true,
    down: true,
    flash: 10,
    color: '#7fdbff',
    hpLater: 40,
    gone: true,
    playerHit: true,
  });
});

test('Laser hits when the shield is open or turned away', async ({ page }) => {
  const r = await run(
    page,
    `
    f.open = true;
    shootLaser(198, 140);
    Weapons.updateWeapons(false, false);
    const open = f.hp;
    f.hp = 40;
    f.open = false;
    f.rot = 180; // shield points up, the laser comes from below
    shootLaser(198, 140);
    Weapons.updateWeapons(false, false);
    return { open, turnedAway: f.hp };
  `,
  );
  expect(r).toEqual({ open: 24, turnedAway: 24 });
});

test('Hitscan beam on the closed shield: no damage, one reflected shot every 15 steps', async ({ page }) => {
  const r = await run(
    page,
    `
    state.laserTier = 5;
    const reflected = () => arrays.laserArray.filter(l => l.prismReflected).length;
    const counts = [];
    for (let i = 0; i < 31; i++) {
      Weapons.updateWeapons(true, false);
      arrays.laserArray.filter(l => !l.prismReflected).forEach(l => { Display.remove(l); arrays.laserArray.splice(arrays.laserArray.indexOf(l), 1); });
      if (i === 0 || i === 15 || i === 16 || i === 30) counts.push(reflected());
    }
    return { hp: f.hp, counts, beamEndsAtShield: state.hitscanBeam.length === state.y - (f.y + f.size) };
  `,
  );
  expect(r).toEqual({ hp: 40, counts: [1, 2, 2, 3], beamEndsAtShield: true });
});

test('Behavior: approach to stopY, turn to the player, fan of three, shield open for 30 steps, leaves after 15 s', async ({
  page,
}) => {
  const r = await run(
    page,
    `
    f.y = -36;
    f.stopY = 120;
    state.x = 300; // player to the right below: the shield turns counterclockwise (negative rot)
    let steps = 0;
    while (f.phase === 'approach' && steps < 200) { Opponents.updateEnemies(); steps++; }
    const arrived = { phase: f.phase, y: f.y, turned: f.rot < 0 };
    for (let i = 0; i < Opponents.REFLECTOR_FIRE_INTERVAL - 1; i++) Opponents.updateEnemies();
    const beforeFan = arrays.enemyLaserArray.length;
    Opponents.updateEnemies();
    const fan = { shots: arrays.enemyLaserArray.length - beforeFan, open: f.open };
    for (let i = 0; i < Opponents.REFLECTOR_OPEN_TIME - 1; i++) Opponents.updateEnemies();
    const stillOpen = f.open;
    Opponents.updateEnemies();
    const closed = !f.open;
    steps = 0;
    while (arrays.enemies.includes(f) && steps < Opponents.REFLECTOR_HOLD_TIME + 200) { Opponents.updateEnemies(); steps++; }
    return { arrived, fan, stillOpen, closed, left: !arrays.enemies.includes(f), phase: f.phase };
  `,
  );
  expect(r).toEqual({
    arrived: { phase: 'hold', y: 120, turned: true },
    fan: { shots: 3, open: true },
    stillOpen: true,
    closed: true,
    left: true,
    phase: 'escape',
  });
});

test('Spawn from level 3, at most one Prisma; 300 points', async ({ page }) => {
  const r = await run(
    page,
    `
    arrays.enemies.forEach(o => Display.remove(o));
    arrays.enemies.length = 0;
    const orig = Math.random;
    Math.random = () => 0.05; // below the Prisma chance; the hacker check comes first
    Entities.createEnemy(10, -30, 'hacker', 0); // an active hacker blocks only its own spawn
    state.level = 2;
    Opponents.manageEnemySpawns();
    const level2 = arrays.enemies.filter(e => e.pattern === 'reflector').length;
    state.level = 3;
    Opponents.manageEnemySpawns();
    Opponents.manageEnemySpawns();
    Math.random = orig;
    const prisms = arrays.enemies.filter(e => e.pattern === 'reflector');
    prisms[0].carriesPowerup = false;
    const before = state.score;
    Utils.destroyTarget(prisms[0], 'p1');
    return { level2, level3: prisms.length, points: state.score - before };
  `,
  );
  expect(r).toEqual({ level2: 0, level3: 1, points: 300 });
});

test('Autolaser on the closed shield: no damage, a reflected shot instead', async ({ page }) => {
  const r = await run(
    page,
    `
    state.autolaserActive = true;
    state.autolaserTimer = 100;
    Weapons.updateWeapons(false, false);
    return { hp: f.hp, reflected: arrays.laserArray.filter(l => l.prismReflected).length };
  `,
  );
  expect(r).toEqual({ hp: 40, reflected: 1 });
});

test('Co-op: a P2 laser flies back at P2 and hits only P2', async ({ page }) => {
  const r = await run(
    page,
    `
    state.gameMode = 'coop';
    state.x = 40; // P1 far to the left, out of the way
    const p2 = state.p2;
    p2.isDead = false;
    p2.x = 185;
    p2.y = 500;
    p2.invulnerableTimer = 0;
    const l = shootLaser(198, 140);
    l.owner = 'p2';
    Weapons.updateWeapons(false, false);
    const reflected = !!l.prismReflected;
    let steps = 0;
    while (arrays.laserArray.includes(l) && steps < 120) {
      Weapons.updateWeapons(false, false);
      steps++;
    }
    return { reflected, p2Hit: p2.invulnerableTimer > 0, p1Hit: state.invulnerableTimer > 0, hp: f.hp };
  `,
  );
  expect(r).toEqual({ reflected: true, p2Hit: true, p1Hit: false, hp: 40 });
});

test('Online: the reflect sound of a P2 laser goes as an event to the client, not to the host speaker', async ({
  page,
}) => {
  const r = await run(
    page,
    `
    const Audio = await import('./js/audio.js');
    const Network = await import('./js/network.js');
    state.gameMode = 'online';
    state.network.lastSentEvent = null;
    Audio.clearAudioHistory();
    shootLaser(198, 140).owner = 'p2';
    Weapons.updateWeapons(false, false);
    const host = { event: state.network.lastSentEvent, sounds: Audio.audioHistory.map(e => e.name) };
    Audio.clearAudioHistory();
    Network.handleNetworkEvent({ type: 'reflect' });
    return { host, client: Audio.audioHistory.map(e => e.name) };
  `,
  );
  expect(r).toEqual({ host: { event: { type: 'reflect' }, sounds: [] }, client: ['reflect'] });
});
