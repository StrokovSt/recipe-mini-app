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
            return route.fulfill({ json: { draftId: "d1" } });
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
    });
}

test("Копия уже сохранена: открывается рецепт", async ({ page }) => {
    await page.route("**/api/drafts/copy", route => route.fulfill({ json: { recipeId: "r0" } }));
    await page.goto(LINK);
    await expect(page).toHaveURL(/\/recipe\/r0$/);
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
        : route.fulfill({ json: { recipeId: "r0" } }));
    await page.goto(LINK);
    const retry = page.getByRole("button", { name: /Повторить|Попробовать/ });
    await expect(retry).toBeVisible();
    fails = false;
    await retry.click();
    await expect(page).toHaveURL(/\/recipe\/r0$/);
});
