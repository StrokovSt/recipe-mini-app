import type { AddressInfo } from "node:net";

import app from "../app";

const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
server.unref();
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

let lastId = Date.now();

interface Answer {
    status: number;
    // Тело ответа тесты разбирают сами
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: any;
}

export async function request(method: string, path: string, headers: Record<string, string> = {}, body?: unknown): Promise<Answer> {
    const response = await fetch(`${base}${path}`, {
        method,
        headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers },
        ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
}

// Новый человек: запросы идут настоящей дорогой бота (секрет и Telegram id). У каждого теста свой, поэтому данные не мешают друг другу
export function newUser() {
    lastId += 1;
    const headers = { "x-bot-secret": "test-bot-secret", "x-user-id": String(lastId) };
    const send = (method: string) => (path: string, body?: unknown) => request(method, path, headers, body);

    return { telegramId: String(lastId), get: send("GET"), post: send("POST"), patch: send("PATCH"), delete: send("DELETE") };
}

export type TestUser = ReturnType<typeof newUser>;
