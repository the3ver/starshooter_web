import { STORAGE_KEYS, readItem, writeItem } from './storage.js';
/**
 * Retro Procedural Sound Synthesizer via Web Audio API
 */

let audioCtx = null;
let masterGain = null;
let isMuted = false;
let sharedNoiseBuffer = null;

export const audioHistory = [];

function recordSound(name, details = {}) {
  audioHistory.push({ name, details, time: Date.now() });
  if (audioHistory.length > 50) audioHistory.shift();
}

export function clearAudioHistory() {
  audioHistory.length = 0;
}

export function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass({ latencyHint: 'interactive' });
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(isMuted ? 0 : 0.3, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);
  }
  return audioCtx;
}

export function getNoiseBuffer(ctx) {
  if (!sharedNoiseBuffer && ctx) {
    try {
      const sampleRate = ctx.sampleRate || 44100;
      const bufferSize = sampleRate * 2;
      sharedNoiseBuffer = ctx.createBuffer(1, bufferSize, sampleRate);
      const output = sharedNoiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
    } catch (e) {}
  }
  return sharedNoiseBuffer;
}

export function initAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    initAudio();
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('touchstart', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

export function isSoundMuted() {
  return isMuted;
}

export function setMuted(muted) {
  isMuted = !!muted;
  try {
    writeItem(STORAGE_KEYS.muted, isMuted ? 'true' : 'false');
  } catch (e) {}

  if (audioCtx && masterGain) {
    masterGain.gain.setValueAtTime(isMuted ? 0 : 0.3, audioCtx.currentTime);
  }
  updateSoundButtonUI();
}

export function toggleMute() {
  setMuted(!isMuted);
  return isMuted;
}

export function updateSoundButtonUI() {
  const btn = document.getElementById('btn-sound-toggle');
  if (btn) {
    btn.textContent = isMuted ? '🔇' : '🔊';
    btn.setAttribute('title', isMuted ? 'Sound aktivieren (M)' : 'Sound stummschalten (M)');
    btn.setAttribute('aria-label', isMuted ? 'Sound aktivieren (M)' : 'Sound stummschalten (M)');
  }
}

export function initSoundState() {
  try {
    const saved = readItem(STORAGE_KEYS.muted);
    if (saved !== null) {
      isMuted = saved === 'true';
    }
  } catch (e) {}
  updateSoundButtonUI();
}

export function playLaser(level = 1) {
  recordSound('laser', { level });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  const baseFreq = 600 + level * 100;
  osc.type = level >= 4 ? 'square' : 'sawtooth';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(80, now + 0.12);

  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.12);
}

export function playAutolaser() {
  recordSound('autolaser');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1400, now);
  osc.frequency.exponentialRampToValueAtTime(700, now + 0.06);
  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.06);
}

export function playMissile() {
  recordSound('missile');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.32;

  // 1. New Year's rocket hiss (resonant bandpass sweep over a noise buffer)
  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(4.0, now);
      bandpass.frequency.setValueAtTime(800, now);
      bandpass.frequency.exponentialRampToValueAtTime(3800, now + duration * 0.7);
      bandpass.frequency.exponentialRampToValueAtTime(1200, now + duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.35, now);
      noiseGain.gain.linearRampToValueAtTime(0.4, now + duration * 0.4);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(masterGain);

      noiseSource.start(now);
      noiseSource.stop(now + duration);
    }
  } catch (e) {}

  // 2. Rising whistle ("Wiiieeeep")
  const whistleOsc = ctx.createOscillator();
  const whistleGain = ctx.createGain();
  whistleOsc.type = 'sine';
  whistleOsc.frequency.setValueAtTime(450, now);
  whistleOsc.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.85);

  whistleGain.gain.setValueAtTime(0.18, now);
  whistleGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  whistleOsc.connect(whistleGain);
  whistleGain.connect(masterGain);
  whistleOsc.start(now);
  whistleOsc.stop(now + duration);

  // 3. Short launch puff (pressure wave at the tube)
  const popOsc = ctx.createOscillator();
  const popGain = ctx.createGain();
  popOsc.type = 'triangle';
  popOsc.frequency.setValueAtTime(200, now);
  popOsc.frequency.exponentialRampToValueAtTime(50, now + 0.08);

  popGain.gain.setValueAtTime(0.25, now);
  popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

  popOsc.connect(popGain);
  popGain.connect(masterGain);
  popOsc.start(now);
  popOsc.stop(now + 0.08);
}

