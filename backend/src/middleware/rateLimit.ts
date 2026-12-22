import type { Request } from "express";
import rateLimit from "express-rate-limit";

import { createError, ErrorCode } from "@recipe/common";

// Код ошибки: по нему приложение объясняет, что нужно подождать, а не «что-то пошло не так»
const TOO_MANY_REQUESTS = createError(ErrorCode.TOO_MANY_REQUESTS, "Слишком много запросов, попробуй позже");

// Все лимиты стоят после авторизации и считаются на пользователя, а не на IP. Между посетителем и сервером стоят
// посредники Render, и сервер видит их адрес: лимит по IP получался общим на всех. Бот тоже ходит с одного адреса за всех
const byUser = (req: Request) => req.userId as string;

// Общий лимит — 1000 запросов за 15 минут. Одна загрузка приложения — около 10 запросов.
// В разработке выключен: при проверках он кончался за пару минут
export const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    skip: () => process.env.NODE_ENV === "development",
    keyGenerator: byUser,
    message: TOO_MANY_REQUESTS,
    standardHeaders: true,
    legacyHeaders: false,
});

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