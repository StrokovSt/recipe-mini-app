import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { waitForDb, withTimeouts } from "./prisma";

const asleep = () => new Prisma.PrismaClientInitializationError("Can't reach database server", "6");

describe("база просыпается", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("не достучались: пробует ещё раз и отдаёт ответ", async () => {
        const action = vi.fn().mockRejectedValueOnce(asleep()).mockResolvedValue("готово");
        const result = waitForDb(action);
        await vi.runAllTimersAsync();
        expect(await result).toBe("готово");
        expect(action).toHaveBeenCalledTimes(2);
    });

    it("так и не проснулась: сдаётся", async () => {
        const action = vi.fn().mockRejectedValue(asleep());
        const result = expect(waitForDb(action)).rejects.toThrow("Can't reach");
        await vi.runAllTimersAsync();
        await result;
        expect(action).toHaveBeenCalledTimes(3);
    });

    it("запрос дошёл до базы: не повторяет", async () => {
        const action = vi.fn().mockRejectedValue(new Prisma.PrismaClientKnownRequestError("closed", { code: "P1017", clientVersion: "6" }));
        await expect(waitForDb(action)).rejects.toThrow("closed");
        expect(action).toHaveBeenCalledTimes(1);
    });

    it("ждёт соединения дольше, но заданное в адресе не меняет", () => {
        expect(withTimeouts("postgresql://u:p%40@db/x?sslmode=require&connect_timeout=30"))
            .toBe("postgresql://u:p%40@db/x?sslmode=require&connect_timeout=30&pool_timeout=20");
    });
});
