import type { Bot, Context } from "grammy";
import type { InlineKeyboardButton } from "grammy/types";

import { api, toApiUser } from "../lib/api";
import { getLanguage, getTexts } from "../lib/i18n";

// «Читать в Telegram»: рецепт статьёй Telegraph, она открывается прямо в мессенджере.
// Страница публичная, поэтому создаётся только по нажатию

// Кнопка под списком /recipes: по ней кнопки рецептов начинают открывать статьи
export const READ_LIST = "read-list";

const RECIPE_LINK = /\/recipe\/([\w-]+)$/;

function toReadButton(button: InlineKeyboardButton): InlineKeyboardButton {
    const id = "web_app" in button ? button.web_app.url.match(RECIPE_LINK)?.[1] : undefined;
    return id ? { text: `📖 ${button.text}`, callback_data: `read:${id}` } : button;
}

async function showArticles(ctx: Context) {
    await ctx.answerCallbackQuery().catch(() => {});
    const rows = ctx.callbackQuery?.message?.reply_markup?.inline_keyboard;
    if (!rows) return;

    const inline_keyboard = rows
        .map((row) => row.filter((button) => !("callback_data" in button && button.callback_data === READ_LIST)).map(toReadButton))
        .filter((row) => row.length > 0);
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard } });
}

async function read(ctx: Context) {
    // Сразу: страница создаётся несколько секунд, а бэкенд может ещё просыпаться
    await ctx.answerCallbackQuery().catch(() => {});
    const id = ctx.callbackQuery?.data?.split(":")[1];
    if (!ctx.from || !id) return;

    try {
        await ctx.replyWithChatAction("typing").catch(() => {});
        const { telegraphUrl } = await api.shareRecipe(toApiUser(ctx.from), id);
        const texts = getTexts(await getLanguage(ctx.from));
        await ctx.reply(`${telegraphUrl}\n\n${texts.articleIsPublic}`, {
            link_preview_options: { url: telegraphUrl, prefer_large_media: true },
        });
    }
    catch (error) {
        console.error("Не удалось открыть рецепт статьёй:", error instanceof Error ? error.message : error);
        await ctx.reply(getTexts(await getLanguage(ctx.from)).articleFailed);
    }
}

export function registerRead(bot: Bot) {
    bot.callbackQuery(READ_LIST, showArticles);
    bot.callbackQuery(/^read:/, read);
}
