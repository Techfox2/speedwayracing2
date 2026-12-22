// The pages and race moments whose text contrast is measured (contrast.e2e.mjs).
import {
  chooseTrack,
  menuItem,
  onPage,
  openMenu,
  setUpRace,
  skipIntro,
  trackList,
} from "./menu.mjs";

const settle = async (page) => {
  await page.evaluate(() => window.__gameE2E.settleStage());
  await page.waitForTimeout(400);
};

export async function contrastStates({ browser, url, check }) {
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url);
    return page;
  };
  const menus = async () => {
    const page = await open();
    await page.waitForFunction(() => window.__gameE2E !== undefined);
    await onPage(page, "title", 60_000);
    // The title's race, from each of its cameras.
    for (let i = 0; i < 3; i++) {
      await check(page, `title, moment ${i + 1}`);
      await page.waitForTimeout(5000);
    }
    await openMenu(page);
    for (const item of ["race", "championship", "timeTrial", "garage", "challenges"]) {
      await page.hover(`[data-screen="menu"] [data-action="${item}"]`);
      await settle(page);
      await check(page, `main menu, ${item}`);
    }
    for (const name of ["garage", "challenges", "settings", "howToPlay", "about"]) {
      await menuItem(page, name);
      await page.waitForFunction(
        () => !document.querySelector('.page[data-screen="menu"]:not([hidden])'),
      );
      await settle(page);
      await check(page, name);
      await page.keyboard.press("Escape");
      await onPage(page, "menu");
    }
    await menuItem(page, "championship");
    await onPage(page, "series");
    await settle(page);
    await check(page, "series");
    await page.keyboard.press("Enter");
    await onPage(page, "championship");
    await settle(page);
    await check(page, "championship");
    await page.close();
  };
  const race = async () => {
    const page = await open();
    await openMenu(page);
    await menuItem(page, "race");
    await onPage(page, "series");
    await page.click('[data-screen="series"] [data-value="gt"]');
    await onPage(page, "car");
    await settle(page);
    await check(page, "car");
    await page.keyboard.press("Enter");
    await onPage(page, "track");
    for (const id of await trackList(page)) {
      await chooseTrack(page, id);
      await page.waitForTimeout(1500);
      await check(page, `track, ${id}`);
    }
    // One press a page: on a slow machine three in one frame would count as one.
    for (const back of ["car", "series", "menu"]) {
      await page.keyboard.press("Escape");
      await onPage(page, back);
    }
    await setUpRace(page, {
      series: "stock",
      track: "proving-oval",
      laps: "first",
      opponents: "last",
    });
    await page.waitForTimeout(500);
    await check(page, "race setup");
    await page.click('[data-screen="setup"] [data-action="start"]');
    await page.locator('[data-screen="intro"]').waitFor({ state: "visible" });
    // The title stands still for the picture, however slow the computer is.
    await page.evaluate(() => window.__gameE2E.setTimeScale(0));
    await page.waitForTimeout(700);
    await check(page, "the grid title");
    await page.evaluate(() => window.__gameE2E.setTimeScale(1));
    await skipIntro(page);
    await page.evaluate(() => {
      window.__gameE2E.setAutopilot(true);
      window.__gameE2E.setTimeScale(4);
    });
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(3500);
      // Time stands still for the picture, so the standings do not change under the reading.
      await page.evaluate(() => window.__gameE2E.setTimeScale(0));
      await page.waitForTimeout(300);
      await check(page, `race, moment ${i + 1}`);
      await page.evaluate(() => window.__gameE2E.setTimeScale(4));
    }
    // What the HUD shows only now and then, on its own plates.
    await page.evaluate(() => window.__gameE2E.setTimeScale(0));
    for (const kind of ["place", "fastest"]) {
      await page.evaluate(
        (k) =>
          window.__gameE2E.overrideHud({
            moment: { kind: k, title: "Up to 3rd", text: "Past Marsh-Quayle" },
            draft: 1,
            tyres: { fl: 0.81, fr: 0.93, rl: 0.72, rr: 0.88 },
            limitsMessage: "⚠ TRACK LIMITS · WARNING 1/3",
            penaltySeconds: 3,
            lapTimes: true,
          }),
        kind,
      );
      await page.waitForTimeout(600);
      await check(page, `race, everything on the HUD (${kind})`);
    }
    await page.evaluate(() => window.__gameE2E.overrideHud(null));
    await page.keyboard.press("Escape");
    await onPage(page, "pause");
    await check(page, "pause");
    await page.close();
  };
  await Promise.all([menus(), race()]);
}
