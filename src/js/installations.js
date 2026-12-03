import { state, config, arrays, isCoopMode } from './state.js';
import * as Display from './display.js';
import * as Audio from './audio.js';
import * as Utils from './utils.js';
import * as Entities from './entities.js';
import * as Growths from './growths.js';
import * as Rock from './rock.js';
import { nextPlayerMiddle } from './opponents.js';

// Installations on the girder edges of the scrapyard (docs/plan-schrottwerft-level.md, 3.2). Like the growths
// of the biozone they are enemies (arrays.enemies) that hang on a rock segment (segment, side, direction, rot),
// so all weapons, points and the bot treat them as opponents:
// - turret: turns its barrel (rot) to the nearest player, aims (open = visor glows), then fires a 3 shot salvo
// - gate: laser fence, two emitters left and right on one segment with a common gateId. gate: 0 off,
//   1 warning, 2 beam across the corridor (hits players). A destroyed emitter switches the fence off for good.
// - magnet: magnetic crane, pulls players and powerups sideways while open (cadence on/off)

export const KINDS = ['turret', 'gate', 'magnet'];
export const SIZE = { turret: 30, gate: 26, magnet: 32 };
export const COLOR = { turret: '#d08a2a', gate: '#ff4040', magnet: '#5a8fd0' };
export const HP = { turret: 50, gate: 30, magnet: 40 };

export const TURRET_IDLE = 120;
export const TURRET_AIM = 40;
export const TURRET_SALVO = 3;
export const TURRET_SALVO_GAP = 8;

export const GATE_OFF = 90;
export const GATE_WARN = 50;
export const GATE_ON = 70;
export const BEAM_HALF_HEIGHT = 5; // the beam hits a ship whose hitbox overlaps y +- this

export const MAGNET_ON = 150;
export const MAGNET_OFF = 120;
export const MAGNET_PULL = 1.2; // px per step, the slowest ship flies 3.8
export const MAGNET_RANGE = 140; // vertical distance to the magnet center within which it pulls

export const INSTALLATION_CADENCE = 170;

export function isInstallation(f) {
  return KINDS.includes(f.pattern);
}

const middle = f => ({ x: f.x + f.size / 2, y: f.y + f.size / 2 });

function base(kind, segment, side) {
  const hp = Math.round(HP[kind] * (isCoopMode() ? 1.25 : 1));
  return {
    id: Entities.newId('f'),
    x: 0,
    y: 0,
    size: SIZE[kind],
    hp,
    maxHp: hp,
    shieldHp: 0,
    maxShieldHp: 0,
    hasShield: false,
    color: COLOR[kind],
    explosionsColor: COLOR[kind],
    vx: 0,
    vy: 0,
    time: 0,
    shotTimer: 9999,
    burstCount: 0,
    burstTimer: 0,
    isEnemy: true,
    isIndestructible: false,
    carriesPowerup: false,
    pattern: kind,
    open: false,
    segment,
    side,
    direction: Growths.direction(side),
    offsetY: (Rock.SEGMENT_HEIGHT - SIZE[kind]) / 2,
  };
}

function place(f) {
  Growths.setAnEdge(f);
  arrays.enemies.push(Display.create(f, 'enemy'));
  return f;
}

// Turret or magnet on a segment (side as for growths; null = random free spot); null if there is no spot
export function createInstallation(kind, segment, side = null) {
  const possible = Growths.spots(segment);
  if (!possible.length) return null;
  const spot = side && possible.includes(side) ? side : possible[Math.floor(Math.random() * possible.length)];
  const f = base(kind, segment, spot);
  if (kind === 'turret') {
    f.phase = 'idle';
    f.phaseTimer = TURRET_IDLE;
  } else {
    f.phase = 'off';
    f.phaseTimer = MAGNET_OFF;
  }
  return place(f);
}

// Laser fence: two emitters on the left and the right wall of a segment; null if a wall is too thin
export function createGate(segment) {
  const possible = Growths.spots(segment);
  if (!possible.includes('l') || !possible.includes('r')) return null;
  const gateId = Entities.newId('g');
  return ['l', 'r'].map(side => {
    const f = base('gate', segment, side);
    f.gateId = gateId;
    f.gate = 0;
    f.phaseTimer = GATE_OFF;
    return place(f);
  });
}

// From levelStep (scrapyard, during supply): one installation every INSTALLATION_CADENCE steps on the
// topmost segment, kind by weight (turret 45 %, gate 30 %, magnet 25 %)
export function regrow(frame) {
  const cadence = Math.max(100, INSTALLATION_CADENCE - (state.level - 5) * 10);
  if (frame % cadence !== 0 || !arrays.rock.length) return null;
  const topmost = arrays.rock.reduce((a, s) => (s.y < a.y ? s : a));
  const r = Math.random();
  if (r < 0.45) return createInstallation('turret', topmost);
  if (r < 0.75) return createGate(topmost) || createInstallation('turret', topmost);
  return createInstallation('magnet', topmost);
}

function partner(f) {
  return arrays.enemies.find(o => o !== f && o.pattern === 'gate' && o.gateId === f.gateId);
}

