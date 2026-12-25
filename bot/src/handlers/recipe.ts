import { type Api, type Context, InlineKeyboard } from "grammy";
import type { Message, MessageEntity, PhotoSize, User } from "grammy/types";

import { type CreateImportDto, ErrorCode, IMPORT_LIMITS, type Language } from "@recipe/common";

import { api, ApiError, toApiUser } from "../lib/api";
import { appLink, config } from "../lib/config";
import { errorText, getLanguage, getTexts } from "../lib/i18n";
import { alreadySavedMessage, doneMessage, hintMessage } from "../lib/messages";

// Бэкенд принимает до 10 МБ JSON, base64 длиннее файла на треть
const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
// Файлы больше Telegram ботам не отдаёт
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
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

// Ролик к посту. GIF в Telegram — тоже видео, только без звука
function getVideo(message: Message) {
    const { document } = message;
    return message.video ?? message.animation ?? (document?.mime_type?.startsWith("video/") ? document : undefined);
}

const isTooBig = (video: { file_size?: number }) => (video.file_size ?? 0) > MAX_VIDEO_BYTES;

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

// Что распознавать: длинный текст — как пост (фото к нему станет обложкой, ролик сохранится в рецепте), иначе ссылку, иначе фото
async function toImport(botApi: Api, message: Message): Promise<CreateImportDto | null> {
    const text = message.text ?? message.caption ?? "";
    const { url, rest } = findLinks(text, message.entities ?? message.caption_entities ?? []);
    const image = getImage(message);
    const video = getVideo(message);

    if (rest.length >= IMPORT_LIMITS.textNearLink) {
        const sourceUrl = getPostUrl(message) ?? url;
        return {
            text,
            ...(sourceUrl ? { sourceUrl } : {}),
            ...(image ? { image: await downloadImage(botApi, image) } : {}),
            // Сам ролик не передаём: бэкенд скачает его по номеру
            ...(video && !isTooBig(video) ? { videoFileId: video.file_id } : {}),
        };
    }
    if (url) return { url };
    if (image) return downloadImage(botApi, image);
    return null;
}

const reviewKeyboard = (lang: Language, draftId: string) =>
    new InlineKeyboard().webApp(getTexts(lang).review, appLink(`/add/draft/${draftId}`));

const recipeKeyboard = (lang: Language, recipeId: string) =>
    new InlineKeyboard().webApp(getTexts(lang).openInApp, appLink(`/recipe/${recipeId}`));

const draftsKeyboard = (lang: Language) =>
    new InlineKeyboard().webApp(getTexts(lang).openDrafts, appLink("/add/drafts"));

// Распознавание идёт в фоне: обновление от Telegram отвечаем сразу, а сообщение «Распознаю…» меняем на итог
async function finishImport(botApi: Api, message: Message, statusId: number, from: User, dto: CreateImportDto) {
    const chatId = message.chat.id;
    const user = toApiUser(from);
    const edit = (text: string, reply_markup?: InlineKeyboard) =>
        botApi.editMessageText(chatId, statusId, text, { parse_mode: "HTML", reply_markup }).catch((error: unknown) => {
            console.error("Не удалось обновить сообщение:", error instanceof Error ? error.message : error);
        });

    try {
        // Не удалось узнать — распознаём как обычно. У текста сверяем только адрес поста: ссылка внутри него
        // бывает на канал или магазин, одна на много рецептов
        const link = "url" in dto ? dto.url : getPostUrl(message);
        const known = link ? await api.openLink(user, link).catch(() => null) : null;
        if (known) {
            const lang = await getLanguage(from);
            const texts = getTexts(lang);
            if ("recipeId" in known) await edit(alreadySavedMessage(texts, known.title), recipeKeyboard(lang, known.recipeId));
            else await edit(doneMessage(texts, known.title), reviewKeyboard(lang, known.draftId));
            return;
        }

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

        // К этому времени бэкенд точно проснулся, а язык могли сменить
        const lang = await getLanguage(from);
        const texts = getTexts(lang);

        if (!current || current.status === "pending") {
            await edit(texts.slow, draftsKeyboard(lang));
            return;
        }

        if (current.status === "failed") {
            await api.dismissImport(user, created.id).catch(() => {});
            await edit(errorText(lang, current.errorCode));
            return;
        }

        const { draftId } = await api.importToDraft(user, created.id, { chatId, messageId: statusId, lang });
        const title = current.result?.title ?? "";
        // Ролик в посте был, а в рецепте его нет: говорим сразу, иначе человек узнает об этом, когда откроет карточку
        const video = "text" in dto ? getVideo(message) : undefined;
        const isVideoLost = video && !current.result?.media.some(({ type }) => type === "video");
        const note = !isVideoLost ? "" : `\n\n${isTooBig(video) ? texts.videoTooBig : texts.videoLost}`;
        await edit(doneMessage(texts, title) + note, draftId ? reviewKeyboard(lang, draftId) : draftsKeyboard(lang));
    }
    catch (error) {
        console.error("Импорт из бота не удался:", error instanceof Error ? error.message : error);
        const lang = await getLanguage(from);
        if (error instanceof ApiError && error.code === ErrorCode.TOO_MANY_REQUESTS) await edit(getTexts(lang).tooManyRequests);
        else await edit(errorText(lang, error instanceof ApiError ? error.code : undefined));
    }
}

// Любое сообщение, кроме команд: ссылка, фото, пост. Пересланный пост тоже сюда
export async function handleRecipeMessage(ctx: Context) {
    const message = ctx.message;
    if (!message || !ctx.from || ctx.chat?.type !== "private" || isRepeatedAlbum(message)) return;

    const texts = getTexts(await getLanguage(ctx.from));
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
        await ctx.reply(getVideo(message) || message.video_note ? texts.videoUnsupported : hintMessage(texts), replyTo);
        return;
    }

    const status = await ctx.reply(texts.working, replyTo);

    // Не ждём: Telegram повторит обновление, если вебхук не ответит за несколько секунд
    void finishImport(ctx.api, message, status.message_id, ctx.from, dto);
}
