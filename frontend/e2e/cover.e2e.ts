import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

type Box = { left: number; top: number; width: number; height: number };

const card = (page: Page) => page.locator("main a[href^='/recipe/r3']");
// Обложка в самом рецепте: плашка источника есть только на ней
const HERO = "main [data-recipe-cover]:has([data-recipe-source])";
const box = (page: Page, selector: string) => page.locator(selector).evaluate((element): Box => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return { left, top, width, height };
});

// Откуда и куда едет обложка в каждом переходе, null — переход без обложки
const watchFlights = (page: Page) => page.addInitScript(() => {
    const flights: unknown[] = [];
    Object.assign(window, { flights });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((update: () => void) => {
        const transition = start(update);
        void transition.ready.then(() => {
            const flight = document.getAnimations().map(({ effect }) => effect as KeyframeEffect)
                .find(({ pseudoElement }) => pseudoElement === "::view-transition-group(recipe-cover)");
            const toBox = ({ transform, width, height }: ComputedKeyframe) => {
                const { e, f } = new DOMMatrix(String(transform));
                return { left: e, top: f, width: parseFloat(String(width)), height: parseFloat(String(height)) };
            };
            flights.push(flight ? flight.getKeyframes().map(toBox) : null);
        });
        return transition;
    }) as typeof document.startViewTransition;
});
const takeFlights = (page: Page) => page.evaluate(() => (Reflect.get(window, "flights") as (Box[] | null)[]).splice(0));

const expectFlight = async (page: Page, from: Box, to: Box) => {
    let flights: (Box[] | null)[] = [];
    await expect.poll(async () => (flights = await takeFlights(page)).length).toBe(1);
    [from, to].forEach((expected, index) => {
        for (const side of ["left", "top", "width", "height"] as const) {
            expect(Math.abs(flights[0]![index][side] - expected[side]), `${side} кадра ${index}`).toBeLessThan(2);
        }
    });
    await expect(page.locator("html")).not.toHaveAttribute("data-recipe-transition");
};

// Код остальных страниц качается после первого действия. Ждём его, чтобы проверять сам переход
const openHome = async (page: Page) => {
    await page.goto("/");
    await page.waitForSelector("#splash", { state: "hidden" });
    const code = page.waitForResponse(response => response.url().includes("/pages/AboutPage/ui/AboutPage.tsx"));
    await page.keyboard.press("Shift");
    await code;
    await page.waitForLoadState("networkidle");
};

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
});

for (const { name, width, height } of [
    { name: "телефоне", width: 390, height: 844 },
    { name: "планшете стоя", width: 820, height: 1180 },
    { name: "компьютере", width: 1440, height: 900 },
]) {
    test(`Обложка на ${name} вырастает из карточки и возвращается в неё`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await watchFlights(page);
        await mockApi(page, { animations: true });
        await openHome(page);

        await card(page).scrollIntoViewIfNeeded();
        const onCard = await box(page, "main a[href^='/recipe/r3'] img");
        await card(page).click();
        await expect(page.locator(HERO)).toBeVisible();
        const onPage = await box(page, HERO);
        await expectFlight(page, onCard, onPage);

        await page.goBack();
        await expect(card(page)).toBeVisible();
        // Карточка на том же месте, что и до открытия
        expect(await box(page, "main a[href^='/recipe/r3'] img")).toEqual(onCard);
        await expectFlight(page, onPage, onCard);
    });
}

test("Телефон: шапка становится прозрачной чуть позже вылета обложки и заканчивает вместе с ней", async ({ page }) => {
    await page.addInitScript(() => {
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = ((update: () => void) => {
            const transition = start(update);
            void transition.ready.then(() => {
                const times = (isWanted: (effect: KeyframeEffect) => boolean) => document.getAnimations()
                    .filter(({ effect }) => isWanted(effect as KeyframeEffect))
                    .map(({ effect }) => [effect!.getComputedTiming().delay, effect!.getComputedTiming().endTime]);
                Object.assign(window, { times: {
                    cover: times(({ pseudoElement }) => pseudoElement === "::view-transition-group(recipe-cover)"),
                    // Прежняя и новая шапка сменяются с одной скоростью, иначе посередине она просвечивает
                    snapshots: times(({ pseudoElement }) => /-(old|new)\(page-header\)/.test(pseudoElement ?? "")),
                    header: times(({ pseudoElement, target }) => pseudoElement === "::before" && !!target?.matches("#root > header")),
                } });
            });
            return transition;
        }) as typeof document.startViewTransition;
    });
    await mockApi(page, { animations: true });
    await openHome(page);
    await card(page).click();
    await expect.poll(() => page.evaluate(() => Reflect.get(window, "times"))).toEqual({ cover: [[0, 400]], snapshots: [[0, 240], [0, 240]], header: [[90, 400]] });
});

