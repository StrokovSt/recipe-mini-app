import type { CreateImportDto, ParsedRecipe, RecipeSource } from "@recipe/common";

import { parseRecipeFromImage, parseRecipeFromText, parseRecipeFromUrl } from "./parser";
import { isPinterestUrl } from "./pinterest";
import { isTelegramUrl } from "./telegram";

export type ImportInput = CreateImportDto;

export function detectSource(url: string): RecipeSource {
    if (isPinterestUrl(url)) return "pinterest";
    if (isTelegramUrl(url)) return "telegram";
    return "other";
}

// Ссылка, фото или текст → рецепт с источником
export async function recognize(input: ImportInput, userId: string, language: string): Promise<ParsedRecipe> {
    if ("url" in input) {
        const recipe = await parseRecipeFromUrl(input.url, userId, language);
        return { ...recipe, source: detectSource(input.url), sourceUrl: input.url };
    }

    if ("text" in input) {
        const sourceUrl = input.sourceUrl ?? "";
        const recipe = await parseRecipeFromText(input.text, userId, language, input.image);
        return { ...recipe, source: sourceUrl ? detectSource(sourceUrl) : "other", sourceUrl };
    }

    const recipe = await parseRecipeFromImage(input.base64, input.mimeType, userId, language);
    return { ...recipe, source: "other", sourceUrl: "" };
}
