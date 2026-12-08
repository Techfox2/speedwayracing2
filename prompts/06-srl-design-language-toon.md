# Prompt 06: SRL design language: cel-shaded look, palette, decals and UI

Copy everything below the line into a new Claude Code session opened on this repository. Run it after prompt 05.

---

You are continuing an original arcade oval-racing game. It's playable, with detailed low-poly cars, track and venue, but it has **no clear design language**, and the owner says the objects look chunky in a way that "screams AI-made". The owner has now chosen the direction. This session **turns that direction into a written design language, shows it to the owner for a final check, then applies it to everything players see now**.

## The owner's direction (decided)

1. **The game is framed as a fictional racing league: the SRL (Simulated Racing League).** It will run two series:
   - a **stock-car series** (heavy, wide, bumper-to-bumper oval racing, in the spirit of American stock-car racing);
   - an **open-wheel series** (light single-seaters on road courses and some ovals, in the spirit of single-seater racing).
   SRL is the in-world league identity: it appears on signage, liveries, UI and results. It is **not** the game's final name (open question #1 stays open). The series names are placeholders for you to propose (for example "SRL Stock" and "SRL Open"). Everything is fictional: never use real series, team, sponsor or manufacturer names or logos.
2. **Cel-shaded (toon) art.** Flat solid colours with **sharp transitions between light and shadow** (two or three tone bands, no smooth gradients), **bold outlines**, and a limited palette. The feeling: playful, clean, readable at speed, and cheap to run on modest hardware.
3. **Consistency is the hard rule.** Outlines and shading rules must be the **same for every object** in the same category. If some things have thick outlines and others have none, the cartoon effect breaks.
4. **No chunky "AI-made" look.** Real proportions, softened edges, purposeful detail. See "Shape rules" below.
5. **More realistic decals**: race-car style sponsor decals, contingency sticker rows, proper race numbers, series badges, windscreen banners, tyre lettering, and track signage. All brands are made up.
6. **The owner's colour palette** (from their reference image) drives the UI and part of the car liveries:

   | Swatch | Hex |
   |---|---|
   | Ink (near-black slate) | `#272931` |
   | Deep red | `#671109` |
   | Yellow | `#FCF551` |
   | Teal | `#5CC2B0` |
   | Cyan | `#75E8F1` |
   | Periwinkle | `#9082F7` |
   | Pink | `#D35FAA` |
   | Purple | `#BA32C6` |
   | Warm grey | `#CFC5C1` |

7. **Mood reference**: a stylised low-poly city asset pack the owner showed (friendly proportions, saturated but clean colours, crisp readable shapes, chunky-cute cars that still look like real vehicles). Use it for **feel only**. Don't copy any of its models, names, textures or designs.
8. **The UI matches the game**: the same palette, outline weight and flat cel style as the 3D world.

## Read first

1. `CLAUDE.md`: follow every rule in it, especially originality and the working-title rule.
2. `docs/vision.md`, `docs/art-and-audio/style-guide.md`, `docs/playtests/2026-12-08-playtest-01.md`.
3. The current look: `client/src/render/` (materials, palette, car model and livery, venue, sky, quality presets), `client/src/ui/`, `client/src/hud/`, `client/src/style.css`, `assets/source/models/*.py` and `tools/models/build-models.mjs`, `docs/decisions/0008-script-generated-gltf-models.md`.
4. `docs/technical/platforms.md` (performance and download budgets), `roadmap/open-questions.md`.

## Rules for the design language

### Palette roles

- **UI** uses only the owner's nine colours plus tints and shades derived from them (state how they're derived). Propose roles, for example: ink for panels and outlines, warm grey for text on dark, yellow as the main accent and focus colour, teal and deep red for gain and loss. Check every text and feedback pairing for contrast and colour-blind safety, and always pair colour with a shape or icon for gain, loss and warnings.
- **Liveries**: at least **12 car colour schemes** led by the palette (main colour, second colour, number colour), all distinct from each other at speed and against the track. Add derived colours if 9 aren't enough, and say which.
- **Environment** (grass, asphalt, concrete, sky): natural colours **tuned to sit with the palette** (for example warm greys, a slightly teal sky), not the raw swatches. Define them as tokens too.

### Cel shading and outlines

