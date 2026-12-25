import { describe, expect, it } from "vitest";

import { assertPublicUrl, isPrivateIp, safeHttp } from "./safeHttp";

describe("запросы по чужим ссылкам", () => {
    it.each(["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.1", "::1", "::ffff:127.0.0.1", "fd00::1", "не адрес"])("внутренний адрес: %s", (ip) => {
        expect(isPrivateIp(ip)).toBe(true);
    });

    it("внешний адрес не считается внутренним", () => {
        expect(isPrivateIp("8.8.8.8")).toBe(false);
    });

    it.each(["http://localhost/", "http://localhost./", "http://127.0.0.1:3000", "http://[::1]/", "http://db.internal/", "ftp://example.com/", "http://user:pass@example.com/"])("не открывает %s", (url) => {
        expect(() => assertPublicUrl(url)).toThrow();
    });

    it("не делает запрос к своему же серверу", async () => {
        await expect(safeHttp.get(process.env.GOOGLE_GEMINI_BASE_URL as string)).rejects.toThrow();
    });
});
