import { PrismaClient } from "@prisma/client";

import { isDbUnreachable } from "./dbError";

// Бесплатный Neon засыпает без запросов, а просыпаясь, иногда отвечает дольше пяти секунд, которые Prisma ждёт сама.
// Тогда падали все первые запросы разом. Поэтому ждём соединения дольше, а не вышло — пробуем ещё раз.
// До базы такой запрос не дошёл, поэтому повторять можно и запись
const CONNECT_TIMEOUT_S = 15;
// Соседние запросы ждут того же соединения и не должны сдаться раньше
const POOL_TIMEOUT_S = 20;
const WAKE_ATTEMPTS = 3;
const WAKE_RETRY_MS = 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Заданное в самом адресе не меняем
export function withTimeouts(address: string) {
    const url = new URL(address);
    Object.entries({ connect_timeout: CONNECT_TIMEOUT_S, pool_timeout: POOL_TIMEOUT_S }).forEach(([name, seconds]) => {
        if (!url.searchParams.has(name)) url.searchParams.set(name, String(seconds));
    });
    return url.toString();
}

export async function waitForDb<T>(action: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
        try {
            return await action();
        }
        catch (error) {
            if (!isDbUnreachable(error) || attempt >= WAKE_ATTEMPTS) throw error;
            await sleep(WAKE_RETRY_MS * attempt);
        }
    }
}

const address = process.env.DATABASE_URL;

// Начало транзакции сюда не попадает, ей помогает только долгое ожидание соединения
const prisma = new PrismaClient(address ? { datasourceUrl: withTimeouts(address) } : undefined).$extends({
    query: {
        $allOperations: ({ args, query }) => waitForDb(() => query(args)),
    },
});

export default prisma;
