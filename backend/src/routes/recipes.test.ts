import { describe, expect, it } from "vitest";

import prisma from "../lib/prisma";
import { newUser } from "../test/client";

const recipe = (extra: object = {}) => ({
    title: "Борщ",
    ingredients: [{ title: null, items: [{ name: "Свёкла", amount: 2, unit: "pcs" }] }],
    steps: [{ text: "Сварить", images: [] }],
    ...extra,
});

describe("рецепты", () => {
    it("сохраняет рецепт, без категории кладёт в «Разное»", async () => {
        const user = newUser();
        const { status, body } = await user.post("/api/recipes", recipe());

        expect(status).toBe(201);
        expect(body.category.isDefault).toBe(true);
        expect((await user.get(`/api/recipes/${body.id}`)).body.title).toBe("Борщ");
    });

    it("не принимает рецепт без названия", async () => {
        expect((await newUser().post("/api/recipes", recipe({ title: "  " }))).status).toBe(400);
    });

    it("повтор сохранения того же черновика не создаёт копию и удаляет черновик", async () => {
        const user = newUser();
        const draft = (await user.post("/api/drafts", { title: "Борщ", origin: "manual", data: {} })).body;

        await user.post("/api/recipes", recipe({ draftId: draft.id }));
        const repeated = await user.post("/api/recipes", recipe({ draftId: draft.id, title: "Борщ 2" }));

        expect(repeated.status).toBe(201);
        expect((await user.get("/api/recipes")).body.map((item: { title: string }) => item.title)).toEqual(["Борщ 2"]);
        expect((await user.get("/api/drafts")).body).toEqual([]);
    });

    it("чужой рецепт не виден, не меняется и не удаляется", async () => {
        const owner = newUser();
        const stranger = newUser();
        const { id } = (await owner.post("/api/recipes", recipe())).body;

        expect((await stranger.get(`/api/recipes/${id}`)).status).toBe(404);
        expect((await stranger.patch(`/api/recipes/${id}`, { title: "Взлом" })).status).toBe(404);
        await stranger.delete(`/api/recipes/${id}`);
        expect((await owner.get(`/api/recipes/${id}`)).body.title).toBe("Борщ");
    });

    it("правка одного поля не стирает остальные", async () => {
        const user = newUser();
        const { id } = (await user.post("/api/recipes", recipe())).body;
        const { body } = await user.patch(`/api/recipes/${id}`, { title: "Щи" });

        expect(body.title).toBe("Щи");
        expect(body.steps).toHaveLength(1);
        expect(body.ingredients[0].items[0].name).toBe("Свёкла");
    });

    it("ищет по ингредиентам без учёта регистра", async () => {
        const user = newUser();
        await user.post("/api/recipes", recipe());

        expect((await user.get(`/api/recipes?search=${encodeURIComponent("свёкла")}`)).body).toHaveLength(1);
        expect((await user.get(`/api/recipes?search=${encodeURIComponent("манго")}`)).body).toHaveLength(0);
    });

    it("на бесплатном тарифе останавливает на 50 рецептах", async () => {
        const user = newUser();
        const first = (await user.post("/api/recipes", recipe())).body;
        await prisma.recipe.createMany({
            data: Array.from({ length: 49 }, () => ({ userId: first.userId, title: "x", categoryId: first.categoryId, ingredients: [], steps: [], sourceUrl: "" })),
        });

        const { status, body } = await user.post("/api/recipes", recipe());
        expect(status).toBe(403);
        expect(body.code).toBe("LIMIT_REACHED");
    });
});

describe("аккаунт", () => {
    it("удаление стирает все данные человека и не трогает чужие", async () => {
        const user = newUser();
        const other = newUser();
        const { userId } = (await user.post("/api/recipes", recipe())).body;
        await other.post("/api/recipes", recipe());

        expect((await user.delete("/api/me")).status).toBe(204);
        expect(await prisma.recipe.count({ where: { userId } })).toBe(0);
        expect(await prisma.category.count({ where: { userId } })).toBe(0);
        expect((await other.get("/api/recipes")).body).toHaveLength(1);
    });
});
