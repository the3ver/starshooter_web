import { state, dom, config, arrays, isCoopMode } from './state.js';
import * as Utils from './utils.js';
import * as Display from './display.js';
import * as Audio from './audio.js';
import * as Entities from './entities.js';
import * as Network from './network.js';
import * as ScrapyardSpawns from './scrapyard-spawns.js';
import { nextPlayerMiddle } from './opponents.js';

// Boss of the scrapyard: dock crane (docs/plan-schrottwerft-level.md, 3.4). A huge assembly structure floats in
// from above and stops. Its parts are bosses with the shared bossId 'dockcrane' (like the island boss eyes):
// - craneArm (2, left/right): swings sideways, throws scrap blocks (small asteroids) and fires aimed shots
// - craneCore: assembly bay with the reactor core in the middle; armored (isIndestructible) while closed,
//   vulnerable while it builds (open), then a drone swarm leaves the bay
// When only one part is left (enrage), it sweeps a vertical welding laser across the field; a telegraph line
// shows the start and the direction first (fields weld, weldX, weldDir on that part).
// The boss is defeated with the last part (destroyTarget -> defeatBoss), then the structure decays.

export const BOSS_ID = 'dockcrane';
export const ARM_SIZE = 56;
export const CORE_SIZE = 72;
export const ENTRY_SPEED = 1.2;
export const ARM_Y = 40;
export const CORE_Y = 30;
export const ARM_SWING = 0.12; // share of the field width
export const ARM_SHOT = 70;
export const SCRAP_CADENCE = 150;
export const SCRAP_SIZE = 22;
export const SCRAP_SPEED = 2.4;
export const BAY_CLOSED = 200;
export const BAY_OPEN = 120;
export const MAX_DRONES = 12;
export const WELD_PAUSE = 150;
export const WELD_TELEGRAPH = 60;
export const WELD_SWEEP = 120;
export const WELD_WIDTH = 14;
export const STRUCTURE_COLOR = '#e0a030';
// Share of the standard boss HP per part (two arms + core = 0.57 of a standard boss)
export const ARM_SHARE = 0.2;
export const CORE_SHARE = 0.17;

let crane = null; // { phase: 'entry' | 'fight' | 'enrage', partsTotal }

export function reset() {
  crane = null;
}

export function isActive() {
  return !!crane;
}

export function phase() {
  return crane ? crane.phase : null;
}

export function isCranePart(b) {
  return b.bossId === BOSS_ID;
}

function parts() {
  return arrays.bosses.filter(isCranePart);
}

function partHp(kind) {
  const mult = isCoopMode() ? 1.4 : 1.0;
  const total = (400 + (state.level - 1) * 350) * mult * 1.2;
  // Core a bit weaker than an arm: it is armored most of the time and only open while the bay builds
  // Balancing 2026-12-03 (npm run balancing, L5_level): with 0.3/0.35 no bot ship beat the crane in 9000 steps
  return Math.round(total * (kind === 'craneCore' ? CORE_SHARE : ARM_SHARE));
}

function createPart(kind, side, nr) {
  const b = config.playfieldWidth;
  const size = kind === 'craneCore' ? CORE_SIZE : ARM_SIZE;
  const homeX = kind === 'craneCore' ? b / 2 : side === 'l' ? b * 0.2 : b * 0.8;
  const hp = partHp(kind);
  const part = {
    id: Entities.newId('boss'),
    x: homeX - size / 2,
    y: -size - 20,
    size,
    hp,
    maxHp: hp,
    isEnemy: false,
    isBoss: true,
    bossId: BOSS_ID,
    bossType: kind,
    side,
    homeX,
    targetY: kind === 'craneCore' ? CORE_Y : ARM_Y,
    glowColor: STRUCTURE_COLOR,
    isIndestructible: true,
    open: false,
    time: nr * 60, // arms swing in opposite phase
    shotTimer: ARM_SHOT + nr * 20,
    scrapTimer: SCRAP_CADENCE + nr * 50,
    phaseTimer: BAY_CLOSED,
    weld: 0,
    weldX: 0,
    weldDir: 1,
    weldTimer: WELD_PAUSE,
    enragePhaseActive: false,
  };
  arrays.bosses.push(Display.create(part, 'boss'));
}

// After the boss warning (Level.startBoss)
export function create() {
  crane = { phase: 'entry', partsTotal: 3 };
  state.bossActive = true;
  dom.bossHpContainer.style.display = 'block';
  dom.bossHpBar.style.width = '100%';
  dom.bossHpBar.style.backgroundColor = '#e67e22';
  createPart('craneArm', 'l', 0);
  createPart('craneCore', null, 1);
  createPart('craneArm', 'r', 2);
}

// Once per step from updateBosses: phases, HP bar, end
export function update() {
  if (!crane) return;
  const alive = parts();
  if (crane.phase === 'entry' && alive.every(p => p.y >= p.targetY)) crane.phase = 'fight';
  if (crane.phase === 'fight' && alive.length === 1) {
    crane.phase = 'enrage';
    alive[0].enragePhaseActive = true;
    alive[0].weldTimer = 30;
    dom.bossHpBar.style.backgroundColor = '#8e44ad';
  }
  const all = alive.reduce((s, p) => s + p.hp, 0);
  const max = alive.reduce((s, p) => s + p.maxHp, 0) + (crane.partsTotal - alive.length) * partHp('craneArm');
  if (max > 0) dom.bossHpBar.style.width = Math.max(0, (all / max) * 100) + '%';
  if (crane.phase !== 'entry' && alive.length === 0) end();
}

