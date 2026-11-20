import { isIP } from "node:net";
import { z } from "zod";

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

export const importUrlSchema = z.string().trim().max(2000).refine(isPublicUrl);

// POST /api/imports: ссылка или фото
export const createImportSchema = z.union([
    z.object({ url: importUrlSchema }),
    z.object({ base64: z.string().min(1), mimeType: z.string().regex(/^image\/[\w.+-]+$/) }),
]);
