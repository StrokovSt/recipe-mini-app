import type { Request } from "express";
import rateLimit from "express-rate-limit";

import { createError, ErrorCode } from "@recipe/common";

import { isBotRequest } from "./auth";

// Код ошибки: по нему приложение объясняет, что нужно подождать, а не «что-то пошло не так»
const TOO_MANY_REQUESTS = createError(ErrorCode.TOO_MANY_REQUESTS, "Слишком много запросов, попробуй позже");

// Общий лимит по IP — 1000 запросов за 15 минут. Одна загрузка приложения — около 10 запросов, а за одним IP
// мобильного оператора сидит много людей. В разработке выключен: при проверках он кончался за пару минут.
// Бота не считаем: он ходит с одного адреса за всех, его пользователей ограничивают лимиты ниже
export const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    skip: (req) => process.env.NODE_ENV === "development" || isBotRequest(req),
    message: TOO_MANY_REQUESTS,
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
    message: TOO_MANY_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
});

// Лимит для загрузки файлов — 100 запросов за 15 минут: в одном рецепте бывает десяток шагов по несколько фото
export const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    keyGenerator: byUser,
    message: TOO_MANY_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
});