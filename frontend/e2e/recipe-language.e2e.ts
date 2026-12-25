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
