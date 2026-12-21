import { getYoutubeId } from "./getYoutubeId";

// Явно выбранное видео важнее источника. Источник остаётся ссылкой даже после удаления ролика.
export function resolveVideo(video?: string | null, sourceUrl?: string, hidden = false) {
    return video || (!hidden && getYoutubeId(sourceUrl) ? sourceUrl ?? null : null);
}

export function isVideoLink(link: string) {
    try {
        const url = new URL(link);
        return /^https?:$/.test(url.protocol) && (!!getYoutubeId(link) || /\.(mp4|m4v|webm|mov)$/i.test(url.pathname));
    }
    catch {
        return false;
    }
}
