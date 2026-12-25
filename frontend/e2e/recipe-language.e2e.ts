import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const ME = { id: "u", providers: ["google"], plan: "FREE", recipeLimit: 50, recipeCount: 10, aiEnabled: true, language: "ru", theme: null, animations: false };

// Сервер помнит выбранное
const open = async (page: Page, path: string, width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    const saved: object[] = [];
    let me: object = { ...ME, recipeLanguage: null };
    await page.route("**/api/me", route => {
        if (route.request().method() === "PATCH") {
            saved.push(route.request().postDataJSON());
            me = { ...me, ...route.request().postDataJSON() };
        }
        return route.fulfill({ json: me });
    });
    await page.goto(path);
    await page.waitForSelector("#splash", { state: "hidden" });
    return saved;
};

for (const width of [390, 820]) {
    test(`Язык рецептов выбирается в своей карточке: ${width}`, async ({ page }) => {
        const saved = await open(page, "/settings", width);
        const card = page.locator("main section").filter({ has: page.getByRole("heading", { name: "Язык рецептов" }) });

        await card.getByRole("button", { name: "Как в интерфейсе" }).click();
        const sheet = page.getByRole("dialog");
        await expect(sheet.getByRole("radio", { name: "Как в интерфейсе" })).toBeChecked();
        await sheet.getByRole("radio", { name: "English" }).click();
        await expect(sheet).toHaveCount(0);
        await expect(card.getByRole("button")).toContainText("English");

        await card.getByRole("button").click();
        await sheet.getByRole("radio", { name: "Как в интерфейсе" }).click();
        await expect(card.getByRole("button")).toContainText("Как в интерфейсе");
        // Интерфейс остался русским
        expect(saved).toEqual([{ recipeLanguage: "en" }, { recipeLanguage: null }]);
        await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    });
}

test("На компьютере язык рецептов на второй вкладке, разделы после выбора обновляются", async ({ page }) => {
    const saved = await open(page, "/settings", 1440);
    await page.getByRole("radio", { name: "Рецепты", exact: true }).click();
    const languages = page.getByRole("radiogroup", { name: "Язык рецептов" });
    await expect(languages.getByRole("radio", { name: "Как в интерфейсе" })).toBeChecked();

    const refreshed = page.waitForRequest("**/api/categories");
    await languages.getByRole("radio", { name: "Deutsch" }).click();
    await refreshed;
    await expect(languages.getByRole("radio", { name: "Deutsch" })).toBeChecked();
    expect(saved).toEqual([{ recipeLanguage: "de" }]);

    await page.getByRole("radio", { name: "Интерфейс", exact: true }).click();
    await expect(page.getByRole("radiogroup", { name: "Язык", exact: true }).getByRole("radio", { name: "Русский" })).toBeChecked();
});

test("Первые запросы уже знают язык приложения", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("language", "ko"));
    const first = page.waitForRequest("**/api/categories");
    await open(page, "/", 390);
    expect((await first).headers()["accept-language"]).toBe("ko");
});

for (const width of [390, 820, 1440]) {
    test(`Количество, которое оценил ИИ, отмечено «~» с пояснением: ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
        await mockApi(page);
        let approx = true;
        await page.route(/\/api\/recipes(\/r0)?$/, async route => {
            const recipe = {
                id: "r0", userId: "u", title: "Борщ", description: null, categoryId: "c0", category: { id: "c0", name: "Супы", iconName: "Soups" },
                ingredients: [{ title: "", items: [
                    { name: "Свёкла", amount: 200, unit: "g", approx }, { name: "Капуста", amount: 300, unit: "g" },
                    { name: "Соль", amount: null, unit: "to_taste", approx },
                ] }],
                steps: [{ text: "Сварить", images: [] }], prepTime: 20, cookTime: 40, servings: 4, calories: null, protein: null, fat: null, carbs: null,
                sourceUrl: null, source: "ai", telegraphUrl: null, media: [], tags: [],
                createdAt: "2026-10-20T10:00:00Z", updatedAt: "2026-10-20T10:00:00Z",
            };
            await route.fulfill({ json: route.request().url().endsWith("r0") ? recipe : [recipe] });
        });
        await page.goto("/recipe/r0");
        await page.waitForSelector("#splash", { state: "hidden" });

        const note = page.getByText("~ количество прикинул ИИ: в источнике его не было");
        await expect(page.getByText(/^~200/)).toBeVisible();
        await expect(page.getByText(/^300/)).toBeVisible();
        await expect(page.getByText(/^~.*вкусу/)).toHaveCount(0);
        await expect(note).toBeVisible();

        approx = false;
        await page.reload();
        await expect(page.getByText(/^200/)).toBeVisible();
        await expect(note).toHaveCount(0);
    });
}

test("Человек поправил количество: «~» пропадает и не сохраняется", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    const values = { title: "Борщ", ingredients: [{ title: "", items: [
        { name: "Свёкла", amount: 200, unit: "g", approx: true }, { name: "Лук", amount: 1, unit: "pcs", approx: true },
    ] }] };
    const saved: string[] = [];
    await page.route("**/api/drafts/d1", route => {
        if (route.request().method() === "PATCH") saved.push(route.request().postData() ?? "");
        return route.fulfill({ json: { id: "d1", title: "Борщ", origin: "ai", source: "ai", createdAt: "2026-10-25T10:00:00Z", updatedAt: "2026-10-25T10:00:00Z", data: { values } } });
    });
    await page.goto("/add/form?draft=d1");
    await page.waitForSelector("#splash", { state: "hidden" });
    await page.getByRole("button", { name: /^Ингредиенты/ }).first().click();

    const beet = page.getByRole("button", { name: "Изменить Свёкла" });
    await expect(beet).toContainText("~200 г");
    await beet.click();
    await page.getByLabel("Кол.").first().fill("250");
    await page.getByLabel("Кол.").first().press("Enter");
    await expect(beet).toContainText("250 г");
    await expect(beet).not.toContainText("~");
    await expect(page.getByRole("button", { name: "Изменить Лук" })).toContainText("~1");
    await expect.poll(() => saved.at(-1) ?? "").toContain('"amount":250,"unit":"g","approx":false');
});
