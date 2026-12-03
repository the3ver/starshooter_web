// DOM backend: building the elements per object kind (from the model fields, the same on host and online client).
// Every creator returns the element; display-dom.js attaches it to the playfield and draws it.
import { config, shipColors } from './state.js';

// Chain link (forward = down, as with the fighters): armor ring with an eye and side spikes;
// the head (larger) tapers to a point at the front
function getChainSvgHtml(isHead) {
  const spikes = `<path d="M1 15 L-3 13 L1 11 Z M29 15 L33 13 L29 11 Z M2 21 L-2 21 L3 18 Z M28 21 L32 21 L27 18 Z" fill="#c9ced6"/>`;
  if (isHead) {
    return `
      <svg class="ketten-koerper" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
          ${spikes}
          <path d="M3 8 Q15 0 27 8 L24 22 L15 31 L6 22 Z" fill="#8c4416"/>
          <path d="M6 9 Q15 3 24 9 L21 20 L15 27 L9 20 Z" fill="#d9822b"/>
          <path d="M11 20 L15 31 L19 20 Z" fill="#c9ced6"/>
          <circle cx="15" cy="13" r="4.5" fill="#2b0f05"/>
          <circle cx="16.3" cy="11.8" r="1.4" fill="#ffd27a"/>
      </svg>
    `;
  }
  return `
    <svg class="ketten-koerper" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
        ${spikes}
        <rect x="2" y="4" width="26" height="22" rx="9" fill="#7d8591"/>
        <rect x="4" y="6" width="22" height="18" rx="8" fill="#d9822b"/>
        <path d="M4 10 H26 M4 20 H26" stroke="#8c4416" stroke-width="2"/>
        <circle cx="15" cy="15" r="4" fill="#2b0f05"/>
        <circle cx="16.2" cy="14" r="1.2" fill="#ffd27a"/>
    </svg>
  `;
}

// Growths (forward = down, base on the rock = top): tentacle bloom with a cap (closed) and a glowing throat
// (class offen), horn tube, egg capsule
const GROWTH_SVG = {
  bloom: () => {
    let tentacle = '';
    for (let i = 0; i < 12; i++) {
      const w = (i * Math.PI * 2) / 12;
      const x = (15 + Math.cos(w) * 12).toFixed(1);
      const y = (16 + Math.sin(w) * 12).toFixed(1);
      tentacle += `<circle cx="${x}" cy="${y}" r="2.6" fill="#f1c40f" stroke="#8a5a00" stroke-width="0.8"/>`;
    }
    return `
      <svg class="gewaechs" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
        <path d="M10 0 Q15 8 20 0 Z" fill="#5a3a2a"/>
        ${tentacle}
        <circle cx="15" cy="16" r="10.5" fill="#a0391b"/>
        <circle class="bluete-mund" cx="15" cy="16" r="6" fill="#ffb347"/>
        <g class="bluete-kappe">
          <path d="M15 16 L5 9 Q8 5 13 6 Z M15 16 L25 9 Q22 5 17 6 Z M15 16 L5 23 Q8 27 13 26 Z M15 16 L25 23 Q22 27 17 26 Z" fill="#6e2410" stroke="#3a1206" stroke-width="0.8"/>
        </g>
      </svg>
    `;
  },
  funnel: () => `
    <svg class="gewaechs" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <path d="M11 0 L19 0 L25 21 Q15 30 5 21 Z" fill="#d9822b" stroke="#7a3b12" stroke-width="1"/>
      <path d="M8 9 Q15 12 22 9 M7 14 Q15 17 23 14 M6 19 Q15 22 24 19" stroke="#7a3b12" stroke-width="1.4" fill="none"/>
      <ellipse class="trichter-mund" cx="15" cy="23" rx="9" ry="4.5" fill="#3a1a08" stroke="#f0b36a" stroke-width="1"/>
    </svg>
  `,
  tube: () => `
    <svg class="gewaechs" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <path d="M9 0 L21 0 L26 20 Q15 31 4 20 Z" fill="#c0602a" stroke="#5a2410" stroke-width="1.2"/>
      <path d="M7 7 H23 M6 12 H24 M5 17 H25" stroke="#5a2410" stroke-width="1.6"/>
      <ellipse cx="15" cy="22" rx="10" ry="5" fill="#200a02" stroke="#f0b36a" stroke-width="1.2"/>
    </svg>
  `,
  larva: () => `
    <svg class="gewaechs" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <ellipse cx="15" cy="15" rx="9" ry="13" fill="#e8b04a" stroke="#7a4a10" stroke-width="1.2"/>
      <path d="M7 9 H23 M6 14 H24 M7 19 H23" stroke="#7a4a10" stroke-width="1.2"/>
      <circle cx="12" cy="25" r="1.6" fill="#200a02"/><circle cx="18" cy="25" r="1.6" fill="#200a02"/>
    </svg>
  `,
  capsule: () => `
    <svg class="gewaechs" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <ellipse cx="15" cy="16" rx="11" ry="13" fill="#b5a36a" stroke="#5e5230" stroke-width="1.4"/>
      <path d="M15 4 Q12 12 15 16 Q18 21 15 29" stroke="#5e5230" stroke-width="1" fill="none"/>
      <circle cx="10" cy="12" r="2" fill="#7d7040"/><circle cx="20" cy="19" r="2.4" fill="#7d7040"/>
      <ellipse cx="11" cy="9" rx="3" ry="1.6" fill="#efe3b0" opacity="0.7"/>
    </svg>
  `,
};

// Organic opponents (forward = down): spike chain (armored, spikes), ball chain (bubble links, links
// with a glowing bubble), crab (shell, claws, eye stalks, crawling legs), tentacler (bell, waving tentacles)
const SPIKES = Array.from({ length: 8 }, (_, i) => {
  const w = (i * Math.PI) / 4;
  const p = (r, d) => `${(15 + Math.cos(w + d) * r).toFixed(1)},${(15 + Math.sin(w + d) * r).toFixed(1)}`;
  return `<polygon points="${p(10, -0.28)} ${p(16.5, 0)} ${p(10, 0.28)}" fill="#c8cfa6" stroke="#3c4628" stroke-width="0.8"/>`;
}).join('');
const BIO_SVG = {
  spikeChain: isHead => `
    <svg class="ketten-koerper" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      ${SPIKES}
      <circle cx="15" cy="15" r="11" fill="#55633c" stroke="#2b3420" stroke-width="1.5"/>
      <path d="M6 12 Q15 7 24 12 M6 18 Q15 13 24 18" stroke="#8a9a64" stroke-width="2" fill="none"/>
      ${isHead ? '<path d="M9 22 L12 29 L14 22 Z M21 22 L18 29 L16 22 Z" fill="#e8e2c0"/><circle cx="11" cy="17" r="2.2" fill="#ffcf3a"/><circle cx="19" cy="17" r="2.2" fill="#ffcf3a"/>' : ''}
    </svg>`,
  ballChain: (isHead, isPod) => `
    <svg class="ketten-koerper" viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <ellipse cx="15" cy="15" rx="13" ry="12" fill="#5e3a86" stroke="#2a1640" stroke-width="1.5"/>
      <ellipse cx="15" cy="13" rx="9" ry="6" fill="#8d62c0" opacity="0.8"/>
      ${isPod ? '<circle class="kugel-blase" cx="15" cy="16" r="6.5" fill="#f4d8ff"/>' : ''}
      ${isHead ? '<path d="M8 22 Q15 32 22 22" fill="#2a1640"/><circle cx="10" cy="12" r="2.4" fill="#ffe680"/><circle cx="20" cy="12" r="2.4" fill="#ffe680"/>' : ''}
    </svg>`,
  crab: () => `
    <svg viewBox="0 0 34 34" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <g class="krabbe-beine" stroke="#7a2a10" stroke-width="2.2" stroke-linecap="round" fill="none">
        <path d="M8 12 L1 8 L-2 12 M7 17 L0 17 L-3 21 M8 22 L2 26 L0 31"/>
        <path d="M26 12 L33 8 L36 12 M27 17 L34 17 L37 21 M26 22 L32 26 L34 31"/>
      </g>
      <path d="M9 24 Q4 31 8 34 Q11 30 13 28 M25 24 Q30 31 26 34 Q23 30 21 28" fill="#e0683a" stroke="#7a2a10" stroke-width="1.2"/>
      <ellipse cx="17" cy="16" rx="11" ry="9" fill="#d0532a" stroke="#7a2a10" stroke-width="1.5"/>
      <circle cx="13" cy="13" r="1.8" fill="#f0a070"/><circle cx="21" cy="14" r="1.4" fill="#f0a070"/><circle cx="17" cy="10" r="1.2" fill="#f0a070"/>
      <path class="stielauge" d="M13 23 L11 29" stroke="#7a2a10" stroke-width="1.6"/>
      <path class="stielauge" d="M21 23 L23 29" stroke="#7a2a10" stroke-width="1.6"/>
      <circle cx="11" cy="30" r="2.6" fill="#fff6d8" stroke="#3a1206" stroke-width="0.8"/><circle cx="11" cy="30.6" r="1.2" fill="#1a0802"/>
      <circle cx="23" cy="30" r="2.6" fill="#fff6d8" stroke="#3a1206" stroke-width="0.8"/><circle cx="23" cy="30.6" r="1.2" fill="#1a0802"/>
    </svg>`,
  tentacler: () => `
    <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <g class="tentakel" stroke="#c48ae0" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.9">
        <path d="M7 14 Q5 22 8 30 Q6 36 9 40"/><path d="M11 15 Q10 24 12 32"/><path d="M15 15 Q16 25 14 36"/>
        <path d="M19 15 Q20 24 18 32"/><path d="M23 14 Q25 22 22 30 Q24 36 21 40"/>
      </g>
      <path class="schirm" d="M2 15 Q2 1 15 1 Q28 1 28 15 Q22 12 15 15 Q8 12 2 15 Z" fill="#9a4ec4" stroke="#4a1a66" stroke-width="1.2" opacity="0.92"/>
      <path d="M7 7 Q15 2 23 7" stroke="#e4c4f4" stroke-width="1.6" fill="none"/>
      <circle cx="11" cy="10" r="1.8" fill="#fff2a0"/><circle cx="19" cy="10" r="1.8" fill="#fff2a0"/>
    </svg>`,
};

