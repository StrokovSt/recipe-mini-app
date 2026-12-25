import { describe, expect, it } from "vitest";

import prisma from "../lib/prisma";
import { newUser } from "../test/client";
import { gemini, SOUP } from "../test/gemini";

const TEXT = "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить 30 минут.";
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

// Импорт, который остался от другого процесса
async function abandon(data: object) {
    const user = newUser();
    const userId = (await user.get("/api/me")).body.id as string;
    const { id } = await prisma.recipeImport.create({ data: { userId, kind: "text", language: "ru", input: { text: TEXT }, ...data } });
    return { user, id };
}

describe("очередь импортов", () => {
    it("продолжает импорт умершего процесса, когда о нём спрашивают", async () => {
        const { user, id } = await abandon({ attempts: 1, lockedUntil: minutesAgo(1) });

        expect((await user.get(`/api/imports/${id}?wait=20`)).body).toMatchObject({ status: "done", result: { title: SOUP.title } });
        expect(await prisma.recipeImport.findUnique({ where: { id } })).toMatchObject({ attempts: 2, input: null, lockedUntil: null });
    });

    it("не трогает импорт, над которым работает другой процесс, и видит его итог", async () => {
        const { user, id } = await abandon({ attempts: 1, lockedUntil: new Date(Date.now() + 60_000) });
        const waiting = user.get(`/api/imports/${id}?wait=20`);
        setTimeout(() => void prisma.recipeImport.update({ where: { id }, data: { status: "done", result: { title: "Готово там" } } }).then(), 500);

        expect((await waiting).body).toMatchObject({ status: "done", result: { title: "Готово там" } });
        expect(gemini.requests).toHaveLength(0);
    });

    it("после трёх попыток сдаётся", async () => {
        const { user, id } = await abandon({ attempts: 3, lockedUntil: minutesAgo(1) });

        expect((await user.get(`/api/imports/${id}?wait=20`)).body).toMatchObject({ status: "failed", errorCode: "IMPORT_INTERRUPTED" });
        expect(gemini.requests).toHaveLength(0);
    });

    it("импорт старой версии сервера без данных: свежий ждёт, давний закрывает", async () => {
        const fresh = await abandon({ input: undefined });
        const old = await abandon({ input: undefined, createdAt: minutesAgo(11) });

        expect((await fresh.user.get("/api/imports")).body[0].status).toBe("pending");
        expect((await old.user.get("/api/imports")).body[0]).toMatchObject({ status: "failed", errorCode: "IMPORT_INTERRUPTED" });
    });

    it("итог опоздавшего процесса не затирает чужой", async () => {
        const user = newUser();
        let finish = () => {};
        gemini.reply(() => new Promise((resolve) => (finish = () => resolve(SOUP))));
        const { id } = (await user.post("/api/imports", { text: TEXT })).body;
        await expect.poll(() => gemini.requests.length).toBe(1);

        // Импорт перехватил и закончил другой процесс
        await prisma.recipeImport.update({ where: { id }, data: { attempts: 2, status: "done", result: { title: "Другой" } } });
        finish();
        await new Promise((resolve) => setTimeout(resolve, 300));

        expect((await user.get(`/api/imports/${id}?wait=5`)).body.result.title).toBe("Другой");
    });

    it("сразу распознаёт не больше трёх, остальные ждут и тоже доходят до конца", async () => {
        const user = newUser();
        let current = 0;
        let peak = 0;
        gemini.reply(async () => {
            current += 1;
            peak = Math.max(peak, current);
            await new Promise((resolve) => setTimeout(resolve, 100));
            current -= 1;
            return SOUP;
        });

        const ids: string[] = [];
        for (let i = 0; i < 6; i += 1) ids.push((await user.post("/api/imports", { text: TEXT })).body.id);
        const results = await Promise.all(ids.map((id) => user.get(`/api/imports/${id}?wait=20`)));

        expect(results.map(({ body }) => body.status)).toEqual(Array(6).fill("done"));
        expect(peak).toBeLessThanOrEqual(3);
    });
});
