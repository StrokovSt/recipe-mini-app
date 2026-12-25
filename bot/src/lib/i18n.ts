import type { Context } from "grammy";

import { ErrorCode } from "@recipe/common";

import { escapeHtml } from "./html";

export type Lang = "ru" | "en";

// Русский для тех, у кого Telegram на русском или на языке, где русский обычно понятнее английского
const RUSSIAN_SPEAKING = ["ru", "uk", "be", "kk", "uz", "ky", "tg", "hy", "az", "ka"];

export const getLang = (ctx: Context): Lang =>
    RUSSIAN_SPEAKING.includes(ctx.from?.language_code?.split("-")[0] ?? "") ? "ru" : "en";

type ErrorTexts = Partial<Record<ErrorCode, string>> & { default: string };

interface Texts {
    start: (name: string) => string;
    help: string;
    openApp: string;
    working: string;
    done: (title: string) => string;
    review: string;
    slow: string;
    openDrafts: string;
    hint: string;
    videoUnsupported: string;
    videoTooBig: string;
    videoLost: string;
    fileTooBig: string;
    tooManyRequests: string;
    errors: ErrorTexts;
    recipesEmpty: string;
    recipesTitle: (shown: number, total: number) => string;
    openCollection: string;
    recipesFailed: string;
    commands: { recipes: string; help: string };
}

const WHAT_TO_SEND_RU =
    "• ссылку на рецепт: сайт, Pinterest, YouTube;\n" +
    "• фото или скриншот рецепта;\n" +
    "• пост с рецептом, можно просто переслать.";

const WHAT_TO_SEND_EN =
    "• a link to a recipe: a website, Pinterest, YouTube;\n" +
    "• a photo or screenshot of a recipe;\n" +
    "• a post with a recipe, just forward it.";