// Scrapyard installations (forward = down, base on girder = top):
// turret (double barrel, glowing visor on .offen), laser gate emitter (with beam child drawn on left emitter),
// electromagnet (coils and pulsing field lines on .offen)
const INSTALLATION_SVG = {
  turret: () => `
    <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <polygon points="8,2 22,2 28,9 26,20 19,24 11,24 4,20 2,9" fill="#3a4958" stroke="#182028" stroke-width="1.4"/>
      <rect x="9" y="18" width="4" height="13" rx="1" fill="#7d8e9e" stroke="#182028" stroke-width="1"/>
      <rect x="17" y="18" width="4" height="13" rx="1" fill="#7d8e9e" stroke="#182028" stroke-width="1"/>
      <rect x="8.5" y="27" width="5" height="2.5" fill="#d08a2a"/>
      <rect x="16.5" y="27" width="5" height="2.5" fill="#d08a2a"/>
      <circle cx="15" cy="13" r="6.5" fill="#26313d" stroke="#5a7086" stroke-width="1.2"/>
      <circle class="geschuetz-visier" cx="15" cy="13" r="3.6" fill="#8a4a12"/>
      <circle cx="6.5" cy="7.5" r="1.1" fill="#7d8e9e"/>
      <circle cx="23.5" cy="7.5" r="1.1" fill="#7d8e9e"/>
    </svg>`,
  gate: () => `
    <div class="zaun-strahl"></div>
    <svg viewBox="0 0 26 26" style="position: absolute; width: 100%; height: 100%; overflow: visible; z-index: 2;">
      <rect x="4" y="0" width="18" height="10" rx="2" fill="#3a4958" stroke="#182028" stroke-width="1.3"/>
      <path d="M5 9 L9 22 L12 22 L10 10 Z M21 9 L17 22 L14 22 L16 10 Z" fill="#64788c" stroke="#182028" stroke-width="1"/>
      <rect x="6" y="2" width="14" height="3" fill="#e0a81e"/>
      <circle class="zaun-kern" cx="13" cy="13" r="4" fill="#6b1d1d" stroke="#182028" stroke-width="1"/>
    </svg>`,
  magnet: () => `
    <svg viewBox="0 0 32 32" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <g class="magnet-feld" fill="none" stroke="#7ec8ff" stroke-width="1.6" stroke-linecap="round">
        <path d="M8 29 Q16 37 24 29"/>
        <path d="M4 33 Q16 44 28 33" stroke-dasharray="4 3"/>
        <path d="M1 38 Q16 51 31 38" stroke-dasharray="3 4"/>
      </g>
      <rect x="5" y="1" width="22" height="11" rx="2" fill="#324150" stroke="#182028" stroke-width="1.4"/>
      <path d="M7 11 V23 Q7 27 11 27 H13 V17 H19 V27 H21 Q25 27 25 23 V11 Z" fill="#5a8fd0" stroke="#182028" stroke-width="1.3"/>
      <line x1="7" y1="15" x2="13" y2="15" stroke="#2c4d75" stroke-width="1.4"/>
      <line x1="7" y1="19" x2="13" y2="19" stroke="#2c4d75" stroke-width="1.4"/>
      <line x1="19" y1="15" x2="25" y2="15" stroke="#2c4d75" stroke-width="1.4"/>
      <line x1="19" y1="19" x2="25" y2="19" stroke="#2c4d75" stroke-width="1.4"/>
      <rect x="7" y="23" width="6" height="4" fill="#d94a38"/>
      <rect x="19" y="23" width="6" height="4" fill="#3a8ee6"/>
    </svg>`,
  drone: () => `
    <svg viewBox="0 0 24 24" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <polygon class="drohne-glut" points="8,3 12,-5 16,3" fill="#ff4d2e"/>
      <polygon points="12,23 2,8 6,3 18,3 22,8" fill="#c8d040" stroke="#252d36" stroke-width="1.4"/>
      <polygon points="12,19 6,9 18,9" fill="#465666"/>
      <circle class="drohne-kern" cx="12" cy="12" r="3" fill="#ffe866"/>
      <path d="M7 18 L5 23 M17 18 L19 23" stroke="#252d36" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`,
  tug: () => `
    <svg viewBox="0 0 36 36" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
      <path class="schlepper-kupplung" d="M18 3 L18 -9"/>
      <rect x="6" y="4" width="24" height="26" rx="3" fill="#324150" stroke="#182028" stroke-width="1.5"/>
      <rect x="3" y="9" width="4" height="14" rx="1" fill="#64788c" stroke="#182028" stroke-width="1"/>
      <rect x="29" y="9" width="4" height="14" rx="1" fill="#64788c" stroke="#182028" stroke-width="1"/>
      <rect x="9" y="8" width="18" height="13" rx="2" fill="#e0a030" stroke="#182028" stroke-width="1.2"/>
      <rect x="12" y="13" width="12" height="5" rx="1" fill="#87ceeb" stroke="#182028" stroke-width="1"/>
      <rect x="5" y="27" width="26" height="5" rx="1" fill="#e0a81e" stroke="#182028" stroke-width="1.2"/>
      <path d="M9 27 L12 32 M16 27 L19 32 M23 27 L26 32" stroke="#182028" stroke-width="2"/>
    </svg>`,
};

