import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { newUser } from "../test/client";
import { gemini, SOUP } from "../test/gemini";
import { getSourceKey } from "../utils/sourceKey";
import { getSocialVideoUrl, isSocialPageWithoutVideo } from "./socialVideo";

// Вместо настоящего yt-dlp: ответ про ролик и «скачанный» файл выбирает тест
const ytDlp = vi.hoisted(() => ({ calls: [] as string[][], info: {} as object | Error, file: "ролик" as string | null }));
const CLOUD = "https://res.cloudinary.com/test/video/upload/v1/recipes/clip.mp4";
const cloud = vi.hoisted(() => ({ percent: 10, saved: [] as string[] }));

vi.mock("../api/cloudinary", async (original) => ({
    ...(await original<object>()),
    default: {
        config: () => ({ cloud_name: "test" }),
        api: { usage: async () => ({ credits: { used_percent: cloud.percent } }), delete_resources: async () => ({}) },
        uploader: {
            upload: async () => ({ secure_url: "https://res.cloudinary.com/test/image/upload/v1/recipes/frame.jpg" }),
            upload_stream: (_options: object, done: (error: unknown, result: object) => void) => ({
                end: (file: Buffer) => {
                    cloud.saved.push(file.toString());
                    done(undefined, { secure_url: CLOUD });
                },
            }),
        },
    },
}));

const page = vi.hoisted(() => ({ html: "" }));

vi.mock("../lib/ytDlp", () => ({
    runYtDlp: async (args: string[]) => {
        ytDlp.calls.push(args);
        if (!args.includes("--load-info-json")) {
            if (ytDlp.info instanceof Error) throw ytDlp.info;
            return JSON.stringify(ytDlp.info);
        }
        const output = args[args.indexOf("--output") + 1];
        if (ytDlp.file) fs.writeFileSync(output.replace("%(ext)s", "mp4"), ytDlp.file);
        return "";
    },
}));
vi.mock("../utils/scraper", async (original) => ({ ...(await original<object>()), fetchPage: async () => page.html }));

const LINK = "https://www.tiktok.com/@cook/video/7490693071550631199?is_from_webapp=1";
const CAPTION = "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить 30 минут.";
const EMPTY = { title: "", ingredients: [], steps: [] };
const VIDEO = { description: CAPTION, duration: 40, formats: [{ url: "https://cdn.test/1.mp4" }] };

const hasVideo = ({ body }: { body: string }) => body.includes("video/mp4");
const downloads = () => ytDlp.calls.filter((args) => args.includes("--load-info-json"));

const send = async (url = LINK) => {
    const user = newUser();
    const { body } = await user.post("/api/imports", { url });
    return (await user.get(`/api/imports/${body.id}?wait=20`)).body;
};

let hours = 0;
beforeEach(() => {
    // Долю лимита сервер помнит 10 минут: каждый тест начинается позже
    hours += 1;
    vi.setSystemTime(Date.now() + hours * 60 * 60 * 1000);
    Object.assign(cloud, { percent: 10, saved: [] });
    Object.assign(ytDlp, { calls: [], info: VIDEO, file: "ролик" });
    page.html = "<html></html>";
    return () => {
        vi.useRealTimers();
    };
});

describe("ссылка на ролик TikTok и Instagram", () => {
    it.each([
        ["https://www.tiktok.com/@cook/video/123?_t=1", "https://www.tiktok.com/@/video/123"],
        ["https://m.tiktok.com/@cook/photo/123", "https://www.tiktok.com/@/video/123"],
        ["https://vm.tiktok.com/ZMabc/", "https://vm.tiktok.com/ZMabc"],
        ["https://tiktok.com/t/ZTabc/", "https://www.tiktok.com/t/ZTabc"],
        ["https://www.instagram.com/reel/DWaxRQpRdGc/?igsh=x", "https://www.instagram.com/p/DWaxRQpRdGc/"],
        ["https://instagram.com/cook/reel/DWa-x_1/", "https://www.instagram.com/p/DWa-x_1/"],
    ])("%s", (link, url) => expect(getSocialVideoUrl(link)).toBe(url));

    it.each(["https://www.tiktok.com/@cook", "https://www.instagram.com/cook/", "https://tiktok.com.evil.ru/@a/video/1", "https://a.ru/video/1", "не ссылка"])(
        "не ролик: %s",
        (link) => expect(getSocialVideoUrl(link)).toBeNull(),
    );
});

describe("страница TikTok или Instagram без ролика", () => {
    it("отказ сразу: страницу не открываем, попытку не записываем", async () => {
        const user = newUser();
        for (const url of ["https://www.tiktok.com/tiktoklite", "https://www.instagram.com/cook/"]) {
            expect(await user.post("/api/imports", { url })).toMatchObject({ status: 422, body: { code: "PARSE_FAILED" } });
        }
        expect((await user.get("/api/imports")).body).toEqual([]);
        expect(ytDlp.calls).toEqual([]);
        expect(gemini.requests).toEqual([]);
    });

    it.each(["https://www.instagram.com/share/BAx1/", "https://vm.tiktok.com/ZMabc/", "https://tiktok.com.evil.ru/", "https://a.ru/tiktok.com"])(
        "распознаём как обычно: %s",
        (link) => expect(isSocialPageWithoutVideo(link)).toBe(false),
    );
});

