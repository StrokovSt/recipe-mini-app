import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { newUser } from "../test/client";
import { gemini } from "../test/gemini";

const CLOUD = "https://res.cloudinary.com/test/video/upload/v1/recipes/clip.mp4";
const cloud = vi.hoisted(() => ({ percent: 10, saved: [] as string[], frames: [] as string[] }));

vi.mock("../api/cloudinary", async (original) => ({
    ...(await original<object>()),
    default: {
        config: () => ({ cloud_name: "test" }),
        api: { usage: async () => ({ credits: { used_percent: cloud.percent } }), delete_resources: async () => ({}) },
        uploader: {
            upload: async (url: string) => {
                cloud.frames.push(url);
                return { secure_url: "https://res.cloudinary.com/test/image/upload/v1/recipes/frame.jpg" };
            },
            upload_stream: (_options: object, done: (error: unknown, result: object) => void) => ({
                end: (file: Buffer) => {
                    cloud.saved.push(file.toString());
                    done(undefined, { secure_url: CLOUD });
                },
            }),
        },
    },
}));

// Поддельный Bot API: знает только файл good
const requests: string[] = [];
const telegram = http.createServer((req, res) => {
    requests.push(req.url ?? "");
    if (req.url?.startsWith("/file/")) return void res.end("ролик");
    const isGood = req.url?.includes("file_id=good");
    res.statusCode = isGood ? 200 : 400;
    res.end(JSON.stringify(isGood ? { ok: true, result: { file_path: "videos/1.mp4" } } : { ok: false }));
});

beforeAll(async () => {
    await new Promise<void>((resolve) => telegram.listen(0, "127.0.0.1", resolve));
    process.env.TELEGRAM_API_ROOT = `http://127.0.0.1:${(telegram.address() as AddressInfo).port}`;
});
afterAll(() => {
    telegram.close();
});
let hours = 0;
beforeEach(() => {
    // Долю лимита сервер помнит 10 минут: каждый тест начинается позже
    hours += 1;
    vi.setSystemTime(Date.now() + hours * 60 * 60 * 1000);
    Object.assign(cloud, { percent: 10, saved: [], frames: [] });
    requests.length = 0;
    return () => {
        vi.useRealTimers();
    };
});

const TEXT = "Луковый суп: вода 1 л, лук 3 шт. Нарезать лук и варить 30 минут.";

const send = async (videoFileId: string) => {
    const user = newUser();
    const { status, body } = await user.post("/api/imports", { text: TEXT, videoFileId });
    return { status, done: status === 202 ? (await user.get(`/api/imports/${body.id}?wait=20`)).body : null };
};

describe("ролик из поста, пересланного боту", () => {
    it("копируется в рецепт, кадр становится обложкой", async () => {
        const { done } = await send("good");

        expect(cloud.saved).toEqual(["ролик"]);
        expect(cloud.frames).toEqual(["https://res.cloudinary.com/test/video/upload/so_1/v1/recipes/clip.jpg"]);
        expect(done.result.media.map(({ type }: { type: string }) => type)).toEqual(["image", "video"]);
        expect(done.result.media[1].url).toBe(CLOUD);
        // Токен бота наружу не уходит
        expect(JSON.stringify([done, cloud])).not.toContain("test-token");
    });

    it("Telegram не отдал файл: рецепт сохраняется без ролика", async () => {
        const { done } = await send("bad");
        expect(done).toMatchObject({ status: "done", result: { media: [] } });
    });

    it("лимит Cloudinary кончается: ролик даже не скачиваем", async () => {
        cloud.percent = 70;
        const { done } = await send("good");
        expect(done).toMatchObject({ status: "done", result: { media: [] } });
        expect(requests).toEqual([]);
    });

    it("рецепта в тексте нет: ролик не нужен", async () => {
        gemini.reply(() => ({ title: "", ingredients: [], steps: [] }));
        expect((await send("good")).done.status).toBe("failed");
        expect(requests).toEqual([]);
    });

    it("номер файла не может быть чужим адресом", async () => {
        expect((await send("../../etc")).status).toBe(400);
    });
});
