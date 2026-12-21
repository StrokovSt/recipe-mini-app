import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
});

for (const [width, height] of [[390, 844], [820, 1080], [1600, 1000]]) {
    test(`Черновики при ${width}px — загрузка, ошибка и подтверждённый пустой список`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        let recovered = false;
        await page.route("**/api/drafts", async route => {
            await pending;
            await route.fulfill(recovered ? { json: [] } : { status: 500, body: "" });
        });
        await page.goto("/add/drafts");
        const loader = page.locator('[data-cat="read"], [data-cat="inspect"]');
        await expect(loader).toBeVisible();
        const size = await loader.evaluate(el => el.clientWidth);
        release();
        const error = page.locator('[data-cat="error"]');
        await expect(error).toBeVisible();
        await expect(page.getByText(/Сервис временно недоступен/)).toBeVisible();
        await expect(page.getByText("Черновиков нет")).toHaveCount(0);
        await expect(page.locator("main").getByText("0", { exact: true })).toHaveCount(0);
        expect(await error.evaluate(el => el.clientWidth)).toBe(size);
        recovered = true;
        await page.getByRole("button", { name: "Повторить" }).click();
        const empty = page.locator('[data-cat="drafts"]');
        await expect(empty).toBeVisible();
        expect(await empty.evaluate(el => el.clientWidth)).toBe(size);
        await expect(error).toHaveCount(0);
        await expect(page.getByText("Черновиков нет")).toBeVisible();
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
