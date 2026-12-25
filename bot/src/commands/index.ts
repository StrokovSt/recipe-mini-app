import { type Bot, type Context, InlineKeyboard } from "grammy";

import { isLanguage, type Language, LANGUAGES } from "@recipe/common";

import { api, toApiUser } from "../lib/api";
import { appLink } from "../lib/config";
import { getLanguage, getTexts, rememberLanguage } from "../lib/i18n";
import { helpMessage, recipesMessage, startMessage } from "../lib/messages";
import type { Texts } from "../texts";
import { READ_LIST, registerRead } from "./read";

// Сколько последних рецептов показывать в /recipes
const RECIPES_SHOWN = 5;
// Длиннее Telegram обрежет текст кнопки сам, но некрасиво
const BUTTON_TEXT_MAX = 40;
const LANGUAGES_IN_ROW = 2;

const openAppKeyboard = (texts: Texts) => new InlineKeyboard().webApp(texts.openApp, appLink());

const truncate = (text: string) => (text.length > BUTTON_TEXT_MAX ? `${text.slice(0, BUTTON_TEXT_MAX - 1)}…` : text);

const logError = (what: string, error: unknown) => console.error(`${what}:`, error instanceof Error ? error.message : error);

async function start(ctx: Context) {
    if (!ctx.from) return;
    const texts = getTexts(await getLanguage(ctx.from));
    await ctx.reply(startMessage(texts, ctx.from.first_name), { parse_mode: "HTML", reply_markup: openAppKeyboard(texts) });
}

async function help(ctx: Context) {
    if (!ctx.from) return;
    const texts = getTexts(await getLanguage(ctx.from));
    await ctx.reply(helpMessage(texts), { parse_mode: "HTML", reply_markup: openAppKeyboard(texts) });
}

// Последние рецепты одним сообщением: каждый — кнопка, открывающая его в мини-аппе
async function recipes(ctx: Context) {
    if (!ctx.from) return;

    try {
        const all = await api.getRecipes(toApiUser(ctx.from));
        // После рецептов: бэкенд уже проснулся и сразу скажет, какой язык выбран
        const texts = getTexts(await getLanguage(ctx.from));
        if (all.length === 0) {
            await ctx.reply(texts.recipesEmpty, { reply_markup: openAppKeyboard(texts) });
            return;
        }

        const shown = all.slice(0, RECIPES_SHOWN);
        const keyboard = new InlineKeyboard();
        shown.forEach((recipe) => keyboard.webApp(truncate(recipe.title), appLink(`/recipe/${recipe.id}`)).row());
        keyboard.text(texts.readInTelegram, READ_LIST).row();
        keyboard.webApp(texts.openCollection, appLink());

        await ctx.reply(recipesMessage(texts, shown.length, all.length), { parse_mode: "HTML", reply_markup: keyboard });
    }
    catch (error) {
        logError("Не удалось загрузить рецепты", error);
        await ctx.reply(getTexts(await getLanguage(ctx.from)).recipesFailed);
    }
}

async function language(ctx: Context) {
    if (!ctx.from) return;
    const current = await getLanguage(ctx.from);

    const keyboard = new InlineKeyboard();
    LANGUAGES.forEach(({ code, nativeName }, index) => {
        if (index > 0 && index % LANGUAGES_IN_ROW === 0) keyboard.row();
        keyboard.text(code === current ? `✓ ${nativeName}` : nativeName, `language:${code}`);
    });

    await ctx.reply(getTexts(current).chooseLanguage, { reply_markup: keyboard });
}

async function chooseLanguage(ctx: Context) {
    const code = ctx.callbackQuery?.data?.split(":")[1];
    // Сразу: пока бэкенд просыпается, Telegram перестал бы принимать ответ на нажатие
    await ctx.answerCallbackQuery().catch(() => {});
    if (!ctx.from || !isLanguage(code)) return;

    try {
        await api.setLanguage(toApiUser(ctx.from), code);
    }
    catch (error) {
        logError("Не удалось сохранить язык", error);
        await ctx.reply(getTexts(await getLanguage(ctx.from)).languageFailed);
        return;
    }

    rememberLanguage(ctx.from.id, code);
    const texts = getTexts(code);
    // Второе нажатие подряд меняет сообщение на такое же, Telegram считает это ошибкой
    await ctx.editMessageText(texts.languageSaved, { reply_markup: openAppKeyboard(texts) }).catch(() => {});

    // Меню команд в этом чате — на выбранном языке, а не на языке Telegram
    if (ctx.chat) await ctx.api.setMyCommands(getMenu(code), { scope: { type: "chat", chat_id: ctx.chat.id } });
}

export function registerCommands(bot: Bot) {
    bot.command("start", start);
    bot.command(["help", "add"], help);
    bot.command("recipes", recipes);
    bot.command("language", language);
    bot.callbackQuery(/^language:/, chooseLanguage);
    registerRead(bot);
}

const getMenu = (code: Language) => {
    const { commands } = getTexts(code);
    return (["recipes", "help", "language"] as const).map((command) => ({ command, description: commands[command] }));
};

// Меню команд в Telegram на языке его интерфейса, по-английски для остальных
export async function setCommandsMenu(bot: Bot) {
    await bot.api.setMyCommands(getMenu("en"));
    for (const { code } of LANGUAGES) await bot.api.setMyCommands(getMenu(code), { language_code: code });
}
