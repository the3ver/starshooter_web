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

test('Turret visor glows on open and turretShot laser uses geschuetz-schuss class', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays } = await import('./js/state.js');
    const turret = { id: 't1', x: 60, y: 120, size: 30, pattern: 'turret', rot: -45, open: false };
    Display.create(turret, 'enemy');
    arrays.enemies.push(turret);
    const visor = turret.el.querySelector('.geschuetz-visier');
    visor.style.transition = 'none';
    Display.drawWorld();
    const idleFill = getComputedStyle(visor).fill;

    turret.open = true;
    Display.drawWorld();
    const aimFill = getComputedStyle(visor).fill;
    const transform = turret.el.style.transform;

    const bolt = { id: 'tl1', x: 80, y: 150, vx: 0, vy: 5, turretShot: true };
    Display.create(bolt, 'enemyLaser');
    const boltClasses = [...bolt.el.classList];

    Display.remove(turret);
    Display.remove(bolt);
    arrays.enemies.length = 0;
    return { idleFill, aimFill, transform, boltClasses };
  });

  expect(r.idleFill).not.toBe(r.aimFill);
  expect(r.aimFill).toBe('rgb(255, 224, 102)');
  expect(r.transform).toBe('rotate(-45deg)');
  expect(r.boltClasses).toContain('geschuetz-schuss');
  expect(r.boltClasses).not.toContain('feind-laser');
});

test('Laser gate draws warning and active beam from left emitter to partner and clears when partner dies', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays } = await import('./js/state.js');
    const left = { id: 'gl1', x: 40, y: 160, size: 26, pattern: 'gate', rot: -90, gateId: 'g1', gate: 0 };
    const right = { id: 'gr1', x: 320, y: 160, size: 26, pattern: 'gate', rot: 90, gateId: 'g1', gate: 0 };
    Display.create(left, 'enemy');
    Display.create(right, 'enemy');
    arrays.enemies.push(left, right);
    Display.drawWorld();

    const beamL = left.el.querySelector('.zaun-strahl');
    const beamR = right.el.querySelector('.zaun-strahl');
    const off = {
      heightL: beamL.style.height,
      displayL: getComputedStyle(beamL).display,
      warn: left.el.classList.contains('zaun-warnung'),
      on: left.el.classList.contains('zaun-an'),
    };

    left.gate = 1;
    right.gate = 1;
    Display.drawWorld();
    const warn = {
      heightL: beamL.style.height,
      heightR: beamR.style.height,
      displayL: getComputedStyle(beamL).display,
      warnL: left.el.classList.contains('zaun-warnung'),
      warnR: right.el.classList.contains('zaun-warnung'),
    };

    left.gate = 2;
    right.gate = 2;
    Display.drawWorld();
    const active = {
      heightL: beamL.style.height,
      onL: left.el.classList.contains('zaun-an'),
      warnL: left.el.classList.contains('zaun-warnung'),
    };

    // Removing the partner must immediately collapse the beam
    arrays.enemies.splice(arrays.enemies.indexOf(right), 1);
    Display.remove(right);
    Display.drawWorld();
    const partnerGoneHeight = beamL.style.height;

    Display.remove(left);
    arrays.enemies.length = 0;
    return { off, warn, active, partnerGoneHeight };
  });

  expect(r.off).toEqual({ heightL: '0px', displayL: 'none', warn: false, on: false });
  expect(r.warn).toEqual({ heightL: '280px', heightR: '0px', displayL: 'block', warnL: true, warnR: true });
  expect(r.active).toEqual({ heightL: '280px', onL: true, warnL: false });
  expect(r.partnerGoneHeight).toBe('0px');
});

test('Magnet toggles field lines visibility via offen class', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays } = await import('./js/state.js');
    const mag = { id: 'm1', x: 50, y: 200, size: 32, pattern: 'magnet', rot: -90, open: false };
    Display.create(mag, 'enemy');
    arrays.enemies.push(mag);
    const field = mag.el.querySelector('.magnet-feld');
    field.style.transition = 'none';
    field.style.animation = 'none';
    Display.drawWorld();
    const offOpacity = Number(getComputedStyle(field).opacity);

    mag.open = true;
    Display.drawWorld();
    const onOpacity = Number(getComputedStyle(field).opacity);

    Display.remove(mag);
    arrays.enemies.length = 0;
    return { offOpacity, onOpacity };
  });

  expect(r.offOpacity).toBe(0);
  expect(r.onOpacity).toBeGreaterThan(0.5);
});

