import { expect, test } from "@playwright/test";

// Мини-апп: сервер не принял подпись Telegram (401) — вместо пустого приложения экран с объяснением
test("мини-апп при 401 показывает экран ошибки входа", async ({ page }) => {
    await page.route((url) => url.pathname.startsWith("/api/"), (route) =>
        route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Unauthorized" }) }));

    const initData = encodeURIComponent("user=%7B%22id%22%3A1%7D&auth_date=1&hash=x");
    await page.goto(`/#tgWebAppData=${initData}&tgWebAppVersion=8.0&tgWebAppPlatform=android`);

    await expect(page.getByText("Не удалось войти через Telegram")).toBeVisible();
    await expect(page.getByRole("button", { name: "Закрыть" })).toBeVisible();
});
