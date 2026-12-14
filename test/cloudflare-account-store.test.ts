import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { serializeFrontmatter } from '../src/store/frontmatter.js';
import type { MemoryDetail } from '../src/store/memory-schema.js';
import type { FixtureDocument } from './cloudflare-account-store-worker.js';

const NOW = Date.UTC(2026, 0, 1);
const DAY = 86_400_000;
const globalScope = { kind: 'global' };
const memory = {
  title: 'Synthetic quaternion milestone',
  description: 'Quaternion milestone confirmed by the fixture.',
  body: 'Synthetic workerd record for the quaternion milestone.',
  type: 'other',
  provenance: { source: 'user_stated' },
  scope: globalScope,
};

let bundle: string;
let persistence: string;
let runtime: Miniflare;

function startRuntime(): Miniflare {
  const name = 'synthetic-account-store';
  return new Miniflare({
    resourcePersistencePath: persistence,
    telemetry: { enabled: false },
    workers: [
      {
        config: {
          name,
          compatibilityDate: '2026-11-23',
          compatibilityFlags: ['nodejs_compat'],
          manifest: {
            mainModule: 'worker.mjs',
            modules: { 'worker.mjs': { type: 'esm', contents: bundle } },
          },
          env: { ACCOUNT: { type: 'durable-object', worker: name, exportName: 'TestAccount' } },
          exports: { TestAccount: { type: 'durable-object', storage: 'sqlite' } },
        },
      },
    ],
  });
}

async function invoke<T = unknown>(account: string, action: string, args?: unknown, now = NOW) {
  const response = await runtime.dispatchFetch(`http://localhost/${account}`, {
    method: 'POST',
    body: JSON.stringify({ action, args, now }),
  });
  return { status: response.status, data: (await response.json()) as T };
}

async function step<T = unknown>(account: string, action: string, args?: unknown, now = NOW) {
  const { status, data } = await invoke<T>(account, action, args, now);
  expect(status, `${action}: ${JSON.stringify(data)}`).toBe(200);
  return data;
}

function search(account: string, query: string, scope = globalScope) {
  return step<{ result_count: number }>(account, 'search', { query, scope });
}

beforeAll(async () => {
  persistence = await mkdtemp(join(tmpdir(), 'memento-account-workerd-'));
  const output = await build({
    entryPoints: [fileURLToPath(new URL('./cloudflare-account-store-worker.ts', import.meta.url))],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['browser', 'module', 'main'],
    external: ['node:*'],
    write: false,
  });
  bundle = output.outputFiles[0]!.text;
  runtime = startRuntime();
}, 30_000);

afterAll(async () => {
  await runtime?.dispose();
  if (persistence) await rm(persistence, { recursive: true, force: true });
});

