import { afterEach, describe, expect, it, vi } from "vitest";

import prisma from "./lib/prisma";
import { base, request } from "./test/client";

afterEach(() => void vi.restoreAllMocks());

describe("сервер", () => {
    it("/health/db: база отвечает — 200, нет — 503", async () => {
        expect(await request("GET", "/health/db")).toEqual({ status: 200, body: { ok: true } });

        vi.spyOn(prisma, "$queryRaw").mockRejectedValue(new Error("нет базы"));
        expect(await request("GET", "/health/db")).toEqual({ status: 503, body: { ok: false } });
    });

    it("защитные заголовки есть и у ответа с ошибкой", async () => {
        const { status, headers } = await fetch(`${base}/api/me`);
        expect(status).toBe(401);
        expect(headers.get("x-content-type-options")).toBe("nosniff");
        expect(headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
        expect(headers.get("x-powered-by")).toBeNull();
    });
});