// Last part fallen (defeatBoss already ran): drones and scrap explode, the structure decays in explosions
function end() {
  for (const f of arrays.enemies.slice()) if (f.pattern === 'drone') Utils.destroyTarget(f);
  const b = config.playfieldWidth;
  for (let k = 1; k <= 5; k++) showExplosion((b * k) / 6, 30 + (k % 2) * 20);
  crane = null;
}

function showExplosion(x, y) {
  Utils.createExplosion(x, y, STRUCTURE_COLOR, 18);
  if (state.gameMode === 'online') {
    Network.sendNetworkEvent({ type: 'target_destroyed', x, y, color: STRUCTURE_COLOR, count: 18, soundType: 'small' });
  }
}

const middle = p => ({ x: p.x + p.size / 2, y: p.y + p.size / 2 });

function updateArm(p) {
  const b = config.playfieldWidth;
  p.time++;
  p.x = p.homeX + Math.sin(p.time * 0.02) * b * ARM_SWING - p.size / 2;
  const m = middle(p);
  const target = nextPlayerMiddle(p);
  p.shotTimer--;
  if (p.shotTimer <= 0) {
    p.shotTimer = p.enragePhaseActive ? ARM_SHOT / 2 : ARM_SHOT;
    Entities.createEnemyLaser(m.x - 2, p.y + p.size, target.x, target.y);
  }
  p.scrapTimer--;
  if (p.scrapTimer <= 0) {
    p.scrapTimer = SCRAP_CADENCE;
    const dx = target.x - m.x;
    const dy = Math.max(60, target.y - m.y);
    const d = Math.hypot(dx, dy);
    const s = SCRAP_SIZE;
    Audio.playScrapThrow();
    Entities.createAsteroid(m.x - s / 2, p.y + p.size, s, (dx / d) * SCRAP_SPEED, (dy / d) * SCRAP_SPEED, 0, true);
  }
}

function updateCore(p) {
  p.phaseTimer--;
  if (p.phaseTimer > 0) return;
  p.open = !p.open;
  p.isIndestructible = !p.open;
  p.phaseTimer = p.open ? BAY_OPEN : BAY_CLOSED;
  if (p.open) Audio.playBayOpen();
  // Bay closes: the built swarm leaves through the bay floor
  if (!p.open && arrays.enemies.filter(f => f.pattern === 'drone').length <= MAX_DRONES - ScrapyardSpawns.SWARM_MAX) {
    const m = middle(p);
    ScrapyardSpawns.createSwarm(
      isCoopMode() ? ScrapyardSpawns.SWARM_MAX : ScrapyardSpawns.SWARM_MIN,
      m.x,
      p.y + p.size,
    );
  }
}

// Welding laser of the last part: pause -> telegraph -> sweep across the whole width
function updateWeld(p) {
  const b = config.playfieldWidth;
  p.weldTimer--;
  if (p.weldTimer <= 0) {
    const previous = p.weld;
    nextWeldPhase(p);
    weldSound(p, previous);
  }
  if (p.weld === 2) {
    p.weldX += (p.weldDir * b) / WELD_SWEEP;
    weldHits(p);
  }
}

function nextWeldPhase(p) {
  const b = config.playfieldWidth;
  if (p.weld === 0) {
    p.weld = 1;
    p.weldDir = nextPlayerMiddle(p).x < b / 2 ? -1 : 1; // sweep towards the player's side
    p.weldX = p.weldDir === 1 ? 0 : b;
    p.weldTimer = WELD_TELEGRAPH;
  } else if (p.weld === 1) {
    p.weld = 2;
    p.weldTimer = WELD_SWEEP;
  } else {
    p.weld = 0;
    p.weldTimer = WELD_PAUSE;
  }
}

function weldHits(p) {
  const g = config.playerSize;
  const top = p.y + p.size;
  const check = (pState, key) => {
    if (!pState || pState.isDead || pState.y + g < top) return;
    if (pState.x + g > p.weldX - WELD_WIDTH / 2 && pState.x < p.weldX + WELD_WIDTH / 2) {
      Utils.playerHit({ x: pState.x, y: pState.y, color: '#ffe080' }, false, key);
    }
  };
  check(state, 'p1');
  if (isCoopMode()) check(state.p2, 'p2');
}

// Part per step (from updateBosses instead of the standard boss movement; no ram damage)
export function updatePart(p, stunned) {
  if (!crane || crane.phase === 'entry') {
    p.y = Math.min(p.targetY, p.y + ENTRY_SPEED);
    p.isIndestructible = true;
    return;
  }
  p.y = p.targetY;
  if (p.bossType === 'craneArm') p.isIndestructible = false; // only the closed core stays armored
  if (stunned) return;
  if (p.bossType === 'craneArm') updateArm(p);
  else updateCore(p);
  if (p.enragePhaseActive) updateWeld(p);
}

// Telegraph and beam sound when the welding laser changes its state (host and online client from the snapshot)
export function weldSound(p, previous) {
  if (p.weld === previous) return;
  if (p.weld === 1) Audio.playWeldCharge();
  if (p.weld === 2) Audio.playWeldBeam();
}

// Welding beam for the bot: { x, warn, dir } or null
export function weldBeam() {
  const p = parts().find(b => b.weld > 0);
  return p ? { x: p.weldX, warn: p.weld === 1, dir: p.weldDir } : null;
}
