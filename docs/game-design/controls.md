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
| Mute / unmute all sound (prompt 18) | M | — (the settings screen; bindable since prompt 20) |
| Pause menu: Resume, How to play, Settings, Retire (prompt 18) | ↑/↓, Enter; Esc resumes | D-pad up/down, A; B resumes |
| How to play: change page (prompt 18) | ←/→ | D-pad left/right |

- **Keyboard and gamepad work at the same time.** For each control the stronger input wins: the larger steering deflection, and the higher throttle and brake.
- **Gamepad defaults** live in one place, `GAMEPAD_SETTINGS` in `client/src/input/gamepad.ts`: stick dead zone 0.12, sensitivity 1, response exponent 1.5 (finer near the centre), trigger dead zone 0.05. There is no settings UI for them yet. Since prompt 20 every key and button in this table except the menu keys, Esc and Start can be rebound (**Rebinding and settings**, below); the table shows the defaults.
- The **active pad** is the last standard-mapping pad that was touched. If it disconnects during a race, the game pauses with "Controller disconnected". Pads that do not report the standard mapping are ignored for now.
- **Debug overlay (F3):** speed, sideways slide speed, the front and rear slip angles ("Slip F / R", prompt 09: the rear larger than the front means the rear is stepping out), physics steps per second, frames per second, surface (track/grass/wall), the next checkpoint gate, the race seed and the average time of one race step. Since prompt 12 also the wear of each tyre ("Wear FL FR RL RR", 0% = new) and the grip the wear leaves each axle ("Tyre grip F / R"). Hidden by default.
- **Standings list (L / Y):** shown by default during a race; the choice lasts until the page is reloaded.
- **Pit service (R / RB, prompt 15):** on an oval, switches the next stop's service between four tyres (10 s) and the right side only (6 s); the HUD's pit panel and the "Box this lap?" hint show the choice. It can be changed until the car stops in its box. On road courses there is only the four-tyre service and the key does nothing. Driving into the lane is all it takes to stop: the limiter and the assist into the box are automatic ([game-modes.md](game-modes.md#quick-race)).
- **Mute (M, prompt 18):** mutes or unmutes all sound, anywhere in the game (menus, a race, paused). The choice is saved with the settings and shows on the settings screen. Muted, the audio is suspended entirely (no CPU). Sound starts only after the first key press or click: browsers do not count a gamepad button as the gesture that may start audio, so a pad-only player hears the game after their first key or click ([audio-guide.md](../art-and-audio/audio-guide.md)). No gamepad button for now: muting is rare enough for the settings screen (a pad binding, e.g. the free left bumper, is an idea in the [inbox](../../ideas/inbox.md)).
- **Menu pages (prompt 22):** every menu is a full page. The arrow keys and the D-pad move to the nearest control in that direction, Enter / Ⓐ chooses, Esc / Backspace / Ⓑ goes back exactly one page (from the pause menu: back into the race), and the mouse focuses what it moves over. Each page remembers its focus. A **key bar** along the bottom shows what works on this page for the device used last, keyboard, gamepad or mouse, never two at once; its Back can be clicked. The page takes input from its first frame, also while it is still wiping in. **Settings → General → Text and buttons** sets the size of the whole interface, 80–130% (default 100%), saved with the settings.
- **How to play, Settings and About** are the small items in the bottom right corner of the main menu; the pause menu has the first two as well. *How to play* has four pages (Controls, Driving, Tyres & pits, Championship), switched with ←/→ or by clicking the tabs. *Settings* lists its rows top to bottom (↑/↓): master, engine, effects and music volume (←/→ in steps of 10%), sound on or muted, graphics Low / High, first-race hints on or off; Enter on a choice row cycles it. Every change applies at once and is saved in this browser. *About* shows the version, the credits with their licences and the privacy note. The same How to play and Settings panels open from the **pause menu** during a race; closing them goes back to the pause menu. See [design-language.md](../art-and-audio/design-language.md#menus-prompt-18-part-c).
- **Pause (prompt 22):** the race stands still, bright and in full view; the menu is a slanted column at the left with where the race stands ("P4 of 8 · lap 2 of 3"). The HUD is hidden meanwhile.
- **Title and grid title (prompt 22):** any key, button or click goes on; that press does nothing else.
- **Retire (prompt 18 part C, #61):** only in a championship round, while the player is still racing, the pause menu has a fourth item, **Retire**. It asks once more ("Retire from this round? You are classified as not finished (no points) and the field races on to the flag.", **Keep racing** / **Retire**; Esc keeps racing). Retiring parks the car in its pit box and classifies the player as not finished (DNF, no points, last of the round); the rest of the field races on (fast) to the flag and the round is recorded as after a finish ([game-modes.md](game-modes.md#retiring-from-a-round-prompt-18-part-c)). A quick race has no Retire: leaving it is a page reload, as before.
- **First-race hints (prompt 18 part C):** four short hints, each shown once, during a race at the moment it is useful: how to steer with taps (1 s after the start), drafting (the first time the car is in another car's draft, at least 8 s into the race), tyre wear and the pit lane (the first time the HUD's "Box this lap?" hint shows) and reverse (the first time the car has stood still for 3 s, at least 5 s into the race). The texts and timings are in `client/src/ui/first-race-hints.ts`. Each shows for 6 s at the top of the screen, at least 3 s apart, and is remembered in this browser once shown, so it never comes back. *Settings → Hints: Off* hides them for good; turning them back on shows only those not seen yet.
- **Skip a callout (prompt 22):** Enter, Space or Ⓐ waves away the callout showing in a race ("UP TO 3RD"); it leaves by itself after 2.4 s.
- **Tyre panel (T / X, prompt 12):** the four tyres, shown by default during a race, with the worst tyre's life in figures once the wear matters; hiding it works like the standings (until the page is reloaded). See [cars.md](cars.md#tyre-wear-prompt-12-w1w6) and [design-language.md](../art-and-audio/design-language.md).
- **Keyboard steering: tap to steer (prompt 13, replaces prompt 05's ramp).** A held steering key sets the steering to a fixed angle, the snap angle (`KEYBOARD_STEERING.snapAngle` in `client/src/input/steering.ts`: full lock), in the very step it goes down; letting go puts it straight in the very step it comes up. Holding longer never steers harder: **how much the car turns is how often and how long you tap.** Both keys held: straight; letting go of one and pressing the other goes straight to the other side. How much full lock turns the car falls with speed in the shared physics, the same for every device, so the same tap turns the car less the faster it goes. In practice: a held key on the straight swerves; a short tap (0.1 s) at top speed is a small correction (about 0.8 m sideways by the time the car stops turning, but the car keeps the new heading, so tap back to straighten); through a turn, quick taps (the test driver taps five times a second, the key down 25–75% of the time) hold a lane, and holding the key tightens the line toward the inside. See [cars.md](cars.md) (K1–K4). An optional smoother keyboard steering for players who liked the old ramp is an idea in the [inbox](../../ideas/inbox.md), not a setting.
- **Brake and reverse (prompt 16).** The brake pedal builds pressure over 0.12 s (8 physics steps) and lets off over 0.06 s, so a keyboard press is a firm squeeze rather than a hammer blow; how hard the car can brake depends on the tyres' grip (worn tyres, grass, kerbs and a light axle brake less). **Reverse only from a real stop:** the brake becomes reverse once the car has stopped (its whole velocity, forward and sideways, under 0.5 m/s) and the brake has been held down at the stop for **0.25 s**. Releasing the brake before then cancels it, and pressing it again restarts the 0.25 s. Once in reverse it stays in reverse while the brake is held, until the car rolls forward or the throttle is pressed. While the car moves in any direction, including sliding sideways or spinning, the brake only brakes: it never drives the car backwards. *Why held 0.25 s rather than release-and-press-again:* holding S after stopping is how players expect to back out of a wall, and a second press is easy to miss in a spin; 0.25 s is long enough that a car braking to a stop in a slide never catches reverse, and short enough to feel immediate (D-A1 in [cars.md](cars.md#driving-fixes-prompt-16-d-a1d-a8)). The brake lights show the brake pressure, not the deceleration, so they are on whenever the brake is pressed, even at a stop.
- **Keyboard snap angle by speed (prompt 16, tried and kept at full lock).** Prompt 16 tried a keyboard snap angle that dips to 85% of lock between 15 and 44 m/s (to soften mid-speed taps, #34). It made the SRL Open car run wide and spin in the road courses' 25–32 m/s hairpins on the keys (S7 failed on Fernhallow Park and Port Vellamy), because those hairpins need more than 85% of lock. The snap angle stays at full lock at every speed; mid-speed predictability now comes from the physics (progressive brakes, the brake's share of the rear grip, D-A6 and D-A7).
- **Catching slides (prompt 09; keys since prompt 13):** since the rear can step out, counter-steering matters. With snap steering full counter-lock is there the step the key goes down: counter-steer taps catch a 25° slide within 2 s for both classes (the stick curve, unchanged, a 20° one), and a keyboard-only driver laps every track clean (targets S4, S7 and K4 in [cars.md](cars.md), `client/src/input/spin-catch.test.ts`). **No keyboard stability assist for now** (the owner's decision after playtest 02: "Catching spins feels good on keyboard"; #46's assist part is closed). Whether assists are allowed in ranked at all stays open (#46).

## PC app (prompt 20)

| Action | Keyboard | Gamepad |
|---|---|---|
| Fullscreen on / off | **F11** or **Alt+Enter** (also ⌃⌘F on macOS) | — (Settings → Display → Window) |
| Quit the game | **Quit** on the main menu (the last small item) | D-pad to Quit, A |

- F11 and Alt+Enter are read before anything else in the page and never reach the game, so Alt+Enter never also confirms a menu choice; neither can be bound to a game action. The window's size, position and fullscreen state are remembered for the next launch.
- In the PC app the sound starts at launch, without a key press (a desktop app has no autoplay rule).
- A browser has no Quit (a tab is closed by the browser) and keeps F11 for the browser's own fullscreen.
- **Display settings (prompt 20 part B, the PC app only):** Settings has a **Display** tab: **Window** Fullscreen / Windowed (the same as F11), **Render scale** 50 / 75 / 100 / 125 / 150 / 200% (the drawing resolution, × the graphics preset's own; 100% is what the game always drew; it applies at once), **Frame rate** 30 / 60 / 120 / 144 / Display / No cap (Display: as fast as the display refreshes; No cap: every frame the engine gives, which is still the display's rate with vsync on) and **Vsync** On / Off (Off lets the engine draw faster than the display, with tearing; it applies **after a restart**, and the row says so until then). The cap only skips drawing frames: the race runs on its fixed physics step whatever the frame rate, so no setting here changes the handling. A browser has no Display tab: it draws at the display's rate and the window's resolution, as before.

## Touch controls – Draft (prompt 18 part E)

<a id="touch-controls-draft-prompt-18-part-e"></a>*A design for the planned iPhone version (M7; [platforms.md](../technical/platforms.md#iphone-version-plan-prompt-18-part-e)). Nothing is built: the web version shows phones and tablets the "desktop browsers only" screen (#8).* Touch becomes a third input source next to the keyboard and the gamepad, merged the same way (the stronger input wins), so the shared physics and the four-input principle stay as they are.

Landscape only, held in both hands, thumbs on the screen:

```
┌──────────────────────────────────────────────────────────────┐
│ ❚❚                     [standings]          [position · lap] │
│                                                              │
│                         (race view)                          │
│                                                     [PIT R]  │  ← only in the pit lane, on an oval
│  ┌────────┬────────┐                          ┌───────────┐  │
│  │   ◀    │    ▶   │   [tyres]   [speed]      │   BRAKE   │  │
│  │ steer  │  steer │                          │ (reverse) │  │
│  └────────┴────────┘                          └───────────┘  │
└──────────────────────────────────────────────────────────────┘
```

| Action | Default | Option |
|---|---|---|
| Steer | **Thumb zones** under the left thumb: the left half steers left, the right half right, and both straight. It is digital and snaps like the keys (tap to steer), so the feel and the handling targets (K1–K4 in [cars.md](cars.md)) carry over unchanged. Sliding the thumb across moves straight to the other side | **Tilt**: the phone's tilt steers in proportion (analogue, like the stick: a dead zone, the same response curve), centred at the start of each race, sensitivity in the settings |
| Accelerate | **Auto-accelerate**: full throttle whenever the brake is not held, so the right thumb only brakes (on the road courses the brake does the slowing; whether that is enough there is a test below) | A **throttle button** under the right thumb, above the brake, for players who want to lift |
| Brake / reverse | A large **brake** zone under the right thumb; held at a stop it reverses (the same 0.25 s rule as the keys) | — |
| Pit service | A small **PIT** button that shows only in the pit lane on an oval: four tyres or right side only | — |
| Pause | The **❚❚** icon at the top left, inside the safe area; the race also pauses when the app goes to the background | — |
| Standings, tyre panel | Tap the panel to hide or show it | — |
| Menus | Plain taps; every target at least 44 × 44 pt (Apple's minimum), text at least 14 px | — |

- **Feedback:** a light haptic tap on a kerb, a stronger one on contact; the steering zones glow while pressed, so a player sees which side is held.
- **Layout:** the HUD and the zones stay inside the safe areas (the notch or Dynamic Island, the home indicator); the race view is not covered by the thumbs' zones in the middle of the screen; a left-handed swap of the zones in the settings.
- **First-race hints for touch:** "Tap the left zones to steer", "Hold BRAKE at a stop to reverse".
- **To test before building it for real:** with the thumb zones, a new player keeps a lane on the Proving Oval and finishes a 3-lap race (like K4 for keys); with tilt, the car can be held in a lane through Brinecliff's dogleg without wobbling; auto-accelerate does not make the road courses undrivable.
- **Open:** tilt or thumb zones as the default; whether auto-accelerate is allowed in ranked (the Assists table below); a phone's ranked and online questions wait for M4–M5.

## Assists – Draft

| Assist | Effect | Allowed in ranked? |
|---|---|---|
| Steering smoothing | Smooths digital steering input | Yes (input-only, no performance gain) |
| Auto-accelerate | Holds throttle (touch default) | **Open question** |
| Racing line | Shows ideal line | Yes (visual only) |
| Brake assist | Brakes automatically before the wall | No |
| ~~Stability assist (idea, prompt 09)~~ | ~~Damps a sliding car's rotation so slides are easier to catch on keyboard~~ | **Not built** (owner, prompt 12: catching spins on keyboard already feels good) |

## Rebinding and settings

*Implemented (prompt 18 part C):* the settings screen (volumes, mute, graphics, hints; see **Menus** above), saved in the browser through the platform layer (`settings.v1`).

*Implemented (prompt 20 part B), web and PC:* **Settings → Controls**.

- **Rebinding.** A table of the ten bindable actions (throttle, brake, steer left, steer right, pause, pit service, tyre panel, standings, mute, debug overlay), each with two keyboard keys and one gamepad button. Choose a cell (↑/↓ the row, ←/→ the cell) and press Enter / Ⓐ, or click it; the cell shows "…" and the line under the table says what to press; the next key (or button, in the gamepad column) is the new binding. Esc (or Start) cancels. The defaults are the controls above, unchanged. A change applies at once, also mid-race from the pause menu, and is saved with the other settings (`settings.v1`, `bindings`).
- **Conflicts are swapped**, and the line says so ("W was Throttle's: swapped, Throttle now has S"). If the cell being set was empty, the key **moves** from the other action instead, **unless** that would leave a driving control (throttle, brake, steer left, steer right) with no key, or throttle or brake with no gamepad button: then the change is **refused** and the line says why. *Why swap rather than refuse:* the player is choosing this key on purpose, a swap never leaves the other action unusable, and the message makes the change visible.
- **Kept keys:** **Esc** always pauses and goes back, and **F11** is the PC app's fullscreen; **Start** always pauses on a pad, and the Home button is the system's. None can be bound, and the menu keys (arrows, Enter, Space, Backspace; D-pad, Ⓐ, Ⓑ) always work in menus whatever the bindings. A driving key still moves through menus like W A S D did (a rebound steer left moves left in menus).
- The **left stick always steers** (it is not in the table); the steering row's gamepad cells are the digital buttons (the D-pad by default). A face button bound to throttle or brake is a full pedal.
- **Reset to defaults** (the last row) brings every key and button back. A damaged or invalid saved table falls back to the defaults whole, so a player can never be locked out.
- **How to play** and the in-race hints show the player's own keys and buttons.
- Key names are the US-layout key positions (`KeyboardEvent.code`): on an AZERTY keyboard the key labelled Z shows as "W". Showing the player's own layout's letters is an idea in the [inbox](../../ideas/inbox.md).

**Controller vibration** (prompt 20 part B, web and PC): **Settings → Controls → Vibration** On (default) / Off. The pad the player drives with rumbles on contact with another car (short, firm), on hitting the wall (the strongest), and with a light buzz on kerbs and in gravel that follows the car's speed; it stops when the race pauses. It uses the Gamepad API's dual-rumble effect, which Chromium browsers and the PC app have for most Xbox and PlayStation pads; where a browser or pad has none, nothing happens. Purely a feeling: nothing reaches the race.

Still planned:

- Per-device profiles.
- Steering sensitivity and dead-zone sliders for gamepad.
- Saved in the player profile (cloud) and locally for guests.

## Accessibility

- Remappable everything, hold-to-toggle options, colour-blind-safe UI colours, subtitle-style text for audio cues (e.g. spotter calls).

## Open questions

- ~~Is touch a launch target?~~ No: desktop browsers only at launch (#8); touch comes with the iPhone version (M7, the draft above, approach #71).
- Are assists allowed in ranked, and if so do we show them on the leaderboard?
- Tilt steering on mobile: yes/no? (an option in the touch draft above; the default is open)
- Steering wheel support on PC: later or never?
