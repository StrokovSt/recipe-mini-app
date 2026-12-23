import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await mockApi(page);
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", "off");
    });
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

for (const width of [768, 1020, 1199]) {
    test(`На планшете шириной ${width} карточки профиля стоят колонкой по центру`, async ({ page }) => {
        await page.setViewportSize({ width, height: 940 });
        await page.goto("/profile");
        const card = page.locator("section").filter({ hasText: "Управление аккаунтом" });
        await expect(card).toBeVisible();
        const { x, width: cardWidth } = (await card.boundingBox())!;
        expect(cardWidth).toBeLessThanOrEqual(640);
        expect(Math.abs(x + cardWidth / 2 - width / 2)).toBeLessThan(1);
    });
}

for (const [name, width] of [["телефон", 390], ["планшет", 820], ["компьютер", 1440]] as const) {
    test(`Выйти можно и из меню, ${name}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.route("**/api/auth/sign-out", route => route.fulfill({ json: { success: true } }));
        await page.goto("/sections");
        await page.locator('[data-onboarding="menu"]:visible').click();
        const request = page.waitForRequest("**/api/auth/sign-out");
        await page.getByRole(name === "компьютер" ? "menuitem" : "button", { name: "Выйти" }).click();
        expect((await request).method()).toBe("POST");
        await expect(page).toHaveURL("/");
    });
}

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

    await page.getByRole("button", { name: "Меню" }).click();
    await expect(page.getByRole("button", { name: "Как пользоваться" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);
});
