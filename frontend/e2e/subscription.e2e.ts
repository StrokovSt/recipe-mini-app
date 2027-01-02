import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const ME = { id: "u", providers: ["google"], plan: "FREE", subscription: null, recipeCount: 10, aiEnabled: true, language: "ru", theme: null, animations: false };
const imports = (used: number) => ({ used, limit: 10, renewsAt: "2027-02-01T00:00:00.000Z" });
const SUBSCRIPTION = { period: "year", periodEnd: "2028-01-02T12:00:00.000Z", isCancelled: false, isPastDue: false };

// Ответ /api/me, который тест может поменять на ходу
async function openWith(page: Page, url: string, me: object) {
    const state = { me: { ...ME, ...me } };
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await mockPaddle(page);
    await page.route("**/api/me", (route) => route.fulfill({ json: state.me }));
    await page.goto(url);
    await page.waitForSelector("#splash", { state: "hidden" });
    return state;
}

// Поддельный Paddle: запоминает, что открыли, а оплату подтверждает тест
async function mockPaddle(page: Page) {
    await page.route("**/api/subscription/checkout", (route) => route.fulfill({ json: { token: "test_1", prices: { month: "pri_m", year: "pri_y" }, userId: "u" } }));
    await page.route("https://cdn.paddle.com/**", (route) => route.fulfill({
        contentType: "text/javascript",
        body: `window.calls = [];
            window.Paddle = {
                Environment: { set: (name) => calls.push(["environment", name]) },
                Initialize: ({ token, eventCallback }) => { calls.push(["token", token]); window.pay = () => eventCallback({ name: "checkout.completed" }); },
                Checkout: { open: (options) => calls.push(["open", options]), close: () => calls.push(["close"]) },
            };`,
    }));
}

test("Бесплатный план: выбор срока, оплата, Плюс включается сам", async ({ page }) => {
    const state = await openWith(page, "/profile", { monthlyImports: imports(7) });
    const plan = page.locator("section", { has: page.getByRole("heading", { name: "Бесплатный план" }) });
    await expect(plan).toContainText("7 из 10");
    await expect(plan).toContainText("1 февраля появятся ещё 10");

    await plan.getByRole("button", { name: "Что даёт Kokoro Плюс" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("radio", { name: /На год/ })).toBeChecked();
    await expect(sheet.getByRole("radio", { name: /На год/ })).toContainText("−44%");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await plan.getByRole("button", { name: "Что даёт Kokoro Плюс" }).click();
    await sheet.getByRole("radio", { name: /На год/ }).press("ArrowRight");
    await expect(sheet.getByRole("radio", { name: /На месяц/ })).toBeFocused();
    await sheet.getByRole("button", { name: /Оформить за .*2,99.* в месяц/ }).click();
    await expect(sheet).toBeHidden();

    type Calls = { calls: [string, unknown][]; pay: () => void };
    await expect.poll(() => page.evaluate(() => (window as unknown as Calls).calls)).toEqual([
        ["environment", "sandbox"],
        ["token", "test_1"],
        ["open", { items: [{ priceId: "pri_m", quantity: 1 }], customData: { userId: "u" }, settings: { theme: "light", locale: "ru" } }],
    ]);

    state.me = { ...state.me, plan: "PRO", monthlyImports: null, subscription: { ...SUBSCRIPTION, period: "month" } } as never;
    await page.evaluate(() => (window as unknown as Calls).pay());
    await expect(page.getByText("Kokoro Плюс включён. Спасибо!")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kokoro Плюс" })).toBeVisible();
    await expect(page.getByText("2 января 2028")).toBeVisible();
});

test("Окно оплаты не загрузилось: говорим об этом", async ({ page }) => {
    await openWith(page, "/profile", { monthlyImports: imports(7) });
    await page.route("https://cdn.paddle.com/**", (route) => route.abort());
    await page.getByRole("button", { name: "Что даёт Kokoro Плюс" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Оформить/ }).click();
    await expect(page.getByText("Окно оплаты не открылось")).toBeVisible();
});

test("Управление подпиской открывает страницу Paddle", async ({ page }) => {
    await openWith(page, "/profile", { plan: "PRO", monthlyImports: null, subscription: { ...SUBSCRIPTION, isCancelled: true } });
    await expect(page.getByText("Действует до")).toBeVisible();
    await expect(page.getByText("Подписка отменена, денег больше не спишем")).toBeVisible();
    await page.route("**/api/subscription/portal", (route) => route.fulfill({ json: { url: "/terms.html" } }));
    await page.getByRole("button", { name: "Управлять подпиской" }).click();
    await page.waitForURL("**/terms.html");
});

for (const [name, width, height] of [["телефон", 390, 844], ["планшет", 820, 1180], ["компьютер", 1440, 900]] as const) {
    test(`Остаток и конец лимита на странице нового рецепта: ${name}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        const state = await openWith(page, "/add", { monthlyImports: imports(7) });
        await expect(page.getByText("В этом месяце осталось 3 распознавания")).toBeVisible();

        state.me = { ...state.me, monthlyImports: imports(10) } as never;
        await page.reload();
        await expect(page.getByText("Все 10 распознаваний на этот месяц использованы")).toBeVisible();
        await expect(page.locator("main textarea")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Создать вручную" })).toBeEnabled();
        await page.getByRole("button", { name: "Не ждать, взять Плюс" }).click();
        await expect(page.getByRole("dialog")).toContainText("До 30 распознаваний в день");
    });
}

test("Компьютер: профиль с планом помещается на экран", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWith(page, "/profile", { monthlyImports: imports(7) });
    await expect(page.getByRole("heading", { name: "Бесплатный план" })).toBeVisible();
    expect(await page.locator("main").evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
});
