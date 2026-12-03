import { state, config, arrays, isCoopMode } from './state.js';
import * as Utils from './utils.js';
import * as Entities from './entities.js';
import * as Hack from './hack.js';
import * as Display from './display.js';
import * as Chain from './chain.js';
import * as Growths from './growths.js';
import * as Installations from './installations.js';
import * as ScrapyardSpawns from './scrapyard-spawns.js';
import * as BioCreature from './bio-creatures.js';

export function manageEnemySpawns() {
  // Hacker: special unit from level 2 on, at most one at a time
  const hackerActive = arrays.enemies.some(f => f.pattern === 'hacker');
  if (state.level >= 2 && !hackerActive && Math.random() < 0.1) {
    Entities.createEnemy(30 + Math.random() * (config.playfieldWidth - 90), -30, 'hacker', 0);
    return;
  }
  // Prisma (reflector): from level 3 on, at most one at a time
  const reflectorActive = arrays.enemies.some(f => f.pattern === 'reflector');
  if (state.level >= REFLECTOR_LEVEL && !reflectorActive && Math.random() < REFLECTOR_CHANCE) {
    Entities.createReflector(30 + Math.random() * (config.playfieldWidth - 60 - Entities.REFLECTOR_SIZE));
    return;
  }

  let pV = state.level >= 2 ? Math.min(0.25, 0.05 + (state.level - 2) * 0.05) : 0;
  let pCross = state.level >= 1 ? Math.min(0.2, 0.05 + (state.level - 1) * 0.05) : 0;
  let pSwoop = state.level >= 1 ? Math.min(0.2, 0.05 + (state.level - 1) * 0.05) : 0;
  let pClingOn = state.level >= 1 ? Math.min(0.2, 0.05 + (state.level - 1) * 0.05) : 0;
  let pChain = state.level >= 3 ? Math.min(0.1, 0.05 + (state.level - 3) * 0.05) : 0; // small: high levels keep single fighters

  let r = Math.random();

  if (r < pV) {
    // V formation (3 or 5 fighters)
    let count = Math.random() < 0.5 ? 3 : 5;
    let spacingX = 40;
    let spacingY = 30;
    let centerX = config.playfieldWidth / 2 - 15;
    for (let i = 0; i < count; i++) {
      let offset = Math.ceil(i / 2);
      let side = i % 2 === 0 && i !== 0 ? -1 : 1;
      if (i === 0) {
        offset = 0;
        side = 0;
      }
      Entities.createEnemy(centerX + offset * spacingX * side, -30 - offset * spacingY, 'normal', 0);
    }
  } else if (r < pV + pCross) {
    // Crossfire (2 fighters crossing)
    Entities.createEnemy(10, -30, 'crossfire', 2.5);
    Entities.createEnemy(config.playfieldWidth - 40, -30, 'crossfire', -2.5);
  } else if (r < pV + pCross + pSwoop) {
    // Swoop (1 fighter from the side)
    let spawnLeft = Math.random() < 0.5;
    Entities.createEnemy(
      spawnLeft ? -30 : config.playfieldWidth,
      20 + Math.random() * 50,
      'swoop',
      spawnLeft ? 3.5 : -3.5,
    );
  } else if (r < pV + pCross + pSwoop + pClingOn) {
    // Cling-on enemy on a new asteroid
    Entities.createClingOnEnemy();
  } else if (r < pV + pCross + pSwoop + pClingOn + pChain) {
    // Organic chain (6-10 links on a shared lane)
    Chain.createRandomChain();
  } else {
    // Single fighter (normal or stop&go)
    Entities.createEnemy();
  }
}

// Nearest living player (state or state.p2). Distance from the player corner
// (x/y) to the reference point; P2 only in co-op while alive. A dead P1 or
// a smaller distance picks P2, on a tie it stays P1.
export function nextPlayer(refX, refY) {
  if (isCoopMode() && state.p2 && !state.p2.isDead) {
    let distP1 = Math.hypot(state.x - refX, state.y - refY);
    let distP2 = Math.hypot(state.p2.x - refX, state.p2.y - refY);
    if (state.isDead || distP2 < distP1) return state.p2;
  }
  return state;
}

// Position (center) of the nearest living player, measured from the corner of f
export function nextPlayerMiddle(f) {
  const s = nextPlayer(f.x, f.y);
  return { x: s.x + config.playerSize / 2, y: s.y + config.playerSize / 2 };
}

