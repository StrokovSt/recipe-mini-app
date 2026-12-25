import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { errorHandler } from "../middleware/errorHandler";
import { botApi, startBotApi } from "../test/botApi";
import { newUser } from "../test/client";
import { gemini, GeminiFailure } from "../test/gemini";
import { alertAdmin } from "./alerts";

beforeAll(startBotApi);
afterEach(() => {
    delete process.env.ADMIN_TELEGRAM_ID;
    botApi.reset();
});

const alerts = () => botApi.requests.filter(({ method }) => method === "sendMessage").map(({ params }) => params);

describe("уведомления хозяину", () => {
    it("без ADMIN_TELEGRAM_ID ничего не отправляет", async () => {
        alertAdmin("off", "Ошибка");
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(alerts()).toEqual([]);
    });

    it("одна ошибка — одно сообщение в час, повторы считает", async () => {
        process.env.ADMIN_TELEGRAM_ID = "42";
        const now = vi.spyOn(Date, "now");
        try {
            const start = new Date().getTime();
            now.mockReturnValue(start);
            alertAdmin("same", "База не отвечает", new Error("Invalid `prisma.user.create()` invocation:\n{ name: \"Аня\" }\n\nСоединение закрыто"));
            alertAdmin("same", "База не отвечает");
            alertAdmin("same", "База не отвечает");
            await vi.waitFor(() => expect(alerts()).toHaveLength(1));
            expect(alerts()[0]).toEqual({ chat_id: "42", text: "⚠️ База не отвечает\n\nСоединение закрыто" });

            now.mockReturnValue(start + 61 * 60 * 1000);
            alertAdmin("same", "База не отвечает");
            await vi.waitFor(() => expect(alerts()).toHaveLength(2));
            expect(alerts()[1].text).toContain("повторилось раз: 2");
        }
        finally {
            now.mockRestore();
        }
    });

    it("ошибка сервера: в сообщении адрес без id", async () => {
        process.env.ADMIN_TELEGRAM_ID = "42";
        const res = { headersSent: false, status: vi.fn().mockReturnThis(), json: vi.fn() };
        const req = { method: "GET", baseUrl: "/api/recipes", route: { path: "/:id" }, path: "/secret-id" };
        errorHandler(new Error("Сломалось"), req as never, res as never, vi.fn());

        await vi.waitFor(() => expect(alerts()).toHaveLength(1));
        expect(alerts()[0].text).toBe("⚠️ Ошибка сервера: GET /api/recipes/:id\n\nСломалось");
        expect(res.status).toHaveBeenCalledWith(500);
    });

    it("распознавание: пишет о наших сбоях, а не о текстах без рецепта", async () => {
        process.env.ADMIN_TELEGRAM_ID = "42";
        const user = newUser();
        const run = async () => {
            const { id } = (await user.post("/api/imports", { text: "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить." })).body;
            return (await user.get(`/api/imports/${id}?wait=20`)).body;
        };

        gemini.reply(() => ({ title: "", ingredients: [], steps: [] }));
        expect((await run()).errorCode).toBe("PARSE_FAILED");
        expect(alerts()).toEqual([]);

        gemini.reply(() => new GeminiFailure(429, "GenerateRequestsPerDay"));
        const { errorCode } = await run();
        expect(errorCode).toBe("AI_QUOTA_EXCEEDED");
        await vi.waitFor(() => expect(alerts()).toHaveLength(1));
        expect(alerts()[0].text).toContain("закончился лимит ИИ");
    });
});
