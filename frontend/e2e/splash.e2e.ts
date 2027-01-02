import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

async function prepare(page: Page, animations = true) {
    await mockApi(page, { animations });
    await page.addInitScript((enabled) => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", enabled ? "on" : "off");
    }, animations);
}

test.describe("Запуск на компьютере", () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

    test("При быстром запуске индикатор не появляется даже после порога показа", async ({ page }) => {
        await prepare(page);
        await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
        await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
        await page.goto("/sections");
        await expect(page.locator("#desktop-library")).toBeAttached();
        await page.clock.runFor(600);
        await expect(page.locator("#desktop-start")).toHaveAttribute("hidden", "");
    });

    test("До ответа на запрос профиля виден индикатор, меню и печать скрыты", async ({ page }) => {
        await prepare(page);
        let release!: () => void;
        const pending = new Promise<void>((resolve) => { release = resolve; });
        await page.route("**/api/me", async (route) => {
            await pending;
            await route.fallback();
        });
        await page.goto("/sections", { waitUntil: "domcontentloaded" });
        await expect(page.locator("#desktop-start")).toBeVisible();
        await expect(page.locator("#splash")).toBeHidden();
        await expect(page.locator("#desktop-library")).toHaveCount(0);
        release();
        await expect(page.locator("#desktop-library")).toBeVisible();
        await expect(page.locator("#desktop-start")).toBeHidden();
    });

    test("Профиль запрашивается до готовности словарей, при 401 сразу открывается вход", async ({ page }) => {
        await prepare(page);
        let requests = 0;
        const profile = page.waitForResponse("**/api/me");
        await page.route("**/api/me", async (route) => {
            requests++;
            await route.fulfill({ status: 401, json: {} });
        });
        await page.route("**/locales/ru/common.json*", async (route) => {
            await profile;
            await route.continue();
        });
        await page.goto("/sections");
        await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
        await expect(page.locator("#desktop-start")).toBeHidden();
        await expect(page.locator("#desktop-library")).toHaveCount(0);
        expect(requests).toBe(1);
    });
});

test("На главной гость не загружает коллекцию и форму импорта", async ({ page }) => {
    await prepare(page, false);
    const requests: string[] = [];
    page.on("request", request => {
        const { pathname } = new URL(request.url());
        if (/^\/api\/|\/HomePage\/|\/QuickImport[.-]|\/schema[.-]/.test(pathname)) requests.push(pathname);
    });
    await page.route("**/api/me", route => route.fulfill({ status: 401, json: {} }));
    await page.goto("/");
    await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
    await expect(page.locator("#splash")).toHaveCount(0);
    // Второй запрос — включён ли вход через Telegram: нужен кнопкам на экране входа
    expect(requests.sort()).toEqual(["/api/me", "/api/providers"]);
});

test("Главная запрашивает данные один раз и не ждёт вторую обложку", async ({ page }) => {
    await prepare(page, false);
    const requests: string[] = [];
    page.on("request", request => {
        const { pathname } = new URL(request.url());
        if (/^\/api\/(me|recipes|categories|tags)$|\/QuickImport[.-]/.test(pathname)) requests.push(pathname);
    });
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/img/1.svg", async route => {
        await pending;
        await route.fallback();
    });
    const secondCover = page.waitForRequest("**/api/img/1.svg");
    try {
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await secondCover;
        await expect(page.locator("#splash")).toHaveCount(0);
        await expect(page.getByText("Шакшука")).toBeVisible();
        expect(requests.sort()).toEqual(["/api/categories", "/api/me", "/api/recipes", "/api/tags"]);
    } finally {
        release();
    }
});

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

test("Рецепт по ссылке: котик под заставкой не появляется и не качается", async ({ page }) => {
    await prepare(page);
    const cats: string[] = [];
    page.on("request", (request) => {
        if (request.resourceType() === "image" && request.url().includes("/images/cat/")) cats.push(request.url());
    });
    // Рецепт приходит позже кода страницы, но раньше, чем уходит заставка
    await page.route("**/api/recipes/r0", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.fallback();
    });

    await page.goto("/recipe/r0");
    await page.locator("#splash").waitFor({ state: "detached" });
    await expect(page.getByRole("heading", { name: "Борщ с говядиной и пампушками" })).toBeVisible();
    expect(cats).toHaveLength(0);
});

for (const [name, width, height] of [["телефоне", 390, 844], ["компьютере", 1440, 900]] as const) {
    test(`Экран входа на ${name} появляется уже со своими шрифтами`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await prepare(page, false);
        await page.route("**/api/me", route => route.fulfill({ status: 401, json: {} }));
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        await page.route("**/*.woff2*", async route => {
            await pending;
            await route.continue();
        });
        const font = page.waitForRequest("**/*.woff2*");
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await font;
        const google = page.getByRole("button", { name: /Google/ });
        // Всё остальное за это время готово: без ожидания шрифтов вход уже был бы на странице
        await page.waitForTimeout(1500);
        await expect(google).toHaveCount(0);

        // С этого момента считаем шрифты, которые понадобились уже после показа
        const late: string[] = [];
        release();
        await expect(google).toBeVisible();
        page.on("request", request => { if (request.url().includes(".woff2")) late.push(request.url()); });
        await page.evaluate(() => document.fonts.ready);
        expect(late).toEqual([]);
        expect(await google.evaluate(el => document.fonts.check(`16px ${getComputedStyle(el).fontFamily}`, el.textContent))).toBe(true);
    });
}