function getEnemySvgHtml(pattern = 'normal', hasShield = false, size = 30) {
  let shieldHtml = hasShield ? '<div class="feind-schild"></div>' : '';
  if (pattern === 'chain') return getChainSvgHtml(size >= 26);
  if (pattern === 'spikeChain') return BIO_SVG.spikeChain(size >= 26);
  if (pattern === 'ballChain') return BIO_SVG.ballChain(size >= 26, size === 24);
  if (pattern === 'crab' || pattern === 'tentacler') return BIO_SVG[pattern]();
  if (GROWTH_SVG[pattern]) return GROWTH_SVG[pattern]();
  if (INSTALLATION_SVG[pattern]) return INSTALLATION_SVG[pattern]();

  if (pattern === 'normal' || pattern === 'clingOn') {
    return `
      <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; z-index: 2;">
          <path d="M15 28 L2 10 L5 5 L15 8 L25 5 L28 10 Z" fill="#71368a"/>
          <path d="M15 30 L9 10 L15 3 L21 10 Z" fill="#9b59b6"/>
          <path d="M15 22 L12 14 L15 11 L18 14 Z" fill="#f1c40f"/>
          <rect x="13" y="0" width="4" height="4" fill="#7f8c8d"/>
      </svg>
      <div class="feind-flame" style="left: 13px;"></div>
      ${shieldHtml}
    `;
  } else if (pattern === 'stopAndGo') {
    return `
      <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; z-index: 2;">
          <rect x="5" y="8" width="20" height="15" fill="#d35400"/>
          <polygon points="5,23 25,23 15,30" fill="#e67e22"/>
          <polygon points="15,20 10,12 20,12" fill="#f1c40f"/>
          <rect x="10" y="0" width="4" height="8" fill="#7f8c8d"/>
          <rect x="16" y="0" width="4" height="8" fill="#7f8c8d"/>
      </svg>
      <div class="feind-flame" style="left: 10px; width: 4px;"></div>
      <div class="feind-flame" style="left: 16px; width: 4px;"></div>
      ${shieldHtml}
    `;
  } else if (pattern === 'crossfire') {
    return `
      <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; z-index: 2;">
          <polygon points="15,30 0,10 10,10 15,0 20,10 30,10" fill="#1abc9c"/>
          <polygon points="15,22 8,12 22,12" fill="#16a085"/>
          <polygon points="15,18 12,12 18,12" fill="#f1c40f"/>
      </svg>
      <div class="feind-flame" style="left: 13px;"></div>
      ${shieldHtml}
    `;
  } else if (pattern === 'swoop') {
    return `
      <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; z-index: 2;">
          <path d="M15 30 L0 5 L15 15 L30 5 Z" fill="#2ecc71"/>
          <path d="M15 25 L8 10 L22 10 Z" fill="#27ae60"/>
          <circle cx="15" cy="14" r="3" fill="#f1c40f"/>
          <rect x="13" y="0" width="4" height="6" fill="#7f8c8d"/>
      </svg>
      <div class="feind-flame" style="left: 13px;"></div>
      ${shieldHtml}
    `;
  } else if (pattern === 'hacker') {
    return `
      <svg viewBox="0 0 30 30" style="position: absolute; width: 100%; height: 100%; z-index: 2;">
          <polygon points="15,30 3,18 6,6 24,6 27,18" fill="#1e272e"/>
          <polygon points="15,26 7,17 9,9 21,9 23,17" fill="#39ff14" opacity="0.85"/>
          <circle cx="15" cy="15" r="4" fill="#1e272e"/>
          <circle cx="15" cy="15" r="2" fill="#39ff14"/>
          <line x1="8" y1="6" x2="5" y2="0" stroke="#7f8c8d" stroke-width="2"/>
          <line x1="22" y1="6" x2="25" y2="0" stroke="#7f8c8d" stroke-width="2"/>
      </svg>
      <div class="feind-flame" style="left: 13px;"></div>
    `;
  } else if (pattern === 'reflector') {
    return `
      <svg viewBox="0 0 36 36" style="position: absolute; width: 100%; height: 100%; z-index: 2; overflow: visible;">
          <polygon points="18,30 4,14 9,5 27,5 32,14" fill="#1b2838" stroke="#7fdbff" stroke-width="1.2"/>
          <polygon points="18,26 9,14 12,8 24,8 27,14" fill="#2b4c6f"/>
          <polygon points="18,21 13,13 18,9 23,13" fill="#7fdbff" opacity="0.85"/>
          <polygon points="18,17 15,13 18,11 21,13" fill="#e6faff"/>
          <rect x="11" y="2" width="3" height="4" fill="#7f8c8d"/>
          <rect x="22" y="2" width="3" height="4" fill="#7f8c8d"/>
          <path class="reflector-shield" d="M 3 23 Q 18 37 33 23" fill="none" stroke="#7fdbff" stroke-width="3" stroke-linecap="round"/>
      </svg>
      <div class="feind-flame" style="left: 11px; width: 3px;"></div>
      <div class="feind-flame" style="left: 22px; width: 3px;"></div>
    `;
  }
  return '';
}

// Eye of the island boss: lid (closed) over iris and pupil, class offen pulls the lid away
const EYE_SVG = `
  <svg viewBox="0 0 36 36" style="position: absolute; width: 100%; height: 100%; overflow: visible;">
    <ellipse cx="18" cy="18" rx="17" ry="14" fill="#5a2a12" stroke="#2b0f05" stroke-width="1.5"/>
    <ellipse cx="18" cy="18" rx="13" ry="10" fill="#f3e6c8"/>
    <circle class="auge-iris" cx="18" cy="19" r="7" fill="#d9822b"/>
    <circle cx="18" cy="19" r="3.5" fill="#1a0802"/>
    <circle cx="20" cy="16.5" r="1.5" fill="#fff"/>
    <path class="auge-lid" d="M1 18 Q18 0 35 18 Q18 34 1 18 Z" fill="#7a3b12" stroke="#2b0f05" stroke-width="1.2"/>
  </svg>
`;

// Dock crane boss (scrapyard): central assembly bay with overhead gantry beam (visual only, no hitbox),
// armored shutters opening on .offen to expose the reactor core, plus swinging crane arms; each part carries
// .kran-laser for the vertical welding-beam telegraph and enrage sweep
const CRANE_CORE_SVG = `
  <div class="kran-laser"></div>
  <svg viewBox="0 0 72 72" style="position: absolute; width: 100%; height: 100%; overflow: visible; z-index: 2;">
    <g class="kran-portal">
      <rect x="-240" y="-14" width="552" height="14" rx="2" fill="#26313d" stroke="#141b22" stroke-width="1.6"/>
      <rect x="-236" y="-11" width="544" height="4" fill="#46596b"/>
      <path d="M-210 -14 L-195 0 M-160 -14 L-145 0 M-110 -14 L-95 0 M-60 -14 L-45 0 M115 -14 L130 0 M165 -14 L180 0 M215 -14 L230 0 M265 -14 L280 0" stroke="#1b242e" stroke-width="3"/>
      <rect x="-236" y="-4" width="28" height="4" fill="#e0a81e"/>
      <rect x="280" y="-4" width="28" height="4" fill="#e0a81e"/>
    </g>
    <rect x="4" y="4" width="64" height="62" rx="4" fill="#324150" stroke="#182028" stroke-width="2"/>
    <rect x="10" y="10" width="52" height="48" rx="3" fill="#1b242e" stroke="#4e6275" stroke-width="1.4"/>
    <circle class="kran-kern" cx="36" cy="36" r="14" fill="#b84a18" stroke="#ffb347" stroke-width="2"/>
    <circle cx="36" cy="36" r="6" fill="#ffe6a3"/>
    <g class="bucht-klappe-links">
      <rect x="11" y="11" width="25" height="46" rx="2" fill="#4b5e70" stroke="#182028" stroke-width="1.4"/>
      <line x1="15" y1="20" x2="32" y2="20" stroke="#2c3a48" stroke-width="2"/>
      <line x1="15" y1="48" x2="32" y2="48" stroke="#2c3a48" stroke-width="2"/>
    </g>
    <g class="bucht-klappe-rechts">
      <rect x="36" y="11" width="25" height="46" rx="2" fill="#4b5e70" stroke="#182028" stroke-width="1.4"/>
      <line x1="40" y1="20" x2="57" y2="20" stroke="#2c3a48" stroke-width="2"/>
      <line x1="40" y1="48" x2="57" y2="48" stroke="#2c3a48" stroke-width="2"/>
    </g>
    <rect x="8" y="62" width="56" height="6" rx="1" fill="#e0a81e" stroke="#182028" stroke-width="1.2"/>
    <path d="M16 62 L21 68 M28 62 L33 68 M40 62 L45 68 M52 62 L57 68" stroke="#1b1f24" stroke-width="2.2"/>
  </svg>
`;

function craneArmSvg(isLeft) {
  const flip = isLeft ? '' : ' transform="translate(56 0) scale(-1 1)"';
  return `
    <div class="kran-laser"></div>
    <svg viewBox="0 0 56 56" style="position: absolute; width: 100%; height: 100%; overflow: visible; z-index: 2;">
      <g${flip}>
        <rect x="16" y="-8" width="24" height="14" rx="2" fill="#26313d" stroke="#182028" stroke-width="1.4"/>
        <rect x="10" y="6" width="36" height="22" rx="3" fill="#3a4c5e" stroke="#182028" stroke-width="1.6"/>
        <rect x="14" y="10" width="28" height="6" fill="#e0a81e"/>
        <path d="M19 10 L23 16 M27 10 L31 16 M35 10 L39 16" stroke="#1b1f24" stroke-width="2"/>
        <circle cx="28" cy="24" r="7" fill="#53687e" stroke="#182028" stroke-width="1.5"/>
        <circle cx="28" cy="24" r="3" fill="#d08a2a"/>
        <path d="M16 28 L10 44 L17 52 L22 48 L19 41 L23 31 Z" fill="#64788c" stroke="#182028" stroke-width="1.4"/>
        <path d="M40 28 L46 44 L39 52 L34 48 L37 41 L33 31 Z" fill="#64788c" stroke="#182028" stroke-width="1.4"/>
        <rect x="24" y="30" width="8" height="14" rx="1" fill="#26313d" stroke="#182028" stroke-width="1.2"/>
      </g>
    </svg>
  `;
}

