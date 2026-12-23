import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const PAGE_URL = "https://telegra.ph/Borshch-12-23";

// Меню «Поделиться» в тесте не открыть: запоминаем, чем поделились
const shared = (page: Page) => page.evaluate(() => (window as unknown as { shared: string[] }).shared);

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        const urls: string[] = [];
        Object.assign(window, { shared: urls });
        Object.defineProperty(navigator, "share", { value: async ({ url }: { url: string }) => { urls.push(url); } });
    });
    await mockApi(page);
});

for (const [name, width] of [["компьютер", 1440], ["телефон", 390]] as const) {
    test(`Поделиться, ${name}: рецепт остаётся на экране, пока готовится ссылка`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        let requests = 0;
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        await page.route("**/api/recipes/r0/share", async route => {
            requests += 1;
            await pending;
            await route.fulfill({ json: { telegraphUrl: PAGE_URL } });
        });
        await page.goto("/recipe/r0");
        const title = page.locator("main h1");
        await expect(title).toBeVisible();

        const isPhone = name === "телефон";
        const button = page.getByRole("button", { name: isPhone ? "Действия с рецептом" : "Поделиться" });
        const share = async () => {
            await button.click();
            if (isPhone) await page.getByRole("menuitem", { name: "Поделиться" }).click();
        };
        await share();
        await expect(button).toHaveAttribute("aria-busy", "true");
        await share();
        // Дольше, чем котик ждёт перед появлением
        await page.waitForTimeout(700);
        await expect(page.locator("[data-cat]")).toHaveCount(0);
        await expect(title).toBeVisible();
        expect(requests).toBe(1);

        release();
        await expect(button).toHaveAttribute("aria-busy", "false");
        expect(await shared(page)).toEqual([PAGE_URL]);

        // Ссылка уже есть: второй раз сервер не нужен
        await share();
        await expect.poll(() => shared(page)).toEqual([PAGE_URL, PAGE_URL]);
        expect(requests).toBe(1);
    });
}

test("Поделиться не вышло: уведомление, рецепт на месте", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route("**/api/recipes/r0/share", route => route.fulfill({ status: 500, json: { error: "Внутренняя ошибка сервера" } }));
    await page.goto("/recipe/r0");
    await page.getByRole("button", { name: "Поделиться" }).click();
    await expect(page.getByText("Что-то пошло не так")).toBeVisible();
    await expect(page.locator("main h1")).toBeVisible();
    expect(await shared(page)).toEqual([]);
});
