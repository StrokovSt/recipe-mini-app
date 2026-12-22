import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Последние правки не теряются: сбой автосохранения повторяется сам, в форме, после ухода с неё и перед новым открытием

interface SavedDraft {
    id: string;
    title: string;
}

const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const back = (page: Page) => page.locator("header").getByRole("button", { name: "Назад" }).first();
const title = (page: Page) => page.getByPlaceholder("Например, рамен с грибами").first();

// «Сервер» черновиков: пока offline, запросы падают; lost — запрос выполнен, но ответ потерян
async function mockDrafts(page: Page) {
    const server = { mode: "ok" as "ok" | "offline" | "lost", drafts: new Map<string, SavedDraft>(), attempts: 0 };

    await page.route(/\/api\/drafts(\/[^/]+)?$/, async route => {
        const id = new URL(route.request().url()).pathname.split("/")[3];
        const method = route.request().method();
        if (method === "GET") {
            const summary = (draft: SavedDraft) => ({ origin: "manual", source: "other", updatedAt: "2026-12-18T10:00:00Z", ...draft });
            const draft = server.drafts.get(id);
            if (!id) return route.fulfill({ json: [...server.drafts.values()].map(summary) });
            return draft ? route.fulfill({ json: summary(draft) }) : route.fulfill({ status: 404, json: { error: "Черновик не найден" } });
        }

        server.attempts += 1;
        if (server.mode === "offline") return route.abort();
        if (method === "DELETE") {
            server.drafts.delete(id);
            return route.fulfill({ status: 204 });
        }
        const body = route.request().postDataJSON();
        if (method === "PATCH" && !server.drafts.has(id)) return route.fulfill({ status: 404, json: { error: "Черновик не найден" } });
        const draft = { ...body, id: id ?? body.id ?? `server${server.attempts}` };
        server.drafts.set(draft.id, draft);
        return server.mode === "lost" ? route.abort() : route.fulfill({ json: draft });
    });

    return server;
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
});

test("После сбоя автосохранение повторяется само, без новой правки", async ({ page }) => {
    const server = await mockDrafts(page);
    server.mode = "offline";
    await page.goto("/add/form");
    await title(page).fill("Суп");
    await btn(page, "Основное").click();
    await expect(page.getByText("Черновик не сохранился")).toBeVisible();

    server.mode = "ok";
    await expect(page.getByText("Черновик сохранён")).toBeVisible({ timeout: 8000 });
    expect([...server.drafts.values()].map(draft => draft.title)).toEqual(["Суп"]);
});

test("Ответ потерялся: повтор не создаёт второй черновик", async ({ page }) => {
    const server = await mockDrafts(page);
    server.mode = "lost";
    await page.goto("/add/form");
    await title(page).fill("Суп");
    await btn(page, "Основное").click();
    await expect(page.getByText("Черновик не сохранился")).toBeVisible();

    server.mode = "ok";
    await page.locator('input[name="title"]').fill("Суп с лапшой");
    await expect(page.getByText("Черновик сохранён")).toBeVisible();
    expect([...server.drafts.values()].map(draft => draft.title)).toEqual(["Суп с лапшой"]);
});

test("Черновик удалили на другом устройстве: правки сохраняются заново", async ({ page }) => {
    const server = await mockDrafts(page);
    await page.goto("/add/form");
    await title(page).fill("Суп");
    await expect.poll(() => server.drafts.size).toBe(1);
    server.drafts.clear();
    await title(page).fill("Суп с лапшой");
    await expect.poll(() => [...server.drafts.values()].map(draft => draft.title)).toEqual(["Суп с лапшой"]);
});

test("Ушли с формы без связи: правки досохраняются, а черновик открывается уже с ними", async ({ page }) => {
    const server = await mockDrafts(page);
    await page.goto("/add");
    await page.getByRole("button", { name: /Создать вручную/ }).click();
    await title(page).fill("Суп");
    await expect.poll(() => server.drafts.size).toBe(1);

    server.mode = "offline";
    await title(page).fill("Суп с лапшой");
    await back(page).click();
    await btn(page, "Оставить в черновиках").click();
    await expect(page).toHaveURL(/\/add$/);
    await expect(page.getByText("Черновик не сохранился")).toBeVisible();

    server.mode = "ok";
    await page.locator("main article a").first().click();
    await expect.poll(() => [...server.drafts.values()].map(draft => draft.title)).toEqual(["Суп с лапшой"]);
});

test("Перезагрузка новой формы открывает её черновик, а «Назад» ведёт туда, откуда пришли", async ({ page }) => {
    const server = await mockDrafts(page);
    await page.goto("/add");
    await page.getByRole("button", { name: /Создать вручную/ }).click();
    await title(page).fill("Суп");
    await expect(page).toHaveURL(/\/add\/form\?draft=c\w+$/);

    // Адрес сменился, а форма осталась на месте: ввод продолжается, уход по-прежнему спрашивает
    await title(page).fill("Суп с лапшой");
    await back(page).click();
    await btn(page, "Продолжить редактирование").click();
    await expect(title(page)).toHaveValue("Суп с лапшой");
    await expect(page).toHaveURL(/\/add\/form\?draft=c\w+$/);
    await expect.poll(() => [...server.drafts.values()].map(draft => draft.title)).toEqual(["Суп с лапшой"]);

    await page.reload();
    await expect(title(page)).toHaveValue("Суп с лапшой");
    await back(page).click();
    await expect(page).toHaveURL(/\/add$/);
});

test("Отменили всё в новом рецепте: правка уходит в черновик, а при выходе пустой черновик удаляется", async ({ page }) => {
    const server = await mockDrafts(page);
    await page.goto("/add");
    await page.getByRole("button", { name: /Создать вручную/ }).click();
    await title(page).fill("Суп");
    await expect.poll(() => [...server.drafts.values()].map(draft => draft.title)).toEqual(["Суп"]);

    await btn(page, "Отменить изменения").click();
    await expect(title(page)).toHaveValue("");
    await expect.poll(() => [...server.drafts.values()].map(draft => draft.title)).toEqual([""]);

    await back(page).click();
    await expect(page).toHaveURL(/\/add$/);
    await expect.poll(() => server.drafts.size).toBe(0);
});