function getBossSVGHtml(bType, bossColor, isLeft = true) {
  if (bType === 'eye') return EYE_SVG;
  if (bType === 'craneCore') return CRANE_CORE_SVG;
  if (bType === 'craneArm') return craneArmSvg(isLeft);
  let defs = `<defs>
    <radialGradient id='gMet' cx='50%' cy='30%' r='60%'><stop offset='0%' stop-color='#ffffff'/><stop offset='20%' stop-color='${bossColor}'/><stop offset='100%' stop-color='#222222'/></radialGradient>
    <radialGradient id='gSha' cx='50%' cy='20%' r='80%'><stop offset='0%' stop-color='${bossColor}'/><stop offset='70%' stop-color='#000000'/><stop offset='100%' stop-color='#000000'/></radialGradient>
    <filter id='glow' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='3' result='coloredBlur'/><feMerge><feMergeNode in='coloredBlur'/><feMergeNode in='SourceGraphic'/></feMerge></filter>
  </defs>`;

  if (bType === 1) {
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' style='position:absolute; width:100%; height:100%; z-index:2;'>${defs}
      <path d='M20 20 L80 20 L90 50 L70 90 L50 100 L30 90 L10 50 Z' fill='url(#gMet)' stroke='#f1c40f' stroke-width='2' stroke-linejoin='round'/>
      <path d='M22 22 L78 22 L87 49 L68 87 L50 96 L32 87 L13 49 Z' fill='none' stroke='rgba(255,255,255,0.6)' stroke-width='2'/>
      <path d='M30 30 L70 30 L75 50 L50 80 L25 50 Z' fill='#2c3e50' stroke='#34495e' stroke-width='2'/>
      <circle cx='50' cy='60' r='10' fill='#00ffff' filter='url(#glow)'/>
      <circle cx='50' cy='60' r='5' fill='#ffffff'/>
      <rect x='25' y='5' width='10' height='15' fill='#7f8c8d'/><rect x='65' y='5' width='10' height='15' fill='#7f8c8d'/>
    </svg><div class='boss-flame' style='left: 25%; top: -15%; width: 10%;'></div><div class='boss-flame' style='left: 65%; top: -15%; width: 10%;'></div>`;
  } else if (bType === 2) {
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' style='position:absolute; width:100%; height:100%; z-index:2;'>${defs}
      <path d='M10 30 L50 90 L90 30 L70 20 L50 35 L30 20 Z' fill='url(#gSha)' stroke='#3498db' stroke-width='2' stroke-linejoin='round'/>
      <path d='M14 32 L50 85 L86 32 L69 24 L50 39 L31 24 Z' fill='none' stroke='rgba(0,0,0,0.8)' stroke-width='3'/>
      <path d='M40 40 L50 80 L60 40 Z' fill='#1a252f'/>
      <circle cx='50' cy='65' r='8' fill='#e74c3c' filter='url(#glow)'/>
      <circle cx='50' cy='65' r='3' fill='#ffffff'/>
      <rect x='30' y='5' width='10' height='15' fill='#7f8c8d'/><rect x='60' y='5' width='10' height='15' fill='#7f8c8d'/>
    </svg><div class='boss-flame' style='left: 31%; top: -15%; width: 8%;'></div><div class='boss-flame' style='left: 61%; top: -15%; width: 8%;'></div>`;
  } else if (bType === 3) {
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' style='position:absolute; width:100%; height:100%; z-index:2;'>${defs}
      <polygon points='50,10 90,30 90,70 50,95 10,70 10,30' fill='url(#gMet)' stroke='#9b59b6' stroke-width='2' stroke-linejoin='round'/>
      <polygon points='50,14 86,32 86,68 50,91 14,68 14,32' fill='none' stroke='rgba(255,255,255,0.6)' stroke-width='2'/>
      <rect x='40' y='30' width='20' height='50' fill='#2c3e50' stroke='#34495e'/>
      <circle cx='30' cy='50' r='6' fill='#e74c3c' filter='url(#glow)'/>
      <circle cx='70' cy='50' r='6' fill='#e74c3c' filter='url(#glow)'/>
      <circle cx='50' cy='50' r='15' fill='#00ffff' opacity='0.3'/>
      <rect x='35' y='2' width='30' height='10' fill='#7f8c8d'/>
    </svg><div class='boss-flame' style='left: 37%; top: -15%; width: 26%;'></div>`;
  } else if (bType === 4) {
    return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' style='position:absolute; width:100%; height:100%; z-index:2;'>${defs}
      <rect x='10' y='20' width='80' height='60' rx='5' fill='url(#gSha)' stroke='#e67e22' stroke-width='3'/>
      <rect x='13' y='23' width='74' height='54' rx='3' fill='none' stroke='rgba(0,0,0,0.8)' stroke-width='3'/>
      <path d='M20 80 L50 95 L80 80 Z' fill='url(#gSha)' stroke='#e67e22' stroke-width='3'/>
      <rect x='20' y='30' width='60' height='40' fill='#1a252f'/>
      <circle cx='50' cy='50' r='15' fill='#e74c3c' filter='url(#glow)'/>
      <circle cx='50' cy='50' r='5' fill='#ffffff'/>
      <rect x='15' y='5' width='20' height='15' fill='#7f8c8d'/><rect x='65' y='5' width='20' height='15' fill='#7f8c8d'/>
    </svg><div class='boss-flame' style='left: 17%; top: -15%; width: 16%;'></div><div class='boss-flame' style='left: 67%; top: -15%; width: 16%;'></div>`;
  }
  return '';
}

// Powerup: frame and glow in p.color (game data), symbol per type, splitter as a crystal
const POWERUP_SYMBOL = {
  lives: '&hearts;',
  energy: 'E',
  pierce: '&uarr;',
  shield: 'O',
  laserWeapon: 'L',
  laser: 'L',
  missileWeapon: 'R',
  missile: 'R',
  bombWeapon: 'B',
  bomb: 'B',
  autolaser: 'A',
  superWeapon: 'S',
  shockwave: 'Z',
};

function setupPowerupVisuals(el, type, owner, color) {
  el.className = 'powerup';
  if (owner) {
    el.classList.add(`pu-owner-${owner}`);
  }
  const isSplitter = type === 'splitterRed' || type === 'splitterWhite';
  if (type === 'superWeapon') el.style.animation = 'superWaffePulse 0.3s infinite alternate';
  if (type === 'shockwave') el.classList.add('powerup-schockwelle');
  if (isSplitter) el.classList.add('powerup-splitter', type === 'splitterRed' ? 'splitter-rot' : 'splitter-weiss');

  if (!isSplitter) {
    el.style.border = `2px solid ${color}`;
    el.style.color = color;
    el.style.boxShadow = `0 0 10px ${color}, inset 0 0 5px ${color}`;
  } else {
    el.style.border = 'none';
    el.style.boxShadow = 'none';
  }

  let innerHtml;
  if (isSplitter) {
    const isRed = type === 'splitterRed';
    const fillColor = isRed ? '#ff4757' : '#ffffff';
    const strokeColor = isRed ? '#ffa502' : '#70a1ff';
    const facetColor = isRed ? 'rgba(255, 255, 255, 0.45)' : 'rgba(112, 161, 255, 0.5)';
    innerHtml = `
      <svg viewBox="0 0 20 26" class="splitter-shard-svg">
        <polygon points="2,22 17,2 8,25" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1.2" stroke-linejoin="round"/>
        <polygon points="17,2 8,25 6,14" fill="${facetColor}"/>
      </svg>
    `;
  } else {
    innerHtml = POWERUP_SYMBOL[type] || (type || 'P').substring(0, 1).toUpperCase();
  }
  if (owner) {
    innerHtml += `<span class="pu-owner-tag tag-${owner}">${owner.toUpperCase()}</span>`;
  }
  // eslint-disable-next-line no-unsanitized/property -- owner is 'p1'/'p2'/null (checked in applyGameStateSnapshot), type gives one character
  el.innerHTML = innerHtml;
}

