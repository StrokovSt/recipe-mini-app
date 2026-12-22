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

for (const { name, width, height } of [{ name: "телефоне", width: 390, height: 844 }, { name: "планшете", width: 820, height: 1180 }, { name: "компьютере", width: 1440, height: 900 }]) {
    test(`Ряд выбранных фильтров на ${name} сворачивается без рывка в конце`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto("/?tag=t1");
        const chip = page.getByRole("button", { name: /^Убрать фильтр/ });
        await expect(chip).toBeVisible();
        const listTop = () => page.locator("h2", { hasText: /^Рецепты$/ }).evaluate(heading => heading.parentElement!.getBoundingClientRect().top);
        // Страница доехала до места после заставки
        await expect.poll(async () => {
            const top = await listTop();
            await page.waitForTimeout(200);
            return await listTop() - top;
        }).toBe(0);

        // Место списка в каждом кадре, пока ряд не исчезнет
        const steps = page.evaluate(() => new Promise<number[]>(resolve => {
            const list = [...document.querySelectorAll("h2")].find(item => item.textContent === "Рецепты")!.parentElement!;
            const tops: number[] = [];
            const read = () => {
                tops.push(list.getBoundingClientRect().top);
                if (document.querySelector("[aria-label^='Убрать фильтр']")) requestAnimationFrame(read);
                else resolve(tops);
            };
            read();
        }));
        await chip.click();
        const tops = await steps;
        expect(tops[0] - tops.at(-1)!).toBeGreaterThan(20);
        // Ряд уже свернулся, когда исчезает: список больше не сдвигается
        expect(tops.at(-2)! - tops.at(-1)!).toBeLessThan(1);
    });
}
