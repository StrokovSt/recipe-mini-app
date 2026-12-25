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
            if (this.querySelector(":scope > div > section > h2")) (Reflect.get(window, "faded") as string[]).push(this.textContent ?? "");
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

test("Новые ингредиенты и шаги раздвигают список плавно, новая группа проявляется", async ({ page }) => {
    await page.goto("/edit/r0");
    // Страница проявилась: её собственная анимация сюда не попадёт
    await expect(page.locator("main > div").last()).toHaveCSS("opacity", "1");
    // Запоминаем, что и как анимируют: у раскрытия есть высота от нуля, у проявления только прозрачность
    await page.evaluate(() => {
        const { animate } = Element.prototype;
        const played: string[] = [];
        Object.assign(window, { played });
        Element.prototype.animate = function (...args) {
            const frames = args[0] as PropertyIndexedKeyframes;
            if (frames.height) played.push(`${this.tagName} раскрылся`);
            else if (this.querySelector("input[name$='.title']")) played.push("группа проявилась");
            return animate.apply(this, args);
        };
    });
    const takePlayed = () => page.evaluate(() => (Reflect.get(window, "played") as string[]).splice(0));
    const openTab = (name: string) => page.locator("main").getByRole("radio", { name }).click();

    await openTab("Ингредиенты");
    const field = page.getByLabel("Ингредиент", { exact: true }).last();
    await takePlayed();
    await field.fill("Перец 1 ч. л.");
    await field.press("Enter");
    await expect(page.getByRole("button", { name: "Изменить Перец" })).toBeVisible();
    expect(await takePlayed()).toEqual(["LI раскрылся"]);
    // Поле для следующего ингредиента остаётся в фокусе
    await expect(field).toBeFocused();

    await field.fill("Мука 300 г\nСахар 50 г\nСоль 5 г");
    await field.press("Enter");
    await expect(page.getByRole("button", { name: /Изменить Соль/ }).last()).toBeVisible();
    expect(await takePlayed()).toEqual(["LI раскрылся", "LI раскрылся", "LI раскрылся"]);

    await page.getByRole("button", { name: "Группа", exact: true }).last().click();
    expect(await takePlayed()).toEqual(["группа проявилась"]);

    await openTab("Приготовление");
    const steps = page.locator("main ol > li");
    const count = await steps.count();
    await takePlayed();
    await page.getByRole("button", { name: "Шаг", exact: true }).click();
    await expect(steps).toHaveCount(count + 1);
    expect(await takePlayed()).toEqual(["LI раскрылся"]);
});

test("Прежняя страница уходит быстро, новая появляется спокойно: экран не успевает опустеть", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForSelector("#splash", { state: "hidden" });
    await expect(page.locator("main > div").last()).toHaveCSS("opacity", "1");
    await page.evaluate(() => {
        const { animate } = Element.prototype;
        const fades: { to: number; duration: number }[] = [];
        Object.assign(window, { fades });
        Element.prototype.animate = function (...args) {
            const frames = args[0] as PropertyIndexedKeyframes;
            if (this.parentElement?.tagName === "MAIN" && Array.isArray(frames.opacity)) {
                fades.push({ to: Number(frames.opacity.at(-1)), duration: Number((args[1] as KeyframeAnimationOptions).duration) });
            }
            return animate.apply(this, args);
        };
    });
    await page.locator('footer [data-onboarding="sections"]').click();
    await expect(page).toHaveURL(/\/sections/);
    const takeFades = () => page.evaluate(() => Reflect.get(window, "fades") as { to: number; duration: number }[]);
    await expect.poll(async () => (await takeFades()).map(({ to }) => to)).toEqual([0, 1]);
    const fades = await takeFades();
    expect(fades[0].duration).toBeLessThanOrEqual(100);
    expect(fades[1].duration).toBeGreaterThan(200);
});

for (const { name, width, height, axis, steps } of [
    { name: "телефоне вбок", width: 390, height: 844, axis: "X", steps: [["sections", 1], ["add", -1], ["home", -1]] },
    { name: "компьютере вверх и вниз", width: 1440, height: 900, axis: "Y", steps: [["sections", 1], ["home", -1]] },
] as const) {
    test(`Страницы листаются на ${name}, в сторону своей кнопки в меню`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto("/");
        await page.waitForSelector("#splash", { state: "hidden" });
        await expect(page.locator("main > div").last()).toHaveCSS("opacity", "1");
        await page.evaluate(() => {
            const { animate } = Element.prototype;
            const moves: string[] = [];
            Object.assign(window, { moves });
            Element.prototype.animate = function (...args) {
                const { transform } = args[0] as PropertyIndexedKeyframes;
                if (this.parentElement?.tagName === "MAIN" && Array.isArray(transform)) moves.push(`${transform[0]} ${transform.at(-1)}`);
                return animate.apply(this, args);
            };
        });
        const takeMoves = () => page.evaluate(() => Reflect.get(window, "moves") as string[]);
        for (const [target, sign] of steps) {
            await page.evaluate(() => { (Reflect.get(window, "moves") as string[]).length = 0; });
            await page.locator(`[data-onboarding="${target}"]:visible`).first().click();
            await expect.poll(async () => (await takeMoves()).length).toBe(2);
            const [leaving, arriving] = await takeMoves();
            expect(leaving).toContain(`translate${axis}(${-26 * sign}px)`);
            expect(arriving).toBe(`translate${axis}(${44 * sign}px) translate${axis}(0px)`);
            await expect(page.locator("main > div").last()).toHaveCSS("transform", "none");
        }
    });
}
