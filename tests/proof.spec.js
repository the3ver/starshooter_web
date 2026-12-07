// scripts/proof.mjs (npm run proof) must not leave its game server running when it fails,
// e.g. without a Chromium binary (Gemini review of PR #38). Runs the script, no page.
const { test, expect } = require('@playwright/test');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PORT = '8099'; // outside the 8100-8999 range of webserver.config.js, so no test server is reused

async function serverAnswers() {
  try {
    await fetch(`http://localhost:${PORT}`);
    return true;
  } catch {
    return false;
  }
}

test('npm run proof stops its server when Chromium cannot start', async () => {
  expect(await serverAnswers()).toBe(false);
  const run = spawnSync(process.execPath, ['scripts/proof.mjs', '/', '--name', 'test-no-browser'], {
    cwd: ROOT,
    env: { ...process.env, PORT, PLAYWRIGHT_BROWSERS_PATH: '/nonexistent' },
    encoding: 'utf8',
    timeout: 30000,
  });
  expect(run.status).not.toBe(0);
  expect(run.stderr).toContain("Executable doesn't exist");
  expect(await serverAnswers()).toBe(false);
});
