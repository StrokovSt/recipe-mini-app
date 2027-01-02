import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

const documents = ["privacy", "terms", "refund"];

for (const folder of ["", "/en"]) {
    test(`Документы ${folder || "/"} открываются и ведут друг на друга`, async ({ page }) => {
        for (const name of documents) {
            const response = await page.goto(`${folder}/${name}.html`);
            expect(response?.ok()).toBe(true);

            await expect(page.locator("h1")).toHaveText((await page.title()).replace(" — Kokoro", ""));
            await expect(page.locator("html")).toHaveAttribute("lang", folder ? "en" : "ru");
            for (const other of documents) {
                await expect(page.locator(`nav a[href="${folder}/${other}.html"]`)).toBeVisible();
            }
            // На телефоне страница не шире экрана
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
    });
}

test("Со страницы входа открывается политика на языке интерфейса", async ({ page }) => {
    await mockApi(page);
    await page.route("**/api/me", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
    await page.goto("/");
    await expect(page.locator('a[href="/privacy.html"]')).toBeVisible();

    await page.evaluate(() => localStorage.setItem("language", "en"));
    await page.reload();
    await page.locator('a[href="/en/privacy.html"]').click();
    await expect(page.locator("h1")).toHaveText("Privacy Policy");
});
