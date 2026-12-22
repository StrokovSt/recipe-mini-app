import { expect, type Locator, test } from "@playwright/test";

import { mockApi } from "./api";

// Обычно полосы прокрутки в тестах спрятаны, здесь нужны настоящие, как на компьютере с мышью
test.use({
    launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] },
    viewport: { width: 1920, height: 800 },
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
