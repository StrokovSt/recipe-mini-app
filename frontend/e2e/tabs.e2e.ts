import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const steps = Array.from({ length: 14 }, (_, index) => ({
    text: `Шаг номер ${index + 1}. Нарежьте овощи кубиками, обжарьте на среднем огне до золотистого цвета и отложите в сторону.`,
    images: [],
}));

const openSteps = async (page: Page, animations = false) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations });
    await page.route("**/api/recipes/r0", async route => {
        await route.fulfill({ json: {
            id: "r0", title: "Рагу", category: { id: "c1", name: "Горячее" }, media: [], tags: [], servings: 2,
            ingredients: [{ title: null, items: Array.from({ length: 30 }, (_, index) => ({ name: `Овощ ${index + 1}`, amount: 1, unit: "pcs" })) }],
            steps, calories: null, protein: null, fat: null, carbs: null,
        } });
    });
    await page.goto("/recipe/r0");
    await page.waitForSelector("#splash", { state: "hidden" });
    await page.locator("main").getByRole("radio", { name: "Приготовление" }).click();
    await expect(page.getByText("Шаг номер 1.")).toBeInViewport();
};
const tab = (page: Page, name: string) => page.locator("main").getByRole("radio", { name });
const step = (page: Page, number: number) => page.getByText(`Шаг номер ${number}.`);

for (const animations of [false, true]) {
    test(`Телефон: заглянул в ингредиенты и вернулся к тому же шагу${animations ? ", с анимациями" : ""}`, async ({ page }) => {
        await openSteps(page, animations);
        await step(page, 7).evaluate(node => node.scrollIntoView({ block: "center" }));
        // Остановился и читает
        await page.waitForTimeout(600);
        await tab(page, "Ингредиенты").scrollIntoViewIfNeeded();
        await tab(page, "Ингредиенты").click();
        await expect(page.getByText("Овощ 1", { exact: true })).toBeInViewport();
        await tab(page, "Приготовление").click();
        await expect(step(page, 7)).toBeInViewport({ ratio: 1 });
    });
}

test("Телефон: дочитал до конца и вернулся наверх, вкладка открывается с начала", async ({ page }) => {
    await openSteps(page);
    await page.locator("main").evaluate(node => node.scrollTo(0, node.scrollHeight));
    await page.waitForTimeout(600);
    await tab(page, "Ингредиенты").scrollIntoViewIfNeeded();
    await tab(page, "Ингредиенты").click();
    await tab(page, "Приготовление").click();
    await expect(step(page, 1)).toBeInViewport();
});

for (const width of [1440, 1920]) {
    test(`Компьютер ${width}: у каждой вкладки своя прокрутка`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        await openSteps(page);
        await step(page, 9).evaluate(node => node.scrollIntoView({ block: "center" }));
        await tab(page, "Ингредиенты").click();
        await expect(page.getByText("Овощ 1", { exact: true })).toBeInViewport();
        await tab(page, "Приготовление").click();
        await expect(step(page, 9)).toBeInViewport({ ratio: 1 });
    });
}

test("Вкладки переключаются стрелками, Tab приводит к выбранной", async ({ page }) => {
    await openSteps(page);
    await tab(page, "Приготовление").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Ингредиенты")).toBeChecked();
    await expect(tab(page, "Ингредиенты")).toBeFocused();
    // По кругу
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Приготовление")).toBeChecked();
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Ингредиенты")).toBeChecked();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(tab(page, "Ингредиенты")).toBeFocused();
});
