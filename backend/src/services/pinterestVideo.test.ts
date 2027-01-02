import { beforeEach, describe, expect, it, vi } from "vitest";

import { STRONG_MODEL } from "../api/gemeni";
import { newUser } from "../test/client";
import { gemini, GeminiFailure, SOUP } from "../test/gemini";

// Pinterest и Cloudinary в тестах недоступны: страницу и ролик подменяем
const page = vi.hoisted(() => ({ html: "" }));
vi.mock("../utils/scraper", async (original) => ({ ...(await original<object>()), fetchPage: async () => page.html }));
vi.mock("../lib/safeHttp", async (original) => ({
    ...(await original<object>()),
    safeHttp: { head: async () => ({ headers: {} }), get: async () => ({ data: Buffer.from("ролик"), headers: {} }) },
}));

const LINK = "https://ru.pinterest.com/pin/805440714652744629/";
const VIDEO_URL = "https://v1.pinimg.com/videos/soup.mp4";
const TITLE = "Луковый суп за полчаса";
const EMPTY = { title: "", ingredients: [], steps: [] };
const FAILURE = new GeminiFailure(403, "Модель недоступна");

const hasVideo = ({ body }: { body: string }) => body.includes("video/mp4");

const send = async () => {
    const user = newUser();
    const { body } = await user.post("/api/imports", { url: LINK });
    return (await user.get(`/api/imports/${body.id}?wait=20`)).body;
};

beforeEach(() => {
    const video = { "@type": "VideoObject", name: TITLE, description: "Самый вкусный суп, который я готовила этой зимой", contentUrl: VIDEO_URL };
    page.html = `<script type="application/ld+json">${JSON.stringify(video)}</script>`;
});

describe("пин с видео, в описании рецепта нет", () => {
    it("сильная модель не отвечает: ролик смотрит быстрая", async () => {
        gemini.reply((request) => (!hasVideo(request) ? EMPTY : request.model === STRONG_MODEL ? FAILURE : SOUP));

        expect(await send()).toMatchObject({ status: "done", result: { title: SOUP.title } });
        expect(gemini.requests.filter(hasVideo).map(({ model }) => model === STRONG_MODEL)).toEqual([true, false]);
    });

    it("не ответила ни одна: сообщаем об ошибке, а не сохраняем пустой рецепт", async () => {
        gemini.reply((request) => (hasVideo(request) ? FAILURE : EMPTY));
        expect(await send()).toMatchObject({ status: "failed", errorCode: "AI_UNAVAILABLE" });
    });

    it("рецепта нет и в ролике: сохраняем видео с названием", async () => {
        gemini.reply(() => EMPTY);

        const { status, result } = await send();
        expect(status).toBe("done");
        expect(result).toMatchObject({ title: TITLE, ingredients: [], steps: [] });
        expect(result.media).toMatchObject([{ type: "video", url: VIDEO_URL }]);
    });
});
