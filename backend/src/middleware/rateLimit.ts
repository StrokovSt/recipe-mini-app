import type { Request } from "express";
import rateLimit from "express-rate-limit";

import { isBotRequest } from "./auth";

// Общий лимит по IP — 1000 запросов за 15 минут. Одна загрузка приложения — около 10 запросов, а за одним IP
// мобильного оператора сидит много людей. В разработке выключен: при проверках он кончался за пару минут.
// Бота не считаем: он ходит с одного адреса за всех, его пользователей ограничивают лимиты ниже
export const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    skip: (req) => process.env.NODE_ENV === "development" || isBotRequest(req),
    message: { error: "Слишком много запросов, попробуй позже" },
    standardHeaders: true,
    legacyHeaders: false,
});

// Эти лимиты стоят после авторизации и считаются на пользователя, а не на IP:
// за одним адресом мобильного оператора сидят сотни людей, а бот ходит с одного адреса за всех
const byUser = (req: Request) => req.userId as string;

// Лимит для парсинга — 10 запросов за 15 минут
export const parseLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: byUser,
    message: { error: "Слишком много запросов к парсеру, попробуй позже" },
    standardHeaders: true,
    legacyHeaders: false,
});

// Лимит для загрузки файлов — 20 запросов за 15 минут
export const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    keyGenerator: byUser,
    message: { error: "Слишком много загрузок, попробуй позже" },
    standardHeaders: true,
    legacyHeaders: false,
});