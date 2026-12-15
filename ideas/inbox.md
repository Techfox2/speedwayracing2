# Ideas inbox

One line per idea: `YYYY-MM-DD – idea – #tags`. Unsorted; anyone can append at the bottom. See [README.md](README.md) for what happens next.

## Examples (seeded during setup – keep, move or delete as you like)

- 2026-12-08 – *(example)* Car livery editor: layers, shapes, decals, share liveries with friends – #cars #ui #social
- 2026-12-08 – *(example)* Weekly time-trial leaderboard on a featured track with a cosmetic reward for the top 10% – #tracks #leveling
- 2026-12-08 – *(example)* Drafting/slipstream mechanic with a visible "draft meter" and slingshot pass – #cars #tech — **partly built in prompt 03:** drafting physics and a HUD draft meter exist; no special slingshot effect beyond the draft itself
- 2026-12-08 – *(example)* Pit stops in longer races (tyre wear + quick pit-lane mini-game) – #tracks #cars — **tyre wear built in prompt 12**; pit stops thought through in [shipped/2026-12-10-pit-stops.md](shipped/2026-12-10-pit-stops.md)
- 2026-12-08 – *(example)* Weather: rain races with lower grip and spray that hides cars ahead – #tracks #tech
- 2026-12-08 – *(example)* Ranked seasons with exclusive season cosmetics by peak tier – #ranked #monetisation
- 2026-12-08 – *(example)* Daily challenges (3 per day, one free reroll) – #leveling
- 2026-12-08 – *(example)* Replay ghosts: race against your best lap or a friend's – #social #tech
- 2026-12-08 – *(example)* Controller vibration on PC for contact, drafting and rumble strips – #pc #ui
- 2026-12-08 – *(example)* Steam achievements tied to milestones (first win, 100 races, Diamond tier) – #pc #leveling
- 2026-12-08 – *(example)* Photo mode for sharing screenshots of liveries – #social #ui
- 2026-12-08 – *(example)* Spotter audio calls ("car inside", "clear") with subtitles – #ui #tech