- **Shading**: toon shading with a fixed number of tone bands (two or three) for every lit object, with one light direction for the whole scene. Shadows cast by the sun are **hard-edged** and use the same shadow colour rule everywhere.
- **Outlines**: pick one technique (for example inverted-hull outlines per mesh, or a screen-space edge pass) and record it in a new **ADR 0009 – Cel-shaded rendering and outlines**, status Accepted, with the options considered and their performance cost. Outlines must have a consistent on-screen weight at any distance (or a clearly defined falloff) and one colour rule (for example ink `#272931`, or a darkened local colour).
- **Outline categories**, written down as a table and applied everywhere:
  - cars, props, buildings, people, trees: full outline;
  - large ground surfaces (track, grass, apron): no silhouette outline, but crisp painted lines and edges;
  - decals, sky, particles and UI-in-world text: no outline of their own.
- **Enforce it in code**: every mesh gets a category, and a test walks the scene and fails if any mesh has no category, uses a non-toon material, or breaks its category's outline rule.
- **Low preset**: decide what toon shading and outlines cost on Low (for example thinner outlines, no outlines on far props, fewer tone bands) and keep it consistent within the preset.

### Shape rules (against the chunky "AI-made" look)

Write these down and apply them to every model you touch:

- **Real proportions first.** A stock car is long, low and wide, with the right wheel size, ground clearance and glass-to-body ratio; buildings have believable floor heights, doors and railings at human scale. Use real-world dimensions as the reference.
- **No raw primitives on show.** Every hard edge gets a bevel or chamfer sized for the object; boxes and cylinders are reshaped, not just scaled.
- **Silhouette over surface detail.** Strong, clean outlines from every common camera angle; small detail (panel lines, vents, rivets, sponsor marks) goes into **decals and textures**, not extra geometry.
- **Variety in repetition.** Repeated props (trees, crowd, fence posts, signs) vary in scale, rotation and colour within set ranges, so nothing reads as copy-paste.
- **Consistent detail density**: no object much more or less detailed than its neighbours at the same distance.

### Decals

- Build a **decal system**: one generated decal atlas (made by script, like the models) holding made-up sponsor logos, contingency sticker rows, series badges, SRL marks, windscreen banners, tyre sidewall lettering and race numbers.
- **Race numbers** in a proper racing-number style: bold, outlined, readable at speed, placed on doors, roof and tail per livery rules.
- **Made-up sponsors**: invent around 20 fictional brands with simple, original logos drawn in code or as our own SVGs, in flat colours that suit cel shading. Check that none of the names is a real, well-known brand; list them in the design language doc.
- Decals are flat-colour and crisp, never photographic.
- Track signage, billboards, the start/finish gantry and the timing tower use the same decal style and the SRL identity.

### SRL identity

- An **SRL wordmark** and a **badge for each series**, drawn as our own SVGs, in the palette and outline style. Keep them simple. Before committing to "SRL", search for existing racing leagues or brands that use the name or initials prominently, and record what you found as a new open question (the owner decides whether to keep it).
- Where the SRL name appears in code, read it from one constant in `shared/` (like the game name), so it can change in one place.

### Typography and UI

- One display font (racing-style, bold, suits cel art) and one text font, both openly licensed (for example SIL Open Font License), committed to `assets/export/fonts/`, credited in `assets/CREDITS.md`, and loaded locally (no font CDNs).
- UI style matches the 3D: flat colour blocks, the same outline weight as the 3D outlines, hard offset shadows instead of blurred ones, the palette roles above, and slanted or rounded shapes as the shape language decides.
- Every screen: start, loading and error, countdown, race HUD (position, lap, times, standings, draft meter, speed), pause and results. Same layout and information as now, new style. Clear focus states for keyboard and gamepad.

## Phase 1: Style board, then ask

1. **Audit** the current look: every colour, font, material and UI style in use and where it lives in code.
2. Build a **dev-only style board page** (not in the production build, like the model viewer) showing:
   - the palette with its roles and the environment colours;
   - the livery schemes on the car;
   - **two or three variants of the toon treatment** side by side on the same car and venue corner (for example two tone bands with thick ink outlines; three bands with medium outlines; outlines in a darkened local colour);
   - **two font pairings**;
   - mock-ups of the start screen, race HUD and results in the new style;
   - the SRL wordmark, series badge sketches and a sample of the made-up sponsor decals;
   - a switch that applies each variant to the live game so the owner can drive in it.
3. Rework **one car and one venue corner** (for example the start/finish gantry and a grandstand section) to the shape rules, so the board shows the real result rather than today's chunky models.
4. Take screenshots with Playwright at `deviceScaleFactor: 2` of the board and of each variant in the grid and chase views, and describe them.
5. Recommend one variant and one font pairing, then **stop and ask the owner** to choose (use the question tool if you have one; otherwise end your turn with the question). Wait for the answer.

