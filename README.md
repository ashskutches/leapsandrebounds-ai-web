# leapsandrebounds-ai-web (version 2)

The Leaps & Rebounds content workspace: sign in, see where the image work stands, and
make images and posts in Image Studio.

Version 2 is a clean rebuild on the `v2` branch. Version 1 is on `main` and is what
runs at leapsandrebounds.ai today. The two share the same database and image library.

This repo is **public**. No keys, customer data or internal notes go in it.

## What is in it

| Screen | Path | What it is for |
|---|---|---|
| Sign in | `/login` | Discord sign-in, with a team password as a fallback |
| Dashboard | `/dashboard` | The last 30 days of image work, recent images, your drafts |
| Image Studio | `/studio` | From "what are you making" to an exported image or post |

## Run it locally

Needs Node 22 and the API (`leapsandrebounds-ai-api`, `v2` branch) running on port 8787.

```bash
npm install
cp .env.example .env.local     # fill in the values
BOT_ORIGIN=http://localhost:8787 npm run dev    # http://localhost:3000
```

Discord sign-in only works on addresses registered in the Discord developer portal
(`localhost:3000` is one). The team password works anywhere.

## Layout

```
src/
  proxy.ts                 runs before every page: session, then access
  styles/
    tokens.css             every colour, size and radius (the logo's palette)
    ui.css                 shared components: button, input, chip, tile, modal, toast
    app.css                the frame, the sign-in screen, the dashboard
    studio.css             Image Studio and the canvas editor
  components/AppShell.tsx  logo, navigation, who is signed in
  app/
    (auth)/login/          the sign-in screen
    (app)/dashboard/       the dashboard
    (app)/studio/          Image Studio: page, canvas editor, drafts and export
    api/auth/              Discord sign-in, password sign-in, sign out, who am I
    api/bot/[...path]/     the server-side proxy to the API
    lib/                   session, Discord, access rules, the API helper
```

## Rules

- **The browser never calls the API directly.** Everything goes through `/api/bot`,
  which checks the session and adds the admin key on the server (`lib/api.ts`).
- **Styles come from the tokens.** No colour, size or radius is written into a
  component. Button text on orange is charcoal, never white (white fails contrast).
- **Interface text is plain.** No em or en dashes, no hype, no emoji.
- **Access is default-deny.** A new page is closed until it is added to `MIN_TIER`
  in `lib/access.ts`.

## Checks

```bash
npm run typecheck
npm run lint
npm test
```
