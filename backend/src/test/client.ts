import type { AddressInfo } from "node:net";

import app from "../app";

const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
server.unref();
export const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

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

// Человек в браузере: куки сохраняются между запросами, переадресации не выполняются
export function newBrowser() {
    const cookies = new Map<string, string>();

    const send = async (method: string, path: string, body?: unknown) => {
        const response = await fetch(`${base}${path}`, {
            method,
            redirect: "manual",
            headers: {
                Origin: "http://localhost:5173",
                Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
                ...(body !== undefined && { "Content-Type": "application/json" }),
            },
            ...(body !== undefined && { body: JSON.stringify(body) }),
        });
        response.headers.getSetCookie().forEach((cookie) => {
            const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/) ?? [];
            if (/max-age=0/i.test(cookie)) cookies.delete(name);
            else cookies.set(name, value);
        });
        const text = await response.text();
        const isJson = response.headers.get("content-type")?.includes("json");
        return { status: response.status, location: response.headers.get("location") ?? "", body: isJson && text ? JSON.parse(text) : null };
    };

    return {
        get: (path: string) => send("GET", path),
        post: (path: string, body: unknown = {}) => send("POST", path, body),
        delete: (path: string) => send("DELETE", path),
    };
}

export type Browser = ReturnType<typeof newBrowser>;
