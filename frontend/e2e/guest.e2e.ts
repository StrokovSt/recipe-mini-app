import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

async function openAsGuest(page: Page, url: string) {
    await mockApi(page);
    await page.route("**/api/me", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
    await page.goto(url);
    await page.waitForSelector("#splash", { state: "hidden" });
}

test("Гость: со входа на «О приложении» с ценами и обратно", async ({ page }) => {
    await openAsGuest(page, "/");
    await page.getByRole("link", { name: "Как это работает и сколько стоит" }).click();
    await expect(page).toHaveURL(/\/about$/);

    await expect(page.getByRole("article").first()).toContainText("10 распознаваний в месяц");
    const plus = page.getByRole("article").filter({ hasText: "Kokoro Плюс" });
    await expect(plus).toContainText(/2,99.*в месяц.*19,99.*в год, выгоднее на 44%/);
    await expect(page.getByRole("link", { name: "Правила возврата" })).toHaveAttribute("href", "/refund.html");

    await page.getByRole("link", { name: "Начать бесплатно" }).click();
    await expect(page.getByRole("button", { name: "Войти через Google" })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
});

test.describe("Гость: страница с ценами умещается на узком телефоне", () => {
    for (const locale of ["fr", "de", "pt", "tr"]) {
        test.describe(locale, () => {
            test.use({ locale, viewport: { width: 360, height: 740 } });
            test("без прокрутки вбок", async ({ page }) => {
                await openAsGuest(page, "/about");
                await expect(page.getByRole("article")).toHaveCount(2);
                expect(await page.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBe(0);
                await expect(page.locator("footer a").first()).toHaveAttribute("href", "/en/terms.html");
            });
        });
    }
});
