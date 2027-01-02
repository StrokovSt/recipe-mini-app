import type { Context, NextFunction } from "grammy";

import type { Stats } from "@recipe/common";

import { api, ApiError, toApiUser } from "../lib/api";
import { logError } from "../lib/logError";

// Статистика для хозяина Kokoro. Команды нет в меню, и она только на русском

const format = (value: number) => value.toLocaleString("ru");
const list = (rows: string[]) => rows.map((row) => `• ${row}`).join("\n");

function statsMessage({ users, recipes, imports }: Stats) {
    return [
        `<b>Люди: ${format(users.total)}</b>\n${list([
            `новых за неделю: ${format(users.newWeek)}`,
            `с рецептами: ${format(users.withRecipes)}`,
            `заходили за сутки: ${format(users.activeDay)}, за неделю: ${format(users.activeWeek)}, за месяц: ${format(users.activeMonth)}`,
            `с Kokoro Плюс: ${format(users.plus)}`,
        ])}`,
        `<b>Рецепты: ${format(recipes.total)}</b>\n${list([
            `новых за неделю: ${format(recipes.newWeek)}`,
            ...(recipes.sourcesMonth.length ? [`откуда за месяц: ${recipes.sourcesMonth.map(({ source, count }) => `${source} ${format(count)}`).join(", ")}`] : []),
        ])}`,
        `<b>Распознавание за неделю: ${format(imports.total)}</b>\n${list([
            `готово: ${format(imports.done)}, с ошибкой: ${format(imports.failed)}`,
            ...imports.errors.map(({ code, count }) => `${code}: ${format(count)}`),
            ...imports.ai.map(({ model, requests, tokens }) => `${model}: запросов ${format(requests)}, токенов ${format(tokens)}`),
        ])}`,
    ].join("\n\n");
}

export async function stats(ctx: Context, next: NextFunction) {
    if (!ctx.from) return;

    try {
        // Только в личном чате: в группе цифры увидели бы все
        if (ctx.chat?.type !== "private") return;
        await ctx.reply(statsMessage(await api.getStats(toApiUser(ctx.from))), { parse_mode: "HTML" });
    }
    catch (error) {
        // Не хозяин: отвечаем как на любое незнакомое сообщение
        if (error instanceof ApiError && error.status === 404) return next();
        logError("Не удалось загрузить статистику", error);
        await ctx.reply("Статистика не загрузилась, попробуй ещё раз через минуту.");
    }
}
