import { expect, it } from "vitest";

import prisma from "../lib/prisma";
import { cleanUpImports } from "./imports";

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

it("уборка импортов: текст забранных стирается через неделю, записи — через 90 дней", async () => {
    const create = (data: object) =>
        prisma.recipeImport.create({ data: { userId: "cleanup", kind: "url", language: "ru", status: "done", result: { title: "Суп" }, ...data } });

    const recent = await create({ claimedAt: daysAgo(6), createdAt: daysAgo(6) });
    const week = await create({ claimedAt: daysAgo(8), createdAt: daysAgo(8), usage: [{ step: "text" }] });
    const waiting = await create({ createdAt: daysAgo(100) });
    const old = await create({ claimedAt: daysAgo(91), createdAt: daysAgo(91) });
    const failed = await create({ createdAt: daysAgo(91), status: "failed", errorCode: "PARSE_FAILED", result: undefined });

    await cleanUpImports();
    const left = new Map((await prisma.recipeImport.findMany({ where: { userId: "cleanup" } })).map((item) => [item.id, item]));

    expect(left.get(recent.id)?.result).toEqual({ title: "Суп" });
    expect(left.get(week.id)).toMatchObject({ result: null, usage: [{ step: "text" }] });
    expect(left.get(waiting.id)?.result).toEqual({ title: "Суп" });
    expect(left.has(old.id)).toBe(false);
    expect(left.has(failed.id)).toBe(false);
});
