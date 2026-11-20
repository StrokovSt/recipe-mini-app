const ID_PATTERN = /^[\w-]{11}$/;

// id ролика YouTube из ссылки, null — это не YouTube. Те же адреса, что понимает импорт на бэкенде:
// youtube.com/watch?v=…, /shorts/…, /live/…, /embed/…, m.youtube.com, music.youtube.com и короткие youtu.be/…
export function getYoutubeId(url: string | null | undefined): string | null {
    if (!url) return null;

    try {
        const { hostname, pathname, searchParams } = new URL(url);
        const host = hostname.toLowerCase().replace(/^(www|m|music)\./, "");
        const [first, second] = pathname.split("/").filter(Boolean);

        const id =
            host === "youtu.be" ? first
            : host !== "youtube.com" && host !== "youtube-nocookie.com" ? null
            : first === "watch" ? searchParams.get("v")
            : ["shorts", "live", "embed", "v"].includes(first) ? second
            : null;

        return id && ID_PATTERN.test(id) ? id : null;
    } catch {
        return null;
    }
}
