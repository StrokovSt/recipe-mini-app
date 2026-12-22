import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
});

test("Каждая страница называет свою вкладку", async ({ page }) => {
    const titles = {
        "/": "Кулинарная книга",
        "/?category=c1": "Поиск по книге",
        "/sections": "Разделы",
        "/add": "Новый рецепт",
        "/add/form": "Новый рецепт",
        "/add/drafts": "Черновики",
        "/edit/r0": "Редактирование",
        "/profile": "Мой профиль",
        "/settings": "Настройки",
        "/about": "О приложении",
        "/no-such-page": "Страница не найдена",
    };
    for (const [path, title] of Object.entries(titles)) {
        await page.goto(path);
        await expect(page).toHaveTitle(`${title} · Kokoro`);
    }
});
