import { type Bot, type Context, InlineKeyboard } from "grammy";

import { isLanguage, type Language, LANGUAGES } from "@recipe/common";

import { api, toApiUser } from "../lib/api";
import { getLanguage, getTexts, rememberLanguage } from "../lib/i18n";
import { openAppKeyboard } from "../lib/keyboards";
import { logError } from "../lib/logError";
import { helpMessage, startMessage } from "../lib/messages";
import { registerRecipes } from "./recipes";
import { stats } from "./stats";

const LANGUAGES_IN_ROW = 2;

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
    bot.command("language", language);
    bot.command("stats", stats);
    bot.callbackQuery(/^language:/, chooseLanguage);
    registerRecipes(bot);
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
