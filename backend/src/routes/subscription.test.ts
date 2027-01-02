import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import prisma from "../lib/prisma";
import { base, newUser, type TestUser } from "../test/client";

const SECRET = "test-webhook-secret";
const DAY_MS = 24 * 60 * 60 * 1000;
const TEXT = "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить 30 минут.";

// Поддельный Paddle: запоминает запросы и отвечает как настоящий
const requests: { path: string; body: unknown; authorization?: string }[] = [];
let failure: { status: number; code: string } | null = null;
const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    requests.push({ path: req.url ?? "", body: JSON.parse(Buffer.concat(chunks).toString()), authorization: req.headers.authorization });
    res.writeHead(failure?.status ?? 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(failure ? { error: { code: failure.code } } : { data: { urls: { general: { overview: "https://paddle.test/portal" } } } }));
});

const ENV = {
    PADDLE_API_KEY: "test-key",
    PADDLE_WEBHOOK_SECRET: SECRET,
    PADDLE_CLIENT_TOKEN: "test_token",
    PADDLE_PRICE_MONTH: "pri_month",
    PADDLE_PRICE_YEAR: "pri_year",
};

beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    Object.assign(process.env, ENV, { PADDLE_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
});
afterAll(() => {
    [...Object.keys(ENV), "PADDLE_API_URL"].forEach((name) => delete process.env[name]);
    server.close();
});
beforeEach(() => {
    requests.length = 0;
    failure = null;
});

const sign = (body: string, secret = SECRET, seconds = Math.floor(Date.now() / 1000)) =>
    `ts=${seconds};h1=${crypto.createHmac("sha256", secret).update(`${seconds}:${body}`).digest("hex")}`;

const post = async (body: string, signature: string) =>
    (await fetch(`${base}/api/paddle/webhook`, { method: "POST", headers: { "Content-Type": "application/json", "Paddle-Signature": signature }, body })).status;

let lastId = 0;
const newId = () => `sub_${Date.now()}_${(lastId += 1)}`;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

// Событие Paddle о подписке
async function send(id: string, data: object, { type = "subscription.updated", occurredAt = new Date().toISOString() } = {}) {
    const body = JSON.stringify({
        event_type: type,
        occurred_at: occurredAt,
        data: {
            id,
            status: "active",
            customer_id: "ctm_1",
            custom_data: null,
            billing_cycle: { interval: "month", frequency: 1 },
            current_billing_period: { starts_at: inDays(0), ends_at: inDays(30) },
            scheduled_change: null,
            ...data,
        },
    });
    return post(body, sign(body));
}

const getMe = async (user: TestUser) => (await user.get("/api/me")).body;
const addImports = (userId: string, count: number, data: object = {}) =>
    prisma.recipeImport.createMany({
        data: Array.from({ length: count }, () => ({ userId, kind: "text", language: "ru", status: "done", claimedAt: new Date(), ...data })),
    });

describe("месячный лимит", () => {
    it("10 распознаваний в месяц: неудачи сервера и прошлый месяц не считаются", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        const now = new Date();
        const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()) - 1000);
        await addImports(id, 9);
        await addImports(id, 3, { status: "failed", errorCode: "AI_UNAVAILABLE" });
        await addImports(id, 3, { createdAt: lastMonth });

        expect((await getMe(user)).monthlyImports).toEqual({
            used: 9,
            limit: 10,
            renewsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1)).toISOString(),
        });
        expect((await user.post("/api/imports", { text: TEXT })).status).toBe(202);
        expect(await user.post("/api/imports", { text: TEXT })).toMatchObject({ status: 429, body: { code: "IMPORT_MONTH_LIMIT" } });
    });

    it("пока оплата не подключена, его нет", async () => {
        const user = newUser();
        await addImports((await getMe(user)).id, 15);
        delete process.env.PADDLE_API_KEY;
        try {
            expect((await getMe(user)).monthlyImports).toBeNull();
            expect((await user.post("/api/imports", { text: TEXT })).status).toBe(202);
            expect((await user.get("/api/subscription/checkout")).status).toBe(404);
        } finally {
            process.env.PADDLE_API_KEY = ENV.PADDLE_API_KEY;
        }
    });
});

