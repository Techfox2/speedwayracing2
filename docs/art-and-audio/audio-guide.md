# Audio guide

> **Status: Living document.** Since prompt 18 part B the game has sound. Every sound is **synthesised in the browser** with the Web Audio API: there are no audio files, no samples and nothing recorded, so there is nothing to license (see [`assets/CREDITS.md`](../../assets/CREDITS.md)). Any audio file added later must be original or CC0 (or similarly free for commercial use) and get a credits row first; never sounds from other games or real car recordings with unclear rights.

The code lives in [`client/src/audio/`](../../client/src/audio/): `profiles.ts` (engine profiles, gearbox), `mix.ts` (stereo, distance, voice cap and the levels of squeal, wind, crowd and impacts; pure and unit-tested), `synth.ts` (the sound makers), `race-sounds.ts` (a race's sounds), `music.ts` (the menu loop), `race-frame.ts` (race state → sound frame) and `audio.ts` (the AudioContext, buses and settings).

## When there is sound

- **Nothing before the first key press or click.** Browsers only let a page start audio after a user gesture, so the AudioContext is made on the first key press, click or touch (the platform layer's `onUserGesture`). A gamepad button does not count as a gesture in browsers: a player who only uses a pad hears the game after their first key or click.
- **Mute** with the **M** key (or on the settings screen): the master gain drops to 0 and the AudioContext is **suspended**, so muted audio costs no CPU at all. Mute is saved with the settings.
- **A hidden tab** (another tab, minimised window) suspends the AudioContext too; showing the tab again resumes it (unless muted). A race also pauses then, as before.
- **A paused race** silences the race sounds (the game bus fades to 0 in 50 ms); menu clicks still sound.
- **Menus** play the menu music (if its volume is above 0) and the UI clicks; the race sounds exist only during a race and are thrown away on the menus.

## The mix

```
master (master volume; a gentle limiter after it) ─┬─ game ─┬─ engines (engine volume)
                                                   │        └─ effects (effects volume)
                                                   ├─ ui     (effects volume)
                                                   └─ music  (music volume × 0.6)
```

Every volume slider maps to gain as volume², which feels even to the ear. The limiter (a compressor at −10 dB, ratio 8) keeps a pile-up of sounds from clipping. Defaults: master, engines and effects 80%, music 50%.

**Player first.** The player's engine is centred and full level. **AI engines** sit at 0.42 of that, are panned by where the car is relative to the listener (6 m behind the player's car, like the chase camera), fade as 8 m / distance beyond 8 m, are silent beyond 160 m, and get a small Doppler shift (at most ±12%). **Voice cap:** only the **4 nearest** AI cars get an engine voice; a car keeps its voice until another car is clearly (20%) nearer, so voices do not flicker between two cars side by side.

## What each sound is made of

| Sound | Made of | Driven by |
|---|---|---|
| **Engine** (every car) | Three oscillators at the engine's firing frequency (rpm / 60 × cylinders / 2): a sawtooth (the note), a square an octave down (body), a sawtooth an octave up (edge); a soft clipper (drive), a low-pass filter that opens with throttle and revs, and a slow amplitude wobble (the "lope" of an uneven firing order); a stereo panner | Speed, throttle and gear (below) |
| Gears | A gearbox per profile: gear spacing from the profile's first-gear share of top speed; upshift at 96% of the gear's top, downshift with hysteresis; a 120 ms level dip at each shift; launch revs in first gear | Car speed |
| **Tyre squeal** | Two triangle tones (≈1.1 and 1.7 kHz) with a 7.5 Hz vibrato through a band-pass, plus a band-passed hiss; pitch rises a little with the slide | Larger axle slip angle (starts at 3.5°, full at 11°), only above walking speed; also locked wheels under braking |
| **Kerb** | Low-passed noise chopped by a square wave whose rate follows the speed (one block every 2 m) | On a kerb |
| **Grass** | Low-passed noise with a slow wobble | On grass |
| **Gravel crunch** | A crackle buffer (sparse random clicks) through a band-pass, played faster with speed | On gravel |
| **Wind / draft** | Band-passed noise growing with speed²; in a draft it gets darker (filter down 45%) and calmer (−35%) | Speed, draft |
| **Contact / wall hit** | A falling sine thump (120 → 42 Hz) and a low noise knock; a wall hit adds a metallic band-passed scrape | Speed lost in the hit (silent below 0.6 m/s, full at 12 m/s) |
| **Wall scrape** | Band-passed noise with a sawtooth chop | Sliding along a wall |
| **Crowd** | Band-passed noise with a slow murmur; swells within 240 m of the start/finish line (the main grandstand); a cheer at the flag | Lap distance, the finish |
| **Pit limiter** | An 880 Hz square tone pulsing 4 times a second, quiet | Speed limiter on |
| **Air guns** | High-passed noise chopped at 58 Hz with a rising sawtooth whine, 0.4 s; off and on per wheel through the stop (4 or 2 wheels) | Pit service |
| **Countdown** | 660 Hz square beeps at 3, 2, 1; a long 1320 Hz "go" | The start lights |
| **Finish** | A C–E–G–C triangle arpeggio | Taking the flag |
| **UI** | Move: a short falling triangle blip; confirm: two rising notes; back: two falling notes; toggle (option cards, pause): a short square tick | Menu actions and clicks |
| **Menu music** | A 16.6 s loop (116 bpm, 8 bars in E minor: Em Em C C G G D Bm): synthesised kick, snare and hats (noise), a sawtooth bass, square chord stabs and a triangle arpeggio in the second half. Scheduled 0.25 s ahead each frame | Menus only |

### Engine profiles

One per class, and one per SRL GT make, so every make has its own note. All numbers are in [`profiles.ts`](../../client/src/audio/profiles.ts).

| Profile | Sound | Cylinders | Revs | Gears |
|---|---|---|---|---|
| SRL Stock | A deep, lumpy V8 rumble with a strong sub-octave | 8 | 1,100–9,200 | 4 |
| SRL Open | A high-revving, clean V10 scream | 10 | 4,000–15,000 | 7 |
| GT CFT Racing (front engine) | A cross-plane V8 burble: heavy lope | 8 | 950–7,600 | 6 |
| GT Brennvik (front engine) | A smooth V12 howl, no lope | 12 | 1,000–8,700 | 6 |
| GT Ostvald (rear engine) | A flat-six wail: a resonant filter peak that sweeps with the revs | 6 | 1,000–9,000 | 6 |
| GT Ilvane (mid engine) | A flat-plane V8 rasp: hard clipping, bright | 8 | 1,100–9,600 | 6 |

## CPU cost

Measured by `pnpm e2e` (`tests/e2e/release.e2e.mjs`) in headless Chromium on the development container (software rendering, no GPU), prompt 18:

- **Audio thread:** a busy race mix (the player's engine, all 4 AI voices, squeal, kerb, wind, crowd and the limiter) needs about **6–8% of one core**: 10 s of it render offline, in one go, in 0.6–0.8 s (`client/src/e2e/audio-bench.ts`; 6.2% in the part B run). A live game's audio thread does the same work in real time.
- **Main thread:** one frame's `RaceSounds.update` (12 cars, 4 voices) takes about **55–75 µs**; in a real race in the e2e test, building the frame from the race and updating the sounds took 0.2–0.4 ms per frame on this slow, software-rendered container, which is 1–2% of a 16.7 ms frame. Expect less on a player's machine.
- **Muted or hidden:** the AudioContext is suspended, so the audio thread does no work.

## Review list (needs a human listen)

The sounds were designed from engine layouts and numbers, not tuned by ear: nobody has listened to them yet. Before the release, someone should play with headphones and check:

1. Each engine profile sounds like its description, and the four GT makes are told apart.
2. Gear changes are audible but not annoying; no zipper noise when the revs move fast.
3. The player's engine is clearly on top; AI cars pass left/right in stereo and fade with distance.
4. Squeal comes in when the car slides, not on every gentle turn; locked brakes squeal.
5. Kerb, grass and gravel are told apart; wall hits scale with the impact.
6. Draft wind and the crowd at the grandstand are noticeable but quiet.
7. Pit limiter beep and air guns line up with the stop.
8. Countdown beeps line up with the lights; the finish arpeggio plays once.
9. The menu music loops without a click, sits under the UI sounds and is not tiring after a few minutes.
10. Overall levels at default volumes: nothing clips, nothing too quiet.

## Later

- A last-lap bell, position gained/lost cues and a spotter (tones or voice) — in [`ideas/inbox.md`](../../ideas/inbox.md).
- Race music: the menus have a code-made loop; races have none for now (engine sound carries the race).
- Ducking the music under important cues, and a separate voice volume, once there are voices.
- If the synthesised engines are not good enough after the human listen, recorded engine loops would need an ADR and original or CC0 recordings with credits.
