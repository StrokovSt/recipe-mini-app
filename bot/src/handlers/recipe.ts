import { type Api, type Context, InlineKeyboard } from "grammy";
import type { Message, MessageEntity, PhotoSize } from "grammy/types";

import type { CreateImportDto } from "@recipe/common";

import { api, ApiError, type ApiUser } from "../lib/api";
import { appLink, config } from "../lib/config";
import { errorText, getLang, getTexts, type Lang, t } from "../lib/i18n";

// Короче — это подпись к ссылке или фото, а не рецепт
const MIN_RECIPE_TEXT = 80;
// Бэкенд принимает до 10 МБ JSON, base64 длиннее файла на треть
const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
// Сколько ждать распознавания, прежде чем сказать «рецепт появится в черновиках»
const MAX_WAIT_MS = 6 * 60 * 1000;
const WAIT_SECONDS = 25;
const MAX_NETWORK_ERRORS = 3;
const NETWORK_RETRY_MS = 3000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Альбом приходит отдельными сообщениями с одним media_group_id: распознаём только первое
const seenAlbums = new Map<string, number>();
const ALBUM_TTL_MS = 60_000;

function isRepeatedAlbum(message: Message): boolean {
    const id = message.media_group_id;
    if (!id) return false;

    const now = Date.now();
    for (const [key, time] of seenAlbums) if (now - time > ALBUM_TTL_MS) seenAlbums.delete(key);

    if (seenAlbums.has(id)) return true;
    seenAlbums.set(id, now);
    return false;
}

// Ссылки из текста: адреса как есть и ссылки под словами
function findLinks(text: string, entities: MessageEntity[]) {
    const plain = entities.filter((entity) => entity.type === "url").map((entity) => text.slice(entity.offset, entity.offset + entity.length));
    const hidden = entities.flatMap((entity) => (entity.type === "text_link" ? [entity.url] : []));
    // Текст без адресов: по его длине понятно, прислали рецепт или просто ссылку
    const rest = plain.reduce((result, link) => result.replace(link, ""), text).trim();
    return { url: plain[0] ?? hidden[0], rest };
}

// Пост, пересланный из открытого канала: ссылка на него станет источником рецепта
function getPostUrl(message: Message): string | undefined {
    const origin = message.forward_origin;
    if (origin?.type !== "channel" || !origin.chat.username) return undefined;
    return `https://t.me/${origin.chat.username}/${origin.message_id}`;
}

interface TelegramImage {
    fileId: string;
    size?: number;
    mimeType: string;
}

function getImage(message: Message): TelegramImage | undefined {
    const photo: PhotoSize | undefined = message.photo?.at(-1);
    if (photo) return { fileId: photo.file_id, size: photo.file_size, mimeType: "image/jpeg" };

    const document = message.document;
    if (document?.mime_type?.startsWith("image/")) {
        return { fileId: document.file_id, size: document.file_size, mimeType: document.mime_type };
    }
    return undefined;
}

class FileTooBigError extends Error {}

async function downloadImage(botApi: Api, image: TelegramImage) {
    if (image.size && image.size > MAX_IMAGE_BYTES) throw new FileTooBigError();

    const file = await botApi.getFile(image.fileId);
    if (!file.file_path) throw new Error("Telegram не отдал путь к файлу");

    const response = await fetch(`${config.telegramApiRoot}/file/bot${config.token}/${file.file_path}`);
    if (!response.ok) throw new Error(`Не удалось скачать файл: ${response.status}`);

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_IMAGE_BYTES) throw new FileTooBigError();

    return { base64: buffer.toString("base64"), mimeType: image.mimeType };
}

