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