test('Scrapyard installation audio functions record their sound events', async ({ page }) => {
  const recorded = await page.evaluate(async () => {
    const Audio = await import('./js/audio.js');
    Audio.clearAudioHistory();
    Audio.playTurretCharge();
    Audio.playGateWarn();
    Audio.playGateOn();
    Audio.playMagnetHum();
    return Audio.audioHistory.map(e => e.name);
  });
  expect(recorded).toEqual(['turretCharge', 'gateWarn', 'gateOn', 'magnetHum']);
});

test('Bot prioritizes magnets, counter-steers magnetic pull, and dodges laser gate beams', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Bot = await import('./js/bot.js');
    const { state, arrays } = await import('./js/state.js');
    arrays.enemies.length = 0;
    arrays.bosses.length = 0;
    arrays.asteroids.length = 0;

    const p2 = state.p2;
    p2.x = 185;
    p2.y = 400;

    // Closer normal enemy vs slightly farther magnet: magnet must win priority
    const normal = { id: 'e_norm', x: 185, y: 250, size: 30, pattern: 'normal' };
    const magnet = { id: 'e_mag', x: 185, y: 160, size: 32, pattern: 'magnet' };
    arrays.enemies.push(normal, magnet);
    const target = Bot.findBestTarget(p2, { aimCorridor: 30 });
    arrays.enemies.length = 0;

    const steerRightPull = Bot.steerFromMagnet(1.2);
    const steerLeftPull = Bot.steerFromMagnet(-1.2);
    const steerNone = Bot.steerFromMagnet(0);

    const dodgeAbove = Bot.dodgeGateBeams(p2, [{ y: 385, left: 60, right: 340, warn: false }]);
    const dodgeOutside = Bot.dodgeGateBeams(p2, [{ y: 385, left: 260, right: 360, warn: false }]);

    // Integrated updateBot() check against live Installations.magnetPullAt() and activeBeams()
    state.gameRunning = true;
    state.gameMode = 'coop';
    state.p2IsBot = true;
    state.p2BotDifficulty = 'hard';
    p2.selectedShipModel = 'viper';
    p2.x = 200;
    p2.y = 400;
    const pullingMagnet = { id: 'm_live', x: 350, y: 390, size: 32, pattern: 'magnet', open: true };
    const gateL = { id: 'gl_live', x: 40, y: 365, size: 26, pattern: 'gate', side: 'l', gateId: 'g_live', gate: 2 };
    const gateR = { id: 'gr_live', x: 340, y: 365, size: 26, pattern: 'gate', side: 'r', gateId: 'g_live', gate: 2 };
    arrays.enemies.push(pullingMagnet, gateL, gateR);
    const startX = p2.x;
    const startY = p2.y;
    Bot.updateBot();
    const dxLive = p2.x - startX;
    const dyLive = p2.y - startY;
    arrays.enemies.length = 0;

    return {
      targetId: target?.enemy?.id,
      steerRightPull,
      steerLeftPull,
      steerNone,
      dodgeAbove,
      dodgeOutside,
      dxLive,
      dyLive,
    };
  });

  expect(r.targetId).toBe('e_mag');
  expect(r.steerRightPull).toBeLessThan(0);
  expect(r.steerLeftPull).toBeGreaterThan(0);
  expect(r.steerNone).toBe(0);
  expect(r.dodgeAbove).toBeGreaterThan(0);
  expect(r.dodgeOutside).toBe(0);
  expect(r.dxLive).toBeLessThan(0);
  expect(r.dyLive).toBeGreaterThan(0);
});

