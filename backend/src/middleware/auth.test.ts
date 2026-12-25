import crypto from "node:crypto";
import { describe, expect, it } from "vitest";

import { request } from "../test/client";
import { verifyTelegramInitData } from "./auth";

const TOKEN = "100:test-token";

function sign(fields: Record<string, string>, token = TOKEN) {
    const check = Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("\n");
    const key = crypto.createHmac("sha256", "WebAppData").update(token).digest();
    return new URLSearchParams({ ...fields, hash: crypto.createHmac("sha256", key).update(check).digest("hex") }).toString();
}

const now = () => String(Math.floor(Date.now() / 1000));
const user = JSON.stringify({ id: 777001, first_name: "Аня" });

describe("подпись мини-аппа", () => {
    it("принимает верную подпись", () => {
        expect(verifyTelegramInitData(sign({ auth_date: now(), user }), TOKEN)?.id).toBe(777001);
    });

    it("не принимает подпись чужим токеном, изменённые данные и подпись старше суток", () => {
        const old = String(Math.floor(Date.now() / 1000) - 25 * 60 * 60);

        expect(verifyTelegramInitData(sign({ auth_date: now(), user }, "другой"), TOKEN)).toBeNull();
        expect(verifyTelegramInitData(sign({ auth_date: now(), user }).replace("777001", "777002"), TOKEN)).toBeNull();
        expect(verifyTelegramInitData(sign({ auth_date: old, user }), TOKEN)).toBeNull();
        expect(verifyTelegramInitData("", TOKEN)).toBeNull();
    });
});

describe("вход в API", () => {
    it("без входа отвечает 401, а /health открыт", async () => {
        expect((await request("GET", "/api/me")).status).toBe(401);
        expect((await request("GET", "/health")).body).toEqual({ ok: true });
    });

    it("не верит чужому Telegram id без секрета бота", async () => {
        expect((await request("GET", "/api/me", { "x-user-id": "777001" })).status).toBe(401);
        expect((await request("GET", "/api/me", { "x-user-id": "777001", "x-bot-secret": "wrong-bot-secret" })).status).toBe(401);
    });

    it("мини-апп и бот попадают в один аккаунт", async () => {
        const app = await request("GET", "/api/me", { "x-init-data": sign({ auth_date: now(), user }) });
        const bot = await request("GET", "/api/me", { "x-bot-secret": "test-bot-secret", "x-user-id": "777001" });

        expect(app.body.name).toBe("Аня");
        expect(bot.body.id).toBe(app.body.id);
    });
});
