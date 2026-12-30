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
| Dashboard | `/dashboard` | The last 30 days of image work, recent images, recent batches |
| Image Studio | `/studio` | Every batch the team has made: search, filter, archive |
| A batch | `/studio/new`, `/studio/[id]` | From "what are you making" to finished images and words. Saved as you type, made in the background |
| Video Studio | `/videos`, `/videos/new`, `/videos/[id]` | The eight steps from an idea to a finished video. Steps 1 to 4, Scenario, Choices, Prompt and Previews, are built. With `VIDEO_STUDIO_SAVE=on` on the API, `/videos` is the team's list and each video is saved as you go. With it off, `/videos` is one video kept in the browser. The prompt and the previews need `VIDEO_STUDIO=on` on the API. A person's own scenario starts from the plus in the grid: its picture is made first, and then joins the team's scenarios; the other steps are still to come |

## Run it locally

Needs Node 22 and the API (`leapsandrebounds-ai-api`, `v2` branch) running on port 8787.

```bash
npm install
cp .env.example .env.local     # fill in the values
BOT_ORIGIN=http://localhost:8787 npm run dev    # http://localhost:3000
```

Discord sign-in only works on addresses registered in the Discord developer portal
(`localhost:3000` is one). The team password works anywhere.

Batches and competitor research are switched on by the API (`features` in
`/admin/studio/options`). With them off, `/studio` is the single workspace with drafts kept in
the browser.

## Layout

```
src/
  proxy.ts                 runs before every page: session, then access
  styles/
    tokens.css             every colour, size and radius (the logo's palette)
    ui.css                 shared components: button, input, chip, tile, modal, toast
    app.css                the frame, the sign-in screen, the dashboard
    studio.css             Image Studio and the canvas editor
    batches.css            the batch list, rounds, competitor research
    videos.css             Video Studio: the step cards and the open step
    video-editor.css       the video editor
  components/AppShell.tsx  logo, navigation, who is signed in
  components/Dialog.tsx    the one dialog: focus, Escape, unsaved changes
  components/video-editor/ the video editor, for any page (see below)
  app/
    (auth)/login/          the sign-in screen
    (app)/dashboard/       the dashboard
    (app)/studio/          Image Studio
      batches.ts, research.ts, contrast.ts, zip.ts   the rules, with no React or network, and tested
      _hooks/              the form, saving a batch, the list, research
      _components/         list, workspace, research
    api/auth/              Discord sign-in, password sign-in, sign out, who am I
    api/bot/[...path]/     the server-side proxy to the API
    lib/                   session, Discord, access rules, the API helper
```

## The video editor

`components/video-editor` is one component with no knowledge of the page it is on. It uses no
packages beyond React.

```tsx
import { VideoEditor, newProject } from "@/components/video-editor";

<VideoEditor
  key={video.id}                     // another key opens another project
  media={files}                      // { id, kind: "video" | "image" | "audio", name, url, seconds }
  project={saved ?? newProject("9:16", files)}
  onSave={project => save(project)}  // a second after the last change; throw when it failed
  onUpload={file => store(file)}     // returns the stored file as media; without it, no files can be added
  onExport={project => make(project)} // makes the final file; without it, there is no Export button
  exportName="Make the video"        // what that button says
/>
```

The project is one JSON document (`project.ts`) that holds ids and never addresses. The editor does
not make the MP4 itself: whatever does has to follow the same rules as `Stage.tsx`. For Video Studio's
step 7 that is `utils/video-studio/edit/render.ts` in the API: change both together. To try it with
your own files, open `/videos/editor` under `npm run dev`; that page does not exist in production.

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

Browser tests drive the Chrome on your machine and never spend money:

```bash
npm run test:e2e                                    # the studio with batches off, against npm run dev
npm run studio:sandbox                              # in the API repo: real routes, stand-ins for paid services
BOT_ORIGIN=http://localhost:8799 BOT_API_KEY=sandbox-admin npm run dev
E2E_SANDBOX=http://localhost:8799 npm run test:e2e  # everything, with batches and research
```
