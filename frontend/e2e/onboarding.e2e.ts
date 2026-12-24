import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test("«Как пользоваться» с другой страницы: сначала главная, потом подсказка с картинкой котика", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations: true });
    await page.goto("/settings");
    await page.waitForSelector("#splash", { state: "hidden" });
    await page.locator("header button").last().click();
    await page.getByRole("button", { name: /Как пользоваться/ }).click();

    const dialog = page.getByRole("dialog", { name: "Обучение" });
    await expect(dialog).toBeVisible();
    await expect(page.locator("main > div").last()).toHaveCSS("opacity", "1");
    await expect(dialog.locator("[data-cat] img")).toBeVisible();
    await expect(dialog.locator("canvas")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Пропустить" }).click();
    await expect(dialog).toBeHidden();
});
