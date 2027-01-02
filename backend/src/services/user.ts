import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";

import type { AuthProvider } from "@recipe/common";

import { SESSION_CACHE_SECONDS } from "../lib/auth";
import { HttpError } from "../lib/httpError";
import prisma from "../lib/prisma";
import { toTelegramEmail } from "../lib/telegramLogin";
import { cleanUpFiles, findUserFileUrls } from "./media";
import { cancelSubscriptions } from "./subscription";
import { eraseRecipePages } from "./telegraph";

// Пользователь Телеграма из initData. У бота есть только id
export interface TelegramUser {
    id: number | string;
    first_name?: string;
    last_name?: string;
    photo_url?: string;
}

// Аккаунт удалили, а вход на этом устройстве ещё действует: 401, приложение покажет страницу входа
export async function getUser(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new HttpError(401, "Аккаунт удалён");
    return user;
}

// Недавно удалённые аккаунты. Другие устройства ещё несколько минут присылают куку с копией сессии,
// и без этого списка их запросы создавали бы удалённому пользователю категории и теги заново
const deletedUserIds = new Set<string>();

export const isDeletedUser = (userId: string) => deletedUserIds.has(userId);

function rememberDeletedUser(userId: string) {
    deletedUserIds.add(userId);
    setTimeout(() => deletedUserIds.delete(userId), SESSION_CACHE_SECONDS * 1000).unref();
}

const VISIT_STEP_MS = 60 * 60 * 1000;
const visits = new Map<string, number>();

// Отмечает визит, не чаще раза в час: писать в базу на каждый запрос незачем. Запрос человека этого не ждёт
export function rememberVisit(userId: string) {
    const now = Date.now();
    if (now - (visits.get(userId) ?? 0) < VISIT_STEP_MS) return;
    visits.set(userId, now);

    prisma.user.updateMany({ where: { id: userId }, data: { lastSeenAt: new Date(now) } }).catch((error) => {
        visits.delete(userId);
        console.warn("Не удалось отметить визит:", error instanceof Error ? error.message : error);
    });
}

// Язык рецепта: выбранный для рецептов, иначе язык интерфейса из настроек, иначе язык браузера, иначе русский (бот языка не присылает)
export async function getRecipeLanguage(userId: string, acceptLanguage?: string) {
    const { recipeLanguage, language } = await getUser(userId);
    return recipeLanguage ?? language ?? acceptLanguage?.match(/^[a-z]{2,3}/i)?.[0].toLowerCase() ?? "ru";
}

// Telegram id → id аккаунта. Мини-апп подписывает каждый запрос, и без памяти каждый шёл бы в базу.
// Связь меняется, только когда аккаунт удаляют (deleteUserData)
const telegramUserIds = new Map<string, string>();

const findTelegramAccount = (accountId: string) =>
    prisma.account.findUnique({
        where: { providerId_accountId: { providerId: "telegram", accountId } },
        select: { userId: true },
    });

// Аккаунт по Телеграму. Нет такого — создаём пользователя со способом входа «Телеграм»
export async function getTelegramUserId(telegramUser: TelegramUser): Promise<string> {
    const accountId = String(telegramUser.id);

    const cached = telegramUserIds.get(accountId);
    if (cached) return cached;

    const account = await findTelegramAccount(accountId);
    if (account) {
        telegramUserIds.set(accountId, account.userId);
        return account.userId;
    }

    const name = [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(" ");

    try {
        const user = await prisma.user.create({
            data: {
                id: randomUUID(),
                name,
                email: toTelegramEmail(accountId),
                image: telegramUser.photo_url,
                accounts: { create: { id: randomUUID(), providerId: "telegram", accountId } },
            },
        });
        return user.id;
    }
    catch (error) {
        // Первые запросы мини-аппа приходят разом: аккаунт уже создал соседний запрос
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const created = await findTelegramAccount(accountId);
            if (created) return created.userId;
        }
        throw error;
    }
}

// Отвязать способ входа. Последний не отвязывается: в аккаунт было бы не войти
export async function unlinkProvider(userId: string, provider: AuthProvider): Promise<boolean> {
    const accounts = await prisma.account.findMany({ where: { userId }, select: { providerId: true, accountId: true } });
    const account = accounts.find(({ providerId }) => providerId === provider);
    // После объединения у аккаунта бывает два Google: последним считается способ, а не запись
    if (!account || accounts.every(({ providerId }) => providerId === provider)) return false;

    await prisma.account.deleteMany({ where: { userId, providerId: provider } });

    if (provider === "telegram") {
        telegramUserIds.delete(account.accountId);
        // Освобождаем служебную почту: иначе с этим Telegram было бы не завести новый аккаунт
        await prisma.user.updateMany({ where: { id: userId, email: toTelegramEmail(account.accountId) }, data: { email: toTelegramEmail(userId) } });
    }
    return true;
}

// Аккаунт присоединили к другому: Telegram теперь ведёт в новый, а старая кука больше не действует
export function forgetMergedUser(fromId: string, toId: string) {
    telegramUserIds.forEach((id, telegramId) => {
        if (id === fromId) telegramUserIds.set(telegramId, toId);
    });
    rememberDeletedUser(fromId);
}

// Удаление аккаунта: рецепты, разделы, теги, черновики, импорты, сессии и способы входа, а потом и фото в Cloudinary,
// и страницы рецептов, которыми делились
export async function deleteUserData(userId: string, acceptLanguage?: string) {
    await cancelSubscriptions(userId);

    telegramUserIds.forEach((id, accountId) => {
        if (id === userId) telegramUserIds.delete(accountId);
    });

    // Ссылки на фото и страницы собираем до удаления: после него их уже не найти
    const fileUrls = await findUserFileUrls(userId);
    const shared = await prisma.recipe.findMany({ where: { userId, telegraphUrl: { not: null } }, select: { telegraphUrl: true } });
    const language = await getRecipeLanguage(userId, acceptLanguage);

    await prisma.$transaction([
        prisma.recipe.deleteMany({ where: { userId } }),
        prisma.category.deleteMany({ where: { userId } }),
        prisma.tag.deleteMany({ where: { userId } }),
        prisma.draft.deleteMany({ where: { userId } }),
        prisma.recipeImport.deleteMany({ where: { userId } }),
        prisma.user.delete({ where: { id: userId } }),
    ]);
    rememberDeletedUser(userId);

    cleanUpFiles(fileUrls);
    eraseRecipePages(shared.map(({ telegraphUrl }) => telegraphUrl), language);
}
