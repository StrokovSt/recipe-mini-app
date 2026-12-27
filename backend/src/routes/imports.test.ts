import { describe, expect, it } from "vitest";

import prisma from "../lib/prisma";
import { newUser, type TestUser } from "../test/client";
import { gemini, GeminiFailure, SOUP } from "../test/gemini";

const TEXT = "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить 30 минут.";

const wait = async (user: TestUser, id: string) => (await user.get(`/api/imports/${id}?wait=20`)).body;

describe("импорт", () => {
    it("распознаёт текст: категория и теги из списков человека", async () => {
        const user = newUser();
        const created = await user.post("/api/imports", { text: TEXT, sourceUrl: "https://t.me/cook/5" });
        expect(created.status).toBe(202);

        const done = await wait(user, created.body.id);
        const categories = (await user.get("/api/categories")).body as { id: string; name: string }[];

        expect(done.status).toBe("done");
        expect(done.result).toMatchObject({ title: SOUP.title, servings: 2, source: "telegram", sourceUrl: "https://t.me/cook/5" });
        expect(categories.find(({ id }) => id === done.result.categoryId)?.name).toBe("Супы");
        expect(done.result.tags).toHaveLength(1);
    });

    it("черновик создаётся один раз, импорт пропадает из списка", async () => {
        const user = newUser();
        const { id } = (await user.post("/api/imports", { text: TEXT })).body;
        await wait(user, id);

        const first = (await user.post(`/api/imports/${id}/draft`)).body;
        const second = (await user.post(`/api/imports/${id}/draft`)).body;

        expect(first.claimed).toBe(true);
        expect(second).toEqual({ claimed: false, draftId: first.draftId });
        expect((await user.get("/api/drafts")).body).toHaveLength(1);
        expect((await user.get("/api/imports")).body).toEqual([]);
    });

    it("в тексте нет рецепта: понятный код ошибки", async () => {
        gemini.reply(() => ({ title: "", ingredients: [], steps: [] }));
        const user = newUser();
        const { id } = (await user.post("/api/imports", { text: TEXT })).body;

        expect(await wait(user, id)).toMatchObject({ status: "failed", errorCode: "PARSE_FAILED" });
    });

    it("быстрая модель недоступна: рецепт распознаёт сильная", async () => {
        gemini.reply(({ model }) => (model === "test-lite" ? new GeminiFailure(429, "GenerateRequestsPerDay") : SOUP));
        const user = newUser();
        const { id } = (await user.post("/api/imports", { text: TEXT })).body;

        expect((await wait(user, id)).status).toBe("done");
        expect(gemini.requests.map(({ model }) => model)).toEqual(["test-lite", "test-strong", "test-lite"]);
    });

    it("за сутки распознаёт не больше 30: неудачи сервера и вчерашние не считаются", async () => {
        const user = newUser();
        const userId = (await user.get("/api/me")).body.id as string;
        const add = (count: number, data: object) =>
            prisma.recipeImport.createMany({ data: Array.from({ length: count }, () => ({ userId, kind: "url", language: "ru", status: "done", claimedAt: new Date(), ...data })) });

        await add(29, {});
        await add(5, { status: "failed", errorCode: "AI_UNAVAILABLE" });
        await add(5, { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
        expect((await user.post("/api/imports", { text: TEXT })).status).toBe(202);

        const { status, body } = await user.post("/api/imports", { text: TEXT });
        expect(status).toBe(429);
        expect(body.code).toBe("IMPORT_LIMIT_REACHED");
        expect((await newUser().post("/api/imports", { text: TEXT })).status).toBe(202);
    });

    it("пять раз подряд не рецепт: пауза на час, один рецепт её снимает", async () => {
        const user = newUser();
        const userId = (await user.get("/api/me")).body.id as string;
        const add = (minutesAgo: number, data: object) =>
            prisma.recipeImport.create({ data: { userId, kind: "url", language: "ru", createdAt: new Date(Date.now() - minutesAgo * 60_000), ...data } });
        const miss = { status: "failed", errorCode: "PARSE_FAILED" };

        for (const minutes of [50, 40, 30, 20]) await add(minutes, miss);
        // Сбой не на стороне человека счёт не прерывает и не увеличивает
        await add(15, { status: "failed", errorCode: "SOURCE_UNAVAILABLE" });
        expect((await user.post("/api/imports", { url: "нет" })).status).toBe(400);

        const last = await add(10, miss);
        const paused = await user.post("/api/imports", { text: TEXT });
        expect(paused).toMatchObject({ status: 429, body: { code: "IMPORT_PAUSED" } });
        expect((await newUser().post("/api/imports", { text: TEXT })).status).toBe(202);

        await prisma.recipeImport.update({ where: { id: last.id }, data: { createdAt: new Date(Date.now() - 61 * 60_000) } });
        await prisma.recipeImport.updateMany({ where: { userId, id: { not: last.id } }, data: { createdAt: new Date(Date.now() - 90 * 60_000) } });
        expect((await user.post("/api/imports", { text: TEXT })).status).toBe(202);
    });

    it("общий лимит на всех", async () => {
        const total = await prisma.recipeImport.count();
        process.env.IMPORTS_PER_DAY_TOTAL = "1";
        try {
            await newUser().post("/api/imports", { text: TEXT });
            expect(await newUser().post("/api/imports", { text: TEXT })).toMatchObject({ status: 429, body: { code: "AI_QUOTA_EXCEEDED" } });
        } finally {
            delete process.env.IMPORTS_PER_DAY_TOTAL;
        }
        expect(await prisma.recipeImport.count()).toBeLessThanOrEqual(total + 1);
        expect((await newUser().post("/api/imports", { text: TEXT })).status).toBe(202);
    });

    it("чужой импорт не виден", async () => {
        const { id } = (await newUser().post("/api/imports", { text: TEXT })).body;
        expect((await newUser().get(`/api/imports/${id}`)).status).toBe(404);
    });

    it.each([{ url: "http://127.0.0.1/" }, { url: "javascript:alert(1)" }, { text: "суп" }, {}])("не принимает %j", async (body) => {
        expect((await newUser().post("/api/imports", body)).status).toBe(400);
    });
});
