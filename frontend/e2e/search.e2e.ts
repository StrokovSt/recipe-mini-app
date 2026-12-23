import { expect, type Page, test } from "@playwright/test";

import { mockApi } from "./api";

const open = async (page: Page, { animations = false, url = "/" } = {}) => {
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page, { animations });
    await page.goto(url);
    await page.waitForSelector("#splash", { state: "hidden" });
    await expect(cards(page).first()).toBeVisible();
    // Страница проявилась
    await page.waitForTimeout(animations ? 600 : 0);
};
const input = (page: Page) => page.locator("input[type=search]").first();
const cards = (page: Page) => page.locator("main [data-card]");
const titles = (page: Page) => cards(page).locator("h3").allTextContents();
const history = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("searchHistory") ?? "[]") as string[]);

// Самая слабая непрозрачность карточки (вместе со всеми блоками вокруг) и её места, пока меняется список
const filmCard = (page: Page, title: string) => page.evaluate(async name => {
    const frames: { opacity: number; x: number; y: number }[] = [];
    const start = performance.now();
    while (performance.now() - start < 1200) {
        const card = [...document.querySelectorAll<HTMLElement>("main [data-card]")].find(item => item.querySelector("h3")?.textContent === name);
        let opacity = card ? 1 : 0;
        for (let node: Element | null = card ?? null; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
        const { x, y } = card?.getBoundingClientRect() ?? { x: 0, y: 0 };
        frames.push({ opacity, x, y });
        await new Promise(requestAnimationFrame);
    }
    return frames;
}, title);

for (const { name, width, height } of [{ name: "Телефон", width: 390, height: 844 }, { name: "Планшет", width: 820, height: 1180 }, { name: "Компьютер", width: 1440, height: 900 }]) {
    test(`${name}: рецепт, который подошёл, переезжает на новое место и не гаснет`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, { animations: true });
        const all = await titles(page);
        const kept = all[2];

        const film = filmCard(page, kept);
        await input(page).fill(kept);
        const frames = await film;
        expect(await titles(page)).toEqual([kept]);
        expect(Math.min(...frames.map(({ opacity }) => opacity))).toBe(1);
        // Едет, а не прыгает: между первым и последним местом есть кадры по дороге
        const [first, last] = [frames[0], frames.at(-1)!];
        const distance = Math.hypot(first.x - last.x, first.y - last.y);
        expect(distance).toBeGreaterThan(100);
        const onTheWay = frames.filter(({ x, y }) => Math.hypot(x - last.x, y - last.y) > 5 && Math.hypot(x - first.x, y - first.y) > 5);
        expect(onTheWay.length).toBeGreaterThan(4);
        // Лишние карточки догорели и убраны
        await expect(page.locator("main [inert]")).toHaveCount(0);

        // Поиск очистили: список прежний, все карточки на месте и видны
        await input(page).fill("");
        await expect.poll(() => titles(page)).toEqual(all);
        await page.waitForTimeout(900);
        expect(await cards(page).evaluateAll(items => items.every(item => item.getAnimations().length === 0 && getComputedStyle(item).opacity === "1"))).toBe(true);
    });
}

test("Ничего не нашлось: сообщение, а после очистки снова весь список", async ({ page }) => {
    await open(page, { animations: true });
    const all = await titles(page);
    await input(page).fill("йцукен");
    await expect(page.locator('[data-cat="search"]')).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Очистить поиск" }).click();
    await expect.poll(() => titles(page)).toEqual(all);
    await expect(cards(page).first()).toBeVisible();
});

test("Буквы не теряются, даже когда список обновляется прямо во время набора", async ({ page }) => {
    await open(page);
    const text = "борщ с говядиной и пампушками";
    await input(page).focus();
    for (const letter of text) {
        await page.keyboard.type(letter);
        // Возле задержки поиска: адрес меняется, когда набирают следующую букву
        await page.waitForTimeout(145 + Math.random() * 15);
    }
    await expect(input(page)).toHaveValue(text);
    await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBe(text);
});

test("История помнит готовый запрос, а не обрывки", async ({ page }) => {
    await open(page);
    // Опечатка: список успел ответить, но человек ещё печатает
    await input(page).fill("боршч");
    await page.waitForTimeout(400);
    await input(page).fill("борщ");
    await page.waitForTimeout(300);
    expect(await history(page)).toEqual([]);
    // Открыл рецепт сразу, не дожидаясь: запрос закончен
    await cards(page).first().getByRole("link").click();
    await expect(page).toHaveURL(/\/recipe\//);
    expect(await history(page)).toEqual(["борщ"]);
});

test("Запрос с другой страницы попадает в историю по Enter", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => localStorage.setItem("onboardingDone", "true"));
    await mockApi(page);
    await page.goto("/sections");
    await page.waitForSelector("#splash", { state: "hidden" });
    await input(page).fill("Рамен");
    await input(page).press("Enter");
    await expect(cards(page).first()).toBeVisible();
    expect(await history(page)).toEqual(["Рамен"]);
});
