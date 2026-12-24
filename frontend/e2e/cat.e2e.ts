import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Живой котик: один холст на всё приложение. Остальные тесты идут без анимаций, там вместо него картинка
const canvas = (page: Page) => page.locator("canvas");

const open = async (page: Page, path: string, { animations = true } = {}) => {
    await page.addInitScript(on => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", on ? "on" : "off");
    }, animations);
    await mockApi(page, { animations });
    await page.goto(path);
    await expect(page.locator("#splash")).toHaveCount(0);
};

// Переход внутри приложения: при открытии по ссылке загрузку закрывает заставка
const go = (page: Page, path: string) => page.evaluate(to => {
    history.pushState(null, "", to);
    dispatchEvent(new PopStateEvent("popstate"));
}, path);

// Черновики отвечают, когда скажут, и тем, чем скажут
const holdDrafts = async (page: Page) => {
    let release = () => {};
    let answer: object = { json: [] };
    await page.route("**/api/drafts", async route => {
        await new Promise<void>(resolve => { release = resolve; });
        await route.fulfill(answer);
    });
    return (next: object) => {
        answer = next;
        release();
    };
};

const catBox = (page: Page) => canvas(page).evaluate(el => {
    const { x, y, width } = el.getBoundingClientRect();
    return [x, y, width].map(value => Math.round(value * 10) / 10);
});

test("Загрузка, ошибка, «Повторить» и сообщение: один котик на одном и том же месте", async ({ page }) => {
    await open(page, "/settings");
    const answer = await holdDrafts(page);
    await go(page, "/add/drafts");
    await expect(page.locator('[data-cat="read"]')).toBeVisible();
    await expect(canvas(page)).toBeVisible();
    // Живой котик заменил картинку, а не встал рядом
    await expect(page.locator("[data-cat] img")).toHaveCount(0);
    const place = await catBox(page);

    answer({ status: 404, json: {} });
    await expect(page.getByRole("button", { name: "Повторить" })).toBeVisible();
    await expect(page.locator('[data-cat="read"]')).toHaveCount(0);
    expect(await catBox(page)).toEqual(place);

    await page.getByRole("button", { name: "Повторить" }).click();
    await expect(page.locator('[data-cat="read"]')).toBeVisible();
    expect(await catBox(page)).toEqual(place);

    answer({ json: [] });
    await expect(page.getByText("Черновиков нет")).toBeVisible();
    await expect(canvas(page)).toHaveCount(1);
    expect(await catBox(page)).toEqual(place);

    // Дальше котик никому не нужен: он уходит, а страница его не ждёт
    await page.getByRole("link", { name: "Коллекция" }).click();
    await expect(page.locator("[data-card]").first()).toBeVisible();
    await expect(canvas(page)).toHaveCount(0);
});

