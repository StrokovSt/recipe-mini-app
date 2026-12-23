import { expect, type Locator, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const openFilters = async (page: Page) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations: true });
    // Много тегов: содержимое шторки прокручивается
    const tags = Array.from({ length: 60 }, (_, index) => ({ id: `t${index}`, name: `Тег номер ${index}`, recipeCount: 1 }));
    await page.route("**/api/tags", route => route.fulfill({ json: tags }));
    await page.goto("/");
    await page.waitForSelector("#splash", { state: "hidden" });
    await page.getByRole("button", { name: "Открыть фильтры" }).click();
    await expect(title(page)).toBeInViewport();
    // Шторка выехала
    await page.waitForTimeout(500);
};
const title = (page: Page) => page.getByRole("dialog").getByRole("heading", { level: 2 });
const content = (page: Page) => page.getByRole("dialog").locator("[class*=content]").first();

// Палец ведёт от элемента вниз (dy > 0) или вверх и отпускает
const drag = async (page: Page, target: Locator, dx: number, dy: number, whileHeld?: () => Promise<void>) => {
    const box = await target.boundingBox();
    if (!box) throw new Error("не за что тянуть");
    const session = await page.context().newCDPSession(page);
    const from = { x: box.x + Math.min(box.width / 2, 60), y: box.y + box.height / 2 };
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let step = 1; step <= 10; step++) {
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + dx * step / 10, y: from.y + dy * step / 10 }] });
        await page.waitForTimeout(16);
    }
    await page.waitForTimeout(150);
    await whileHeld?.();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const top = async (page: Page) => (await title(page).boundingBox())!.y;

for (const [name, target] of [
    ["шапку", title],
    ["содержимое, когда оно в начале", (page: Page) => page.getByRole("dialog").getByRole("heading", { level: 3 }).first()],
] as const) {
    test(`Шторку закрывают, потянув вниз за ${name}`, async ({ page }) => {
        await openFilters(page);
        const before = await top(page);
        await drag(page, target(page), 0, 150, async () => {
            // Шторка едет за пальцем
            expect(Math.abs(await top(page) - before - 150)).toBeLessThan(20);
        });
        await expect(page.getByRole("dialog")).toHaveCount(0);
    });
}

test("Потянули чуть-чуть: шторка возвращается", async ({ page }) => {
    await openFilters(page);
    const before = await top(page);
    await drag(page, title(page), 0, 50);
    await page.waitForTimeout(500);
    expect(await top(page)).toBeCloseTo(before, 0);
});

test("Содержимое прокручивается как обычно и посередине шторку не тянет", async ({ page }) => {
    await openFilters(page);
    await page.getByRole("dialog").getByRole("button", { name: /Показать ещё|Ещё/ }).last().click();
    await page.waitForTimeout(500);
    const before = await top(page);
    const scrolled = () => content(page).evaluate(node => node.scrollTop);
    await drag(page, content(page), 0, -200);
    await expect.poll(scrolled).toBeGreaterThan(100);
    await page.waitForTimeout(300);
    const middle = await scrolled();
    await drag(page, content(page), 0, 80);
    await page.waitForTimeout(300);
    expect(await scrolled()).toBeLessThan(middle);
    expect(await top(page)).toBeCloseTo(before, 0);
});