function enemyElement(f) {
  const el = document.createElement('div');
  el.classList.add('feind-schiff');
  el.style.width = f.size + 'px';
  el.style.height = f.size + 'px';
  // eslint-disable-next-line no-unsanitized/property -- fixed enemy SVG templates, pattern is only compared
  el.innerHTML = getEnemySvgHtml(f.pattern, f.hasShield, f.size);
  if (['chain', 'spikeChain', 'ballChain'].includes(f.pattern)) {
    // Pulse phase from the id: consecutive links pulse offset (wave), the same on host and client
    const nr = parseInt(String(f.id).replace(/\D/g, ''), 10) || 0;
    el.style.setProperty('--puls-verzug', `${-(nr % 8) * 0.09}s`);
  }
  el.dataset.baseColor = f.color;
  // Until the state display lives in the backend, the logic removes the shield element via shieldEl
  f.shieldEl = f.hasShield ? el.querySelector('.feind-schild') : null;
  return el;
}

// Asteroid: gradient from color/color2, outline from form (points in percent), cracks except on magma chunks
// Surface from the id (the same on host and client): craters with a light edge and grain, glowing veins on magma
function asteroidTexture(a) {
  const random = rockRandom(a.id);
  let content = '';
  if (a.isIndestructible || a.isMagma) {
    const veins = 2 + Math.floor(random() * 3);
    for (let i = 0; i < veins; i++) {
      let x = 25 + random() * 50;
      let y = 25 + random() * 50;
      let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const angle = random() * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        const w = angle + (random() - 0.5) * 1.6;
        x += Math.cos(w) * 9;
        y += Math.sin(w) * 9;
        d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      content += `<path d="${d}" class="magma-ader"/>`;
    }
  } else {
    const crater = 2 + Math.floor(random() * 4);
    for (let i = 0; i < crater; i++) {
      const r = 5 + random() * 11;
      const cx = 22 + random() * 56;
      const cy = 22 + random() * 56;
      content +=
        `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * 0.85).toFixed(1)}" fill="rgba(0,0,0,0.3)"/>` +
        `<ellipse cx="${(cx + r * 0.18).toFixed(1)}" cy="${(cy + r * 0.2).toFixed(1)}" rx="${(r * 0.72).toFixed(1)}" ry="${(r * 0.6).toFixed(1)}" fill="rgba(0,0,0,0.25)"/>` +
        `<path d="M${(cx + r * 0.75).toFixed(1)} ${(cy + r * 0.3).toFixed(1)} A${r.toFixed(1)} ${(r * 0.85).toFixed(1)} 0 0 1 ${(cx - r * 0.3).toFixed(1)} ${(cy + r * 0.8).toFixed(1)}" stroke="rgba(255,255,255,0.22)" stroke-width="1.6" fill="none"/>`;
    }
    const grains = 6 + Math.floor(random() * 8);
    for (let i = 0; i < grains; i++) {
      const bright = random() < 0.5;
      content += `<circle cx="${(10 + random() * 80).toFixed(1)}" cy="${(10 + random() * 80).toFixed(1)}" r="${(0.8 + random() * 1.4).toFixed(1)}" fill="${bright ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.3)'}"/>`;
    }
  }
  return `<svg class="asteroid-textur" viewBox="0 0 100 100" preserveAspectRatio="none">${content}</svg>`;
}

function asteroidElement(a) {
  const el = document.createElement('div');
  el.classList.add('asteroid');
  if (a.isIndestructible) el.classList.add('unzerstoerbar');
  el.style.width = a.size + 'px';
  el.style.height = a.size + 'px';
  if (a.container) {
    el.classList.add('schrott-container');
    el.innerHTML = `
      <svg viewBox="0 0 44 44" style="position: absolute; width: 100%; height: 100%;">
        <rect x="1" y="1" width="42" height="42" rx="2" fill="#465666" stroke="#1a222b" stroke-width="2"/>
        <rect x="4" y="8" width="36" height="28" fill="#5e4b3a" stroke="#26313d" stroke-width="1.2"/>
        <path d="M10 8 V36 M16 8 V36 M22 8 V36 M28 8 V36 M34 8 V36" stroke="#3b2e23" stroke-width="1.6"/>
        <rect x="3" y="3" width="38" height="4" fill="#e0a81e"/>
        <path d="M8 3 L12 7 M18 3 L22 7 M28 3 L32 7 M36 3 L40 7" stroke="#1b1f24" stroke-width="2"/>
        <rect x="3" y="37" width="38" height="4" fill="#e0a81e"/>
        <path d="M8 37 L12 41 M18 37 L22 41 M28 37 L32 41 M36 37 L40 41" stroke="#1b1f24" stroke-width="2"/>
      </svg>`;
    a.crackEl = null;
    return el;
  }
  // Light top left, shadow side bottom right over the base gradient
  el.style.background =
    `radial-gradient(circle at 72% 78%, rgba(0, 0, 0, 0.42), transparent 58%), ` +
    `radial-gradient(circle at 30% 28%, ${a.color}, ${a.color2})`;
  el.dataset.baseColor = a.color;
  el.style.clipPath = `polygon(${a.form.map(([px, py]) => `${px.toFixed(1)}% ${py.toFixed(1)}%`).join(', ')})`;
  // eslint-disable-next-line no-unsanitized/method -- asteroid texture contains numbers only
  el.insertAdjacentHTML('beforeend', asteroidTexture(a));
  a.crackEl = null;
  if (!a.isIndestructible) {
    const crack = document.createElement('div');
    crack.classList.add('riss-layer');
    crack.style.backgroundImage = `url("${config.crackPattern[a.crack || 0]}")`;
    if (a.carriesPowerup) crack.style.opacity = '0.5';
    el.appendChild(crack);
    a.crackEl = crack;
  }
  return el;
}

function bossElement(b) {
  const el = document.createElement('div');
  el.classList.add('boss-schiff');
  // Eyes of the island boss sit fixed on the skeleton (no hover animation)
  if (b.bossType === 'eye') el.classList.add('boss-auge');
  const isCrane = b.bossType === 'craneCore' || b.bossType === 'craneArm';
  if (isCrane) el.classList.add('boss-kran');
  const isLeft = b.side ? b.side === 'l' : b.x + (b.size || 56) / 2 < config.playfieldWidth / 2;
  // eslint-disable-next-line no-unsanitized/property -- boss SVG with a locally computed color
  el.innerHTML = getBossSVGHtml(b.bossType, b.glowColor, isLeft);
  if (!isCrane) el.style.filter = `drop-shadow(0 10px 20px rgba(0,0,0,0.9)) drop-shadow(0 0 15px ${b.glowColor})`;
  el.style.width = b.size + 'px';
  el.style.height = b.size + 'px';
  return el;
}

function powerupElement(p) {
  const el = document.createElement('div');
  setupPowerupVisuals(el, p.type, p.owner, p.color);
  return el;
}

function laserElement(l) {
  const el = document.createElement('div');
  el.classList.add('laser-projektil');
  if (l.owner === 'p2') el.classList.add('laser-p2');
  if (l.reflected) el.classList.add('gleve-reflektiert');
  el.style.backgroundColor = l.color;
  el.style.boxShadow = `0 0 10px ${l.color}`;
  el.style.width = l.width + 'px';
  el.style.height = l.height + 'px';
  return el;
}

function missileElement(r) {
  const el = document.createElement('div');
  el.classList.add('raketen-projektil');
  if (r.tier >= 2) el.classList.add('rakete-lvl-2');
  if (r.homing) el.classList.add('rakete-homing');
  if (r.owner === 'p2') el.classList.add('rakete-p2');
  el.innerHTML = `
    <div class="rakete-sensor"></div>
    <div class="rakete-canards"></div>
    <div class="rakete-rumpf"></div>
    <div class="rakete-fluegel"></div>
    <div class="rakete-feuer"></div>
  `;
  return el;
}

// Player bomb; mini bombs (Jericho, tier 5) with lights closer together
function bombElement(b) {
  const el = document.createElement('div');
  el.classList.add('bomben-projektil', `bombe-lvl-${b.tier}`);
  if (b.isMini) el.classList.add('bombe-mini');
  if (b.owner === 'p2') el.classList.add('bombe-p2');
  const lights = b.isMini ? [3, 8, 13] : [4, 13, 22];
  // eslint-disable-next-line no-unsanitized/property -- internal bomb lights
  el.innerHTML = `
    <div class="bombe-aura"></div>
    <div class="bombe-body"></div>
    ${lights.map(top => `<div class="bombe-licht" style="top: ${top}px;"></div>`).join('')}
  `;
  const cadence = b.isMini ? '0.4s' : '1s';
  /** @type {NodeListOf<HTMLElement>} */ (el.querySelectorAll('.bombe-licht')).forEach(l => {
    l.style.animation = `bombeBlink ${cadence} infinite alternate`;
  });
  return el;
}

