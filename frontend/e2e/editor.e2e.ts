import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const youtube = "https://www.youtube.com/shorts/M7lc1UVf-VE";
const movie = "https://example.org/video.mp4";
const photo = "https://example.org/photo.png";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const image = { name: "step.png", mimeType: "image/png", buffer: png };
const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page) => page.getByLabel("Ингредиент", { exact: true }).last();
// На компьютере разделы — вкладки над полями, уже — кнопки
const openSection = (page: Page, name: string) => page.viewportSize()!.width < 1200
    ? btn(page, name).click()
    : page.locator("main").getByRole("radio", { name }).click();
const save = (page: Page) => page.locator('button[form][type="submit"]:visible').last();

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
    await page.route("https://i.ytimg.com/**", route => route.fulfill({ body: png, contentType: "image/png" }));
    await page.route("https://www.youtube-nocookie.com/**", route => route.fulfill({ body: "<button>Play</button>", contentType: "text/html" }));
    await page.route(photo, route => route.fulfill({ body: png, contentType: "image/png" }));
    await page.route(movie, route => route.fulfill({ body: "", contentType: "video/mp4" }));
    await page.route("**/api/upload", route => {
        const video = route.request().postDataJSON().mimeType.startsWith("video/");
        return route.fulfill({ json: { url: video ? movie : photo, type: video ? "video" : "image" } });
    });
});

