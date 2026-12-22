import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
});

for (const stepsOnly of [true, false]) {
    const title = stepsOnly ? "Приготовление" : "Ингредиенты";
    test(`Если заполнен только блок «${title}», он виден сразу`, async ({ page }) => {
        await page.route("**/api/recipes/r0", route => route.fulfill({ json: {
            id: "r0", title: "Рис", category: { id: "c1", name: "Гарниры" },
            ingredients: stepsOnly ? [] : [{ title: null, items: [{ name: "Вода", amount: 500, unit: "ml" }] }],
            steps: stepsOnly ? [{ text: "Промойте рис", images: [] }] : [],
            servings: 2, tags: [], media: [], calories: null, protein: null, fat: null, carbs: null,
        } }));
        await page.goto("/recipe/r0");
        await expect(page.getByRole("heading", { name: title })).toBeVisible();
        await expect(page.getByText(stepsOnly ? "Промойте рис" : "Вода")).toBeVisible();
        await expect(page.locator("main").getByRole("radio")).toHaveCount(0);
    });
}

test("Не ссылка и не рецепт получает подсказку на языке приложения", async ({ page }) => {
    await page.goto("/add/import");
    const input = page.getByLabel("Вставьте ссылку или текст рецепта");
    await input.fill("Суп с грибами");
    await page.getByRole("button", { name: "Распознать рецепт" }).click();
    await expect(page.getByText(/Нужна ссылка или рецепт целиком/)).toBeVisible();
    await expect(input).toHaveValue("Суп с грибами");
});