describe("подписка", () => {
    it("оплата включает Плюс, отмена оставляет его до конца срока", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        await addImports(id, 12);
        expect((await user.get("/api/subscription/checkout")).body).toEqual({ token: "test_token", prices: { month: "pri_month", year: "pri_year" }, userId: id });

        const sub = newId();
        const endsAt = inDays(30);
        const period = { current_billing_period: { ends_at: endsAt } };
        expect(await send(sub, { custom_data: { userId: id }, ...period }, { type: "subscription.created" })).toBe(200);
        expect(await getMe(user)).toMatchObject({
            plan: "PRO",
            monthlyImports: null,
            subscription: { period: "month", periodEnd: endsAt, isCancelled: false, isPastDue: false },
        });
        expect((await user.post("/api/imports", { text: TEXT })).status).toBe(202);

        await send(sub, { ...period, scheduled_change: { action: "cancel", effective_at: endsAt } });
        expect(await getMe(user)).toMatchObject({ plan: "PRO", subscription: { isCancelled: true, periodEnd: endsAt } });
        expect((await prisma.user.findUniqueOrThrow({ where: { id } })).planExpiry?.toISOString()).toBe(endsAt);

        await send(sub, { status: "canceled", current_billing_period: null }, { type: "subscription.canceled" });
        expect(await getMe(user)).toMatchObject({ plan: "FREE", subscription: null, monthlyImports: { limit: 10 } });
    });

    it("срок прошёл, а событий нет: Плюс заканчивается сам", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        await send(newId(), { custom_data: { userId: id }, current_billing_period: { ends_at: inDays(-3) } });
        expect(await getMe(user)).toMatchObject({ plan: "FREE", subscription: null });
    });

    it("оплата не прошла: неделя на замену карты, повторные события её не продлевают", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        const sub = newId();
        const failedAt = inDays(-6);
        await send(sub, { custom_data: { userId: id } }, { occurredAt: inDays(-30) });
        await send(sub, { status: "past_due" }, { occurredAt: failedAt });
        await send(sub, { status: "past_due" });

        expect(await getMe(user)).toMatchObject({ plan: "PRO", subscription: { isPastDue: true } });
        const { accessUntil } = await prisma.subscription.findUniqueOrThrow({ where: { id: sub } });
        expect(accessUntil.getTime()).toBe(new Date(failedAt).getTime() + 7 * DAY_MS);
    });

    it("опоздавшее событие не возвращает старое состояние", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        const sub = newId();
        await send(sub, { custom_data: { userId: id }, status: "canceled", current_billing_period: null });
        await send(sub, { custom_data: { userId: id } }, { occurredAt: inDays(-1) });
        expect((await getMe(user)).plan).toBe("FREE");
    });

    it("подаренный бессрочный Плюс подписка не трогает", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        await prisma.user.update({ where: { id }, data: { plan: "PRO" } });
        await send(newId(), { custom_data: { userId: id }, status: "canceled", current_billing_period: null });
        expect(await getMe(user)).toMatchObject({ plan: "PRO", subscription: null });
    });

    it("подделку, старое и непонятное событие не принимает", async () => {
        const body = JSON.stringify({ event_type: "transaction.completed", occurred_at: inDays(0), data: {} });
        const seconds = Math.floor(Date.now() / 1000);
        expect(await post(body, sign(body, "чужой"))).toBe(401);
        expect(await post(body, sign(body, SECRET, seconds - 600))).toBe(401);
        expect(await post(`${body} `, sign(body))).toBe(401);
        expect(await post(body, "")).toBe(401);
        // Пока меняют секрет, подписей две
        expect(await post(body, sign(body).replace(";h1=", ";h1=00;h1="))).toBe(200);
        expect(await send(newId(), { custom_data: { userId: "нет такого" } })).toBe(200);
    });

    it("страница Paddle для управления открывается по своей подписке", async () => {
        const user = newUser();
        expect((await user.post("/api/subscription/portal")).status).toBe(404);

        const sub = newId();
        await send(sub, { custom_data: { userId: (await getMe(user)).id }, customer_id: "ctm_77" });
        expect((await user.post("/api/subscription/portal")).body).toEqual({ url: "https://paddle.test/portal" });
        expect(requests).toEqual([{ path: "/customers/ctm_77/portal-sessions", body: { subscription_ids: [sub] }, authorization: "Bearer test-key" }]);
    });

    it("удаление аккаунта отменяет подписку, а если не вышло, аккаунт остаётся", async () => {
        const user = newUser();
        const { id } = await getMe(user);
        const sub = newId();
        await send(sub, { custom_data: { userId: id } });

        failure = { status: 500, code: "internal_error" };
        expect((await user.delete("/api/me")).status).toBe(500);
        expect((await getMe(user)).id).toBe(id);

        failure = { status: 400, code: "subscription_is_canceled_action_invalid" };
        expect((await user.delete("/api/me")).status).toBe(204);
        expect(requests[1]).toMatchObject({ path: `/subscriptions/${sub}/cancel`, body: { effective_from: "immediately" } });
        expect(await prisma.subscription.count({ where: { id: sub } })).toBe(0);
    });
});
