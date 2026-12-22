import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", "off");
        localStorage.setItem("TanstackQueryDevtools.open", "false");
    });
    await mockApi(page);
});

test("Телефон сохраняет доступ к фильтрам при прокрутке и возврате из рецепта", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("#root > header");
    const filters = header.getByRole("button", { name: "Открыть фильтры" });
    const count = header.getByText("10 рецептов");
    const main = page.locator("main");
    await expect(count).toBeVisible();
    await main.evaluate(node => { node.scrollTop = 200; });
    await expect(count).toBeHidden();
    await filters.click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Применить" })).toBeVisible();
    await page.keyboard.press("Escape");

    await main.locator("a[data-brush]").nth(2).click();
    await expect(page).toHaveURL(/\/recipe\//);
    await page.goBack();
    await expect(filters).toBeVisible();
    await main.evaluate(node => { node.scrollTop = 0; });
    await expect(count).toBeVisible();
    await expect(filters).toBeHidden();
    await page.locator('[data-onboarding="search"] input').fill("Борщ");
    await expect(header.getByText("1 рецепт", { exact: true })).toBeVisible();
});

for (const viewport of [{ width: 942, height: 865 }, { width: 768, height: 1024 }]) {
    test(`Планшет ${viewport.width} сохраняет высоту шапки при переходах`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto("/");
        const header = page.locator("#root > header");
        const content = page.locator("main > div").first();
        const top = () => content.evaluate(node => node.getBoundingClientRect().top);
        await expect(header.locator('[data-onboarding="search"] input')).toBeVisible();
        const firstCard = page.locator("a[data-brush]").first();
        await expect(firstCard).toBeVisible();
        const start = await firstCard.evaluate(node => node.getBoundingClientRect().top);
        await page.locator('[data-onboarding="sections"]').click();
        await header.getByRole("radio", { name: "Теги" }).click();
        await expect(header.getByRole("radio", { name: "Теги" })).toBeChecked();
        await expect.poll(top).toBe(start);
        await page.locator('[data-onboarding="menu"]').click();
        await page.locator('a[href="/settings"]').click();
        await expect(header.getByRole("heading", { name: "Настройки" })).toBeVisible();
        await expect.poll(top).toBe(start);
    });
}
