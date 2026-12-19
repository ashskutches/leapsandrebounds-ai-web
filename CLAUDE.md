# CLAUDE.md

Guidance for Claude Code in **leapsandrebounds-ai-web**, the Next.js dashboard for
leapsandrebounds.ai. Read `README.md` (stack, layout, local setup, auth) and
`CONTRIBUTING.md` (rules) first.

- **The handbook is in the backend repo:** `leapsandrebounds-ai-api/docs/README.md`
  (private). Read the doc for the area you are changing before you change its page.
  Locally the backend usually sits beside this repo at `../leapsandrebounds-ai-api`.
- **This repo is public.** Never write secrets, business figures, customer data or
  internal reports into code, comments, tests or docs here.
- **`main` deploys to production** on Railway (service `web`). Run `npm test` and
  `npx tsc --noEmit` before pushing; `npm run lint` has an existing backlog and is not a
  gate.
- Access is default-deny (`src/app/lib/access.ts`); spaces must match the API's
  `src/utils/spaces.ts`; call the API through `NEXT_PUBLIC_BOT_URL` and the `/api/bot`
  proxy, and take its origin from `RAILWAY_API_ORIGIN` in `src/app/lib/apiIdentity.ts`.
- The old names `mission-control-v2` / "Mission Control" (this repo) and `gravity-claw`
  (the API) were retired on 2026-12-18. Some stored values and the API's Railway domain
  keep them on purpose; read them as the new names.