const HACKER_LURK_TIME = 600; // 10 s
const HACK_MAX_ROTATION = 0.025; // rad per frame (~1.5°), so the player can dodge
const HACKER_SHOT_INTERVAL = 120; // 2 s

function updateHacker(f) {
  if (f.phase === 'approach') {
    f.y += f.vy * 2;
    if (f.y >= f.stopY) {
      f.y = f.stopY;
      f.phase = 'lurk';
      f.lurkTimer = HACKER_LURK_TIME;
      f.hackTimer = 30;
    }
  } else if (f.phase === 'lurk') {
    f.hackTimer--;
    if (f.hackTimer <= 0) {
      const target = nextPlayerMiddle(f);
      Entities.createHackProjectile(f.x + f.size / 2 - 6, f.y + f.size, target.x, target.y, f);
      f.hackShots++;
      f.hackTimer = HACKER_SHOT_INTERVAL;
    }
    f.lurkTimer--;
    if (f.lurkTimer <= 0 || f.hackLanded) f.phase = 'escape';
  } else if (f.phase === 'escape') {
    f.y -= 5;
  }
}

const REFLECTOR_LEVEL = 3;
const REFLECTOR_CHANCE = 0.08;
export const REFLECTOR_HOLD_TIME = 900; // 15 s, then it leaves
export const REFLECTOR_FIRE_INTERVAL = 150; // 2.5 s between fans
export const REFLECTOR_OPEN_TIME = 30; // shield open (vulnerable from everywhere) after each fan
export const REFLECTOR_FLASH = 10; // steps of the reflection flash (display)
const REFLECTOR_TURN_RATE = 0.8; // degrees per step towards the nearest player
const REFLECTOR_SHIELD_HALF_ANGLE = 50; // shield arc: +-50 degrees around the facing direction
const REFLECTOR_FAN_ANGLE = 15; // degrees between the three shots of a fan
const REFLECTOR_DRIFT = 40; // px sideways around basisX
const SHIELD_COS = Math.cos((REFLECTOR_SHIELD_HALF_ANGLE * Math.PI) / 180);

// Unit vector the shield of f points to: rot 0 = down, clockwise in screen coordinates
function shieldNormal(f) {
  const rad = ((f.rot || 0) * Math.PI) / 180;
  return { x: -Math.sin(rad), y: Math.cos(rad) };
}

// Does the closed shield of the Prisma f catch a shot coming from direction (dirX, dirY)?
// dir points from the ship towards the origin of the shot (reversed flight direction):
// (0, 1) = a laser flying straight up from below. Open (after a fan) it catches nothing.
export function reflectorShieldCovers(f, dirX, dirY) {
  if (f.pattern !== 'reflector' || f.open) return false;
  const len = Math.hypot(dirX, dirY);
  if (len === 0) return false;
  const n = shieldNormal(f);
  return (n.x * dirX + n.y * dirY) / len >= SHIELD_COS - 1e-9;
}

// Rotation (degrees) that turns the shield towards the point (x, y)
function rotTowards(f, x, y) {
  const dx = x - (f.x + f.size / 2);
  const dy = y - (f.y + f.size / 2);
  return (Math.atan2(-dx, dy) * 180) / Math.PI;
}

function turnTowards(f, x, y) {
  let diff = rotTowards(f, x, y) - f.rot;
  diff = ((((diff + 180) % 360) + 360) % 360) - 180; // shortest way, -180..180
  f.rot += Math.max(-REFLECTOR_TURN_RATE, Math.min(REFLECTOR_TURN_RATE, diff));
}

// Fan of three aimed shots around the shield direction; then the shield opens
function fireFan(f) {
  const cx = f.x + f.size / 2;
  const cy = f.y + f.size / 2;
  const n = shieldNormal(f);
  const sx = cx + (n.x * f.size) / 2;
  const sy = cy + (n.y * f.size) / 2;
  for (const offset of [-REFLECTOR_FAN_ANGLE, 0, REFLECTOR_FAN_ANGLE]) {
    const rad = (offset * Math.PI) / 180;
    const dx = n.x * Math.cos(rad) - n.y * Math.sin(rad);
    const dy = n.x * Math.sin(rad) + n.y * Math.cos(rad);
    Entities.createEnemyLaser(sx - 2, sy, sx + dx * 100, sy + dy * 100);
  }
  f.open = true;
  f.openTimer = REFLECTOR_OPEN_TIME;
}