export function playMissileExplosion() {
  recordSound('missileExplosion');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.35;

  // 1. Hissing bang noise (high-frequency bandpass sizzle & crackle)
  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(2.5, now);
      bandpass.frequency.setValueAtTime(2800, now);
      bandpass.frequency.exponentialRampToValueAtTime(450, now + duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.45, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(masterGain);

      noiseSource.start(now);
      noiseSource.stop(now + duration);
    }
  } catch (e) {}

  // 2. Banging mid-bass pressure pulse ("Paff/Bum")
  const popOsc = ctx.createOscillator();
  const popGain = ctx.createGain();
  popOsc.type = 'triangle';
  popOsc.frequency.setValueAtTime(260, now);
  popOsc.frequency.exponentialRampToValueAtTime(45, now + 0.18);

  popGain.gain.setValueAtTime(0.35, now);
  popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  popOsc.connect(popGain);
  popGain.connect(masterGain);
  popOsc.start(now);
  popOsc.stop(now + 0.18);
}

export function playBomb() {
  recordSound('bomb');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(30, now + 0.35);
  gain.gain.setValueAtTime(0.35, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.4);
}

export function playBombBeep(urgency = 0, isBoss = false) {
  recordSound('bombBeep', { urgency, isBoss });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  const clampedUrgency = Math.max(0, Math.min(1, urgency));
  // Frequency rises with urgency
  const baseFreq = isBoss ? 500 : 900;
  const maxFreq = isBoss ? 1500 : 2600;
  const freq = baseFreq + clampedUrgency * (maxFreq - baseFreq);

  osc.type = isBoss ? 'sawtooth' : 'sine';
  osc.frequency.setValueAtTime(freq, now);

  const dur = isBoss ? 0.05 : 0.035;
  const vol = isBoss ? 0.22 : 0.16;

  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + dur);
}

export function playBossRocketFlight() {
  recordSound('bossRocketFlight');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const dur = 0.12;

  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(3.0, now);
      bandpass.frequency.setValueAtTime(1200, now);
      bandpass.frequency.linearRampToValueAtTime(1800, now + dur);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.2, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(masterGain);

      noiseSource.start(now);
      noiseSource.stop(now + dur);
    }
  } catch (e) {}
}

export function playEnemyLaser() {
  recordSound('enemyLaser');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(750, now);
  osc.frequency.exponentialRampToValueAtTime(150, now + 0.1);

  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.1);
}

export function playHack() {
  recordSound('hack');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  // Digital stutter: fast square jumps between random frequencies
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  for (let i = 0; i < 8; i++) {
    osc.frequency.setValueAtTime(200 + Math.random() * 1400, now + i * 0.04);
  }
  gain.gain.setValueAtTime(0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.35);
}

export function playBossLaser() {
  recordSound('bossLaser');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'square';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(70, now + 0.18);

  gain.gain.setValueAtTime(0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.18);
}

export function playBossBombLaunch() {
  recordSound('bossBombLaunch');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, now);
  osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);

  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.3);
}

export function playBossRocketLaunch() {
  recordSound('bossRocketLaunch');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(250, now);
  osc.frequency.linearRampToValueAtTime(600, now + 0.15);

  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.15);
}

export function playExplosion(type = 'small') {
  recordSound('explosion', { type });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  let duration = 0.25;
  let startFreq = 400;
  let vol = 0.25;
  if (type === 'medium') {
    duration = 0.45;
    startFreq = 300;
    vol = 0.35;
  } else if (type === 'large' || type === 'boss') {
    duration = 0.8;
    startFreq = 200;
    vol = 0.5;
  }

  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuf;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(startFreq, now);
      filter.frequency.exponentialRampToValueAtTime(40, now + duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(vol, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(masterGain);
      whiteNoise.start(now);
      whiteNoise.stop(now + duration);
    }
  } catch (e) {}

  const bassOsc = ctx.createOscillator();
  const bassGain = ctx.createGain();
  bassOsc.type = 'sine';
  bassOsc.frequency.setValueAtTime(140, now);
  bassOsc.frequency.exponentialRampToValueAtTime(30, now + duration * 0.7);
  bassGain.gain.setValueAtTime(vol * 0.8, now);
  bassGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.7);
  bassOsc.connect(bassGain);
  bassGain.connect(masterGain);
  bassOsc.start(now);
  bassOsc.stop(now + duration * 0.7);
}

