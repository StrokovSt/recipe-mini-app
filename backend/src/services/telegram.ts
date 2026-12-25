import * as cheerio from "cheerio";

import { fetchPage } from "../utils/scraper";

// Пост открытого канала: текст и первая картинка
export interface TelegramPost {
    text: string;
    image: string | null;
}

const isTelegramHost = (host: string) => /^(www\.)?(t\.me|telegram\.(me|org))$/.test(host);

export function isTelegramUrl(url: string) {
    try {
        return isTelegramHost(new URL(url).hostname.toLowerCase());
    } catch {
        return false;
    }
}

// Ссылка на пост → адрес его виджета. На обычной странице t.me текста поста нет, она только предлагает открыть Telegram.
// t.me/канал/12, t.me/s/канал/12, в группе с темами t.me/группа/3/12. null — это не пост или канал закрытый (t.me/c/…)
export function getPostWidgetUrl(url: string): string | null {
    if (!isTelegramUrl(url)) return null;

    const parts = new URL(url).pathname.split("/").filter(Boolean);
    const [channel, ...ids] = parts[0] === "s" ? parts.slice(1) : parts;
    const isPost = /^[a-z]\w{3,}$/i.test(channel ?? "") && ids.length > 0 && ids.length < 3 && ids.every((id) => /^\d+$/.test(id));

    return isPost ? `https://t.me/${channel}/${ids.join("/")}?embed=1&mode=tme` : null;
}

const getBackground = (style: string | undefined) => style?.match(/background-image:\s*url\(['"]?([^'")]+)['"]?\)/)?.[1] ?? null;

export function extractPost(html: string): TelegramPost {
    const $ = cheerio.load(html);
    // js-message_text — сам пост. У цитаты, на которую он отвечает, класс другой
    const body = $(".js-message_text").first();
    body.find("br").replaceWith("\n");

    const photo = getBackground($(".tgme_widget_message_photo_wrap").first().attr("style"));
    const videoCover = getBackground($(".tgme_widget_message_video_thumb").first().attr("style"));

    return { text: body.text().trim(), image: photo ?? videoCover };
}

// Ролик поста. Адрес временный: сохранять его нельзя, перед просмотром берём новый.
// null — видео в посте нет или оно слишком большое и играет только в самом Telegram
export function extractPostVideo(html: string): string | null {
    const url = cheerio.load(html)("video[src]").first().attr("src");
    return url?.startsWith("https://") ? url : null;
}

export async function findPostVideo(url: string): Promise<string | null> {
    const widgetUrl = getPostWidgetUrl(url);
    return widgetUrl ? extractPostVideo(await fetchPage(widgetUrl)) : null;
}

// Ролик, который прислали боту, по его file_id. Bot API отдаёт файлы только до 20 МБ.
// В адресе файла токен бота, поэтому скачиваем сами: ни в Cloudinary, ни в лог адрес попасть не должен
export async function downloadBotFile(fileId: string): Promise<Buffer> {
    const root = process.env.TELEGRAM_API_ROOT ?? "https://api.telegram.org";
    const token = process.env.TELEGRAM_TOKEN;
    if (!token) throw new Error("TELEGRAM_TOKEN не задан");

    const info = await fetch(`${root}/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`, { signal: AbortSignal.timeout(15_000) });
    const { result } = (await info.json()) as { result?: { file_path?: string } };
    if (!result?.file_path) throw new Error(`Telegram не отдал путь к файлу: ${info.status}`);

    const file = await fetch(`${root}/file/bot${token}/${result.file_path}`, { signal: AbortSignal.timeout(60_000) });
    if (!file.ok) throw new Error(`Telegram не отдал файл: ${file.status}`);
    return Buffer.from(await file.arrayBuffer());
}
