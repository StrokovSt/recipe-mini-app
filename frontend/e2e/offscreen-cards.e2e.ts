import { expect, test } from "@playwright/test";

import { mockApi } from "./api";

test("Телефон: карточки за экраном не рисуются, а место прокрутки не сдвигается", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.goto("/");
    const card = page.locator("[data-card]").first();
    const skipping = () => card.evaluate(el => getComputedStyle(el).contentVisibility);
    const height = () => page.locator("main").evaluate(el => el.scrollHeight);

    // Сначала список целиком: по нему меряется рост карточек
    await expect(card).toBeVisible();
    expect(await skipping()).toBe("visible");
    const full = await height();
    await expect.poll(skipping).toBe("auto");
    expect(await height()).toBe(full);

    await page.locator("main").evaluate(el => { el.scrollTop = 500; });
    await page.locator('footer [data-onboarding="add"]').click();
    await expect(page).toHaveURL(/\/add/);
    await page.goBack();
    // Вернулись: список сразу строится без лишних карточек и открывается на прежнем месте
    await expect(card).toBeAttached();
    expect(await skipping()).toBe("auto");
    expect(await height()).toBe(full);
    expect(await page.locator("main").evaluate(el => el.scrollTop)).toBe(500);
});
