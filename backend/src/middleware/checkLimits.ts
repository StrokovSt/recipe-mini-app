import { NextFunction, Request, Response } from "express";

import { createError, ErrorCode } from "@recipe/common";

import { IMPORTS_PER_DAY, PLAN_LIMITS } from "../config/limits";
import prisma from "../lib/prisma";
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

// Считаем записи в базе, а не запросы в памяти: лимит не обнуляется, когда сервер засыпает
export const checkImportLimit = async (req: Request, res: Response, next: NextFunction) => {
    const count = await prisma.recipeImport.count({
        where: {
            userId: req.userId,
            createdAt: { gt: new Date(Date.now() - DAY_MS) },
            OR: [{ errorCode: null }, { errorCode: { notIn: FREE_ERRORS } }],
        },
    });

    if (count >= IMPORTS_PER_DAY) {
        res.status(429).json(createError(ErrorCode.IMPORT_LIMIT_REACHED, `Лимит ${IMPORTS_PER_DAY} распознаваний в сутки достигнут`));
        return;
    }

    next();
};
