import { expect, type Page, type Route, test } from "@playwright/test";

// Распознавание идёт на сервере: импорт виден после перезагрузки страницы и сам становится черновиком.
// Ответы API подменяются здесь же; состояние «сервера» живёт между перезагрузками

const ME = { id: "u", plan: "FREE", recipeLimit: 50, recipeCount: 0, aiEnabled: true, language: "ru", theme: null, animations: false };
const NOW = "2026-12-18T10:00:00Z";
const PARSED = {
    title: "Том ям", description: null, categoryId: "c0", ingredients: [{ title: null, items: [{ name: "Креветки", amount: 300, unit: "g" }] }],
    steps: [{ text: "Сварить бульон.", images: [] }], prepTime: null, cookTime: null, servings: 2,
    calories: null, protein: null, fat: null, carbs: null, tags: [], media: [], source: "other", sourceUrl: "https://eda.ru/recepty/tom-yam",
};

interface ServerState {
    status: "pending" | "done" | "failed";
    claimed: boolean;
    drafts: { id: string; title: string; origin: string; source: string; createdAt: string; updatedAt: string }[];
    claims: number;
    // Что приложение отправило на распознавание
    sent?: unknown[];
}

const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function mockServer(page: Page, state: ServerState) {
    const summary = () => ({
        id: "i1", kind: "url", sourceUrl: PARSED.sourceUrl, status: state.status,
        errorCode: state.status === "failed" ? "SOURCE_UNAVAILABLE" : null, createdAt: NOW, finishedAt: null,
    });

    await page.context().route((url) => url.pathname.startsWith("/api/"), async (route) => {
        const { pathname } = new URL(route.request().url());
        const method = route.request().method();

        if (pathname === "/api/me") return json(route, ME);
        if (pathname === "/api/categories" || pathname === "/api/tags" || pathname === "/api/recipes") return json(route, []);
        if (pathname === "/api/drafts" && method === "GET") return json(route, state.drafts);
        if (pathname === "/api/drafts/copy") return json(route, { error: "Not found" }, 404);
        if (pathname.startsWith("/api/drafts/")) return json(route, { ...state.drafts[0], data: {} });

        if (pathname === "/api/imports" && method === "GET") return json(route, state.claimed ? [] : [summary()]);
        if (pathname === "/api/imports" && method === "POST") {
            state.sent?.push(route.request().postDataJSON());
            state.status = "pending";
            state.claimed = false;
            return json(route, summary(), 202);
        }
        if (pathname === "/api/imports/i1") {
            // Сервер держит запрос, пока распознаётся (здесь — секунду)
            if (state.status === "pending") await new Promise((resolve) => setTimeout(resolve, 1000));
            return json(route, { ...summary(), result: state.status === "done" ? PARSED : null });
        }
        if (pathname === "/api/imports/i1/draft") {
            // Черновик собирает сервер, один раз: кто опоздал, получает тот же id
            state.claims += 1;
            const claimed = !state.claimed && state.status === "done";
            state.claimed ||= claimed;
            if (claimed) state.drafts.push({ id: "d1", title: PARSED.title, origin: "ai", source: "other", createdAt: NOW, updatedAt: NOW });
            return json(route, { claimed, draftId: state.drafts[0]?.id ?? null });
        }
        if (pathname === "/api/imports/i1/claim") {
            state.claims += 1;
            const claimed = !state.claimed && state.status !== "pending";
            state.claimed ||= claimed;
            return json(route, { ok: true, claimed });
        }

        return json(route, { error: "Not found" }, 404);
    });
}

