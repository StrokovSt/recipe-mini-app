import { beforeEach, describe, expect, it, vi } from "vitest";

import { newUser } from "../test/client";
import { fetchPage } from "../utils/scraper";

vi.mock("../utils/scraper", async (original) => ({ ...(await original<object>()), fetchPage: vi.fn() }));

const page = vi.mocked(fetchPage);
const get = (url: string) => newUser().get(`/api/videos/telegram?url=${encodeURIComponent(url)}`);

// Фигурные скобки нужны: функцию, которую вернул beforeEach, vitest вызывает после теста
beforeEach(() => {
    page.mockReset();
});

describe("видео из поста Telegram", () => {
    it("отдаёт свежий адрес файла", async () => {
        page.mockResolvedValue('<video src="https://cdn1.telesco.pe/file/a.mp4?token=x&amp;y=1" class="js-message_video"></video>');
        const { status, body } = await get("https://t.me/s/cook/12");

        expect(status).toBe(200);
        expect(body).toEqual({ url: "https://cdn1.telesco.pe/file/a.mp4?token=x&y=1" });
        expect(page).toHaveBeenCalledWith("https://t.me/cook/12?embed=1&mode=tme");
    });

    it("в посте нет ролика или он слишком большой: null", async () => {
        page.mockResolvedValue('<div class="message_media_not_supported">Media is too big</div>');
        expect((await get("https://t.me/cook/12")).body).toEqual({ url: null });
    });

    it.each(["https://t.me/c/123456/12", "https://site.ru/12", "http://127.0.0.1/"])("чужие ссылки не открывает: %s", async (url) => {
        expect((await get(url)).status).toBe(400);
        expect(page).not.toHaveBeenCalled();
    });

    it("Telegram не ответил: 502, а не «ролика нет»", async () => {
        page.mockRejectedValue(new Error("timeout"));
        expect((await get("https://t.me/cook/12")).status).toBe(502);
    });
});
