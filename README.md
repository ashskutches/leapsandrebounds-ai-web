# leapsandrebounds-ai-web

The web app for **leapsandrebounds.ai**, Leaps & Rebounds' internal AI tool, served at
[leapsandrebounds.ai](https://leapsandrebounds.ai). It is the dashboard: the people at
L&R sign in with Discord and use it to work with the agents, read the business, and
approve what the agents propose.

The agents, routines, tools and every `/admin/*` route live in the backend,
**`leapsandrebounds-ai-api`**. This app holds almost no logic of its own: it renders, and
it forwards calls to that API.

> **The full handbook is in the backend repo:** `docs/README.md` in
> [`ashskutches/leapsandrebounds-ai-api`](https://github.com/ashskutches/leapsandrebounds-ai-api/blob/main/docs/README.md)
> (private; you need access to that repo). It covers each area of the product in depth,
> the data model, every env var and the traps recorded in each. Read the area's doc there
> before changing a page here.

This repo is **public**. Keep secrets, business figures and customer data out of it; see
[`CONTRIBUTING.md`](CONTRIBUTING.md).

## Stack

| | |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Bulma, plus the app's own CSS in `src/app/globals.css` |
| UI | `lucide-react` icons, `framer-motion`, `react-markdown` + `remark-gfm` |
| Data | The backend API through `/api/bot`; Supabase (`@supabase/supabase-js`) read directly in one place (Command Center) |
| Auth | Discord OAuth, with the access tier read from the team directory on Supabase |
| Hosting | Railway, service `web` in the project "leapsandrebounds.ai" |

## Layout

```
src/
  middleware.ts            every request: session cookie → tier → allowed or redirected
  components/              shared React components (Sidebar, InsightsBoard, AgentChat, …)
  app/
    layout.tsx
    (dashboard)/           the signed-in app, one folder per area: content, marketing,
                           social, seo, logistics, orders, support, team, work, …
    api/
      bot/[...path]/       server-side proxy to the backend API (see below)
      auth/                Discord sign-in, agency sign-in, logout, me
      raven/pipeline/      machine-to-machine route for Raven (bearer token)
    lib/
      access.ts            who can open which page (default-deny)
      spaces.tsx           the hard-coded areas of the business
      apiIdentity.ts       the API's origin and how this app names itself to it
      discord.ts           Discord OAuth and guild/role lookup
      session.ts           the signed session cookie
      directory.ts         tier lookup in the team directory at sign-in
    login/ admin/ no-access/   sign-in, break-glass, and the "no access" page
    reports/claude/        self-hosted reports, served publicly from public/reports/claude/
scripts/                   repo checks and tests run by `npm test` and `npm run check:*`
```

## Running it locally

Requires Node 20.

```bash
npm install
cp .env.example .env.local   # then fill in values; ask Ash for them
npm run dev                  # http://localhost:3000
```

Env vars are listed in [`.env.example`](.env.example) with what each does. The ones that
matter for local work:

- **`NEXT_PUBLIC_BOT_URL`** is where the browser sends API calls. In production it is the
  relative path `/api/bot`, so every call goes through the server-side proxy.
- **`BOT_ORIGIN`** (or `INTERNAL_BOT_URL`) is where that proxy forwards to. Unset, it is
  the production API (`RAILWAY_API_ORIGIN` in `src/app/lib/apiIdentity.ts`). To work
  against a local backend, set it to `http://localhost:<port>` of your
  `leapsandrebounds-ai-api`.
- **`BOT_API_KEY`** is sent to the API as `x-admin-key` and must equal `ADMIN_API_KEY`
  on the API.
- **Discord sign-in** needs the `DISCORD_*` vars and the localhost callback registered in
  the Discord Developer Portal (see Authentication). Without them the login page falls
  back to the password form.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 3000 |
| `npm run build` | Production build |
| `npm start` | Serve the build (`$PORT`, default 3000) |
| `npm test` | Node test runner over `scripts/**/*.test.mjs` and `src/**/*.test.ts` |
| `npx tsc --noEmit` | Type check. Clean today, so keep it clean |
| `npm run lint` | ESLint. **Not a gate yet**: it reports several hundred existing problems |
| `npm run check:*` | Single-purpose repo checks (nav spelling, section tabs, report links, …) |

## How it talks to the API

Pages call `${NEXT_PUBLIC_BOT_URL}/<path>`. With that set to `/api/bot`, the request lands
on `src/app/api/bot/[...path]/route.ts`, which runs on the server, adds `x-admin-key` and
`x-forwarded-by`, and forwards to the API origin. The key never reaches the browser,
which is why it is `BOT_API_KEY` and not a `NEXT_PUBLIC_` variable.

The API's Railway domain still carries the service's old name
(`gravity-claw-production-…`). That is deliberate and must not change: other systems
point at it byte for byte. Use `RAILWAY_API_ORIGIN` rather than writing it out.

## Deploying

Push to `main` and Railway builds and deploys the `web` service. There is no staging
environment, so `main` is production: open a PR, and check the deploy on
leapsandrebounds.ai after it merges.

## Authentication

Sign-in is **Discord OAuth**, and there are two separate questions with two different
answers:

| Question | Decided by |
|---|---|
| May you sign in at all? | **Discord**: membership of a configured guild |
| What can you open once in? | **The team directory**: `team_members.permission_tier` |

Tiers are defined in `src/app/lib/access.ts`:

| Tier | Gets |
|---|---|
| `guest` | the lobby: Content, Research, Agents, Quick Run, Chats |
| `teammate` | adds the operational dashboard (Command Center, Orders, Support, SEO, …) |
| `admin` | everything, including Profit, Costs, Insights, Team |
| `agency` | Marketing → Facebook only, for an outside agency (separate sign-in at `/login/agency`) |

**Access is default-deny.** The lower tiers are allowlists, so a new page is admin-only
until someone adds it to `GUEST_PATHS` or `TEAMMATE_PATHS`. The sidebar reads the same
policy, so it cannot drift from the gate.

**Everyone starts as a guest.** Teammate and admin are granted on the **Team page**:
open a member, set *Dashboard access*, save. That writes through
`PATCH /admin/team/:id/permission` on the API, which is the only route that may touch the
column.

> ⚠️ The **Role** dropdown on the same form is the person's *job function*
> (owner / marketing / ops / …). It has nothing to do with access. *Dashboard access*
> is the permission control.

`DISCORD_ADMIN_USER_IDS` is the break-glass list: those ids are admin without a directory
lookup, which keeps the owner in when Supabase is down or the table is empty.

The tier is resolved once at sign-in and baked into the signed session cookie; the
middleware never calls out, because it runs on every request. **A tier change takes
effect at that person's next sign-in, not instantly.** To cut everyone off at once,
rotate `SESSION_SECRET`, which invalidates every session.

The callback URL must be registered in the Discord Developer Portal byte for byte:
`https://leapsandrebounds.ai/api/auth/discord/callback`, plus
`http://localhost:3000/api/auth/discord/callback` for local work.

If any required `DISCORD_*` var is missing, the login page degrades to the password form
rather than erroring, so a half-configured deploy is still reachable. That form
(`/login?break-glass=1`) exists so a Discord outage or a broken OAuth app cannot lock
everyone out; unset `ADMIN_PASSWORD` and `DASHBOARD_PASSWORD` to remove it.
