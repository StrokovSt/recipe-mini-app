import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const open = async (page: Page, url = "/") => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.goto(url);
    await page.waitForSelector("#splash", { state: "hidden" });
};
const isAtTop = (page: Page, selector: string) => page.locator(selector).evaluate(node => node.scrollTop === 0);
const scrollDown = async (page: Page, selector: string) => {
    await page.locator(selector).evaluate(node => node.scrollTo(0, 200));
    expect(await isAtTop(page, selector)).toBe(false);
};

for (const { name, width, height, scroller } of [
    { name: "Телефон", width: 390, height: 600, scroller: "main" },
    { name: "Планшет", width: 820, height: 700, scroller: "[data-page-scroll]" },
    { name: "Компьютер", width: 1440, height: 600, scroller: "main" },
]) {
    test(`${name}: нажатие на открытую «Коллекцию» поднимает список к началу`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await expect(page.locator("main [data-card]").first()).toBeVisible();
        await scrollDown(page, scroller);
        const length = await page.evaluate(() => history.length);
        await page.locator('[data-onboarding="home"]').click();
        await expect.poll(() => isAtTop(page, scroller)).toBe(true);
        expect(await page.evaluate(() => history.length)).toBe(length);
    });
}

test("Телефон: фильтры при этом остаются", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await open(page, "/?category=c1");
    await expect(page.locator("main [data-card]")).toHaveCount(3);
    await scrollDown(page, "main");
    await page.locator('[data-onboarding="home"]').click();
    await expect.poll(() => isAtTop(page, "main")).toBe(true);
    await expect(page).toHaveURL(/category=c1/);
});