describe('SQLite account store in workerd', () => {
  test('persists all eight operations and retention across requests and a restart', async () => {
    await step('alpha', 'writeConfig', {
      memory_archive_after_days: 1,
      memory_delete_after_days: 1,
    });
    const record = await step<{ id: string; path: string }>(
      'alpha',
      'createMemory',
      {
        ...memory,
        title: 'Synthetic lattice',
        description: 'The fixture predates the configured retention window.',
        body: 'Synthetic 🧪 lattice body.',
        provenance: { source: 'user_stated', verification: 'user_confirmed' },
      },
      NOW - 2 * DAY,
    );
    expect(await step('alpha', 'config')).toMatchObject({ memory_archive_after_days: 1 });
    expect(await search('alpha', 'lattice')).toMatchObject({ result_count: 1 });

    const project = await step<{ id: string }>('alpha', 'createProject', {
      name: 'Synthetic geometry',
      description: 'A test project for geometry notes.',
      working_directories: ['/synthetic/geometry'],
    });
    expect(
      await step('alpha', 'resolveProject', { working_directory: '/synthetic/geometry' }),
    ).toMatchObject({ outcome: 'exact_match', project: { id: project.id } });
    await step('alpha', 'updateProject', { id: project.id, aliases: ['Geometer fixture'] });
    expect(await step('alpha', 'resolveProject', { name_hint: 'Geometer fixture' })).toMatchObject({
      outcome: 'exact_match',
      project: { id: project.id },
    });

    const scope = { kind: 'projects', project_ids: [project.id] };
    const created = await step<{ id: string; path: string }>('alpha', 'createMemory', {
      ...memory,
      scope,
    });
    expect(
      await step('alpha', 'updateMemory', {
        id: created.id,
        body: 'Updated synthetic quaternion body.',
        changes: { title: 'Synthetic quaternion revised' },
      }),
    ).toMatchObject({ id: created.id, updated: true });
    expect(
      (await step<FixtureDocument[]>('alpha', 'documents')).map(({ path }) => path),
    ).not.toContain(`memories/${created.path.split('/').at(-1)}`);
    expect(await search('alpha', 'quaternion', scope)).toMatchObject({ result_count: 1 });
    expect(await step('alpha', 'getMemory', { id: created.id })).toMatchObject({
      body: 'Updated synthetic quaternion body.',
      projects: [{ id: project.id }],
    });

    expect(await step('alpha', 'decay')).toMatchObject({ archived: 1, deleted: 0 });
    expect(await search('alpha', 'lattice')).toMatchObject({ result_count: 0 });
    const accessed = await step<MemoryDetail>(
      'alpha',
      'getMemory',
      { id: record.id },
      NOW + 10_000,
    );
    expect(accessed).toMatchObject({ status: 'active', body: 'Synthetic 🧪 lattice body.' });
    expect(accessed.last_accessed_at).toBe('2026-01-01T00:00:10Z');
    expect(
      await step('alpha', 'archiveMemory', {
        id: created.id,
        reason: 'Synthetic milestone retired.',
      }),
    ).toMatchObject({ archived: true, memory: { status: 'archived' } });

    await runtime.dispose();
    runtime = startRuntime();
    expect(await search('alpha', 'lattice')).toMatchObject({ result_count: 1 });
    expect(await step<FixtureDocument[]>('alpha', 'documents')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: `memories/${record.path.split('/').at(-1)}`,
          contents: expect.stringContaining('last_accessed_at: 2026-01-01T00:00:10Z'),
        }),
      ]),
    );
    expect(await step('alpha', 'decay', undefined, NOW + DAY + 1_000)).toMatchObject({
      archived: 0,
      deleted: 1,
    });
    expect((await invoke('alpha', 'getMemory', { id: created.id })).status).toBe(400);
    expect(await search('beta', 'lattice')).toMatchObject({ result_count: 0 });
    expect((await invoke('beta', 'getMemory', { id: record.id })).status).toBe(400);
  }, 30_000);

  test('handles interruptions and enforces capacity atomically', async () => {
    const account = 'recovery';
    await step(account, 'createMemory', memory);
    const attempted = {
      ...memory,
      title: 'Synthetic xenolith',
      description: 'Different synthetic topic.',
      body: 'Xenolith evidence for the test.',
    };
    expect((await invoke(account, 'failAfterCreate', attempted)).status).toBe(400);
    await runtime.dispose();
    runtime = startRuntime();
    expect(await search(account, 'xenolith')).toMatchObject({ result_count: 0 });
    expect((await invoke(account, 'overLimit', attempted)).status).toBe(400);
    expect(await step<FixtureDocument[]>(account, 'documents')).toHaveLength(1);
    expect(await search(account, 'xenolith')).toMatchObject({ result_count: 0 });
    expect(await step(account, 'caughtToolError')).toBe(false);
    expect(await search(account, 'quaternion')).toMatchObject({ result_count: 1 });
    expect(await step(account, 'stageStaleScratch')).toBe(true);
    expect(await step(account, 'scratch')).toBe(true);
  }, 30_000);

  test('round-trips existing filenames that would collide in the scratch filesystem', async () => {
    const account = 'filename-aliases';
    const id = 'mem_fixture';
    const seeded = [
      { path: 'memories/.memento-document-0.md', contents: 'Synthetic scratch-prefix collision.' },
      {
        path: 'memories/x y.md',
        contents: serializeFrontmatter(
          {
            id,
            title: 'Synthetic lattice',
            description: 'A record under a manually renamed filename.',
            type: 'other',
            scope: globalScope,
            provenance: { source: 'user_stated', verification: 'user_confirmed' },
            status: 'active',
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
          },
          'Synthetic 🧪 lattice body.',
        ),
      },
      { path: 'memories/x%20y.md', contents: 'Synthetic URL-encoding collision.' },
    ];
    await step(account, 'seedDocuments', seeded);
    expect(await search(account, 'lattice')).toMatchObject({ result_count: 1 });
    expect(await step<FixtureDocument[]>(account, 'documents')).toEqual(seeded);
    expect(await step(account, 'getMemory', { id })).toMatchObject({
      id,
      body: 'Synthetic 🧪 lattice body.',
    });
  });

  test('rolls back canonical changes if the final SQLite transaction fails', async () => {
    const account = 'failed-commit';
    await step(account, 'createMemory', memory);
    const before = await step<FixtureDocument[]>(account, 'documents');
    const result = await invoke(account, 'rejectEventCommit', {
      ...memory,
      title: 'Synthetic xenolith',
      description: 'Different synthetic topic.',
      body: 'Xenolith evidence for the test.',
    });
    expect(result).toMatchObject({
      status: 400,
      data: { error: expect.stringContaining('synthetic commit failure') },
    });
    expect(await step(account, 'documents')).toEqual(before);
    expect(await step(account, 'logs')).toEqual([]);
    expect(await step(account, 'usage', undefined, Date.now())).toEqual({
      searches: 0,
      reads: 0,
      writes: 0,
    });
    expect(await search(account, 'xenolith')).toMatchObject({ result_count: 0 });
    expect(await search(account, 'quaternion')).toMatchObject({ result_count: 1 });
  });

  test.each(['dropSearchIndex', 'oldSearchSchema'])(
    'recreates the derived index from canonical documents after %s',
    async (fault) => {
      await step(fault, 'createMemory', memory);
      const before = await step<FixtureDocument[]>(fault, 'documents');
      expect(await search(fault, 'quaternion')).toMatchObject({ result_count: 1 });
      await step(fault, fault);
      expect(await search(fault, 'quaternion')).toMatchObject({ result_count: 1 });
      expect(await step(fault, 'documents')).toEqual(before);
    },
  );

  test('counts only successful memory usage in the trailing window and seeds retained history once', async () => {
    const account = 'usage-window';
    // Writes prune by wall clock. Keep the test's exact cutoff ahead of that moving boundary.
    const now = Math.floor(Date.now() / 1000) * 1000 + DAY;
    const event = (tool: string, outcome = 'success', result_outcome?: string) => ({
      tool,
      outcome,
      result_outcome,
      latency_ms: 1,
    });
    const format = (timestamp: number, fields: ReturnType<typeof event>) =>
      JSON.stringify({ ...fields, timestamp: new Date(timestamp).toISOString() });
    const cutoff = now - 7 * DAY;
    await step(account, 'seedLegacyEvents', [
      format(cutoff - 1000, event('get_memory')),
      format(cutoff, event('get_memory')),
      '{not-json}',
    ]);
    const totals = (at: number) => step(account, 'usage', undefined, at);
    expect(await totals(now)).toEqual({ searches: 0, reads: 1, writes: 0 });
    expect(await totals(now)).toEqual({ searches: 0, reads: 1, writes: 0 });
    await step(
      account,
      'logUsage',
      [
        { ...event('search_memories'), result_count: 0 },
        event('search_memories', 'error'),
        event('get_memory'),
        event('get_memory', 'error'),
        event('create_memory', 'success', 'created'),
        event('create_memory', 'success', 'duplicate_candidates'),
        event('update_memory'),
        event('archive_memory'),
        event('archive_memory', 'error'),
        event('create_project', 'success', 'created'),
      ],
      now,
    );
    expect(await totals(now)).toEqual({ searches: 1, reads: 2, writes: 3 });
    expect(await totals(now + 1000)).toEqual({ searches: 1, reads: 1, writes: 3 });
    expect(await totals(now + 7 * DAY + 1000)).toEqual({ searches: 0, reads: 0, writes: 0 });
    expect(await totals(now)).toEqual({ searches: 0, reads: 0, writes: 0 });
  });

  test('keeps bounded events in the originating account', async () => {
    for (let batch = 0; batch < 9; batch++) {
      await Promise.all([
        step('logging', 'logBatch', `synthetic-client-${batch}`),
        step('other-logging', 'logBatch', 'different synthetic client'),
      ]);
    }
    const logs = await step<{ client_name: string; tool: string }[]>('logging', 'logs');
    expect(logs).toHaveLength(256);
    expect(logs[0]).toMatchObject({ client_name: 'synthetic-client-1', tool: 'get_memory' });
    expect(logs.at(-1)?.client_name).toBe('synthetic-client-8');
    const other = await step<{ client_name: string }[]>('other-logging', 'logs');
    expect(other.every((event) => event.client_name === 'different synthetic client')).toBe(true);
    await step('logging-disabled', 'writeConfig', { logging_enabled: false });
    await step('logging-disabled', 'logBatch', 'not logged');
    expect(await step('logging-disabled', 'logs')).toEqual([]);
    expect(await step('logging', 'usage', undefined, Date.now())).toEqual({
      searches: 0,
      reads: 360,
      writes: 0,
    });
    expect(await step('logging-disabled', 'usage', undefined, Date.now())).toEqual({
      searches: 0,
      reads: 40,
      writes: 0,
    });
  }, 30_000);
});
