import type { ErrorCode } from "@recipe/common";

// Тексты бота на одном языке. Разметку (жирный, списки) добавляют сообщения в lib/messages.ts
export interface Texts {
    whatToSend: string[];
    start: { hello: (name: string) => string; intro: string; outro: string };
    help: { title: string; send: string; result: string; recipes: string; language: string };
    openApp: string;
    working: string;
    done: string;
    // По этой ссылке рецепт уже сохраняли
    alreadySaved: string;
    review: string;
    slow: string;
    openDrafts: string;
    hint: string;
    videoUnsupported: string;
    videoTooBig: string;
    videoLost: string;
    fileTooBig: string;
    tooManyRequests: string;
    errors: Partial<Record<ErrorCode, string>> & { default: string };
    recipesEmpty: string;
    // «1–5 из 34»
    recipesShown: (shown: string, total: number) => string;
    recipesTitle: string;
    openCollection: string;
    recipesFailed: string;
    openInApp: string;
    backToList: string;
    recipeFailed: string;
    // Рецепт статьёй Telegraph
    readInTelegram: string;
    articleIsPublic: string;
    articleFailed: string;
    chooseLanguage: string;
    languageSaved: string;
    languageFailed: string;
    commands: { recipes: string; help: string; language: string };
}
