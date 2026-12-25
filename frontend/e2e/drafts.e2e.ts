import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
});

test("Сетка черновиков зависит от ширины списка, включая неполный ряд", async ({ page }) => {
    const drafts = ["Пирог", "Суп", "Борщ"].map((title, i) => ({
        id: String(i), title, updatedAt: "2026-12-18T10:00:00Z", origin: "manual", source: "other",
    }));
    await page.route("**/api/drafts", route => route.fulfill({ json: drafts }));
    for (const url of ["/add", "/add/drafts"]) {
        await page.goto(url);
        const cards = page.locator("main article:has(> a)");
        await expect(cards).toHaveCount(3);
        for (const [width, columns] of [[390, 1], [764, 2], [768, 2], [1024, 3]]) {
            await page.setViewportSize({ width, height: 960 });
            await expect.poll(() => cards.evaluateAll(items => {
                const boxes = items.map(item => item.getBoundingClientRect());
                return new Set(boxes.map(box => box.x)).size;
            })).toBe(url === "/add" ? Math.min(columns, 2) : columns);
            const widths = await cards.evaluateAll(items => items.map(item => item.clientWidth));
            expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
        }
    }
});

test("На маленьком телефоне можно прокрутить до последнего черновика и открыть полный список", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const titles = ["Курица по-китайски в кисло-сладком соусе", "Том ям", "Булочки с корицей", "Рамен"];
    const drafts = titles.map((title, i) => ({
        id: "d" + i, title, updatedAt: "2026-12-10T08:00:00Z", source: "other",
        origin: i === 1 ? "manual" : "ai", importKind: ["url", null, "image", null][i],
    }));
    await page.route("**/api/drafts", route => route.fulfill({ json: drafts }));
    await page.goto("/add");
    const rows = page.locator("main article");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("По ссылке");
    await expect(rows.nth(1)).toContainText("Вручную");
    await expect(rows.nth(2)).toContainText("По фото");
    await page.locator("main").evaluate(el => { el.scrollTop = el.scrollHeight; });
    const bottom = await rows.last().evaluate(row => row.getBoundingClientRect().bottom);
    const plus = await page.locator('[data-onboarding="add"]').evaluate(el => el.getBoundingClientRect().top);
    expect(bottom).toBeLessThan(plus);
    await page.getByRole("link", { name: /Все черновики/ }).tap();
    await expect(rows).toHaveCount(4);
    await expect(rows.last()).toContainText("Импорт");
    await page.getByRole("button", { name: /Назад/ }).tap();
    await expect(page).toHaveURL(/\/add$/);
    await page.getByRole("link", { name: "Том ям" }).tap();
    await expect(page).toHaveURL(/\/add\/draft\/d1$/);
});

test("Меню черновика позволяет продолжить, отменить удаление и повторить после сбоя", async ({ page }) => {
    let attempts = 0;
    await page.route("**/api/drafts/d1", route => {
        if (route.request().method() !== "DELETE") return route.fallback();
        return route.fulfill({ status: ++attempts === 1 ? 500 : 200, json: { ok: attempts > 1 } });
    });
    await page.route("**/api/drafts", route => attempts > 1 ? route.fulfill({ json: [] }) : route.fallback());
    await page.goto("/add/drafts");
    const menu = page.getByRole("button", { name: /Действия с черновиком/ });
    await menu.tap();
    await page.getByRole("menuitem", { name: "Продолжить" }).tap();
    await expect(page).toHaveURL(/\/add\/draft\/d1$/);
    await page.goto("/add/drafts");
    const dialog = page.getByRole("dialog");
    for (const label of ["Отмена", "Удалить"]) {
        await menu.tap();
        await page.getByRole("menuitem", { name: "Удалить" }).tap();
        await expect(dialog).toContainText("Том ям");
        expect(attempts).toBe(0);
        await dialog.getByRole("button", { name: label }).tap();
    }
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Не удалось удалить" })).toBeVisible();
    await page.getByRole("button", { name: "Повторить" }).tap();
    await expect(page.getByText("Черновиков нет")).toBeVisible();
    expect(attempts).toBe(2);
});

test("Ручное создание открывает редактор, импорт доступен прямо на старте", async ({ page }) => {
    await page.goto("/add");
    await page.getByRole("button", { name: /Создать вручную/ }).tap();
    await expect(page).toHaveURL(/\/add\/form$/);
    await page.goto("/add");
    const link = page.getByLabel("Вставьте ссылку или текст рецепта");
    await link.fill("https://example.com/soup");
    await expect(page.getByText("Ссылка · example.com")).toBeVisible();
    await page.locator('main input[type="file"]').setInputFiles({ name: "soup.png", mimeType: "image/png", buffer: Buffer.from("png") });
    await expect(page.getByText("soup.png")).toBeVisible();
    await expect(link).toBeHidden();
    await page.getByRole("button", { name: "Убрать фото" }).tap();
    await expect(link).toHaveValue("https://example.com/soup");
    await expect(page).toHaveURL(/\/add$/);
});

test("Окно удаления закрывается сразу: пока сервер отвечает, виден котик, потом список без черновика", async ({ page }) => {
    let finish = () => {};
    const answered = new Promise<void>(resolve => { finish = resolve; });
    let isDeleted = false;
    await page.route("**/api/drafts/d1", async route => {
        if (route.request().method() !== "DELETE") return route.fallback();
        await answered;
        isDeleted = true;
        return route.fulfill({ json: { ok: true } });
    });
    await page.route("**/api/drafts", route => isDeleted ? route.fulfill({ json: [] }) : route.fallback());
    await page.goto("/add/drafts");
    await page.getByRole("button", { name: /Действия с черновиком/ }).tap();
    await page.getByRole("menuitem", { name: "Удалить" }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Удалить" }).tap();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText("Загрузка", { exact: true })).toBeVisible();
    finish();
    await expect(page.getByText("Черновиков нет")).toBeVisible();
    await expect(page.getByText("Загрузка", { exact: true })).toBeHidden();
});

// Кнопка в чате с ботом ведёт на черновик и после сохранения. id у рецепта тот же
test("Черновик уже стал рецептом: старая ссылка открывает рецепт", async ({ page }) => {
    await page.route("**/api/drafts/r0", route => route.fulfill({ status: 404, json: { error: "Черновик не найден" } }));
    await page.goto("/add/draft/r0");
    await expect(page).toHaveURL(/\/recipe\/r0$/);
    await expect(page.getByText("Борщ с говядиной и пампушками").first()).toBeVisible();
});

test("Черновик удалён: старая ссылка ведёт на добавление рецепта", async ({ page }) => {
    await page.route("**/api/drafts/gone", route => route.fulfill({ status: 404, json: { error: "Черновик не найден" } }));
    await page.goto("/add/draft/gone");
    await expect(page).toHaveURL(/\/add$/);
});
