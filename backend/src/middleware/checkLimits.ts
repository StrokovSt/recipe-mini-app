import { NextFunction, Request, Response } from "express";

import { createError, ErrorCode } from "@recipe/common";

import { getTotalImportsPerDay, IMPORTS_PER_DAY, MISSES_BEFORE_PAUSE, PAUSE_MS, PLAN_LIMITS, TOTAL_WARNING_SHARE } from "../config/limits";
import prisma from "../lib/prisma";
import { alertAdmin } from "../services/alerts";
import { getUser } from "../services/user";

export const checkRecipeLimit = async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.userId as string;

    const user = await getUser(userId);

    const plan = user.plan as keyof typeof PLAN_LIMITS;
    const limit = PLAN_LIMITS[plan].recipes;

    if (limit === Infinity) {
        return next();
    }

    const count = await prisma.recipe.count({
        where: { userId },
    });

    if (count >= limit) {
        // code, как у остальных ошибок: по нему фронтенд показывает понятный текст на языке интерфейса
        res.status(403).json({
            ...createError(ErrorCode.LIMIT_REACHED, `Лимит ${limit} рецептов для бесплатного плана достигнут`),
            limit,
            current: count,
        });
        return;
    }

    next();
};

const DAY_MS = 24 * 60 * 60 * 1000;
// Человек не виноват, что страница не открылась, а сервер или ИИ не справились: такие попытки не считаем
const FREE_ERRORS: string[] = [
    ErrorCode.SOURCE_UNAVAILABLE,
    ErrorCode.AI_UNAVAILABLE,
    ErrorCode.AI_QUOTA_EXCEEDED,
    ErrorCode.IMPORT_INTERRUPTED,
    ErrorCode.INTERNAL_ERROR,
];

const isCounted = () => ({
    createdAt: { gt: new Date(Date.now() - DAY_MS) },
    OR: [{ errorCode: null }, { errorCode: { notIn: FREE_ERRORS } }],
});

// Последние попытки все без рецепта, и с последней не прошло часа. После паузы хватит одного рецепта, чтобы счёт начался заново
async function isPaused(userId: string) {
    const last = await prisma.recipeImport.findMany({
        where: { userId, status: { not: "pending" }, OR: [{ errorCode: null }, { errorCode: { notIn: FREE_ERRORS } }] },
        select: { errorCode: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: MISSES_BEFORE_PAUSE,
    });

    return (
        last.length === MISSES_BEFORE_PAUSE &&
        last.every(({ errorCode }) => errorCode === ErrorCode.PARSE_FAILED) &&
        Date.now() - last[0].createdAt.getTime() < PAUSE_MS
    );
}

// Считаем записи в базе, а не запросы в памяти: лимит не обнуляется, когда сервер засыпает
export const checkImportLimit = async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.userId as string;
    const [own, total, paused] = await Promise.all([
        prisma.recipeImport.count({ where: { userId, ...isCounted() } }),
        prisma.recipeImport.count({ where: isCounted() }),
        isPaused(userId),
    ]);

    if (own >= IMPORTS_PER_DAY) {
        res.status(429).json(createError(ErrorCode.IMPORT_LIMIT_REACHED, `Лимит ${IMPORTS_PER_DAY} распознаваний в сутки достигнут`));
        return;
    }

    if (paused) {
        res.status(429).json(createError(ErrorCode.IMPORT_PAUSED, `Рецепта не было ${MISSES_BEFORE_PAUSE} раз подряд, распознавание на паузе`));
        return;
    }

    const limit = getTotalImportsPerDay();
    if (total >= limit) {
        alertAdmin("imports-total", `Общий лимит распознаваний кончился: ${total} за сутки. Новые рецепты не распознаются`, undefined, DAY_MS);
        res.status(429).json(createError(ErrorCode.AI_QUOTA_EXCEEDED, "Общий лимит распознаваний в сутки достигнут"));
        return;
    }
    if (total >= limit * TOTAL_WARNING_SHARE) {
        alertAdmin("imports-warning", `Распознаваний за сутки уже ${total} из ${limit}`, undefined, DAY_MS);
    }

    next();
};
