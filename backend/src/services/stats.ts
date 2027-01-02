import type { Stats } from "@recipe/common";

import type { UsageEntry } from "../api/gemeni";
import prisma from "../lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function getStats(now = Date.now()): Promise<Stats> {
    const day = { gte: new Date(now - DAY_MS) };
    const week = { gte: new Date(now - 7 * DAY_MS) };
    const month = { gte: new Date(now - 30 * DAY_MS) };

    const [total, newWeek, activeDay, activeWeek, activeMonth, plus, authors, recipes, recipesWeek, sources, imports] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { createdAt: week } }),
        prisma.user.count({ where: { lastSeenAt: day } }),
        prisma.user.count({ where: { lastSeenAt: week } }),
        prisma.user.count({ where: { lastSeenAt: month } }),
        prisma.user.count({ where: { plan: "PRO", OR: [{ planExpiry: null }, { planExpiry: { gt: new Date(now) } }] } }),
        prisma.recipe.groupBy({ by: ["userId"] }),
        prisma.recipe.count(),
        prisma.recipe.count({ where: { createdAt: week } }),
        prisma.recipe.groupBy({ by: ["source"], where: { createdAt: month }, _count: true, orderBy: { _count: { source: "desc" } } }),
        prisma.recipeImport.findMany({ where: { createdAt: week }, select: { status: true, errorCode: true, usage: true } }),
    ]);

    const errors = new Map<string, number>();
    const ai = new Map<string, { requests: number; tokens: number }>();
    for (const { errorCode, usage } of imports) {
        if (errorCode) errors.set(errorCode, (errors.get(errorCode) ?? 0) + 1);
        for (const { model, input, output } of usage as unknown as UsageEntry[]) {
            const sum = ai.get(model) ?? { requests: 0, tokens: 0 };
            ai.set(model, { requests: sum.requests + 1, tokens: sum.tokens + input + output });
        }
    }

    return {
        users: { total, newWeek, withRecipes: authors.length, activeDay, activeWeek, activeMonth, plus },
        recipes: {
            total: recipes,
            newWeek: recipesWeek,
            sourcesMonth: sources.map(({ source, _count }) => ({ source, count: _count })),
        },
        imports: {
            total: imports.length,
            done: imports.filter(({ status }) => status === "done").length,
            failed: imports.filter(({ status }) => status === "failed").length,
            errors: [...errors].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count),
            ai: [...ai].map(([model, sum]) => ({ model, ...sum })).sort((a, b) => b.requests - a.requests),
        },
    };
}
