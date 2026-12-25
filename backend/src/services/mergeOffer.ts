import { randomUUID } from "crypto";

import prisma from "../lib/prisma";

// Человек привязывает Telegram, а у этого Telegram уже есть свой аккаунт (из бота или мини-аппа).
// Вход через Telegram он только что прошёл, значит, оба аккаунта его: запоминаем это на 10 минут и предлагаем объединить
const OFFER_MS = 10 * 60 * 1000;

export const toMergeIdentifier = (userId: string) => `telegram-merge:${userId}`;

export async function rememberMergeOffer(userId: string, telegramId: string) {
    const account = await prisma.account.findUnique({
        where: { providerId_accountId: { providerId: "telegram", accountId: telegramId } },
        select: { userId: true },
    });
    if (!account || account.userId === userId) return;

    const identifier = toMergeIdentifier(userId);
    await prisma.$transaction([
        prisma.verification.deleteMany({ where: { identifier } }),
        prisma.verification.create({ data: { id: randomUUID(), identifier, value: account.userId, expiresAt: new Date(Date.now() + OFFER_MS) } }),
    ]);
}

// Аккаунт, который можно присоединить. null — предложения нет или оно устарело
export async function findMergeOffer(userId: string): Promise<string | null> {
    const offer = await prisma.verification.findFirst({ where: { identifier: toMergeIdentifier(userId), expiresAt: { gt: new Date() } } });
    return offer?.value ?? null;
}