for (const [width, height] of [[390, 844], [900, 1120], [1600, 1000]]) {
    test.describe(`Редактор ${width}`, () => {
        test.use({ viewport: { width, height }, hasTouch: width < 1200, isMobile: width < 768 });

        test("Создание, переходы внутри формы, фото, проверка и сохранение", async ({ page }) => {
            const writes: unknown[] = [];
            const drafts: unknown[] = [];
            await page.route(/\/api\/drafts(\/draft1)?$/, route => {
                if (route.request().method() === "GET") return route.fallback();
                drafts.push(route.request().postDataJSON());
                return route.fulfill({ json: { id: "draft1" } });
            });
            await page.route("**/api/recipes", route => {
                if (route.request().method() !== "POST") return route.fallback();
                writes.push(route.request().postDataJSON());
                return route.fulfill({ json: { ...route.request().postDataJSON(), id: "r1", category: { id: "c0", name: "Разное" }, tags: [] } });
            });
            await page.goto("/add/form");
            if (width > 390) {
                const side = await page.locator("main aside").boundingBox();
                const main = await page.locator("main aside + div").boundingBox();
                expect(side!.y).toBeCloseTo(main!.y, 0);
                expect(side!.x + side!.width).toBeLessThan(main!.x);
            }
            // Без названия кнопка активна и показывает, чего не хватает
            await save(page).click();
            await expect(page.getByText("Название обязательно")).toBeVisible();
            await btn(page, "Добавить видео").click();
            const dialog = page.getByRole("dialog");
            await dialog.locator('input[type="url"]').fill("example");
            await expect(btn(page, "Прикрепить")).toBeDisabled();
            await dialog.locator('input[type="url"]').fill(youtube);
            await btn(page, "Прикрепить").click();
            await expect(dialog).toHaveCount(0);
            await btn(page, "Смотреть видео").click();
            await expect(dialog.locator("iframe")).toHaveAttribute("src", /embed\/M7lc1UVf-VE/);
            await dialog.getByRole("button", { name: "Закрыть" }).click();
            await page.locator('input[name="title"]').fill("Рамен");
            const isDesktop = width >= 1200;
            await (isDesktop ? openSection(page, "Ингредиенты") : btn(page, "Следующее · Ингредиенты").click());
            await field(page).fill("Яйцо 2 шт.");
            await (isDesktop ? openSection(page, "Приготовление") : btn(page, "Следующее · Приготовление").click());
            await page.locator('main input[accept="image/*"][multiple]').first().setInputFiles(Array(6).fill(image));
            await expect(page.getByRole("alert")).toContainText("До 5 фото");
            await page.locator('main input[accept="image/*"][multiple]').first().setInputFiles([image, image]);
            await expect(btn(page, "Фото 2")).toBeVisible();
            // Галочку не нажимали: строка добавилась сама при переходе
            await openSection(page, "Ингредиенты");
            await expect(btn(page, "Изменить Яйцо")).toContainText("2 шт.");
            await save(page).click();
            await expect(page.getByText("Шаг не может быть пустым")).toBeVisible();
            expect(writes).toHaveLength(0);
            await page.locator("main textarea:visible").first().fill("Отварить яйцо");
            await btn(page, width === 900 ? "Следующее · Предпросмотр" : "Предпросмотр").click();
            await expect(page.getByRole("heading", { name: "Предпросмотр" })).toBeVisible();
            await expect(page.locator("p").filter({ hasText: "Отварить яйцо" })).toBeVisible();
            await expect(btn(page, "Открыть фото")).toHaveCount(2);
            await expect.poll(() => drafts.at(-1)).toMatchObject({ data: { values: { title: "Рамен", video: youtube } } });
            await save(page).click();
            // После добавления открывается главная, рецепт — по кнопке в уведомлении
            await expect(page).toHaveURL(/:\d+\/$/);
            await expect(page.getByText("Рецепт «Рамен» добавлен")).toBeVisible();
            await page.getByRole("link", { name: "Открыть", exact: true }).click();
            await expect(page).toHaveURL(/\/recipe\/r1$/);
            await expect(page.locator("main form")).toHaveCount(0);
            await expect(page.getByRole("checkbox", { name: /Яйцо/ })).toBeVisible();
            expect(writes).toEqual([expect.objectContaining({
                title: "Рамен", draftId: "draft1", media: [{ type: "video", url: youtube }],
                ingredients: [expect.objectContaining({ items: [{ name: "Яйцо", amount: 2, unit: "pcs" }] })],
                steps: [{ text: "Отварить яйцо", images: [photo, photo] }],
            })]);
        });

        test("Файл и удаление исходного видео не меняют обложку или источник", async ({ page }) => {
            const media = [{ url: photo, type: "image" }, { url: photo + "?2", type: "image" }];
            let recipe = { id: "r0", title: "Рамен", source: "other", sourceUrl: youtube, media,
                ingredients: [], steps: [], tags: [], servings: 1, category: null };
            const changes: unknown[] = [];
            await page.route("**/api/recipes/r0", route => {
                if (route.request().method() === "PATCH") {
                    const data = route.request().postDataJSON();
                    changes.push(data);
                    recipe = { ...recipe, ...data };
                }
                return route.fulfill({ json: recipe });
            });
            await page.goto("/edit/r0");
            await expect(btn(page, "Смотреть видео")).toBeVisible();
            const original = page.getByRole("link", { name: /Открыть оригинал/ });
            await expect(original).toHaveAttribute("href", youtube);
            await expect(original).toHaveAttribute("target", "_blank");
            await btn(page, "Предпросмотр").first().click();
            // На компьютере стрелок «Назад» нет, к форме возвращает кнопка вместо «Предпросмотра»
            if (width >= 1200) {
                await expect(page.locator("main").getByRole("button", { name: /Назад/ })).toHaveCount(0);
                await btn(page, "Продолжить редактирование").click();
            }
            else await page.locator("main form").getByRole("button", { name: /Назад/ }).click();
            await btn(page, "Видео").click();
            await btn(page, "Файл").click();
            const upload = page.getByRole("dialog").locator('input[type="file"]');
            await upload.setInputFiles({ name: "test.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(8 * 1024 * 1024) });
            await expect(btn(page, "Прикрепить")).toBeDisabled();
            await upload.setInputFiles({ name: "test.mp4", mimeType: "video/mp4", buffer: Buffer.from("sample") });
            await btn(page, "Прикрепить").click();
            await save(page).click();
            await expect(page).toHaveURL(/\/recipe\/r0$/);
            expect(changes[0]).toMatchObject({ hideSourceVideo: false, media: [media[0], { url: movie, type: "video" }, media[1]] });
            await page.goto("/edit/r0");
            await btn(page, "Видео").click();
            await btn(page, "Удалить").click();
            await expect(page.getByText("Убрать видео?")).toBeVisible();
            await btn(page, "Удалить").click();
            await expect(btn(page, "Смотреть видео")).toHaveCount(0);
            await save(page).click();
            await expect(page).toHaveURL(/\/recipe\/r0$/);
            expect(changes[1]).toMatchObject({ hideSourceVideo: true, media });
            expect(recipe.sourceUrl).toBe(youtube);
            await expect(btn(page, "Смотреть видео")).toHaveCount(0);
        });
    });
}

test("Ввод с телефона, порядок, выход и восстановление черновика", async ({ page }) => {
    const drafts: unknown[] = [];
    await page.route(/\/api\/drafts(\/draft1)?$/, route => {
        if (route.request().method() !== "GET") drafts.push(route.request().postDataJSON());
        return route.fulfill({ json: { id: "draft1", origin: "manual", source: "other", ...drafts.at(-1) as object } });
    });
    await page.goto("/add/form");
    await btn(page, "Ингредиенты").click();
    await btn(page, "Основное").click();
    await page.waitForTimeout(1200);
    expect(drafts).toHaveLength(0);
    await page.getByPlaceholder("Например, рамен с грибами").first().fill("Суп");
    await btn(page, "Ингредиенты").click();
    await field(page).fill("Морковь");
    // Без количества Enter сначала ведёт к нему, второй добавляет
    await field(page).press("Enter");
    await expect(page.getByLabel("Кол.").last()).toBeFocused();
    await page.keyboard.press("Enter");
    await field(page).fill("Лук 2 шт.");
    await btn(page, "Добавить 1 ингредиент").click();
    await btn(page, "Лук").press("ArrowUp");
    await btn(page, "Изменить Лук").click();
    await page.getByLabel("Ингредиент", { exact: true }).first().fill("Лук-порей");
    await btn(page, "Ингредиент · Сохранить").first().click();
    await btn(page, "Основное").click();
    await expect(page.locator('input[name="title"]')).toHaveValue("Суп");
    // Не добавленная строка попадает в черновик вместе с остальными
    await btn(page, "Ингредиенты").click();
    await field(page).fill("Сельдерей");
    await page.locator("header").getByRole("button", { name: "Назад" }).first().click();
    await btn(page, "Оставить в черновиках").click();
    await expect.poll(() => drafts.at(-1)).toMatchObject({
        title: "Суп", data: { values: { ingredients: [{ items: [
            { name: "Лук-порей", amount: 2, unit: "pcs" }, expect.objectContaining({ name: "Морковь" }), expect.objectContaining({ name: "Сельдерей" }),
        ] }] } },
    });
    await page.goto("/add/draft/draft1");
    await btn(page, "Ингредиенты").click();
    await expect(btn(page, "Изменить Лук-порей")).toBeVisible();
});

test("Категории и теги открыты в новом рецепте и свёрнуты при правке", async ({ page }) => {
    await page.goto("/add/form");
    const soups = btn(page, "Супы");
    await expect(soups).toBeVisible();
    await expect(btn(page, "#Быстро")).toBeVisible();
    await soups.click();
    // Свернули сами: выбранное видно в строке, другое поле её не открывает снова
    await page.getByRole("button", { name: /^Категория/ }).click();
    await expect(soups).toBeHidden();
    await expect(page.getByRole("button", { name: /^Категория/ }).getByText("Супы")).toBeVisible();
    await page.locator('input[name="title"]').fill("Суп");
    await expect(soups).toBeHidden();

    await page.goto("/edit/r0");
    await expect(page.getByRole("button", { name: /^Теги/ }).getByText("#Быстро")).toBeVisible();
    await expect(btn(page, "#Быстро")).toBeHidden();

    const tags = page.getByRole("button", { name: /^Теги/ });
    await tags.press("Enter");
    await expect(btn(page, "#Быстро")).toHaveAttribute("aria-pressed", "true");
    await tags.press("Enter");
    await expect(tags).toHaveAttribute("aria-expanded", "false");

    const nutrition = btn(page, "КБЖУ на порцию");
    const calories = page.getByRole("textbox", { name: "Калории, ккал" });
    await calories.fill("425");
    await nutrition.click();
    await expect(calories).toBeHidden();
    await nutrition.click();
    await expect(calories).toHaveValue("425");
});

test("Количество и единицу нового ингредиента указывают в своих полях или одной строкой", async ({ page }) => {
    await page.goto("/add/form");
    await btn(page, "Ингредиенты").click();
    const amount = page.getByLabel("Кол.").last();
    const unit = page.getByLabel("Ед.").last();
    const add = btn(page, "Добавить 1 ингредиент");
    await expect(add).toBeDisabled();

    // Число в названии остаётся в нём, если количество указали отдельно
    await amount.fill("200");
    await field(page).fill("Сливки 33");
    await unit.click();
    await page.getByRole("dialog").getByRole("button", { name: "мл", exact: true }).click();
    await expect(add).toBeFocused();
    await add.click();
    await expect(btn(page, "Изменить Сливки 33")).toContainText("200 мл");
    await expect(field(page)).toBeFocused();
    await expect(amount).toHaveValue("");
    await expect(unit).toHaveValue("");

    // Одной строкой: найденное сразу видно в полях, его можно поправить
    await field(page).fill("мука 300 г");
    await expect(amount).toHaveValue("300");
    await expect(unit).toHaveValue("г");
    await amount.fill("350");
    await expect(field(page)).toHaveValue("мука");
    await amount.press("Enter");
    await expect(btn(page, "Изменить мука")).toContainText("350 г");
});

test("Вставленный список разбирается целиком, группа одна на весь раздел", async ({ page }) => {
    await page.goto("/add/form");
    await btn(page, "Ингредиенты").click();
    await field(page).fill("Для соуса:\n200 г муки\nМолоко — 1,5 л\nСоль по вкусу");
    await btn(page, "Добавить 3 ингредиента").click();
    await expect(btn(page, "Изменить Молоко")).toContainText("1,5 л");
    await expect(field(page)).toHaveValue("");

    await btn(page, "Группа").click();
    await expect(btn(page, "Группа")).toHaveCount(1);
    await expect(page.getByLabel("Название группы")).toHaveCount(2);

    // Последнюю строку тоже можно удалить и вернуть
    await btn(page, "Изменить Молоко").click();
    await btn(page, "Удалить ингредиент").click();
    await expect(btn(page, "Изменить Молоко")).toHaveCount(0);
    await btn(page, "Вернуть").click();
    await expect(btn(page, "Изменить Молоко")).toBeVisible();
});

for (const [name, width] of [["телефон", 390], ["компьютер", 1440]] as const) {
    test(`Отмена изменений возвращает рецепт как при открытии, её тоже можно отменить: ${name}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/edit/r1");
        const title = page.locator('input[name="title"]');
        const reset = btn(page, "Отменить изменения");
        await expect(title).toHaveValue("Шакшука");
        await expect(reset).toBeDisabled();

        await title.fill("Шакшука с перцем");
        await openSection(page, "Ингредиенты");
        await field(page).fill("Перец 2 шт.");
        await field(page).press("Enter");
        await expect(btn(page, "Изменить Перец")).toBeVisible();

        await reset.click();
        await expect(btn(page, "Изменить Перец")).toHaveCount(0);
        await expect(btn(page, "Изменить Свёкла")).toBeVisible();
        await expect(reset).toBeDisabled();

        await btn(page, "Вернуть").click();
        await expect(btn(page, "Изменить Перец")).toBeVisible();
        await expect(reset).toBeEnabled();
        await reset.click();

        // Правок больше нет: выходим без вопроса
        await openSection(page, "Основное");
        await expect(title).toHaveValue("Шакшука");
        await (width < 1200 ? btn(page, "Назад").click() : page.goBack());
        await expect(page).not.toHaveURL(/\/edit\//);
    });
}

for (const width of [820, 1440, 1920]) {
    test(`Уведомление с отменой не закрывает кнопку сохранения: ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/edit/r1");
        await openSection(page, "Ингредиенты");
        await btn(page, "Изменить Свёкла").click();
        await btn(page, "Удалить ингредиент").click();
        await expect(btn(page, "Вернуть")).toBeVisible();

        // trial проверяет, что нажатие попало бы в кнопку, а не в уведомление над ней
        await save(page).click({ trial: true });
        const toast = await page.getByRole("status").filter({ hasText: "Вернуть" }).boundingBox();
        expect(toast!.y).toBeGreaterThan(900 / 2);
        expect(toast!.y + toast!.height).toBeLessThanOrEqual(900);
    });
}

test("Импорт по фото при заполненной ссылке, оригинал и ошибочный ответ", async ({ page }) => {
    const requests: unknown[] = [];
    const summary = { id: "photo", kind: "image", sourceUrl: "", status: "pending", createdAt: new Date().toISOString() };
    const values = { title: "Пирог", ingredients: [], steps: [], tagIds: [], cover: null };
    await page.route("**/api/imports", route => {
        if (route.request().method() !== "POST") return route.fallback();
        requests.push(route.request().postDataJSON());
        if (requests.length === 1) return route.fulfill({ status: 400, json: { error: "Ошибка" } });
        return route.fulfill({ status: 202, json: summary });
    });
    await page.route("**/api/imports/photo?*", route => route.fulfill({ json: {
        ...summary, status: "done", result: { ...values, source: "other", sourceUrl: "", tags: [], media: [] },
    } }));
    await page.route("**/api/imports/photo/draft", route => route.fulfill({ json: { claimed: true, draftId: "photo1" } }));
    await page.route("**/api/drafts/photo1", route => route.fulfill({ json: {
        id: "photo1", origin: "ai", source: "other", data: { values, sourceUrl: "" },
    } }));
    await page.goto("/add");
    await page.getByLabel("Вставьте ссылку или текст рецепта").fill("https://example.org/soup");
    await page.locator('main input[type="file"]').setInputFiles(image);
    await btn(page, "Распознать рецепт").click();
    await expect(page.getByRole("alert")).toBeVisible();
    await btn(page, "Распознать рецепт").click();
    await expect(page).toHaveURL(/\/add\/draft\/photo1$/);
    expect(requests).toHaveLength(2);
    for (const request of requests) {
        expect(request).toMatchObject({ base64: expect.any(String), mimeType: expect.stringMatching(/^image\//) });
        expect(request).not.toHaveProperty("url");
    }
    await page.getByRole("button", { name: /Открыть оригинал/ }).click();
    await expect(page.getByRole("dialog").locator("img")).toHaveAttribute("src", /^blob:/);
});
test("Обложка и ролик меняются независимо, отмена не стирает видео", async ({ page }) => {
    const committed: unknown[] = [];
    // Список отдаём как сервер: после сохранения новый рецепт в нём есть
    let recipes: unknown[] = [];
    await page.route(url => url.pathname === "/api/recipes", route => {
        if (route.request().method() !== "POST") return route.fulfill({ json: recipes });
        const body = route.request().postDataJSON();
        committed.push(body);
        const recipe = { ...body, id: "new", category: { id: "c0", name: "Разное" }, tags: [] };
        recipes = [recipe];
        return route.fulfill({ json: recipe });
    });
    await page.route("**/api/drafts", route => route.fulfill({ json: { id: "temp" } }));
    await page.goto("/add/form");
    await page.getByPlaceholder("Например, рамен с грибами").first().fill("Суп");
    await btn(page, "Добавить видео").click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('input[type="url"]').fill(youtube);
    await btn(page, "Прикрепить").click();
    await btn(page, "Обложка").click();
    await dialog.getByLabel("Ссылка на картинку").fill(photo);
    await btn(page, "Применить ссылку").click();
    await btn(page, "Сохранить").click();
    await btn(page, "Видео").click();
    await btn(page, "Удалить").click();
    await btn(page, "Отмена").click();
    await expect(btn(page, "Смотреть видео").locator("img")).toHaveAttribute("src", photo);
    await save(page).click();
    await expect(page).toHaveURL(/:\d+\/$/);
    await expect(page.locator("[data-card]").first()).toContainText("Суп");
    await expect(page.getByText("Рецепт «Суп» добавлен")).toBeVisible();
    expect(committed).toEqual([expect.objectContaining({
        title: "Суп", media: [{ type: "image", url: photo }, { type: "video", url: youtube }],
    })]);
});

test("Переход через три размера окна сохраняет введённые данные, панели не выходят за экран", async ({ page }) => {
    await page.goto("/add/form");
    await btn(page, "Основное").click();
    const title = page.locator('input[name="title"]');
    await title.fill("Лапша");
    for (const width of [320, 768, 1600, 900, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(title).toHaveValue("Лапша");
        for (const section of ["Ингредиенты", "Приготовление", "Основное"]) {
            await openSection(page, section);
            if (width < 1200) await expect(btn(page, section)).toHaveAttribute("aria-current", "step");
            else await expect(page.locator("main").getByRole("radio", { name: section })).toBeChecked();
            const diff = await page.locator("main").evaluate(el => el.scrollWidth - el.clientWidth);
            expect(diff).toBe(0);
        }
    }
});

test("Фото-оригинал открывается и после перезагрузки, правки черновика его не теряют", async ({ page }) => {
    const draft = { id: "photo1", origin: "ai", importKind: "image", source: "other", data: {
        values: { title: "Пирог", ingredients: [], steps: [], tagIds: [], cover: null }, sourceUrl: "", sourceImage: photo,
    } };
    const updates: unknown[] = [];
    await page.route("**/api/drafts/photo1", route => {
        if (route.request().method() === "PATCH") updates.push(route.request().postDataJSON());
        return route.fulfill({ json: draft });
    });
    await page.goto("/add/draft/photo1");
    await page.getByRole("button", { name: /Открыть оригинал/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("img")).toHaveAttribute("src", photo);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await btn(page, "Основное").click();
    await page.locator('input[name="title"]').fill("Яблочный пирог");
    await expect.poll(() => updates.at(-1)).toMatchObject({ title: "Яблочный пирог", data: { sourceImage: photo } });
});

test("На компьютере редактор повторяет страницу рецепта: фото на том же месте, прокрутка внутри карточки", async ({ page }) => {
    const main = page.locator("main");
    const tabs = main.getByRole("radiogroup");
    const heading = (name: string) => main.getByRole("heading", { name, exact: true });
    const getPhoto = async () => {
        await page.waitForSelector("#splash", { state: "hidden" });
        await expect(page.locator("main > div").last()).toHaveCSS("transform", "none");
        return (await btn(page, "Открыть фото").first().boundingBox())!;
    };
    const expectStill = async () => {
        expect(await main.evaluate(el => [el.scrollTop, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);
    };

    for (const [width, height] of [[1440, 700], [1920, 1000]]) {
        await page.setViewportSize({ width, height });
        await page.goto("/recipe/r0");
        const place = await getPhoto();
        await page.goto("/edit/r0");
        const photo = await getPhoto();
        // Разница только в рамке карточки
        for (const side of ["x", "y", "width"] as const) expect(Math.abs(photo[side] - place[side])).toBeLessThanOrEqual(2);
        await expectStill();
    }

    // Очень широкий экран: «Основное» всегда на виду, рядом переключаются ингредиенты и приготовление
    const title = page.locator('input[name="title"]');
    await expect(heading("Основное")).toBeInViewport();
    await expect(tabs.getByRole("radio")).toHaveCount(2);
    await expect(btn(page, "Изменить Говядина на кости")).toBeInViewport();
    await title.fill("");
    await openSection(page, "Приготовление");
    await expect(btn(page, "Изменить Говядина на кости")).toBeHidden();
    // Ошибка в «Основном» вкладку рядом не переключает
    await save(page).click();
    await expect(page.getByText("Название обязательно")).toBeInViewport();
    await expect(tabs.getByRole("radio", { name: "Приготовление" })).toBeChecked();
    await title.fill("Борщ");

    // Предпросмотр той же раскладкой и с той же вкладкой, выбранная в нём остаётся и в форме
    await btn(page, "Предпросмотр").click();
    await expect(tabs.getByRole("radio", { name: "Приготовление" })).toBeChecked();
    await expect(page.getByText("Калории 320 ккал")).toBeInViewport();
    await openSection(page, "Ингредиенты");
    await expect(page.locator("main span:visible", { hasText: "Говядина на кости" })).toBeInViewport();
    await btn(page, "Продолжить редактирование").click();
    await expect(btn(page, "Изменить Говядина на кости")).toBeInViewport();
    await openSection(page, "Приготовление");
    await btn(page, "Шаг").click();
    await page.locator("main textarea:visible").last().fill("Подать со сметаной");

    // Окно уже: введённое на месте, вкладки на виду при прокрутке, новая вкладка с начала
    await page.setViewportSize({ width: 1440, height: 700 });
    await expect(page.locator('input[name="title"]')).toHaveValue("Борщ");
    await openSection(page, "Приготовление");
    const last = page.locator("main textarea:visible").last();
    await expect(last).toHaveValue("Подать со сметаной");
    await expect(last).not.toBeInViewport();
    await tabs.hover();
    await page.mouse.wheel(0, 3000);
    await expect(last).toBeInViewport();
    await expect(tabs).toBeInViewport({ ratio: 1 });
    await expectStill();
    await openSection(page, "Ингредиенты");
    await expect(btn(page, "Изменить Говядина на кости")).toBeInViewport();

    await btn(page, "Предпросмотр").click();
    await expect(heading("Предпросмотр")).toBeVisible();
    await expectStill();
});

test("Ошибки полей стоят плашкой внутри поля и не сдвигают форму", async ({ page }) => {
    await page.goto("/edit/r1");
    const title = page.locator('input[name="title"]');
    const minutes = page.getByLabel("Подготовка");
    await title.fill("");
    await minutes.fill("99999");
    const heights = () => page.locator("form label").evaluateAll(labels => labels.map(label => label.getBoundingClientRect().height));
    const before = await heights();
    await btn(page, "Сохранить изменения").click();
    for (const [text, field] of [["Название обязательно", title], [/Не больше/, minutes]] as const) {
        const error = page.getByRole("alert").filter({ hasText: text });
        await expect(error).toBeVisible();
        const [inner, outer] = [(await error.boundingBox())!, (await field.boundingBox())!];
        expect(inner.y).toBeGreaterThanOrEqual(outer.y);
        expect(inner.y + inner.height).toBeLessThan(outer.y + outer.height);
        expect(inner.x + inner.width).toBeCloseTo(outer.x + outer.width, 0);
    }
    expect(await heights()).toEqual(before);
});
