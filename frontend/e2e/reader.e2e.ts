import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Режим чтения: рецепт одной статьёй поверх своей страницы

const INGREDIENTS = ["Мука", "Молоко", "Яйца", "Сахар", "Масло", "Соль", "Дрожжи", "Ваниль"].map((name) => ({ name, amount: 100, unit: "g" }));
const STEPS = [1, 2, 3, 4, 5, 6].map((number) => ({
    text: `Шаг номер ${number}: замесите тесто, накройте полотенцем и оставьте в тёплом месте.`,
    images: number === 1 ? ["/api/img/1.svg"] : [],
}));
const RECIPE = {
    id: "r0", title: "Булочки с ванилью", description: "К утреннему чаю.", categoryId: "c2", category: { id: "c2", name: "Выпечка", iconName: "Bread" },
    source: "other", sourceUrl: "https://example.com/buns", media: [{ id: "m", type: "image", url: "/api/img/0.svg", order: 0 }], tags: [],
    ingredients: [{ title: null, items: INGREDIENTS }], steps: STEPS, servings: 4, prepTime: 20, cookTime: 30,
    calories: 320, protein: 8, fat: null, carbs: 50,
};

const open = async (page: Page, path = "/recipe/r0", recipe: object = {}) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.route("**/api/recipes/r0", (route) => route.fulfill({ json: { ...RECIPE, ...recipe } }));
    await page.route("**/api/recipes?*", (route) => route.fulfill({ json: [{ ...RECIPE, ...recipe }] }));
    await page.route("**/api/recipes", (route) => route.fulfill({ json: [{ ...RECIPE, ...recipe }] }));
    await page.goto(path);
    await page.waitForSelector("#splash", { state: "hidden" });
};
const read = (page: Page) => page.getByRole("button", { name: "Читать", exact: true }).click();
const reader = (page: Page) => page.getByRole("dialog", { name: RECIPE.title });
// Само окно без размера (всё внутри него fixed), поэтому открыто ли оно, видно по названию статьи
const expectOpen = (page: Page) => expect(reader(page).getByRole("heading", { level: 1 })).toBeVisible();
const expectClosed = (page: Page) => expect(reader(page)).toHaveCount(0);
const scrollTo = (page: Page, text: string) => reader(page).getByText(text).evaluate((element) => element.scrollIntoView({ block: "start" }));

test("«Читать» открывает статью, «Назад» возвращает к рецепту на то же место", async ({ page }) => {
    await open(page);
    const main = page.locator("main");
    await main.evaluate((element) => element.scrollTo(0, 60));
    await read(page);
    await expectOpen(page);
    await expect(reader(page).getByText("≈ На порцию: 320 ккал, белки 8 г, углеводы 50 г")).toBeVisible();
    await expect(reader(page).getByRole("link", { name: "Открыть оригинал: example.com" })).toHaveAttribute("href", RECIPE.sourceUrl);

    // Системная «Назад» закрывает статью, а не рецепт
    await page.goBack();
    await expectClosed(page);
    await expect(page).toHaveURL(/\/recipe\/r0$/);
    expect(await main.evaluate((element) => element.scrollTop)).toBe(60);

    // После перезагрузки статья открыта, кнопка в ней ведёт туда же
    await read(page);
    await page.reload();
    await reader(page).getByRole("button", { name: "Назад" }).click();
    await expectClosed(page);
    await expect(page).toHaveURL(/\/recipe\/r0$/);
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(RECIPE.title);
});

test("Открыли статью сразу по ссылке: «Назад» оставляет в рецепте", async ({ page }) => {
    await open(page, "/recipe/r0?read=1");
    await reader(page).getByRole("button", { name: "Назад" }).click();
    await expectClosed(page);
    await expect(page).toHaveURL(/\/recipe\/r0$/);
});

test("Порции и отметки общие с обычной страницей", async ({ page }) => {
    await open(page);
    await page.locator("main").getByText("Молоко").click();
    await read(page);
    await expect(reader(page).getByRole("checkbox", { name: /^Молоко/ })).toBeChecked();

    await reader(page).getByRole("button", { name: "Больше" }).click();
    await expect(reader(page).locator("output")).toHaveText("5 порций");
    await expect(reader(page).getByRole("checkbox", { name: "Мука — 125 г" })).toBeVisible();
    await reader(page).getByRole("button", { name: /Шаг номер 2/ }).click();

    await page.goBack();
    await expect(page.locator("main output")).toHaveText("5");
    await page.locator("main").getByRole("radio", { name: "Приготовление" }).click();
    await expect(page.locator("main").getByRole("button", { name: /Шаг номер 2/ })).toHaveAttribute("aria-pressed", "true");
});

test("Телефон: до ингредиентов из шагов один тап", async ({ page }) => {
    await open(page);
    await read(page);
    const pill = reader(page).getByRole("button", { name: "Ингредиенты" });
    // Список ещё на экране: кнопка к нему не нужна
    await expect(pill.locator("..")).toHaveCSS("opacity", "0");
    await scrollTo(page, "Шаг номер 3");
    await pill.click();

    const sheet = page.getByRole("dialog", { name: "Ингредиенты" });
    await sheet.getByText("Сахар").click();
    await expect(sheet.getByRole("checkbox", { name: /^Сахар/ })).toBeChecked();

    // «Назад» закрывает шторку, вторая — статью
    await page.goBack();
    await expect(sheet).toHaveCount(0);
    await expectOpen(page);
    await page.goBack();
    await expectClosed(page);
    await expect(page.locator("main").getByRole("checkbox", { name: /^Сахар/ })).toBeChecked();
});

