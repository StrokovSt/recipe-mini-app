import { type Bot, type Context, GrammyError, InlineKeyboard } from "grammy";
import type { User } from "grammy/types";

import type { Recipe } from "@recipe/common";

import { api, ApiError, toApiUser } from "../lib/api";
import { appLink } from "../lib/config";
import { getLanguage, getTexts } from "../lib/i18n";
import { openAppKeyboard } from "../lib/keyboards";
import { logError } from "../lib/logError";
import { recipeMessage, recipesMessage } from "../lib/messages";
import type { Texts } from "../texts";

// Коллекция в чате: список страницами → рецепт → открыть в Kokoro или статьёй Telegraph.
// Всё в одном сообщении: кнопки меняют его, а не присылают новое

const PAGE_SIZE = 5;
// Длиннее Telegram обрежет текст кнопки сам, но некрасиво
const BUTTON_TEXT_MAX = 40;

const truncate = (text: string) => (text.length > BUTTON_TEXT_MAX ? `${text.slice(0, BUTTON_TEXT_MAX - 1)}…` : text);

function getListView(texts: Texts, recipes: Recipe[], wantedPage: number) {
    if (recipes.length === 0) return { text: texts.recipesEmpty, keyboard: openAppKeyboard(texts) };

    // Рецепты могли удалить, пока сообщение висело в чате
    const lastPage = Math.ceil(recipes.length / PAGE_SIZE) - 1;
    const page = Math.min(wantedPage, lastPage);
    const first = page * PAGE_SIZE;
    const shown = recipes.slice(first, first + PAGE_SIZE);

    const keyboard = new InlineKeyboard();
    shown.forEach(({ id, title }) => keyboard.text(truncate(title), `recipe:${id}:${page}`).row());
    if (page > 0) keyboard.text("←", `recipes:${page - 1}`);
    if (page < lastPage) keyboard.text("→", `recipes:${page + 1}`);
    if (lastPage > 0) keyboard.row();
    keyboard.webApp(texts.openCollection, appLink());

    return { text: recipesMessage(texts, first + 1, first + shown.length, recipes.length), keyboard };
}

async function loadListView(from: User, page: number) {
    const recipes = await api.getRecipes(toApiUser(from));
    // После рецептов: бэкенд уже проснулся и сразу скажет, какой язык выбран
    return getListView(getTexts(await getLanguage(from)), recipes, page);
}

async function edit(ctx: Context, text: string, reply_markup: InlineKeyboard) {
    await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup }).catch((error: unknown) => {
        // Нажали дважды, менять нечего
        if (!(error instanceof GrammyError && error.description.includes("message is not modified"))) throw error;
    });
}

async function sendList(ctx: Context) {
    if (!ctx.from) return;

    try {
        const { text, keyboard } = await loadListView(ctx.from, 0);
        await ctx.reply(text, { parse_mode: "HTML", reply_markup: keyboard });
    }
    catch (error) {
        logError("Не удалось загрузить рецепты", error);
        await ctx.reply(getTexts(await getLanguage(ctx.from)).recipesFailed);
    }
}

async function showList(ctx: Context) {
    // На нажатия отвечаем сразу: бэкенд может ещё просыпаться, а ответ Telegram принимает недолго
    await ctx.answerCallbackQuery().catch(() => {});
    if (!ctx.from) return;

    try {
        const { text, keyboard } = await loadListView(ctx.from, Number(ctx.match?.[1] ?? 0));
        await edit(ctx, text, keyboard);
    }
    catch (error) {
        logError("Не удалось показать страницу рецептов", error);
        await ctx.reply(getTexts(await getLanguage(ctx.from)).recipesFailed);
    }
}

async function showRecipe(ctx: Context) {
    await ctx.answerCallbackQuery().catch(() => {});
    const [, id, page] = ctx.match ?? [];
    if (!ctx.from || !id) return;

    try {
        const { title } = await api.getRecipe(toApiUser(ctx.from), id);
        const texts = getTexts(await getLanguage(ctx.from));
        const keyboard = new InlineKeyboard()
            .webApp(texts.openInApp, appLink(`/recipe/${id}`)).row()
            .text(texts.readInTelegram, `read:${id}`).row()
            .text(`← ${texts.backToList}`, `recipes:${page}`);
        await edit(ctx, recipeMessage(title), keyboard);
    }
    catch (error) {
        logError("Не удалось открыть рецепт", error);
        const texts = getTexts(await getLanguage(ctx.from));
        await ctx.reply(error instanceof ApiError && error.status === 404 ? texts.recipeFailed : texts.recipesFailed);
    }
}

// Рецепт статьёй Telegraph, она открывается прямо в мессенджере. Страница публичная, поэтому создаётся только по нажатию.
// Такая же кнопка есть в сообщении о сохранённом рецепте (backend/src/services/botMessage.ts)
async function readArticle(ctx: Context) {
    await ctx.answerCallbackQuery().catch(() => {});
    const id = ctx.match?.[1];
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
        logError("Не удалось открыть рецепт статьёй", error);
        await ctx.reply(getTexts(await getLanguage(ctx.from)).articleFailed);
    }
}

export function registerRecipes(bot: Bot) {
    bot.command("recipes", sendList);
    // read-list — кнопка из списков, присланных прежней версией бота
    bot.callbackQuery([/^recipes:(\d+)$/, /^read-list$/], showList);
    bot.callbackQuery(/^recipe:([\w-]+):(\d+)$/, showRecipe);
    bot.callbackQuery(/^read:([\w-]+)$/, readArticle);
}