test('Drone toggles dive glow on open without filters; tug and container draw industrial SVGs', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays } = await import('./js/state.js');
    const drone = { id: 'dr1', x: 120, y: 120, size: 18, pattern: 'drone', rot: 0, open: false };
    Display.create(drone, 'enemy');
    arrays.enemies.push(drone);
    const core = drone.el.querySelector('.drohne-kern');
    const glow = drone.el.querySelector('.drohne-glut');
    core.style.transition = 'none';
    Display.drawWorld();
    const formation = {
      glowOpacity: Number(getComputedStyle(glow).opacity),
      coreFill: getComputedStyle(core).fill,
      filter: getComputedStyle(drone.el).filter,
      boxShadow: getComputedStyle(drone.el).boxShadow,
    };

    drone.open = true;
    Display.drawWorld();
    const dive = {
      glowOpacity: Number(getComputedStyle(glow).opacity),
      coreFill: getComputedStyle(core).fill,
    };

    const tug = { id: 'tg1', x: 160, y: 180, size: 34, pattern: 'tug', rot: -90 };
    Display.create(tug, 'enemy');
    const tugInfo = {
      hasCoupling: !!tug.el.querySelector('.schlepper-kupplung'),
      transform: tug.el.style.transform,
    };

    const container = {
      id: 'ct1',
      x: 110,
      y: 175,
      size: 44,
      container: true,
      isIndestructible: true,
      rot: 0,
      vRot: 0,
    };
    Display.create(container, 'asteroid');
    const containerInfo = {
      hasClass: container.el.classList.contains('schrott-container'),
      clipPath: container.el.style.clipPath,
      hasSvg: !!container.el.querySelector('svg'),
      hasRockTexture: !!container.el.querySelector('.asteroid-textur'),
      hasCrack: !!container.el.querySelector('.riss-layer'),
    };

    Display.remove(drone);
    Display.remove(tug);
    Display.remove(container);
    arrays.enemies.length = 0;
    return { formation, dive, tugInfo, containerInfo };
  });

  expect(r.formation.glowOpacity).toBe(0);
  expect(r.formation.filter).toBe('none');
  expect(r.formation.boxShadow).toBe('none');
  expect(r.dive.glowOpacity).toBe(1);
  expect(r.dive.coreFill).toBe('rgb(255, 59, 31)');
  expect(r.tugInfo).toEqual({ hasCoupling: true, transform: 'rotate(-90deg)' });
  expect(r.containerInfo).toEqual({
    hasClass: true,
    clipPath: '',
    hasSvg: true,
    hasRockTexture: false,
    hasCrack: false,
  });
});

test('Scrapyard M3 audio functions record droneDive and tugHorn events', async ({ page }) => {
  const recorded = await page.evaluate(async () => {
    const Audio = await import('./js/audio.js');
    Audio.clearAudioHistory();
    Audio.playDroneDive();
    Audio.playTugHorn();
    return Audio.audioHistory.map(e => e.name);
  });
  expect(recorded).toEqual(['droneDive', 'tugHorn']);
});

test('Bot bombs drone swarm, dodges diving drones and scrap containers, and ignores containers as Gleve targets', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const Bot = await import('./js/bot.js');
    const { state, arrays } = await import('./js/state.js');
    state.gameRunning = true;
    state.gameMode = 'coop';
    state.p2IsBot = true;
    state.p2BotDifficulty = 'hard';
    const p2 = state.p2;
    p2.selectedShipModel = 'viper';
    p2.bombCooldown = 0;
    p2.x = 185;
    p2.y = 420;
    arrays.enemies.length = 0;
    arrays.asteroids.length = 0;
    arrays.bosses.length = 0;
    arrays.rock.length = 0;

    // 1. Swarm of 5 drones -> bot fires bomb
    for (let i = 0; i < 5; i++) {
      arrays.enemies.push({ id: `sw_${i}`, x: 140 + i * 24, y: 200, size: 18, pattern: 'drone', open: false });
    }
    Bot.updateBot();
    const bombedSwarm = p2.botFireBomb;
    arrays.enemies.length = 0;

    // 2. Diving drone approaching from slightly above-left -> bot dodges right
    p2.x = 185;
    p2.y = 420;
    arrays.enemies.push({ id: 'dive1', x: 165, y: 315, size: 18, pattern: 'drone', open: true, dive: true });
    const beforeDiveX = p2.x;
    Bot.updateBot();
    const diveDodgeDx = p2.x - beforeDiveX;
    arrays.enemies.length = 0;

    // 3. Scrap container close above-right -> bot dodges left, and Gleve tier 5 does not target it
    p2.selectedShipModel = 'gleve';
    p2.missileTier = 5;
    p2.x = 185;
    p2.y = 420;
    const container = { id: 'ct_bot', x: 205, y: 370, size: 44, container: true, isIndestructible: true, speed: 1 };
    arrays.asteroids.push(container);
    const gleveTarget = Bot.findBestTarget(p2, { aimCorridor: 15 });
    const beforeContX = p2.x;
    Bot.updateBot();
    const containerDodgeDx = p2.x - beforeContX;
    arrays.asteroids.length = 0;

    return { bombedSwarm, diveDodgeDx, gleveTarget, containerDodgeDx };
  });

  expect(r.bombedSwarm).toBe(true);
  expect(r.diveDodgeDx).toBeGreaterThan(0);
  expect(r.gleveTarget).toBeNull();
  expect(r.containerDodgeDx).toBeLessThan(0);
});

