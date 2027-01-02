import { describe, expect, it } from "vitest";

import prisma from "../lib/prisma";
import { type Browser, newBrowser, newUser, request, type TestUser } from "../test/client";
import { approveLogin, lastTokenRequest } from "../test/telegramLogin";

const PAGE = "http://localhost:5173/profile";

// Путь человека: кнопка на сайте → страница Telegram → назад на сайт. Возвращает адрес, куда попал в конце
async function goThroughTelegram(browser: Browser, id: string, path = "/api/auth/sign-in/social", approvedCode?: string, page = PAGE) {
    const { body } = await browser.post(path, { provider: "telegram", callbackURL: page, errorCallbackURL: page });
    const auth = new URL(body.url);
    const code = approvedCode ?? approveLogin({ id: Number(id), name: "Аня" });
    const { location } = await browser.get(`/api/auth/callback/telegram?code=${code}&state=${auth.searchParams.get("state")}`);
    return { auth, location };
}

const link = (browser: Browser, id: string) => goThroughTelegram(browser, id, "/api/auth/link-social");

// Человек на сайте с аккаунтом Google. Входит через Telegram, а потом способ входа подменяем: настоящего Google в тестах нет
async function newGoogleUser() {
    const browser = newBrowser();
    const { telegramId } = newUser();
    await goThroughTelegram(browser, telegramId);
    const id = (await browser.get("/api/me")).body.id as string;
    await prisma.account.updateMany({ where: { userId: id }, data: { providerId: "google", accountId: `g${id}` } });
    await prisma.user.update({ where: { id }, data: { email: `${id}@example.com` } });
    return { browser, id };
}

const recipe = (title: string, extra: object = {}) => ({
    title,
    ingredients: [{ title: null, items: [{ name: "Лук", amount: 1, unit: "pcs" }] }],
    steps: [{ text: "Варить", images: [] }],
    ...extra,
});