export function playHit(type = 'normal') {
  recordSound('hit', { type });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (type === 'magma') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.15);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  } else {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.08);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
  }
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + (type === 'magma' ? 0.15 : 0.08));
}

export function playPowerup(type = '') {
  recordSound('powerup', { type });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.05);
    gain.gain.setValueAtTime(0, now);
    gain.gain.setValueAtTime(0.18, now + idx * 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.15);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + idx * 0.05);
    osc.stop(now + idx * 0.05 + 0.15);
  });
}

export function playShieldRegen() {
  recordSound('shieldRegen');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(440, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.3);
  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.3);
}

export function playBossAlert() {
  recordSound('bossAlert');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.linearRampToValueAtTime(110, now + 0.25);
  osc.frequency.linearRampToValueAtTime(220, now + 0.5);
  osc.frequency.linearRampToValueAtTime(110, now + 0.75);
  gain.gain.setValueAtTime(0.25, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.8);
}

export function playGameOver() {
  recordSound('gameOver');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const notes = [392.0, 349.23, 311.13, 261.63]; // G4, F4, Eb4, C4
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.15);
    gain.gain.setValueAtTime(0, now);
    gain.gain.setValueAtTime(0.25, now + idx * 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.25);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + idx * 0.15);
    osc.stop(now + idx * 0.15 + 0.25);
  });
}

export function playAlienChatter() {
  recordSound('alienChatter');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  // Glitchy modular FM / square chirps
  for (let i = 0; i < 4; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = i % 2 === 0 ? 'square' : 'sawtooth';
    const startFreq = 600 + Math.random() * 1200;
    const endFreq = 400 + Math.random() * 800;
    const startTime = now + i * 0.06;
    const dur = 0.05;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur);
    gain.gain.setValueAtTime(0.08, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur);
  }
}

export function playIncomingArtillery() {
  recordSound('incomingArtillery');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1400, now);
  osc.frequency.exponentialRampToValueAtTime(150, now + 0.35);
  gain.gain.setValueAtTime(0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.35);
}

export function playLightBeamWhoosh() {
  recordSound('lightBeamWhoosh');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.8);
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.25, now + 0.4);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.9);
}

// Gleve dash: short "whoosh" (noise sweep upwards) with a deep thrust tone
export function playDash(level = 1) {
  recordSound('dash', { level });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.22;

  // 1. Air rush: bandpass noise, frequency rises fast and falls again
  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(2.5, now);
      bandpass.frequency.setValueAtTime(500, now);
      bandpass.frequency.exponentialRampToValueAtTime(3000 + level * 300, now + duration * 0.4);
      bandpass.frequency.exponentialRampToValueAtTime(700, now + duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.05, now);
      noiseGain.gain.linearRampToValueAtTime(0.4, now + duration * 0.3);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(masterGain);

      noiseSource.start(now);
      noiseSource.stop(now + duration);
    }
  } catch (e) {}

  // 2. Thrust tone: deep sawtooth that is briefly pulled up
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(140, now);
  osc.frequency.exponentialRampToValueAtTime(420 + level * 40, now + duration * 0.5);
  osc.frequency.exponentialRampToValueAtTime(90, now + duration);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Sniper shot (crosshair laser): dry, deep bang with a short bright hiss; higher tiers sound stronger,
// `charge` (0-1) makes it longer, louder and deeper
export function playSniperShot(level = 1, charge = 0) {
  recordSound('sniperShot', { level, charge });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1400 + level * 120, now);
  osc.frequency.exponentialRampToValueAtTime(60 - charge * 25, now + 0.16 + charge * 0.2);
  gain.gain.setValueAtTime(0.12 + level * 0.02 + charge * 0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16 + charge * 0.2);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.16 + charge * 0.2);
}