## Phase 2: Write it down and apply it

### The design language document

Create **`docs/art-and-audio/design-language.md`**, the single source of truth for how the game looks:

- the SRL framing and the two series' visual identities (the open-wheel series is described now so it's ready later, even though its car isn't built yet);
- 5–7 principles a new artist or AI session can check work against;
- palette tokens with roles, environment tokens, livery schemes;
- cel shading rules, outline technique and the outline category table;
- shape rules with real-world reference dimensions;
- decal system, number style, made-up sponsor list, signage rules;
- typography and UI components, focus states, HUD layout;
- accessibility rules: contrast targets, colour-blind safety, text sizes, reduced motion;
- **do / don't examples** with screenshots;
- what stays open (game name, logo, night variant).

Trim `style-guide.md` so it points to the design language for everything now decided, without repeating it.

### One source of truth in code

- All design tokens (colours, fonts, sizes, outline widths, tone bands, radii, motion timings) live in **one theme module in the client**, used by both the CSS (as custom properties) and the Three.js materials, outline pass and livery code. Add a lint rule or test that catches raw hex colours outside the theme module, if that's simple.

### Apply it

- **Rendering**: toon materials and outlines on everything per the category table; hard-edged shadows; sky and light mood.
- **Models**: rework the stock car and the venue props to the shape rules (proportions, bevels, no raw primitives, decal-based detail), in the model scripts, then `pnpm models:build`. Keep the triangle budgets in the style guide, the car's size matching `shared/` (the existing size test must pass), and `pnpm models:build --check` passing.
- **Liveries and decals** on all 12 cars, with the player's car still the easiest to spot.
- **Track and venue**: palette-tuned surfaces, SRL signage, made-up sponsor boards, gantry and timing tower in the decal style.
- **UI**: every screen restyled.
- **Performance**: report draw calls, triangles and frame time on Low and High before and after. Outlines must not push Low over its budget; the web download must stay within `platforms.md`.

## Must not change

- Gameplay, physics, AI, race rules and controls. `shared/` simulation code stays as it is (adding the SRL name constant is fine). The golden hashes from prompt 05 stay unchanged, and the handling, draft and AI benchmarks give the same results.
- No downloaded models or textures. Fonts are the only third-party files allowed, with an open licence and a `CREDITS.md` row.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass from a clean clone. If Node 26 can be installed, run them on it; if not, say so.
- The outline-consistency test passes.
- Screenshots at `deviceScaleFactor: 2`, before and after, from the same views: car close-ups (front and rear three-quarter), start screen, race HUD mid-turn, results, the 12-car grid, start/finish area and a wide venue view, on Low and High. Describe them.
- Contrast numbers for HUD and menu text against your accessibility rules.

## Docs to update in the same change

- New `docs/art-and-audio/design-language.md`, trimmed `style-guide.md`, `docs/README.md` index row.
- New ADR 0009 and the ADR indexes.
- `docs/vision.md`: the SRL league framing and the two series (short).
- `docs/game-design/cars.md`: the two series as car classes (the open-wheel class is planned, not built).
- `assets/CREDITS.md` (fonts), `assets/README.md` (decal atlas and fonts).
- `roadmap/open-questions.md`: accent colour, palette and fonts answered; add the SRL name check and anything else new.
- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md`: link the design language from it.
- `prompts/README.md`: save this prompt as `prompts/06-srl-design-language-toon.md` if it isn't there already, mark 06 as Done, and keep the placeholder row for 07.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't pick the toon variant or fonts for the owner. Phase 2 starts only after their answer.
- Don't build the open-wheel car, new tracks, a championship mode or menus beyond what exists. Those come in later prompts (see the SRL backlog idea).
- Don't use real series, team, sponsor, manufacturer or track names, logos or liveries, and don't copy anything from the mood-reference asset pack.
- Don't design a logo for the game itself (open question #1).
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. List every file you created or changed with a one-line summary.
2. Summarise the design language in six lines: league framing, palette roles, toon treatment, shape rules, decals, typography.
3. Report the check results, the Node version, the contrast numbers, the performance numbers, and confirm the golden hashes and benchmarks are unchanged.
4. Describe the before and after screenshots, and list anything that doesn't follow the design language yet.
5. Commit with a clear message and push to the current branch.