describe("один ролик по разным ссылкам", () => {
    it.each([
        ["https://www.instagram.com/reels/DWwShFKChOh/", "https://instagram.com/cook/p/DWwShFKChOh/?igsh=1"],
        ["https://www.tiktok.com/@cook/video/123?_t=1&_r=1", "https://m.tiktok.com/@cook/video/123?is_from_webapp=1"],
    ])("%s", (first, second) => expect(getSourceKey(first)).toBe(getSourceKey(second)));
});

describe("рецепт из ролика TikTok и Instagram", () => {
    it("рецепт целиком в подписи: ИИ ролик не смотрит, но в рецепте он есть", async () => {
        const done = await send();
        expect(done).toMatchObject({ status: "done", result: { title: SOUP.title, sourceUrl: LINK } });
        expect(done.result.media.map(({ type }: { type: string }) => type)).toEqual(["image", "video"]);
        expect(done.result.media[1].url).toBe(CLOUD);
        expect(gemini.requests.some(hasVideo)).toBe(false);
        expect(ytDlp.calls[0].slice(-2)).toEqual(["--", "https://www.tiktok.com/@/video/7490693071550631199"]);
    });

    it("в подписи рецепта нет: ИИ смотрит ролик вместе с ней, качаем его один раз", async () => {
        gemini.reply((request) => (hasVideo(request) ? SOUP : EMPTY));
        const done = await send();

        expect(done).toMatchObject({ status: "done", result: { title: SOUP.title } });
        expect(gemini.requests.find(hasVideo)?.body).toContain(CAPTION);
        expect(cloud.saved).toEqual(["ролик"]);
        expect(downloads()).toHaveLength(1);
        const [args] = downloads();
        expect(fs.existsSync(path.dirname(args[args.indexOf("--load-info-json") + 1]))).toBe(false);
    });

    it("ролик явно не про еду: целиком его не смотрим", async () => {
        gemini.reply(({ body }) => (body.includes("recipe app") ? { cooking: "no" } : hasVideo({ body }) ? SOUP : EMPTY));
        expect(await send()).toMatchObject({ status: "failed", errorCode: "PARSE_FAILED" });
        expect(downloads()).toEqual([]);
    });

    it("непонятно, про еду ли ролик: смотрим", async () => {
        gemini.reply(({ body }) => (body.includes("recipe app") ? { cooking: "unsure" } : hasVideo({ body }) ? SOUP : EMPTY));
        expect(await send()).toMatchObject({ status: "done", result: { title: SOUP.title } });
    });

    it("подписи нет: рецепт из ролика", async () => {
        ytDlp.info = { ...VIDEO, description: null };
        expect(await send()).toMatchObject({ status: "done", result: { title: SOUP.title } });
        expect(gemini.requests.some(hasVideo)).toBe(true);
    });

    it("несколько роликов в посте: подпись общая, смотрим первый", async () => {
        gemini.reply((request) => (hasVideo(request) ? SOUP : EMPTY));
        ytDlp.info = { description: CAPTION, entries: [{ formats: [] }, VIDEO] };
        expect(await send("https://www.instagram.com/p/DWaxRQpRdGc/")).toMatchObject({ status: "done" });
        expect(downloads()).toHaveLength(1);
    });

    it("фото с музыкой: ролика нет, рецепт из подписи", async () => {
        ytDlp.info = { ...VIDEO, formats: [{ vcodec: "none" }] };
        expect(await send()).toMatchObject({ status: "done" });
        expect(downloads()).toEqual([]);
    });

    it("место для роликов кончается: рецепт без видео, ролик не качаем", async () => {
        cloud.percent = 70;
        expect(await send()).toMatchObject({ status: "done", result: { title: SOUP.title, media: [] } });
        expect(downloads()).toEqual([]);
    });

    it("файл не скачался: рецепт из подписи остаётся", async () => {
        ytDlp.file = null;
        expect(await send()).toMatchObject({ status: "done", result: { title: SOUP.title, media: [] } });
    });

    it("ролик длиннее десяти минут не качаем", async () => {
        gemini.reply(() => EMPTY);
        ytDlp.info = { ...VIDEO, duration: 601 };
        expect(await send()).toMatchObject({ status: "failed", errorCode: "VIDEO_TOO_LONG" });
        expect(downloads()).toEqual([]);
    });

    it("файл не скачался, а в подписи рецепта нет", async () => {
        gemini.reply(() => EMPTY);
        ytDlp.file = null;
        expect(await send()).toMatchObject({ status: "failed", errorCode: "SOURCE_UNAVAILABLE" });
    });

    it("в ролике нет рецепта", async () => {
        gemini.reply(() => EMPTY);
        expect(await send()).toMatchObject({ status: "failed", errorCode: "PARSE_FAILED" });
        expect(cloud.saved).toEqual([]);
    });

    it("yt-dlp не открыл ролик: берём подпись со страницы", async () => {
        ytDlp.info = new Error("ERROR: login required");
        page.html = `<meta property="og:description" content="${CAPTION}">`;
        expect(await send()).toMatchObject({ status: "done", result: { title: SOUP.title } });
    });

    it("не открылись ни ролик, ни подпись: просим другую ссылку или текст", async () => {
        ytDlp.info = new Error("ERROR: login required");
        expect(await send()).toMatchObject({ status: "failed", errorCode: "SOURCE_UNAVAILABLE" });
        expect(gemini.requests).toEqual([]);
    });
});