test("Телефон: с нажатия и до вылета обложки шапка не меняется, карточки сквозь неё не видны", async ({ page }) => {
    await mockApi(page);
    await page.goto("/");
    await page.waitForSelector("#splash", { state: "hidden" });
    // Под шапкой край фото: без размытия он виден
    await page.locator("main").evaluate(main => { main.scrollTop = 150; });
    // Самый резкий перепад между соседними точками шапки, правее логотипа
    const readEdge = async () => {
        const picture = (await page.screenshot({ clip: { x: 170, y: 4, width: 90, height: 60 } })).toString("base64");
        return page.evaluate(async data => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const context = Object.assign(document.createElement("canvas"), { width: 90, height: 60 }).getContext("2d")!;
            context.drawImage(image, 0, 0);
            const { data: pixels } = context.getImageData(0, 0, 90, 60);
            let step = 0;
            for (let i = 4; i < pixels.length; i += 4) if ((i / 4) % 90) step = Math.max(step, Math.abs(pixels[i] - pixels[i - 4]));
            return step;
        }, picture);
    };
    // С размытием перепад около 5, без него — 16
    await expect.poll(readEdge).toBeLessThan(9);
    await page.evaluate(() => { document.documentElement.dataset.recipeTransition = "open"; });
    expect(await readEdge()).toBeLessThan(9);
});

test("Первый рецепт после запуска открывается с перелётом обложки, хотя нажатие было первым действием", async ({ page }) => {
    await watchFlights(page);
    await mockApi(page, { animations: true });
    const code = page.waitForResponse(response => response.url().includes("/pages/RecipePage/ui/RecipePage.tsx"));
    await page.goto("/");
    await page.waitForSelector("#splash", { state: "hidden" });
    await code;
    await page.waitForLoadState("networkidle");
    await card(page).click();
    await expect.poll(async () => (await takeFlights(page)).filter(Boolean).length).toBe(1);
});

test("Двойное нажатие открывает рецепт один раз", async ({ page }) => {
    await mockApi(page, { animations: true });
    await openHome(page);
    await card(page).dblclick();
    await expect(page).toHaveURL(/\/recipe\/r3/);
    await expect(page.locator("html")).not.toHaveAttribute("data-recipe-transition");
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
});

test("Нажатие во время перехода не теряется", async ({ page }) => {
    await mockApi(page, { animations: true });
    await openHome(page);
    await card(page).click();
    // Обложка ещё летит, а «Назад» уже нажали
    await page.getByRole("button", { name: "Назад" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(card(page)).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-recipe-transition");
});

test("Возврат, который показал сам браузер, второй раз не показывается", async ({ page }) => {
    // Свайп назад на iPhone: страницу уже сдвинул браузер, обложка за ней не летит
    await page.addInitScript(() => Object.defineProperty(PopStateEvent.prototype, "hasUAVisualTransition", { get: () => true }));
    await watchFlights(page);
    await mockApi(page, { animations: true });
    await openHome(page);
    await card(page).click();
    await expect.poll(async () => (await takeFlights(page)).length).toBe(1);
    await expect(page.locator("html")).not.toHaveAttribute("data-recipe-transition");
    await page.goBack();
    await expect(card(page)).toBeVisible();
    await expect.poll(() => takeFlights(page)).toEqual([null]);
});

test("На лежащем планшете рецепт открывается рядом со списком без перехода", async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await watchFlights(page);
    await mockApi(page, { animations: true });
    await openHome(page);
    await card(page).click();
    await expect(card(page)).toHaveAttribute("aria-current", "true");
    expect(await takeFlights(page)).toEqual([]);
});

test("С выключенными анимациями обложка не летит", async ({ page }) => {
    await watchFlights(page);
    await mockApi(page);
    await openHome(page);
    await card(page).click();
    await expect(page.locator(HERO)).toBeVisible();
    await page.goBack();
    await expect(card(page)).toBeVisible();
    expect(await takeFlights(page)).toEqual([]);
});

test("Браузер без View Transitions открывает рецепт обычным переходом", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Document.prototype, "startViewTransition", { value: undefined }));
    await mockApi(page, { animations: true });
    await openHome(page);
    await card(page).click();
    await expect(page.locator(HERO)).toBeVisible();
    await expect(page.locator("main > div").last()).toHaveCSS("opacity", "1");
    await page.goBack();
    await expect(card(page)).toBeVisible();
    await expect(page.locator("main > div").last()).toHaveCSS("opacity", "1");
});
