import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Фон один на всех экранах и стоит на месте с первого кадра загрузки
const guest = (page: Page) => page.route(url => url.pathname.startsWith("/api/"), route => route.fulfill({ status: 401, json: {} }));

// Каждый кадр с самого начала: прокрутка страницы и сила гор
const watch = (page: Page) => page.addInitScript(() => {
    const frames: { overflow: number; ridges: string }[] = [];
    Object.assign(window, { frames });
    const tick = () => {
        const main = document.querySelector("main");
        const ridges = document.querySelector(".backdrop-horizon");
        if (ridges) frames.push({
            overflow: main ? main.scrollHeight - main.clientHeight : 0,
            ridges: getComputedStyle(ridges).opacity,
        });
        requestAnimationFrame(tick);
    };
    tick();
});
const frames = (page: Page) => page.evaluate(() => (window as unknown as { frames: { overflow: number; ridges: string }[] }).frames);

for (const [width, height] of [[390, 844], [820, 1180], [1440, 900]]) {
    test(`Обновление экрана входа: ни прокрутки, ни смены фона, ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await watch(page);
        await guest(page);
        await page.goto("/");
        await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-bright-backdrop");

        await page.reload();
        await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
        await expect(page.locator("main > div")).toHaveCSS("transform", "none");
        const shown = await frames(page);
        expect(new Set(shown.map(frame => frame.overflow))).toEqual(new Set([0]));
        expect(new Set(shown.map(frame => frame.ridges))).toEqual(new Set(["1"]));
        await expect(page.locator("main")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    });
}

test("После входа горы под текстом приглушены, и обновление этого не меняет", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await watch(page);
    await guest(page);
    await page.goto("/sections");
    await expect(page.locator("html")).toHaveAttribute("data-bright-backdrop");

    await page.unrouteAll();
    await mockApi(page);
    await page.reload();
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-bright-backdrop");

    await page.reload();
    await expect(page.locator("main h1")).toBeVisible();
    expect(new Set((await frames(page)).map(frame => frame.ridges))).toEqual(new Set(["0.6"]));
});
