import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const open = async (page: Page, animations = false) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations });
    await page.goto("/recipe/r0");
    await page.waitForSelector("#splash", { state: "hidden" });
    await expect(value(page)).toHaveText("4");
};
const value = (page: Page) => page.locator("main output");
const plus = (page: Page) => page.locator("main").getByRole("button", { name: "Больше" });
const minus = (page: Page) => page.locator("main").getByRole("button", { name: "Меньше" });

// Держим кнопку пальцем. Возвращает, сколько держали на самом деле: занятый компьютер отпускает позже, чем просили
const hold = async (page: Page, button: ReturnType<typeof plus>, ms: number) => {
    // По центру: у нижнего края кнопку накрывает меню
    await button.evaluate(el => el.scrollIntoView({ block: "center" }));
    const box = await button.boundingBox();
    if (!box) throw new Error("нет кнопки");
    const session = await page.context().newCDPSession(page);
    const start = performance.now();
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await page.waitForTimeout(ms);
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return performance.now() - start;
};

test("Одно нажатие — одна порция, граммы пересчитались", async ({ page }) => {
    await open(page);
    await expect(page.getByText("600 г")).toBeVisible();
    await plus(page).click();
    await expect(value(page)).toHaveText("5");
    await expect(page.getByText("750 г")).toBeVisible();
    await minus(page).focus();
    await page.keyboard.press("Enter");
    await expect(value(page)).toHaveText("4");
});

test("Кнопку держат: порции прибавляются, пока её не отпустят", async ({ page }) => {
    await open(page);
    const held = await hold(page, plus(page), 1000);
    const reached = Number(await value(page).textContent());
    expect(reached).toBeGreaterThanOrEqual(8);
    // Было 4. Первый повтор через 400 мс, следующие не чаще, чем раз в 100 мс
    expect(reached).toBeLessThanOrEqual(5 + Math.floor((held - 400) / 100));
    // Отпустили: больше не прибавляется, и отпускание не считается ещё одним нажатием
    await page.waitForTimeout(400);
    await expect(value(page)).toHaveText(String(reached));
    await plus(page).click();
    await expect(value(page)).toHaveText(String(reached + 1));
});

test("Кнопку «Меньше» держат до предела: останавливается на одной порции", async ({ page }) => {
    await open(page);
    await hold(page, minus(page), 1200);
    await expect(value(page)).toHaveText("1");
    await expect(minus(page)).toBeDisabled();
    await plus(page).click();
    await expect(value(page)).toHaveText("2");
});

test("Число порций и граммы подъезжают, а не подменяются рывком", async ({ page }) => {
    await open(page, true);
    await page.evaluate(() => {
        const { animate } = Element.prototype;
        const rolled: string[] = [];
        Object.assign(window, { rolled });
        Element.prototype.animate = function (...args) {
            const frames = args[0] as PropertyIndexedKeyframes;
            if (Array.isArray(frames.transform)) rolled.push(`${this.textContent} ${frames.transform[0]}`);
            return animate.apply(this, args);
        };
    });
    const takeRolled = () => page.evaluate(() => (Reflect.get(window, "rolled") as string[]).splice(0));
    await plus(page).click();
    await expect(value(page)).toHaveText("5");
    const up = await takeRolled();
    expect(up).toContain("5 translateY(0.4em)");
    expect(up).toContain("750 г translateY(0.4em)");
    await page.waitForTimeout(300);
    await minus(page).click();
    await expect(value(page)).toHaveText("4");
    expect(await takeRolled()).toContain("600 г translateY(-0.4em)");
});
