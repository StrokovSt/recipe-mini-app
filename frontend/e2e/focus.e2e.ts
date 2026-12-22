import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const screens = [
    { name: "телефон", width: 390, height: 844 },
    { name: "планшет стоя", width: 820, height: 1180 },
    { name: "компьютер", width: 1440, height: 900 },
];
const card = (page: Page) => page.locator("main a[href^='/recipe/r3']");
const main = (page: Page) => page.locator("main");

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations: true });
});

for (const { name, width, height } of screens) {
    test.describe(name, () => {
        test.use({ viewport: { width, height }, isMobile: false, hasTouch: false });

        test("Фокус переходит в рецепт и возвращается на карточку, вкладка названа по странице", async ({ page }) => {
            await page.goto("/");
            const title = await card(page).getByRole("heading").textContent();
            await expect(page).toHaveTitle("Кулинарная книга · Kokoro");
            // Первую страницу фокус не трогает: Tab начинается с шапки
            await expect(main(page)).not.toBeFocused();

            await card(page).focus();
            await page.keyboard.press("Enter");
            await expect(page).toHaveTitle(`${title} · Kokoro`);
            await expect(main(page)).toBeFocused();
            await expect(main(page)).toHaveAccessibleName(title!);

            await page.goBack();
            await expect(card(page)).toBeFocused();
            await expect(page).toHaveTitle("Кулинарная книга · Kokoro");

            // Мышью: фокус там же, но без рамки
            await card(page).click();
            await expect(main(page)).toBeFocused();
            await page.goBack();
            await expect(card(page)).toBeFocused();
            expect(await card(page).evaluate(link => link.matches(":focus-visible"))).toBe(false);
        });

        test("Снятый фильтр отдаёт фокус соседнему, последний — кнопке фильтров", async ({ page }) => {
            await page.goto("/?category=c1&tag=t1&tag=t2");
            const chips = page.getByRole("button", { name: /^Убрать фильтр/ });
            await expect(chips).toHaveCount(3);
            // Середина: дальше тот, что справа. Край: тот, что слева
            const names = await chips.evaluateAll(items => items.map(item => item.getAttribute("aria-label")!));
            await chips.nth(1).focus();
            await page.keyboard.press("Enter");
            await expect(page.getByRole("button", { name: names[2] })).toBeFocused();
            await page.keyboard.press("Enter");
            await expect(page.getByRole("button", { name: names[0] })).toBeFocused();
            await page.keyboard.press("Enter");
            await expect(chips).toHaveCount(0);
            await expect(page.getByRole("button", { name: "Открыть фильтры" })).toBeFocused();
        });
    });
}
