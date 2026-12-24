import { expect, type Locator, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
});

for (const [width, height] of [[390, 844], [820, 1080], [1600, 1000], [667, 375], [1600, 450]]) {
    test(`Черновики при ${width}×${height} — загрузка, ошибка и подтверждённый пустой список`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        let recovered = false;
        await page.route("**/api/drafts", async route => {
            await pending;
            await route.fulfill(recovered ? { json: [] } : { status: 500, body: "" });
        });
        // Переходим внутри приложения: при открытии по ссылке загрузку закрывает заставка, котика под ней нет
        await page.goto("/settings");
        await expect(page.locator("#splash")).toHaveCount(0);
        await page.evaluate(() => {
            history.pushState(null, "", "/add/drafts");
            dispatchEvent(new PopStateEvent("popstate"));
        });
        const loader = page.locator('[data-cat="read"]');
        await expect(loader).toBeVisible();
        await expect(page.getByText("Загружаем черновики")).toBeVisible();
        await expect(page.getByText("Открываем ваши незаконченные рецепты…")).toBeVisible();
        // Кот одного размера и стоит на том же месте, когда загрузка сменяется сообщением, сколько бы текста в нём ни было
        const place = (cat: Locator) => cat.evaluate(el => {
            const { x, y } = el.getBoundingClientRect();
            return [el.clientWidth, Math.round(x), Math.round(y)];
        });
        const size = await place(loader);
        release();
        const error = page.locator('[data-cat="error"]');
        await expect(error).toBeVisible();
        await expect(page.getByText(/Сервис временно недоступен/)).toBeVisible();
        await expect(page.getByText("Черновиков нет")).toHaveCount(0);
        await expect(page.locator("main").getByText("0", { exact: true })).toHaveCount(0);
        expect(await place(error)).toEqual(size);
        recovered = true;
        await page.getByRole("button", { name: "Повторить" }).click();
        const empty = page.locator('[data-cat="drafts"]');
        await expect(empty).toBeVisible();
        expect(await place(empty)).toEqual(size);
        await expect(error).toHaveCount(0);
        await expect(page.getByText("Черновиков нет")).toBeVisible();
    });
}

for (const [width, height] of [[667, 375], [1600, 450]]) {
    test(`Низкое окно ${width}×${height}: кот слева, заголовок, текст и кнопки одним столбиком`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.route("**/api/recipes*", route => route.fulfill({ json: [] }));
        await page.goto("/");
        const message = page.getByRole("status").filter({ hasText: "Рецептов пока нет" });
        await expect(message).toBeVisible();
        const box = async (item: Locator) => (await item.boundingBox())!;
        const cat = await box(message.locator("[data-cat]"));
        const title = await box(message.getByRole("heading"));
        const text = await box(message.getByText(/Вставьте ссылку/));
        const [link, manual] = await Promise.all(["Добавить по ссылке", "Написать вручную"]
            .map(name => box(message.getByRole("button", { name }))));

        expect(title.x).toBeGreaterThan(cat.x + cat.width);
        expect(title.x - cat.x - cat.width).toBeLessThan(40);
        expect([text.x, link.x]).toEqual([title.x, title.x]);
        expect(text.y).toBeGreaterThan(title.y);
        expect(link.y).toBeGreaterThan(text.y);
        expect(manual.y).toBe(link.y);
    });
}

test("Сбой входа не запускает каскад запросов, повтор открывает нужную страницу", async ({ page }) => {
    const requests = new Set<string>();
    page.on("request", request => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/api/")) requests.add(pathname);
    });
    let recovered = false;
    await page.route("**/api/me", route => recovered ? route.fallback() : route.fulfill({ status: 503 }));
    await page.goto("/add/drafts");
    const retry = page.getByRole("button", { name: "Повторить" });
    await expect(retry).toBeVisible();
    expect([...requests]).toEqual(["/api/me"]);
    recovered = true;
    await retry.click();
    await expect(page.getByText("Том ям")).toBeVisible();
});

test("Сетевую ошибку при открытии черновика можно исправить без редиректа", async ({ page }) => {
    let recovered = false;
    await page.route("**/api/drafts/d1", route => recovered ? route.fallback() : route.abort());
    await page.goto("/add/draft/d1");
    await expect(page.getByText(/Проверьте интернет/)).toBeVisible();
    await expect(page).toHaveURL(/\/add\/draft\/d1$/);
    recovered = true;
    await page.getByRole("button", { name: "Повторить" }).click();
    await expect(page.getByText("Основное", { exact: true }).first()).toBeVisible();
});

test("На странице добавления доступные черновики остаются при сбое импорта", async ({ page }) => {
    let recovered = false;
    await page.route("**/api/imports", route => recovered ? route.fallback() : route.fulfill({ status: 500 }));
    await page.goto("/add");
    const retry = page.getByRole("button", { name: "Повторить" });
    await expect(retry).toBeVisible();
    await expect(page.getByText("Том ям")).toBeVisible();
    await expect(page.getByRole("button", { name: /Создать вручную/ })).toBeEnabled();
    recovered = true;
    await retry.click();
    await expect(retry).toHaveCount(0);
    await expect(page.getByText("Том ям")).toBeVisible();
});

test("Без сети приложение открывается и показывает сохранённые данные разделов", async ({ page }) => {
    await page.route("**/api/me", route => route.abort("internetdisconnected"));
    await page.goto("/add/drafts");
    await expect(page.getByText("Том ям")).toBeVisible();
    await expect(page.getByRole("button", { name: "Повторить" })).toHaveCount(0);
});