function updateReflector(f) {
  if (f.reflectFlash > 0) f.reflectFlash--;
  if (f.openTimer > 0 && --f.openTimer === 0) f.open = false;
  const target = nextPlayerMiddle(f);
  turnTowards(f, target.x, target.y);
  if (f.phase === 'approach') {
    f.y += f.vy;
    if (f.y >= f.stopY) {
      f.y = f.stopY;
      f.phase = 'hold';
      f.holdTimer = REFLECTOR_HOLD_TIME;
      f.fireTimer = REFLECTOR_FIRE_INTERVAL;
    }
  } else if (f.phase === 'hold') {
    f.time += 0.02;
    f.x = Math.max(0, Math.min(config.playfieldWidth - f.size, f.basisX + Math.sin(f.time) * REFLECTOR_DRIFT));
    if (--f.fireTimer <= 0) {
      fireFan(f);
      f.fireTimer = REFLECTOR_FIRE_INTERVAL;
    }
    if (--f.holdTimer <= 0) f.phase = 'escape';
  } else if (f.phase === 'escape') {
    f.y -= 3;
  }
}

export function updateAsteroids() {
  for (let i = arrays.asteroids.length - 1; i >= 0; i--) {
    let ast = arrays.asteroids[i];
    if (!ast) break;
    if (ast.immune > 0) ast.immune--;
    ast.x += ast.vx;
    ast.y += ast.vy;
    if (ast.vRot) ast.rot += ast.vRot;
    if (ast.y > config.playfieldHeight || ast.x < -ast.size || ast.x > config.playfieldWidth) {
      Display.remove(ast);
      arrays.asteroids.splice(i, 1);
      continue;
    }
    if (
      !state.isDead &&
      !Utils.isDashInvulnerable(state) &&
      Utils.bodyHitsPlayer(state, ast, Utils.ASTEROID_HIT_RADIUS)
    ) {
      Utils.playerHit(ast, true, 'p1');
      Display.remove(ast);
      arrays.asteroids.splice(i, 1);
      continue;
    }
    if (
      isCoopMode() &&
      state.p2 &&
      !state.p2.isDead &&
      !Utils.isDashInvulnerable(state.p2) &&
      Utils.bodyHitsPlayer(state.p2, ast, Utils.ASTEROID_HIT_RADIUS)
    ) {
      Utils.playerHit(ast, true, 'p2');
      Display.remove(ast);
      arrays.asteroids.splice(i, 1);
      continue;
    }
  }
}

// Stun (sniper grenade): counts down per step; true = the target is still stunned in this step
// (no movement, no shooting, no hacks, no boss attacks). The display shows stunned > 0.
export function tickStun(z) {
  if (!(z.stunned > 0)) return false;
  z.stunned--;
  return true;
}

// Patterns with their own attack logic: no generic enemy laser
// Patterns with their own fire control (no standard shot). Literal names instead of the module exports:
// opponents.js sits in import cycles (network.js -> installations.js -> opponents.js), the exports may not be ready at load
const OWN_FIRE_PATTERNS = new Set(['hacker', 'reflector', 'turret', 'gate', 'magnet', 'drone', 'tug']);

