import { config, arrays, isCoopMode } from './state.js';
import * as Display from './display.js';
import * as Audio from './audio.js';
import { newId } from './entities.js';
import { nextPlayerMiddle } from './opponents.js';

// Opponents of the scrapyard (docs/plan-schrottwerft-level.md, 3.3), own spawner instead of fighters:
// - drone: salvage drone in a swarm of SWARM_MIN..SWARM_MAX. The swarm flies in a wedge around an anchor
//   that floats in from above and swings sideways (deterministic, no boids). After FORMATION_STEPS each drone
//   dives in turn (slot * DIVE_STAGGER) straight at the position of the nearest player (kamikaze).
// - tug: drags a scrap container (asteroid with container: true, indestructible) diagonally across the field.
//   If the tug is gone, the container drifts on at half speed.

export const PATTERNS = ['drone', 'tug'];
export const SIZE = { drone: 18, tug: 34, container: 44 };
export const COLOR = { drone: '#c8d040', tug: '#e0a030' };
export const HP = { drone: 6, tug: 40 };

export const SWARM_MIN = 5;
export const SWARM_MAX = 6;
export const SLOT_DX = 26; // horizontal distance of the wedge slots
export const SLOT_DY = 16; // each slot further out sits this much higher
export const ANCHOR_SPEED = 1.3;
export const ANCHOR_SWING = 40;
export const FORMATION_STEPS = 110;
export const DIVE_STAGGER = 8;
export const DIVE_SPEED = 4.2;

export const TUG_VX = 1.1;
export const TUG_VY = 0.7;
export const TUG_GAP = 6; // distance between tug and container
export const MAX_TUGS = 1;

// Weights of the scrapyard spawner (sum 1)
/** @type {Array<[string, number]>} */
export const SCRAPYARD_MIX = [
  ['swarm', 0.6],
  ['tug', 0.4],
];

export function isScrapyardOpponent(f) {
  return PATTERNS.includes(f.pattern);
}

function baseValues(pattern, x, y) {
  const hp = Math.round(HP[pattern] * (isCoopMode() ? 1.25 : 1));
  return {
    id: newId('f'),
    x,
    y,
    size: SIZE[pattern],
    hp,
    maxHp: hp,
    shieldHp: 0,
    maxShieldHp: 0,
    hasShield: false,
    color: COLOR[pattern],
    explosionsColor: COLOR[pattern],
    vx: 0,
    vy: 0,
    time: 0,
    shotTimer: 9999,
    burstCount: 0,
    burstTimer: 0,
    isEnemy: true,
    isIndestructible: false,
    carriesPowerup: false,
    pattern,
    rot: 0,
  };
}

// Offset of a wedge slot from the anchor (slot 0 = tip in the middle for odd sizes)
export function slotOffset(slot, count) {
  const k = slot - (count - 1) / 2;
  return { dx: k * SLOT_DX, dy: -Math.abs(k) * SLOT_DY };
}

// Anchor of a swarm after time steps: floats down from startY, swings around baseX
export function anchorAt(f) {
  return {
    x: f.baseX + Math.sin(f.time * 0.035) * ANCHOR_SWING,
    y: f.startY + f.time * ANCHOR_SPEED,
  };
}

// Swarm with its anchor at baseX/startY (default: random x above the field; the dock crane bay passes its exit)
export function createSwarm(
  count = SWARM_MIN + Math.floor(Math.random() * (SWARM_MAX - SWARM_MIN + 1)),
  anchorX = null,
  startY = -40,
) {
  const b = config.playfieldWidth;
  const halfWidth = ((count - 1) / 2) * SLOT_DX + ANCHOR_SWING + SIZE.drone;
  const baseX = anchorX ?? halfWidth + Math.random() * Math.max(0, b - 2 * halfWidth);
  const swarmId = newId('s');
  const list = [];
  for (let slot = 0; slot < count; slot++) {
    const f = baseValues('drone', 0, 0);
    Object.assign(f, { swarmId, slot, count, baseX, startY, phase: 'formation', dive: false, open: false });
    placeInFormation(f);
    arrays.enemies.push(Display.create(f, 'enemy'));
    list.push(f);
  }
  return list;
}

