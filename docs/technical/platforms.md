# Platforms

> **Status: Draft.**

## Builds

| | Web | PC | iPhone (planned, M7) |
|---|---|---|---|
| Delivery | Static website on the owner's own server, deployed over SSH (`pnpm deploy:web`, [below](#web-hosting-prompt-18-part-d)); maybe portals like itch.io later | Installer/download: Steam, itch.io | App Store |
| Wrapper | None | **Electron** ([ADR 0012](../decisions/0012-pc-wrapper.md), Accepted 2026-12-18; `desktop/`) | Open (#71): the web game in a native shell, or a native rebuild |
| Order | First (M2, 0.1.0) | Second: Windows first (M6), then macOS, Linux | Third (M7) |
| Input | Keyboard, gamepad (Gamepad API); desktop browsers only at launch (#8) | Keyboard, gamepad, vibration | Touch ([draft](../game-design/controls.md#touch-controls-draft-prompt-18-part-e)), MFi / Xbox / PlayStation pads |
| Saves | Local storage in the browser (settings, seasons); cloud saves only with accounts (M4) | Local files (+ Steam Cloud) | On the device (+ iCloud) |
| Updates | Instant on deploy (one atomic switch; the page is never cached, its hashed files are) | Auto-update via store/wrapper | App Store review for every update |
| Graphics | Low / High presets | Low / High, a render scale; higher presets later | A phone preset below Low |

All builds come from the **same client code**; platform differences sit behind a small platform layer (`client/src/platform/platform.ts`).

## Performance targets – Draft

| Target | Web | PC |
|---|---|---|
| Frame rate | 60 fps on a mid-range laptop (integrated GPU) | 60 fps minimum spec, 120+ fps recommended |
| Initial download | < 15–20 MB before first race; stream the rest | Installer size flexible (< 500 MB goal) |
| Time to first race | < 15 s on broadband | < 10 s from launch |
| Memory | < 1 GB tab memory | < 2 GB |

## Graphics quality presets

Chosen on the settings screen ("Graphics: Low / High / Ultra"; on the start screen until prompt 18 part C moved it there, reached from the main menu and the pause menu) and saved in the browser; there is no other graphics menu yet. Changing it mid-race rebuilds the renderer and keeps the race. The default is **Low** on clearly weak machines (software rendering, 4 or fewer CPU cores, or 4 GB or less memory as the browser reports it) and **High** otherwise, including integrated GPUs (`client/src/render/quality.ts`). The presets are visual only; the physics always runs 60 steps per second.

| Setting | Low | High | Ultra (prompt 20 part B) |
|---|---|---|---|
| Sun shadows | Off (hard blob under each car) | On, hard-edged, 2048² map following the camera | As High, 4096² map |
| Outlines (cel shading) | 75 % width, none beyond 260 m | Full width (2 px), thinning with distance | As High |
| Anti-aliasing | Off | On (MSAA) | MSAA and 1.25 × supersampling |
| Pixel ratio | 1 | Up to 2 | Up to 2, × 1.25 |
| Detailed car model within | 16 m | 45 m | 80 m |
| Crowd | 20 % of seats, simple blocks | 55 % of seats, head and body | Every seat (within the crowd budget), head and body |
| Catch fence | Posts every 12 m, no mesh | Posts every 6 m with mesh panels | Posts every 4 m with mesh panels |
| Trees / bushes / parked cars | 110 / 30 / 40 | 280 / 120 / 140 | 420 / 200 / 220 |
| Flags | Off | On | On |
| Texture anisotropy | 1 | 8 | 16 |

**Ultra** (prompt 20 part B, web and PC) is for strong PCs and never the default. It has the same safety as High: after 10 s of racing under 40 frames per second the game suggests a lighter preset once (High or Low). The render scale of the PC app's Display settings multiplies the pixel ratio of any preset (100% leaves it as in this table); together the drawing resolution is capped at 4 × the window's size. Ultra and the render scale are not yet measured on real hardware (#32).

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

### Measured numbers (prompt 22, the new menus and race display)

Same method: software rendering, 1280×720 at pixel ratio 1, the Proving Oval with 12 stock cars and the autopilot. The menu before was the start screen over a parked grid on the whole track; now it is the pit garage, a small scene of its own.

| | Before | Now |
|---|---|---|
| Main menu, Low | 137 ms · 76 draw calls / 431k triangles | **68 ms** · 15 / 46k |
| Main menu, High | 465 ms · 149 / 1.60M | **133 ms** · 21 / 76k |
| Race, Low | 93 ms | 93 ms |
| Race, High (median of three 20 s runs) | 242 ms | 234 ms |

Menu and Low rows are the mean of two 10 s runs. Runs of the same build differ by up to 15% on this machine, and more on High, where a run also depends on how the cars bunch up: read the race rows as "no change". They say nothing about a real GPU (#32). The race itself draws what it drew before: `pnpm track check --all` stays within 100 draw calls / 700k triangles per view on Low (worst: Fernhallow Park, 84 / 520k). The track page and race setup show the real venue behind them (race setup: 75 / 430k on Low).

Download (production build): JavaScript 1.03 MB, CSS 63 kB, **about 4.1 MB in total uncompressed** with every car, prop, font and icon, most of it models; text files and models also have Brotli copies. The new interface added about 40 kB of game code and 29 kB of styles (about 20 kB gzipped together), and no pictures, fonts or libraries. Well within the 15–20 MB budget.

## Web release (prompt 18 part D)

The first public release is **0.1.0**, free in desktop browsers, with no ads, purchases, accounts, analytics or cookies: the game keeps the player's settings and seasons in the browser's storage and sends nothing anywhere.

- **Version:** `GAME_VERSION` in `shared/src/game-info.ts`, the only place it is written. The about screen shows it, the built page carries it in `<meta name="version">`, and every deploy names its release after it.
- **Release build** (`pnpm build`): relative paths (`base: "./"`), so the build runs from any folder of a server (and later inside the PC wrapper); hashed file names under `assets/`; Three.js in a chunk of its own (`three-<hash>.js`), which changes far less often than the game, so a returning player's browser keeps it across releases; and a **Brotli (`.br`) and gzip (`.gz`) copy** of every text file and model over 1 kB beside it, at the strongest settings (`client/src/bundle/precompress.mjs`, only `node:zlib`). Measured for 0.1.0: 17 files, **3.7 MB as built, 0.59 MB with Brotli** (0.84 MB with gzip) — the venue props 1.37 MB → 73 kB, Three.js 611 → 124 kB, the game 277 → 86 kB, each car 175–243 → 26–40 kB. Well inside the 15–20 MB budget above.
- <a id="unsupported-devices-prompt-18-part-d"></a>**Unsupported devices (#8: desktop browsers only at launch).** Before anything loads, the platform layer checks for WebGL2 and for a phone or tablet. **Only the operating system decides** (`isPhoneOrTablet` in `client/src/platform/platform.ts`): the browser's own "mobile" hint, a phone or tablet user agent (Android, iPhone, iPad, iPod), or an iPad that calls itself a Mac but has a touch screen. Windows, ChromeOS and Linux desktops always count as desktops, **whatever their pointer**: a Surface or other 2-in-1 reports touch as its main pointer in tablet posture, but runs the desktop browser with a keyboard (the earlier touch-only-pointer rule wrongly blocked it; fixed 2026-12-18, playtest 05). Without WebGL2 the game shows one panel in the design language instead of the start screen, with why and what to try. On a phone or tablet the panel says "CFT Academy runs in a desktop browser for now; an iPhone version is planned" and offers **Play anyway** (any key press does the same), for a tablet with a keyboard or a gamepad. `client/src/ui/unsupported-screen.ts`, `platform.device()`.
- **Running slowly on High:** if the frame rate stays under 40 fps for 10 s of racing on High, a tip suggests Graphics: Low (Settings, in the pause menu or on the main menu), once per visit, for 8 s. It never switches by itself. Real-GPU numbers are still open (#32); this protects players until then.

### Web hosting (prompt 18 part D)

<a id="web-hosting-prompt-18-part-d"></a>Open question #9 is answered: **the owner's own server, reached over SSH** (owner, 2026-12-14). The game is a static site, so any web server works; the examples are for nginx and Apache. The steps the owner follows are in the [release checklist](release-checklist.md).

- **`pnpm deploy:web`** (`tools/deploy/deploy-web.mjs`, only Node, `ssh` and `rsync`): settings from environment variables or a git-ignored `deploy.env` at the repo root (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH` required; `DEPLOY_PORT` 22, `DEPLOY_KEEP` 5 and `DEPLOY_SSH_KEY` optional; `deploy.env.example` shows the format with placeholders; see the [README](../../README.md#deploying-the-web-version)). Values are checked strictly before they reach a remote command. A deploy refuses a working tree with uncommitted changes, runs `pnpm build`, uploads `client/dist` with rsync into a new folder `DEPLOY_PATH/releases/<version>-<commit>/` (files unchanged since the live release are hard-linked to it, not uploaded again), then points `DEPLOY_PATH/current` at it with one rename (a new symlink moved over the old one), so a visitor gets either the old release or the new one, never half of each. It appends the release to `DEPLOY_PATH/.deploy-history` and deletes the releases beyond the newest `DEPLOY_KEEP` (never the live one). `--rollback` points `current` back at the release that was live before (again: one further back). `--dry-run` prints every command and connects to nothing. The switch uses GNU `mv -T` (any Linux server); a BSD or macOS server needs `mv -h` instead.
- **Server configuration:** [`deploy/nginx.conf.example`](../../deploy/nginx.conf.example) and [`deploy/apache.htaccess.example`](../../deploy/apache.htaccess.example): serve `DEPLOY_PATH/current`; HTTP only for the Let's Encrypt challenge and a redirect to HTTPS (certbot, `--webroot`; the first certificate comes before the HTTPS block is switched on, steps at the top of the nginx example); MIME types for `.glb` (`model/gltf-binary`) and `.ttf`; the `.br` / `.gz` copies sent as they are, with `Vary: Accept-Encoding`; hashed `assets/` cached for a year (`immutable`), the page and icons `no-cache`; security headers on every response: a Content-Security-Policy that allows only the site's own files (images also from `data:` and `blob:`), HSTS, `nosniff`, `Referrer-Policy: no-referrer`, a Permissions-Policy that turns off camera, microphone, location, payment and USB, and `Cross-Origin-Opener-Policy: same-origin`. The game loads no external script, font or image and makes no request to another site, so it passes this CSP.
- **Tested in this session (prompt 18 part D):** the deploy script against a local OpenSSH server in the container (a throwaway user with a key, `DEPLOY_PATH` a local folder, port 2222): a first deploy; four more releases from a scratch clone (hard links: an unchanged file had one inode across the three kept releases; the oldest releases pruned at `DEPLOY_KEEP=3`); two rollbacks stepping back release by release and a third refused with a clear message; a deploy after a rollback (pruning the release rolled back from); a refusal on a dirty tree; refusals of missing or unsafe settings; the dry run; and, once part D was pushed, a fresh clone of the branch (install, build, deploy, smoke test), which confirms that everything the build needs is committed (the compression plugin had first been put in a folder the repo's `.gitignore` hides; it lives in `client/src/bundle/`). Then the example nginx config, unchanged except for the domain, certificate, root and ports (a self-signed certificate, nginx 1.24 with the Brotli module), served the deployed `current`: Brotli and gzip copies by `Accept-Encoding`, the MIME types, cache and security headers, the redirect and HTTP/2, all checked with curl; and [`tests/e2e/deploy-smoke.mjs`](../../tests/e2e/deploy-smoke.mjs) against it in Chromium: no CSP violation, no console error, no failed request, audio on the first key, About shows the version, a race runs. **Not tested here:** a real server and domain, a real Let's Encrypt certificate, the Apache example (no Apache in the container; written to match the nginx one), the Brotli module missing (then the `.gz` copies serve), a BSD server, and a real network's speed.

## PC version plan (prompt 18 part E)

<a id="pc-version-plan-prompt-18-part-e"></a>The owner's order (2026-12-14): the free web version first, **then a proper PC version**, then the iPhone version (#7). The PC version is the same game in a desktop wrapper, Windows first, then macOS and Linux (milestone M6). Prompt 20 built its first part: the Electron app (`desktop/`), PC settings and key rebinding, and the builds; the table shows where each need stands.

| Need | Plan | Status |
|---|---|---|
| **Wrapper** (#19, closed) | **Electron** (the same Chromium on every OS, mature Steam bindings) | **Built (prompt 20 part A):** `@game/desktop` in `desktop/` loads the client build from inside the app through its own `app://` scheme (offline, the web release's CSP), sandboxed renderer, a minimal preload bridge, nothing loaded from or sent to the internet ([ADR 0012](../decisions/0012-pc-wrapper.md), Accepted; the owner's real-hardware checks still to do) |
| **Store** (#20) | Steam, itch.io, or both. Steam brings achievements, cloud saves, the overlay and Steam Input, and needs a Steamworks account | Open. What each store needs, a recommendation (itch.io first, then a paid Steam launch), draft achievements and a draft store page: [PC store preparation](#pc-store-preparation-prompt-20-part-d) (prompt 20 part D) |
| **Name** (#69) | A formal trademark check of "CFT Academy" before the paid release | Open |
| **Saves** | Settings and championships as JSON files in the user's app-data folder (a desktop `KeyValueStore` in the platform layer; the same keys as the web storage, so the formats match), so Steam Cloud or a manual backup can carry them | **Built (prompt 20 part A):** one file per key in `saves/` of the user-data folder (`%APPDATA%\CFT Academy\saves` on Windows, `~/Library/Application Support/CFT Academy/saves` on macOS, `~/.config/CFT Academy/saves` on Linux), written safely (temporary file, backup, atomic rename), a damaged file replaced by its backup |
| **Gamepad** | The Gamepad API as today (standard mapping, hot-plug, pause on disconnect); vibration on contact and kerbs; Steam Input if on Steam | Works in Chromium (e2e with a faked pad). **Vibration and button rebinding built (prompt 20 part B, web and PC):** rumble on contact, wall hits, kerbs and gravel through the Gamepad API's dual-rumble effect, with an on/off setting ([controls.md](../game-design/controls.md#rebinding-and-settings)) |
| **Window and resolution** | Fullscreen and windowed (F11 and Alt+Enter), the window remembered; the render resolution follows the window, with a render scale for slower and faster machines; the Low / High presets, and a higher preset | **Built (prompt 20 parts A and B):** F11 and Alt+Enter, size, position and fullscreen remembered, an 800 × 600 minimum; Settings → Display (the app only): Window, Render scale 50–200%, Frame rate 30 / 60 / 120 / 144 / Display / No cap, Vsync (after a restart); the **Ultra** preset (web and PC, below) |
| **Offline play** | Everything ships inside the app and the game needs no server: quick races and championships work with no network, as on the web | Already true of the client: no request leaves the page (the smoke test under the strict CSP in `deploy/` found none blocked) |
| **Audio** | Web Audio synthesis as on the web; in a wrapper sound can start at launch (no browser gesture rule) | Built (prompt 18 part B): the same code; in the PC app the menu music starts at launch (prompt 20) |
| **Signing and installers** | Windows code signing, macOS notarisation, a Linux AppImage or Steam's runtime | **Installers built, unsigned (prompt 20 part C):** electron-builder makes a Windows NSIS installer and portable .exe (x64, arm64), a macOS dmg (x64, arm64, on a Mac) and a Linux AppImage (x64); a CI workflow builds and smoke-tests all three on a version tag or by hand ([release-checklist.md](release-checklist.md#7-pc-build)). Signing and notarisation: before a paid release (below) |

**What 0.1.0 already provides for the PC version:** the platform layer is the only place that touches browser globals (storage, audio context, device checks, visibility), so a desktop platform swaps in file saves and fullscreen without touching the game; the build uses relative paths, so the built folder runs inside a wrapper (served through the wrapper's own protocol: Chromium refuses ES modules from `file://`); the synthesised audio needs no files; the settings screen (volumes, mute, graphics, hints) and the local saves exist; How to play and About exist; the game sends nothing anywhere. **Built in prompt 20 part A:** the `desktop/` package (`pnpm desktop:start`, `pnpm desktop:dev`), the desktop platform (`client/src/platform/desktop.ts`), file saves, the window and fullscreen, Quit, and the Electron e2e test (`tests/e2e/desktop.e2e.mjs`). **Built in prompt 20 part B:** the Display tab, key and button rebinding, controller vibration and the Ultra preset. **Built in prompt 20 part C:** the packages (electron-builder: Windows installer and portable .exe, macOS dmg, Linux AppImage; unsigned), the packaged-app smoke test and the CI workflow. **Prepared in prompt 20 part D (docs only):** the store comparison, draft achievements, a draft store page and the list of what a paid release still needs ([below](#pc-store-preparation-prompt-20-part-d)). **Still to build:** see the roadmap (M6); store integration, signing and the minimum-spec measurements (#32) come later.

## iPhone version plan (prompt 18 part E)

<a id="iphone-version-plan-prompt-18-part-e"></a>After the PC version, an **iPhone version** (milestone M7; the owner's order, #7). Today the web version shows phones the "desktop browsers only" screen (#8). Nothing is built yet.

**The approach is open (#71):**

| Option | How | For | Against |
|---|---|---|---|
| A. The web game in a native shell | A thin native app (Capacitor, or a WKWebView in a small Swift app) that loads the built game from inside the app | One codebase with web and PC; the shared physics, AI and audio unchanged | WKWebView's WebGL2 and Web Audio performance on older iPhones; App Store rule 4.2 ("minimum functionality") asks for an app that feels native, not a website in a frame |
| B. A native rebuild | Swift with Metal or SceneKit, or a game engine | Best performance, battery and feel | A second codebase; the shared TypeScript rules (physics, AI, championship) would have to be ported and kept in step, against ADR 0001's one-codebase rule |
| C. A hybrid | The game in the native shell (A), with native menus, haptics, Game Center and saves | Native feel where Apple checks for it; game code shared | Two UI stacks to keep in step |

**What it needs, whichever the approach:**

- **Touch controls** (none today): a first design is drafted in [controls.md](../game-design/controls.md#touch-controls-draft-prompt-18-part-e): steer by tilting or with thumb zones, auto-throttle, a brake zone. The input layer already merges sources (keyboard and gamepad), so touch becomes a third source.
- **Performance on phones:** 60 fps on a recent iPhone and 30 fps on older ones, within the phone's heat and battery: a phone preset below Low (fewer crowd and trees, no outlines on distant meshes, a lower render scale), smaller download (models and textures), and a measurement on real devices before choosing A or B.
- **App Store rules:** a developer account; review of every update; the privacy "nutrition label" (the game collects nothing, so "Data Not Collected"); age rating; if paid, Apple's payment rules (no other payment links); rule 4.2 for web-based apps (above); the trademark check (#69) before submitting.
- **Saves:** on the device (the app's storage), with iCloud as an option; moving a season between web, PC and iPhone needs accounts (M4) or an export file.
- **Screen and layout:** the HUD and menus for a phone screen in landscape (safe areas around the notch and home bar, larger touch targets, text at least 14 px).

## Minimum specs – Draft (to be validated by testing)

| | Minimum | Recommended |
|---|---|---|
| OS | Windows 10 64-bit; recent macOS; Ubuntu 22.04+ | Same |
| CPU | 4 cores, ~2015 era | 6 cores, recent |
| GPU | Integrated GPU with WebGL2 | Dedicated GPU (WebGPU-capable) |
| RAM | 4 GB | 8 GB |
| Browser (web) | Latest Chrome, Edge, Firefox, Safari with WebGL2 | Same; WebGPU where available |

## PC store preparation (prompt 20 part D)

<a id="pc-store-preparation-prompt-20-part-d"></a>What the paid PC release still needs, gathered so the owner can decide; **nothing here is decided** (open questions #7, #20, #32, #69, #72, #73). Prices and fees are as publicly listed in late 2026 and change: check them before paying.

### Stores (#20)

| | Steam | itch.io |
|---|---|---|
| **To get on it** | A Steamworks partner account (identity and bank details, a tax interview) and the **Steam Direct fee, US$100 per game**, paid back once the game has made US$1,000. Each game gets an **app ID** (and depot IDs for its builds) | A free account; a project page per game; a tax interview before payouts. No fee |
| **Store page** | Reviewed by Valve before it goes public (a few working days); a "Coming soon" page should be up for weeks before launch to gather wishlists; capsule images in fixed sizes, a trailer, at least 5 screenshots, the description, system requirements, content survey (age ratings) | The page is the developer's own HTML-like layout: cover image, screenshots, description, downloads; no review |
| **Builds** | Uploaded with SteamPipe (the `steamcmd` tool) to depots; each release is reviewed once before launch; branches (beta, default) for testing | Uploaded with **butler** (itch's command-line tool, delta patches) or in the browser; the **web version can be a playable HTML5 page** there too |
| **Revenue share** | 30% to Valve (25% past US$10M, 20% past US$50M) | The developer chooses, 0–100% (default 10%) |
| **Overlay** | Shift+Tab over the game. With Electron it needs the Steamworks bridge (below) and Chromium switches so the game draws in a way the overlay can hook (in-process GPU, no DirectComposition on Windows); known to work but fiddly, to be tested on real hardware | None |
| **Steam Input** | Steam remaps any pad to a virtual Xbox pad, which the Gamepad API already reads (standard mapping). Either leave Steam Input on (players can remap in Steam) or turn it off for the game in Steamworks so the game's own rebinding (prompt 20 part B) is the only one; rumble passes through either way | None |
| **Cloud saves** | **Steam Auto-Cloud** syncs files in a folder without any code: point it at the saves folder (`saves/` in the app's user-data folder, prompt 20 part A). The game's saves are small JSON files, so this fits as is | None (the itch app has no cloud saves) |
| **Achievements** | Defined in Steamworks (name, description, icon 64×64 locked and unlocked) and unlocked through the Steamworks API, which in Electron needs a **native Node module** in the main process (for example steamworks.js, MIT) and the `steam_appid.txt` / Steam client at runtime: a new dependency and an ADR when it comes | None |
| **Other** | Wishlists, the discovery queue, sales events, reviews, Remote Play, the Steam Deck (the Windows build under Proton, or a Linux build in Steam's runtime; Deck verification is a separate review) | The itch app (installs and updates), bundles, pay-what-you-want, early access without review |

**Recommendation: both, in two steps.** Put the PC builds on **itch.io first** (free, no review, butler uploads straight from the GitHub workflow's packages) as a free or pay-what-you-want early version, to get real players on real PCs, measure the minimum specs (#32) and test installers, SmartScreen and gamepads; then launch the **paid version on Steam**, where the racing-game audience, wishlists and features (achievements, cloud saves, Steam Input, the Deck) are, once signing, the trademark check (#69) and the price (#7) are settled. itch.io can keep selling the DRM-free build beside it. *Why not Steam alone:* the first Steam launch is the one that counts (reviews, discovery), so it is worth going there with a build already tested by players. *Why not itch.io alone:* it reaches far fewer players and has no achievements or cloud saves. The decision is the owner's (#20).

**Nothing of this is built:** no Steamworks code, no store accounts, no uploads (prompt 20 says so).

### Achievements – Draft

A draft list for Steam (#20), **all from things the game already tracks** (race results, the championship save, the race's own counters); none is built, and the list is the owner's to change. Each would be checked on the player's computer when a race or round ends.

| # | Name | How to get it | Tracked today by |
|---|---|---|---|
| 1 | Green flag | Finish your first race | race result (`finished`) |
| 2 | First win | Win a race (quick race or round) | race result (`position` 1) |
| 3 | On the box | Finish on the podium (top 3) | race result |
| 4 | From the back | Win from last on the grid | grid slot and result |
| 5 | Lead lap | Finish a race of 10 laps or more on the lead lap with every other car lapped | `lapsDown` of every car |
| 6 | Clean sheet | Finish a race with no contact and no track-limit warning | the player's `contacts`, `trackLimitWarnings` |
| 7 | Fastest lap | Set the race's fastest lap and win | `bestLapSeconds` of every car |
| 8 | Slipstream | Finish in the top 3 on Larkmoor Superspeedway in SRL Stock | track, series, result |
| 9 | Right side only | Make a right-side-only stop on an oval and finish in the top 3 | the pit service, `pitStops`, result |
| 10 | Box, box | Make a pit stop and still win | `pitStops`, result |
| 11 | Every oval | Finish a race on each of the four ovals | results by track |
| 12 | Every corner | Finish a race on each of the two road courses and the street circuit | results by track |
| 13 | Grand tour | Finish a race on all seven tracks | results by track |
| 14 | Stock champion | Win the SRL Stock championship | the season save |
| 15 | Open champion | Win the SRL Open championship | the season save |
| 16 | GT champion | Win the SRL GT championship | the season save |
| 17 | Triple crown | Win all three championships | the season saves |
| 18 | Clean sweep | Win every round of a championship | the season save |
| 19 | Every make | Win an SRL GT race in each of the four makes | series, make, result |
| 20 | Works driver | Win the SRL GT championship in the CFT Racing car | the season save, make |
| 21 | Medium rare | Win a race against Medium opponents | the race's AI difficulty, result |
| 22 | Long haul | Finish a race of the longest lap choice on any track | laps chosen, result |

*Left out on purpose:* a pit stop under a set time (the service itself is a fixed 10 s for four tyres or 6 s for the right side, and the game does not record the time from pit-in to pit-out, so it would need new code, not a draft); anything about levels or ranked (#72: neither exists, and level and rank stay separate). Achievements must never feed ranked or XP (CLAUDE.md).

### Store page – Draft

*A draft in the game's voice, for Steam and itch.io; every claim is true of the game today. The name comes from `GAME_NAME`.*

**Short description (about 300 characters):**
> Race stock cars, open-wheelers and GT cars on banked ovals and road courses in an arcade racer that's quick to pick up and hard to master. Tuck into the draft, time your pit stop and fight for the Simulated Racing League title in three championships. Keyboard or gamepad.

**Long description:**
> You're a driver from the CFT Academy, and the Simulated Racing League is where you prove it.
>
> Pick a series and go. **SRL Stock** puts heavy stock cars nose to tail on four banked ovals, where the draft decides everything, and on one road course. **SRL Open** sends light open-wheelers round the ovals, a road course and the street circuit by the sea. **SRL GT** brings four makes, each with its own feel, to the road courses and two of the ovals.
>
> Races are short, fast and readable: brake before the turn, carry the speed, catch the slide. Pull out of the draft to pass, watch your tyres wear, and drive into the pit lane when the HUD asks "Box this lap?". Cut a corner too often and the stewards add time.
>
> Race a quick race against up to eleven AI drivers, or a five-round championship against the same rivals all season, with points, a fastest-lap bonus and the standings setting the grid.

**Features:**
- Three series: SRL Stock, SRL Open and SRL GT (four makes)
- Seven original tracks: four ovals from a half-mile bowl to a superspeedway, two road courses and a street circuit
- Drafting, tyre wear and pit stops, with a right-side-only stop on ovals
- Five-round championships with points and a fastest-lap bonus
- Up to 12 cars, AI opponents in two difficulties
- Keyboard and gamepad, the driving and race controls rebindable, controller vibration
- Low, High and Ultra graphics; render scale, frame-rate cap and vsync on PC
- Plays offline; no account, no ads, nothing sent anywhere

*Not claimed:* online play, ranked, levels, Steam features, a steering wheel, specific frame rates (until #32 is measured).

### Before a paid release

| Step | What it takes | Cost (late 2026, check) | Status |
|---|---|---|---|
| **Windows code signing** | Without it, Windows SmartScreen shows "Windows protected your PC" to every new download (prompt 20 part C's builds are unsigned). Options: an **OV code-signing certificate** from a certificate authority (the key must be on a hardware token or a cloud HSM since 2023; SmartScreen still warns until the signed app builds reputation) or **Microsoft's Trusted Signing / Artifact Signing** service (a monthly subscription, identity validation; check that it is open to the owner's country and kind of business). electron-builder signs during packaging once a certificate or the service is configured in CI secrets (never in the repo) | OV certificate about US$200–500 a year plus a token; Microsoft's service about US$10 a month | Open (needed for #20) |
| **macOS signing and notarisation** | The **Apple Developer Program** (identity check), a **Developer ID Application** certificate, the hardened runtime with Electron's entitlements (JIT), then notarisation with `notarytool` and stapling, all from the macOS runner in CI with the certificate and an app-specific password as secrets. Without it, Gatekeeper refuses to open the app until the player allows it in System Settings | US$99 a year | Open |
| **Linux** | The AppImage needs no signing (its sandbox question is #73); a GPG signature or checksum file on the download page is enough. On Steam, Linux and the Steam Deck use the Steam runtime | None | Built (prompt 20 part C), not signed |
| **Trademark check (#69)** | A formal check of the name before selling | Search free; filing per class and region | Open |
| **Price (#7)** | Paid once, or free with cosmetics; regional pricing on Steam | — | Open |
| **Minimum specs (#32)** | Measured on real hardware: 60 fps on High on a mid-range laptop, Low on the minimum machine, what Ultra and the render scale need; then the store pages' system requirements | Test machines | Open: the table above is a draft |
| **Leveling first? (#72)** | Whether leveling (offline, local saves) ships before the paid PC release | — | Open |
| **Store builds** | The fuses still on for the smoke test (inspector switches) off in store builds; the Steamworks bridge if on Steam (an ADR) | — | Ideas in the inbox |
| **Linux package (#73)** | The AppImage and Ubuntu 23.10+'s sandbox rule: a .deb or Flatpak with an AppArmor profile, or Linux through Steam only | — | Open |

### Web portals (later)

Check each portal's rules on ads, logins and external accounts before putting the web version there (itch.io's HTML5 page above is the first candidate).

## Open questions

- WebGL2 only, or WebGPU with WebGL2 fallback?
- ~~Mobile browser: supported, or "desktop browser only" at launch?~~ Desktop browsers only at launch (#8, prompt 18 part D).
- Steam release timing and price/business model (#7, #20; the PC plan and the store preparation above).
- The iPhone version's approach (#71; the iPhone plan above).
- Which web portals, if any?
