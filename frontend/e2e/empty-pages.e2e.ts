import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

for (const [width, height] of [[390, 844], [820, 1180], [1440, 900]]) {
    test(`Между пустыми страницами карточка с котиком стоит на месте при ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
        await mockApi(page, { animations: true });
        await page.route("**/api/recipes", route => route.fulfill({ json: [] }));
        await page.route("**/api/drafts", route => route.fulfill({ json: [] }));
        const drafts = page.waitForResponse("**/api/drafts");
        await page.goto("/");
        await expect(page.locator("#splash")).toHaveCount(0);
        await expect(page.locator('[data-cat="empty"]')).toBeVisible();
        await drafts;
        // Код страниц и живой котик готовятся после первого действия
        await page.mouse.click(5, 300);
        await page.waitForLoadState("networkidle");

        // Каждый кадр: где котик, сколько их и насколько видна страница с ним
        const watch = (to: string, scene: string) => page.evaluate(async ({ to, scene }) => {
            const frames: string[] = [];
            history.pushState(null, "", to);
            dispatchEvent(new PopStateEvent("popstate"));
            const isArrived = () => !!document.querySelector(`main [data-cat="${scene}"]`);
            // И ещё столько, сколько идёт обычный переход
            let end = performance.now() + 5000;
            while (performance.now() < end) {
                if (isArrived() && end - performance.now() > 500) end = performance.now() + 500;
                // То, что попадёт на экран: высоту сообщения ставит ResizeObserver перед самой отрисовкой, наш сработает после него
                await new Promise<void>(resolve => requestAnimationFrame(() => {
                    const observer = new ResizeObserver(() => { observer.disconnect(); resolve(); });
                    observer.observe(document.body);
                }));
                const cats = [...document.querySelectorAll("main [data-cat]")];
                let opacity = 1;
                for (let node = cats[0]; node; node = node.parentElement!) opacity *= Number(getComputedStyle(node).opacity);
                const { x, y, width } = cats[0]?.getBoundingClientRect() ?? {};
                frames.push([cats.length, opacity, Math.round(x ?? 0), Math.round(y ?? 0), Math.round(width ?? 0)].join(" "));
            }
            return { places: [...new Set(frames)], isArrived: isArrived() };
        }, { to, scene });

        for (const [to, scene] of [["/add/drafts", "drafts"], ["/", "empty"]]) {
            const { places, isArrived } = await watch(to, scene);
            expect(isArrived).toBe(true);
            expect(places).toHaveLength(1);
        }
    });
}
