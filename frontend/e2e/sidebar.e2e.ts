import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test.use({ viewport: { width: 1366, height: 865 }, isMobile: false, hasTouch: false });

test("Боковая надпись остаётся на фоне при смене страниц", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations: true });
    await page.goto("/");
    const margin = page.locator('[lang="ja"][aria-hidden="true"]').filter({ hasText: "家庭料理の記録" });
    await expect(margin).toBeVisible();
    const original = await margin.elementHandle();
    for (const path of ["/sections", "/add/drafts", "/"]) {
        await page.locator(`#desktop-library a[href="${path}"]`).first().click();
        await expect(page).toHaveURL(path);
        await expect(margin).toHaveCount(1);
        expect(await margin.evaluate((el, previous) => el === previous, original)).toBe(true);
    }
});

test("Панель и край страницы перемещаются вместе в обе стороны", async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("onboardingDone", "true");
        localStorage.setItem("animations", "on");
    });
    await mockApi(page, { animations: true });
    await page.goto("/");
    const toggle = page.locator('[aria-controls="desktop-library"]');
    const strip = page.locator("main nav").filter({ hasText: "Супы" });
    await expect(page.locator("#desktop-library")).toHaveCSS("width", "256px");
    await expect(strip).toBeHidden();
    for (const width of [69, 256]) {
        const halfway = await toggle.evaluate(async (button: HTMLElement) => {
            button.click();
            await new Promise(requestAnimationFrame);
            const root = document.documentElement;
            const transition = root.getAnimations().find(a =>
                a instanceof CSSTransition && a.transitionProperty === "--size-side-nav"
            );
            if (!transition) throw Error("Нет перехода ширины боковой панели");
            transition.pause();
            transition.currentTime = Number(transition.effect!.getTiming().duration) / 2;
            const edge = document.querySelector("#desktop-library")!.getBoundingClientRect().right;
            const content = document.querySelector("main")!.getBoundingClientRect().left;
            const margin = document.querySelector('[lang="ja"][aria-hidden="true"]')!.getBoundingClientRect().left;
            transition.play();
            return { edge, content, margin };
        });
        expect(halfway.edge).toBeGreaterThan(69);
        expect(halfway.edge).toBeLessThan(256);
        expect(halfway.edge).toBeCloseTo(halfway.content);
        expect(halfway.margin).toBeCloseTo(halfway.edge);
        await expect(page.locator("#desktop-library")).toHaveCSS("width", width + "px");
        await expect(strip).toBeVisible({ visible: width === 69 });
        if (width === 69) {
            await expect(strip.locator("img").first()).toHaveCSS("width", "26px");
        }
    }
});

test("Карточки доходят до правого края и при свёрнутом меню, переход к созданию не сдвигает меню", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations: true });
    const nav = page.locator("#desktop-library");
    const toggle = page.locator('[aria-controls="desktop-library"]');
    for (const path of ["/sections", "/add/drafts"]) {
        await page.goto(path);
        const card = page.locator("main article:has(a)").first();
        await expect(card).toBeVisible();
        for (const size of [69, 256]) {
            await toggle.click();
            await expect(nav).toHaveCSS("width", size + "px");
            await expect.poll(() => card.evaluate(element => {
                const grid = element.parentElement!;
                const { gridTemplateColumns, columnGap } = getComputedStyle(grid);
                const columns = gridTemplateColumns.split(" ").map(parseFloat);
                return columns.reduce((sum, width) => sum + width, 0) + (columns.length - 1) * parseFloat(columnGap) - grid.clientWidth;
            })).toBeCloseTo(0, 0);
        }
    }
    const home = nav.locator('a[href="/"]');
    const top = (await home.boundingBox())!.y;
    await nav.locator('a[href="/add"]').click();
    await expect(nav.locator('a[href="/add"]')).toHaveAttribute("aria-current", "page");
    expect((await home.boundingBox())!.y).toBeCloseTo(top);
});