function classesElement(cls, html = '') {
  return () => {
    const el = document.createElement('div');
    el.classList.add(cls);
    // eslint-disable-next-line no-unsanitized/property -- internal HTML constants
    el.innerHTML = html;
    return el;
  };
}

const BOSS_MISSILE_HTML = `
  <svg viewBox="0 0 14 24" style="width: 100%; height: 100%;">
    <path d="M7 0 L12 8 L11 20 L3 20 L2 8 Z" fill="#c0392b" stroke="#e74c3c" stroke-width="1"/>
    <polygon points="7,1 11,8 3,8" fill="#e67e22"/>
    <polygon points="2,14 0,22 3,20" fill="#d35400"/>
    <polygon points="12,14 14,22 11,20" fill="#d35400"/>
    <circle cx="7" cy="11" r="1.5" fill="#f1c40f"/>
  </svg>
  <div class="boss-rakete-flame"></div>
`;

const BOSS_BOMB_HTML = `
  <div class="boss-bombe-aura"></div>
  <div class="boss-bombe-body"></div>
  <div class="boss-bombe-core"></div>
`;

// Gleve blade wave: white crescent with a glow in the ship color
function waveElement(w) {
  const el = document.createElement('div');
  el.classList.add('gleve-welle');
  el.style.width = w.width + 'px';
  el.style.height = w.height + 'px';
  el.style.boxShadow = `0 -2px 6px #ffffff, 0 -3px 12px ${w.color}`;
  el.style.borderTopColor = '#ffffff';
  el.style.filter = `drop-shadow(0 0 4px ${w.color})`;
  return el;
}

const PARTICLE_CLASS = {
  spark: 'partikel',
  gleveFlash: 'gleve-blitz',
  gleveAfterimage: 'gleve-nachbild',
  viperAfterimage: 'viper-nachbild',
  nearMissPlus: 'viper-nearmiss-plus',
};

// Dropped missile launcher (spins away)
function launcherElement() {
  const el = document.createElement('div');
  el.classList.add('werfer-pod', 'werfer-abgeworfen');
  el.style.position = 'absolute';
  el.style.width = '7px';
  el.style.height = '16px';
  el.style.zIndex = '6';
  el.innerHTML = `
    <div class="werfer-body" style="border-color: #e67e22; box-shadow: 0 0 8px #e67e22;">
      <div class="werfer-nozzle" style="background:#333;"></div>
      <div class="werfer-core" style="background:#e74c3c;"></div>
    </div>
  `;
  return el;
}

// Gleve: circular sector above the sweep origin (length = radius, arc in degrees)
function fanElement(p) {
  const el = document.createElement('div');
  el.classList.add('gleve-faecher');
  el.style.width = p.length * 2 + 'px';
  el.style.height = p.length + 'px';
  el.style.borderRadius = `${p.length}px ${p.length}px 0 0`;
  el.style.background = `conic-gradient(from ${-p.arc / 2}deg at 50% 100%, ${p.color}99 0deg, rgba(255, 255, 255, 0.6) ${p.arc / 2}deg, ${p.color}99 ${p.arc}deg, transparent ${p.arc}deg)`;
  return el;
}

function particleElement(p) {
  if (p.sort === 'launcher') return launcherElement();
  if (p.sort === 'gleveFan') return fanElement(p);
  const el = document.createElement('div');
  el.classList.add(PARTICLE_CLASS[p.sort || 'spark']);
  if (p.color) el.style.backgroundColor = p.color;
  if (p.size) {
    el.style.width = p.size + 'px';
    el.style.height = p.size + 'px';
  }
  if (p.glow) el.style.boxShadow = `0 0 5px ${p.color}`;
  if (p.sort === 'nearMissPlus') el.textContent = '+';
  return el;
}

// Effects with a lifetime (arrays.effects): circle around the center, grows up to scale and fades out
const BOMB_WAVE_COLOR = {
  '#00ffff': 'rgba(0, 255, 255, 0.4)',
  '#9b59b6': 'rgba(155, 89, 182, 0.4)',
  '#f1c40f': 'rgba(241, 196, 15, 0.45)',
};

export const EFFECT_STYLE = {
  bombWave: {
    background: e => BOMB_WAVE_COLOR[e.color] || 'rgba(231, 76, 60, 0.4)',
    shadow: e => `0 0 45px ${e.color}`,
    scale: 1.2,
  },
  bombWave2: { background: () => 'rgba(155, 89, 182, 0.3)', shadow: () => '0 0 30px #9b59b6', scale: 1.3 },
  missileWave: {
    cls: 'schockwelle',
    background: () => 'rgba(231, 76, 60, 0.4)',
    shadow: () => '0 0 20px #e74c3c',
    scale: 1.2,
  },
  bossWave: {
    cls: 'boss-shockwave',
    background: () => 'rgba(231, 76, 60, 0.45)',
    shadow: () => '0 0 30px #e74c3c',
    scale: 1.25,
  },
};

// Sniper effects: class (look in style.css), drawEffect computes size and opacity per kind
const SNIPER_EFFECT_CLASS = {
  sniperBeam: 'sniper-strahl',
  sniperBlastWave: 'sniper-druckwelle',
  sniperMineExplosion: 'sniper-mine-explosion',
  sniperEmp: 'sniper-emp',
  shockwave: 'schockwelle-ring',
};

// Beam: height = length, tip at the ship nose (x/y), rotation around the start point, triple glow from glow (0..1)
function sniperBeamElement(e) {
  const el = document.createElement('div');
  el.classList.add('sniper-strahl');
  el.style.height = e.length + 'px';
  el.style.top = e.y - e.length + 'px';
  el.style.width = e.width + 'px';
  el.style.left = e.x - e.width / 2 + 'px';
  el.style.transform = `rotate(${e.angle}deg)`;
  el.style.boxShadow = `0 0 ${4 + 6 * e.glow}px #ffffff, 0 0 ${8 + 10 * e.glow}px ${e.color}, 0 0 ${14 + 18 * e.glow}px ${e.color}`;
  return el;
}

function effectElement(e) {
  if (e.kind === 'sniperBeam') return sniperBeamElement(e);
  if (SNIPER_EFFECT_CLASS[e.kind]) {
    const ring = document.createElement('div');
    ring.classList.add(SNIPER_EFFECT_CLASS[e.kind]);
    ring.style.left = e.x + 'px';
    ring.style.top = e.y + 'px';
    ring.style.width = '0px';
    ring.style.height = '0px';
    return ring;
  }
  const style = EFFECT_STYLE[e.kind];
  if (!style) throw new Error(`unknown effect kind for the display: ${e.kind}`);
  const el = document.createElement('div');
  if (style.cls) el.classList.add(style.cls);
  Object.assign(el.style, {
    position: 'absolute',
    width: e.radius * 2 + 'px',
    height: e.radius * 2 + 'px',
    borderRadius: '50%',
    backgroundColor: style.background(e),
    boxShadow: style.shadow(e),
    zIndex: '9',
    pointerEvents: 'none',
  });
  return el;
}

// Rock look modeled after Xenon: flat, stacked stone plates in lavender gray, edges made of protruding
// plate ends, plus wormholes (round-rimmed tube openings) and embedded balls.
// The plate pattern lies once invisibly in the document (#fels-defs, fill: url(#fels-steine)); pattern height 40 =
// SEGMENT_HEIGHT, so the rows continue across segment borders. Everything random (edge steps, holes) comes
// from the segment id, so host and online client draw the same picture.
const ROCK_PATTERN_WIDTH = 96;
const ROCK_ROW = 20; // Plate height including the joint (two rows per segment)
// Plates per row: [start, width]; rows offset against each other, overflows are mirrored at the pattern edge
const ROCK_ROWS = [
  [
    [0, 41],
    [42, 31],
    [74, 22],
  ],
  [
    [-14, 36],
    [23, 45],
    [69, 41],
  ],
];

// Bulging plate: dark base, body, bright top with a gloss stroke, shadow at the bottom
function rockPlate(x, y, w) {
  const h = ROCK_ROW - 1.5;
  return (
    `<rect x="${x}" y="${y + 1}" width="${w}" height="${h}" rx="8" fill="#45426a"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h - 2}" rx="8" fill="#7b78a2"/>` +
    `<rect x="${x + 3}" y="${y + 1.5}" width="${w - 6}" height="6" rx="3" fill="#a6a4ca"/>` +
    `<rect x="${x + 7}" y="${y + 2.5}" width="${Math.max(4, w * 0.35)}" height="2" rx="1" fill="#d4d2ee"/>` +
    `<rect x="${x + 3}" y="${y + h - 6.5}" width="${w - 6}" height="4" rx="2" fill="#5b5882"/>`
  );
}