test("импорт переживает перезагрузку и сам становится черновиком", async ({ page }) => {
    const state: ServerState = { status: "pending", claimed: false, drafts: [], claims: 0 };
    await mockServer(page, state);

    await page.goto("/add/import");
    await page.getByLabel("Вставьте ссылку или текст рецепта").fill(PARSED.sourceUrl);
    await page.getByRole("button", { name: "Распознать рецепт" }).click();
    await page.waitForTimeout(500);

    // F5 посреди распознавания: раньше импорт пропадал
    await page.goto("/add");
    await expect(page.getByText("Распознаём рецепт…")).toBeVisible();
    await expect(page.getByText("eda.ru")).toBeVisible();

    // Сервер закончил: список обновится сам, импорт станет черновиком, придёт уведомление
    state.status = "done";
    await expect(page.getByText("Рецепт распознан")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Распознаём рецепт…")).toBeHidden();
    await expect(page.getByText("Том ям")).toBeVisible();
    expect(state.drafts).toHaveLength(1);
    expect(state.claims).toBe(1);
});

for (const [width, height] of [[390, 844], [820, 1180], [1536, 730], [2560, 1300]]) {
    test(`пока рецепт распознаётся, страница не меняет высоту и не прокручивается: ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await mockServer(page, { status: "pending", claimed: false, drafts: [], claims: 0 });
        await page.goto("/add");
        await page.getByLabel("Вставьте ссылку или текст рецепта").fill(PARSED.sourceUrl);
        const card = page.locator("main form");
        const before = (await card.boundingBox())!.height;
        await page.getByRole("button", { name: "Распознать рецепт" }).click();
        await expect(card.getByText("Распознаём рецепт…")).toBeVisible();
        expect((await card.boundingBox())!.height).toBe(before);
        expect(await page.locator("main").evaluate(main => main.scrollHeight - main.clientHeight)).toBe(0);
    });
}

test("ошибка распознавания видна после перезагрузки, её можно закрыть", async ({ page }) => {
    const state: ServerState = { status: "failed", claimed: false, drafts: [], claims: 0 };
    await mockServer(page, state);

    await page.goto("/add");
    await expect(page.getByText("Не удалось открыть страницу. Проверьте ссылку, попробуйте позже или вставьте текст рецепта.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Повторить" })).toBeVisible();

    await page.getByRole("button", { name: "Закрыть" }).click();
    await expect(page.getByText("Не удалось открыть страницу", { exact: false })).toBeHidden();
    expect(state.claims).toBe(1);
});

test("пока страница открыта, готовый рецепт открывается сам и черновик создаётся один раз", async ({ page }) => {
    const state: ServerState = { status: "pending", claimed: false, drafts: [], claims: 0 };
    await mockServer(page, state);

    await page.goto("/add/import");
    await page.getByLabel("Вставьте ссылку или текст рецепта").fill(PARSED.sourceUrl);
    await page.getByRole("button", { name: "Распознать рецепт" }).click();
    await page.waitForTimeout(1500);
    state.status = "done";

    await expect(page).toHaveURL(/\/d1/, { timeout: 10_000 });
    await page.waitForTimeout(5000);
    expect(state.drafts).toHaveLength(1);
});

test("рецепт из текста: поле само отличает его от ссылки, слишком короткий не отправляется", async ({ page }) => {
    const state: ServerState = { status: "done", claimed: true, drafts: [], claims: 0, sent: [] };
    await mockServer(page, state);
    const text = "Том ям. Креветки 300 г, кокосовое молоко 400 мл, лайм 1 шт.\nСварить бульон, добавить креветки и молоко, варить 3 минуты.";

    await page.goto("/add");
    const field = page.getByLabel("Вставьте ссылку или текст рецепта");
    const submit = page.getByRole("button", { name: "Распознать рецепт" });
    await expect(submit).toBeDisabled();

    await field.fill("том ям");
    await submit.click();
    await expect(page.getByRole("alert")).toHaveText("Нужна ссылка или рецепт целиком: продукты и шаги");
    expect(state.sent).toEqual([]);

    await page.getByRole("button", { name: "Очистить поле" }).click();
    await expect(field).toHaveValue("");
    await expect(page.getByRole("alert")).toBeHidden();

    await field.fill("eda.ru/recepty/tom-yam");
    await expect(page.getByText("Ссылка · eda.ru")).toBeVisible();

    // Enter в тексте рецепта — новая строка, а не отправка
    await field.fill(text);
    await expect(page.getByText("Текст рецепта", { exact: true })).toBeVisible();
    await field.press("Enter");
    expect(state.sent).toEqual([]);

    await submit.click();
    await expect(page.getByText("Распознаём рецепт…")).toBeVisible();
    expect(state.sent).toEqual([{ text }]);
    state.status = "done";
    await expect(page).toHaveURL(/\/add\/draft\/d1$/);
});

test("скриншот из буфера обмена попадает в поле, ссылка отправляется по Enter", async ({ page }) => {
    const state: ServerState = { status: "done", claimed: true, drafts: [], claims: 0, sent: [] };
    await mockServer(page, state);

    await page.goto("/add");
    const field = page.getByLabel("Вставьте ссылку или текст рецепта");
    await field.evaluate((element) => {
        const data = new DataTransfer();
        data.items.add(new File(["png"], "shot.png", { type: "image/png" }));
        element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await expect(page.getByText("shot.png")).toBeVisible();
    await page.getByRole("button", { name: "Убрать фото" }).click();

    await field.fill(PARSED.sourceUrl);
    await field.press("Enter");
    await expect.poll(() => state.sent).toEqual([{ url: PARSED.sourceUrl }]);
});

test("«Вставить» берёт текст из буфера, о пустом буфере говорит", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await mockServer(page, { status: "done", claimed: true, drafts: [], claims: 0 });
    await page.goto("/add");
    const field = page.getByLabel("Вставьте ссылку или текст рецепта");
    const paste = page.getByRole("button", { name: "Вставить", exact: true });

    await page.evaluate(() => navigator.clipboard.writeText(""));
    await paste.tap();
    await expect(page.getByText("В буфере обмена нет текста")).toBeVisible();
    await expect(field).toHaveValue("");

    await page.evaluate((url) => navigator.clipboard.writeText(url), PARSED.sourceUrl);
    await paste.tap();
    await expect(field).toHaveValue(PARSED.sourceUrl);
    await expect(paste).toBeHidden();
});

test("Ошибка распознавания видна один раз: карточка в списке под полем не мелькает", async ({ page }) => {
    const state: ServerState = { status: "done", claimed: true, drafts: [], claims: 0 };
    await mockServer(page, state);
    // Список после ошибки приходит с задержкой, как на медленной сети
    await page.route("**/api/imports", async route => {
        if (state.status === "failed") await new Promise(resolve => setTimeout(resolve, 1500));
        await route.fallback();
    });
    await page.goto("/add");
    await page.getByLabel("Вставьте ссылку или текст рецепта").fill(PARSED.sourceUrl);
    // Сначала приложение спрашивает, нет ли уже рецепта с этой ссылкой: ждём сам запрос на распознавание
    const started = page.waitForResponse(response => response.url().endsWith("/api/imports") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Распознать рецепт" }).click();
    await started;
    await expect(page.getByText("Распознаём рецепт…")).toBeVisible();
    state.status = "failed";

    await expect(page.getByRole("alert")).toContainText("Не удалось открыть страницу");
    // Проверяем сразу, без ожидания: через полторы секунды лишняя карточка исчезла бы сама
    expect(await page.getByText("Не удалось открыть страницу").count()).toBe(1);
    expect(await page.getByText("Распознаём рецепт…").count()).toBe(0);
});

test("Импорт закончился ошибкой: строка вырастает до кнопок плавно", async ({ page }) => {
    const state: ServerState = { status: "pending", claimed: false, drafts: [], claims: 0 };
    await mockServer(page, state);
    await page.route("**/api/me", route => json(route, { ...ME, animations: true }));
    await page.goto("/add");
    const item = page.locator("article[aria-busy]");
    await expect(item).toHaveAttribute("aria-busy", "true");

    // Высота строки в каждом кадре, пока «Распознаём» сменяется ошибкой
    const film = page.evaluate(async () => {
        const heights: number[] = [];
        const node = document.querySelector<HTMLElement>("article[aria-busy]")!;
        for (let end = Infinity; performance.now() < end;) {
            heights.push(node.getBoundingClientRect().height);
            if (end === Infinity && node.getAttribute("aria-busy") === "false") end = performance.now() + 500;
            await new Promise(requestAnimationFrame);
        }
        return heights;
    });
    state.status = "failed";
    const heights = await film;
    const growth = heights.at(-1)! - heights[0];
    expect(growth).toBeGreaterThan(10);
    const biggestStep = Math.max(...heights.slice(1).map((height, index) => height - heights[index]));
    expect(biggestStep).toBeLessThan(growth / 2);
});

// Компьютер: котик, заголовок, поле и кнопки стоят на своих местах, что бы ни происходило с рецептом
for (const [width, height] of [[1280, 680], [1440, 900], [2549, 1279]]) {
    test(`новый рецепт на компьютере: в разных состояниях ничего не сдвигается, ${width}×${height}`, async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width, height }, isMobile: false, hasTouch: false });
        const page = await context.newPage();
        const state: ServerState = {
            status: "done", claimed: true, claims: 0,
            drafts: Array.from({ length: 30 }, (_, i) => ({ id: `d${i}`, title: `Черновик ${i}`, origin: "ai", source: "other", createdAt: NOW, updatedAt: NOW })),
        };
        await mockServer(page, state);
        await page.goto("/add");
        const field = page.getByLabel("Вставьте ссылку или текст рецепта");
        const canvas = page.locator("main form");
        await expect(page.getByText("Черновик 29")).toBeAttached();

        // Кнопки и поле меряем и тогда, когда они скрыты под словами о загрузке
        const measure = () => canvas.evaluate((form) => {
            const main = form.closest("main")!;
            const targets = [form, form.querySelector("[data-cat]")!, form.querySelector("fieldset")!, form.querySelector("fieldset > div:nth-of-type(2)")!, ...form.querySelectorAll("h2, button[type=submit], fieldset > button")];
            return {
                places: targets.map((node) => {
                    const { x, y, width: w, height: h } = node.getBoundingClientRect();
                    return node.tagName === "H2" ? [y] : [x, y, w, h];
                }),
                scroll: main.scrollHeight - main.clientHeight,
            };
        });
        const cat = canvas.locator("[data-cat]");
        await expect(cat).toHaveAttribute("data-cat", "empty");
        const idle = await measure();
        expect(idle.scroll).toBe(0);

        await field.fill(PARSED.sourceUrl);
        expect(await measure(), "ссылка").toEqual(idle);
        await field.fill("Сварить бульон, добавить креветки и молоко.\n".repeat(60));
        expect(await measure(), "длинный текст").toEqual(idle);

        await field.fill("том ям");
        await page.getByRole("button", { name: "Распознать рецепт" }).click();
        await expect(page.getByRole("alert")).toBeVisible();
        expect(await measure(), "ошибка ввода").toEqual(idle);

        await page.locator('main input[type="file"]').first().setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: Buffer.from("png") });
        await expect(page.getByText("shot.png")).toBeVisible();
        expect(await measure(), "фото").toEqual(idle);
        await page.getByRole("button", { name: "Убрать фото" }).click();

        await field.fill(PARSED.sourceUrl);
        await page.getByRole("button", { name: "Распознать рецепт" }).click();
        await expect(canvas.getByText("Распознаём рецепт…")).toBeVisible();
        await expect(cat).toHaveAttribute("data-cat", "parse");
        const parsing = await measure();
        // Слова о загрузке начинаются там же, где заголовок
        expect(parsing.places.filter((place) => place.length === 1)).toEqual([idle.places[4], idle.places[4]]);
        expect(parsing.places.filter((place) => place.length > 1), "загрузка").toEqual(idle.places.filter((place) => place.length > 1));

        state.status = "failed";
        await expect(page.getByRole("alert")).toContainText("Не удалось открыть страницу");
        await expect(field).toHaveValue(PARSED.sourceUrl);
        expect(await measure(), "ошибка распознавания").toEqual(idle);
        await context.close();
    });
}
