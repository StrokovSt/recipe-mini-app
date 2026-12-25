import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

// Один серый кадр 1080×1920
const TALL_VIDEO = "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAKVEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHYTbuMU6uEElTDZ1OsggEgTbuMU6uEHFO7a1OsggJ/7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsirXsYMPQkBNgI1MYXZmNjAuMTYuMTAxV0GNTGF2ZjYwLjE2LjEwMUSJiECPQAAAAAAAFlSua8OuAQAAAAAAADrXgQFzxYgTN4Ni0ZCBFpyBACK1nIN1bmSIgQCGhVZfVlA5g4EBI+ODhDuaygDgi7CCBDi6ggeAmoECElTDZ0CAc3OgY8CAZ8iaRaOHRU5DT0RFUkSHjUxhdmY2MC4xNi4xMDFzc9pjwItjxYgTN4Ni0ZCBFmfIpUWjh0VOQ09ERVJEh5hMYXZjNjAuMzEuMTAyIGxpYnZweC12cDlnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1QNPngQCjQM2BAACAgkmDQgBDcHf2ADgkHBlwGAAYYPov/DgAAAAAJ2ZCygMayZTBXqpUpgr1cqUyWCuVSZLBXqpUpgr1UqUwV6uVKZLBUAAAACdmQsoDGsmUwV6qVKYK9XKlMlgrlUmSwV6qVKYK9VKlMFerlSmSwVAAAAAnZkLKAxrJlMFeqlSmCvVypTJYK5VJksFeqlSmCvVSpTBXq5UpksFQZkLKAxvpVymCqlMFVJYKqSwVSleqlK9TKVymSrlMFVKYKqSwVUlgqlK9VKV6mUqAHFO7a5G7j7OBALeK94EB8YIBpvCBAw==";

for (const [name, width, height] of [["Окно Telegram на компьютере", 384, 590], ["Телефон боком", 844, 390], ["Компьютер", 1440, 900]] as const) {
    test(`${name}: вертикальное видео в форме помещается в окно целиком`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
        await mockApi(page);
        await page.route("https://example.org/tall.webm", route => route.fulfill({ contentType: "video/webm", body: Buffer.from(TALL_VIDEO, "base64") }));
        await page.route("**/api/drafts/d1", route => route.fulfill({
            json: {
                id: "d1", title: "Том ям", origin: "ai", source: "telegram",
                createdAt: "2026-10-25T10:00:00Z", updatedAt: "2026-10-25T10:00:00Z",
                data: { values: { title: "Том ям", video: "https://example.org/tall.webm" } },
            },
        }));
        await page.goto("/add/draft/d1");
        await page.getByRole("button", { name: "Смотреть видео" }).first().click();

        const dialog = page.getByRole("dialog");
        const video = dialog.locator("video");
        // Размер известен, когда видео загрузилось
        await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.videoHeight)).toBe(1920);
        const box = (await video.boundingBox())!;
        const close = (await dialog.getByRole("button", { name: "Закрыть" }).boundingBox())!;
        expect(box.width / box.height).toBeCloseTo(1080 / 1920, 1);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(close.y + close.height);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        // И не мельче, чем нужно
        expect(box.height).toBeGreaterThan(height * 0.65);
    });
}