test("Размер текста меняется сразу и запоминается", async ({ page }) => {
    await open(page);
    await read(page);
    const step = reader(page).getByText("Шаг номер 1");
    await expect(step).toHaveCSS("font-size", "18px");
    await reader(page).getByRole("button", { name: "Размер текста" }).click();
    await page.getByRole("radio", { name: "Очень крупный" }).click();
    await expect(step).toHaveCSS("font-size", "24px");

    await page.reload();
    await expect(step).toHaveCSS("font-size", "24px");
    // Строка длиннее экрана переносится, а не уезжает вбок
    const box = (await step.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390 - 16);
});

test("Окошко размера текста помещается целиком, без прокрутки", async ({ page }) => {
    await open(page);
    await read(page);
    for (const [width, height] of [[320, 640], [390, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await reader(page).getByRole("button", { name: "Размер текста" }).click();
        const sizes = page.getByRole("radiogroup", { name: "Размер текста" });
        await expect(sizes.getByRole("radio")).toHaveCount(6);
        expect(await sizes.evaluate(({ parentElement: panel }) => [panel!.scrollWidth - panel!.clientWidth, panel!.scrollHeight - panel!.clientHeight])).toEqual([0, 0]);
        await page.keyboard.press("Escape");
        await expect(sizes).toHaveCount(0);
    }
});

test("Конец статьи: внизу обычное поле, на компьютере ингредиенты слева стоят на месте", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const items = Array.from({ length: 40 }, (_, index) => ({ name: `Продукт ${index}`, amount: 1, unit: "pcs" }));
    await open(page, "/recipe/r0?read=1", { ingredients: [{ title: null, items }], steps: [...STEPS, ...STEPS, ...STEPS] });
    await expectOpen(page);
    const top = (await reader(page).locator("aside").boundingBox())!.y;
    await reader(page).locator("[data-autofocus]").evaluate((element) => element.scrollTo(0, element.scrollHeight));
    const gap = async () => {
        const { y, height } = (await reader(page).getByRole("article").boundingBox())!;
        return Math.round(page.viewportSize()!.height - y - height);
    };
    await expect.poll(gap).toBe(20);
    expect((await reader(page).locator("aside").boundingBox())!.y).toBe(top);
});

test("Фото шага открывается поверх статьи и возвращает в неё", async ({ page }) => {
    await open(page);
    await read(page);
    await reader(page).locator("li").getByRole("button", { name: "Открыть фото" }).click();
    const close = page.getByRole("button", { name: "Закрыть" });
    await expect(close).toBeVisible();
    await page.goBack();
    await expect(close).toBeHidden();
    await expectOpen(page);
});

test("Видео в статье открывается поверх её шапки", async ({ page }) => {
    await open(page, "/recipe/r0", { media: [...RECIPE.media, { id: "v", type: "video", url: "/api/video.mp4", order: 1 }] });
    await read(page);
    await reader(page).getByRole("button", { name: "Смотреть видео" }).click();
    await reader(page).getByRole("button", { name: "Закрыть" }).click();
    await expect(reader(page).getByRole("button", { name: "Смотреть видео" })).toBeVisible();
    await reader(page).getByRole("button", { name: "Назад" }).click();
    await expectClosed(page);
});

test("В рецепте без ингредиентов и шагов читать нечего", async ({ page }) => {
    await open(page, "/recipe/r0", { ingredients: [], steps: [] });
    await expect(page.getByRole("button", { name: "Действия с рецептом" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Читать" })).toHaveCount(0);
});

test.describe("Компьютер", () => {
    test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

    test("Ингредиенты остаются рядом с шагами, Esc закрывает по одному", async ({ page }) => {
        await open(page);
        await read(page);
        const salt = reader(page).getByText("Соль");
        const before = await salt.boundingBox();

        // Фокус уже в тексте: листается с клавиатуры
        await page.keyboard.press("End");
        await expect(reader(page).getByText("Шаг номер 6")).toBeInViewport();
        expect(await salt.boundingBox()).toEqual(before);

        await reader(page).getByRole("button", { name: "Размер текста" }).click();
        await expect(page.getByRole("radiogroup")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByRole("radiogroup")).toBeHidden();
        await expectOpen(page);
        await page.keyboard.press("Escape");
        await expectClosed(page);
    });
});

test.describe("Планшет", () => {
    test.use({ viewport: { width: 820, height: 1180 } });

    test("После чтения фильтр коллекции на месте", async ({ page }) => {
        await open(page, "/recipe/r0?category=c2");
        await read(page);
        await expectOpen(page);
        await reader(page).getByRole("button", { name: "Назад" }).click();
        await expectClosed(page);
        await expect(page).toHaveURL(/\/recipe\/r0\?category=c2$/);
    });
});
