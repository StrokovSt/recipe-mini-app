import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const TAKEN = "/profile?provider=telegram&error=account_already_linked_to_different_user";

const enableTelegram = (page: Page) => page.route("**/api/providers", (route) => route.fulfill({ json: ["google", "telegram"] }));

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
});

test("Страница входа: Telegram доступен, только когда включён на сервере", async ({ page }) => {
    await page.route("**/api/me", (route) => route.fulfill({ status: 401, json: { error: "Unauthorized" } }));
    await page.goto("/");
    const button = page.getByRole("button", { name: "Войти через Telegram" });
    await expect(button).toBeDisabled();
    await expect(button).toContainText("Скоро");

    await enableTelegram(page);
    let sent: Record<string, string> = {};
    await page.route("**/api/auth/sign-in/social", async (route) => {
        sent = route.request().postDataJSON();
        await route.fulfill({ json: { url: "/about?telegram" } });
    });
    await page.goto("/?error=access_denied&provider=telegram");
    await expect(button).toBeEnabled();
    await expect(button).not.toContainText("Скоро");
    await button.click();
    await page.waitForURL("**/about?telegram");

    // Ошибка прошлой попытки в адрес возврата не попадает
    expect(sent.provider).toBe("telegram");
    expect(new URL(sent.callbackURL).search).toBe("");
    expect(new URL(sent.errorCallbackURL).search).toBe("?provider=telegram");
});

test("Профиль: у Telegram уже есть рецепты, аккаунты объединяются после подтверждения", async ({ page }) => {
    await enableTelegram(page);
    let merged = 0;
    await page.route("**/api/me/telegram-merge", async (route) => {
        if (route.request().method() === "GET") return route.fulfill({ json: { recipes: 3, drafts: 1 } });
        merged += 1;
        await page.route("**/api/me", (me) => me.fulfill({ json: { id: "u", providers: ["google", "telegram"], recipeCount: 13, recipeLimit: 50, language: "ru", animations: false } }));
        return route.fulfill({ json: { id: "u", providers: ["google", "telegram"], recipeCount: 13, recipeLimit: 50, language: "ru", animations: false } });
    });

    await page.goto(TAKEN);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("рецепты: 3, черновики: 1");
    expect(merged).toBe(0);
    await dialog.getByRole("button", { name: "Объединить" }).click();

    await expect(page.getByText("Аккаунты объединены")).toBeVisible();
    await expect(page.getByText("Не привязан")).toHaveCount(0);
    await expect(page).toHaveURL("/profile");
    expect(merged).toBe(1);
});

test("Профиль: от объединения можно отказаться, а без предложения видно, что Telegram занят", async ({ page }) => {
    await enableTelegram(page);
    let offer: object | null = { recipes: 3, drafts: 1 };
    await page.route("**/api/me/telegram-merge", (route) => route.fulfill({ json: offer }));

    await page.goto(TAKEN);
    await page.getByRole("dialog").getByRole("button", { name: "Отмена" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL("/profile");

    offer = null;
    await page.goto(TAKEN);
    await expect(page.getByRole("alert")).toHaveText("Этот Telegram уже привязан к другому аккаунту");
    await page.goto(TAKEN.replace("telegram", "google"));
    await expect(page.getByRole("alert")).toHaveText("Этот Google уже привязан к другому аккаунту");
});
