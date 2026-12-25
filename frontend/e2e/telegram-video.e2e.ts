import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const POST = "https://t.me/cook/12";
const file = (token: number) => `https://cdn1.telesco.pe/file/a.mp4?token=${token}`;

// Рецепт r0 взят из поста. Каждый запрос ролика получает новый адрес, как у настоящего Telegram
const openPost = async (page: Page, { path = "/recipe/r0", recipe = {}, hasVideo = true } = {}) => {
    let requests = 0;
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.route("**/api/recipes/r0", (route) => route.fulfill({
        json: {
            id: "r0", userId: "u", title: "Борщ", description: null, categoryId: "c1",
            category: { id: "c1", name: "Супы", iconName: "Soup", isDefault: false },
            ingredients: [{ title: null, items: [{ name: "Свёкла", amount: 2, unit: "pcs" }] }],
            steps: [{ text: "Сварите борщ.", images: [] }],
            sourceUrl: POST, source: "telegram", telegraphUrl: null, tags: [],
            media: [{ id: "m0", url: "/api/img/0.svg", type: "image", order: 0 }],
            createdAt: "2026-10-20T10:00:00Z", updatedAt: "2026-10-20T10:00:00Z", ...recipe,
        },
    }));
    await page.route("**/api/videos/telegram?*", (route) => {
        requests += 1;
        expect(new URL(route.request().url()).searchParams.get("url")).toBe(POST);
        return route.fulfill({ json: { url: hasVideo ? file(requests) : null } });
    });
    await page.route("https://cdn1.telesco.pe/**", (route) => route.fulfill({ status: 403 }));
    await page.goto(path);
    return { requests: () => requests };
};

test("Ролик из поста открывается в карточке, устаревший адрес меняется один раз", async ({ page }) => {
    const { requests } = await openPost(page);
    const video = page.locator("[data-recipe-cover] video");
    await expect(video).toHaveAttribute("src", file(1));

    await page.getByRole("button", { name: "Смотреть видео" }).click();
    await expect(page.locator("[data-video-open]")).toBeVisible();
    await expect(video).toHaveAttribute("src", file(2));

    // Второй адрес тоже не открылся: больше не просим
    await page.waitForTimeout(500);
    expect(requests()).toBe(2);
});

test("В посте нет ролика: остаётся фото", async ({ page }) => {
    const { requests } = await openPost(page, { hasVideo: false });
    await expect.poll(requests).toBe(1);
    await expect(page.getByRole("button", { name: "Открыть фото" })).toBeVisible();
    await expect(page.locator("[data-recipe-cover] video")).toHaveCount(0);
});

test("Ролик убрали из рецепта: Telegram не спрашиваем", async ({ page }) => {
    const { requests } = await openPost(page, { recipe: { hideSourceVideo: true } });
    await expect(page.getByRole("button", { name: "Открыть фото" })).toBeVisible();
    await page.waitForTimeout(300);
    expect(requests()).toBe(0);
});

test("В форме ролик виден, удаление запоминается, временный адрес не сохраняется", async ({ page }) => {
    await openPost(page, { path: "/edit/r0" });
    let saved: Record<string, unknown> = {};
    await page.route("**/api/recipes/r0", async (route) => {
        if (route.request().method() !== "PATCH") return route.fallback();
        saved = route.request().postDataJSON();
        return route.fulfill({ json: {} });
    });
    await page.getByRole("button", { name: "Видео", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Удалить" }).click();
    await dialog.getByRole("button", { name: "Удалить" }).click();
    await expect(page.getByRole("button", { name: "Добавить видео" })).toBeVisible();
    await page.getByRole("button", { name: "Сохранить" }).first().click();
    await expect.poll(() => saved.hideSourceVideo).toBe(true);
    expect(JSON.stringify(saved)).not.toContain("telesco.pe");
});
