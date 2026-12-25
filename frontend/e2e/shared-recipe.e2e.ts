import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

const PAGE_URL = "https://telegra.ph/Tom-yam-12-25";
const LINK = `/add/import?url=${encodeURIComponent(PAGE_URL)}`;

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
});

for (const width of [390, 820, 1440]) {
    test(`«Сохранить себе» на Telegraph открывает готовый черновик: ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        let copied: unknown;
        await page.route("**/api/drafts/copy", route => {
            copied = route.request().postDataJSON();
            return route.fulfill({ json: { draftId: "d1", title: "Том ям" } });
        });
        await page.route("**/api/drafts/d1", route => route.fulfill({
            json: {
                id: "d1", title: "Том ям", origin: "manual", source: "other", importKind: "url",
                createdAt: "2026-12-25T08:00:00Z", updatedAt: "2026-12-25T08:00:00Z",
                data: {
                    sourceUrl: "",
                    values: {
                        title: "Том ям", description: null, categoryId: "c1", tagIds: [], cover: null, video: null,
                        ingredients: [{ title: null, items: [{ name: "Креветки", amount: 300, unit: "g" }] }],
                        steps: [{ text: "Сварить бульон.", images: [] }],
                        prepTime: null, cookTime: 30, servings: 2, calories: null, protein: null, fat: null, carbs: null,
                    },
                },
            },
        }));
        await page.goto(LINK);
        await expect(page).toHaveURL(/\/add\/draft\/d1$/);
        await expect(page.locator("main")).toContainText("Креветки");
        expect(copied).toEqual({ url: PAGE_URL });

        // Своей истории нет: стрелка ведёт на главную, а не в никуда. На компьютере её нет, там меню сбоку
        if (width < 1440) {
            await page.getByRole("button", { name: "Назад" }).click();
            await expect(page).toHaveURL(/\/$/);
        }
    });
}

for (const url of [PAGE_URL, "https://food.test/soup"]) {
    test(`Рецепт по ссылке уже сохранён: открывается он, ${url}`, async ({ page }) => {
        await page.route("**/api/drafts/copy", route => route.fulfill({ json: { recipeId: "r0", title: "Борщ" } }));
        await page.goto(`/add/import?url=${encodeURIComponent(url)}`);
        await expect(page).toHaveURL(/\/recipe\/r0$/);
        await page.getByRole("button", { name: "Назад" }).click();
        await expect(page).toHaveURL(/\/$/);
    });
}

test("Ссылку вставили в поле, а рецепт уже сохранён: открывается он, без распознавания", async ({ page }) => {
    let isRecognized = false;
    await page.route("**/api/drafts/copy", route => route.fulfill({ json: { recipeId: "r0", title: "Борщ" } }));
    await page.route("**/api/imports", route => {
        isRecognized ||= route.request().method() === "POST";
        return route.fallback();
    });
    await page.goto("/add");
    await page.getByLabel("Вставьте ссылку или текст рецепта").fill("https://food.test/soup");
    await page.getByRole("button", { name: "Распознать рецепт" }).click();
    await expect(page).toHaveURL(/\/recipe\/r0$/);
    expect(isRecognized).toBe(false);
});

test("Старая кнопка бота на черновик: «Назад» работает после любого перенаправления", async ({ page }) => {
    // Черновика нет, рецепт есть
    await page.route("**/api/drafts/r0", route => route.fulfill({ status: 404, json: { error: "Черновик не найден" } }));
    await page.goto("/add/draft/r0");
    await expect(page).toHaveURL(/\/recipe\/r0$/);
    await page.getByRole("button", { name: "Назад" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Нет ни черновика, ни рецепта: страница добавления
    await page.route("**/api/drafts/gone", route => route.fulfill({ status: 404, json: { error: "Черновик не найден" } }));
    await page.setViewportSize({ width: 820, height: 1100 });
    await page.goto("/add/draft/gone");
    await expect(page).toHaveURL(/\/add$/);
    await page.getByRole("button", { name: "Назад" }).click();
    await expect(page).toHaveURL(/\/$/);
});

test("Рецепта больше нет или ссылка на другой сайт: обычное добавление с подставленной ссылкой", async ({ page }) => {
    await page.route("**/api/drafts/copy", route => route.fulfill({ status: 404, json: { error: "Рецепт не найден" } }));
    for (const url of [PAGE_URL, "https://food.test/soup"]) {
        await page.goto(`/add/import?url=${encodeURIComponent(url)}`);
        await expect(page).toHaveURL(/\/add\?url=/);
        await expect(page.getByRole("textbox", { name: "Вставьте ссылку" })).toHaveValue(url);
    }
});

test("Сервер не ответил: можно повторить", async ({ page }) => {
    let fails = true;
    await page.route("**/api/drafts/copy", route => fails
        ? route.fulfill({ status: 500, json: { error: "Ошибка" } })
        : route.fulfill({ json: { recipeId: "r0", title: "Борщ" } }));
    await page.goto(LINK);
    const retry = page.getByRole("button", { name: /Повторить|Попробовать/ });
    await expect(retry).toBeVisible();
    fails = false;
    await retry.click();
    await expect(page).toHaveURL(/\/recipe\/r0$/);
});
