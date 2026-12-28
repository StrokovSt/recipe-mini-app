import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

// Панели вокруг приложения: Telegram красим сами, нижнюю панель PWA Chrome берёт из манифеста

const LIGHT = "#f0e7cc";
const DARK = "#1d1814";

type TelegramWindow = Window & { bars: Record<string, string> };

// Telegram на Android принимает команды через TelegramWebviewProxy, запоминаем последний присланный цвет
const openInTelegram = async (page: Page, version: string) => {
    await page.addInitScript(() => {
        const bars: Record<string, string> = {};
        Object.assign(window, {
            bars,
            TelegramWebviewProxy: {
                postEvent: (name: string, data: string) => {
                    const { color } = JSON.parse(data || "{}") ?? {};
                    if (color && /header|background|bottom_bar/.test(name)) bars[name] = color;
                },
            },
        });
    });
    await page.goto(`/settings#tgWebAppVersion=${version}&tgWebAppPlatform=android`);
    await expect(page.locator("#splash")).toHaveCount(0);
};

const getBars = (page: Page) => page.evaluate(() => (window as unknown as TelegramWindow).bars);

const allBars = (color: string) => ({
    web_app_set_header_color: color,
    web_app_set_background_color: color,
    web_app_set_bottom_bar_color: color,
});

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
    await mockApi(page);
});

test("панели Telegram меняются вместе с темой", async ({ page }) => {
    await openInTelegram(page, "8.0");
    expect(await getBars(page)).toEqual(allBars(LIGHT));

    await page.getByRole("radio", { name: "Тёмная" }).check({ force: true });
    await expect.poll(() => getBars(page)).toEqual(allBars(DARK));
});

test("старый Telegram без своих цветов открывается как раньше", async ({ page }) => {
    await openInTelegram(page, "6.0");
    // Сам SDK присылает при запуске свой белый цвет нижней панели, нашего быть не должно
    expect(Object.values(await getBars(page))).not.toContain(LIGHT);
    await expect(page.getByRole("radio", { name: "Тёмная" })).toBeAttached();
});

test("у тёмной темы свой манифест, приложение при этом то же самое", async ({ page }) => {
    const session = await page.context().newCDPSession(page);
    const getApp = async () => {
        const { url, data, errors } = await session.send("Page.getAppManifest");
        const { appId } = await session.send("Page.getAppId");
        expect(errors).toEqual([]);
        return { url, appId, manifest: JSON.parse(data ?? "{}") };
    };

    await page.goto("/");
    const light = await getApp();
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    const dark = await getApp();

    expect(dark.url).toContain("/manifest-dark.webmanifest");
    expect(dark.appId).toBe(light.appId);
    expect(dark.manifest).toEqual({ ...light.manifest, theme_color: "#1D1814", background_color: "#1D1814" });
});
