# Release checklist (web)

> **Status: Living document** (prompt 18 part D). Run it for every web release, from 0.1.0 on. The PC and iPhone versions get their own lists when they exist ([platforms.md](platforms.md)).

The web version is a static site: `pnpm build` makes `client/dist/`, and `pnpm deploy:web` uploads it to the owner's own server over SSH as an atomic release ([tools/deploy/deploy-web.mjs](../../tools/deploy/deploy-web.mjs)). Nothing in the game talks to a server: no accounts, analytics, ads or cookies; settings and championships stay in the player's browser.

## 1. Before the release

- [ ] The version: `GAME_VERSION` in [`shared/src/game-info.ts`](../../shared/src/game-info.ts) is the one place it is written (the about screen, the page's `<meta name="version">` and the release folder name read it). Raise it: patch for fixes (0.1.1), minor for new content (0.2.0).
- [ ] [`roadmap/changelog.md`](../../roadmap/changelog.md): a section for the version, in player-facing words, with the date.
- [ ] Shipped ideas moved to `ideas/shipped/`, the roadmap ticked (CLAUDE.md).
- [ ] Every third-party file has a row in [`assets/CREDITS.md`](../../assets/CREDITS.md), and the about screen's credits (`client/src/ui/about-screen.ts`) match it.
- [ ] All checks pass on the commit to release, with Node 26:
  `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check`, `pnpm logo:build --check`, `pnpm track check --all`.
- [ ] The golden hashes in `shared/` are unchanged unless the release changes physics on purpose (then the changelog says so).
- [ ] The working tree is clean and the commit is pushed (the deploy refuses uncommitted changes; the release folder carries the commit).

## 2. Look at the build

- [ ] `pnpm build` reports no errors; `client/dist/` has `index.html`, the icons, `assets/` with hashed names, and a `.br` and `.gz` copy beside each text file and model.
- [ ] Download size: 0.1.0 is 3.7 MB as built, 0.6 MB with Brotli ([platforms.md](platforms.md#web-release-prompt-18-part-d) has the latest numbers). A big jump needs a reason.
- [ ] `pnpm --filter @game/client preview` and play a race in a desktop browser: title, how to play, settings (sound, graphics), a quick race, a championship round, about.
- [ ] A human listen with headphones (the audio guide's review list) when the sound changed.

## 3. Pre-release playtest (about 20 minutes)

On a desktop computer with a real GPU, in Chrome or Edge and in Firefox (Safari too if you have a Mac), from a fresh private window, once with the keyboard and once with a gamepad:

- [ ] The title screen: the logo, the framing line, the browser tab's name and icon. The first key starts the menu music; M mutes and unmutes.
- [ ] How to play, Settings and About open, read well and close (Esc, B). Change a volume and the graphics, reload: they are remembered.
- [ ] A quick race in each series on a different track each: the first-race hints show once; the engines, tyres, kerbs and crowd sound right; the HUD is readable; the race reaches the results.
- [ ] A pit stop on an oval (the limiter beep, the air guns, the timer).
- [ ] A championship round: pause, How to play and Settings from the pause menu, then Retire: the round is a DNF and the season carries on.
- [ ] Graphics High holds a smooth frame rate on the machine; if not, the "Running slowly?" tip appears within about 10 s and Low helps.
- [ ] Switch to another browser tab during a race: the race pauses and the sound stops; back again, it resumes from the pause menu.
- [ ] Note anything odd in a playtest file ([docs/playtests/](../playtests/README.md)) and fix it before the release, or write it down as known.

## 4. Deploy

First time on a server: see [platforms.md](platforms.md#web-hosting-prompt-18-part-d) (the folder, the SSH key, the web server example and HTTPS).

```sh
cp deploy.env.example deploy.env        # once; fill in your own server details (git-ignored)
pnpm deploy:web --dry-run               # shows the release name and every command; connects to nothing
pnpm deploy:web                         # build, upload releases/<version>-<commit>/, switch `current`
```

- [ ] The dry run shows the right host, folder and release name.
- [ ] The deploy prints `live: <version>-<commit>`.

## 5. After the deploy

- [ ] The smoke test against the live site (a browser run: title, version, headers, audio, About, a race; it fails on any console error or Content-Security-Policy violation):
  `node tests/e2e/deploy-smoke.mjs https://your-domain/`
- [ ] Open the site in a fresh private window: the title shows the game's name and the about screen the new version.
- [ ] The browser's developer tools show no console errors and no Content-Security-Policy reports.
- [ ] Response headers: `Content-Encoding: br` (or gzip) on the JavaScript, `Cache-Control: no-cache` on `index.html`, a year and `immutable` on `assets/`, the security headers on every response.
- [ ] A phone or tablet shows the "desktop browsers only" message.
- [ ] Play one quick race to the flag.

## 6. If something is wrong

```sh
pnpm deploy:web --rollback              # `current` back to the release before; instant
```

Then fix, raise the patch version and release again. The server keeps the newest `DEPLOY_KEEP` releases (default 5).
