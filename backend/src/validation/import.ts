import { isIP } from "node:net";
import { z } from "zod";

import { IMPORT_LIMITS, isLanguage, type Language, RECIPE_LIMITS } from "@recipe/common";

// Только обычные сайты: без адресов внутренней сети и самого сервера
const isPublicUrl = (value: string) => {
    try {
        const { protocol, hostname } = new URL(value);
        const host = hostname.replace(/^\[|\]$/g, "");

        return (protocol === "http:" || protocol === "https:") && host.includes(".") && isIP(host) === 0;
    } catch {
        return false;
    }
};

export const importUrlSchema = z.string().trim().max(RECIPE_LIMITS.url).refine(isPublicUrl);

const imageSchema = z.object({ base64: z.string().min(1), mimeType: z.string().regex(/^image\/[\w.+-]+$/) });

// POST /api/imports/:id/draft от бота
export const botMessageSchema = z.object({
    chatId: z.number().int(),
    messageId: z.number().int(),
    lang: z.string().refine((code): code is Language => isLanguage(code)),
});

// POST /api/imports: ссылка, фото или текст поста (с фото, роликом и ссылкой на пост, если есть)
export const createImportSchema = z.union([
    z.object({ url: importUrlSchema }),
    imageSchema,
    z.object({
        text: z.string().trim().min(IMPORT_LIMITS.textMin).max(IMPORT_LIMITS.textMax),
        sourceUrl: importUrlSchema.optional(),
        image: imageSchema.optional(),
        videoFileId: z.string().regex(/^[\w-]{1,300}$/).optional(),
    }),
]);
