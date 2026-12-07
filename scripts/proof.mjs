// Screenshot of the running game from the player's view, as evidence for a PR:
//   npm run proof -- [url-path] [--keys w,Space,...] [--name file]
// Starts the game server on the port of this working tree (webserver.config.js), opens the page in
// headless Chromium (1280x800) as a returning player (current version seen, so no "what's new"
// dialog), presses the given keys one after another (Playwright key names, 400 ms apart) and saves
// proof/<name>.png. For longer flows write a Playwright test like tests/menu.spec.js instead.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from '@playwright/test';

const require = createRequire(import.meta.url);
const { baseURL, webServer } = require('../webserver.config.js');
const root = path.resolve(import.meta.dirname, '..');

const args = process.argv.slice(2);
const option = name => {
  const i = args.indexOf(name);
  return i === -1 ? null : args.splice(i, 2)[1];
};
const keys = (option('--keys') || '').split(',').filter(Boolean);
const name = option('--name') || `proof-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const urlPath = args[0] || '/';
// Read from the browser modules as text: Node loads src/js/*.js as CommonJS (package type)
const source = file => readFileSync(path.join(root, 'src/js', file), 'utf8');
const version = /export const GAME_VERSION = '([^']+)'/.exec(source('changelog.js'))[1];
const seenKey = /lastSeenVersion: '([^']+)'/.exec(source('storage.js'))[1];

async function serverUp() {
  try {
    return (await fetch(baseURL)).ok;
  } catch {
    return false;
  }
}

let server = null;
function stopServer() {
  if (!server) return;
  try {
    process.kill(-server.pid); // the whole group: the shell and http-server below it
  } catch {
    server.kill(); // group already gone or no process groups (Windows)
  }
}

let browser = null;
try {
  if (!(await serverUp())) {
    server = spawn(webServer.command, { cwd: root, shell: true, stdio: 'ignore', detached: true });
    for (let i = 0; i < 100 && !(await serverUp()); i++) await new Promise(r => setTimeout(r, 100));
    if (!(await serverUp())) throw new Error(`game server did not start within 10 s: ${webServer.command}`);
  }
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(([key, v]) => localStorage.setItem(key, v), [seenKey, version]);
  await page.goto(new URL(urlPath, baseURL).href);
  await page.waitForLoadState('networkidle');
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(400);
  }
  mkdirSync(path.join(root, 'proof'), { recursive: true });
  const file = path.join(root, 'proof', `${name}.png`);
  await page.screenshot({ path: file });
  console.log(
    `proof: ${path.relative(root, file)} (${page.url()}, version ${version}, keys: ${keys.join(',') || '-'})`,
  );
} finally {
  await browser?.close();
  stopServer();
}