function secureRockDefs() {
  if (document.getElementById('fels-defs')) return;
  let plates = '';
  ROCK_ROWS.forEach((row, k) => {
    for (const [x, w] of row) {
      for (const shift of [0, -ROCK_PATTERN_WIDTH, ROCK_PATTERN_WIDTH]) {
        const xs = x + shift;
        if (xs + w > 0 && xs < ROCK_PATTERN_WIDTH) plates += rockPlate(xs, k * ROCK_ROW, w);
      }
    }
  });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'fels-defs';
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  // eslint-disable-next-line no-unsanitized/property -- constant rock and girder pattern definitions
  svg.innerHTML = `<defs>
    <pattern id="fels-steine" width="${ROCK_PATTERN_WIDTH}" height="40" patternUnits="userSpaceOnUse">
      <rect width="${ROCK_PATTERN_WIDTH}" height="40" fill="#2a2740"/>${plates}
    </pattern>
    <pattern id="fels-stahl" width="40" height="40" patternUnits="userSpaceOnUse">
      <rect width="40" height="40" fill="#1a222b"/>
      <rect x="1" y="1" width="38" height="38" fill="#324150"/>
      <line x1="1" y1="2" x2="39" y2="2" stroke="#53687e" stroke-width="1.5"/>
      <line x1="1" y1="38.5" x2="39" y2="38.5" stroke="#1d2732" stroke-width="1.5"/>
      <line x1="20" y1="1" x2="20" y2="39" stroke="#24303c" stroke-width="1"/>
      <line x1="2" y1="20" x2="38" y2="20" stroke="#24303c" stroke-width="1"/>
      <circle cx="5.5" cy="5.5" r="1.6" fill="#1b242e"/><circle cx="5" cy="5" r="1.1" fill="#6d8399"/>
      <circle cx="34.5" cy="5.5" r="1.6" fill="#1b242e"/><circle cx="34" cy="5" r="1.1" fill="#6d8399"/>
      <circle cx="5.5" cy="34.5" r="1.6" fill="#1b242e"/><circle cx="5" cy="34" r="1.1" fill="#6d8399"/>
      <circle cx="34.5" cy="34.5" r="1.6" fill="#1b242e"/><circle cx="34" cy="34" r="1.1" fill="#6d8399"/>
    </pattern>
    <pattern id="traeger-warn" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="14" height="14" fill="#1b1f24"/>
      <rect width="7" height="14" fill="#e0a81e"/>
    </pattern>
    <radialGradient id="fels-ei" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#f0a860"/><stop offset="55%" stop-color="#b8602a"/><stop offset="100%" stop-color="#5a2208"/>
    </radialGradient>
  </defs>`;
  document.body.appendChild(svg);
}

// Deterministic random numbers from the segment id (mulberry32 on a simple text hash)
function rockRandom(id) {
  let a = 0;
  for (const c of String(id)) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stepped edge: one vertical piece per plate row, shifted forward or back by up to 6 px (plate ends).
// x0/x1 = edge top/bottom, direction = +1 if the rock lies right of the edge (the offset then points left).
function tierEdge(x0, x1, h, random, direction) {
  const points = [];
  const rows = 2;
  for (let k = 0; k < rows; k++) {
    const yo = (k * h) / rows;
    const yu = ((k + 1) * h) / rows;
    const t = (k + 0.5) / rows;
    const x = x0 + (x1 - x0) * t - direction * (random() - 0.5) * 12;
    points.push([+x.toFixed(1), +yo.toFixed(1)], [+x.toFixed(1), +yu.toFixed(1)]);
  }
  return points;
}

// Wormholes and balls in a rock area: left/right bound the area (without the edge zone)
function wormholes(left, right, h, random) {
  const width = right - left;
  if (width < 30) return '';
  let svg = '';
  const count = Math.floor(random() * (width > 90 ? 3 : 2));
  for (let i = 0; i < count; i++) {
    const r = 5 + random() * 3.5;
    const cx = left + r + 2 + random() * (width - 2 * r - 4);
    const cy = 8 + random() * (h - 16);
    if (random() < 0.65) {
      // Tube opening: dark rim, orange bulge, black hole with a light edge
      svg +=
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r + 1.5).toFixed(1)}" fill="#3a1a08"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="#c0682a" class="wurmloch"/>` +
        `<circle cx="${(cx + 0.6).toFixed(1)}" cy="${(cy + 0.8).toFixed(1)}" r="${(r * 0.55).toFixed(1)}" fill="#160602"/>` +
        `<path d="M${(cx - r * 0.7).toFixed(1)} ${(cy - r * 0.35).toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${(cx + r * 0.4).toFixed(1)} ${(cy - r * 0.8).toFixed(1)}" stroke="#f0b070" stroke-width="1.4" fill="none"/>`;
    } else {
      // embedded ball (egg) with a shadow rim
      svg +=
        `<circle cx="${(cx + 1).toFixed(1)}" cy="${(cy + 1.5).toFixed(1)}" r="${r.toFixed(1)}" fill="#1e1a30"/>` +
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#fels-ei)" class="fels-kugel"/>`;
    }
  }
  return svg;
}

// Girder hazard stripe along an inner edge: inset points into the steel body (+right, -left)
function girderStripe(x0, x1, h, inset) {
  const pts = [
    [x0, 0],
    [x1, h],
    [x1 + inset, h],
    [x0 + inset, 0],
  ]
    .map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`)
    .join(' ');
  return `<polygon class="traeger-streifen" points="${pts}"/>`;
}

// Orange position lights embedded in wide steel girder sections (deterministic from segment id)
function girderLights(left, right, h, random) {
  const width = right - left;
  if (width < 22 || random() >= 0.55) return '';
  const cx = left + 7 + random() * (width - 14);
  const cy = 9 + random() * (h - 18);
  return (
    `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.6" fill="#182028"/>` +
    `<circle class="traeger-licht" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.2"/>`
  );
}

