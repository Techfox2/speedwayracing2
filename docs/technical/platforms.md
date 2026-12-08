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

Chosen on the start screen ("Graphics: Low / High"); there is no other graphics menu yet. The default is **Low** on clearly weak machines (software rendering, 4 or fewer CPU cores, or 4 GB or less memory as the browser reports it) and **High** otherwise, including integrated GPUs (`client/src/render/quality.ts`). The presets are visual only; the physics always runs 60 steps per second.

| Setting | Low | High |
|---|---|---|
| Sun shadows | Off (soft blob under each car) | On, 2048² map following the camera |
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
