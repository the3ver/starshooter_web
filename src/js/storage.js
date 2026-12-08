// Everything the game stores in the browser (localStorage): key names and the highscore format.
// Players keep this data across versions. Renaming a key or changing the stored format loses or
// breaks it, so this file is listed in .claude/one-way-paths. tests/rules.spec.js allows
// localStorage only here.
export const STORAGE_KEYS = /** @type {const} */ ({
  lastSeenVersion: 'starshooter_last_seen_version',
  skipCutscene: 'starshooter_skip_cutscene',
  muted: 'starshooter_muted',
  touchControls: 'starshooter_touch_controls',
  winter: 'starshooter_winter',
});
/** @typedef {(typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS]} StorageKey only registered keys, checked by tsc */

// Highscore lists per normalized mode, each a JSON array of at most 10 entries
// {name, score, level, mode, ship, shipP1, shipP2?}. 'spaceShooterHighscores_coop' is the old key
// for co-op: read as fallback for coop_bot and still written for every multiplayer list.
const HIGHSCORE_KEYS = {
  single: 'spaceShooterHighscores',
  coop_bot: 'spaceShooterHighscores_bot',
  online: 'spaceShooterHighscores_online',
};
const LEGACY_COOP_HIGHSCORE_KEY = 'spaceShooterHighscores_coop';

/** @param {StorageKey} key */
export function readItem(key) {
  return localStorage.getItem(key);
}

/** @param {StorageKey} key @param {string} value */
export function writeItem(key, value) {
  localStorage.setItem(key, value);
}

/** @param {StorageKey} key */
export function removeItem(key) {
  localStorage.removeItem(key);
}

/** @param {string} normMode */
export function loadHighscores(normMode) {
  let hs = localStorage.getItem(HIGHSCORE_KEYS[normMode] || HIGHSCORE_KEYS.single);
  if (!hs && normMode === 'coop_bot') {
    hs = localStorage.getItem(LEGACY_COOP_HIGHSCORE_KEY);
  }
  return hs ? JSON.parse(hs) : [];
}

/** @param {string} normMode @param {object[]} list */
export function storeHighscores(normMode, list) {
  const json = JSON.stringify(list.slice(0, 10));
  localStorage.setItem(HIGHSCORE_KEYS[normMode] || HIGHSCORE_KEYS.single, json);
  if (normMode === 'coop_bot' || normMode === 'online') {
    localStorage.setItem(LEGACY_COOP_HIGHSCORE_KEY, json);
  }
}