const TEXTS: Record<Lang, Texts> = {
    ru: {
        start: (name) =>
            `Здравствуйте, ${escapeHtml(name)}!\n\n` +
            `Я сохраняю рецепты в Kokoro. Пришлите мне:\n${WHAT_TO_SEND_RU}\n\n` +
            "Я распознаю рецепт и подготовлю черновик. Вы проверите его и сохраните в коллекцию.",
        help:
            `<b>Как добавить рецепт</b>\nПришлите мне:\n${WHAT_TO_SEND_RU}\n\n` +
            "Через минуту придёт черновик с кнопкой «Проверить и сохранить».\n\n" +
            "/recipes — последние рецепты в коллекции",
        openApp: "Открыть Kokoro",
        working: "Распознаю рецепт… Обычно это занимает до минуты.",
        done: (title) =>
            `<b>${escapeHtml(title)}</b>\n\nРецепт распознан и лежит в черновиках. Проверьте его и сохраните в коллекцию.`,
        review: "Проверить и сохранить",
        slow: "Распознавание идёт дольше обычного. Когда закончится, рецепт появится в черновиках Kokoro.",
        openDrafts: "Открыть черновики",
        hint: `Пришлите мне рецепт, и я подготовлю черновик:\n${WHAT_TO_SEND_RU}`,
        videoUnsupported:
            "Видео из Telegram я пока не распознаю. Пришлите ссылку на него (YouTube, Pinterest) или пост с текстом рецепта.",
        videoTooBig: "Видео в рецепт не попало: оно больше 20 МБ, такие файлы Telegram ботам не отдаёт.",
        videoLost: "Видео в рецепт не попало: сохранить его сейчас не получилось.",
        fileTooBig: "Файл слишком большой. Пришлите картинку как фото, а не файлом.",
        tooManyRequests: "Слишком много рецептов подряд. Попробуйте через несколько минут.",
        errors: {
            [ErrorCode.PARSE_FAILED]: "Не нашёл здесь рецепта. Попробуйте другую ссылку или фото.",
            [ErrorCode.SOURCE_UNAVAILABLE]: "Не получилось открыть страницу. Проверьте ссылку или попробуйте позже.",
            [ErrorCode.INVALID_URL]: "Эту ссылку я не открою. Пришлите ссылку на страницу с рецептом.",
            [ErrorCode.VIDEO_TOO_LONG]: "Видео слишком длинное, а в описании рецепта нет.",
            [ErrorCode.AI_UNAVAILABLE]: "Распознавание сейчас недоступно. Попробуйте через пару минут.",
            [ErrorCode.AI_QUOTA_EXCEEDED]: "Распознавание сейчас перегружено. Попробуйте чуть позже.",
            [ErrorCode.AI_DISABLED]: "Распознавание рецептов для вашего аккаунта выключено.",
            [ErrorCode.IMPORT_INTERRUPTED]: "Распознавание прервалось. Пришлите рецепт ещё раз.",
            [ErrorCode.IMPORT_LIMIT_REACHED]: "Распознавания на сегодня закончились. Попробуйте завтра или добавьте рецепт вручную в Kokoro.",
            default: "Не получилось распознать рецепт. Попробуйте ещё раз.",
        },
        recipesEmpty: "В коллекции пока нет рецептов. Пришлите ссылку, фото или пост, и я подготовлю первый.",
        recipesTitle: (shown, total) =>
            shown < total ? `<b>Последние рецепты</b> (${shown} из ${total})` : "<b>Ваши рецепты</b>",
        openCollection: "Вся коллекция",
        recipesFailed: "Не получилось загрузить рецепты. Попробуйте позже.",
        commands: { recipes: "Последние рецепты", help: "Как добавить рецепт" },
    },
    en: {
        start: (name) =>
            `Hello, ${escapeHtml(name)}!\n\n` +
            `I save recipes to Kokoro. Send me:\n${WHAT_TO_SEND_EN}\n\n` +
            "I'll recognize the recipe and prepare a draft. You review it and save it to your collection.",
        help:
            `<b>How to add a recipe</b>\nSend me:\n${WHAT_TO_SEND_EN}\n\n` +
            "In about a minute you'll get a draft with a “Review and save” button.\n\n" +
            "/recipes — latest recipes in your collection",
        openApp: "Open Kokoro",
        working: "Recognizing the recipe… This usually takes up to a minute.",
        done: (title) =>
            `<b>${escapeHtml(title)}</b>\n\nThe recipe is recognized and saved to drafts. Review it and save it to your collection.`,
        review: "Review and save",
        slow: "Recognition is taking longer than usual. When it's done, the recipe will appear in your Kokoro drafts.",
        openDrafts: "Open drafts",
        hint: `Send me a recipe and I'll prepare a draft:\n${WHAT_TO_SEND_EN}`,
        videoUnsupported:
            "I can't recognize Telegram videos yet. Send a link to the video (YouTube, Pinterest) or a post with the recipe text.",
        videoTooBig: "The video is not in the recipe: it is over 20 MB, and Telegram does not give bots files that large.",
        videoLost: "The video is not in the recipe: it could not be saved this time.",
        fileTooBig: "The file is too large. Send the picture as a photo, not as a file.",
        tooManyRequests: "Too many recipes in a row. Please try again in a few minutes.",
        errors: {
            [ErrorCode.PARSE_FAILED]: "I couldn't find a recipe here. Try another link or photo.",
            [ErrorCode.SOURCE_UNAVAILABLE]: "I couldn't open the page. Check the link or try again later.",
            [ErrorCode.INVALID_URL]: "I can't open this link. Send a link to a page with a recipe.",
            [ErrorCode.VIDEO_TOO_LONG]: "The video is too long and its description has no recipe.",
            [ErrorCode.AI_UNAVAILABLE]: "Recognition is unavailable right now. Please try again in a couple of minutes.",
            [ErrorCode.AI_QUOTA_EXCEEDED]: "Recognition is overloaded right now. Please try again a bit later.",
            [ErrorCode.AI_DISABLED]: "Recipe recognition is turned off for your account.",
            [ErrorCode.IMPORT_INTERRUPTED]: "Recognition was interrupted. Please send the recipe again.",
            [ErrorCode.IMPORT_LIMIT_REACHED]: "You have used up today's recognitions. Try again tomorrow or add the recipe manually in Kokoro.",
            default: "I couldn't recognize the recipe. Please try again.",
        },
        recipesEmpty: "Your collection is empty so far. Send a link, photo or post and I'll prepare the first recipe.",
        recipesTitle: (shown, total) =>
            shown < total ? `<b>Latest recipes</b> (${shown} of ${total})` : "<b>Your recipes</b>",
        openCollection: "Whole collection",
        recipesFailed: "I couldn't load your recipes. Please try again later.",
        commands: { recipes: "Latest recipes", help: "How to add a recipe" },
    },
};

export const getTexts = (lang: Lang) => TEXTS[lang];
export const t = (ctx: Context) => TEXTS[getLang(ctx)];

export const errorText = (lang: Lang, code: string | null | undefined) => {
    const errors = TEXTS[lang].errors;
    return (code && errors[code as ErrorCode]) || errors.default;
};