export function updateEnemies() {
  for (let i = arrays.enemies.length - 1; i >= 0; i--) {
    let f = arrays.enemies[i];
    if (!f) break;
    const stunned = tickStun(f);
    if (stunned) {
      // betaeubt: steht still (Position, Muster-Zeit und Timer bleiben stehen)
    } else if (f.pattern === 'stopAndGo') {
      if (f.phase === 'approach') {
        f.y += f.vy * 2.5; // Fast approach
        if (f.y >= f.stopY) {
          f.phase = 'stop';
          f.stopTimer = 40;
        }
      } else if (f.phase === 'stop') {
        f.stopTimer--;
        if (f.stopTimer === 10) {
          // Aimed shot at the nearer player
          const target = nextPlayerMiddle(f);
          Entities.createEnemyLaser(f.x + f.size / 2 - 2, f.y + f.size, target.x, target.y);
        }
        if (f.stopTimer <= 0) {
          f.phase = 'departure';
          f.shotTimer = 9999;
        }
      } else if (f.phase === 'departure') {
        f.y += f.vy * 3.5; // Very fast departure
      }
      f.time += 0.05;
      f.x = f.basisX + Math.sin(f.time) * 20;
    } else if (f.pattern === 'swoop' || f.pattern === 'crossfire') {
      f.x += f.vx;
      f.y += f.vy * 1.5;
      f.rot = (Math.atan2(f.vy * 1.5, f.vx) * 180) / Math.PI - 90;
    } else if (f.pattern === 'clingOn') {
      if (f.phase === 'attached') {
        let asteroidExists = arrays.asteroids.includes(f.attachedAsteroid);
        if (!asteroidExists || f.attachedAsteroid.y >= 150) {
          f.phase = 'attack';
          f.vy = 2;
          f.shotTimer = 9999;

          const target = nextPlayerMiddle(f);
          Entities.createEnemyLaser(f.x + f.size / 2 - 2, f.y + f.size, target.x, target.y);
        } else {
          f.x = f.attachedAsteroid.x + f.attachedAsteroid.size / 2 - f.size / 2;
          f.y = f.attachedAsteroid.y + f.attachedAsteroid.size / 2 - f.size / 2;
        }
      }
      if (f.phase === 'attack') {
        const target = nextPlayerMiddle(f);
        let dx = target.x - (f.x + f.size / 2);
        let dy = target.y - (f.y + f.size / 2);
        let dist = Math.hypot(dx, dy);
        if (dist > 5) {
          f.vx = (dx / dist) * 3;
          f.vy = (dy / dist) * 3;
        }
        f.x += f.vx;
        f.y += f.vy;
        f.rot = (Math.atan2(f.vy, f.vx) * 180) / Math.PI - 90;
      }
    } else if (Chain.isChainLink(f)) {
      Chain.moveLink(f);
    } else if (Growths.isGrowth(f)) {
      Growths.update(f);
    } else if (Installations.isInstallation(f)) {
      Installations.update(f);
    } else if (ScrapyardSpawns.isScrapyardOpponent(f)) {
      ScrapyardSpawns.update(f);
    } else if (BioCreature.isCreature(f)) {
      BioCreature.update(f);
    } else if (f.pattern === 'larva') {
      Growths.moveLarva(f);
    } else if (f.pattern === 'hacker') {
      updateHacker(f);
    } else if (f.pattern === 'reflector') {
      updateReflector(f);
    } else {
      f.y += f.vy;
      f.time += 0.05;
      f.x = f.basisX + Math.sin(f.time) * 30;
    }
    if (
      !Chain.waitsForStart(f) &&
      (f.y > config.playfieldHeight ||
        f.x < -f.size - 50 ||
        f.x > config.playfieldWidth + 50 ||
        (f.phase === 'escape' && f.y < -f.size - 10))
    ) {
      Display.remove(f);
      arrays.enemies.splice(i, 1);
      continue;
    }

    if (!stunned && !OWN_FIRE_PATTERNS.has(f.pattern) && (f.pattern !== 'clingOn' || f.phase !== 'attached')) {
      if (f.burstCount > 0) {
        f.burstTimer--;
        if (f.burstTimer <= 0) {
          Entities.createEnemyLaser(f.x + f.size / 2 - 2, f.y + f.size);
          f.burstCount--;
          f.burstTimer = 8;
        }
      }

      f.shotTimer--;
      if (f.shotTimer <= 0) {
        Entities.createEnemyLaser(f.x + f.size / 2 - 2, f.y + f.size);
        let shotBasis = Math.max(25, 60 - (state.level - 1) * 8);
        f.shotTimer = Math.random() * shotBasis + shotBasis;

        if (state.level >= 3 && (Math.random() < Math.min(0.9, 0.5 + (state.level - 3) * 0.2) || f.forceBurst)) {
          f.burstCount = 1;
          f.burstTimer = 8;
        }
      }
    }
    if (!state.isDead && !Utils.isDashInvulnerable(state) && Utils.bodyHitsPlayer(state, f, Utils.ENEMY_HIT_RADIUS)) {
      Utils.playerHit(f, true, 'p1');
      Display.remove(f);
      arrays.enemies.splice(i, 1);
      continue;
    }
    if (
      isCoopMode() &&
      state.p2 &&
      !state.p2.isDead &&
      !Utils.isDashInvulnerable(state.p2) &&
      Utils.bodyHitsPlayer(state.p2, f, Utils.ENEMY_HIT_RADIUS)
    ) {
      Utils.playerHit(f, true, 'p2');
      Display.remove(f);
      arrays.enemies.splice(i, 1);
      continue;
    }
  }
}

