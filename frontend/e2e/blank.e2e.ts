import { expect, type Locator, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Предпросмотр незаполненного рецепта: на местах обложки и текста заготовки, каждая ведёт к своему полю
const RECIPE = {
    id: "blank", userId: "u", title: "Пирог с вишней", description: null, categoryId: "c2",
    category: { id: "c2", name: "Выпечка", iconName: "Bread", userId: "u", isDefault: false },
    ingredients: [], steps: [], prepTime: null, cookTime: null, servings: 1, calories: null, protein: null, fat: null, carbs: null,
    sourceUrl: "", source: "other", telegraphUrl: null, media: [], tags: [],
    createdAt: "2026-10-20T10:00:00Z", updatedAt: "2026-10-20T10:00:00Z",
};

const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

// На планшете в «Приготовлении» к нему ведёт только стрелка «Следующее · Предпросмотр»
const preview = (page: Page) => page.getByRole("button", { name: /Предпросмотр$/ }).first();

const openPreview = async (page: Page, recipe: object = RECIPE) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.route("**/api/recipes/blank", route => route.fulfill({ json: recipe }));
    await page.goto("/edit/blank");
    await preview(page).click();
    await expect(page.getByRole("heading", { name: "Место для обложки" })).toBeVisible();
};

for (const [name, width, height] of [["Телефон", 360, 740], ["Планшет", 820, 1180], ["Компьютер", 1440, 900], ["Широкий экран", 2549, 1270]] as const) {
    test.describe(name, () => {
        const isDesktop = width >= 1200;
        test.use({ viewport: { width, height }, isMobile: !isDesktop, hasTouch: !isDesktop });

        // С мышью курсор сразу в поле. На телефоне выехала бы клавиатура, там поле просто на виду
        const expectOpened = async (field: Locator) => {
            await expect(field).toBeInViewport({ ratio: 1 });
            if (isDesktop) await expect(field).toBeFocused();
            else await expect(field).not.toBeFocused();
        };

        test("Пустые места предпросмотра ведут к своим полям", async ({ page }) => {
            await openPreview(page);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

            await btn(page, "Добавить продукты").click();
            await expectOpened(page.getByRole("textbox", { name: "Ингредиент" }));

            await preview(page).click();
            if (width >= 1920) await page.getByText("Приготовление", { exact: true }).last().click();
            await btn(page, "Описать шаги").click();
            await expectOpened(page.getByPlaceholder("Опишите шаг"));

            await preview(page).click();
            await btn(page, "Время").click();
            await expectOpened(page.getByRole("textbox", { name: "Подготовка" }));

            // Свёрнутый раздел раскрывается
            await preview(page).click();
            await btn(page, "КБЖУ").click();
            await expect(page.getByRole("button", { name: "КБЖУ на порцию" })).toHaveAttribute("aria-expanded", "true");
            await expectOpened(page.getByRole("textbox", { name: "ккал" }));
        });

        if (isDesktop) {
            test("Пустой предпросмотр помещается на экран без прокрутки", async ({ page }) => {
                await openPreview(page);
                const scrolled = await page.locator("main, main *").evaluateAll(items => items
                    .filter(el => getComputedStyle(el).overflowY === "auto" && el.scrollHeight > el.clientHeight)
                    .map(el => el.className));
                expect(scrolled).toEqual([]);
            });
        }
    });
}

test("Обложку добавляют прямо из предпросмотра, заполненные места исчезают", async ({ page }) => {
    await openPreview(page, {
        ...RECIPE,
        description: "Открытый пирог",
        cookTime: 45,
        ingredients: [{ title: null, items: [{ name: "Мука", amount: 300, unit: "g" }] }],
    });
    await expect(page.locator("strong", { hasText: "300 г" })).toBeVisible();
    await expect(btn(page, "Добавить продукты")).toHaveCount(0);
    await expect(btn(page, "Описание")).toHaveCount(0);
    await expect(btn(page, "Время")).toHaveCount(0);
    await expect(btn(page, "Теги")).toBeVisible();
    await expect(btn(page, "Описать шаги")).toBeVisible();

    await btn(page, "Обложка").click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Обложка" })).toBeVisible();
});
