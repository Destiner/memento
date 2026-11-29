# Cloud deployment

Production serves [MCP at the canonical endpoint](https://memento.destiner.io/mcp)
from the `memento-cf-prod` Worker. The cutover is complete: production auth state
and account documents are on the verified SQLite Durable Object namespaces.
Authorized clients passed live read and search checks. The
[migration runbook](cloudflare-migration.md) is a record of the one-way procedure,
not a routine deployment step.

## Cloudflare: manual production deploys

The default [`wrangler.jsonc`](../wrangler.jsonc) targets `memento-cf-stage` and stays
dark: no public routes, previews, or `workers.dev`. The dedicated
[`wrangler.production.jsonc`](../wrangler.production.jsonc) targets only
`memento-cf-prod` at `memento.destiner.io`, with previews and `workers.dev` disabled.

Before using this command, confirm the authorized Cloudflare account and that the
script named `memento-cf-prod` already serves the canonical domain using the exact
SQLite Durable Object namespaces that received the verified import. If the verified
script has another name, or the namespaces cannot be confirmed, stop. Matching
binding names and migration tags do not carry data to a different script. Preserve
`MEMENTO_AUTH` / `AuthObject` and `MEMENTO_ACCOUNTS` / `AccountObject`, the existing
`v1` SQLite migration, and the stable object names (`auth-v1` and each account ID).
Do not recreate the Worker, reset storage, or rename or move the namespaces.

From the repo root with locked dependencies installed, an authorized operator
deploys a reviewed revision explicitly:

```sh
node_modules/.bin/wrangler deploy --config wrangler.production.jsonc --keep-vars
```

No CI or automatic deploy should run this command. Keep the existing dashboard
bindings on that same Worker: exact `MEMENTO_PUBLIC_ORIGIN`
(`https://memento.destiner.io`), `AUTH_ALLOWED_EMAILS`, the existing
`BETTER_AUTH_SECRET`, and configured Google and/or GitHub client ID/secret pairs.
`--keep-vars` preserves dashboard variables; leave existing Worker secrets in place.
Do not pass a secrets file to routine deploys, rotate credentials, change OAuth
callbacks, or put values into source, argv, logs, or release artifacts. If a binding
is missing or differs from the verified deployment, stop and resolve it privately
with the owner before deploying.

Repository checks use synthetic data and do not establish real-data verification,
production routing, OAuth continuity, or cutover completion.

## Render maintenance and recovery

Render is a frozen, retained recovery copy, not a live service or failover target.
Keep the existing service and disk intact. Its maintenance listener returns 200
for GET/HEAD `/health` and 503 for everything else, including MCP and OAuth, without
opening the data directory. Never run the Node application or importer against
the retained disk, or attach the canonical hostname to Render.

[`render.yaml`](../render.yaml) disables Git-triggered deploys with
[`autoDeployTrigger: 'off'`](https://render.com/docs/blueprint-spec#autodeploytrigger),
declares only the maintenance listener, and does not claim the custom domain.
Blueprint auto-sync is separate: keep it disabled, including for `main`. Do not
sync or redeploy to apply this documentation or configuration change. Omitting
the domain from the Blueprint is not a substitute for keeping the actual Render
service detached from it.

The retained disk is stale after Cloudflare traffic, including OAuth changes and
memory access timestamps. Moving DNS back is not a data rollback. Any recovery
or retirement requires separate owner approval; preserve the retained copy and
keep Render in maintenance. There is no reverse sync.

## Private configuration

Use private Worker configuration for production. Preserve the exact canonical
`MEMENTO_PUBLIC_ORIGIN` (no trailing slash or path), existing `BETTER_AUTH_SECRET`,
`AUTH_ALLOWED_EMAILS` (comma-separated exact verified addresses, no wildcards),
and complete Google and/or GitHub client ID/secret pairs. Leave unused pairs unset.
The `.env.example` file is for Node development and uses placeholders; the
Worker does not use `MEMENTO_DATA_DIR`, `PORT`, or `HOST`. Do not paste private
configuration, tokens, or real memory exports into commits, issues, fixtures,
build output, or logs.

Changing the allowlist requires a restart/deploy. The replacement process checks
current admission on sign-in, consent, refresh and every MCP request. Removing an
email disables that user's access even with existing tokens. It does not delete
their files. Do not rotate the Better Auth secret casually: it also protects
provider state, browser sessions and confidential-client credentials.

Configure callback URLs privately in your provider apps:

- Google: `<origin>/api/auth/callback/google`
- GitHub: `<origin>/api/auth/callback/github`

Google requests OpenID/email/profile. GitHub requests `read:user user:email` and
requires a verified allowlisted address. Automatic account linking is disabled;
use the same provider for a given account. Different work/personal identities are
separate accounts and storage. No provider tokens are persisted.

If using a custom domain, change the canonical origin and provider callbacks
before connecting clients. OAuth issuer/resource identifiers are origin-bound;
changing origin requires clients to reconnect.

## MCP authorization

Endpoint/resource: `<origin>/mcp`. Issuer: `<origin>/api/auth`.

Discovery is available at `/.well-known/oauth-protected-resource/mcp` and
`/.well-known/oauth-authorization-server/api/auth`. The service uses authorization
code + S256 PKCE and rotating refresh tokens, with `mcp` and optional
`offline_access` scopes. Token requests must include the exact MCP resource.
Browser cookies never authorize MCP. Each consent grants all existing memory and
project tools for that account—no per-tool permissions or shared banks.

The account page lists authorizations and offers revocation. Signing out of the
browser is distinct from revoking a client. See
[auth implementation constraints](../src/auth/README.md) for lifetimes, registration
limits and security boundaries.

Streamable HTTP is stateless JSON request/response. There are no durable MCP
sessions, GET/SSE streams, or DELETE session endpoints. Clients should reconnect
following a deploy. Request bodies are capped at 1 MiB, with bounded global and
per-account concurrency. Do not enable permissive CORS.

## Acceptance checklist

Use this checklist when validating a release or a new deployment:

1. Confirm `/health` is 200 only after auth initialization succeeds.
2. Confirm unauthenticated `/mcp` returns 401 with protected-resource metadata.
3. Complete real Google/GitHub sign-in and a client's OAuth/PKCE flow.
4. Verify successful read and search responses through an authorized client.
   Use server-side evidence where available, not a claimed tool call in an agent transcript.
5. Connect a second client/VM to the same account; verify shared reads/writes.
6. Connect the other account; verify it cannot read/search guessed IDs from the first.
7. Revoke a client; verify subsequent calls fail. Reauthorize explicitly.
8. After a reviewed deploy, confirm auth state and account documents persist.
9. Check logs contain no private body, query, email allowlist, credential or token.

Automated tests use fixture identities and mocked vendor responses. They do not
replace live provider/client/deployment acceptance.

## Durability boundary

SQLite Durable Object storage preserves auth state and documents across normal
Worker deploys; it is not a backup or recovery system. Retention still runs
before search: defaults are 90 days to archive and another 90 days to delete.
Configure account retention deliberately if longer preservation is needed.
