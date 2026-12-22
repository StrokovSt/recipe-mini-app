import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const btn = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).first();
const overview = (page: Page) => page.locator("nav").getByRole("button", { name: "Приготовление" }).getByText("Описать шаги");
const heading = (page: Page, name: string) => page.locator("main form").getByRole("heading", { name, exact: true });

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
    await page.route(url => url.pathname.startsWith("/api/drafts"), route => {
        const { id } = route.request().postDataJSON() ?? {};
        return route.fulfill({ json: route.request().method() === "GET" ? [] : { id } });
    });
});

const openNew = async (page: Page) => {
    await page.goto("/add");
    await page.getByRole("button", { name: /Создать вручную/ }).click();
    await expect(overview(page)).toBeVisible();
};

test("Системная «Назад» ведёт на экран выше, а не из формы", async ({ page }) => {
    await openNew(page);
    await btn(page, "Основное").click();
    await page.locator('input[name="title"]').fill("Суп");
    await expect(page).toHaveURL(/\/add\/form\?draft=/);

    // Соседние разделы заменяют друг друга: «Назад» не перебирает их по одному
    await btn(page, "Ингредиенты").click();
    await btn(page, "Предпросмотр").click();
    await expect(page.getByRole("heading", { name: "Предпросмотр" })).toBeVisible();

    await page.goBack();
    await expect(heading(page, "Ингредиенты")).toBeVisible();
    await page.goBack();
    await expect(overview(page)).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/add\/form\?draft=/);

    // Выше экранов нет: теперь спрашиваем про уход
    await page.goBack();
    await expect(page.getByText("Выйти из формы?")).toBeVisible();
    await btn(page, "Оставить в черновиках").click();
    await expect(page).toHaveURL(/\/add$/);
});

test("Из предпросмотра «Изменить» открывает раздел, «Назад» из него ведёт к обзору", async ({ page }) => {
    await openNew(page);
    await btn(page, "Основное").click();
    await btn(page, "Предпросмотр").click();
    await page.getByRole("button", { name: "Изменить", exact: true }).last().click();
    await expect(heading(page, "Приготовление")).toBeVisible();
    await page.goBack();
    await expect(overview(page)).toBeVisible();
});

for (const how of ["крестиком", "системной «Назад»"]) {
    test(`Шторка закрывается ${how} и после автосохранения не перезагружает страницу`, async ({ page }) => {
        await openNew(page);
        await page.locator("main form input").first().fill("Суп");
        await expect(page).toHaveURL(/draft=/);
        await btn(page, "Ингредиенты").click();
        await page.evaluate(() => Object.assign(window, { stillHere: true }));

        await btn(page, "Вставить списком").click();
        const sheet = page.getByRole("dialog");
        await expect(sheet.getByText("Каждый ингредиент с новой строки")).toBeVisible();
        if (how === "крестиком") await sheet.getByRole("button", { name: "Закрыть" }).click();
        else await page.goBack();

        await expect(sheet).toHaveCount(0);
        await expect(heading(page, "Ингредиенты")).toBeVisible();
        expect(await page.evaluate(() => "stillHere" in window)).toBe(true);
    });
}

test("После сохранения правок «Назад» не возвращает в форму", async ({ page }) => {
    await page.goto("/");
    await page.locator('main a[href*="/recipe/r1"]').first().click();
    await expect(page).toHaveURL(/\/recipe\/r1/);
    await btn(page, /Ещё|Действия/).click();
    await page.getByRole("menuitem", { name: /Редактировать|Изменить/ }).click();
    await expect(page).toHaveURL(/\/edit\/r1/);
    await btn(page, "Основное").click();
    await page.locator('input[name="title"]').fill("Шакшука с перцем");
    await btn(page, "Сохранить изменения").click();

    await expect(page).toHaveURL(/\/recipe\/r1/);
    await page.goBack();
    await expect(page).toHaveURL(url => url.pathname === "/");
});

test("После создания рецепта «Назад» ведёт туда, откуда пришли, а не в форму", async ({ page }) => {
    await page.route(url => url.pathname === "/api/recipes", route =>
        route.request().method() === "POST" ? route.fulfill({ json: { id: "r2" } }) : route.fallback());
    await openNew(page);
    await btn(page, "Основное").click();
    await page.locator('input[name="title"]').fill("Крем-суп");
    await btn(page, "Добавить в коллекцию").click();

    await expect(page).toHaveURL(/\/recipe\/r2/);
    await page.goBack();
    await expect(page).toHaveURL(/\/add$/);
});

test("После перезагрузки открыт тот же раздел", async ({ page }) => {
    await openNew(page);
    await btn(page, "Приготовление").click();
    await page.reload();
    await expect(heading(page, "Приготовление")).toBeVisible();
    await page.goBack();
    await expect(overview(page)).toBeVisible();
});
