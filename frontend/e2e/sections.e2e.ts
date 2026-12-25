import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
});

test("Категории на телефоне сгруппированы, меню не открывает подборку", async ({ page }) => {
    await page.goto("/sections");
    await expect(page.getByRole("radio", { name: /Категории\s*6/ })).toBeChecked();
    const tabsTop = await page.getByRole("radiogroup").evaluate(el => el.getBoundingClientRect().top);
    const headerBottom = await page.locator("header").first().evaluate(el => el.getBoundingClientRect().bottom);
    expect(tabsTop - headerBottom).toBeGreaterThanOrEqual(12);
    const rows = page.locator("main article");
    await expect(rows).toHaveCount(6);
    const tops = await rows.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(tops.length);
    await page.getByRole("button", { name: "Без рецептов" }).click();
    await expect(page.getByRole("link", { name: "Десерты" })).toBeHidden();
    await page.getByRole("button", { name: "Новая категория" }).click();
    await expect(page.getByRole("dialog").getByRole("textbox")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Действия с категорией «Супы»/ }).click();
    await expect(page.getByRole("menuitem", { name: "Изменить" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Супы" }).click();
    await expect(page).toHaveURL(/\?category=c1$/);
});

for (const width of [390, 768, 1440]) {
    test(`Иллюстрации, меню карточек и группы тегов при ширине ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.route("**/api/tags", route => route.fulfill({ json: [
            { id: "t1", name: "Быстро", recipeCount: 2 },
            { id: "t2", name: "На ужин", recipeCount: 0 },
        ] }));
        await page.goto("/sections");
        const headings = page.locator("main section > h2");
        const groups = [/^Добавление$/, /^С рецептами/, /^Без рецептов/];
        await expect(headings).toHaveText(groups);
        const icons = page.locator("main article a img");
        await expect(icons).toHaveCount(6);
        await expect.poll(() => icons.evaluateAll(images => images.every(el =>
            el instanceof HTMLImageElement && el.naturalWidth > 0 && el.width >= 36 && el.height >= 36
        ))).toBe(true);
        await expect(page.getByRole("button", { name: "Оформление" })).toHaveCount(0);
        const menu = page.getByRole("button", { name: /Действия с категорией «Супы»/ });
        expect(await menu.evaluate(button =>
            button.closest("article")!.getBoundingClientRect().right - button.getBoundingClientRect().right
        )).toBeGreaterThanOrEqual(10);
        await menu.click();
        await expect(page.getByRole("menuitem", { name: "Изменить" })).toBeVisible();
        await page.keyboard.press("Escape");
        await page.getByRole(width < 1200 ? "radio" : "button", { name: /^Теги/ }).click();
        const creation = page.locator("main section").filter({ hasText: "Добавление" });
        if (width < 1200) {
            await expect(creation.getByRole("button", { name: "Новый тег" })).toBeVisible();
        } else {
            await expect(creation.getByPlaceholder("Название тега")).toBeVisible();
        }
        await expect(headings).toHaveText(groups);
        // «⋯» есть у каждого тега сразу, отдельного режима правки нет
        await expect(page.getByRole("button", { name: "Изменить", exact: true })).toHaveCount(0);
        await page.getByRole("button", { name: /Действия с тегом «На ужин»/ }).click();
        await expect(page.getByRole("menuitem", { name: "Удалить" })).toBeVisible();
        await page.keyboard.press("Escape");
        if (width >= 768) await expect(page.locator('[data-onboarding="add"] span')).toHaveText("Добавить рецепт");
        await page.locator('[data-onboarding="add"]').click();
        const manual = page.getByRole("button", { name: /Создать вручную/ });
        await expect(manual).toBeVisible();
        // На компьютере это кнопка под полем, пояснение есть только у карточки
        if (width < 1200) await expect(manual).toContainText("Записать ингредиенты и шаги");
        await page.getByRole("button", { name: /Действия с черновиком/ }).click();
        await expect(page.getByRole("menuitem", { name: "Продолжить" })).toBeVisible();
    });
}

test("У тегов на узком экране меню и переход к рецептам не мешают друг другу", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.route("**/api/tags", route => route.fulfill({ json: [
        { id: "t1", name: "Быстро", recipeCount: 3 },
        { id: "t2", name: "Воскресный завтрак для всей семьи", recipeCount: 0 },
    ] }));
    await page.goto("/sections");
    await page.getByRole("radio", { name: /Теги\s*2/ }).click();
    const unused = page.locator("section").filter({ hasText: "Без рецептов" });
    const tag = unused.getByRole("link", { name: /Воскресный завтрак/ });
    await expect(tag).toBeVisible();
    expect(await unused.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await unused.getByRole("button", { name: /Действия с тегом/ }).click();
    await expect(page.getByRole("menuitem", { name: "Удалить" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Изменить" }).click();
    await expect(page.getByRole("dialog").getByRole("textbox")).toHaveValue(/Воскресный/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await tag.click();
    await expect(page).toHaveURL(/\?tag=t2$/);
    await page.goBack();
    await expect(page.getByRole("radio", { name: /Теги/ })).toBeChecked();
    await expect(tag).toBeVisible();
});

test("Новое имя тега сразу видно в уже открывавшемся рецепте", async ({ page }) => {
    let name = "Быстро";
    await page.route("**/api/tags", route => route.fulfill({ json: [{ id: "t0", name, recipeCount: 10 }] }));
    await page.route("**/api/tags/t0", route => {
        name = route.request().postDataJSON().name;
        return route.fulfill({ json: { count: 1 } });
    });
    await page.goto("/recipe/r0");
    await expect(page.locator("main")).toContainText("#Быстро");
    await page.locator('a[href="/sections"]').click();
    await page.getByRole("radio", { name: /Теги/ }).click();
    await page.getByRole("button", { name: /Действия с тегом/ }).click();
    await page.getByRole("menuitem", { name: "Изменить" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("На ужин");
    await page.getByRole("button", { name: "Сохранить" }).click();
    await page.locator("main a").filter({ hasText: "На ужин" }).click();
    await page.locator('main a[href*="/recipe/r0"]').click();
    await expect(page.locator("main")).toContainText("#На ужин");
    await expect(page.locator("main")).not.toContainText("#Быстро");
});

test("При ошибке удаления категории можно повторить запрос", async ({ page }) => {
    let attempts = 0;
    await page.route("**/api/categories/c1", route => route.fulfill({
        status: ++attempts === 1 ? 500 : 200, json: { ok: attempts > 1 },
    }));
    await page.goto("/sections");
    await page.getByRole("button", { name: /Действия с категорией «Супы»/ }).click();
    await page.getByRole("menuitem", { name: "Удалить" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Рецепты перейдут в категорию «Разное»");
    await dialog.getByRole("button", { name: "Удалить" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Не удалось удалить" })).toBeVisible();
    await expect(page.locator("main")).toContainText("Супы");
    await page.getByRole("button", { name: "Повторить" }).click();
    await expect.poll(() => attempts).toBe(2);
});