function updateTurret(f) {
  const m = middle(f);
  const target = nextPlayerMiddle(f);
  f.rot = (Math.atan2(target.y - m.y, target.x - m.x) * 180) / Math.PI - 90;
  f.phaseTimer--;
  if (f.phase === 'idle' && f.phaseTimer <= 0) {
    f.phase = 'aim';
    f.open = true;
    Audio.playTurretCharge();
    f.phaseTimer = TURRET_AIM;
  } else if (f.phase === 'aim' && f.phaseTimer <= 0) {
    f.phase = 'salvo';
    f.open = false;
    f.salvoLeft = TURRET_SALVO;
    f.phaseTimer = 0;
  }
  if (f.phase === 'salvo' && f.phaseTimer <= 0) {
    Entities.createEnemyLaser(m.x - 2, m.y, target.x, target.y, { turretShot: true });
    f.salvoLeft--;
    f.phaseTimer = TURRET_SALVO_GAP;
    if (f.salvoLeft <= 0) {
      f.phase = 'idle';
      f.phaseTimer = TURRET_IDLE;
    }
  }
}

function updateGate(f) {
  if (!partner(f)) {
    f.gate = 0;
    return;
  }
  f.phaseTimer--;
  if (f.phaseTimer <= 0) {
    f.gate = (f.gate + 1) % 3;
    f.phaseTimer = [GATE_OFF, GATE_WARN, GATE_ON][f.gate];
    gateSound(f, (f.gate + 2) % 3);
  }
  if (f.gate === 2 && f.side === 'l') beamHits(f);
}

// Warning and beam sound when a fence changes its state; one sound per fence (the left emitter).
// Host from updateGate, online client from the snapshot (the warning is a telegraph for both players)
export function gateSound(f, previous) {
  if (f.side !== 'l' || f.gate === previous) return;
  if (f.gate === 1) Audio.playGateWarn();
  if (f.gate === 2) Audio.playGateOn();
}

function updateMagnet(f) {
  f.phaseTimer--;
  if (f.phaseTimer > 0) return;
  f.open = !f.open;
  f.phaseTimer = f.open ? MAGNET_ON : MAGNET_OFF;
  if (f.open) Audio.playMagnetHum();
}

// Every step from updateEnemies: hold at the edge, then the kind's cadence
export function update(f) {
  Growths.setAnEdge(f);
  f.shotTimer = 9999; // no standard shot downwards
  if (f.y + f.size < 0) return; // still above the field
  if (f.pattern === 'turret') updateTurret(f);
  else if (f.pattern === 'gate') updateGate(f);
  else updateMagnet(f);
}

// Beam of a fence (from the left emitter): horizontal between the emitter centers
function beamOf(f, other) {
  const a = middle(f);
  const b = middle(other);
  return { y: a.y, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), warn: f.gate === 1 };
}

function beamHits(f) {
  const beam = beamOf(f, partner(f));
  const g = config.playerSize;
  const check = (pState, key) => {
    if (!pState || pState.isDead) return;
    const overlapsY = pState.y < beam.y + BEAM_HALF_HEIGHT && pState.y + g > beam.y - BEAM_HALF_HEIGHT;
    const overlapsX = pState.x + g > beam.left && pState.x < beam.right;
    if (overlapsY && overlapsX) Utils.playerHit({ x: pState.x, y: pState.y, color: COLOR.gate }, false, key);
  };
  check(state, 'p1');
  if (isCoopMode()) check(state.p2, 'p2');
}

// Warning and active beams of all fences (bot): [{ y, left, right, warn }]
export function activeBeams() {
  const list = [];
  for (const f of arrays.enemies) {
    if (f.pattern !== 'gate' || f.side !== 'l' || !f.gate) continue;
    const other = partner(f);
    if (other) list.push(beamOf(f, other));
  }
  return list;
}

// Sideways pull of all active magnets at the point (x, y) in px per step (+ = to the right, 0 = none).
// Uses only fields the online client also has (pattern, open, x, y, size), so it can predict the pull.
export function magnetPullAt(x, y) {
  let pull = 0;
  for (const f of arrays.enemies) {
    if (f.pattern !== 'magnet' || !f.open) continue;
    const m = middle(f);
    if (Math.abs(m.y - y) >= MAGNET_RANGE || Math.abs(m.x - x) < 1) continue;
    pull += Math.sign(m.x - x) * MAGNET_PULL;
  }
  return Math.max(-MAGNET_PULL, Math.min(MAGNET_PULL, pull));
}

// Pull a ship (x/y = top left corner) towards the active magnets; host for both ships, client for its own
export function pullShip(ship) {
  if (!ship || ship.isDead) return;
  const g = config.playerSize;
  ship.x += magnetPullAt(ship.x + g / 2, ship.y + g / 2);
  ship.x = Math.max(0, Math.min(config.playfieldWidth - g, ship.x));
}

// Every host step: magnets pull both ships and the free powerups
export function pullAll() {
  if (!arrays.enemies.some(f => f.pattern === 'magnet' && f.open)) return;
  pullShip(state);
  if (isCoopMode()) pullShip(state.p2);
  for (const p of arrays.powerups) {
    if (p.towedBy) continue;
    const g = p.size || 20;
    p.x += magnetPullAt(p.x + g / 2, p.y + g / 2);
  }
}
