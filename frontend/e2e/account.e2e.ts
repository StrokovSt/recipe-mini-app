import { expect, type Locator, test } from "@playwright/test";

import { mockApi } from "./api";

// Компьютер: профиль и настройки на одной странице по двум адресам
test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
});

for (const [width, height] of [[1440, 900], [1920, 1080], [2560, 1300]]) {
    test(`Профиль и настройки помещаются на экран без прокрутки: ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        const title = page.locator("header h1");
        const getLeft = (locator: Locator) => locator.evaluate(el => el.getBoundingClientRect().left);
        // Название стоит в шапке по той же линии, что и на странице с поиском
        const withSearch = page.locator("main h1");
        await page.goto("/sections");
        await expect(withSearch).toBeVisible();
        const start = await getLeft(withSearch);
        for (const url of ["/profile", "/settings"]) {
            await page.goto(url);
            await expect(page).toHaveTitle("Профиль и настройки · Kokoro");
            await expect(title).toHaveText("Профиль и настройки");
            expect(await getLeft(title)).toBe(start);
            await expect(page.getByRole("button", { name: "Удалить аккаунт" })).toBeVisible();
            await page.waitForSelector("#splash", { state: "hidden" });
            expect(await page.locator("main").evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);

            // Колонки заканчиваются на одной линии
            const bottoms = await Promise.all([
                page.locator("main section", { hasText: "Управление аккаунтом" }),
                page.locator("main label", { hasText: "Анимации интерфейса" }),
                page.locator("main section", { hasText: "Українська" }),
            ].map(async card => {
                const box = (await card.boundingBox())!;
                return Math.round(box.y + box.height);
            }));
            expect(new Set(bottoms).size).toBe(1);
        }
    });
}

test("В меню компьютера один пункт на профиль и настройки", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.locator('[data-onboarding="menu"]').click();
    await expect(page.getByRole("menuitem", { name: "Мой профиль" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Настройки", exact: true })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Профиль и настройки" }).click();
    await expect(page).toHaveURL("/profile");
    await expect(page.locator("header h1")).toHaveText("Профиль и настройки");
});

test("Окно сузили до планшета: у каждого адреса своя страница", async ({ page }) => {
    for (const [url, title] of [["/profile", "Мой профиль"], ["/settings", "Настройки"]]) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(url);
        await expect(page.getByRole("heading", { name: "Профиль и настройки" })).toBeVisible();
        await page.setViewportSize({ width: 1199, height: 900 });
        await expect(page.getByRole("heading", { name: title })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Профиль и настройки" })).toHaveCount(0);
    }
});

test("Язык выбирается прямо в списке, побеждает последнее нажатие", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const saved: unknown[] = [];
    page.on("request", request => { if (request.method() === "PATCH") saved.push(request.postDataJSON()); });

    // Немецкий словарь грузится дольше, чем человек передумает
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/locales/de/**", async route => {
        await held;
        await route.continue();
    });

    await page.goto("/settings");
    await page.waitForSelector("#splash", { state: "hidden" });
    await page.getByRole("radio", { name: "Русский" }).click();
    await page.getByRole("radio", { name: "Deutsch" }).click();
    await page.getByRole("radio", { name: "Français" }).click();
    await expect(page.locator("header h1")).toHaveText("Profil et réglages");
    const german = page.waitForResponse("**/locales/de/menu.json*");
    release();
    await german;
    await page.waitForLoadState("networkidle");
    await expect(page.locator("header h1")).toHaveText("Profil et réglages");
    await expect(page.getByRole("radio", { name: "Français" })).toBeChecked();

    // Уже выбранный русский в начале ничего не сохранил
    expect(saved).toEqual([{ language: "de" }, { language: "fr" }]);
});

for (const width of [1200, 1440, 1920]) {
    test(`Карточка управления аккаунтом не прыгает при смене языка: ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1080 });
        await page.goto("/settings");
        await page.waitForSelector("#splash", { state: "hidden" });
        const card = page.locator("main section:has(ul) + section");
        const start = await card.boundingBox();
        for (const [name, title] of [["Français", "Gestion du compte"], ["Português", "Gerir conta"], ["한국어", "계정 관리"]]) {
            await page.getByRole("radio", { name }).click();
            await expect(card.getByRole("heading")).toHaveText(title);
            expect(await card.boundingBox(), name).toEqual(start);
            // Заголовок над кнопками, текст не вылезает за их края
            const heading = (await card.getByRole("heading").boundingBox())!;
            for (const button of await card.getByRole("button").all()) {
                expect((await button.boundingBox())!.y).toBeGreaterThan(heading.y + heading.height);
                expect(await button.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
            }
        }
    });
}

test("В Телеграме на широком экране ID стоит в карточке профиля", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route("**/api/me", route => route.fulfill({
        json: { id: "u", providers: ["telegram"], recipeCount: 10, language: "ru", animations: false },
    }));
    const data = new URLSearchParams({ user: JSON.stringify({ id: 583274910, first_name: "Тест", username: "test" }) });
    await page.goto(`/profile#tgWebAppData=${encodeURIComponent(data.toString())}&tgWebAppVersion=8.0&tgWebAppPlatform=tdesktop`);
    await expect(page.getByText("Telegram ID: 583 274 910")).toBeVisible();
    await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);
});
