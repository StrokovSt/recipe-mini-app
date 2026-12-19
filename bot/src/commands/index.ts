import { type Bot, type Context, InlineKeyboard } from "grammy";

import { api } from "../lib/api";
import { appLink } from "../lib/config";
import { getTexts, t } from "../lib/i18n";

// Сколько последних рецептов показывать в /recipes
const RECIPES_SHOWN = 5;
// Длиннее Telegram обрежет текст кнопки сам, но некрасиво
const BUTTON_TEXT_MAX = 40;

const openAppKeyboard = (ctx: Context) => new InlineKeyboard().webApp(t(ctx).openApp, appLink());

const truncate = (text: string) => (text.length > BUTTON_TEXT_MAX ? `${text.slice(0, BUTTON_TEXT_MAX - 1)}…` : text);

async function start(ctx: Context) {
    await ctx.reply(t(ctx).start(ctx.from?.first_name ?? ""), { parse_mode: "HTML", reply_markup: openAppKeyboard(ctx) });
}

async function help(ctx: Context) {
    await ctx.reply(t(ctx).help, { parse_mode: "HTML", reply_markup: openAppKeyboard(ctx) });
}

// Последние рецепты одним сообщением: каждый — кнопка, открывающая его в мини-аппе
async function recipes(ctx: Context) {
    if (!ctx.from) return;
    const texts = t(ctx);

    try {
        const all = await api.getRecipes({ id: ctx.from.id, language: ctx.from.language_code });
        if (all.length === 0) {
            await ctx.reply(texts.recipesEmpty, { reply_markup: openAppKeyboard(ctx) });
            return;
        }

        const shown = all.slice(0, RECIPES_SHOWN);
        const keyboard = new InlineKeyboard();
        shown.forEach((recipe) => keyboard.webApp(truncate(recipe.title), appLink(`/recipe/${recipe.id}`)).row());
        keyboard.webApp(texts.openCollection, appLink());

        await ctx.reply(texts.recipesTitle(shown.length, all.length), { parse_mode: "HTML", reply_markup: keyboard });
    }
    catch (error) {
        console.error("Не удалось загрузить рецепты:", error instanceof Error ? error.message : error);
        await ctx.reply(texts.recipesFailed);
    }
}

export function registerCommands(bot: Bot) {
    bot.command("start", start);
    bot.command(["help", "add"], help);
    bot.command("recipes", recipes);
}

// Меню команд в Telegram: по-русски для русского интерфейса, по-английски для остальных
export async function setCommandsMenu(bot: Bot) {
    for (const [lang, language_code] of [["en", undefined], ["ru", "ru"]] as const) {
        const { commands } = getTexts(lang);
        await bot.api.setMyCommands(
            [{ command: "recipes", description: commands.recipes }, { command: "help", description: commands.help }],
            language_code ? { language_code } : {},
        );
    }
}

