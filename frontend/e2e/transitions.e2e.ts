import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations: true });
});

test("Окна обложки и видео плавно появляются и плавно гаснут", async ({ page }) => {
    // С какой прозрачности окно начинает каждый переход: рывок либо обходится без перехода, либо сразу показывает окно целиком
    await page.addInitScript(() => {
        const fades: number[] = [];
        Object.assign(window, { fades });
        document.addEventListener("transitionrun", ({ target, propertyName }) => {
            const element = target as Element;
            if (propertyName !== "opacity" || !element.id.startsWith("headlessui-dialog-panel")) return;
            fades.push(Math.round(Number(getComputedStyle(element).opacity)));
        });
    });
    const takeFades = () => page.evaluate(() => (Reflect.get(window, "fades") as number[]).splice(0));
    await page.goto("/edit/r0");
    const dialog = page.getByRole("dialog");
    for (const name of ["Обложка", "Добавить видео"]) {
        await page.getByRole("button", { name, exact: true }).click();
        const isShown = () => dialog.locator("[id^=headlessui-dialog-panel]").evaluate(panel => getComputedStyle(panel).opacity);
        await expect.poll(isShown).toBe("1");
        expect(await takeFades()).toEqual([0]);
        await dialog.getByRole("button", { name: "Отмена" }).click();
        await expect(dialog).toHaveCount(0);
        expect(await takeFades()).toEqual([1]);
    }
});

test("Категории и теги на компьютере сменяют друг друга плавно", async ({ page }) => {
    await page.goto("/sections");
    await expect(page.getByRole("button", { name: /Действия с категорией «Супы»/ })).toBeVisible();
    await page.evaluate(() => {
        const { animate } = Element.prototype;
        Object.assign(window, { faded: [] });
        Element.prototype.animate = function (...args) {
            if (this.querySelector(":scope > section > h2")) (Reflect.get(window, "faded") as string[]).push(this.textContent ?? "");
            return animate.apply(this, args);
        };
    });
    await page.getByRole("button", { name: "Теги", exact: true }).click();
    await expect(page.getByRole("button", { name: /Действия с тегом «Быстро»/ })).toBeVisible();
    // Погасли категории и проявились теги
    const faded = await page.evaluate(() => Reflect.get(window, "faded") as string[]);
    expect(faded.some(text => text.includes("Супы"))).toBe(true);
    expect(faded.some(text => text.includes("Быстро"))).toBe(true);
});

test("Предпросмотр плавно сменяет форму и возвращает к ней", async ({ page }) => {
    await page.addInitScript(() => {
        const start = document.startViewTransition.bind(document);
        Object.assign(window, { transitions: 0 });
        document.startViewTransition = ((update: () => void) => {
            Object.assign(window, { transitions: Number(Reflect.get(window, "transitions")) + 1 });
            return start(update);
        }) as typeof document.startViewTransition;
    });
    await page.goto("/edit/r0");
    await page.getByRole("button", { name: "Предпросмотр" }).click();
    await expect(page.getByRole("heading", { name: "Предпросмотр" })).toBeVisible();
    await expect(page.locator('input[name="title"]')).toBeHidden();
    await page.goBack();
    await expect(page.locator('input[name="title"]')).toBeVisible();
    expect(await page.evaluate(() => Reflect.get(window, "transitions"))).toBe(2);
    await expect(page.locator("html")).not.toHaveAttribute("data-screen-change");
});