describe("вход через Telegram на сайте", () => {
    it("/api/providers открыт без входа", async () => {
        expect((await request("GET", "/api/providers")).body).toEqual(["google", "telegram"]);
    });

    it("запрос к Telegram: свой адрес возврата, PKCE и подпись секретом", async () => {
        const { auth } = await goThroughTelegram(newBrowser(), newUser().telegramId);

        expect(auth.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback/telegram");
        expect(auth.searchParams.get("scope")).toBe("openid profile");
        expect(auth.searchParams.get("code_challenge_method")).toBe("S256");
        expect(lastTokenRequest.authorization).toBe(`Basic ${Buffer.from("100:test-client-secret").toString("base64")}`);
        expect(lastTokenRequest.body).toContain("code_verifier=");
        expect(lastTokenRequest.body).toContain("client_id=100");
    });

    it("новый человек получает аккаунт, и бот видит тот же", async () => {
        const bot = newUser();
        const browser = newBrowser();
        expect((await goThroughTelegram(browser, bot.telegramId)).location).toBe(PAGE);

        const me = (await browser.get("/api/me")).body;
        expect(me).toMatchObject({ name: "Аня", providers: ["telegram"] });
        expect((await bot.get("/api/me")).body.id).toBe(me.id);
    });

    it("после входа возвращает на ссылку «Сохранить себе», адрес рецепта в ней не теряется", async () => {
        const page = `http://localhost:5173/add/import?url=${encodeURIComponent("https://telegra.ph/Borshch-12-25")}`;
        const { location } = await goThroughTelegram(newBrowser(), newUser().telegramId, undefined, undefined, page);
        expect(location).toBe(page);
    });

    it("тот, кто начал с бота, попадает на сайте в свой аккаунт", async () => {
        const bot = newUser();
        await bot.post("/api/recipes", recipe("Из бота"));
        const browser = newBrowser();
        await goThroughTelegram(browser, bot.telegramId);

        expect((await browser.get("/api/recipes")).body).toMatchObject([{ title: "Из бота" }]);
    });

    it("с неверным кодом не пускает", async () => {
        const browser = newBrowser();
        const { location } = await goThroughTelegram(browser, "1", undefined, "чужой-код");

        expect(location).toContain("error=");
        expect((await browser.get("/api/me")).status).toBe(401);
    });
});

describe("привязка Telegram", () => {
    it("свободный Telegram привязывается сразу", async () => {
        const { browser, id } = await newGoogleUser();
        const bot = newUser();
        expect((await link(browser, bot.telegramId)).location).toBe(PAGE);

        expect((await browser.get("/api/me")).body.providers.sort()).toEqual(["google", "telegram"]);
        expect((await bot.get("/api/me")).body.id).toBe(id);
        expect((await browser.get("/api/me/telegram-merge")).body).toBeNull();
    });

    it("после отвязки с этим Telegram можно завести новый аккаунт", async () => {
        const bot = newUser();
        const browser = newBrowser();
        await goThroughTelegram(browser, bot.telegramId);
        const { id } = (await browser.get("/api/me")).body;
        await prisma.account.create({ data: { id: `google-${id}`, userId: id, providerId: "google", accountId: `g-${id}` } });

        expect((await browser.delete("/api/me/providers/telegram")).body.providers).toEqual(["google"]);
        expect((await browser.delete("/api/me/providers/google")).status).toBe(400);
        const fresh = await bot.get("/api/me");
        expect(fresh.status).toBe(200);
        expect(fresh.body.id).not.toBe(id);
    });

    it("у Telegram есть свои рецепты: предлагает объединить и переносит всё", async () => {
        const { browser, id } = await newGoogleUser();
        const bot = newUser();
        const categoriesOf = async (user: Browser | TestUser) => (await user.get("/api/categories")).body as { id: string; name: string; isDefault: boolean }[];
        const tagsOf = async (user: Browser | TestUser) => (await user.get("/api/tags")).body as { id: string; name: string }[];
        await browser.post("/api/recipes", recipe("С сайта"));

        // В боте: рецепт в общем разделе с общим тегом, в «Разном», в своём разделе, и черновик
        const soups = (await categoriesOf(bot)).find(({ name }) => name === "Супы")!;
        const quick = (await tagsOf(bot)).find(({ name }) => name === "быстро")!;
        const own = (await bot.post("/api/categories", { name: "Бабушкины" })).body;
        await bot.post("/api/recipes", recipe("Суп", { categoryId: soups.id, tags: [quick.id] }));
        await bot.post("/api/recipes", recipe("Разное"));
        await bot.post("/api/recipes", recipe("Пирог", { categoryId: own.id }));
        await bot.post("/api/drafts", { title: "Черновик", origin: "ai", data: { values: { categoryId: soups.id, tagIds: [quick.id] } } });
        const oldId = (await bot.get("/api/me")).body.id;
        const accessUntil = new Date(Date.now() + 86_400_000);
        await prisma.subscription.create({ data: { id: `sub-${oldId}`, userId: oldId, customerId: "ctm", status: "active", period: "year", accessUntil, eventAt: new Date() } });

        const { location } = await link(browser, bot.telegramId);
        expect(location).toContain("error=account_already_linked_to_different_user");
        expect((await browser.get("/api/me/telegram-merge")).body).toEqual({ recipes: 3, drafts: 1 });

        // Два нажатия подряд: перенос один
        const answers = await Promise.all([browser.post("/api/me/telegram-merge"), browser.post("/api/me/telegram-merge")]);
        expect(answers.map(({ status }) => status).sort()).toEqual([200, 404]);

        const categories = await categoriesOf(browser);
        const recipes = (await browser.get("/api/recipes")).body as { title: string; category: { name: string }; tags: { tag: { name: string } }[] }[];
        expect(Object.fromEntries(recipes.map(({ title, category }) => [title, category.name]))).toEqual({ "С сайта": "Разное", Суп: "Супы", Разное: "Разное", Пирог: "Бабушкины" });
        expect(recipes.find(({ title }) => title === "Суп")?.tags.map(({ tag }) => tag.name)).toEqual(["быстро"]);
        expect(new Set(categories.map(({ name }) => name)).size).toBe(categories.length);
        expect(categories.filter(({ isDefault }) => isDefault)).toHaveLength(1);

        const [draft] = (await browser.get("/api/drafts")).body;
        const { values } = (await browser.get(`/api/drafts/${draft.id}`)).body.data;
        expect(values.categoryId).toBe(categories.find(({ name }) => name === "Супы")?.id);
        expect((await tagsOf(browser)).map((tag) => tag.id)).toContain(values.tagIds[0]);

        // Бот теперь в общем аккаунте, старого больше нет
        expect((await bot.get("/api/me")).body).toMatchObject({ id, recipeCount: 4, plan: "PRO", subscription: { period: "year" } });
        expect(await prisma.user.count({ where: { id: oldId } })).toBe(0);
        expect(await prisma.category.count({ where: { userId: oldId } })).toBe(0);
    });

    it("аккаунты на разных языках: «Супы» и «Soups» — один раздел", async () => {
        const { browser } = await newGoogleUser();
        const bot = newUser();
        await browser.get("/api/categories");
        await prisma.user.update({ where: { id: (await browser.get("/api/me")).body.id }, data: { language: "en" } });
        await browser.get("/api/me");

        const old = (await bot.get("/api/categories")).body as { id: string; name: string }[];
        await bot.post("/api/recipes", recipe("Борщ", { categoryId: old.find(({ name }) => name === "Супы")!.id }));
        // Удалённый на сайте базовый раздел приходит из бота и называется уже по-английски
        const english = (await browser.get("/api/categories")).body as { id: string; name: string }[];
        await browser.delete(`/api/categories/${english.find(({ name }) => name === "Salads")!.id}`);
        await link(browser, bot.telegramId);
        expect((await browser.post("/api/me/telegram-merge")).status).toBe(200);

        expect((await browser.get("/api/recipes")).body).toMatchObject([{ title: "Борщ", category: { name: "Soups" } }]);
        const names = ((await browser.get("/api/categories")).body as { name: string }[]).map(({ name }) => name).sort();
        expect(names).toEqual(english.map(({ name }) => name).sort());
    });

    it("чужое или старое предложение не принять", async () => {
        const { browser, id } = await newGoogleUser();
        const bot = newUser();
        await bot.post("/api/recipes", recipe("Из бота"));
        await link(browser, bot.telegramId);

        const stranger = await newGoogleUser();
        expect((await stranger.browser.post("/api/me/telegram-merge")).status).toBe(404);

        await prisma.verification.updateMany({ where: { identifier: `telegram-merge:${id}` }, data: { expiresAt: new Date(0) } });
        expect((await browser.post("/api/me/telegram-merge")).status).toBe(404);
        expect((await bot.get("/api/recipes")).body).toHaveLength(1);
    });
});
