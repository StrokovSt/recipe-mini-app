import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

test.use({ viewport: { width: 1366, height: 865 }, isMobile: false, hasTouch: false });

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", "off");
        localStorage.setItem("TanstackQueryDevtools.open", "false");
    });
    await mockApi(page);
});

test("Рамка поиска в фокусе не зависит от положения курсора", async ({ page }) => {
    await page.goto("/");
    const input = page.locator("header input[type=search]");
    const frame = () => input.evaluate(el => {
        const style = getComputedStyle(el.parentElement!);
        return [style.borderColor, style.boxShadow];
    });
    await input.click();
    const focused = await frame();
    await page.mouse.move(0, 0);
    expect(await frame()).toEqual(focused);
    await input.hover();
    expect(await frame()).toEqual(focused);
});

test("При сбросе поиска плашка затухает на месте, сохраняя фон", async ({ page }) => {
    await mockApi(page, { animations: true });
    await page.goto("/?search=unmatched999");
    const reset = page.locator("main").getByRole("button", { name: "Все рецепты", exact: true });
    await expect(reset).toBeVisible();
    await expect(page.locator("main > div:has(h1)")).toHaveCSS("transform", "none");
    await page.evaluate(() => document.fonts.ready);
    const frames = await reset.evaluate(async button => {
        const panel = document.querySelector('[data-cat="search"]')!.parentElement!;
        const snapshot = () => {
            const { x, y, width, height } = panel.getBoundingClientRect();
            return [x, y, width, height, getComputedStyle(panel).backgroundColor];
        };
        const samples = [snapshot()];
        if (!(button instanceof HTMLButtonElement)) throw new Error("Expected reset button");
        button.click();
        while (panel.isConnected && samples.length < 90) {
            await new Promise(requestAnimationFrame);
            if (panel.isConnected) samples.push(snapshot());
        }
        return samples;
    });
    expect(frames.length).toBeGreaterThan(1);
    for (const frame of frames) expect(frame).toEqual(frames[0]);
    await expect(page.locator('[data-cat="search"]')).toHaveCount(0);
});

async function optionBounds(page: Page) {
    await page.evaluate(() => document.fonts.ready);
    return page.locator('main [role="radiogroup"] [role="radio"]').evaluateAll(buttons =>
        buttons.map(button => button.getBoundingClientRect().toJSON())
    );
}

test("Черновики сортируются по дате и названию", async ({ page }) => {
    const drafts = ["Суп", "Борщ", "Пирог"].map((title, i) => ({
        id: String(i), title, updatedAt: `2026-12-1${8-i}T10:00:00Z`, origin: "manual", source: "other",
    }));
    await page.route("**/api/drafts", route => route.fulfill({ json: drafts }));
    await page.goto("/add/drafts");
    const links = page.locator('main a[href*="/add/draft/"]');
    await expect(links).toHaveText([/Суп/, /Борщ/, /Пирог/]);
    await page.getByRole("radio", { name: /А–Я/ }).click();
    await expect(links).toHaveText([/Борщ/, /Пирог/, /Суп/]);
    await page.getByRole("radio", { name: "По дате изменения" }).click();
    await expect(links.first()).toContainText("Суп");
});

for (const [name, urls, place] of [
    ["с поиском: название на странице", ["/sections", "/recipe/r0"], "main"],
    ["без поиска: название в шапке", ["/add/drafts", "/add", "/add/import", "/add/form", "/edit/r0", "/settings", "/profile", "/about"], "header"],
] as const) {
    test(`У страниц единая шапка и выровненные заголовки, ${name}`, async ({ page }) => {
        await page.setViewportSize({ width: 1200, height: 900 });
        let first;
        for (const url of urls) {
            await page.goto(url);
            const title = page.locator(`${place} h1`);
            await expect(title).toHaveCount(1);
            await expect(page.locator("h1")).toHaveCount(1);
            await expect(page.locator("header input")).toHaveCount(place === "main" ? 1 : 0);
            await expect(page.locator("header nav")).toHaveCount(0);
            await page.waitForSelector("#splash", { state: "hidden" });
            await expect(page.locator("main > div").last()).toHaveCSS("transform", "none");
            await page.evaluate(() => document.fonts.ready);
            // Начало строки: перед названием вложенной страницы стоит «Назад»
            const position = await title.evaluate(el => {
                const { x } = el.parentElement!.getBoundingClientRect();
                return [x, el.getBoundingClientRect().y, getComputedStyle(el).fontSize];
            });
            first ??= position;
            expect(position, url).toEqual(first);
            // Название в шапке стоит над левым краем контента, всё в одну строку
            const content = (await page.locator("main > div").last().boundingBox())!;
            expect(position[0]).toBeCloseTo(content.x, 0);
            if (url === "/add/form" || url === "/edit/r0") {
                const header = (await page.locator("#root > header").boundingBox())!;
                const button = (await page.locator('header button[type="submit"]').boundingBox())!;
                expect(button.y).toBeGreaterThanOrEqual(0);
                expect(button.y + button.height).toBeLessThanOrEqual(header.height);
            }
        }
    });
}

