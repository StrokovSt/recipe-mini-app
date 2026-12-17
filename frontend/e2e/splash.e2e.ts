import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

async function prepare(page: Page, animations = true) {
    await mockApi(page, { animations });
    await page.addInitScript((enabled) => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", enabled ? "on" : "off");
    }, animations);
}

test("Быстрая загрузка пропускает печать и не запрашивает её картинку", async ({ page }) => {
    await prepare(page);
    // Скорость dev-сервера не должна влиять на таймер заставки.
    await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
    const splashImages: string[] = [];
    page.on("request", (request) => {
        if (/\/(seal\.webp|ink-wash\.png)/.test(request.url())) splashImages.push(request.url());
    });

    await page.goto("/");
    // Даём отработать коротким таймерам обновления данных, оставаясь до порога показа печати.
    await expect.poll(async () => {
        await page.clock.runFor(10);
        return page.locator("#splash").count();
    }, { intervals: [100] }).toBe(0);
    await page.clock.runFor(600);
    await expect(page.getByText("Шакшука")).toBeVisible();
    expect(splashImages).toHaveLength(0);
});

test("Пока загружаются данные, появляется печать и затем раскрывается страница", async ({ page }) => {
    await prepare(page);
    await page.route("**/api/me", async (route) => {
        await page.locator("#splash.in").waitFor();
        await route.fallback();
    });
    await page.goto("/");
    await expect(page.locator("#splash.in .splash-seal")).toBeVisible();
    await expect(page.locator(".splash-foil")).toBeVisible();
    await expect(page.locator("#splash.out")).toBeAttached();
    await expect(page.locator("#splash")).toHaveCount(0);
    await expect(page.getByText("Шакшука")).toBeVisible();
});

test("При выключенных анимациях печать остаётся неподвижной", async ({ page }) => {
    await prepare(page, false);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/me", async (route) => {
        await pending;
        await route.fallback();
    });
    await page.goto("/");
    await expect(page.locator("#splash.in .splash-seal")).toBeVisible();
    expect(await page.locator("#splash").evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
    release();
    await expect(page.locator("#splash")).toHaveCount(0);
});

test("Готовая страница не ждёт медленную картинку печати", async ({ page }) => {
    await prepare(page);
    const seal = page.waitForRequest("**/seal.webp");
    const loaded = page.waitForResponse("**/seal.webp");
    await page.route("**/api/me", async (route) => {
        await seal;
        await route.fallback();
    });
    await page.route("**/seal.webp", async (route) => {
        await page.locator("#splash").waitFor({ state: "detached" });
        await route.continue();
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#splash")).toHaveCount(0);
    await loaded;
    await expect(page.getByText("Шакшука")).toBeVisible();
});
