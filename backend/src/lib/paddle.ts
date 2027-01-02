import crypto from "crypto";

import type { SubscriptionPeriod } from "@recipe/common";

// Оплата на сайте через Paddle: https://developer.paddle.com. Всё берётся в кабинете Paddle и задаётся на Render.
// Пока чего-то нет, подписка выключена: не видно кнопок и не действует месячный лимит
export function getPaddle() {
    const {
        PADDLE_API_KEY: apiKey,
        PADDLE_WEBHOOK_SECRET: webhookSecret,
        PADDLE_CLIENT_TOKEN: clientToken,
        PADDLE_PRICE_MONTH: month,
        PADDLE_PRICE_YEAR: year,
    } = process.env;
    if (!apiKey || !webhookSecret || !clientToken || !month || !year) return null;

    const prices: Record<SubscriptionPeriod, string> = { month, year };
    return { apiKey, webhookSecret, clientToken, prices };
}

// Токен песочницы начинается с test_, и ключ тогда тоже от песочницы
const getApiUrl = (clientToken: string) =>
    process.env.PADDLE_API_URL ?? (clientToken.startsWith("test_") ? "https://sandbox-api.paddle.com" : "https://api.paddle.com");

const TIMEOUT_MS = 15_000;

export async function callPaddle<T>(path: string, body: unknown): Promise<T> {
    const paddle = getPaddle();
    if (!paddle) throw new Error("Paddle не настроен");

    const response = await fetch(`${getApiUrl(paddle.clientToken)}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${paddle.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const answer = await response.json().catch(() => null) as { data?: T; error?: { code?: string } } | null;
    if (!response.ok || !answer?.data) throw new Error(`Paddle ответил ${response.status} ${answer?.error?.code ?? ""}`.trim());
    return answer.data;
}

// Повтор старого перехваченного запроса не примем. Пять минут, а не пять секунд, как в их библиотеке: сервер мог просыпаться
const SIGNATURE_MAX_AGE_SECONDS = 5 * 60;

// Заголовок Paddle-Signature: ts=…;h1=…. Пока меняют секрет, h1 бывает несколько
export function isPaddleSignature(body: Buffer, header: string | undefined, secret: string, now = Date.now()): boolean {
    const parts = (header ?? "").split(";").map((part) => part.trim().split("="));
    const ts = parts.find(([key]) => key === "ts")?.[1];
    if (!ts || !(Math.abs(now / 1000 - Number(ts)) <= SIGNATURE_MAX_AGE_SECONDS)) return false;

    const expected = crypto.createHmac("sha256", secret).update(`${ts}:`).update(body).digest();
    return parts.some(([key, value]) => {
        const signature = key === "h1" && value ? Buffer.from(value, "hex") : null;
        return signature?.length === expected.length && crypto.timingSafeEqual(signature, expected);
    });
}