// Что распознавать: длинный текст — как пост (фото к нему станет обложкой), иначе ссылку, иначе фото
async function toImport(botApi: Api, message: Message): Promise<CreateImportDto | null> {
    const text = message.text ?? message.caption ?? "";
    const { url, rest } = findLinks(text, message.entities ?? message.caption_entities ?? []);
    const image = getImage(message);

    if (rest.length >= MIN_RECIPE_TEXT) {
        const sourceUrl = getPostUrl(message) ?? url;
        return {
            text,
            ...(sourceUrl ? { sourceUrl } : {}),
            ...(image ? { image: await downloadImage(botApi, image) } : {}),
        };
    }
    if (url) return { url };
    if (image) return downloadImage(botApi, image);
    return null;
}

const reviewKeyboard = (lang: Lang, draftId: string) =>
    new InlineKeyboard().webApp(getTexts(lang).review, appLink(`/add/draft/${draftId}`));

const draftsKeyboard = (lang: Lang) =>
    new InlineKeyboard().webApp(getTexts(lang).openDrafts, appLink("/add/drafts"));

// Распознавание идёт в фоне: обновление от Telegram отвечаем сразу, а сообщение «Распознаю…» меняем на итог
async function finishImport(botApi: Api, chatId: number, statusId: number, user: ApiUser, lang: Lang, dto: CreateImportDto) {
    const texts = getTexts(lang);
    const edit = (text: string, reply_markup?: InlineKeyboard) =>
        botApi.editMessageText(chatId, statusId, text, { parse_mode: "HTML", reply_markup }).catch((error: unknown) => {
            console.error("Не удалось обновить сообщение:", error instanceof Error ? error.message : error);
        });

    try {
        const created = await api.createImport(user, dto);
        const deadline = Date.now() + MAX_WAIT_MS;
        let networkErrors = 0;
        let current = null;

        while (Date.now() < deadline) {
            try {
                current = await api.getImport(user, created.id, WAIT_SECONDS);
                networkErrors = 0;
                if (current.status !== "pending") break;
            }
            catch (error) {
                if (error instanceof ApiError || ++networkErrors >= MAX_NETWORK_ERRORS) throw error;
                await sleep(NETWORK_RETRY_MS);
            }
        }

        if (!current || current.status === "pending") {
            await edit(texts.slow, draftsKeyboard(lang));
            return;
        }

        if (current.status === "failed") {
            await api.dismissImport(user, created.id).catch(() => {});
            await edit(errorText(lang, current.errorCode));
            return;
        }

        const { draftId } = await api.importToDraft(user, created.id);
        const title = current.result?.title ?? "";
        await edit(texts.done(title), draftId ? reviewKeyboard(lang, draftId) : draftsKeyboard(lang));
    }
    catch (error) {
        console.error("Импорт из бота не удался:", error instanceof Error ? error.message : error);
        if (error instanceof ApiError && error.status === 429) await edit(texts.tooManyRequests);
        else await edit(errorText(lang, error instanceof ApiError ? error.code : undefined));
    }
}

// Любое сообщение, кроме команд: ссылка, фото, пост. Пересланный пост тоже сюда
export async function handleRecipeMessage(ctx: Context) {
    const message = ctx.message;
    if (!message || !ctx.from || ctx.chat?.type !== "private" || isRepeatedAlbum(message)) return;

    const texts = t(ctx);
    const lang = getLang(ctx);
    const replyTo = { reply_parameters: { message_id: message.message_id } };

    let dto: CreateImportDto | null;
    try {
        dto = await toImport(ctx.api, message);
    }
    catch (error) {
        if (error instanceof FileTooBigError) {
            await ctx.reply(texts.fileTooBig, replyTo);
            return;
        }
        throw error;
    }

    if (!dto) {
        await ctx.reply(message.video || message.video_note || message.animation ? texts.videoUnsupported : texts.hint, replyTo);
        return;
    }

    const status = await ctx.reply(texts.working, replyTo);
    const user = { id: ctx.from.id, language: ctx.from.language_code };

    // Не ждём: Telegram повторит обновление, если вебхук не ответит за несколько секунд
    void finishImport(ctx.api, ctx.chat.id, status.message_id, user, lang, dto);
}
