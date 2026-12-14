# Prompt 19: Close the see-through gaps at kerbs and track edges

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are fixing a visual bug in CFT Academy, an original arcade racing game (cel-shaded, Three.js). The owner reports:

> "There's a bug where you can see through the bottom of the world when looking at the edge of a curb."

This is a **small, focused session**: make every track's drivable and run-off surfaces **watertight** (no gaps you can see through, from any camera height a player can reach), add a test that catches gaps, and fix three small leftovers from prompt 18. Nothing else.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `client/src/render/road-mesh.ts` (road courses and the street circuit: racing surface, edge lines, kerbs, run-off, barriers, skirts), `client/src/render/track-mesh.ts` (ovals: surface, apron, wall, pit lane), `client/src/render/track-geometry.ts` (`sweep`, `onSurface`, stations), `client/src/render/pit-mesh.ts`, `client/src/render/road-venue.ts` and `road-venue-layout.ts` (the flat outfield at `roadGroundHeight`), `client/src/render/venue.ts`, `scene.ts`.
3. `shared/src/track/` (the surface function `surfaceHeight`, `kerbAt`, elevation), `docs/art-and-audio/design-language.md` (outline categories for ground surfaces).

## The likely cause (found by the session that wrote this prompt; confirm it)

In `road-mesh.ts` every part of the road is its own thin, single-sided sheet, drawn at slightly different heights:

- the **racing surface** at the surface height;
- the **kerbs** as a flat top strip lifted **3 cm** above it (`ROADSIDE.kerbLift = 0.03`), with **no side faces**;
- the **run-off** starting at the kerb's outer edge, **0.4 cm below** the surface (`-LIFT`, `LIFT = 0.004`).

So along both edges of every kerb (and wherever the track edge meets the run-off without a kerb) there's a thin open slit between two sheets at different heights, with nothing behind it. The road courses have **elevation** (up to 30 m on Copperbeck Ridge), and under the road sheet there's empty space down to the flat outfield, so at a low angle the slit shows the sky or the void beneath the world. Check whether the ovals' apron, pit lane edges and walls have the same kind of slits.

## What to do

### Make the surfaces watertight

- **Kerbs get real sides**: give each kerb a closed cross-section (for example a low, sloped profile: rising from the track edge to the kerb top, across, and down past the run-off height on the far side), so there's no open edge. Keep the red and white stripes, and the physics untouched (kerbs stay flat in the physics).
- **Edges meet exactly**: where the racing surface, kerbs, run-off and pit lane meet, they share the same edge positions and heights (or overlap with a small downturned lip that hides the seam), so no slit can open at any distance. Prefer shared edges over stacking sheets at tiny height offsets; use polygon offset only for paint and decals that sit on a surface.
- **Nothing under the road shows the void**: along every outer edge of the drivable and run-off area, add a skirt down to the ground below (or a closed side), so looking under or past any edge shows ground, embankment or barrier, never sky. Check where the road runs on an embankment or in a cutting on Copperbeck and Fernhallow (elevation), the street circuit's kerbs and walls, and the pit lane entries and exits.
- **Ovals too**: check and fix the same seams on the ovals: track edge to apron, apron to infield, pit lane edges, and the wall's base.
- Follow the design language: ground surfaces have no silhouette outline (outline category "ground"); new sides and skirts use the matching ground or kerb colours, with no outline seams.
- Keep the Low preset within budget (report draw calls and triangles before and after on the busiest views).

### A test that catches gaps

Add an automated **gap test** (for example a new e2e script, run by `pnpm e2e`) that, for **every track**:

- sets the scene's background to a unique colour that nothing else uses;
- places the camera **low** (about 0.3–1.5 m above the surface, the height of a car's view and lower) along each kerb and along each track edge, looking across and along the edge at grazing angles, at many points around the lap, plus a few views from the run-off looking back at the road;
- renders, and **fails if any pixel below the horizon shows the background colour** (state any tolerance and why).

Run it before the fix to show it fails on the current code (report how many views failed and where), and after to show it passes.

### Small leftovers from prompt 18

- **Unsupported-device page**: its panel is the same colour as the page, so only the shadow edge shows. Give the panel a visible fill and outline per the design language.
- **How to play**: the Mute row's gamepad cell says "Settings", which reads like a button name. Reword it (for example "In Settings").
- **Flaky test**: the W1 tyre test on Copperbeck Ridge timed out at 5.9 s against the default 5 s under load; give it a longer timeout like its neighbour.

## Must not change

- Physics, AI, track data and race rules. **All golden hashes stay unchanged**, and `pnpm track check --all` still passes.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` (including the new gap test), `pnpm models:build --check` and `pnpm track check --all` pass. If Node 26 can be installed, run them on it; if not, say so.
- Screenshots at `deviceScaleFactor: 2` before and after, from the same low camera positions at a kerb on Fernhallow Park, Copperbeck Ridge and Port Vellamy, and at the apron edge on an oval. Describe them.

## Docs to update in the same change

- `docs/art-and-audio/design-language.md` (kerb shape and the rule that drivable and run-off surfaces are watertight), `tests/README.md` (the gap test).
- `docs/playtests/`: add the owner's report above to a new playtest note (or the latest one) and link this fix.
- `prompts/README.md`: save this prompt as `prompts/19-watertight-track-surfaces.md` if it isn't there already, mark 19 as Done, and add a placeholder row for 20.
- No changelog entry unless the owner has already deployed 0.1.0; if `roadmap/changelog.md` has a released 0.1.0, add the fix under an "Unreleased" heading.

## Don't

- Don't change physics, AI, track layouts or anything that changes golden hashes.
- Don't add dependencies.
- Don't decide open questions in code. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Confirm the cause (and any other gaps you found), with the gap test's before results.
2. Describe the fix and list every file you changed.
3. Report the gap test before and after, the other check results, the Node version, the performance numbers, and confirm the golden hashes are unchanged.
4. Describe the screenshots.
5. Commit with a clear message and push to the current branch.
