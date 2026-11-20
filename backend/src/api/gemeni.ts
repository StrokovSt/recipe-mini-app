import "dotenv/config";

import { AsyncLocalStorage } from "node:async_hooks";
import { ApiError, FileState, type GenerateContentConfig, GoogleGenAI, MediaResolution, type Part, type Schema } from "@google/genai";

import { ErrorCode } from "@recipe/common";

import { ImportError } from "../lib/importError";

// v1beta: ответ в JSON по схеме и видео в низком разрешении в v1 не работают
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, apiVersion: "v1beta" });

// Быстрая модель — для обычного распознавания, сильная — для второй попытки, когда быстрая не справилась
export const FAST_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
export const STRONG_MODEL = process.env.GEMINI_STRONG_MODEL ?? "gemini-2.5-flash";

// Один запрос к ИИ: модель и токены на входе и выходе (с «размышлениями»)
export interface UsageEntry {
    model: string;
    input: number;
    output: number;
}

// Расход текущего импорта: всё, что вызвано внутри usageStorage.run(список, …), записывается в этот список
export const usageStorage = new AsyncLocalStorage<UsageEntry[]>();

const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Больше этого файл не влезет внутрь запроса: загружаем его в хранилище Gemini отдельно
const MAX_INLINE_BYTES = 15 * 1024 * 1024;
const FILE_READY_TIMEOUT = 120000;

export const isBadRequest = (error: unknown) => error instanceof ApiError && error.status === 400;

// Видео для запроса. Небольшое кладём прямо в запрос, большое загружаем в Gemini и ждём, пока он его обработает.
// remove — удалить загруженный файл после запроса (сам он удаляется через 48 часов)
export async function toVideoPart(data: Buffer, mimeType: string): Promise<{ part: Part; remove: () => Promise<void> }> {
    if (data.byteLength <= MAX_INLINE_BYTES) {
        return { part: { inlineData: { mimeType, data: data.toString("base64") } }, remove: async () => {} };
    }

    let file = await ai.files.upload({ file: new Blob([new Uint8Array(data)], { type: mimeType }), config: { mimeType } });
    const name = file.name!;
    const remove = async () => {
        await ai.files.delete({ name }).catch(() => {});
    };
    const deadline = Date.now() + FILE_READY_TIMEOUT;

    while (file.state === FileState.PROCESSING && Date.now() < deadline) {
        await sleep(2000);
        file = await ai.files.get({ name });
    }

    if (file.state !== FileState.ACTIVE || !file.uri) {
        await remove();
        throw new Error(`Gemini не обработал видео: ${file.state}`);
    }

    return { part: { fileData: { fileUri: file.uri, mimeType } }, remove };
}

interface GenerateOptions {
    parts: Part[];
    // Схема ответа: Gemini вернёт JSON ровно такой формы
    schema: Schema;
    model?: string;
    // Видео в низком разрешении: рецепту хватает, а токенов в ~4 раза меньше
    lowResolution?: boolean;
}

// Запрос к Gemini с ответом в JSON по схеме. 503 повторяем. Квота и недоступность ИИ — ошибки с кодом
export async function generateJson<T>({ parts, schema, model = FAST_MODEL, lowResolution }: GenerateOptions, attempt = 1): Promise<T> {
    const config: GenerateContentConfig = {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0,
        ...(lowResolution && { mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW }),
    };

    try {
        const response = await ai.models.generateContent({ model, contents: [{ role: "user", parts }], config });
        const usage = response.usageMetadata;
        const entry = { model, input: usage?.promptTokenCount ?? 0, output: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0) };

        usageStorage.getStore()?.push(entry);
        console.info(`Gemini ${model}: запрос ${entry.input} токенов, ответ ${entry.output}`);

        return JSON.parse(response.text ?? "") as T;
    } catch (error) {
        // Запрос не дошёл до Gemini (сеть, блокировка) — статуса нет
        const status = error instanceof ApiError ? error.status : error instanceof SyntaxError ? 0 : 503;
        const message = error instanceof Error ? error.message : "";

        if (status === 503 && attempt < MAX_RETRIES) {
            console.warn(`Gemini недоступен, повтор ${attempt}/${MAX_RETRIES} через ${RETRY_DELAY * attempt}ms...`);
            await sleep(RETRY_DELAY * attempt);
            return generateJson({ parts, schema, model, lowResolution }, attempt + 1);
        }

        if (status === 429) throw new ImportError(ErrorCode.AI_QUOTA_EXCEEDED, message);
        if (status >= 500) throw new ImportError(ErrorCode.AI_UNAVAILABLE, message);

        throw error;
    }
}
