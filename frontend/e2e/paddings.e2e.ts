import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
});

const SCREENS = ["/", "/add", "/add/drafts", "/add/form", "/sections", "/profile", "/settings", "/about"];

// Отступы контента от шапки и от краёв экрана
const readPaddings = (page: Page) => page.evaluate(() => {
    const { bottom } = document.querySelector("#root > header")!.getBoundingClientRect();
    const main = document.querySelector("main")!;
    const { top, left, right } = main.lastElementChild!.getBoundingClientRect();
    return [top - bottom, left, innerWidth - right].map(Math.round);
});

for (const [width, padding] of [[390, 16], [360, 12]]) {
    test(`Телефон ${width}: на всех страницах одинаковые отступы`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        for (const url of SCREENS) {
            await page.goto(url);
            await expect(page.locator("main > div").last().locator("> *").first()).toBeVisible();
            await expect.poll(() => readPaddings(page), url).toEqual([padding, padding, padding]);
        }
    });
}

test("Печать в «О приложении» не сдвигает текст, когда догружается", async ({ page }) => {
    let release = () => {};
    const isReleased = new Promise<void>(resolve => { release = resolve; });
    await page.goto("/settings");
    await page.route("**/seal*.webp*", async route => {
        // Адрес картинки приходит отдельным модулем, держим только её саму
        if (route.request().resourceType() === "image") await isReleased;
        await route.fallback();
    });
    // Событие load ждало бы придержанную картинку
    await page.goto("/about", { waitUntil: "commit" });
    const text = page.getByText(/^Личная коллекция рецептов/);
    const top = () => text.evaluate(node => node.getBoundingClientRect().top);
    await expect(text).toBeVisible();
    const before = await top();
    release();
    await expect.poll(() => page.getByAltText("Kokoro").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    expect(await top()).toBe(before);
});
