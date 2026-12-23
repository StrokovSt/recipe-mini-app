import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", "off");
        localStorage.setItem("TanstackQueryDevtools.open", "false");
    });
    await mockApi(page);
});

test("Телефон сохраняет доступ к фильтрам при прокрутке и возврате из рецепта", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("#root > header");
    const filters = header.getByRole("button", { name: "Открыть фильтры" });
    const count = header.getByText("10 рецептов");
    const main = page.locator("main");
    await expect(count).toBeVisible();
    await main.evaluate(node => { node.scrollTop = 200; });
    await expect(count).toBeHidden();
    await filters.click();
    await expect(page.getByRole("dialog").getByRole("button", { name: "Применить" })).toBeVisible();
    await page.keyboard.press("Escape");

    await main.locator("a[data-brush]").nth(2).click();
    await expect(page).toHaveURL(/\/recipe\//);
    await page.goBack();
    await expect(filters).toBeVisible();
    await main.evaluate(node => { node.scrollTop = 0; });
    await expect(count).toBeVisible();
    await expect(filters).toBeHidden();
    await page.locator('[data-onboarding="search"] input').fill("Борщ");
    await expect(header.getByText("1 рецепт", { exact: true })).toBeVisible();
});

test("Телефон: шапка прозрачная, пока под ней обложка рецепта", async ({ page }) => {
    const header = page.locator("#root > header");
    const glass = () => header.evaluate(node => getComputedStyle(node, "::before").opacity);
    const main = page.locator("main");
    const scroll = (top: number) => main.evaluate((node, y) => node.scrollTo(0, y), top);
    const white = "rgb(255, 255, 255)";

    await page.goto("/recipe/r3");
    await expect(header.getByText("Рецепт")).toHaveCSS("color", white);
    await expect(header.getByRole("button", { name: "Назад" })).toHaveCSS("color", white);
    await expect.poll(glass).toBe("0");

    // Плашка источника подошла к шапке: дальше шапка обычная, надписи друг на друга не ложатся
    const badge = page.locator("[data-recipe-source]");
    const gap = async () => (await badge.boundingBox())!.y - await header.evaluate(node => node.getBoundingClientRect().bottom);
    await scroll(Math.floor(await gap()) - 12);
    await expect.poll(glass).toBe("0");
    await scroll(await main.evaluate(node => node.scrollTop) + 8);
    await expect.poll(glass).toBe("1");
    await expect(header.getByText("Рецепт")).not.toHaveCSS("color", white);
    await scroll(0);
    await expect.poll(glass).toBe("0");

    // На остальных страницах шапка прежняя
    await header.getByRole("button", { name: "Назад" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(glass).toBe("1");
});

for (const [name, withFlight] of [["обложка летит с карточки", true], ["браузер без View Transitions", false]] as const) {
    test(`Телефон: шапка рецепта становится прозрачной, когда фото уже под ней, ${name}`, async ({ page }) => {
        await page.addInitScript((flight) => {
            localStorage.removeItem("animations");
            if (!flight) Object.defineProperty(Document.prototype, "startViewTransition", { value: undefined });
        }, withFlight);
        await mockApi(page, { animations: true });
        await page.goto("/");
        await page.waitForSelector("#splash", { state: "hidden" });

        // Покадрово: шапка и то, что в это время происходит со страницей
        const frames = page.evaluate(() => new Promise<{ isMoving: boolean; glass: number; color: string }[]>(resolve => {
            const bar = document.querySelector("#root > header")!;
            const seen: { isMoving: boolean; glass: number; color: string }[] = [];
            const tick = () => {
                const content = document.querySelector("main:has([data-recipe-source]) > div");
                const glass = Number(getComputedStyle(bar, "::before").opacity);
                if (content && bar.textContent?.startsWith("Рецепт")) seen.push({
                    isMoving: "recipeTransition" in document.documentElement.dataset || Number(getComputedStyle(content).opacity) < 1,
                    glass,
                    color: getComputedStyle(bar).color,
                });
                if (seen.length && glass === 0) return resolve(seen);
                requestAnimationFrame(tick);
            };
            tick();
        }));
        await page.locator("main a[href^='/recipe/r3']").click();
        const moving = (await frames).filter(({ isMoving }) => isMoving);
        expect(moving.length).toBeGreaterThan(2);
        expect(moving.every(({ glass, color }) => glass === 1 && color === moving[0].color)).toBe(true);
        expect(moving[0].color).not.toBe("rgb(255, 255, 255)");
    });
}

test("Телефон: уходим из рецепта, и тень под шапкой гаснет вместе с фото", async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem("animations"));
    await mockApi(page, { animations: true });
    await page.goto("/recipe/r3");
    await page.waitForSelector("#splash", { state: "hidden" });
    const header = page.locator("#root > header");
    const shadow = () => header.evaluate(node => getComputedStyle(node, "::after").opacity);
    await expect.poll(shadow).toBe("1");

    // Тень в последнем кадре, где в шапке ещё «Рецепт»: фото к этому времени уже погасло
    const last = header.evaluate(node => new Promise<number>(resolve => {
        let opacity = 1;
        const tick = () => {
            if (!node.textContent?.startsWith("Рецепт")) return resolve(opacity);
            opacity = Number(getComputedStyle(node, "::after").opacity);
            requestAnimationFrame(tick);
        };
        tick();
    }));
    await page.locator('footer [data-onboarding="sections"]').click();
    expect(await last).toBeLessThan(0.5);
});

test("Телефон: у рецепта без обложки шапка обычная", async ({ page }) => {
    await page.route("**/api/recipes/r3", route => route.fulfill({ json: {
        id: "r3", title: "Рис", category: { id: "c1", name: "Гарниры" },
        ingredients: [{ title: null, items: [{ name: "Вода", amount: 500, unit: "ml" }] }], steps: [],
        servings: 2, tags: [], media: [], calories: null, protein: null, fat: null, carbs: null,
    } }));
    await page.goto("/recipe/r3");
    await expect(page.getByRole("heading", { name: "Рис" })).toBeVisible();
    expect(await page.locator("#root > header").evaluate(node => getComputedStyle(node, "::before").opacity)).toBe("1");
});

for (const viewport of [{ width: 942, height: 865 }, { width: 768, height: 1024 }]) {
    test(`Планшет ${viewport.width} сохраняет высоту шапки при переходах`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto("/");
        const header = page.locator("#root > header");
        const content = page.locator("main > div").first();
        const top = () => content.evaluate(node => node.getBoundingClientRect().top);
        await expect(header.locator('[data-onboarding="search"] input')).toBeVisible();
        const firstCard = page.locator("a[data-brush]").first();
        await expect(firstCard).toBeVisible();
        const start = await firstCard.evaluate(node => node.getBoundingClientRect().top);
        await page.locator('[data-onboarding="sections"]').click();
        await header.getByRole("radio", { name: "Теги" }).click();
        await expect(header.getByRole("radio", { name: "Теги" })).toBeChecked();
        await expect.poll(top).toBe(start);
        await page.locator('[data-onboarding="menu"]').click();
        await page.locator('a[href="/settings"]').click();
        await expect(header.getByRole("heading", { name: "Настройки" })).toBeVisible();
        await expect.poll(top).toBe(start);
    });
}
