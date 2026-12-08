# Audio guide

> **Status: Draft.** All audio is original or properly licensed and recorded in [`assets/CREDITS.md`](../../assets/CREDITS.md).

## Engine sounds

- Layered loops by RPM (idle, low, mid, high) cross-faded by engine speed; pitch shift on top.
- Distinct but related sound per car class.
- Doppler effect for passing cars; muffled/filtered sound when drafting closely.
- Keep CPU cost low in the browser: limit simultaneous full-quality engines (e.g. nearest 4), simplify the rest.

## Music direction – Draft

- High-energy electronic / rock hybrid for menus and races; original tracks only.
- Music ducks under important cues (countdown, last lap, spotter calls).
- Separate volume sliders: master, music, engines, effects, voice.

## SFX list – Draft

| Category | Sounds |
|---|---|
| Race | Countdown beeps, start, last-lap bell, finish, position gained/lost |
| Car | Engine layers, gear shift, tyre squeal, skid, scrape on wall, contact thud, backfire |
| Draft | Wind rush, draft-lock cue |
| Environment | Crowd ambience, crowd cheer on passes/finish, PA ambience, rain (later) |
| Spotter (later) | Short voice/tone cues: "car inside", "clear" (original recordings, with subtitles) |
| UI | Click, hover, confirm, back, level-up, rank-up, unlock, error |

## Formats (later)

- Web: compressed (e.g. Ogg/Opus with fallback where needed); short SFX can be WAV in source only.
- Source files live in `assets/source/audio/`, exports in `assets/export/audio/`.

## Open questions

- Commission music vs licensed library vs procedurally layered tracks?
- Spotter voice: voice actor, text-to-speech, or tones only?
