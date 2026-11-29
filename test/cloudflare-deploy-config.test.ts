import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, test } from 'vitest';

function readConfig(name: string): unknown {
  const source = readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
  const { config, error } = ts.parseConfigFileTextToJson(name, source);
  expect(error).toBeUndefined();
  return config;
}

test('production retains its custom domain and SQLite Durable Object identities', () => {
  const production = readConfig('wrangler.production.jsonc');
  expect(production).toMatchObject({
    name: 'memento-cf-prod',
    main: 'cloudflare/worker.ts',
    workers_dev: false,
    preview_urls: false,
    routes: [{ pattern: 'memento.destiner.io', custom_domain: true }],
    durable_objects: {
      bindings: [
        { name: 'MEMENTO_AUTH', class_name: 'AuthObject' },
        { name: 'MEMENTO_ACCOUNTS', class_name: 'AccountObject' },
      ],
    },
  });
  expect(production).toHaveProperty('migrations.0', {
    tag: 'v1',
    new_sqlite_classes: ['AuthObject', 'AccountObject'],
  });
});
