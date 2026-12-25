import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import { rememberMergeOffer } from "../services/mergeOffer";
import prisma from "./prisma";
import { telegramLoginPlugins } from "./telegramLogin";

// Столько сервер верит копии сессии в куке, не заглядывая в базу
export const SESSION_CACHE_SECONDS = 5 * 60;

// Вход на сайте. Адрес — сайт, а не бэкенд: /api проксируется на бэкенд, и кука получается «своей» для сайта
export const auth = betterAuth({
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : [],
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    socialProviders: {
        google: {
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        },
    },
    plugins: telegramLoginPlugins(),
    user: {
        // Вызывается перед привязкой, когда сервис уже подтвердил, кто это. Саму привязку не меняет: занятый Telegram
        // Better Auth отклонит, а приложение увидит предложение объединить аккаунты
        validateUserInfo: async ({ user, source }) => {
            const telegramId = source.oauth?.providerId === "telegram" ? source.oauth.profile?.id : null;
            if (source.action !== "link-account" || !telegramId || !user.id) return;

            await rememberMergeOffer(user.id, String(telegramId)).catch((error) => console.error("Не удалось предложить объединение:", error));
        },
    },
    // Сессия хранится ещё и в подписанной куке: запросы не ходят в базу за сессией. Раз в 5 минут кука сверяется с базой
    session: {
        cookieCache: {
            enabled: true,
            maxAge: SESSION_CACHE_SECONDS,
        },
    },
    // По умолчанию вход ограничен тремя попытками за 10 секунд с одного адреса. За посредниками Render адрес посетителя не виден,
    // и три попытки были одни на всех. Паролей у нас нет, подбирать нечего, поэтому лимит здесь — только от случайного потока
    rateLimit: {
        customRules: { "/sign-in/social": { window: 10, max: 100 } },
    },
    account: {
        accountLinking: {
            enabled: true,
            // Telegram не сообщает почту, поэтому подтвердить её нельзя, а личность он уже подтвердил
            trustedProviders: ["telegram"],
            // У входа через Телеграм служебный email, поэтому Google с любой почтой можно привязать
            allowDifferentEmails: true,
        },
    },
});
