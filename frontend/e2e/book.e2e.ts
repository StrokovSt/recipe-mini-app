import { expect, test } from "@playwright/test";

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
    await page.getByRole("radio", { name: /А–Я/ }).click();
    await expect(cards.first()).toContainText("Банановый хлеб");
    await page.getByRole("radio", { name: /По времени/ }).click();
    await expect(cards.first()).toContainText("Шакшука");
    await page.getByRole("radio", { name: /Недавние/ }).click();
    await expect(cards.first()).toContainText("Борщ");
});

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
    await page.route("**/api/parse", route => {
        requests.push(route.request().postDataJSON().url);
        return route.fulfill({ json: {
            title, sourceUrl, source: "other", description: "", categoryId: "c1",
            ingredients: [], steps: [], tags: [], media: [],
        } });
    });
    await page.route("**/api/drafts", route => {
        if (route.request().method() !== "POST") return route.fallback();
        draft = { id: "d1", ...route.request().postDataJSON() };
        return route.fulfill({ json: draft });
    });
    await page.route("**/api/drafts/d1", route => route.fulfill({ json: draft }));
    await page.goto("/");
    const input = page.locator('main input[type="url"]');
    await input.fill("суп");
    await input.press("Enter");
    await expect(page.getByText(/Нужна ссылка/)).toBeVisible();
    await input.fill(sourceUrl);
    expect(requests).toEqual([]);
    await input.press("Enter");
    await expect(page).toHaveURL(/\/add\/draft\/d1$/);
    expect(requests).toEqual([sourceUrl]);
    expect(draft).toMatchObject({ title, data: { sourceUrl, values: { title } } });
});
