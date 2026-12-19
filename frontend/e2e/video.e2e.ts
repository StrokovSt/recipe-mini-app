import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test("Мобильный YouTube можно перезагрузить и закрыть кнопкой назад", async ({ page }) => {
    await page.clock.install();
    await page.addInitScript(() => {
        localStorage.setItem("animations", "off");
        localStorage.setItem("onboardingDone", "true");
    });
    await mockApi(page);
    const id = "M7lc1UVf-VE";
    await page.route("**/api/recipes/r0", route => route.fulfill({ json: {
        id: "r0", title: "Суп", category: { id: "c1", name: "Супы" },
        source: "youtube", sourceUrl: `https://www.youtube.com/shorts/${id}`,
        media: [{ type: "image", url: "/api/img/1.svg" }], tags: [], steps: [], ingredients: [], servings: 1,
    } }));
    let attempts = 0;
    let release: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route(`https://www.youtube-nocookie.com/embed/${id}**`, async route => {
        if (++attempts === 1) await pending;
        await route.fulfill({ contentType: "text/html", body: "<button>Play</button>" });
    });
    await page.goto("/recipe/r0");
    await page.getByRole("button", { name: "Смотреть видео" }).tap();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("status")).toBeVisible();
    await expect(dialog.getByRole("link")).toHaveAttribute("href", `https://www.youtube.com/watch?v=${id}`);
    await expect.poll(() => attempts).toBe(1);
    await page.clock.fastForward(12_500);
    await expect(dialog.getByRole("alert")).toContainText("YouTube");
    await expect(dialog.getByRole("link")).toBeVisible();
    await dialog.getByRole("button", { name: "Повторить" }).tap();
    await expect(dialog.getByRole("status")).toBeHidden();
    release!();
    expect(attempts).toBe(2);
    const frame = dialog.locator("iframe");
    await expect(frame).toHaveAttribute("src", /playsinline=1/);
    await expect(frame).toHaveCSS("opacity", "1");
    await page.setViewportSize({ width: 680, height: 320 });
    await expect.poll(async () => (await frame.boundingBox())?.height).toBeGreaterThanOrEqual(200);
    await page.goBack();
    await expect(frame).toHaveCount(0);
    await expect(page).toHaveURL(/\/recipe\/r0$/);
});
