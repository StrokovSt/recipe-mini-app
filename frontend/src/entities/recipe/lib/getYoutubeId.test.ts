import { describe, expect, it } from "vitest";

import { getYoutubeId } from "./getYoutubeId";

describe("getYoutubeId", () => {
    it("находит id в обычных ссылках, Shorts, embed и youtu.be", () => {
        expect(getYoutubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
        expect(getYoutubeId("https://youtube.com/shorts/dQw4w9WgXcQ?feature=share")).toBe("dQw4w9WgXcQ");
        expect(getYoutubeId("https://m.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
        expect(getYoutubeId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
        expect(getYoutubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    });

    it("для других сайтов, пустой и битой ссылки возвращает null", () => {
        expect(getYoutubeId("https://www.pinterest.com/pin/123/")).toBeNull();
        expect(getYoutubeId("https://youtube.com/@channel")).toBeNull();
        expect(getYoutubeId("https://youtu.be/short")).toBeNull();
        expect(getYoutubeId("не ссылка")).toBeNull();
        expect(getYoutubeId(null)).toBeNull();
    });
});
