// Winter look (snowfall over the playfield, snow caps and frost on the panels), purely visual and local.
// Setting in the controls dialog: 'auto' (December to February), 'on' or 'off', stored in the browser.
// Online games are not affected: each player chooses the look for themselves.
import { STORAGE_KEYS, readItem, writeItem, removeItem } from './storage.js';
const WINTER_SETTING_KEY = STORAGE_KEYS.winter;
const WINTER_SETTING_LABEL = { auto: 'AUTO', on: 'AN', off: 'AUS' };

export function winterSetting() {
  let value = null;
  try {
    value = readItem(WINTER_SETTING_KEY);
  } catch (e) {}
  return value === 'on' || value === 'off' ? value : 'auto';
}

// Winter time: 1 December to the end of February (local date)
export function isWinterSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || month === 0 || month === 1;
}

export function winterActive(date = new Date()) {
  const setting = winterSetting();
  if (setting !== 'auto') return setting === 'on';
  return isWinterSeason(date);
}

// Sets the class 'winter' on <body> (CSS shows #schnee and the frost) and the button label
export function applyWinter() {
  document.body.classList.toggle('winter', winterActive());
  const btn = document.getElementById('btn-winter');
  if (btn) btn.textContent = 'WINTER-LOOK: ' + WINTER_SETTING_LABEL[winterSetting()];
}

// AUTO -> AN -> AUS -> AUTO
export function cycleWinterSetting() {
  const next = { auto: 'on', on: 'off', off: 'auto' }[winterSetting()];
  try {
    if (next === 'auto') removeItem(WINTER_SETTING_KEY);
    else writeItem(WINTER_SETTING_KEY, next);
  } catch (e) {}
  applyWinter();
}
