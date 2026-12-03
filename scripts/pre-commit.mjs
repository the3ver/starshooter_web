// git pre-commit hook (.githooks/pre-commit, active via core.hooksPath from npm's prepare script):
// commit only with a green npm run check. Same fingerprint as the agents' end-of-turn hooks, so an
// unchanged green state costs 0.2 s. Applies to every agent, to humans and to IDE commits.
import { checkStand } from './check-state.mjs';

const { green, output } = checkStand();
if (green) process.exit(0);
console.error(output);
console.error('BLOCKED: git commit only once npm run check is green. Fix the errors, then commit again.');
process.exit(1);
