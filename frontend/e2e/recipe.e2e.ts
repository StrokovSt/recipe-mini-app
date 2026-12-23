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

test("На компьютере страница рецепта не прокручивается, прокрутка внутри карточки", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto("/recipe/r0");
    const title = page.locator("main h1");
    const photo = page.getByRole("button", { name: "Открыть фото" }).first();
    const tabs = page.locator("main").getByRole("radiogroup");
    await page.waitForSelector("#splash", { state: "hidden" });
    await expect(page.locator("main > div:has(h1)")).toHaveCSS("transform", "none");
    const places = async () => [await title.boundingBox(), await photo.boundingBox()];
    const before = await places();

    // До конца списка: название и фото на месте, вкладки на виду
    const last = page.getByText("Молоко", { exact: true });
    await expect(last).not.toBeInViewport();
    await tabs.hover();
    await page.mouse.wheel(0, 2000);
    await expect(last).toBeInViewport();
    await expect(tabs).toBeInViewport({ ratio: 1 });
    expect(await places()).toEqual(before);
    expect(await page.locator("main").evaluate(el => [el.scrollTop, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);

    // Другая вкладка открывается с первого шага
    await tabs.getByText("Приготовление").click();
    const step = page.getByRole("button", { name: /Залейте говядину/ });
    await expect(step).toBeInViewport({ ratio: 1 });
    await step.click();

    // Очень широкий экран, как в редакторе: вкладки в своей колонке, сведения о рецепте рядом всегда.
    // Открытая вкладка и отметка остались
    await page.setViewportSize({ width: 1920, height: 700 });
    await expect(tabs.getByRole("radio", { name: "Приготовление" })).toBeChecked();
    await expect(step).toHaveAttribute("aria-pressed", "true");
    const edit = page.getByRole("button", { name: "Изменить", exact: true });
    const { x, width } = (await edit.boundingBox())!;
    expect((await tabs.boundingBox())!.x).toBeGreaterThan(x + width);
    await tabs.getByText("Ингредиенты").click();
    await expect(page.getByText("Говядина на кости", { exact: true })).toBeInViewport();
    await tabs.hover();
    await page.mouse.wheel(0, 2000);
    await expect(last).toBeInViewport();
    await expect(tabs).toBeInViewport({ ratio: 1 });
    await expect(edit).toBeInViewport({ ratio: 1 });
    await tabs.getByText("Приготовление").click();
    await expect(step).toBeInViewport({ ratio: 1 });
});

test("На планшете действия с рецептом на карточке, название над ней", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/recipe/r0");
    const title = page.getByRole("heading", { level: 1, name: "Борщ с говядиной и пампушками" });
    const share = page.getByRole("button", { name: "Поделиться" });
    await expect(title).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Действия с рецептом" })).toHaveCount(0);
    expect((await title.boundingBox())!.y).toBeLessThan((await share.boundingBox())!.y);
    // Список рядом: возвращаться некуда
    await expect(page.locator("main").getByRole("button", { name: "Назад" })).toBeHidden();

    await page.getByRole("button", { name: "Удалить" }).click();
    const confirm = page.getByRole("dialog").getByRole("button", { name: "Удалить" });
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await page.getByRole("button", { name: "Изменить", exact: true }).click();
    await expect(page).toHaveURL(/\/edit\/r0$/);

    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto("/recipe/r0");
    await page.locator("main").getByRole("button", { name: "Назад" }).click();
    await expect(page).toHaveURL(/\/$/);
});

test("Не ссылка и не рецепт получает подсказку на языке приложения", async ({ page }) => {
    await page.goto("/add/import");
    const input = page.getByLabel("Вставьте ссылку или текст рецепта");
    await input.fill("Суп с грибами");
    await page.getByRole("button", { name: "Распознать рецепт" }).click();
    await expect(page.getByText(/Нужна ссылка или рецепт целиком/)).toBeVisible();
    await expect(input).toHaveValue("Суп с грибами");
});

test("Время в часах и минутах одинаково в списке, в рецепте и в редакторе", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator('main a[href*="/recipe/r0"]')).toContainText("2 ч 20 мин");
    // Ровно час: без «0 мин»
    await expect(page.locator('main a[href*="/recipe/r1"]')).toContainText(/1 ч(?! \d)/);
    await page.goto("/recipe/r0");
    await expect(page.locator("main")).toContainText("2 ч 20 мин");
    // На планшете время видно под названием рядом с формой
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto("/edit/r0");
    await expect(page.locator("main")).toContainText("2 ч 20 мин");
});