test("Переключатель не смещается при выборе фильтра и смене числа тегов на число категорий", async ({ page }) => {
    const tags = Array.from({ length: 17 }, (_, i) => ({
        id: `t${i}`, name: `Тег ${i + 1}`, recipeCount: i < 3 ? 1 : 0,
    }));
    await page.route("**/api/tags", route => route.fulfill({ json: tags }));
    await page.goto("/sections?tab=tags");
    const all = page.getByRole("radio", { name: /Все/ });
    const used = page.getByRole("radio", { name: /С рецептами/ });
    await expect(all).toContainText("17");
    const bounds = await optionBounds(page);
    await used.click();
    await expect(used).toBeChecked();
    expect(await optionBounds(page)).toEqual(bounds);
    await page.getByRole("button", { name: "Категории", exact: true }).click();
    await expect(all).toContainText("6");
    expect(await optionBounds(page)).toEqual(bounds);
    await all.click();
    await expect(all).toBeChecked();
    expect(await optionBounds(page)).toEqual(bounds);
});

test("Сортировка коллекции и одинаковые поля с открытой и свёрнутой панелью", async ({ page }) => {
    await page.goto("/");
    const cards = page.locator("main a[data-brush]");
    await expect(cards.first()).toContainText("Борщ");
    const fold = page.locator('button[aria-controls="desktop-library"]');
    for (const expanded of ["true", "false"]) {
        await expect(fold).toHaveAttribute("aria-expanded", expanded);
        await expect(page.locator("aside [data-onboarding=add]")).toHaveAttribute("href", "/add");
        await expect.poll(() => page.locator("main").evaluate(main => {
            const bounds = main.getBoundingClientRect();
            const grid = main.querySelector("a[data-brush]")!.parentElement!.parentElement!.getBoundingClientRect();
            return Math.abs((grid.left - bounds.left) - (bounds.right - grid.right));
        })).toBeLessThan(1);
        await fold.click();
    }
    const bounds = await optionBounds(page);
    await page.getByRole("radio", { name: /А–Я/ }).click();
    await expect(cards.first()).toContainText("Банановый хлеб");
    expect(await optionBounds(page)).toEqual(bounds);
    await page.getByRole("radio", { name: /По времени/ }).click();
    await expect(cards.first()).toContainText("Шакшука");
    await page.getByRole("radio", { name: /Недавние/ }).click();
    await expect(cards.first()).toContainText("Борщ");
});

for (const [width, height] of [[390, 844], [820, 1180]]) {
    test(`Сортировка в шторке фильтров, ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto("/");
        const cards = page.locator("main a[data-brush]");
        const sheet = page.getByRole("dialog");
        const filters = page.getByRole("button", { name: "Открыть фильтры" });
        await filters.click();
        // Поиск есть на самой странице, второй в шторке не нужен
        await expect(sheet.getByRole("textbox")).toHaveCount(0);
        await sheet.getByRole("radio", { name: "А–Я" }).click();
        await expect(cards.first()).toContainText("Борщ");
        await sheet.getByRole("button", { name: "Применить" }).click();
        await expect(cards.first()).toContainText("Банановый хлеб");
        await expect(page).toHaveURL(/sort=name/);

        await filters.click();
        await expect(sheet.getByRole("radio", { name: "А–Я" })).toBeChecked();
        await sheet.getByRole("button", { name: "Супы" }).click();
        await sheet.getByRole("button", { name: "Применить" }).click();
        await expect(page).toHaveURL(/category=c1&sort=name/);
        await expect(cards.first()).toContainText("Борщ");
        // Убрали категорию: порядок остаётся
        await page.getByRole("button", { name: "Убрать фильтр «Супы»" }).click();
        await expect(cards.first()).toContainText("Банановый хлеб");

        await filters.click();
        await sheet.getByRole("button", { name: "Сбросить" }).click();
        await sheet.getByRole("button", { name: "Применить" }).click();
        await expect(cards.first()).toContainText("Борщ");
    });
}

for (const [width, height] of [[360, 640], [390, 844]]) {
    test(`Шторка фильтров помещается без прокрутки, варианты сортировки в одну строку, ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto("/");
        await page.getByRole("button", { name: "Открыть фильтры" }).click();
        const sheet = page.getByRole("dialog");
        const options = sheet.getByRole("radio");
        const heights = () => options.evaluateAll(items => items.map(item => item.clientHeight));
        await expect(options).toHaveCount(3);
        const before = await heights();
        await options.filter({ hasText: "По времени" }).click();
        await expect(options.filter({ hasText: "По времени" })).toBeChecked();
        expect(await heights()).toEqual(before);
        const overflow = await sheet.evaluate(node => [...node.querySelectorAll("*")]
            .filter(item => getComputedStyle(item).overflowY === "auto")
            .map(item => item.scrollHeight - item.clientHeight));
        expect(overflow).toEqual([0]);
    });
}

