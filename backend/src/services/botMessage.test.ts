import { createHmac } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { botApi, startBotApi } from "../test/botApi";
import { newUser, request, type TestUser } from "../test/client";

const TEXT = "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить 30 минут.";
const SITE = "https://kokoro.test";

beforeAll(startBotApi);
beforeEach(() => {
    botApi.reset();
    vi.stubEnv("FRONTEND_URL", `${SITE}/`);
    return () => {
        vi.unstubAllEnvs();
    };
});

// Рецепт прислали боту: черновик готов, сообщение с кнопкой отправлено
const receive = async (user: TestUser, lang = "ru") => {
    const { id } = (await user.post("/api/imports", { text: TEXT })).body;
    const { result } = (await user.get(`/api/imports/${id}?wait=20`)).body;
    const { draftId } = (await user.post(`/api/imports/${id}/draft`, { message: { chatId: 5, messageId: 77, lang } })).body;
    return { draftId, importId: id, categoryId: result.categoryId };
};

const save = (user: TestUser, draftId: string, categoryId: string, title = "Суп <с луком>") =>
    user.post("/api/recipes", {
        title, categoryId, draftId, source: "other", sourceUrl: "", media: [], tags: [],
        ingredients: [{ title: null, items: [{ name: "Лук", amount: 3, unit: "pcs" }] }],
        steps: [{ text: "Варить.", images: [] }],
    });

// Подпись мини-аппа, как у настоящего Telegram
const signInitData = (id: string) => {
    const fields = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: Number(id) }) };
    const key = createHmac("sha256", "WebAppData").update(process.env.TELEGRAM_TOKEN!).digest();
    const text = Object.entries(fields).map(([name, value]) => `${name}=${value}`).join("\n");
    return new URLSearchParams({ ...fields, hash: createHmac("sha256", key).update(text).digest("hex") }).toString();
};

describe("сообщение бота о распознанном рецепте", () => {
    it("рецепт сохранили: вместо «Проверить и сохранить» кнопки на рецепт и на статью, один раз", async () => {
        const user = newUser();
        const { draftId, categoryId } = await receive(user);
        expect((await save(user, draftId, categoryId)).status).toBe(201);

        await vi.waitFor(() => expect(botApi.edits).toHaveLength(1));
        expect(botApi.edits[0]).toEqual({
            chat_id: 5,
            message_id: 77,
            parse_mode: "HTML",
            text: "<b>Суп &lt;с луком&gt;</b>\n\nРецепт сохранён в коллекцию.",
            reply_markup: {
                inline_keyboard: [
                    [{ text: "Открыть рецепт", web_app: { url: `${SITE}/recipe/${draftId}` } }],
                    [{ text: "Читать в Telegram", callback_data: `read:${draftId}` }],
                ],
            },
        });

        // Повтор сохранения сообщение больше не трогает
        await save(user, draftId, categoryId);
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(botApi.edits).toHaveLength(1);
    });

    it("черновик удалили: кнопки больше нет, текст на языке человека", async () => {
        const user = newUser();
        const { draftId } = await receive(user, "en");
        await user.delete(`/api/drafts/${draftId}`);

        await vi.waitFor(() => expect(botApi.edits).toHaveLength(1));
        expect(botApi.edits[0].text).toContain("The draft was deleted");
        expect(botApi.edits[0]).not.toHaveProperty("reply_markup");
    });

    it("язык бота любой из языков сайта, другой не принимаем", async () => {
        const user = newUser();
        const { draftId } = await receive(user, "ja");
        await user.delete(`/api/drafts/${draftId}`);
        await vi.waitFor(() => expect(botApi.edits).toHaveLength(1));
        expect(botApi.edits[0].text).toContain("下書きを削除しました");

        const unknown = await receive(user, "xx");
        await user.delete(`/api/drafts/${unknown.draftId}`);
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(botApi.edits).toHaveLength(1);
    });

    it("язык, выбранный в боте, приложение получает из аккаунта", async () => {
        const user = newUser();
        await user.patch("/api/me", { language: "es" });
        const { body } = await request("GET", "/api/me", { "x-init-data": signInitData(user.telegramId) });
        expect(body.language).toBe("es");
    });

    it("Telegram недоступен: рецепт всё равно сохраняется", async () => {
        const user = newUser();
        const { draftId, categoryId } = await receive(user);
        vi.stubEnv("TELEGRAM_API_ROOT", "http://127.0.0.1:1");
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        expect((await save(user, draftId, categoryId)).status).toBe(201);
        // Правка идёт в фоне: дожидаемся её здесь, чтобы она не попала в следующий тест
        await vi.waitFor(() => expect(warn).toHaveBeenCalledWith("Не удалось изменить сообщение бота:", expect.anything()));
        warn.mockRestore();
    });

    it("приложение своё сообщение подставить не может: только бот", async () => {
        const user = newUser();
        const { id } = (await user.post("/api/imports", { text: TEXT })).body;
        await user.get(`/api/imports/${id}?wait=20`);

        const headers = { "x-init-data": signInitData(user.telegramId) };
        const { body } = await request("POST", `/api/imports/${id}/draft`, headers, { message: { chatId: 6, messageId: 1, lang: "ru" } });
        expect(body.claimed).toBe(true);

        await user.delete(`/api/drafts/${body.draftId}`);
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(botApi.edits).toEqual([]);
    });
});
