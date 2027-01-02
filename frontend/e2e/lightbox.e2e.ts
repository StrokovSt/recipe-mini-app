import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Тесты изображают телефон, а браузер на Windows после быстрого свайпа крутит ленту по-своему.
// В Chromium 153 он при этом иногда застревает между фото, на телефоне такого режима нет
test.use({ launchOptions: { args: ["--disable-features=ExperimentalFlingAnimation"] } });

const COLORS = ["#c0392b", "#27ae60", "#2980b9"];
const PHOTOS = COLORS.map((_, index) => `/api/photo/${index}.svg`);
// Миниатюра и большое фото — один адрес: тормозим только второй запрос, если тест просит
const picture = (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="${color}"/><circle cx="600" cy="400" r="300" fill="#fff"/></svg>`;

const openRecipe = async (page: Page, animations = false) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations });
    await page.route("**/api/photo/*.svg", async route => {
        const color = COLORS[Number(/(\d)\.svg/.exec(route.request().url())?.[1])];
        await route.fulfill({ contentType: "image/svg+xml", body: picture(color) });
    });
    await page.route("**/api/recipes/r0", async route => {
        await route.fulfill({ json: {
            id: "r0", title: "Рагу", category: { id: "c1", name: "Горячее" }, media: [], tags: [], servings: 2,
            ingredients: [{ title: null, items: [{ name: "Морковь", amount: 1, unit: "pcs" }] }],
            steps: [{ text: "Нарежьте овощи", images: PHOTOS }], calories: null, protein: null, fat: null, carbs: null,
        } });
    });
    await page.goto("/recipe/r0");
    await page.waitForSelector("#splash", { state: "hidden" });
    await page.locator("main").getByRole("radio", { name: "Приготовление" }).click();
    await expect(thumb(page, 0)).toBeVisible();
    await page.waitForTimeout(animations ? 700 : 0);
};
const thumb = (page: Page, index: number) => page.locator(`main img[src*="photo/${index}.svg"]`);
const dialog = (page: Page) => page.getByRole("dialog");
const photo = (page: Page, index: number) => dialog(page).locator("[data-photo]").nth(index);
// Какое фото сейчас посередине экрана
const expectShown = (page: Page, index: number) => expect.poll(async () => {
    const box = await photo(page, index).boundingBox();
    return box && Math.round(box.x + box.width / 2 - (page.viewportSize()?.width ?? 0) / 2);
}).toBe(0);

// Настоящий палец: браузер сам решает, листать ленту или отдать движение странице
const drag = async (page: Page, dx: number, dy: number, { steps = 10, pause = 0 } = {}) => {
    const session = await page.context().newCDPSession(page);
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
    const at = (part: number) => [{ x: width / 2 + dx * part, y: height / 2 + dy * part }];
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    for (let step = 1; step <= steps; step++) {
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step / steps) });
        await page.waitForTimeout(16);
    }
    await page.waitForTimeout(pause);
    return () => session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};

// Место фото в каждом кадре, пока идёт действие
const filmPhoto = (page: Page, index: number) => page.evaluate(async item => {
    const frames: { x: number; y: number; width: number; opacity: number }[] = [];
    const start = performance.now();
    while (performance.now() - start < 700) {
        const node = document.querySelectorAll<HTMLElement>("[role=dialog] [data-photo]")[item];
        if (node) {
            const { x, y, width, height } = node.getBoundingClientRect();
            frames.push({ x: x + width / 2, y: y + height / 2, width, opacity: Number(getComputedStyle(node).opacity) });
        }
        await new Promise(requestAnimationFrame);
    }
    return frames;
}, index);

test("Фото вырастает из своей миниатюры и возвращается в неё", async ({ page }) => {
    await openRecipe(page, true);
    const from = await thumb(page, 1).boundingBox();
    if (!from) throw new Error("нет миниатюры");
    const center = { x: from.x + from.width / 2, y: from.y + from.height / 2 };

    const opening = filmPhoto(page, 1);
    await thumb(page, 1).click();
    const opened = await opening;
    expect(Math.abs(opened[0].x - center.x)).toBeLessThan(40);
    expect(Math.abs(opened[0].y - center.y)).toBeLessThan(40);
    expect(opened.at(-1)?.x).toBeCloseTo(195, 0);
    expect(opened.at(-1)?.width).toBeGreaterThan(300);

    const closing = filmPhoto(page, 1);
    const neighbour = filmPhoto(page, 0);
    await dialog(page).getByRole("button", { name: "Закрыть" }).click();
    const closed = await closing;
    const last = closed.at(-1);
    expect(Math.abs((last?.x ?? 0) - center.x)).toBeLessThan(30);
    expect(Math.abs((last?.y ?? 0) - center.y)).toBeLessThan(30);
    // Соседнее фото так и осталось за краем экрана
    expect((await neighbour).every(({ x, width }) => x + width / 2 < 0)).toBe(true);
    // Летит, а не гаснет на месте: на полпути фото ещё видно
    expect(closed.filter(({ y, opacity }) => Math.abs(y - 422) > 20 && opacity > 0.9).length).toBeGreaterThan(2);
    await expect(dialog(page)).toHaveCount(0);
});

test("Фото листается пальцем, стрелками и точками", async ({ page }) => {
    await openRecipe(page);
    await thumb(page, 0).click();
    await expectShown(page, 0);

    await (await drag(page, -250, 0))();
    await expectShown(page, 1);
    await expect(dialog(page).getByRole("button", { name: "2", exact: true })).toHaveAttribute("aria-current", "true");

    await page.keyboard.press("ArrowRight");
    await expectShown(page, 2);
    await dialog(page).getByRole("button", { name: "1", exact: true }).click();
    await expectShown(page, 0);
    await expect(dialog(page).getByRole("button", { name: "Предыдущее" })).toBeHidden();
});

test("Два быстрых нажатия на стрелку листают на два фото", async ({ page }) => {
    await openRecipe(page, true);
    await thumb(page, 0).click();
    await page.waitForTimeout(400);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expectShown(page, 2);
});

for (const [name, dy] of [["вниз", 200], ["вверх", -200]] as const) {
    test(`Фото закрывается, если потянуть его ${name}`, async ({ page }) => {
        await openRecipe(page, true);
        await thumb(page, 0).click();
        await page.waitForTimeout(400);
        const release = await drag(page, 0, dy, { pause: 150 });
        // Фото едет за пальцем
        const box = await photo(page, 0).boundingBox();
        expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) / 2 - 422 - dy)).toBeLessThan(15);
        await release();
        await expect(dialog(page)).toHaveCount(0);
        await expect(page).toHaveURL(/recipe\/r0$/);
    });
}

test("Потянули чуть-чуть и отпустили: фото возвращается на место", async ({ page }) => {
    await openRecipe(page, true);
    await thumb(page, 0).click();
    await page.waitForTimeout(400);
    const release = await drag(page, 0, 60, { pause: 150 });
    await release();
    await page.waitForTimeout(400);
    await expect(photo(page, 0)).toBeVisible();
    const box = await photo(page, 0).boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0) / 2).toBeCloseTo(422, 0);
});

test("Пока большое фото качается, видна миниатюра и кружок загрузки", async ({ page }) => {
    await openRecipe(page);
    // Большая копия отличается от миниатюры только адресом, а в тесте он один: задерживаем повторную загрузку
    await page.evaluate(() => {
        const observer = new MutationObserver(() => {
            for (const image of document.querySelectorAll<HTMLImageElement>("[role=dialog] img:not([data-slow])")) {
                image.dataset.slow = "";
                image.src = `/api/slow/${image.src.slice(-5)}`;
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    });
    let answer = () => {};
    const isAnswered = new Promise<void>(resolve => { answer = resolve; });
    await page.route("**/api/slow/*.svg", async route => {
        await isAnswered;
        await route.fulfill({ contentType: "image/svg+xml", body: picture("#8e44ad") });
    });

    await thumb(page, 1).click();
    await expect(photo(page, 1).getByRole("status")).toBeVisible();
    const size = await photo(page, 1).boundingBox();
    expect(size?.width).toBeGreaterThan(300);
    expect(await photo(page, 1).evaluate(node => node.style.backgroundImage)).toContain("photo/1.svg");
    answer();
    await expect(photo(page, 1).getByRole("status")).toBeHidden();
    // Фото встало на место миниатюры и не изменило размер
    expect(await photo(page, 1).boundingBox()).toEqual(size);
});