test('Dock crane core opens shutters on open, renders gantry portal, and draws telegraph/sweep welding beam', async ({
  page,
}) => {
  const r = await page.evaluate(async () => {
    const Display = await import('./js/display.js');
    const { arrays, config } = await import('./js/state.js');
    const core = {
      id: 'dc_core',
      x: 164,
      y: 30,
      size: 72,
      bossType: 'craneCore',
      bossId: 'dockcrane',
      glowColor: '#e0a030',
      open: false,
      weld: 0,
      weldX: 0,
      weldDir: 1,
    };
    const arm = {
      id: 'dc_arm_r',
      x: 290,
      y: 40,
      size: 56,
      bossType: 'craneArm',
      bossId: 'dockcrane',
      glowColor: '#e0a030',
      weld: 0,
    };
    Display.create(core, 'boss');
    Display.create(arm, 'boss');
    arrays.bosses.push(core, arm);
    const coreDot = core.el.querySelector('.kran-kern');
    const laser = core.el.querySelector('.kran-laser');
    coreDot.style.transition = 'none';
    Display.drawWorld();

    const closed = {
      hasPortal: !!core.el.querySelector('.kran-portal'),
      hasCraneClass: core.el.classList.contains('boss-kran'),
      filter: getComputedStyle(core.el).filter,
      coreFill: getComputedStyle(coreDot).fill,
      laserDisplay: getComputedStyle(laser).display,
      armFlipped: arm.el.innerHTML.includes('scale(-1 1)'),
    };

    core.open = true;
    core.weld = 1;
    core.weldX = 80;
    core.weldDir = 1;
    Display.drawWorld();
    const telegraph = {
      openClass: core.el.classList.contains('offen'),
      coreFill: getComputedStyle(coreDot).fill,
      telegraphClass: core.el.classList.contains('kran-telegraph'),
      dirRight: core.el.classList.contains('kran-richtung-rechts'),
      laserLeft: laser.style.left,
      laserTop: laser.style.top,
      laserHeight: laser.style.height,
      laserWidth: getComputedStyle(laser).width,
    };

    core.weld = 2;
    core.weldX = 220;
    Display.drawWorld();
    const sweep = {
      sweepClass: core.el.classList.contains('kran-schweiss'),
      telegraphClass: core.el.classList.contains('kran-telegraph'),
      laserLeft: laser.style.left,
      laserWidth: getComputedStyle(laser).width,
      expectedHeight: config.playfieldHeight - (core.y + core.size) + 'px',
    };

    Display.remove(core);
    Display.remove(arm);
    arrays.bosses.length = 0;
    return { closed, telegraph, sweep };
  });

  expect(r.closed.hasPortal).toBe(true);
  expect(r.closed.hasCraneClass).toBe(true);
  expect(r.closed.filter).toBe('none');
  expect(r.closed.laserDisplay).toBe('none');
  expect(r.closed.armFlipped).toBe(true);
  expect(r.telegraph.openClass).toBe(true);
  expect(r.telegraph.coreFill).toBe('rgb(255, 242, 166)');
  expect(r.telegraph.telegraphClass).toBe(true);
  expect(r.telegraph.dirRight).toBe(true);
  expect(r.telegraph.laserLeft).toBe('-84px');
  expect(r.telegraph.laserTop).toBe('72px');
  expect(r.telegraph.laserHeight).toBe(r.sweep.expectedHeight);
  expect(r.telegraph.laserWidth).toBe('3px');
  expect(r.sweep.sweepClass).toBe(true);
  expect(r.sweep.telegraphClass).toBe(false);
  expect(r.sweep.laserLeft).toBe('56px');
  expect(r.sweep.laserWidth).toBe('14px');
});

test('Dock crane audio functions record bayOpen, weldCharge, weldBeam, and scrapThrow', async ({ page }) => {
  const recorded = await page.evaluate(async () => {
    const Audio = await import('./js/audio.js');
    Audio.clearAudioHistory();
    Audio.playBayOpen();
    Audio.playWeldCharge();
    Audio.playWeldBeam();
    Audio.playScrapThrow();
    return Audio.audioHistory.map(e => e.name);
  });
  expect(recorded).toEqual(['bayOpen', 'weldCharge', 'weldBeam', 'scrapThrow']);
});