// Sniper: charge full (once per charge), two bright rising tones
export function playSniperFull() {
  recordSound('sniperFull');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  [880, 1320].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.07);
    gain.gain.setValueAtTime(0.001, now + i * 0.07);
    gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.07 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.14);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + i * 0.07);
    osc.stop(now + i * 0.07 + 0.15);
  });
}

// Sniper grenade: dull blast-wave bang (deep sine falls off) with a short bright reverb
export function playGrenade() {
  recordSound('grenade');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(35, now + 0.35);
  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.42);

  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(900, now);
  osc2.frequency.exponentialRampToValueAtTime(200, now + 0.2);
  gain2.gain.setValueAtTime(0.1, now);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  osc2.connect(gain2);
  gain2.connect(masterGain);
  osc2.start(now);
  osc2.stop(now + 0.24);
}

// Sniper mine placed: short dull click
export function playMinePut() {
  recordSound('mine_place');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
  gain.gain.setValueAtTime(0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.12);
}

// Sniper mine sticks / counts down: short bright beep
export function playMineBeep() {
  recordSound('mine_beep');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1500, now);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.09);
}

// Sniper mine explodes: short, dry bang
export function playMineExplosion() {
  recordSound('mine_explosion');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(50, now + 0.2);
  gain.gain.setValueAtTime(0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.26);
}

// Sniper EMP: electric crackle (sawtooth falls, sine rises)
// Spore: soft pop
export function playSpore() {
  recordSound('spore');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.15);
}

// Shockwave: deep thump with a falling noise sweep
export function playShockwave() {
  recordSound('shockwave');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(35, now + 0.6);
  gain.gain.setValueAtTime(0.35, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.75);

  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(2200, now);
  osc2.frequency.exponentialRampToValueAtTime(200, now + 0.5);
  gain2.gain.setValueAtTime(0.08, now);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
  osc2.connect(gain2);
  gain2.connect(masterGain);
  osc2.start(now);
  osc2.stop(now + 0.55);
}

export function playEmp() {
  recordSound('emp');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1400, now);
  osc.frequency.exponentialRampToValueAtTime(120, now + 0.25);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.3);

  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(300, now);
  osc2.frequency.exponentialRampToValueAtTime(900, now + 0.15);
  gain2.gain.setValueAtTime(0.15, now);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  osc2.connect(gain2);
  gain2.connect(masterGain);
  osc2.start(now);
  osc2.stop(now + 0.22);
}

// Viper evasive roll: short, light whoosh (noise rises and falls) with a fast sine glissando
export function playRoll() {
  recordSound('roll');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.18;

  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(1.8, now);
      bandpass.frequency.setValueAtTime(900, now);
      bandpass.frequency.exponentialRampToValueAtTime(2600, now + duration * 0.5);
      bandpass.frequency.exponentialRampToValueAtTime(1000, now + duration);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.03, now);
      noiseGain.gain.linearRampToValueAtTime(0.25, now + duration * 0.35);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(masterGain);
      noiseSource.start(now);
      noiseSource.stop(now + duration);
    }
  } catch (e) {}

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + duration * 0.5);
  osc.frequency.exponentialRampToValueAtTime(400, now + duration);
  gain.gain.setValueAtTime(0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Viper near miss: very short, quiet hiss tick
export function playNearMiss() {
  recordSound('nearMiss');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const duration = 0.06;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1500, now);
  osc.frequency.exponentialRampToValueAtTime(2400, now + duration);
  gain.gain.setValueAtTime(0.035, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Viper kill combo reaches 5/10/20: short double tone, higher per tier (tier 1..3)
export function playCombo(tier = 1) {
  recordSound('combo', { tier });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const basis = 520 * Math.pow(1.26, Math.max(1, tier) - 1);
  [
    [basis, 0],
    [basis * 1.5, 0.06],
  ].forEach(([freq, offset]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(0.05, now + offset + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + offset);
    osc.stop(now + offset + 0.12);
  });
}

// Viper overdrive starts: rising triad
export function playOverdrive() {
  recordSound('overdrive');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  [
    [440, 0],
    [660, 0.07],
    [880, 0.14],
  ].forEach(([freq, offset]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(0.12, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.3);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + offset);
    osc.stop(now + offset + 0.32);
  });
}

// Gleve laser sweep: bright, singing blade tone with a short hiss of noise
export function playSweep(level = 1) {
  recordSound('sweep', { level });
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.25;

  // 1. Hiss: high-pass noise, faded in and out quickly
  try {
    const noiseBuf = getNoiseBuffer(ctx);
    if (noiseBuf) {
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(2500, now);
      highpass.frequency.exponentialRampToValueAtTime(5000, now + duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.02, now);
      noiseGain.gain.linearRampToValueAtTime(0.18, now + duration * 0.25);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(highpass);
      highpass.connect(noiseGain);
      noiseGain.connect(masterGain);

      noiseSource.start(now);
      noiseSource.stop(now + duration);
    }
  } catch (e) {}

  // 2. Blade: two slightly detuned triangle tones that glide upwards
  [0, 7].forEach(detune => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600 + level * 50 + detune, now);
    osc.frequency.exponentialRampToValueAtTime(1400 + level * 80 + detune, now + duration * 0.6);
    osc.frequency.exponentialRampToValueAtTime(900 + detune, now + duration);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration);
  });
}

