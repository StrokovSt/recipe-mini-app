import "dotenv/config";

import { AsyncLocalStorage } from "node:async_hooks";
import { ApiError, FileState, type GenerateContentConfig, GoogleGenAI, MediaResolution, type Part, type Schema, type ThinkingConfig, ThinkingLevel } from "@google/genai";

import { ErrorCode } from "@recipe/common";

import { ImportError } from "../lib/importError";
import { dropNul } from "../lib/json";

// v1beta: ответ в JSON по схеме и видео в низком разрешении в v1 не работают
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, apiVersion: "v1beta" });

// Быстрая модель — для обычного распознавания, сильная — для второй попытки, когда быстрая не справилась
export const FAST_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
export const STRONG_MODEL = process.env.GEMINI_STRONG_MODEL ?? "gemini-2.5-flash";

// Один запрос к ИИ: что распознавали, модель, токены на входе и выходе (с «размышлениями») и сколько он шёл
export interface UsageEntry {
    step: string;
    model: string;
    input: number;
    output: number;
    ms: number;
}

// Расход текущего импорта: всё, что вызвано внутри usageStorage.run(список, …), записывается в этот список
export const usageStorage = new AsyncLocalStorage<UsageEntry[]>();

const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;

// Без предела запрос к Gemini может висеть бесконечно, а с ним и импорт («распознаётся» навсегда).
// Видео модель смотрит дольше, поэтому ему больше времени. Оборванный по времени запрос повторяем один раз
const TEXT_TIMEOUT = 60_000;
const VIDEO_TIMEOUT = 150_000;
const TIMEOUT_RETRIES = 2;
// Пустой или оборванный ответ (модель упёрлась в длину или в свои фильтры) со второго раза часто приходит целым
const BROKEN_ANSWER_RETRIES = 2;
// Внутренний сбой, перегрузка и обрыв по времени на стороне Google: проходят сами
const TEMPORARY_STATUSES = [500, 502, 503, 504];

const isGemini3 = (model: string) => /^gemini-[3-9]/.test(model);

// «Размышления» модели. Для разбора рецепта много думать не нужно, а с ними сильная модель отвечает в разы дольше.
// Лёгкие модели по умолчанию почти не думают — их не трогаем. 3.x flash по умолчанию думает на «high» — ставим «low».
// 2.5 flash — ограничиваем бюджет
function thinkingFor(model: string): ThinkingConfig | undefined {
    if (model.includes("lite")) return undefined;
    if (isGemini3(model)) return { thinkingLevel: ThinkingLevel.LOW };
    if (model.startsWith("gemini-2.5-flash")) return { thinkingBudget: 1024 };
    return undefined;
}

const isTimeout = (error: unknown) => error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Больше этого файл не влезет внутрь запроса: загружаем его в хранилище Gemini отдельно
const MAX_INLINE_BYTES = 15 * 1024 * 1024;
const FILE_READY_TIMEOUT = 120000;

// Gemini не принял сами данные: битое фото, закрытое видео. Неверный ключ приходит с тем же кодом 400, это не про данные
export const isBadRequest = (error: unknown) =>
    error instanceof ApiError && error.status === 400 && !/API[ _]key/i.test(error.message);

// Ответ пришёл, но рецепта в нём нет: пусто, JSON оборван или не того вида
class BrokenAnswerError extends Error {}

function parseAnswer<T>(text: string | undefined, finishReason: string | undefined): T {
    try {
        const data: unknown = JSON.parse(text ?? "", dropNul);
        if (data && typeof data === "object") return data as T;
    } catch {
        // Причина одна для всех случаев, она ниже
    }
    throw new BrokenAnswerError(`Gemini прислал не JSON (${finishReason ?? "причина неизвестна"}, символов: ${text?.length ?? 0})`);
}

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
    // Что это за запрос: в расходе импорта видно, на каком шаге ушло время
    step?: string;
    // Сколько ждать ответа. По умолчанию — как для текста или видео
    timeout?: number;
}

const hasVideo = (parts: Part[]) =>
    parts.some((part) => part.fileData || part.inlineData?.mimeType?.startsWith("video/"));

