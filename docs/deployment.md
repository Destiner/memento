# Production deployment

The `memento-cf-prod` Cloudflare Worker serves [MCP](https://memento.destiner.io/mcp),
sign-in, and account management at `https://memento.destiner.io`. The custom domain
is the only public ingress; `workers.dev` and preview URLs are disabled.

## Automatic deployment

GitHub Actions runs `bun run check` on pull requests, including the bundled Worker
integration test. Pushes and merges to `main` deploy directly through Cloudflare
Workers Builds without repeating the PR suite. No PR previews or GitHub deployment
secrets are needed.

The production trigger is configured in the Worker's **Settings → Builds**:

- Repository: `Destiner/memento`, root `/`, branch `main` only, all paths.
- Build: `bun install --frozen-lockfile` with dependency caching enabled.
- Deploy: `bun run deploy:cloudflare` (Wrangler bundles the Worker).
- Build variables: `BUN_VERSION=1.4.4`, `NODE_VERSION=24.22.1`, `SKIP_DEPENDENCY_INSTALL=true`.

## Manual recovery

Run `bun install --frozen-lockfile` and `bun run check` on the reviewed revision.
Before deploying, confirm the intended Cloudflare account, Worker, custom domain,
and existing SQLite Durable Object namespaces. Stop if they cannot be confirmed.
Preserve the bindings, classes, and object names:

| Binding | Class | Object name |
| --- | --- | --- |
| `MEMENTO_AUTH` | `AuthObject` | `auth-v1` |
| `MEMENTO_ACCOUNTS` | `AccountObject` | Verified Better Auth user ID |

Keep the existing `v1` SQLite class declaration. Binding names and class tags do
not transfer stored data to a different Worker or namespace. Do not recreate the
Worker, reset its storage, or rename or move the namespaces.

From the repository root, an authorized operator deploys explicitly:

```sh
bun run deploy:cloudflare
```

The script explicitly uses [`wrangler.production.jsonc`](../wrangler.production.jsonc)
and `--keep-vars`. The default config targets staging.

## Worker configuration

Keep `MEMENTO_PUBLIC_ORIGIN` set to exactly `https://memento.destiner.io` (no trailing
slash). Set the following privately as Worker secrets:

| Name | Purpose |
| --- | --- |
| `AUTH_ALLOWED_EMAILS` | Comma-separated exact verified addresses, not domains or wildcards. |
| `BETTER_AUTH_SECRET` | Stable secret (at least 32 characters) used for auth state and confidential-client credentials. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in; configure both or leave both unset. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub sign-in; configure both or leave both unset. |

At least one provider pair is required. `--keep-vars` preserves dashboard variables;
leave existing Worker secrets in place. A routine deploy does not change credentials
or OAuth callbacks. If configuration is missing or unexpected, stop and resolve it
with the owner. Never put private values in source, command arguments, logs, fixtures,
or release artifacts.

Set the provider callback URLs to `https://memento.destiner.io/api/auth/callback/google`
and/or `https://memento.destiner.io/api/auth/callback/github`. Use the same provider
for a given account; automatic linking is disabled. Allowlist changes take effect
when the updated Worker configuration is active. Removing an address blocks access
even with existing tokens; it does not delete account data.

## MCP authorization

The OAuth issuer is `https://memento.destiner.io/api/auth`; the resource is
`https://memento.destiner.io/mcp`. Discovery is available at
`/.well-known/oauth-protected-resource/mcp` and
`/.well-known/oauth-authorization-server/api/auth`.

Clients use authorization code with S256 PKCE, scope `mcp` and optional
`offline_access` for rotating refresh tokens. Token requests must include the exact
resource URI. Browser cookies never authorize MCP; consent grants the client all
memory and project tools for that account. Revoke clients from the account page;
browser sign-out is not revocation. See [auth constraints](../src/auth/README.md).

MCP uses stateless Streamable HTTP with JSON responses and a 1 MiB request body
limit. There are no GET/SSE streams or DELETE session endpoints.

## Release checks

Repository tests use synthetic identities and mocked providers. After deploying,
an authorized operator should:

1. Confirm `GET /health` returns 200 and unauthenticated `POST /mcp` returns 401
   with protected-resource discovery in `WWW-Authenticate`.
2. Confirm existing authorized clients can still read and search known records.
   Test fresh sign-in with each configured provider, then verify OAuth consent
   with PKCE and token refresh using a designated test client and account.
3. With test accounts, verify that two clients for the same account share a
   test write, a second account cannot read or search for it, and revoking the
   test client blocks subsequent calls.
4. Check that operational logs expose no private content or credentials.

Auth state and account documents persist across normal deploys. Durable Object
storage is not a backup. See [account storage](../cloudflare/account-store.md) and
[retention policy](memory-policy.md#10-status).