export function updateEnemyLaser() {
  for (let i = arrays.enemyLaserArray.length - 1; i >= 0; i--) {
    let fl = arrays.enemyLaserArray[i];
    if (!fl) break;
    fl.y += fl.vy;
    if (fl.vx) fl.x += fl.vx;
    if (fl.y > config.playfieldHeight || fl.y < -fl.height || fl.x < -fl.width || fl.x > config.playfieldWidth) {
      Display.remove(fl);
      arrays.enemyLaserArray.splice(i, 1);
      continue;
    }
    // Flung sideways by the Gleve: no longer hits players
    if (fl.harmless) continue;
    if (
      !state.isDead &&
      !Utils.isDashInvulnerable(state) &&
      state.x < fl.x + fl.width &&
      state.x + config.playerSize > fl.x &&
      state.y < fl.y + fl.height &&
      state.y + config.playerSize > fl.y
    ) {
      Utils.playerHit(fl, false, 'p1');
      Display.remove(fl);
      arrays.enemyLaserArray.splice(i, 1);
      continue;
    }
    if (
      isCoopMode() &&
      state.p2 &&
      !state.p2.isDead &&
      !Utils.isDashInvulnerable(state.p2) &&
      state.p2.x < fl.x + fl.width &&
      state.p2.x + config.playerSize > fl.x &&
      state.p2.y < fl.y + fl.height &&
      state.p2.y + config.playerSize > fl.y
    ) {
      Utils.playerHit(fl, false, 'p2');
      Display.remove(fl);
      arrays.enemyLaserArray.splice(i, 1);
      continue;
    }
  }
}

export function updateHackProjectiles() {
  for (let i = arrays.hackProjectileArray.length - 1; i >= 0; i--) {
    let hp = arrays.hackProjectileArray[i];
    if (hp.steerTime > 0) {
      hp.steerTime--;
      const target = nextPlayerMiddle(hp);
      // Do not steer after the flyby
      if (hp.y + hp.height / 2 > target.y) hp.steerTime = 0;
      const is = Math.atan2(hp.vy, hp.vx);
      const should = Math.atan2(target.y - (hp.y + hp.height / 2), target.x - (hp.x + hp.width / 2));
      let diff = Math.atan2(Math.sin(should - is), Math.cos(should - is));
      diff = Math.max(-HACK_MAX_ROTATION, Math.min(HACK_MAX_ROTATION, diff));
      const speed = Math.hypot(hp.vx, hp.vy);
      hp.vx = Math.cos(is + diff) * speed;
      hp.vy = Math.sin(is + diff) * speed;
    }
    hp.x += hp.vx;
    hp.y += hp.vy;
    if (hp.y > config.playfieldHeight || hp.y < -hp.height || hp.x < -hp.width || hp.x > config.playfieldWidth) {
      Display.remove(hp);
      arrays.hackProjectileArray.splice(i, 1);
      continue;
    }
    // Flung sideways by the Gleve: no longer hits players
    if (hp.harmless) continue;
    let hit = null;
    if (
      !state.isDead &&
      !Utils.isDashInvulnerable(state) &&
      state.x < hp.x + hp.width &&
      state.x + config.playerSize > hp.x &&
      state.y < hp.y + hp.height &&
      state.y + config.playerSize > hp.y
    ) {
      hit = state;
    } else if (
      isCoopMode() &&
      state.p2 &&
      !state.p2.isDead &&
      !Utils.isDashInvulnerable(state.p2) &&
      state.p2.x < hp.x + hp.width &&
      state.p2.x + config.playerSize > hp.x &&
      state.p2.y < hp.y + hp.height &&
      state.p2.y + config.playerSize > hp.y
    ) {
      hit = state.p2;
    }
    if (hit) {
      // A hacker can land only one hit
      if (!hp.source || !hp.source.hackLanded) {
        Hack.hackPlayer(hit);
        if (hp.source) hp.source.hackLanded = true;
      }
      Display.remove(hp);
      arrays.hackProjectileArray.splice(i, 1);
    }
  }
}