function placeInFormation(f) {
  const a = anchorAt(f);
  const o = slotOffset(f.slot, f.count);
  f.x = a.x + o.dx - f.size / 2;
  f.y = a.y + o.dy - f.size / 2;
  f.rot = 0;
}

function updateDrone(f) {
  if (f.phase === 'formation') {
    f.time++;
    placeInFormation(f);
    if (f.time < FORMATION_STEPS + f.slot * DIVE_STAGGER) return;
    const target = nextPlayerMiddle(f);
    const mx = f.x + f.size / 2;
    const my = f.y + f.size / 2;
    const d = Math.hypot(target.x - mx, target.y - my) || 1;
    f.vx = ((target.x - mx) / d) * DIVE_SPEED;
    f.vy = Math.max(1, ((target.y - my) / d) * DIVE_SPEED); // never back up out of the field
    f.rot = (Math.atan2(f.vy, f.vx) * 180) / Math.PI - 90;
    f.phase = 'dive';
    f.dive = true;
    f.open = true;
    if (f.slot === 0) Audio.playDroneDive(); // once per swarm (slot 0 dives first)
    return;
  }
  f.x += f.vx;
  f.y += f.vy;
}

export function createTug(fromLeft = Math.random() < 0.5) {
  const b = config.playfieldWidth;
  const direction = fromLeft ? 1 : -1;
  const g = SIZE.tug;
  const c = SIZE.container;
  // The container runs behind (opposite to the direction) and must start inside the field width
  const x = fromLeft ? c + TUG_GAP : b - c - TUG_GAP - g;
  const tug = baseValues('tug', x, -g);
  Object.assign(tug, { vx: direction * TUG_VX, vy: TUG_VY, rot: direction === 1 ? -90 : 90 });
  arrays.enemies.push(Display.create(tug, 'enemy'));
  Audio.playTugHorn();
  const container = {
    id: newId('a'),
    x: fromLeft ? x - TUG_GAP - c : x + g + TUG_GAP,
    y: tug.y + (g - c) / 2,
    size: c,
    vx: tug.vx,
    vy: tug.vy,
    immune: 0,
    hp: 9999,
    maxHp: 9999,
    isMagma: false,
    isIndestructible: true,
    carriesPowerup: false,
    color: '#6a6f78',
    color2: '#3a3f48',
    // Rectangle outline (percent); the display may draw the container its own way
    form: [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ],
    crack: null,
    isEnemy: false,
    rot: 0,
    vRot: 0,
    container: true,
    towId: tug.id,
    towed: true,
  };
  arrays.asteroids.push(Display.create(container, 'asteroid'));
  return { tug, container };
}

function updateTug(f) {
  f.x += f.vx;
  f.y += f.vy;
}

// Every step from updateEnemies
export function update(f) {
  f.shotTimer = 9999;
  if (f.pattern === 'drone') updateDrone(f);
  else updateTug(f);
}

// Every host step after the asteroids moved: containers whose tug is gone drift on at half speed
export function releaseContainers() {
  for (const a of arrays.asteroids) {
    if (!a.container || !a.towed) continue;
    if (arrays.enemies.some(f => f.id === a.towId)) continue;
    a.towed = false;
    a.vx /= 2;
    a.vy /= 2;
  }
}

// Spawner of the scrapyard levels (plan field spawner 'scrapyard')
export function manageScrapyardSpawns() {
  let r = Math.random();
  let choice = SCRAPYARD_MIX[SCRAPYARD_MIX.length - 1][0];
  for (const [kind, share] of SCRAPYARD_MIX) {
    if (r < share) {
      choice = kind;
      break;
    }
    r -= share;
  }
  if (choice === 'tug' && arrays.enemies.filter(f => f.pattern === 'tug').length < MAX_TUGS) return createTug();
  return createSwarm();
}
