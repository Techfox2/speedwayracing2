# Controls

> **Status: Draft.**

## Principles

- Playable with **four inputs**: steer left, steer right, accelerate, brake. Everything else is optional.
- Same feel on every input device; analogue devices get finer control. Digital steering (keys, D-pad) snaps to a fixed angle since prompt 13 (the owner asked for it); smoothing for digital steering is only an assist idea (below).
- **Every action is rebindable** on keyboard and gamepad.

## Default bindings – Draft

| Action | Keyboard | Gamepad (standard layout) | Touch (web/mobile) |
|---|---|---|---|
| Steer | A/D or ←/→ | Left stick / D-pad | Left/right screen halves or tilt (option) |
| Accelerate | W or ↑ | Right trigger | Auto-accelerate (option) or right button |
| Brake / reverse | S or ↓ | Left trigger | Left button |
| Look back | Q or C | Right stick click / button | — |
| Camera change | V | Select / View | Camera icon |
| Pause | Esc / P | Start / Menu | Pause icon |
| Push-to-talk / quick chat | (later) | (later) | — |

## Implemented (M1, prompt 02)

| Action | Keyboard | Gamepad (standard mapping) |
|---|---|---|
| Steer | A/D or ←/→ (snap: tap to steer) | Left stick (no smoothing) or D-pad (snaps like keys) |
| Accelerate | W or ↑ | Right trigger (analogue) |
| Brake / reverse | S or ↓ | Left trigger (analogue) |
| Pause / resume | Esc or P | Start |
| Menus: choose | ←/→ (also A/D) | D-pad left/right |
| Menus: confirm | Enter or Space | A (or Start) |
| Menus: back | Esc or Backspace | B |
| Debug overlay | F3 | Back / Select |
| Show / hide standings (prompt 03) | L | Y |
| Show / hide the tyre panel (prompt 12) | T | X |
| Menus: move between rows (prompt 03) | ↑/↓ (also W/S) | D-pad up/down |
| Pit service: four tyres / right side only (prompt 15, ovals) | R | Right bumper (RB) |

- **Keyboard and gamepad work at the same time.** For each control the stronger input wins: the larger steering deflection, and the higher throttle and brake.
- **Gamepad defaults** live in one place, `GAMEPAD_SETTINGS` in `client/src/input/gamepad.ts`: stick dead zone 0.12, sensitivity 1, response exponent 1.5 (finer near the centre), trigger dead zone 0.05. There is no settings UI yet.
- The **active pad** is the last standard-mapping pad that was touched. If it disconnects during a race, the game pauses with "Controller disconnected". Pads that do not report the standard mapping are ignored for now.
- **Debug overlay (F3):** speed, sideways slide speed, the front and rear slip angles ("Slip F / R", prompt 09: the rear larger than the front means the rear is stepping out), physics steps per second, frames per second, surface (track/grass/wall), the next checkpoint gate, the race seed and the average time of one race step. Since prompt 12 also the wear of each tyre ("Wear FL FR RL RR", 0% = new) and the grip the wear leaves each axle ("Tyre grip F / R"). Hidden by default.
- **Standings list (L / Y):** shown by default during a race; the choice lasts until the page is reloaded.
- **Pit service (R / RB, prompt 15):** on an oval, switches the next stop's service between four tyres (10 s) and the right side only (6 s); the HUD's pit panel and the "Box this lap?" hint show the choice. It can be changed until the car stops in its box. On road courses there is only the four-tyre service and the key does nothing. Driving into the lane is all it takes to stop: the limiter and the assist into the box are automatic ([game-modes.md](game-modes.md#quick-race)).
- **Tyre panel (T / X, prompt 12):** the four tyres and the worst tyre's life, shown by default during a race; hiding it works like the standings (until the page is reloaded). See [cars.md](cars.md#tyre-wear-prompt-12-w1w6) and [design-language.md](../art-and-audio/design-language.md).
- **Keyboard steering: tap to steer (prompt 13, replaces prompt 05's ramp).** A held steering key sets the steering to a fixed angle, the snap angle (`KEYBOARD_STEERING.snapAngle` in `client/src/input/steering.ts`: full lock), in the very step it goes down; letting go puts it straight in the very step it comes up. Holding longer never steers harder: **how much the car turns is how often and how long you tap.** Both keys held: straight; letting go of one and pressing the other goes straight to the other side. How much full lock turns the car falls with speed in the shared physics, the same for every device, so the same tap turns the car less the faster it goes. In practice: a held key on the straight swerves; a short tap (0.1 s) at top speed is a small correction (about 0.8 m sideways by the time the car stops turning, but the car keeps the new heading, so tap back to straighten); through a turn, quick taps (the test driver taps five times a second, the key down 25–75% of the time) hold a lane, and holding the key tightens the line toward the inside. See [cars.md](cars.md) (K1–K4). An optional smoother keyboard steering for players who liked the old ramp is an idea in the [inbox](../../ideas/inbox.md), not a setting.
- **Catching slides (prompt 09; keys since prompt 13):** since the rear can step out, counter-steering matters. With snap steering full counter-lock is there the step the key goes down: counter-steer taps catch a 25° slide within 2 s for both classes (the stick curve, unchanged, a 20° one), and a keyboard-only driver laps every track clean (targets S4, S7 and K4 in [cars.md](cars.md), `client/src/input/spin-catch.test.ts`). **No keyboard stability assist for now** (the owner's decision after playtest 02: "Catching spins feels good on keyboard"; #46's assist part is closed). Whether assists are allowed in ranked at all stays open (#46).

## Assists – Draft

| Assist | Effect | Allowed in ranked? |
|---|---|---|
| Steering smoothing | Smooths digital steering input | Yes (input-only, no performance gain) |
| Auto-accelerate | Holds throttle (touch default) | **Open question** |
| Racing line | Shows ideal line | Yes (visual only) |
| Brake assist | Brakes automatically before the wall | No |
| ~~Stability assist (idea, prompt 09)~~ | ~~Damps a sliding car's rotation so slides are easier to catch on keyboard~~ | **Not built** (owner, prompt 12: catching spins on keyboard already feels good) |

## Rebinding and settings

- Per-device profiles; reset to default; conflict warnings.
- Steering sensitivity and dead-zone sliders for gamepad.
- Controller vibration on PC (and in browsers that support it).
- Saved in the player profile (cloud) and locally for guests.

## Accessibility

- Remappable everything, hold-to-toggle options, colour-blind-safe UI colours, subtitle-style text for audio cues (e.g. spotter calls).

## Open questions

- Is touch a launch target? (see [vision.md](../vision.md))
- Are assists allowed in ranked, and if so do we show them on the leaderboard?
- Tilt steering on mobile: yes/no?
- Steering wheel support on PC: later or never?
