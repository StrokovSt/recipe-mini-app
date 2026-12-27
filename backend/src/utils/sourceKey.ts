import { getSocialVideoUrl } from "../services/socialVideo";
import { getYoutubeId } from "../services/youtube";

// Метки рекламы и «поделиться»: страница с ними и без них одна и та же
const TRACKING = /^(utm_.+|fbclid|gclid|yclid|ysclid|igsh|igshid|si|feature)$/i;

// Один адрес для сравнения ссылок: без протокола, www, меток и якоря. Для YouTube, TikTok и Instagram — номер ролика.
// null — это не ссылка
export function getSourceKey(link: string): string | null {
    const youtubeId = getYoutubeId(link);
    if (youtubeId) return `youtube:${youtubeId}`;

    // У одного ролика много адресов: /reel/, /reels/ и /p/, с именем автора и без. Короткие ссылки TikTok остаются разными
    const socialUrl = getSocialVideoUrl(link);
    if (socialUrl) return socialUrl;

    let url: URL;
    try {
        url = new URL(link);
    }
    catch {
        return null;
    }

    for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
    url.searchParams.sort();
    const host = url.host.replace(/^(www|m)\./, "");
    // Якорь оставляем, только когда по нему сайт выбирает страницу
    const route = /^#[!/]/.test(url.hash) ? url.hash : "";
    return `${host}${url.pathname.replace(/\/+$/, "")}${url.search}${route}`;
}
