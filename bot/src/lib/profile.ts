import { setTimeout as delay } from "node:timers/promises";
import { type Bot, GrammyError } from "grammy";

import { type Language, LANGUAGES } from "@recipe/common";

import { TEXTS } from "../texts";

const shortDescriptions: Record<Language, string> = {
    ru: "Собирайте рецепты из ссылок, фото и постов в своей кулинарной книге.",
    en: "Collect recipes from links, photos and posts in your own cookbook.",
    uk: "Збирайте рецепти з посилань, фото й дописів у власній кулінарній книзі.",
    de: "Sammeln Sie Rezepte aus Links, Fotos und Beiträgen in Ihrem eigenen Kochbuch.",
    fr: "Réunissez les recettes de vos liens, photos et publications dans votre carnet de cuisine.",
    es: "Guarda recetas de enlaces, fotos y publicaciones en tu propio recetario.",
    it: "Raccogli le ricette da link, foto e post nel tuo ricettario.",
    pt: "Reúna receitas de links, fotos e publicações no seu livro de receitas.",
    tr: "Bağlantı, fotoğraf ve gönderilerdeki tarifleri kendi tarif defterinizde toplayın.",
    id: "Kumpulkan resep dari tautan, foto, dan postingan di buku resepmu sendiri.",
    ja: "リンクや写真、投稿からレシピを集めて、自分だけのレシピ帳を作りましょう。",
    zh: "把链接、照片和帖子里的食谱收进你的专属食谱本。",
    ko: "링크, 사진, 게시물 속 레시피를 나만의 요리책에 모아 보세요.",
};

export function profileFields(language: Language) {
    const { start, whatToSend } = TEXTS[language];
    return {
        short: shortDescriptions[language],
        description: [start.intro, ...whatToSend.map(item => `• ${item}`), "", start.outro].join("\n"),
    };
}

// Пустой код задаёт профиль для языков без собственного перевода.
export async function syncProfile({ api }: Bot) {
    for (const code of ["", ...LANGUAGES.map(({ code }) => code)] as const) {
        const options = code ? { language_code: code } : {};
        const fields = profileFields(code || "en");
        const sync = async () => {
            if ((await api.getMyShortDescription(options)).short_description !== fields.short) {
                await api.setMyShortDescription(fields.short, options);
            }
            if ((await api.getMyDescription(options)).description !== fields.description) {
                await api.setMyDescription(fields.description, options);
            }
        };

        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                await sync();
                break;
            }
            catch (error) {
                if (error instanceof GrammyError && error.error_code === 429 && attempt < 2) {
                    await delay(1000 * (error.parameters.retry_after ?? 5));
                    continue;
                }
                console.error("Не удалось обновить профиль Telegram", code || "default", error instanceof Error ? error.message : error);
                break;
            }
        }
    }
}
