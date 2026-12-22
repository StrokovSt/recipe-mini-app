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

test("Предпросмотр плавно сменяет форму и возвращает к ней, ничего не мигает", async ({ page }) => {
    // Как складываются снимки экрана в каждом переходе. Без plus-lighter в середине бледнеет вся страница,
    // а прежний снимок обложки двоится с новой: она другой высоты
    await page.addInitScript(() => {
        const blends: string[] = [];
        Object.assign(window, { blends });
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = ((update: () => void) => {
            const transition = start(update);
            void transition.ready.then(() => {
                const get = (name: string) => getComputedStyle(document.documentElement, `::view-transition-${name}`);
                blends.push([get("old(root)").mixBlendMode, get("new(root)").mixBlendMode, get("old(screen-shared)").display].join(" "));
            }, () => undefined);
            return transition;
        }) as typeof document.startViewTransition;
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/edit/r0");
    const preview = page.getByRole("button", { name: "Предпросмотр" });
    const toForm = page.getByRole("button", { name: "Продолжить редактирование" });
    const title = page.locator('input[name="title"]');
    const takeBlends = () => page.evaluate(() => (Reflect.get(window, "blends") as string[]).splice(0));
    await preview.click();
    await expect(page.getByRole("heading", { name: "Предпросмотр" })).toBeVisible();
    await expect(title).toBeHidden();
    await expect.poll(takeBlends).toEqual(["plus-lighter plus-lighter none"]);
    await page.goBack();
    await expect(title).toBeVisible();
    await expect.poll(takeBlends).toEqual(["plus-lighter plus-lighter none"]);

    // Новый переход раньше, чем закончился прошлый
    await preview.click();
    await toForm.click();
    await preview.click();
    await expect(page.getByRole("heading", { name: "Предпросмотр" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-screen-change");
    // Обложка стоит во всю высоту, а не осталась на полпути
    const cover = page.locator("[data-screen-shared]:visible");
    await expect.poll(() => cover.evaluate(el => el.parentElement!.clientHeight - el.clientHeight)).toBe(0);
});
