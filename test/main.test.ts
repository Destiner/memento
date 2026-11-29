import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

import { AGENT_FRAGMENT, SERVER_INSTRUCTIONS } from '../src/policy/index.js';

const entry = fileURLToPath(new URL('../src/main.ts', import.meta.url));
const usage = 'Usage: memento instructions [--server]\n';
const run = (...args: string[]) =>
  spawnSync(process.execPath, ['--import', 'tsx', entry, ...args], {
    encoding: 'utf8',
    timeout: 5000,
  });

test('no command prints usage without starting a service', () => {
  expect(run()).toMatchObject({ status: 0, stdout: usage, stderr: '' });
});

test('prints canonical agent and server instructions', () => {
  expect(run('instructions')).toMatchObject({ status: 0, stdout: AGENT_FRAGMENT, stderr: '' });
  expect(run('instructions', '--server')).toMatchObject({
    status: 0,
    stdout: `${SERVER_INSTRUCTIONS}\n`,
    stderr: '',
  });
});

test.each([
  ['serve'],
  ['import', '--source', '/unused', '--account', 'test'],
  ['instructions', '--unknown'],
])('rejects unsupported invocation %s', (...args) => {
  expect(run(...args)).toMatchObject({ status: 1, stdout: '', stderr: usage });
});