// Запрос к Gemini с ответом в JSON по схеме. Временные сбои и оборванные ответы повторяем, зависший запрос обрываем.
// Квота и недоступность ИИ — ошибки с кодом
// Модели, которые не приняли настройку «размышлений» (400): дальше шлём им запросы без неё
const noThinkingConfig = new Set<string>();

export async function generateJson<T>(options: GenerateOptions, attempt = 1): Promise<T> {
    const { parts, schema, model = FAST_MODEL, lowResolution, step = "recipe", timeout = hasVideo(parts) ? VIDEO_TIMEOUT : TEXT_TIMEOUT } = options;
    const thinkingConfig = noThinkingConfig.has(model) ? undefined : thinkingFor(model);
    const config: GenerateContentConfig = {
        responseMimeType: "application/json",
        responseSchema: schema,
        // Gemini 3 с температурой ниже 1 зацикливается и отвечает хуже (так пишет Google), оставляем ему значение по умолчанию.
        // Старым моделям 0 — ответ стабильнее
        ...(!isGemini3(model) && { temperature: 0 }),
        httpOptions: { timeout },
        ...(thinkingConfig && { thinkingConfig }),
        ...(lowResolution && { mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW }),
    };
    const start = performance.now();

    try {
        const response = await ai.models.generateContent({ model, contents: [{ role: "user", parts }], config });
        const usage = response.usageMetadata;
        const entry: UsageEntry = {
            step,
            model,
            input: usage?.promptTokenCount ?? 0,
            output: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
            ms: Math.round(performance.now() - start),
        };

        usageStorage.getStore()?.push(entry);
        console.info(`Gemini ${model} [${step}]: ${entry.ms} мс, запрос ${entry.input} токенов, ответ ${entry.output}`);

        return parseAnswer<T>(response.text, response.candidates?.[0]?.finishReason);
    } catch (error) {
        const ms = Math.round(performance.now() - start);
        const message = error instanceof Error ? error.message : "";

        if (isTimeout(error)) {
            console.warn(`Gemini ${model} [${step}]: нет ответа за ${ms} мс (попытка ${attempt})`);
            if (attempt < TIMEOUT_RETRIES) return generateJson(options, attempt + 1);
            throw new ImportError(ErrorCode.AI_UNAVAILABLE, `Gemini не ответил за ${ms} мс`);
        }

        // Модель не знает такую настройку «размышлений» — повторяем без неё
        if (thinkingConfig && isBadRequest(error) && /thinking/i.test(message)) {
            console.warn(`Gemini ${model} не принял настройку размышлений, повтор без неё: ${message}`);
            noThinkingConfig.add(model);
            return generateJson(options, attempt);
        }

        if (error instanceof BrokenAnswerError) {
            console.warn(`${message}, модель ${model} [${step}] (попытка ${attempt})`);
            if (attempt < BROKEN_ANSWER_RETRIES) return generateJson(options, attempt + 1);
            throw new ImportError(ErrorCode.AI_UNAVAILABLE, message);
        }

        // Запрос не дошёл до Gemini (сеть, блокировка) — статуса нет
        const status = error instanceof ApiError ? error.status : 503;

        // Дневная квота до завтра не вернётся, а минутная освободится через несколько секунд
        if (status === 429 && /PerDay/i.test(message)) throw new ImportError(ErrorCode.AI_QUOTA_EXCEEDED, message);

        if (TEMPORARY_STATUSES.includes(status) || status === 429) {
            if (attempt >= MAX_RETRIES) throw new ImportError(ErrorCode.AI_UNAVAILABLE, message);

            console.warn(`Gemini недоступен (${message}), повтор ${attempt}/${MAX_RETRIES} через ${RETRY_DELAY * attempt}ms...`);
            await sleep(RETRY_DELAY * attempt);
            return generateJson(options, attempt + 1);
        }

        // Остальное, кроме отказа принять данные, — неверный ключ, модель или доступ: чинить нам, а не человеку
        if (!isBadRequest(error)) throw new ImportError(ErrorCode.AI_UNAVAILABLE, message);

        throw error;
    }
}
