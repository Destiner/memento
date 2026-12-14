# Memento

Cloud-only, account-isolated memory for coding agents over authenticated MCP.

## Commands

- `bun install --frozen-lockfile` — Install dependencies.
- `bun run check` — Lint, formatting checks, typechecks, tests, and build.
- `bun run build` — Compile TypeScript to `dist/`.
- `bunx vitest run test/integration/cloudflare-worker.test.ts` — Exercise the bundled Worker in local workerd with synthetic identities.
- `bun run harness:report` — Score saved harness runs without launching agents.
- `bun run retrospective -- help` — Inspect the offline history evaluation and review workflow.

## Stack

TypeScript (ESM), Hono, MCP SDK, Better Auth, and Cloudflare Workers with SQLite Durable Objects. Bun manages dependencies and scripts; Node >=22.16 provides SQLite FTS5 for local tests and offline tooling.

## Structure

- `cloudflare/` — Worker entry point, auth and account Durable Objects. Read [deployment](docs/deployment.md) before changing production configuration.
- `src/policy/` — Instruction surfaces and tool descriptions derive from [memory policy](docs/memory-policy.md). Edit the policy first; bump `policy_version` for changes to §2–§10.
- `src/variants/` — Instruction/description/nudge bundles. `shipped-v2` is the production default; `plain` is the experimental baseline.
- `test-harness/` — Usage-propensity experiments; see [harness spec](docs/harness-spec.md).
- `retrospective/` — History evaluation, review, and regression export; see [retrospection](docs/retrospection.md).

## Patterns

- PRs run checks only. Workers Builds deploys `main` with `wrangler.production.jsonc`. Preserve the Worker, SQLite namespaces and object names. Never commit credentials, real allowlist emails, private exports, or environment files.
- Only the verified account ID selects storage. Recheck bearer authority per request and after queueing. Browser sessions never authorize MCP.
- SQLite stores the authoritative Markdown documents and account config; the search index is derived. Memory IDs come from front matter, not filenames: renamed files must still resolve.
- Keep operational docs current; retain historical evaluation data needed by experiments.
- Retrospective measurement changes bump `RETROSPECTIVE_PIPELINE_VERSION`; prompt changes also bump the affected prompt version, and output-shape changes bump `EVALUATOR_SCHEMA_VERSION`.

## Harness rules

- Results are append-only; quarantine invalidated runs in `quarantine-*.jsonl`. Recompute scores from the log.
- Compare matching (harness, model, client version, Memento version, environment) tuples only. Bump the package version for measurement-relevant server changes.
- New or edited scenarios require a version bump and baseline-no-memento calibration (utility ≈ 0). Existing `holdout-*` groups are regression data; use fresh holdouts for ship decisions.
- A transcript is not proof that a tool ran. Verify a real call on the exact client path in server events. Paid execution is disabled; keep tests and reports offline.
- Anti-regexes in scenario checks match usage patterns (e.g., `@sendgrid/mail`), not bare words.
