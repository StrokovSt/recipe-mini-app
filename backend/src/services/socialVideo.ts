import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { runYtDlp } from "../lib/ytDlp";

// Ролики TikTok и Instagram. На обычный запрос TikTok отдаёт пустую страницу, а Instagram — только подпись,
// поэтому подпись и видео берём через yt-dlp

const INFO_TIMEOUT = 60_000;
const DOWNLOAD_TIMEOUT = 120_000;

export interface SocialPost {
    // Подпись автора: рецепт часто лежит в ней целиком
    description: string;
    // Секунды, 0 — неизвестно
    duration: number;
    cover: string | null;
    // Ответ yt-dlp про ролик: по нему видео скачивается без второго запроса страницы. null — в посте только фото
    video: object | null;
}

// Ссылка на ролик в том виде, который понимает yt-dlp, без меток «поделиться». null — это не ролик TikTok или Instagram.
// tiktok.com/@автор/video/1, короткие vm.tiktok.com/…, vt.tiktok.com/…, tiktok.com/t/…; instagram.com/reel/…, /reels/…, /p/…, /tv/…
export function getSocialVideoUrl(link: string): string | null {
    let url: URL;
    try {
        url = new URL(link);
    } catch {
        return null;
    }

    const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");

    if (host === "tiktok.com") {
        const id = url.pathname.match(/\/(?:video|photo)\/(\d+)/)?.[1];
        if (id) return `https://www.tiktok.com/@/video/${id}`;
        const short = url.pathname.match(/^\/t\/(\w+)/)?.[1];
        return short ? `https://www.tiktok.com/t/${short}` : null;
    }
    if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
        const short = url.pathname.match(/^\/(\w+)/)?.[1];
        return short ? `https://${host}/${short}` : null;
    }
    if (host === "instagram.com") {
        const id = url.pathname.match(/^(?:\/[^/]+)?\/(?:p|tv|reels?)\/([\w-]+)/)?.[1];
        return id && id !== "audio" ? `https://www.instagram.com/p/${id}/` : null;
    }
    return null;
}

// Страница TikTok или Instagram, на которой ролика нет: главная, профиль, реклама приложения. Рецепта там не бывает,
// а открывается она долго. Ссылки /share/ ведут на ролик, но узнать какой можно, только открыв их
export function isSocialPageWithoutVideo(link: string): boolean {
    const { hostname, pathname } = new URL(link);
    return /(^|\.)(tiktok|instagram)\.com$/i.test(hostname) && !pathname.startsWith("/share/") && getSocialVideoUrl(link) === null;
}

interface Info {
    description?: string | null;
    duration?: number | null;
    thumbnail?: string | null;
    formats?: { vcodec?: string | null }[] | null;
    // Несколько фото и видео в одном посте
    entries?: (Info | null)[];
}

export async function fetchSocialPost(url: string): Promise<SocialPost> {
    const output = await runYtDlp(
        // Только эти площадки: общий разборщик yt-dlp пошёл бы по любому адресу, в том числе внутреннему
        ["--use-extractors", "TikTok,vm.tiktok,Instagram", "--ignore-no-formats-error", "--dump-single-json", "--", url],
        INFO_TIMEOUT,
    );
    const info = JSON.parse(output) as Info;
    const items = info.entries?.filter((entry) => entry !== null) ?? [info];
    // У поста из фото с музыкой есть только звук
    const video = items.find((item) => item.formats?.some(({ vcodec }) => vcodec !== "none")) ?? null;

    return {
        description: (info.description ?? items.find((item) => item.description)?.description ?? "").trim(),
        duration: video?.duration ?? 0,
        cover: video?.thumbnail ?? info.thumbnail ?? items[0]?.thumbnail ?? null,
        video,
    };
}

// Файл на диске нужен, только пока мы его читаем
export async function downloadSocialVideo(video: object, maxBytes: number): Promise<{ data: Buffer; mimeType: string }> {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "kokoro-video-"));

    try {
        const infoFile = path.join(folder, "info.json");
        await fs.writeFile(infoFile, JSON.stringify(video));
        await runYtDlp(
            [
                "--load-info-json", infoFile,
                // Один файл со звуком, а если такого нет — картинка и звук отдельно (их соединит ffmpeg)
                "--format", "b/bv*+ba",
                "--format-sort", "vcodec:h264,res:720",
                "--merge-output-format", "mp4",
                "--max-filesize", String(maxBytes),
                "--output", path.join(folder, "video.%(ext)s"),
            ],
            DOWNLOAD_TIMEOUT,
        );

        const name = (await fs.readdir(folder)).find((file) => /^video\.(mp4|webm|mov)$/.test(file));
        // Слишком большой файл yt-dlp пропускает без ошибки
        if (!name) throw new Error("yt-dlp не скачал ролик: он слишком большой или в незнакомом формате");

        const mimeType = name.endsWith(".webm") ? "video/webm" : name.endsWith(".mov") ? "video/quicktime" : "video/mp4";
        return { data: await fs.readFile(path.join(folder, name)), mimeType };
    } finally {
        await fs.rm(folder, { recursive: true, force: true }).catch(() => {});
    }
}
