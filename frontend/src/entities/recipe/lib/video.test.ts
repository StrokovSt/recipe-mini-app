import { describe, expect, it } from "vitest";

import { isTelegramPost, isVideoLink, resolveVideo } from "./video";

const shorts = "https://www.youtube.com/shorts/M7lc1UVf-VE";
const file = "https://example.org/movie.MP4?download=1";

describe("Видео рецепта", () => {
    it("предпочитает выбранный ролик исходному", () => {
        expect(resolveVideo(file, shorts)).toBe(file);
        expect(resolveVideo(file, shorts, true)).toBe(file);
        expect(resolveVideo(null, shorts)).toBe(shorts);
    });

    it("не возвращает удалённое видео и не открывает сайт как ролик", () => {
        expect(resolveVideo(null, shorts, true)).toBeNull();
        expect(resolveVideo(undefined, "https://example.org/")).toBeNull();
        expect(resolveVideo()).toBeNull();
    });

    it("отличает ссылку на ролик от страницы и ошибочного адреса", () => {
        for (const url of [shorts, file, "https://youtu.be/M7lc1UVf-VE", "https://example.org/recipe.webm"]) {
            expect(isVideoLink(url)).toBe(true);
        }
        for (const url of ["", "https://example.org/recipe", "https://youtu.be/short", "file:///recipe.mp4"]) {
            expect(isVideoLink(url)).toBe(false);
        }
    });

    it("узнаёт пост открытого канала Telegram", () => {
        for (const url of ["https://t.me/cook/12", "https://t.me/s/cook/12?single", "https://telegram.me/cook_chat/3/12"]) {
            expect(isTelegramPost(url)).toBe(true);
        }
        for (const url of ["https://t.me/cook", "https://t.me/c/123456/12", "https://smart.menu/cook/12", "", null]) {
            expect(isTelegramPost(url)).toBe(false);
        }
    });
});
