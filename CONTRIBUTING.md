# Contributing to leapsandrebounds-ai-web

The shared rules (branches, reviews, migrations, the Shopify theme rule, deploy checks)
are in the backend repo's
[`CONTRIBUTING.md`](https://github.com/ashskutches/leapsandrebounds-ai-api/blob/main/CONTRIBUTING.md)
(private; you need access). This file adds what is specific to the web app.

## Workflow

- Branch off `main` and open a PR into `main`.
- **`main` is production.** Railway deploys the `web` service on every push to it, and
  there is no staging. After a merge, check the change on leapsandrebounds.ai.
- Before opening a PR, run `npm test` and `npx tsc --noEmit`. Both should pass.
  `npm run lint` is not a gate yet (it has a backlog of existing problems), but do not add
  to it in the files you touch.
- If the change needs an API change too, land the API side first, or make the page cope
  with the old response, so the two deploys can go out in either order.

## Rules that are easy to miss

- **Access is default-deny.** A new page is admin-only until you add it to
  `GUEST_PATHS`, `TEAMMATE_PATHS` or `AGENCY_PATHS` in `src/app/lib/access.ts`. Decide
  which tier should see it; a page carrying revenue or customer data stays off the guest
  list.
- **Spaces live in two files that must agree.** `src/app/lib/spaces.tsx` here is the
  display half of `src/utils/spaces.ts` in the API repo. The `id` strings key stored
  data, so a mismatch does not error; the space just never shows its own data.
- **Call the API through `NEXT_PUBLIC_BOT_URL`**, never a hard-coded URL, so every call
  goes through the `/api/bot` proxy. Where server code needs the API's origin, import
  `RAILWAY_API_ORIGIN` from `src/app/lib/apiIdentity.ts`.
- **Never put a secret in a `NEXT_PUBLIC_` variable.** Next inlines those into the
  browser bundle.
- **A tier change applies at next sign-in.** The tier is baked into the session cookie,
  so promote someone and they must sign out and back in.

## This repo is public

Anything committed here can be read by anyone, permanently, including in git history.

- No secrets, keys or tokens. Env values go in Railway and your `.env.local`, which git
  ignores. `.env.example` holds names and placeholders only.
- No business figures (revenue, margins, ad spend), customer data or internal reports in
  code, comments, fixtures or docs. Load them from the API at runtime.
- Write internal detail in the API repo's `docs/` instead, which is private.

If something sensitive is committed by mistake, tell Ash straight away. Rotating the
secret matters more than rewriting history.