// Rock segment: full field width, height 41 px (1 px overlap against seams); wall left/right and island
// as areas between profile top (y = 0) and bottom (y = 40). Rock with a stepped edge and wormholes,
// bone (island boss) smooth with a rib, marrow strand and node edge, girder (scrapyard) straight steel
// with rivets, hazard stripes, optional cross-strut bar, and orange position lights.
function rockElement(s) {
  secureRockDefs();
  const b = config.playfieldWidth;
  const h = 41;
  const { top: o, bottom: u } = s;
  const random = rockRandom(s.id);
  const pts = points => points.map(p => p.join(',')).join(' ');
  const bone = !!(o.bone || u.bone);
  const girder = !bone && !!(o.girder || u.girder);
  const strut = girder && !!(o.strut || u.strut);
  const wallClass = bone ? 'fels-knochen' : girder ? 'fels-traeger' : 'fels-wand';
  const area = points => `<polygon class="${wallClass}" points="${pts(points)}"/>`;
  const edge = points =>
    `<polyline class="fels-kante" points="${pts(points)}"/>` +
    (bone ? `<polyline class="fels-knoten" points="${pts(points)}"/>` : '');
  // Edge from top (x0) to bottom (x1): stepped for rock, straight for bone and girder
  const edgesPoints = (x0, x1, direction) =>
    bone || girder
      ? [
          [x0, 0],
          [x1, h],
        ]
      : tierEdge(x0, x1, h, random, direction);
  const stripeWidth = 6;
  let svg = '';
  let decor = '';
  if (o.l > 0 || u.l > 0) {
    const k = edgesPoints(o.l, u.l, -1);
    svg += area([[0, 0], ...k, [0, h]]);
    if (girder) {
      const minW = Math.min(o.l, u.l);
      if (minW >= stripeWidth * 2) decor += girderStripe(o.l, u.l, h, -stripeWidth);
      if (strut && minW >= 18)
        decor += `<line class="traeger-strebe" x1="4" y1="${h / 2}" x2="${minW - stripeWidth - 2}" y2="${h / 2}"/>`;
      decor += girderLights(4, minW - stripeWidth - 2, h, random);
    } else if (!bone) {
      decor += wormholes(4, Math.min(o.l, u.l) - 10, h, random);
    }
    svg += edge(k);
  }
  if (o.r > 0 || u.r > 0) {
    const k = edgesPoints(b - o.r, b - u.r, 1);
    svg += area([[b, 0], ...k, [b, h]]);
    if (girder) {
      const minW = Math.min(o.r, u.r);
      if (minW >= stripeWidth * 2) decor += girderStripe(b - o.r, b - u.r, h, stripeWidth);
      if (strut && minW >= 18)
        decor += `<line class="traeger-strebe" x1="${b - minW + stripeWidth + 2}" y1="${h / 2}" x2="${b - 4}" y2="${h / 2}"/>`;
      decor += girderLights(b - minW + stripeWidth + 2, b - 4, h, random);
    } else if (!bone) {
      decor += wormholes(b - Math.min(o.r, u.r) + 10, b - 4, h, random);
    }
    svg += edge(k);
  }
  if (o.ib > 0 || u.ib > 0) {
    const left = edgesPoints(o.inner - o.ib / 2, u.inner - u.ib / 2, 1);
    const right = edgesPoints(o.inner + o.ib / 2, u.inner + u.ib / 2, -1);
    svg += area([...left, ...right.slice().reverse()]);
    if (bone) {
      const m = h / 2;
      const ml = (left[0][0] + left.at(-1)[0]) / 2;
      const mr = (right[0][0] + right.at(-1)[0]) / 2;
      svg += `<path class="knochen-rippe" d="M${ml + 4} ${m} Q${(ml + mr) / 2} ${m + 7} ${mr - 4} ${m}"/>`;
      // Marrow strand in the middle of the spine (the island boss is always centered), not in the island center
      svg += `<line class="knochen-mark" x1="${b / 2}" y1="0" x2="${b / 2}" y2="${h}"/>`;
    } else if (girder) {
      const minW = Math.min(o.ib, u.ib);
      if (minW >= stripeWidth * 3) {
        decor += girderStripe(o.inner - o.ib / 2, u.inner - u.ib / 2, h, stripeWidth);
        decor += girderStripe(o.inner + o.ib / 2, u.inner + u.ib / 2, h, -stripeWidth);
      }
      const inside = Math.max(o.inner - o.ib / 2, u.inner - u.ib / 2) + stripeWidth + 2;
      const outside = Math.min(o.inner + o.ib / 2, u.inner + u.ib / 2) - stripeWidth - 2;
      if (strut && outside - inside >= 10)
        decor += `<line class="traeger-strebe" x1="${inside}" y1="${h / 2}" x2="${outside}" y2="${h / 2}"/>`;
      decor += girderLights(inside, outside, h, random);
    } else {
      const inside = Math.max(o.inner - o.ib / 2, u.inner - u.ib / 2) + 10;
      const outside = Math.min(o.inner + o.ib / 2, u.inner + u.ib / 2) - 10;
      decor += wormholes(inside, outside, h, random);
    }
    svg += edge(left) + edge(right);
  }
  const el = document.createElement('div');
  el.className = 'fels-segment';
  el.style.width = b + 'px';
  el.style.height = h + 'px';
  // eslint-disable-next-line no-unsanitized/property -- rock segment SVG from profile numbers
  el.innerHTML = `<svg width="${b}" height="${h}" viewBox="0 0 ${b} ${h}">${svg}${decor}</svg>`;
  return el;
}

export const CREATOR = {
  rock: rockElement,
  particles: particleElement,
  star: s => {
    const el = document.createElement('div');
    el.className = 'stern';
    el.style.width = s.size + 'px';
    el.style.height = s.size + 'px';
    return el;
  },
  enemy: enemyElement,
  asteroid: asteroidElement,
  boss: bossElement,
  powerup: powerupElement,
  laser: laserElement,
  missile: missileElement,
  bomb: bombElement,
  // Spore (growth): round, glowing ball; turretShot (scrapyard): heavy orange bolt
  enemyLaser: l => {
    const el = document.createElement('div');
    el.classList.add(l.spore ? 'spore' : l.turretShot ? 'geschuetz-schuss' : 'feind-laser');
    return el;
  },
  bossLaser: classesElement('boss-laser'),
  bossMissile: classesElement('boss-rakete', BOSS_MISSILE_HTML),
  bossBomb: classesElement('boss-bombe', BOSS_BOMB_HTML),
  hackProjectile: classesElement('hack-projektil'),
  gleveWave: waveElement,
  effect: effectElement,
  sniperGrenade: classesElement('sniper-granate'),
  sniperMine: m => {
    const el = document.createElement('div');
    el.classList.add('sniper-mine', 'sniper-mine-' + m.pKey);
    return el;
  },
};

// Ship SVG by model and color (game, hangar preview, cutscene)
export function getShipSvgContent(model, colorId) {
  const c = shipColors[colorId] || shipColors.red;
  if (model === 'phantom') {
    return `
      <!-- Phantom-NX: Forward-Swept Outer Wings -->
      <path d="M15 8 L2 2 L0 18 L6 26 L10 22 L15 25 L20 22 L24 26 L30 18 L28 2 Z" fill="${c.sec}"/>
      <!-- Twin-Nose & Armored Fuselage -->
      <path d="M10 2 L10 18 L15 27 L20 18 L20 2 L17 12 L15 6 L13 12 Z" fill="${c.prim}"/>
      <!-- Twin Cockpit Visors -->
      <polygon points="11,6 13,11 11,14 9,10" fill="#87CEEB"/>
      <polygon points="19,6 17,11 19,14 21,10" fill="#87CEEB"/>
      <!-- Energy Core -->
      <polygon points="15,13 17,17 15,21 13,17" fill="${c.accent}"/>
      <!-- Thruster Nozzles -->
      <rect x="5" y="24" width="4" height="4" fill="#7f8c8d"/>
      <rect x="21" y="24" width="4" height="4" fill="#7f8c8d"/>
    `;
  }
  if (model === 'gleve') {
    return `
      <!-- Gleve-MR: Manta-Fluegel -->
      <path d="M15 6 Q5 6 1 18 Q8 16 11 22 L15 26 L19 22 Q22 16 29 18 Q25 6 15 6 Z" fill="${c.sec}"/>
      <!-- Kopfflossen -->
      <path d="M10 7 L8 1 L12 6 Z" fill="${c.accent}"/>
      <path d="M20 7 L22 1 L18 6 Z" fill="${c.accent}"/>
      <!-- Rumpf -->
      <path d="M15 6 L12 13 L15 24 L18 13 Z" fill="${c.prim}"/>
      <!-- Cockpit -->
      <path d="M15 10 L13.6 13 L15 15 L16.4 13 Z" fill="#87CEEB"/>
      <!-- Triebwerk -->
      <rect x="13" y="24" width="4" height="4" fill="#7f8c8d"/>
    `;
  }
  if (model === 'sniper') {
    return `
      <!-- Spectre-SR: Railgun -->
      <rect x="11" y="0" width="2" height="15" fill="#7f8c8d"/>
      <rect x="17" y="0" width="2" height="15" fill="#7f8c8d"/>
      <rect x="12.5" y="1" width="5" height="1.5" fill="${c.accent}"/>
      <rect x="12.5" y="5" width="5" height="1.5" fill="${c.accent}" opacity="0.7"/>
      <path d="M15 10 L9 14 L1 20 L3 24 L10 21 L15 27 L20 21 L27 24 L29 20 L21 14 Z" fill="${c.sec}"/>
      <path d="M15 12 L12 17 L15 25 L18 17 Z" fill="${c.prim}"/>
      <path d="M15 15 L13.8 18 L15 20 L16.2 18 Z" fill="#87CEEB"/>
      <rect x="9" y="22" width="3" height="4" fill="#7f8c8d"/>
      <rect x="18" y="22" width="3" height="4" fill="#7f8c8d"/>
    `;
  }
  // Default: Viper-X Interceptor
  return `
    <!-- Viper-X: Delta Wings -->
    <path d="M15 2 L2 20 L5 25 L15 22 L25 25 L28 20 Z" fill="${c.sec}"/>
    <!-- Main Fuselage -->
    <path d="M15 0 L9 20 L15 27 L21 20 Z" fill="${c.prim}"/>
    <!-- Cockpit -->
    <path d="M15 8 L12 16 L15 19 L18 16 Z" fill="#87CEEB"/>
    <!-- Engine Nozzles -->
    <rect x="7" y="23" width="4" height="4" fill="#7f8c8d"/>
    <rect x="19" y="23" width="4" height="4" fill="#7f8c8d"/>
  `;
}
