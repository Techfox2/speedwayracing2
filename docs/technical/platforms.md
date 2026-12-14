# Platforms

> **Status: Draft.**

## Builds

| | Web | PC |
|---|---|---|
| Delivery | Static website on the owner's own server, deployed over SSH (`pnpm deploy:web`, [below](#web-hosting-prompt-18-part-d)); maybe portals like itch.io later | Installer/download: Steam, itch.io |
| Wrapper | None | Tauri or Electron (see [ADR 0001](../decisions/0001-tech-stack.md)) |
| Order | First (M2, 0.1.0) | Windows first (M6), then macOS, Linux |
| Input | Keyboard, gamepad (Gamepad API); desktop browsers only at launch (#8) | Keyboard, gamepad, vibration |
| Saves | Local storage in the browser (settings, seasons); cloud saves only with accounts (M4) | Local files + cloud |
| Updates | Instant on deploy (one atomic switch; the page is never cached, its hashed files are) | Auto-update via store/wrapper |
| Graphics | Low / High presets | Higher presets available |

Both builds come from the **same client code**; platform differences sit behind a small platform layer (`client/src/platform/platform.ts`).

## Performance targets – Draft

| Target | Web | PC |
|---|---|---|
| Frame rate | 60 fps on a mid-range laptop (integrated GPU) | 60 fps minimum spec, 120+ fps recommended |
| Initial download | < 15–20 MB before first race; stream the rest | Installer size flexible (< 500 MB goal) |
| Time to first race | < 15 s on broadband | < 10 s from launch |
| Memory | < 1 GB tab memory | < 2 GB |

## Graphics quality presets

Chosen on the settings screen ("Graphics: Low / High"; on the start screen until prompt 18 part C moved it there, reached from the start screen and the pause menu) and saved in the browser; there is no other graphics menu yet. Changing it mid-race rebuilds the renderer and keeps the race. The default is **Low** on clearly weak machines (software rendering, 4 or fewer CPU cores, or 4 GB or less memory as the browser reports it) and **High** otherwise, including integrated GPUs (`client/src/render/quality.ts`). The presets are visual only; the physics always runs 60 steps per second.

| Setting | Low | High |
|---|---|---|
| Sun shadows | Off (hard blob under each car) | On, hard-edged, 2048² map following the camera |
| Outlines (cel shading) | 75 % width, none beyond 260 m | Full width (2 px), thinning with distance |
| Anti-aliasing | Off | On (MSAA) |
| Pixel ratio | 1 | Up to 2 |
| Detailed car model within | 16 m | 45 m |
| Crowd | 20 % of seats, simple blocks | 55 % of seats, head and body |
| Catch fence | Posts every 12 m, no mesh | Posts every 6 m with mesh panels |
| Trees / bushes / parked cars | 110 / 30 / 40 | 280 / 120 / 140 |
| Flags | Off | On |
| Texture anisotropy | 1 | 8 |

### Measured numbers (prompt 04, 12 cars on the grid, 1280×720)

Draw calls and triangles per frame from Three.js's renderer (shadow pass included). Texture memory is an estimate (RGBA8 plus mipmaps, plus the shadow map).

| View | Before (box cars) | Low | High |
|---|---|---|---|
| Car front 3/4 | 29 calls, 3.1k tris | 46 calls, 185k tris | 144 calls, 615k tris |
| 12-car grid | 141 calls, 5.1k tris | 92 calls, 201k tris | 185 calls, 635k tris |
| Chase view in a turn | 138 calls, 5.1k tris | 72 calls, 128k tris | 76 calls, 155k tris |
| Start/finish with grandstands | 128 calls, 4.9k tris | 87 calls, 199k tris | 178 calls, 632k tris |
| Wide venue | 167 calls, 5.6k tris | 96 calls, 214k tris | 89 calls, 714k tris |
| Texture memory | 0.9 MB | 5.7 MB | 21.7 MB (16 MB of it the shadow map) |

Most triangles on High are the instanced crowd (about 10,000 spectators of 48 triangles); the crowd is split into three groups so stands out of view are skipped. Low draws fewer calls than the old box cars because each prop is merged or instanced.

Download (production build): JavaScript 696 kB (184 kB gzipped; was 579 / 150 kB), models 139 kB + 364 kB (33 kB + 49 kB gzipped), CSS 5 kB, **about 0.7 MB in total**, well within the 15–20 MB budget.

### Measured numbers (prompt 07, cel shading and outlines)

Same views and machine, 12 cars, 1280×720 at device scale 2 (High's pixel ratio 2). "Before" is the build just before prompt 07. The outline hull ([ADR 0009](../decisions/0009-cel-shaded-rendering-and-outlines.md)) doubles the triangles of outlined meshes but adds no draw calls; the car's body, glass and decals now share one material.

| View | Before, Low | After, Low | Before, High | After, High |
|---|---|---|---|---|
| Car front 3/4 | 46 calls, 193k tris | 45 calls, 388k tris | 144 calls, 622k tris | 111 calls, 1.46M tris |
| Car rear 3/4 | 100 calls, 210k tris | 87 calls, 433k tris | 188 calls, 638k tris | 156 calls, 1.53M tris |
| 12-car grid | 92 calls, 209k tris | 82 calls, 426k tris | 185 calls, 641k tris | 155 calls, 1.53M tris |
| Chase view in a turn | 78 calls, 139k tris | 63 calls, 247k tris | 85 calls, 166k tris | 101 calls, 524k tris |
| Start/finish with grandstands | 87 calls, 208k tris | 77 calls, 422k tris | 178 calls, 638k tris | 148 calls, 1.52M tris |
| Wide venue | 96 calls, 223k tris | 86 calls, 453k tris | 89 calls, 721k tris | 79 calls, 1.50M tris |
| Texture memory | 5.7 MB | 9.6 MB | 21.7 MB | 25.6 MB |

Texture memory grows by the decal atlas (1024² with mipmaps) and the sign textures, which replace the old noise textures.

**Frame time** (`node tests/e2e/frame-time.mjs`: chase camera, autopilot, 12 cars, 1280×720 at pixel ratio 1, software rendering, mean of two runs each): Low **70.5 → 74.3 ms** (14.2 → 13.5 fps, about 5 % slower), High **196 → 249 ms** (5.1 → 4.0 fps, about 27 % slower). Low stays within its budget relative to before; High's extra cost is mostly the doubled crowd (open question #32).

Download (production build, prompt 07): JavaScript 728 kB (196 kB gzipped; was 679 / 177 kB), models 175 kB + 432 kB, fonts 206 kB (Saira Condensed Black, Atkinson Hyperlegible Regular and Bold), CSS 9 kB: **about 1.6 MB in total**, well within the 15–20 MB budget.

### Measured numbers (prompt 08, per track)

Same machine and method: 12 cars, 1280×720 at device scale 2 for the renderer numbers (`tests/e2e/screenshots.mjs --track <id>`), and pixel ratio 1 for frame time (`tests/e2e/frame-time.mjs`). Draw calls / triangles per view:

| Track | Grid, Low | Chase in a turn, Low | Wide venue, Low | Grid, High | Chase in a turn, High | Wide venue, High |
|---|---|---|---|---|---|---|
| Proving Oval | 82 / 434k | 64 / 286k | 86 / 461k | 155 / 1.61M | 71 / 784k | 79 / 1.58M |
| Dustvale Bowl | 83 / 382k | 65 / 237k | 85 / 405k | 157 / 1.51M | 92 / 696k | 80 / 1.59M |
| Brinecliff Speedway | 86 / 511k | 68 / 304k | 88 / 529k | 151 / 1.67M | 71 / 709k | 81 / 1.56M |
| Larkmoor Superspeedway | 83 / 624k | 63 / 264k | 85 / 633k | 156 / 1.92M | 66 / 429k | 78 / 1.78M |

**Frame time** (chase camera, autopilot, software rendering). Software-rendering times on this machine vary by up to ±15% from run to run, so the Proving Oval and Larkmoor are the median of three alternating 12 s runs; Dustvale and Brinecliff are single 8 s runs on a quiet machine.

| Track | Low | vs Proving Oval, Low | High |
|---|---|---|---|
| Proving Oval (before prompt 08, same machine) | 84.7 ms | – | 321 ms |
| Proving Oval | 81.4 ms | – | 297 ms |
| Dustvale Bowl | 73.0 ms | −10% | 266 ms |
| Brinecliff Speedway | 78.8 ms | −3% | 301 ms |
| Larkmoor Superspeedway | 84.7 ms | +4% | 368 ms |

Every track stays within the Low budget (no more than ~10% slower than the Proving Oval on Low). The Proving Oval itself is unchanged within the noise: the shape pass added ~5% triangles in the chase view (272k → 286k on Low). Larkmoor first had 22 two-tier sections on the front stretch and 6 per turn, which measured +24% on Low. It now has 16 and 4, still a 384 m main stand. On High, Larkmoor is ~24% slower than the Proving Oval (the long two-tier stand and 4 km of trackside), which counts towards open question #32. The crowd is capped at the Proving Oval's seat count on every track (`CROWD_BUDGET_SEATS`), so bigger venues thin their crowd rather than draw more people.

Download: the venue model grows to 1.06 MB (new props, and a gantry and footbridge per track width); the JavaScript grows to 715 kB (190 kB gzipped). About 2 MB in total, well within the budget.

Frame rate has not been measured on a real GPU yet: the test machine has none, and software rendering (SwiftShader, 1280×720, pixel ratio 1) gives 26 fps before, 17 fps on Low and 6 fps on High, which shows Low is clearly cheaper but says little about an integrated GPU. TODO(open-question #32): measure on a mid-range laptop and adjust High if it misses 60 fps.

## Web release (prompt 18 part D)

The first public release is **0.1.0**, free in desktop browsers, with no ads, purchases, accounts, analytics or cookies: the game keeps the player's settings and seasons in the browser's storage and sends nothing anywhere.

- **Version:** `GAME_VERSION` in `shared/src/game-info.ts`, the only place it is written. The about screen shows it, the built page carries it in `<meta name="version">`, and every deploy names its release after it.
- **Release build** (`pnpm build`): relative paths (`base: "./"`), so the build runs from any folder of a server (and later inside the PC wrapper); hashed file names under `assets/`; Three.js in a chunk of its own (`three-<hash>.js`), which changes far less often than the game, so a returning player's browser keeps it across releases; and a **Brotli (`.br`) and gzip (`.gz`) copy** of every text file and model over 1 kB beside it, at the strongest settings (`client/src/bundle/precompress.mjs`, only `node:zlib`). Measured for 0.1.0: 17 files, **3.7 MB as built, 0.59 MB with Brotli** (0.84 MB with gzip) — the venue props 1.37 MB → 73 kB, Three.js 611 → 124 kB, the game 277 → 86 kB, each car 175–243 → 26–40 kB. Well inside the 15–20 MB budget above.
- <a id="unsupported-devices-prompt-18-part-d"></a>**Unsupported devices (#8: desktop browsers only at launch).** Before anything loads, the platform layer checks for WebGL2 and for a phone or tablet (the browser's own "mobile" hint; a phone or tablet user agent; an iPad that calls itself a Mac but has a touch screen; or a touch-only screen with no mouse). Either way the game shows one panel in the design language instead of the start screen: "CFT Academy runs in a desktop browser for now; an iPhone version is planned", with a line on why (no WebGL2: try an up-to-date Chrome, Edge, Firefox or Safari, or turn on hardware acceleration). A touch laptop with a mouse or trackpad counts as a desktop. `client/src/ui/unsupported-screen.ts`, `platform.device()`.
- **Running slowly on High:** if the frame rate stays under 40 fps for 10 s of racing on High, a tip suggests Graphics: Low (Settings, in the pause menu or on the start screen), once per visit, for 8 s. It never switches by itself. Real-GPU numbers are still open (#32); this protects players until then.

### Web hosting (prompt 18 part D)

<a id="web-hosting-prompt-18-part-d"></a>Open question #9 is answered: **the owner's own server, reached over SSH** (owner, 2026-12-14). The game is a static site, so any web server works; the examples are for nginx and Apache. The steps the owner follows are in the [release checklist](release-checklist.md).

- **`pnpm deploy:web`** (`tools/deploy/deploy-web.mjs`, only Node, `ssh` and `rsync`): settings from environment variables or a git-ignored `deploy.env` at the repo root (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH` required; `DEPLOY_PORT` 22, `DEPLOY_KEEP` 5 and `DEPLOY_SSH_KEY` optional; `deploy.env.example` shows the format with placeholders; see the [README](../../README.md#deploying-the-web-version)). Values are checked strictly before they reach a remote command. A deploy refuses a working tree with uncommitted changes, runs `pnpm build`, uploads `client/dist` with rsync into a new folder `DEPLOY_PATH/releases/<version>-<commit>/` (files unchanged since the live release are hard-linked to it, not uploaded again), then points `DEPLOY_PATH/current` at it with one rename (a new symlink moved over the old one), so a visitor gets either the old release or the new one, never half of each. It appends the release to `DEPLOY_PATH/.deploy-history` and deletes the releases beyond the newest `DEPLOY_KEEP` (never the live one). `--rollback` points `current` back at the release that was live before (again: one further back). `--dry-run` prints every command and connects to nothing. The switch uses GNU `mv -T` (any Linux server); a BSD or macOS server needs `mv -h` instead.
- **Server configuration:** [`deploy/nginx.conf.example`](../../deploy/nginx.conf.example) and [`deploy/apache.htaccess.example`](../../deploy/apache.htaccess.example): serve `DEPLOY_PATH/current`; HTTP only for the Let's Encrypt challenge and a redirect to HTTPS (certbot, `--webroot`); MIME types for `.glb` (`model/gltf-binary`) and `.ttf`; the `.br` / `.gz` copies sent as they are, with `Vary: Accept-Encoding`; hashed `assets/` cached for a year (`immutable`), the page and icons `no-cache`; security headers on every response: a Content-Security-Policy that allows only the site's own files (images also from `data:` and `blob:`), HSTS, `nosniff`, `Referrer-Policy: no-referrer`, a Permissions-Policy that turns off camera, microphone, location, payment and USB, and `Cross-Origin-Opener-Policy: same-origin`. The game loads no external script, font or image and makes no request to another site, so it passes this CSP.
- **Tested in this session (prompt 18 part D):** the deploy script against a local OpenSSH server in the container (a throwaway user with a key, `DEPLOY_PATH` a local folder, port 2222): a first deploy; four more releases from a scratch clone (hard links: an unchanged file had one inode across the three kept releases; the oldest releases pruned at `DEPLOY_KEEP=3`); two rollbacks stepping back release by release and a third refused with a clear message; a deploy after a rollback (pruning the release rolled back from); a refusal on a dirty tree; refusals of missing or unsafe settings; the dry run. Then the example nginx config, unchanged except for the domain, certificate, root and ports (a self-signed certificate, nginx 1.24 with the Brotli module), served the deployed `current`: Brotli and gzip copies by `Accept-Encoding`, the MIME types, cache and security headers, the redirect and HTTP/2, all checked with curl; and [`tests/e2e/deploy-smoke.mjs`](../../tests/e2e/deploy-smoke.mjs) against it in Chromium: no CSP violation, no console error, no failed request, audio on the first key, About shows the version, a race runs. **Not tested here:** a real server and domain, a real Let's Encrypt certificate, the Apache example (no Apache in the container; written to match the nginx one), the Brotli module missing (then the `.gz` copies serve), a BSD server, and a real network's speed.

## Minimum specs – Draft (to be validated by testing)

| | Minimum | Recommended |
|---|---|---|
| OS | Windows 10 64-bit; recent macOS; Ubuntu 22.04+ | Same |
| CPU | 4 cores, ~2015 era | 6 cores, recent |
| GPU | Integrated GPU with WebGL2 | Dedicated GPU (WebGPU-capable) |
| RAM | 4 GB | 8 GB |
| Browser (web) | Latest Chrome, Edge, Firefox, Safari with WebGL2 | Same; WebGPU where available |

## Store notes

- **Steam:** needs a Steamworks account and app fee; achievements, cloud saves, overlay, Steam Input, rich presence. Steam integration through the desktop wrapper (needs a native bridge — a factor in Tauri vs Electron).
- **itch.io:** easy for both web (HTML5 upload) and PC builds; good for early testing.
- **Web portals (later):** check each portal's rules on ads, logins and external accounts.
- Code signing for Windows and notarisation for macOS are required for smooth installs.

## Open questions

- WebGL2 only, or WebGPU with WebGL2 fallback?
- ~~Mobile browser: supported, or "desktop browser only" at launch?~~ Desktop browsers only at launch (#8, prompt 18 part D).
- Steam release timing and price/business model (#7, #20).
- Which web portals, if any?
