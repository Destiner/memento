# Memento

Memento is a cloud-only memory layer for coding agents, exposed over authenticated
[MCP](https://modelcontextprotocol.io/) Streamable HTTP. Your laptop and VMs use
the same remote memory store; losing a local checkout does not remove it.

It preserves durable context that does not belong in a repository: recurring
debugging patterns, cross-project relationships, decision rationale, product
constraints, and workflow quirks. It is not a task tracker or a secret manager.

## Architecture

The production Cloudflare Worker serves MCP, login, and account management at
`https://memento.destiner.io`. SQLite Durable Objects persist auth state and
isolate each account's Markdown documents and configuration. Search indexes are
derived and rebuildable.

Google or GitHub sign-in admits only verified addresses on the private allowlist.
Separate accounts have separate storage, including their global memories. The
verified OAuth token—not a tool argument—selects the account. There is no local
hosting mode, offline fallback, or sync.

See [memory policy](docs/memory-policy.md) for what to store and
[search behavior](docs/search.md) for how retrieval works.

## Connect an agent

1. Open `https://memento.destiner.io` and sign in with an allowlisted account.
2. Add `https://memento.destiner.io/mcp` as a **remote Streamable HTTP MCP server** in
   your client. Use its OAuth connection flow; authorize the intended account.
3. Repeat on another VM using the same account to access the same memories.

Client configuration syntax varies. For clients accepting this JSON shape:

```json
{
  "mcpServers": {
    "memento": {
      "type": "http",
      "url": "https://memento.destiner.io/mcp"
    }
  }
}
```

No command/args entry or local memory directory is needed. Revoke connected
clients from the account page. Signing out of the browser does not revoke MCP
consent. Use separate client profiles or authorizations for separate accounts.

After building the repository, run `node dist/main.js instructions` for the
canonical guidance to add to your global `AGENTS.md`. Pass `--server` after
`instructions` to print the guidance sent over MCP.

## Deployment

Cloudflare Workers Builds deploys pushes and merges to `main` using
`wrangler.production.jsonc`. Pull requests run checks only. The
[deployment guide](docs/deployment.md) covers stable SQLite Durable Objects,
private Worker configuration, OAuth, and release checks.

## Retention and privacy

By default, active memories unread for 90 days are archived; archived memories
are permanently deleted after another 90 days without an explicit read. Account
`config.json` can override `memory_archive_after_days` and `memory_delete_after_days`
with positive integers up to 365000.

Explicit reads persist access timestamps; search, edits, and deduplication do not.
Maintenance runs only before searches. Reading a decay archive restores it;
reading a manual archive resets its deletion grace without restoring it. See the
[memory policy](docs/memory-policy.md#10-status) for details.

Tool logs contain timings, counts, vocabulary, client versions, and opaque IDs,
not queries, memory bodies, titles, or filesystem paths. Disable account logging
with `{"logging_enabled": false}` in its config. Auth credentials and allowlists
are private Worker configuration. Social-provider tokens are not retained.

## Development

Bun manages dependencies and scripts. Local tests and offline tooling use Node
>=22.16 for SQLite FTS5 support; CI pins Node 24.22.1 and Bun 1.4.4.

```sh
bun install --frozen-lockfile
bun run check
```

`check` runs lint, formatting checks, typechecks, tests, and the build. The
[Worker integration test](test/integration/cloudflare-worker.test.ts) runs the
Wrangler bundle in local workerd with synthetic accounts and mocked providers;
it needs no live credentials or paid agent sessions.

See [retrospection](docs/retrospection.md) for history evaluation and review, and
the [harness spec](docs/harness-spec.md) for offline experiment tests and reporting.

## License

[MIT](LICENSE)
