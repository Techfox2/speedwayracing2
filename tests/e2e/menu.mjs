// The way through the menus for the e2e suites (prompt 22): title → main menu → series → (car) →
// track → race setup → race, with the same controls a player uses. A suite says what it wants to
// race; the steps in between live here, so a change of the flow is one change.

const page$ = (name) => `[data-screen="${name}"]`;

/** Waits for a menu page to be the one in front. */
export async function onPage(page, name, timeout = 30_000) {
  await page.waitForFunction(
    (n) => document.querySelector(`.page[data-screen="${n}"]:not([hidden]):not(.leaving)`) !== null,
    name,
    { timeout },
  );
}

/** The game has loaded and shows its title; any key opens the main menu. */
export async function openMenu(page) {
  await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 60_000 });
  await onPage(page, "title", 60_000);
  await page.keyboard.press("Enter");
  await onPage(page, "menu");
}

/** Clicks an item or a link of the main menu. */
export const menuItem = (page, name) => page.click(`${page$("menu")} [data-action="${name}"]`);

/** Main menu → the series page, past "Race again" when a race was driven before. */
export async function newRace(page, mode = "race") {
  await menuItem(page, mode);
  if (mode === "race") {
    await page
      .locator(`${page$("series")}, ${page$("race-entry")}`)
      .first()
      .waitFor({ state: "visible" });
    if (await page.locator(page$("race-entry")).isVisible())
      await page.click(`${page$("race-entry")} [data-action="new-race"]`);
  }
  await onPage(page, "series");
}

/** The track on the track page. */
export const trackShown = (page) =>
  page.getAttribute(`${page$("track")} [data-option="track"]`, "data-value");

/** Every track of the track page, from the one shown and round to it again. */
export async function trackList(page) {
  const ids = [await trackShown(page)];
  for (;;) {
    await page.click(`${page$("track")} [data-action="next"]`);
    const id = await trackShown(page);
    if (id === ids[0]) return ids;
    ids.push(id);
    if (ids.length > 50) throw new Error(`the track page never comes round: ${ids}`);
  }
}

/** Steps the track page to a track. */
export async function chooseTrack(page, id) {
  const seen = [];
  while ((await trackShown(page)) !== id) {
    seen.push(await trackShown(page));
    if (seen.length > 50) throw new Error(`no track "${id}" on the track page: ${seen}`);
    await page.click(`${page$("track")} [data-action="next"]`);
  }
}

/** The stepper on the page showing: race setup, or a new season on the championship page. */
const stepperOf = (option) => `[data-option="${option}"]:visible`;
export const setupValue = (page, option) => page.getAttribute(stepperOf(option), "data-value");

async function toEnd(page, option, by) {
  const at = by < 0 ? "at-first" : "at-last";
  while (!(await page.locator(`${stepperOf(option)}.${at}`).count()))
    await page.click(`${stepperOf(option)} [data-step="${by}"]`);
}

/** Every value of a stepper of the race setup, in order (it ends on the last one). */
export async function setupValues(page, option) {
  await toEnd(page, option, -1);
  const values = [await setupValue(page, option)];
  while (!(await page.locator(`${stepperOf(option)}.at-last`).count())) {
    await page.click(`${stepperOf(option)} [data-step="1"]`);
    values.push(await setupValue(page, option));
  }
  return values;
}

/** Steps a stepper to a value, or to "first" or "last". */
export async function setStepper(page, option, value) {
  if (value === "first" || value === "last") return toEnd(page, option, value === "first" ? -1 : 1);
  if ((await setupValue(page, option)) === String(value)) return;
  await toEnd(page, option, -1);
  while ((await setupValue(page, option)) !== String(value)) {
    if (await page.locator(`${stepperOf(option)}.at-last`).count())
      throw new Error(`"${option}" has no value ${value}`);
    await page.click(`${stepperOf(option)} [data-step="1"]`);
  }
}

/** Main menu → the track page of a series (and a make in SRL GT). */
export async function toTrackPage(page, { series = "stock", make, mode = "race" } = {}) {
  await newRace(page, mode);
  await page.click(`${page$("series")} [data-value="${series}"]`);
  if (series === "gt") {
    await onPage(page, "car");
    if (make) await page.click(`${page$("car")} [data-value="${make}"]`);
    else await page.keyboard.press("Enter");
  }
  await onPage(page, "track");
}

/** Any page on the way into a race → the main menu, one page back at a time. */
export async function backToMenu(page) {
  for (let i = 0; i < 20 && !(await page.locator(page$("menu")).isVisible()); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
  }
  await onPage(page, "menu");
}

/**
 * Main menu → race setup with these choices made. `laps`, `opponents`, … take a value, "first"
 * or "last"; what is left out stays as it was.
 */
export async function setUpRace(page, { series, make, track, ...options } = {}) {
  await toTrackPage(page, { series, make });
  if (track) await chooseTrack(page, track);
  await page.click(`${page$("track")} [data-option="track"]`);
  await onPage(page, "setup");
  for (const [option, value] of Object.entries(options)) await setStepper(page, option, value);
}

/** Skips the title over the grid: the start lights are next. */
export async function skipIntro(page) {
  await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
  if (await page.locator(page$("intro")).isVisible()) await page.keyboard.press("Space");
  await page.locator(page$("intro")).waitFor({ state: "hidden" });
}

/** Race setup → the race, at its start lights. */
export async function startRace(page) {
  await page.click(`${page$("setup")} [data-action="start"]`);
  await skipIntro(page);
}

/** Main menu → a time trial, at its start. */
export async function startTimeTrial(page, { series, make, track } = {}) {
  await toTrackPage(page, { series, make, mode: "timeTrial" });
  if (track) await chooseTrack(page, track);
  await page.click(`${page$("track")} [data-option="track"]`);
  await skipIntro(page);
}

/**
 * The results → their stage `stage` ("order", "points", "xp", "level") or "last", the one with
 * the ways on. The first stage ends by itself; Continue takes the others on.
 */
export async function resultStage(page, stage) {
  const at = () =>
    page.evaluate(() => {
      const { stage, last, counted } = document.querySelector('[data-screen="results"]').dataset;
      return { stage, last: last === "true", counted: stage !== "xp" || counted === "true" };
    });
  for (let i = 0; i < 200; i++) {
    const now = await at();
    if (now.counted && (stage === "last" ? now.last : now.stage === stage)) return now.stage;
    if (now.last && stage !== "last" && now.stage !== stage)
      throw new Error(`the results have no stage "${stage}" (they end at "${now.stage}")`);
    if (now.stage !== "place" && now.counted && !now.last)
      await page.click(`${page$("results")} [data-action="continue"]`);
    await page.waitForTimeout(50);
  }
  throw new Error(
    `the results never came to their stage "${stage}": ${JSON.stringify(await at())}`,
  );
}

/** Sets the graphics preset in the settings and comes back to the main menu. */
export async function setQuality(page, quality) {
  await menuItem(page, "settings");
  await page.click(`${page$("settings")} [data-option="quality"] [data-value="${quality}"]`);
  await page.click(`${page$("settings")} [data-action="close"]`);
  await onPage(page, "menu");
  await page.waitForFunction(
    (q) => document.querySelector("canvas")?.dataset.quality === q,
    quality,
  );
}

/** Main menu → the championship of a series. */
export async function openChampionship(page, series) {
  await menuItem(page, "championship");
  await onPage(page, "series");
  await page.click(`${page$("series")} [data-value="${series}"]`);
  await onPage(page, "championship");
}