// Crystalline ricochet ping when the reflector frigate bounces a player laser
export function playReflect() {
  recordSound('reflect');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.14;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1400, now);
  osc.frequency.exponentialRampToValueAtTime(2600, now + 0.04);
  osc.frequency.exponentialRampToValueAtTime(1100, now + duration);

  gain.gain.setValueAtTime(0.22, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Scrapyard turret charge-up whine when visor locks on
export function playTurretCharge() {
  recordSound('turretCharge');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.18;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(720, now + duration);
  gain.gain.setValueAtTime(0.04, now);
  gain.gain.linearRampToValueAtTime(0.14, now + duration * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Scrapyard laser gate warning double beep
export function playGateWarn() {
  recordSound('gateWarn');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  [0, 0.08].forEach(offset => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now + offset);
    gain.gain.setValueAtTime(0.1, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now + offset);
    osc.stop(now + offset + 0.05);
  });
}

// Scrapyard laser gate beam ignition buzz
export function playGateOn() {
  recordSound('gateOn');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.22;
  [190, 620].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.75, now + duration);
    gain.gain.setValueAtTime(idx === 0 ? 0.16 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration);
  });
}

// Scrapyard electromagnet activation hum
export function playMagnetHum() {
  recordSound('magnetHum');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.28;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(95, now);
  osc.frequency.linearRampToValueAtTime(125, now + duration * 0.5);
  osc.frequency.linearRampToValueAtTime(90, now + duration);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Scrapyard salvage drone kamikaze dive whistle
export function playDroneDive() {
  recordSound('droneDive');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.24;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(920, now);
  osc.frequency.exponentialRampToValueAtTime(310, now + duration);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Scrapyard tugboat low industrial horn on entry
export function playTugHorn() {
  recordSound('tugHorn');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.35;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(420, now);
  filter.connect(masterGain);

  [110, 114].forEach(freq => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.linearRampToValueAtTime(freq * 0.94, now + duration);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(filter);
    osc.start(now);
    osc.stop(now + duration);
  });
}

// Dock crane assembly bay opening hydraulic sound
export function playBayOpen() {
  recordSound('bayOpen');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.28;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(280, now + duration);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Dock crane enrage welding beam telegraph charge-up
export function playWeldCharge() {
  recordSound('weldCharge');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.35;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(980, now + duration);
  gain.gain.setValueAtTime(0.04, now);
  gain.gain.linearRampToValueAtTime(0.16, now + duration * 0.8);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

// Dock crane enrage welding beam sweep ignition
export function playWeldBeam() {
  recordSound('weldBeam');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.36;
  [140, 520].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + duration);
    gain.gain.setValueAtTime(idx === 0 ? 0.18 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration);
  });
}

// Dock crane arm throwing a scrap chunk
export function playScrapThrow() {
  recordSound('scrapThrow');
  if (isMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});

  const now = ctx.currentTime;
  const duration = 0.16;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(440, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + duration);
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}