test("Отметки и порции остаются, если выйти из рецепта и вернуться", async ({ page }) => {
    const amount = page.locator("main label").filter({ hasText: "Говядина на кости" });
    await page.goto("/recipe/r0");
    await expect(amount).toContainText("600 г");
    await page.getByRole("button", { name: "Больше" }).click();
    await expect(amount).toContainText("750 г");
    await page.getByRole("checkbox", { name: /Свёкла/ }).click();
    await page.getByRole("radio", { name: "Приготовление" }).click();
    await page.getByRole("button", { name: /Залейте говядину/ }).click();

    // Соседний рецепт с теми же строками отметок не получает
    await page.goto("/recipe/r1");
    await expect(page.getByRole("checkbox", { name: /Свёкла/ })).not.toBeChecked();

    await page.goto("/recipe/r0");
    await expect(amount).toContainText("750 г");
    await expect(page.getByRole("checkbox", { name: /Свёкла/ })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /Морковь/ })).not.toBeChecked();
    await page.getByRole("radio", { name: "Приготовление" }).click();
    await expect(page.getByRole("button", { name: /Залейте говядину/ })).toHaveAttribute("aria-pressed", "true");
});

test("Экран не гаснет, пока открыт рецепт, и снова гаснет после выхода", async ({ page }) => {
    await page.addInitScript(() => {
        Object.assign(window, { wakeLocks: 0 });
        const change = (step: number) => { (window as unknown as { wakeLocks: number }).wakeLocks += step; };
        Object.defineProperty(navigator, "wakeLock", { value: {
            request: async () => {
                change(1);
                return { release: async () => change(-1) };
            },
        } });
    });
    const locks = () => page.evaluate(() => (window as unknown as { wakeLocks: number }).wakeLocks);
    await page.goto("/");
    expect(await locks()).toBe(0);
    await page.locator('main a[href*="/recipe/r0"]').click();
    await expect.poll(locks).toBe(1);
    await page.getByRole("button", { name: "Назад" }).click();
    await expect.poll(locks).toBe(0);
});

test("Без фото сведения занимают всю ширину, длинные слова не выходят за карточку", async ({ page }) => {
    const long = "щ".repeat(90);
    const recipe = {
        id: "long", title: long, description: `https://example.com/${"a".repeat(200)}`, category: { id: "c1", name: long.slice(0, 50) },
        ingredients: [{ title: long, items: [{ name: long, amount: 12345, unit: "kg" }] }], steps: [{ text: long, images: [] }],
        servings: 2, source: "other", sourceUrl: "", tags: [], media: [], calories: null, protein: null, fat: null, carbs: null,
    };
    await page.route("**/api/recipes/long", route => route.fulfill({ json: recipe }));
    for (const width of [390, 820, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/recipe/long");
        await expect(page.getByText(/^12\s?345/), `ширина ${width}`).toBeVisible();
        await page.waitForSelector("#splash", { state: "hidden" });
        const outside = await page.locator("main").evaluate(main => {
            const cut = [...main.querySelectorAll("p, h1, h2, h3, li span")].filter(node => {
                const { display, textOverflow } = getComputedStyle(node);
                return display !== "inline" && textOverflow !== "ellipsis" && node.scrollWidth > node.clientWidth + 1;
            });
            return [main.scrollWidth - main.clientWidth, ...cut.map(node => node.textContent)];
        });
        expect(outside).toEqual([0]);
        if (width !== 820) continue;
        // Планшет: карточка сведений той же ширины, что и ингредиенты под ней
        const [info, content] = await page.locator("main").evaluate(main =>
            [main.querySelector('a[href*="category"], button'), main.querySelector("li")].map(node => node!.getBoundingClientRect().left));
        expect(Math.abs(info - content)).toBeLessThan(40);
        const actions = await page.getByRole("button", { name: "Удалить" }).boundingBox();
        expect(actions!.x + actions!.width).toBeGreaterThan(width - 60);
    }
});

test("Наведение не зачёркивает ингредиенты и шаги, отметка зачёркивает", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => localStorage.setItem("animations", "off"));
    await page.goto("/recipe/r0");
    const line = (text: string | RegExp) => page.getByText(text).evaluate(el => getComputedStyle(el).textDecorationColor);
    const CLEAR = "rgba(0, 0, 0, 0)";

    await page.getByText("Свёкла", { exact: true }).hover();
    expect(await line("Свёкла")).toBe(CLEAR);
    await page.getByText("Свёкла", { exact: true }).click();
    await expect.poll(() => line("Свёкла")).not.toBe(CLEAR);

    await page.getByRole("radio", { name: "Приготовление" }).click();
    await page.getByText(/Залейте говядину/).hover();
    expect(await line(/Залейте говядину/)).toBe(CLEAR);
    await page.getByText(/Залейте говядину/).click();
    await expect.poll(() => line(/Залейте говядину/)).not.toBe(CLEAR);
});