test('Bot ignores closed crane core, targets open core, and dodges behind sweeping welding beam', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Bot = await import('./js/bot.js');
    const { state, arrays } = await import('./js/state.js');
    arrays.bosses.length = 0;
    arrays.enemies.length = 0;
    arrays.asteroids.length = 0;

    const p2 = state.p2;
    p2.x = 185;
    p2.y = 420;

    const core = {
      id: 'dc_bot',
      x: 164,
      y: 30,
      size: 72,
      hp: 200,
      bossType: 'craneCore',
      isIndestructible: true,
      open: false,
    };
    arrays.bosses.push(core);
    const closedTarget = Bot.findBestTarget(p2, { aimCorridor: 30 });

    core.isIndestructible = false;
    core.open = true;
    const openTarget = Bot.findBestTarget(p2, { aimCorridor: 30 });
    arrays.bosses.length = 0;

    // Beam sweeping right (+1) approaching bot from the left -> bot dodges left (behind the beam)
    const dodgeBehindRightSweep = Bot.dodgeWeldBeam(p2, { x: 150, warn: false, dir: 1 });
    // Beam sweeping left (-1) approaching bot from the right -> bot dodges right (behind the beam)
    const dodgeBehindLeftSweep = Bot.dodgeWeldBeam(p2, { x: 250, warn: false, dir: -1 });
    // Beam already far behind bot -> no dodge needed
    const safeBehind = Bot.dodgeWeldBeam(p2, { x: 40, warn: false, dir: -1 });

    // Integrated updateBot() check against live DockCrane.weldBeam()
    state.gameRunning = true;
    state.gameMode = 'coop';
    state.p2IsBot = true;
    state.p2BotDifficulty = 'hard';
    p2.selectedShipModel = 'viper';
    p2.x = 185;
    p2.y = 420;
    arrays.bosses.push({
      id: 'dc_live',
      x: 164,
      y: 30,
      size: 72,
      hp: 100,
      bossId: 'dockcrane',
      bossType: 'craneCore',
      isIndestructible: false,
      open: true,
      weld: 2,
      weldX: 170,
      weldDir: 1,
    });
    const beforeX = p2.x;
    Bot.updateBot();
    const liveWeldDx = p2.x - beforeX;
    arrays.bosses.length = 0;

    return {
      closedTarget,
      openTarget: openTarget?.isBoss,
      dodgeBehindRightSweep,
      dodgeBehindLeftSweep,
      safeBehind,
      liveWeldDx,
    };
  });

  expect(r.closedTarget).toBeNull();
  expect(r.openTarget).toBe(true);
  expect(r.dodgeBehindRightSweep).toBeLessThan(0);
  expect(r.dodgeBehindLeftSweep).toBeGreaterThan(0);
  expect(r.safeBehind).toBe(0);
  expect(r.liveWeldDx).toBeLessThan(0);
});

// Counter-check 2026-12-03: with bot.js before the fix (461b4d1) the damage was 120, the test red
test('Spectre bot deals substantial damage to the dock crane in live simulation', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const Loop = await import('./js/loop.js');
    const Utils = await import('./js/utils.js');
    const DockCrane = await import('./js/dockcrane.js');
    const Sniper = await import('./js/sniper.js');
    const Bot = await import('./js/bot.js');
    const { state, arrays } = await import('./js/state.js');

    let seed = 42;
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    Utils.setGameMode('coop');
    Utils.restartGame();
    Utils.applyPlayfieldWidth('coop');
    state.gameRunning = true;
    state.godMode = true;
    state.level = 5;
    state.frameCounter = 1;
    state.p2IsBot = true;
    state.p2BotDifficulty = 'hard';
    const p2 = state.p2;
    p2.selectedShipModel = 'sniper';
    p2.laserTier = 1;
    p2.energy = 50;
    p2.maxEnergy = 50;
    p2.x = 285;
    p2.y = 350;
    Sniper.reset(p2);
    Bot.resetBot();

    DockCrane.create();
    const initialHp = arrays.bosses.reduce((sum, b) => sum + b.hp, 0);
    for (let i = 0; i < 600; i++) {
      Loop.simulationStep();
    }
    const remainingHp = arrays.bosses.reduce((sum, b) => sum + Math.max(0, b.hp), 0);
    return { initialHp, remainingHp, damage: initialHp - remainingHp };
  });

  expect(r.initialHp).toBeGreaterThan(0);
  expect(r.damage).toBeGreaterThan(150);
});