for (const [width, height] of [[390, 844], [1440, 900]]) {
    test(`Волна от захлопнутой книжки открывает страницу, внутри ничего не сдвигается: ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, "/settings");
        let release = () => {};
        const pending = new Promise<void>(resolve => { release = resolve; });
        await page.route("**/api/recipes/r2", async route => {
            await pending;
            await route.fallback();
        });
        await go(page, "/recipe/r2");
        await expect(canvas(page)).toBeVisible();
        const content = page.locator("main > div").last();
        // На телефоне и планшете волна открывает всю страницу вместе с краями обложки, на компьютере — содержимое
        const revealed = width < 1200 ? page.locator("main").last() : content;
        // Останавливаем волну на середине
        const wave = revealed.evaluate(el => new Promise<boolean>(resolve => {
            const wait = () => {
                const [found] = el.getAnimations().filter(({ effect }) =>
                    effect instanceof KeyframeEffect && effect.getKeyframes().some(frame => "maskSize" in frame));
                if (!found) return requestAnimationFrame(wait);
                found.pause();
                found.currentTime = 300;
                Object.assign(window, { wave: found });
                resolve(getComputedStyle(el).maskImage.includes("radial-gradient"));
            };
            wait();
        }));
        release();
        expect(await wave).toBe(true);
        // Котик уже рассыпается, но частицы ещё летят
        await expect(canvas(page).last()).toBeVisible();
        await expect(content).toHaveCSS("opacity", "1");
        const places = () => content.evaluate(el => [...el.querySelectorAll("*")].map(item => {
            const { x, y, width: itemWidth } = item.getBoundingClientRect();
            return [x, y, itemWidth].map(Math.round);
        }));
        const during = await places();
        await page.evaluate(() => (Reflect.get(window, "wave") as Animation).finish());
        await expect(revealed).toHaveCSS("mask-image", "none");
        expect(await places()).toEqual(during);
    });
}

test("Открытка не гаснет и не дёргается, когда загрузка сменяется ошибкой, и уходит вместе с котиком", async ({ page }) => {
    await open(page, "/settings");
    const answer = await holdDrafts(page);
    await go(page, "/add/drafts");
    const card = page.locator("[data-card-paper]");
    await expect(canvas(page)).toBeVisible();
    await expect(card).toHaveCSS("opacity", "1");

    // Самая бледная открытка за всё время (0 — в каком-то кадре её не было совсем) и насколько сдвигался её верх
    const watch = page.evaluate(() => new Promise<{ palest: number; shift: number }>(resolve => {
        const start = performance.now();
        const tops: number[] = [];
        let palest = 1;
        const check = () => {
            const el = document.querySelector("[data-card-paper]");
            palest = Math.min(palest, el ? Number(getComputedStyle(el).opacity) : 0);
            if (el) tops.push(el.getBoundingClientRect().y);
            if (performance.now() - start < 1500) requestAnimationFrame(check);
            else resolve({ palest, shift: Math.max(...tops) - Math.min(...tops) });
        };
        check();
    }));
    answer({ status: 404, json: {} });
    await expect(page.getByRole("button", { name: "Повторить" })).toBeVisible();
    const { palest, shift } = await watch;
    expect(palest).toBe(1);
    expect(shift).toBeLessThan(1);
    await expect(card).toHaveCount(1);

    // От хлопка вместо бумаги летят её частицы: второй холст живёт, пока их не унесёт
    await page.getByRole("link", { name: "Коллекция" }).click();
    await expect(canvas(page)).toHaveCount(2);
    await expect(card).toHaveCSS("opacity", "0");
    await expect(canvas(page)).toHaveCount(0);
    await expect(card).toHaveCount(0);
});

test("Быстрая загрузка проходит без котика", async ({ page }) => {
    await open(page, "/settings");
    await page.evaluate(() => {
        Object.assign(window, { cats: 0 });
        new MutationObserver(() => {
            if (document.querySelector("[data-cat], canvas")) Object.assign(window, { cats: 1 });
        }).observe(document.body, { childList: true, subtree: true });
    });
    await page.route("**/api/drafts", async route => {
        await new Promise(resolve => setTimeout(resolve, 150));
        await route.fallback();
    });
    await go(page, "/add/drafts");
    await expect(page.locator("main")).toContainText("Том ям");
    expect(await page.evaluate(() => Reflect.get(window, "cats"))).toBe(0);
});

test("Котик прокручивается вместе с блоком внутри страницы", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await open(page, "/add");
    await page.route("**/api/imports*", route => route.request().method() === "POST" ? undefined : route.fallback());
    await page.getByRole("textbox").first().fill("https://example.com/recipe");
    await page.getByRole("button", { name: "Распознать" }).click();
    await expect(canvas(page)).toBeVisible();

    const gap = () => page.evaluate(() => {
        const place = document.querySelector("[data-cat]")!.getBoundingClientRect();
        return Math.round(document.querySelector("canvas")!.getBoundingClientRect().y - place.y);
    });
    const before = await gap();
    await page.locator("main").evaluate(main => main.scrollBy(0, 120));
    await expect(page.locator("[data-cat] canvas")).toHaveCount(1);
    expect(Math.abs(await gap() - before)).toBeLessThanOrEqual(1);
});

test("Без анимаций — неподвижный котик с той же эмоцией", async ({ page }) => {
    await open(page, "/nowhere", { animations: false });
    const picture = page.locator('[data-cat="lost"] img');
    await expect(picture).toBeVisible();
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(canvas(page)).toHaveCount(0);
});

test("Браузер без WebGL показывает неподвижного котика", async ({ page }) => {
    await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
    });
    await open(page, "/nowhere");
    await expect(page.locator('[data-cat="lost"] img')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.locator('[data-cat="lost"] img')).toBeVisible();
    await expect(canvas(page)).toHaveCount(0);
});

test("Видеокарта забрала холст: на месте котика картинка", async ({ page }) => {
    await open(page, "/nowhere");
    await expect(canvas(page)).toBeVisible();
    await canvas(page).evaluate((el: HTMLCanvasElement) => el.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
    await expect(page.locator('[data-cat="lost"] img')).toBeVisible();
    await expect(canvas(page)).toHaveCount(0);
});

for (const { name, viewport } of [
    { name: "Телефон", viewport: { width: 390, height: 844 } },
    { name: "Планшет", viewport: { width: 820, height: 1180 } },
]) {
    test(`${name}: рецепт сохраняется — на экране только котик, без шапки и кнопок формы`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await open(page, "/edit/r1");
        let fail = () => {};
        await page.route("**/api/recipes/r1", async route => {
            if (route.request().method() === "GET") return route.fallback();
            await new Promise<void>(resolve => { fail = resolve; });
            await route.fulfill({ status: 500, json: {} });
        });

        const title = page.locator("#root > header h1");
        const save = page.getByRole("button", { name: "Сохранить изменения" });
        // Прозрачными становятся не сами надпись и кнопка, а шапка и плашка, в которых они лежат
        const opacityOf = (item: typeof title) => () => item.evaluate(el => {
            let opacity = 1;
            for (let node: Element | null = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
            return opacity;
        });
        await expect.poll(opacityOf(title)).toBe(1);

        await save.click();
        await expect(page.locator('[data-cat="read"]')).toBeVisible();
        await expect.poll(opacityOf(title)).toBe(0);
        await expect.poll(opacityOf(save)).toBe(0);
        // Форма под котиком длиннее экрана, но полосы прокрутки не видно
        await expect(page.locator("main")).toHaveCSS("overflow-y", "hidden");

        // Не сохранилось: форма возвращается вместе с шапкой и кнопкой
        fail();
        await page.getByRole("dialog", { name: "Рецепт не сохранён" }).getByRole("button", { name: "Закрыть" }).click();
        await expect.poll(opacityOf(title)).toBe(1);
        await expect.poll(opacityOf(save)).toBe(1);
        await expect(page.locator("main")).toHaveCSS("overflow-y", "auto");
    });
}
