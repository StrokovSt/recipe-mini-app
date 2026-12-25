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

// Пост открытого канала или группы: t.me/канал/12, t.me/s/канал/12, t.me/группа/3/12. Закрытые (t.me/c/…) не подходят
export function isTelegramPost(link?: string | null) {
    try {
        const { hostname, pathname } = new URL(link ?? "");
        return /^(www\.)?(t\.me|telegram\.(me|org))$/.test(hostname) && /^\/(s\/)?[a-z]\w{3,}(\/\d+){1,2}\/?$/i.test(pathname);
    }
    catch {
        return false;
    }
}