test("Разделы фильтруются по заполненности, поиск открывает коллекцию по Enter", async ({ page }) => {
    await page.goto("/sections");
    const empty = page.getByText("Десерты", { exact: true });
    await expect(empty).toBeVisible();
    await page.getByRole("radio", { name: /С рецептами/ }).click();
    await expect(empty).toBeHidden();
    await page.getByRole("button", { name: "Теги", exact: true }).click();
    await expect(page.getByText(/Вегетарианское/)).toBeVisible();
    const search = page.locator("header input").first();
    await search.fill("Рамен");
    await search.press("Enter");
    await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBe("Рамен");
    await expect(page.locator("main a[data-brush]").first()).toBeVisible();
});

test("Создание тега возвращает список без рецептов и раскрывает его", async ({ page }) => {
    const tags = [{ id: "t1", name: "Просто", recipeCount: 0 }];
    await page.route("**/api/tags", route => {
        if (route.request().method() !== "POST") return route.fulfill({ json: tags });
        const tag = { id: "t2", name: route.request().postDataJSON().name, recipeCount: 0 };
        tags.push(tag);
        return route.fulfill({ json: tag });
    });
    await page.goto("/sections");
    await page.getByRole("button", { name: "Теги", exact: true }).click();
    await page.getByRole("button", { name: /Без рецептов/i }).click();
    await page.getByRole("radio", { name: /С рецептами/ }).click();
    const input = page.getByPlaceholder("Название тега");
    await input.fill("#На ужин");
    await input.press("Enter");
    await expect(input).toHaveValue("");
    await expect(page.getByRole("radio", { name: /Все/ })).toBeChecked();
    await expect(page.getByText(/На ужин/)).toBeVisible();
    expect(tags[1].name).toBe("На ужин");
});

test("Быстрый импорт проверяет ссылку и открывает сохранённый черновик", async ({ page }) => {
    const sourceUrl = "https://example.org/soup";
    const title = "Суп из тыквы";
    const requests: string[] = [];
    let draft: unknown;
    const summary = { id: "i1", kind: "url", sourceUrl, errorCode: null, createdAt: new Date().toISOString() };
    await page.route("**/api/imports", route => {
        if (route.request().method() !== "POST") return route.fallback();
        requests.push(route.request().postDataJSON().url);
        return route.fulfill({ status: 202, json: { ...summary, status: "pending", finishedAt: null } });
    });
    await page.route("**/api/imports/i1?*", route => route.fulfill({ json: {
        ...summary, status: "done", finishedAt: new Date().toISOString(),
        result: {
            title, sourceUrl, source: "other", description: "", categoryId: "c1",
            ingredients: [], steps: [], tags: [], media: [],
        },
    } }));
    // Черновик из готового импорта собирает сервер
    await page.route("**/api/imports/i1/draft", route => {
        draft = { id: "d1", title, origin: "ai", source: "other", data: { sourceUrl, values: { title, ingredients: [], steps: [], tagIds: [], cover: null } } };
        return route.fulfill({ json: { claimed: true, draftId: "d1" } });
    });
    await page.route("**/api/drafts/d1", route => route.fulfill({ json: draft }));
    await page.goto("/");
    const input = page.locator('main input[type="url"]');
    expect((await page.locator("main form").boundingBox())!.width).toBe(480);
    await input.fill("суп");
    await input.press("Enter");
    // Плашка ошибки внутри поля, а не под ним
    const error = (await page.getByText(/Нужна ссылка/).boundingBox())!;
    const field = (await page.locator("main form").boundingBox())!;
    expect(error.y + error.height).toBeLessThan(field.y + field.height);
    await input.fill(sourceUrl);
    expect(requests).toEqual([]);
    await input.press("Enter");
    await expect(page).toHaveURL(/\/add\/draft\/d1$/);
    expect(requests).toEqual([sourceUrl]);
    expect(draft).toBeDefined();
});
