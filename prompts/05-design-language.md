# Prompt 05: Set the design language and apply it

Copy everything below the line into a new Claude Code session opened on this repository. Fill in the "Owner's preferences" section first if you have opinions; leave any line blank and the session will propose options for it.

---

You are continuing an original arcade oval-racing game. After prompts 01–04 it is fully playable with detailed low-poly cars, track and venue, but it has **no clear design language**: the colours, UI, fonts, shapes and liveries were each chosen on the spot by the session that built them. This session sets **one clear design language** for the whole game, gets the owner to choose between directions, writes it down so every later session follows it, and applies it to everything players see now.

The session has two phases. **Stop between them and ask the owner to choose** (use the question tool if you have one; otherwise end your turn with the question). Don't apply a direction the owner hasn't picked.

## Owner's preferences (filled in by the owner; blank = propose options)

- Mood in three words (for example "bright, bold, friendly" or "gritty, fast, night-time"):
- Games, sports, posters or objects whose *feel* I like (feel only; nothing gets copied):
- Colours I like / colours to avoid:
- Who it's for (age, casual or competitive):
- Anything I already dislike in the current look:

## Read first

1. `CLAUDE.md`: follow every rule in it, especially the originality and working-title rules.
2. `docs/vision.md` (pitch, target players, design pillars) and `docs/art-and-audio/style-guide.md` (stylised low-poly is decided; the accent colour, palette and fonts are open).
3. `docs/playtests/`: if playtest 01 has answers, especially question 18 (overall look), use them.
4. The current look: `client/src/render/` (palette, materials, car livery, venue, sky), `client/src/ui/`, `client/src/hud/`, `client/src/style.css`, and the model scripts in `assets/source/models/`.
5. `docs/art-and-audio/audio-guide.md` (only so the visual and future audio direction don't clash).
6. `roadmap/open-questions.md`.

## Phase 1: Explore three directions, then ask

1. **Audit the current look.** List every colour, font, UI style and shape choice in use now and where it lives in code. Note what is inconsistent.
2. **Propose three clearly different directions** that all keep the decided stylised low-poly art. For each:
   - a name and a one-paragraph mood description;
   - **colour system**: UI accent, UI neutrals, feedback colours (gain, loss, warning, checked for colour-blind safety, using shape or icons as well as colour), track and venue colours, sky and lighting mood, and a **livery palette** of at least 12 car colour pairs that stay distinct from each other at speed and against the track;
   - **typography**: one display font and one text font, both openly licensed (for example SIL Open Font License), with their licence named;
   - **shape language**: corner radii, line weights, angles (for example slanted "speed" cuts versus rounded friendly shapes), applied to UI panels, buttons, HUD elements and venue signs;
   - **livery language**: how stripes, numbers and colour blocks sit on the car;
   - **motion and feedback**: how UI animates, how speed is shown (speed lines, camera, light streaks), what contact and drafting look like.
3. **Show them, don't just describe them.** Build a dev-only **style board page** (not in the production build, like the model viewer) that shows each direction side by side: its palette swatches, type samples, a start-screen mock, a race HUD mock and a results-screen mock, plus the real 3D scene (grid view and chase view) rendered with that direction's track, venue, sky and livery colours. Add a switch to flip the live game into each direction so the owner can drive in it. Take screenshots with Playwright at `deviceScaleFactor: 2` of each direction's board and its in-game grid and chase views, and describe them.
4. **Recommend one** direction and say why, judged against the design pillars and the target players.
5. **Stop and ask the owner to choose** a direction, or a mix (for example "direction B with A's colours"). Include the screenshots or tell the owner how to open the style board (`pnpm dev`, then its URL). Wait for the answer.

## Phase 2: Lock the chosen direction and apply it

### Write the design language down

Create **`docs/art-and-audio/design-language.md`**: the single source of truth for how the game looks and feels. It covers:

- mood and principles (5–7 short rules a new artist or AI session can check work against, for example "readability at 250 km/h beats detail");
- the colour system with every token's name, value and use, including the livery palette;
- typography: fonts, licences, sizes and weights for each use (HUD numbers, labels, menus, body text), minimum sizes;
- shape language with measurements;
- UI components: buttons, selectors, panels, lists, the HUD layout (position, lap, times, standings, draft meter, speed), loading and error states, focus states for keyboard and gamepad;
- iconography rules (drawn in code or as our own SVGs, no icon fonts from third parties unless openly licensed and credited);
- livery rules and number placement;
- venue and environment rules: materials, colour ranges, signage style, how made-up sponsor names look;
- motion and feedback rules;
- accessibility rules: contrast targets, colour-blind safety, text size, reduced-motion handling;
- **do / don't examples**, with screenshots from the style board;
- what stays open (logo and final name, night variant).

Trim `style-guide.md` so it points to `design-language.md` for everything now decided, without repeating it. Answer the style guide's open questions (accent colour, palette, fonts) in `roadmap/open-questions.md`.

### Make it the code's single source of truth

- Put every design token (colours, font families, sizes, radii, spacing, motion durations) in **one place in the client** (for example `client/src/theme/`), used by both the CSS (as CSS custom properties) and the Three.js materials and livery code. No colour values or font names left scattered in other files: add a lint rule or a test that catches raw hex colours outside the theme folder, if that's simple.
- Fonts: commit the font files to `assets/export/fonts/`, add each to `assets/CREDITS.md` with author, source and licence, and load them locally (no font CDNs, so the PC build works offline). Keep the download within the web budget in `docs/technical/platforms.md`.

### Apply it to everything players see now

- **UI**: start screen, loading bar and error screen, countdown, race HUD, standings, draft meter, pause overlay, results screen. Same layout and behaviour as now, new look. Keyboard and gamepad focus states must be clearly visible.
- **3D**: track, apron and line colours, wall and fence, venue materials, signage and made-up sponsor boards, sky and lighting mood, crowd colours, and the car livery system (paint, stripes, numbers) using the new livery palette. The player's car must stay the easiest car to spot.
- Model shapes may change only where the shape language calls for it (for example sign shapes or panel cuts). If you change a model script, regenerate with `pnpm models:build` and keep `--check` passing.
- Keep the Low/High presets and their performance; report draw calls and frame time for both, compared with before.

## Must not change

- Gameplay, physics, AI and race rules. `shared/` simulation code stays as it is, both golden hashes stay unchanged, and the handling, draft and AI benchmarks give the same results.
- Controls, menu flow and HUD information. Only how they look changes.
- No downloaded models or textures. Fonts are the only third-party files allowed, and only with an open licence and a `CREDITS.md` row.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass from a clean clone. If Node 26 can be installed, run them on it; if not, say so.
- Screenshots at `deviceScaleFactor: 2`, before and after, from the same views: start screen, race HUD mid-race in a turn, results screen, the 12-car grid, and a wide venue view, on Low and High. Save them outside the repo or in an ignored folder and describe them.
- Check text contrast in the UI against the accessibility rules you wrote, and report the numbers for the HUD and menu text.

## Docs to update in the same change

- New `docs/art-and-audio/design-language.md`; trimmed `style-guide.md`; `docs/README.md` index row.
- `assets/CREDITS.md` (fonts) and `assets/README.md` (fonts folder rules).
- `docs/game-design/controls.md` only if focus states or HUD hints changed wording.
- `roadmap/open-questions.md`: accent colour, palette and fonts answered; add anything new.
- `prompts/README.md`: save this prompt as `prompts/05-design-language.md` if it isn't there already, mark 05 as Done, and keep the placeholder row for 06.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't pick a direction for the owner. Phase 2 starts only after their answer.
- Don't design a logo or use the working title as a brand (the name is still open question #1).
- Don't add audio, new tracks, cars, night racing, menus or settings beyond what exists.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. List every file you created or changed with a one-line summary.
2. Summarise the chosen direction in five lines: mood, colours, fonts, shapes, livery.
3. Report lint, typecheck, test, build, e2e and `models:build --check` results, the Node version, the contrast numbers, and confirm the golden hashes and benchmarks are unchanged.
4. Describe the before and after screenshots, and list anything that doesn't follow the design language yet.
5. Commit with a clear message and push to the current branch.
