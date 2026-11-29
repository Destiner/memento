#!/usr/bin/env node
import { AGENT_FRAGMENT, SERVER_INSTRUCTIONS } from './policy/index.js';

const USAGE = 'Usage: memento instructions [--server]';

const [command, ...args] = process.argv.slice(2);
if ((command === undefined || command === '--help' || command === '-h') && args.length === 0) {
  console.log(USAGE);
} else if (
  command === 'instructions' &&
  (args.length === 0 || (args.length === 1 && args[0] === '--server'))
) {
  process.stdout.write(args[0] === '--server' ? `${SERVER_INSTRUCTIONS}\n` : AGENT_FRAGMENT);
} else {
  console.error(USAGE);
  process.exitCode = 1;
}
