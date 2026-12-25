import { Prisma } from "@prisma/client";

import type { BotMessage, Language } from "@recipe/common";

import prisma from "../lib/prisma";
import { callBotApi } from "./botApi";

// Сообщение бота «Рецепт распознан» с кнопкой «Проверить и сохранить». Черновик сохранили или удалили — кнопка
// больше никуда не ведёт, поэтому меняем сообщение. Рецепт сохраняет приложение, поэтому и правит его бэкенд, а не бот

const TEXTS: Record<Language, { saved: string; open: string; read: string; deleted: string }> = {
    ru: { saved: "Рецепт сохранён в коллекцию.", open: "Открыть рецепт", read: "Читать в Telegram", deleted: "Черновик удалён, рецепт не сохранён." },
    en: { saved: "The recipe is saved to your collection.", open: "Open recipe", read: "Read in Telegram", deleted: "The draft was deleted, the recipe is not saved." },
    uk: { saved: "Рецепт збережено до колекції.", open: "Відкрити рецепт", read: "Читати в Telegram", deleted: "Чернетку видалено, рецепт не збережено." },
    de: { saved: "Das Rezept ist in Ihrer Sammlung gespeichert.", open: "Rezept öffnen", read: "In Telegram lesen", deleted: "Der Entwurf wurde gelöscht, das Rezept ist nicht gespeichert." },
    fr: { saved: "La recette est enregistrée dans votre collection.", open: "Ouvrir la recette", read: "Lire dans Telegram", deleted: "Le brouillon a été supprimé, la recette n’est pas enregistrée." },
    es: { saved: "La receta está guardada en tu colección.", open: "Abrir la receta", read: "Leer en Telegram", deleted: "El borrador se eliminó, la receta no se guardó." },
    it: { saved: "La ricetta è salvata nella tua raccolta.", open: "Apri la ricetta", read: "Leggi in Telegram", deleted: "La bozza è stata eliminata, la ricetta non è salvata." },
    pt: { saved: "A receita foi salva na sua coleção.", open: "Abrir a receita", read: "Ler no Telegram", deleted: "O rascunho foi excluído, a receita não foi salva." },
    tr: { saved: "Tarif koleksiyonunuza kaydedildi.", open: "Tarifi aç", read: "Telegram’da oku", deleted: "Taslak silindi, tarif kaydedilmedi." },
    id: { saved: "Resep tersimpan di koleksi Anda.", open: "Buka resep", read: "Baca di Telegram", deleted: "Draf dihapus, resep tidak disimpan." },
    ja: { saved: "レシピをコレクションに保存しました。", open: "レシピを開く", read: "Telegramで読む", deleted: "下書きを削除しました。レシピは保存されていません。" },
    zh: { saved: "食谱已保存到您的收藏。", open: "打开食谱", read: "在 Telegram 中阅读", deleted: "草稿已删除，食谱未保存。" },
    ko: { saved: "레시피를 컬렉션에 저장했습니다.", open: "레시피 열기", read: "Telegram에서 읽기", deleted: "임시 저장을 삭제했습니다. 레시피는 저장되지 않았습니다." },
};

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function rememberBotMessage(importId: string, userId: string, message: BotMessage) {
    await prisma.recipeImport.updateMany({
        where: { id: importId, userId },
        data: { botMessage: message as unknown as Prisma.InputJsonValue },
    });
}

interface Outcome {
    title: string;
    // Сохранённый рецепт. Нет — черновик удалили
    recipeId?: string;
}

async function edit(userId: string, draftId: string, { title, recipeId }: Outcome) {
    const where = { userId, draftId, botMessage: { not: Prisma.DbNull } };
    const found = await prisma.recipeImport.findFirst({ where, select: { id: true, botMessage: true } });
    if (!found) return;

    // Меняем один раз: повтор сохранения и вторая вкладка сообщение не трогают
    const { count } = await prisma.recipeImport.updateMany({ where: { ...where, id: found.id }, data: { botMessage: Prisma.DbNull } });
    if (!count) return;

    const { chatId, messageId, lang } = found.botMessage as unknown as BotMessage;
    const texts = TEXTS[lang];
    const site = process.env.FRONTEND_URL?.replace(/\/+$/, "");
    const heading = title.trim() ? `<b>${escapeHtml(title.trim())}</b>\n\n` : "";

    await callBotApi("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: heading + (recipeId ? texts.saved : texts.deleted),
        parse_mode: "HTML",
        // Кнопку мини-аппа Telegram принимает только с https. Без reply_markup прежняя кнопка пропадает
        ...(recipeId && site?.startsWith("https://") && {
            reply_markup: {
                inline_keyboard: [
                    [{ text: texts.open, web_app: { url: `${site}/recipe/${recipeId}` } }],
                    // Нажатие обрабатывает бот: создаёт статью Telegraph и присылает ссылку (bot/src/commands/recipes.ts)
                    [{ text: texts.read, callback_data: `read:${recipeId}` }],
                ],
            },
        }),
    });
}

// В фоне: рецепт уже сохранён, и сбой Telegram не должен этому мешать
export function updateBotMessage(userId: string, draftId: string, outcome: Outcome) {
    edit(userId, draftId, outcome).catch((error) => {
        console.warn("Не удалось изменить сообщение бота:", error instanceof Error ? error.message : error);
    });
}
