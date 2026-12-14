# Platforms

> **Status: Draft.**

## Builds

| | Web | PC |
|---|---|---|
| Delivery | Website (static hosting + CDN); maybe portals like itch.io | Installer/download: Steam, itch.io |
| Wrapper | None | Tauri or Electron (see [ADR 0001](../decisions/0001-tech-stack.md)) |
| Order | First (M2) | Windows first (M6), then macOS, Linux |
| Input | Keyboard, gamepad (Gamepad API), touch (stretch) | Keyboard, gamepad, vibration |
| Saves | Local storage + cloud | Local files + cloud |
| Updates | Instant on deploy | Auto-update via store/wrapper |
| Graphics | Scaled down defaults | Higher presets available |

Both builds come from the **same client code**; platform differences sit behind a small platform layer.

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
- Mobile browser: supported, or "desktop browser only" at launch?
- Steam release timing and price/business model.
- Which web portals, if any?