## New ideas
- 2026-12-08 – Support gamepads without the standard mapping (common on Linux/Firefox) with a per-pad mapping table – #controls #pc
- 2026-12-08 – "Lift" coaching hint on the HUD (e.g. a small marker when the car starts sliding in a turn) to teach lifting – #ui #cars
- 2026-12-08 – Sector times (split each lap at the checkpoint gates) on the HUD and results screen – #ui #tracks
- 2026-12-08 – AI defending: move to the inside before a turn when a car has a run (limited, never into a car alongside) – #ai
- 2026-12-08 – Car-relative radar / "car alongside" indicator on the HUD (like a spotter, but visual) – #ui
- 2026-12-08 – Qualifying lap or reverse-grid option to choose the starting position instead of always starting at the back – #modes
- 2026-12-08 – Show the draft zone or a subtle wind-streak effect behind cars, so players see where the draft is – #ui #cars
- 2026-12-08 – Remember HUD toggles (standings, debug) between sessions in local settings – #ui
- 2026-12-08 – Remember the graphics preset (Low/High) between sessions in local settings – #ui #tech *(done in prompt 08 with the other race choices)*
- 2026-12-08 – Medium graphics preset (shadows without the full crowd and fence mesh) if High misses 60 fps on mid-range laptops – #tech
- 2026-12-08 – Tyre marks and sparks on wall contact, drawn from the visual car motion (no physics change) – #cars #ui
- 2026-12-08 – Animated crowd (stand up and wave as the leader passes) using the instanced spectators – #tracks
- 2026-12-08 – Draw calls and triangles in the debug HUD – #tech
- 2026-12-09 – Gravity drift on the banking: a slow car drifts down the slope unless it steers up it (left out of prompt 06: banking must not change a turn away from the corner, target H6, and the AI would need to correct for it) – #cars
- 2026-12-09 – Night variant of the toon look: night sky bands, a moon disc, warm floodlight pools from the light towers and a night shadow level (design language open item; see open question #29) – #tracks #tech
- 2026-12-09 – Cheaper crowd outlines far away (no hull beyond the stands nearest the camera) if High misses 60 fps; keeps the category rule by swapping to a flat crowd impostor at distance – #tech
- 2026-12-09 – Livery editor: pick main, second and number colours from the palette and a number, previewed on the style-board car (cosmetic only) – #ui #cars
- 2026-12-09 – Animated "speed strokes" from the SRL wordmark as the loading indicator (respecting reduced motion) – #ui
- 2026-12-09 – Track records per track on the start screen card (best lap, local first, later server-checked) – #tracks #ui
- 2026-12-09 – TV-style camera for the superspeedway: a high trackside view that follows the pack on the long straights – #ui #tracks
- 2026-12-09 – Bump-drafting on superspeedways: a light push from behind gives a small speed boost, with a risk of spinning the car ahead in the turns – #cars
- 2026-12-09 – Weather-free mood touches per venue: heat shimmer on the desert, gulls and surf on the coast, wind-blown grass on the plains (visual only, Low skips them) – #tracks
- 2026-12-09 – Split big instanced meshes (crowd, trees) into chunks by area so stands and trees far round a superspeedway are culled – #tech
- 2026-12-09 – Visible damage from spins and hard hits (dents, a loose bumper), cosmetic first; a performance effect only after the damage question is decided – #cars
- 2026-12-09 – A "reset car" key for a car stuck facing the wall after a spin (puts it back on the track at walking pace, costs time) – #cars #ui
- 2026-12-09 – Optional keyboard stability assist that damps a sliding car's rotation (see open question #46) – #cars #controls *(not for now: owner, prompt 12)*
- ~~2026-12-09 – Tyre squeal that rises with the rear slip angle, and a scrub sound on the grass (pairs with the smoke and skid marks) – #audio~~ — **shipped in 0.1.0 (prompt 18 part B)**: the squeal follows the larger axle slip angle; the grass and gravel have their own rumble and crunch ([audio-guide.md](../docs/art-and-audio/audio-guide.md))
- 2026-12-09 – Skid marks that fade over a few laps instead of only being reused when the pool is full – #ui
- 2026-12-10 – SRL Open on the Dustvale Bowl as a "short-track special" (very short races, open-wheel cars on a half-mile bowl) – #tracks #cars
- 2026-12-10 – Rain light on the open-wheel car that blinks when a car is slow or spinning ahead (a warning for the cars behind) – #cars #ui
- 2026-12-10 – Wing angle as an open-wheel setup choice (more downforce for grip, less for top speed), once upgrades exist – #cars
- 2026-12-10 – Tyre temperature as a short-term layer on top of wear (cold tyres on the first lap, overheating after slides), shown in the tyre panel – #cars
- 2026-12-10 – Per-track tyre wear rate in the track data, so a 1× race costs about the same share of lap time on every oval (see open question #50) – #cars #tracks *(built in prompt 13 as `TrackDef.tyreWear`; it meets 1–3% only on some tracks, see #50)*
- 2026-12-10 – Spotter call or HUD flash when a tyre passes the cliff ("right front is going") – #ui #audio
- 2026-12-10 – Optional "smooth keyboard steering" for players who prefer the old ramp (prompt 05's 4/s in, 7/s back) to prompt 13's snap steering, as a control setting – #controls
- 2026-12-10 – "Last key wins" for the steering keys as a keyboard option: pressing the other key while one is held steers that way instead of going straight (prompt 13 keeps both held = straight) – #controls
- 2026-12-10 – Lap-time-optimal AI racing line (speed profile in the optimisation, not only curvature): the prompt 14 line can stay on the inside between two turns the same way instead of swinging out – #ai #tracks
- 2026-12-10 – Kerb rumble through gamepad vibration and a kerb sound, alongside the camera rumble – #controls #audio — **kerb sound built in prompt 18 (0.1.0)**; vibration still to do
- 2026-12-11 – Finished cars pull off the racing line (or to the pit lane once it exists) after the flag instead of coasting to a stop on it: on road courses they now roll on through turn 1 (#36) – #race #ai
- 2026-12-11 – A "traffic-aware" bench driver for the AI tests (brakes for and steers round cars ahead) so the human stand-in does not ram the lap-1 pack (#55; prompt 15 part B made it lift and brake for a car in its path, steering round is still to do) – #ai #tools
- 2026-12-12 – A pit-lane speeding penalty mode (no limiter: the player keeps to the limit, a drive-through or time penalty if not) as an option for experienced players or ranked (#57) – #cars #ranked
- 2026-12-12 – Pit crews on the box (animated crew figures, a jack and wheel guns) and a tyre-change sound, for the stop's 6–10 s – #art #audio — **air-gun sound built in prompt 18 (0.1.0)**; crews still to do
- 2026-12-12 – A pit-board / radio message from the team: "Box this lap" with the gap the stop would cost, shown on the HUD hint – #ui
- 2026-12-12 – A little driver-to-driver pace difference in road-course AI fields (Medium drivers all drive alike, and the road grip cap leaves no room for a spread), so a quicker driver catches up after lap 1 and the braking-zone passes get used (#55) – #ai
- 2026-12-12 – An AI test measure of road-course overtakes after lap 1 (passes made once the field has settled), next to the raw position changes A2 counts (#55) – #ai #tools
- ~~2026-12-13 – A "Retire" choice on the pause overlay in a championship round that records a DNF (#61) – #ui #modes~~ — **shipped in 0.1.0 (prompt 18 part C)** ([game-modes.md](../docs/game-design/game-modes.md#retiring-from-a-round-prompt-18-part-c))
- 2026-12-13 – Championship rivals with a little personality: a one-line bio and a home track, shown on the hub (no pace change) – #ai #ui
- 2026-12-13 – A season-recap card after the final round (best round, biggest gain, fastest laps) to share as an image – #ui #social
- ~~2026-12-13 – Each GT make's own engine note (front-engined V8 burble, mid-engined howl, rear-engined flat warble) when audio comes – #audio #cars~~ — **shipped in 0.1.0 (prompt 18 part B)**: one synthesised engine profile per make ([audio-guide.md](../docs/art-and-audio/audio-guide.md))
- 2026-12-13 – A make spotlight on the GT start screen: the selected make's car turning on the stand behind the menu, with its stats as bars – #ui #cars
- 2026-12-13 – Copperbeck Ridge at dusk: low sun through the trees on the ridge (needs a second light setting) – #tracks #art
- 2026-12-13 – A GT endurance round (two drivers' worth of laps with a compulsory stop) once pit strategy is solid (#67) – #modes
- 2026-12-14 – A gamepad binding for mute (the left bumper is free), since a pad button cannot start browser audio but could mute it – #controls #audio
- 2026-12-14 – A last-lap bell and position gained/lost cues (short synthesised tones) – #audio #ui
- 2026-12-14 – Race music (a quieter, code-made loop under the engines) as an option, off by default – #audio
- 2026-12-14 – "Restart race" and "Back to the title screen" in a quick race's pause menu (today leaving is a page reload) – #ui #modes
- 2026-12-14 – A short guided practice lap for new players: the first-race hints in order on an empty Proving Oval, then straight into a race – #ui
- 2026-12-14 – Export and import a season as a file, so a championship can move between the web, PC and iPhone versions before accounts exist – #tech #modes
- 2026-12-14 – Steam Deck support for the PC version (gamepad-only menus already work; check the 1280 × 800 screen and the Deck's verification rules) – #pc #controls
- 2026-12-15 – Fernhallow Park's chicane (about 2,337–2,386 m): the inside barrier stands 36.5–37.5 m from the track edge, more than the corner's radius (35–41 m), so the drawn run-off and barrier fold over themselves on the inside (nothing shows through, found in prompt 19); bring the barrier in or reshape the corner in the track data – #tracks #art
