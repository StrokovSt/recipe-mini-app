import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

for (const width of [390, 1440]) {
    test(`Тема меняется сразу у всей страницы, кнопки и поля не отстают: ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript(() => {
            localStorage.setItem("onboardingDone", "true");
            localStorage.setItem("theme", "dark");
        });
        await mockApi(page, { animations: true });
        await page.goto("/settings");
        await page.waitForSelector("#splash", { state: "hidden" });

        // Свои переходы цвета, запущенные сменой темы, и фон строк языка и движения в следующем кадре
        const frame = page.evaluate(() => new Promise<{ late: string[]; rows: string[] }>(resolve => {
            new MutationObserver((_, observer) => {
                observer.disconnect();
                requestAnimationFrame(() => {
                    const rows = [
                        [...document.querySelectorAll("main button")].find(el => el.textContent?.includes("Russian"))!,
                        document.querySelector("main label:has([role=switch])")!,
                    ];
                    const late = document.getAnimations()
                        .filter(item => item instanceof CSSTransition && /color/.test(item.transitionProperty))
                        .map(item => (item.effect as KeyframeEffect).target!.outerHTML.slice(0, 80));
                    resolve({ late, rows: rows.map(el => getComputedStyle(el).backgroundColor) });
                });
            }).observe(document.documentElement, { attributeFilter: ["data-theme"] });
        }));
        await page.getByRole("radio", { name: "Светлая" }).click();

        const { late, rows } = await frame;
        expect(late).toEqual([]);
        expect(rows[0]).toBe(rows[1]);
        await expect(page.locator("html")).not.toHaveAttribute("data-theme-switching");
    });
}
