// Check hooks (Claude stop hook, git pre-commit hook): behavior on a green and a red check, without running the real suite
const { test, expect } = require('@playwright/test');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const SCRIPTS = {
  'stop-check.mjs': path.join(ROOT, '.claude', 'hooks', 'stop-check.mjs'),
  'pre-commit.mjs': path.join(ROOT, 'scripts', 'pre-commit.mjs'),
};

function startHook(name, { check, stand, input = {} }) {
  return spawnSync(process.execPath, [SCRIPTS[name]], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CHECK_COMMAND: check, CHECK_STATE_FILE: stand },
  });
}

function newStandFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'check-stand-')), 'stand.json');
}

test('Stop hook: green = exit 0, then it skips the same state', () => {
  const stand = newStandFile();
  expect(startHook('stop-check.mjs', { check: 'echo CHECK OK', stand }).status).toBe(0);
  // same state: the (now red) command does not even run
  expect(startHook('stop-check.mjs', { check: 'exit 1', stand }).status).toBe(0);
});

test('Stop hook: red = exit 2 with output, exit 0 after three red runs', () => {
  const stand = newStandFile();
  const check = 'echo CHECK FAILED: tests; exit 1';
  for (let i = 1; i <= 3; i++) {
    const run = startHook('stop-check.mjs', { check, stand });
    expect(run.status, `run ${i}`).toBe(2);
    expect(run.stderr).toContain('CHECK FAILED: tests');
  }
  expect(startHook('stop-check.mjs', { check, stand }).status).toBe(0);
});

test('Pre-commit hook: red check = exit 1 with the failure and BLOCKED', () => {
  const run = startHook('pre-commit.mjs', { check: 'echo CHECK FAILED: tests; exit 1', stand: newStandFile() });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('CHECK FAILED: tests');
  expect(run.stderr).toContain('BLOCKED');
});

test('Pre-commit hook: green check = exit 0, stop hook afterwards without a new run', () => {
  const stand = newStandFile();
  expect(startHook('pre-commit.mjs', { check: 'echo CHECK OK', stand }).status).toBe(0);
  expect(startHook('stop-check.mjs', { check: 'exit 1', stand }).status).toBe(0);
});

test('Check state lies in the git directory of the working tree, not in the working tree', () => {
  const env = { ...process.env };
  delete env.CHECK_STATE_FILE;
  const moduleUrl = pathToFileURL(path.join(ROOT, 'scripts', 'check-state.mjs')).href;
  const script = `import(${JSON.stringify(moduleUrl)}).then(m => console.log(m.stateFile()))`;
  const file = execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8' }).trim();
  const gitDir = path.resolve(
    ROOT,
    execFileSync('git', ['rev-parse', '--git-dir'], { cwd: ROOT, encoding: 'utf8' }).trim(),
  );
  expect(path.relative(gitDir, file)).toBe('agent-check-state.json');
});

test('Commit gate is wired as a git hook for everyone, not as an agent hook', () => {
  expect(fs.readFileSync(path.join(ROOT, '.githooks', 'pre-commit'), 'utf8')).toContain('node scripts/pre-commit.mjs');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  expect(pkg.scripts.prepare).toBe('git config core.hooksPath .githooks');
  expect(fs.readFileSync(path.join(ROOT, '.claude', 'settings.json'), 'utf8')).not.toContain('commit-check');
});
