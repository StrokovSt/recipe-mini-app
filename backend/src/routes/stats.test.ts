import { afterEach, describe, expect, it, vi } from "vitest";

import prisma from "../lib/prisma";
import { newUser, request } from "../test/client";

afterEach(() => {
    delete process.env.ADMIN_TELEGRAM_ID;
});

describe("статистика", () => {
    it("только хозяину и только через бота", async () => {
        const admin = newUser();
        expect((await admin.get("/api/stats")).status).toBe(404);

        process.env.ADMIN_TELEGRAM_ID = admin.telegramId;
        expect((await admin.get("/api/stats")).status).toBe(200);
        expect((await newUser().get("/api/stats")).status).toBe(404);
        // id хозяина без секрета бота ничего не даёт
        expect((await request("GET", "/api/stats", { "x-user-id": admin.telegramId })).status).toBe(401);
        expect((await request("GET", "/api/stats", { "x-user-id": admin.telegramId, "x-bot-secret": "wrong" })).status).toBe(401);
    });

    it("считает людей, рецепты, распознавания и токены", async () => {
        const admin = newUser();
        process.env.ADMIN_TELEGRAM_ID = admin.telegramId;
        const before = (await admin.get("/api/stats")).body;

        const user = newUser();
        const userId = (await user.get("/api/me")).body.id as string;
        await user.post("/api/recipes", {
            title: "Суп", ingredients: [{ title: null, items: [{ name: "Лук", amount: 1, unit: "pcs" }] }], steps: [{ text: "Варить", images: [] }],
        });
        const usage = [{ step: "text", model: "stats-model", input: 100, output: 20, ms: 1 }, { step: "weights", model: "stats-model", input: 10, output: 5, ms: 1 }];
        const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
        await prisma.recipeImport.createMany({
            data: [
                { userId, kind: "text", language: "ru", status: "done", usage },
                { userId, kind: "url", language: "ru", status: "failed", errorCode: "SOURCE_UNAVAILABLE" },
                { userId, kind: "text", language: "ru", status: "done", usage, createdAt: old },
            ],
        });
        await vi.waitFor(async () => expect((await prisma.user.findUniqueOrThrow({ where: { id: userId } })).lastSeenAt).not.toBeNull());

        const after = (await admin.get("/api/stats")).body;
        expect(after.users).toMatchObject({ total: before.users.total + 1, newWeek: before.users.newWeek + 1, withRecipes: before.users.withRecipes + 1 });
        expect(after.users.activeDay).toBeGreaterThan(before.users.activeDay);
        expect(after.recipes).toMatchObject({ total: before.recipes.total + 1, newWeek: before.recipes.newWeek + 1 });
        expect(after.imports).toMatchObject({ total: before.imports.total + 2, done: before.imports.done + 1, failed: before.imports.failed + 1 });
        expect(after.imports.ai).toContainEqual({ model: "stats-model", requests: 2, tokens: 135 });
    });
});
