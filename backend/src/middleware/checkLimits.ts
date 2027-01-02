import { NextFunction, Request, Response } from "express";

import { createError, ErrorCode } from "@recipe/common";

import { getTotalImportsPerDay, IMPORTS_PER_DAY, MISSES_BEFORE_PAUSE, PAUSE_MS, TOTAL_WARNING_SHARE } from "../config/limits";
import prisma from "../lib/prisma";
import { alertAdmin } from "../services/alerts";
import { COUNTED_IMPORT, countImports } from "../services/importCount";
import { getMonthlyImports } from "../services/subscription";
import { getUser } from "../services/user";

const DAY_MS = 24 * 60 * 60 * 1000;
// Последние попытки все без рецепта, и с последней не прошло часа. После паузы хватит одного рецепта, чтобы счёт начался заново
async function isPaused(userId: string) {
    const last = await prisma.recipeImport.findMany({
        where: { userId, status: { not: "pending" }, ...COUNTED_IMPORT },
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
    const day = new Date(Date.now() - DAY_MS);
    const [own, total, paused, monthly] = await Promise.all([
        countImports(day, userId),
        countImports(day),
        isPaused(userId),
        getUser(userId).then(getMonthlyImports),
    ]);

    if (monthly && monthly.used >= monthly.limit) {
        res.status(429).json(createError(ErrorCode.IMPORT_MONTH_LIMIT, `Лимит ${monthly.limit} распознаваний в месяц для бесплатного плана достигнут`));
        return;
    }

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
