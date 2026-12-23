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
        // На компьютере вместо строки языка открытый список, и выбранный в нём подсвечен
        if (width === 390) expect(rows[0]).toBe(rows[1]);
        await expect(page.locator("html")).not.toHaveAttribute("data-theme-switching");

        // Выбранная тема неактивна: повторное нажатие не запускает переход и ничего не сохраняет
        const saved: unknown[] = [];
        page.on("request", request => { if (request.method() === "PATCH") saved.push(request.postDataJSON()); });
        await page.evaluate(() => {
            const start = document.startViewTransition.bind(document);
            document.startViewTransition = update => {
                document.body.dataset.transitions = String(Number(document.body.dataset.transitions ?? 0) + 1);
                return start(update);
            };
        });
        for (let i = 0; i < 3; i++) await page.getByRole("radio", { name: "Светлая" }).click({ force: true });
        await page.getByRole("radio", { name: "Тёмная" }).click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        await expect(page.locator("body")).toHaveAttribute("data-transitions", "1");
        await expect.poll(() => saved).toEqual([{ theme: "dark" }]);
    });
}
