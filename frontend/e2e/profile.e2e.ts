import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await mockApi(page);
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", "off");
    });
});

test("Сетка профиля меняется на 1920 px, заголовок остаётся на линии разделов", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    const title = page.locator("main h1");
    await page.goto("/sections");
    await expect(title).toBeVisible();
    const left = await title.evaluate(el => el.getBoundingClientRect().left);
    await page.goto("/profile");
    const info = page.getByRole("heading", { name: "Личные данные" });
    const providers = page.getByRole("heading", { name: "Способы входа" });
    await expect(info).toBeVisible();
    await expect(providers).toBeVisible();
    await expect(page.locator("main > div:has(h1)")).toHaveCSS("transform", "none");
    expect(await title.evaluate(el => el.getBoundingClientRect().left)).toBe(left);
    const first = await info.boundingBox();
    const second = await providers.boundingBox();
    expect(first!.y).toBe(second!.y);
    expect(first!.height).toBe(second!.height);
    expect(first!.x + first!.width).toBeLessThan(second!.x);

    await page.setViewportSize({ width: 1919, height: 1080 });
    await expect(info).toHaveCount(0);
    const details = await page.locator("main dl").boundingBox();
    expect(details!.y + details!.height).toBeLessThan((await providers.boundingBox())!.y);
});

for (const width of [320, 390, 768, 1440, 2326]) {
    test(`Действия профиля доступны при ширине ${width}, удаление можно отменить`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        const deletes: string[] = [];
        page.on("request", req => {
            if (req.method() === "DELETE") deletes.push(req.url());
        });
        await page.goto("/profile");
        const card = page.locator("section").filter({ hasText: "Управление аккаунтом" });
        const leave = card.getByRole("button", { name: "Выйти" });
        const remove = card.getByRole("button", { name: "Удалить аккаунт" });
        await expect(remove).toBeVisible();
        await page.waitForSelector("#splash", { state: "hidden" });
        if (width !== 390) {
            await page.locator("main").evaluate(el => { el.scrollTop = el.scrollHeight; });
        }
        await expect(leave).toBeInViewport({ ratio: 1 });
        await expect(remove).toBeInViewport({ ratio: 1 });
        for (const button of [leave, remove]) {
            await expect.poll(() => button.evaluate(el => {
                const { x, bottom, width } = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(x + width / 2, bottom - 5));
            })).toBe(true);
        }
        await expect(leave).toBeEnabled();
        expect(await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
        await remove.click();
        const confirm = page.getByRole("button", { name: "Удалить навсегда" });
        await expect(confirm).toBeVisible();
        await page.getByRole("button", { name: "Отмена" }).click();
        await expect(confirm).toBeHidden();
        expect(deletes).toEqual([]);
    });
}

test("Выход на сайте завершает тестовую сессию и возвращает на главную", async ({ page }) => {
    await page.route("**/api/auth/sign-out", route => route.fulfill({ json: { success: true } }));
    await page.goto("/profile");
    const request = page.waitForRequest("**/api/auth/sign-out");
    await page.getByRole("button", { name: "Выйти" }).click();
    expect((await request).method()).toBe("POST");
    await expect(page).toHaveURL("/");
});

test("В мини-приложении Telegram нет выхода из сессии сайта", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.route("**/api/me", route => route.fulfill({
        json: { id: "u", providers: ["telegram"], recipeCount: 10, language: "ru", animations: false },
    }));
    const data = new URLSearchParams({ user: JSON.stringify({ id: 1, first_name: "Тест" }) });
    await page.goto(`/profile#tgWebAppData=${encodeURIComponent(data.toString())}&tgWebAppVersion=8.0&tgWebAppPlatform=android`);
    await expect(page.getByText("Telegram ID")).toBeVisible();
    await expect(page.getByText("Привязать можно на сайте")).toBeVisible();
    expect(await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Удалить аккаунт" })).toBeVisible();
});
