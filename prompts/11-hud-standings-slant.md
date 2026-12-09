# Prompt 11: Make the standings list fit its slanted outline

Copy everything below the line into a new Claude Code session opened on this repository. It's small and independent of prompts 09 and 10, so it can run before or after them.

---

You are fixing a UI bug in an original arcade oval-racing game with a finished cel-shaded design language (`docs/art-and-audio/design-language.md`). The owner reports:

> "The leaderboard doesn't fit the angle of its outline."

## The cause (found by the session that wrote this prompt; confirm it)

In `client/src/style.css`, HUD blocks get their fill, outline and hard shadow from a `::before` layer with `transform: skewX(var(--size-slant))`, while the content stays upright. That works for short blocks (speed, draft meter, lap panel). The **standings list** (`.standings`) is tall: 6, 8 or 12 rows depending on the number of opponents. A skew shifts the top and bottom edges of the layer sideways by about `height × tan(slant)`, so on a tall list the slanted outline drifts away from the upright rows: the top rows overhang one side, the bottom rows the other. The player's highlighted row (`.standings li.player`) is also an upright rectangle inside a slanted panel. The comment above `.panel` in `style.css` already says tall menu panels stay upright for this reason, but the standings list was given the slant anyway.

## What to do

- Make the standings list **follow its slanted outline at every length** (6, 8 and 12 rows) and at common screen sizes (1280×720, 1920×1080, and a narrow window). Recommended: shift each row sideways along the slant (each row offset by its distance from the panel's centre × `tan(slant)`, computed from the theme tokens, not hard-coded), so the left edge of the text runs parallel to the panel's slanted edge with even padding, and **skew the player's highlight row** to the same angle (content upright, background slanted). If you find a cleaner approach that keeps the slanted look, use it and say why; keeping the list upright is the fallback only if a slanted list can't be made readable.
- **Check every other slanted UI block** for the same problem: the HUD panels, draft meter, speed, wrong-way warning, debug overlay, buttons, choices, track cards, results table rows, pause and loading screens. Fix any that drift, and make sure nothing overflows its outline.
- Keep everything in the design language: theme tokens only, the same outline weight and hard shadow, readable contrast, visible keyboard/gamepad focus.
- Add a check that catches this again: for example an e2e step that measures, for the standings list at 6, 8 and 12 rows, that every row's text sits inside the panel's slanted outline with at least a minimum padding.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm e2e` pass. If Node 26 can be installed, run them on it; if not, say so.
- Screenshots at `deviceScaleFactor: 2`, before and after, of the race HUD with 6, 8 and 12 cars (standings visible, the player highlighted somewhere in the middle of the list) and of the results screen. Describe them.

## Docs to update in the same change

- `docs/art-and-audio/design-language.md`: the rule for slanted blocks that hold lists or tall content.
- `prompts/README.md`: save this prompt as `prompts/11-hud-standings-slant.md` if it isn't there already and mark 11 as Done.

## Don't

- Don't change the game's physics, AI, tracks, cars or the HUD's information and layout positions beyond what the fix needs.
- Don't add dependencies.

## When you are done

1. Confirm the cause and describe the fix.
2. List every file you changed, and any other block you found drifting.
3. Report the check results and the Node version, and describe the before and after screenshots.
4. Commit with a clear message and push to the current branch.
