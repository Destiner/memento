# Cloudflare account storage

`MEMENTO_ACCOUNTS` routes to one SQLite Durable Object (`AccountObject`) per
verified Better Auth user ID. The object checks the bearer's authority again
after queueing and verifies that the returned account ID matches its own object
ID. Neither client arguments nor browser cookies select storage.

## Persistence

SQLite holds the authoritative `config.json`, `memories/*.md`, and
`projects/*.md` documents. The SQLite FTS index is derived and can be rebuilt
from the Markdown records. An interrupted session marks the index for rebuild
before the next request uses it.

`withAccountStore(storage, fn)` hydrates the documents into a private scratch
directory for the request, then commits document changes and deletions before
returning. The object must serialize calls to this helper. The callback must
await its work and never retain the store context or scratch paths. The adapter
uses `node:fs` under `nodejs_compat`, removes the scratch copy, and can clean up
an interrupted request if the runtime retained it. Any tool response `path`
refers to the temporary working copy, not a file the client can open.

## Limits and logs

An account can hold up to 1,024 documents, at most 256 KiB per document and 8 MiB
of UTF-8 document content in total. A request that exceeds the write limits does
not commit partial document changes.

Tool events live in a separate SQLite table scoped to the account. It retains
up to 256 events of up to 8 KiB each, evicting the oldest first. A request records
at most 32 events; oversize events and events from aborted store sessions are
dropped. Set `logging_enabled` to `false` in account config to disable tool logging.
