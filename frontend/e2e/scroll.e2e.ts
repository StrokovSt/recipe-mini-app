import { expect, type Locator, test } from "@playwright/test";

import { mockApi } from "./api";

// Обычно полосы прокрутки в тестах спрятаны, здесь нужны настоящие, как на компьютере с мышью
test.use({
    launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
    viewport: { width: 1920, height: 900 },
    isMobile: false,
    hasTouch: false,
});

test("Редактор на компьютере: контент не прыгает, когда в карточке появляется прокрутка", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.goto("/edit/r0");
    const title = page.locator('input[name="title"]');
    // Поля от края карточки до названия и есть ли сейчас прокрутка
    const measure = (field: Locator) => field.evaluate(el => {
        let scroller = el.parentElement!;
        while (getComputedStyle(scroller).overflowY !== "auto") scroller = scroller.parentElement!;
        const box = scroller.getBoundingClientRect();
        const { left, right, width } = el.getBoundingClientRect();
        return {
            isScrolled: scroller.scrollHeight > scroller.clientHeight,
            bar: scroller.offsetWidth - scroller.clientWidth,
            width, left: left - box.left, right: box.right - right,
        };
    });

    await expect(title).toBeVisible();
    const before = await measure(title);
    expect(before.isScrolled).toBe(false);
    expect(before.bar).toBeGreaterThan(0);
    expect(before.right).toBeCloseTo(before.left, 0);

    await page.getByRole("button", { name: /^Категория/ }).click();
    await page.getByRole("button", { name: /^Теги/ }).last().click();
    await expect.poll(async () => (await measure(title)).isScrolled).toBe(true);
    expect(await measure(title)).toEqual({ ...before, isScrolled: true });
});

test("Полосы стали тонкими поверх страницы, пока она открыта: поля карточки остались одинаковыми", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.goto("/edit/r0");
    const title = page.locator('input[name="title"]');
    await expect(title).toBeVisible();
    const measure = () => title.evaluate(el => {
        let scroller = el.parentElement!;
        while (getComputedStyle(scroller).overflowY !== "auto") scroller = scroller.parentElement!;
        const box = scroller.getBoundingClientRect();
        const { left, right } = el.getBoundingClientRect();
        return { bar: scroller.offsetWidth - scroller.clientWidth, difference: Math.round(box.right - right - left + box.left) };
    });

    const client = await page.context().newCDPSession(page);
    for (const mobile of [true, false]) {
        await client.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 900, deviceScaleFactor: 1, mobile });
        await expect.poll(measure).toEqual({ bar: mobile ? 0 : 10, difference: 0 });
    }
});
