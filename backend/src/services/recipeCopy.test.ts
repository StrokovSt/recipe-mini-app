import { beforeEach, describe, expect, it, vi } from "vitest";

import { createPage, editPage } from "../api/telegraph";
import prisma from "../lib/prisma";
import { newUser, type TestUser } from "../test/client";
import { getSourceKey } from "../utils/sourceKey";

vi.mock("../api/telegraph", () => ({ createPage: vi.fn(), editPage: vi.fn() }));

const SITE = "https://kokoro.test";
let pages = 0;

beforeEach(() => {
    vi.stubEnv("FRONTEND_URL", SITE);
    vi.stubEnv("TELEGRAPH_TOKEN", "test");
    vi.mocked(createPage).mockReset().mockImplementation(async () => ({ url: `https://telegra.ph/Borshch-${++pages}` }) as never);
    vi.mocked(editPage).mockReset().mockImplementation(async (_token, path) => ({ url: `https://telegra.ph/${path}` }) as never);
    return () => {
        vi.unstubAllEnvs();
    };
});

const shareRecipe = async (owner: TestUser, extra: object = {}) => {
    const categories = (await owner.get("/api/categories")).body as { id: string; isDefault: boolean }[];
    const { body } = await owner.post("/api/recipes", {
        title: "Борщ", description: "Наваристый", categoryId: categories.find(({ isDefault }) => !isDefault)!.id,
        prepTime: 10, cookTime: 60, servings: 4, calories: 320, protein: 18, fat: 14, carbs: 28,
        ingredients: [{ title: "Основа", items: [{ name: "Свёкла", amount: 2, unit: "pcs", approx: true }] }],
        steps: [{ text: "Сварить", images: ["https://img.test/step.jpg"] }],
        source: "other", sourceUrl: "https://food.test/borsch", tags: [],
        media: [{ url: "https://img.test/cover.jpg", type: "image" }],
        ...extra,
    });
    const { telegraphUrl } = (await owner.post(`/api/recipes/${body.id}/share`)).body;
    return { recipe: body, telegraphUrl };
};

const lastPage = () => JSON.stringify(vi.mocked(editPage).mock.lastCall);

describe("«Сохранить себе» со страницы Telegraph", () => {
    it("ссылка ведёт на саму страницу, даже когда у рецепта есть источник", async () => {
        const { telegraphUrl } = await shareRecipe(newUser());
        expect(lastPage()).toContain(`${SITE}/add/import?url=${encodeURIComponent(telegraphUrl)}`);
        expect(lastPage()).toContain("https://food.test/borsch");
    });

    it("получатель сразу получает черновик со всем рецептом, раздел — свой с тем же названием", async () => {
        const { recipe, telegraphUrl } = await shareRecipe(newUser());
        const reader = newUser();
        const { status, body } = await reader.post("/api/drafts/copy", { url: telegraphUrl });
        expect(status).toBe(200);

        const draft = (await reader.get(`/api/drafts/${body.draftId}`)).body;
        expect(draft.data.sourceUrl).toBe("https://food.test/borsch");
        expect(draft.data.values).toMatchObject({
            title: "Борщ", description: "Наваристый", prepTime: 10, cookTime: 60, servings: 4, calories: 320,
            ingredients: recipe.ingredients, steps: recipe.steps, cover: "https://img.test/cover.jpg",
        });

        const categories = (await reader.get("/api/categories")).body as { id: string; name: string }[];
        expect(categories.find(({ id }) => id === draft.data.values.categoryId)?.name).toBe(recipe.category.name);
        expect(await prisma.recipeImport.count({ where: { userId: draft.userId } })).toBe(0);
    });

    it("базовый раздел узнаётся на другом языке", async () => {
        const { recipe, telegraphUrl } = await shareRecipe(newUser());
        const reader = newUser();
        await reader.patch("/api/me", { recipeLanguage: "de" });
        const { body } = await reader.post("/api/drafts/copy", { url: telegraphUrl });

        const { categoryId } = (await reader.get(`/api/drafts/${body.draftId}`)).body.data.values;
        const { baseKey, name } = await prisma.category.findUniqueOrThrow({ where: { id: categoryId } });
        expect(baseKey).toBe(recipe.category.iconName);
        expect(name).not.toBe(recipe.category.name);
    });

    it("второе нажатие открывает ту же копию с правками, а после сохранения — рецепт", async () => {
        const { telegraphUrl } = await shareRecipe(newUser());
        const reader = newUser();
        const copy = async () => (await reader.post("/api/drafts/copy", { url: telegraphUrl })).body;

        const [first, second] = await Promise.all([copy(), copy()]);
        expect(second).toEqual(first);

        await reader.patch(`/api/drafts/${first.draftId}`, { title: "Мой борщ" });
        expect(await copy()).toEqual({ draftId: first.draftId, title: "Мой борщ" });
        expect((await reader.get(`/api/drafts/${first.draftId}`)).body.title).toBe("Мой борщ");
        expect((await reader.get("/api/drafts")).body).toHaveLength(1);

        await reader.post("/api/recipes", { title: "Мой борщ", draftId: first.draftId, ingredients: [], steps: [] });
        expect(await copy()).toEqual({ recipeId: first.draftId, title: "Мой борщ" });
        expect((await reader.get("/api/recipes")).body).toHaveLength(1);
        expect((await reader.get("/api/drafts")).body).toHaveLength(0);
    });

    // Аккаунты объединили: рецепт или черновик переехал к другому userId, а id копии остался прежним
    it("копия находится и после объединения аккаунтов", async () => {
        const { telegraphUrl } = await shareRecipe(newUser());
        const [old, reader] = [newUser(), newUser()];
        const userId = (await reader.get("/api/me")).body.id as string;
        const { draftId } = (await old.post("/api/drafts/copy", { url: telegraphUrl })).body;

        await prisma.draft.update({ where: { id: draftId }, data: { userId } });
        expect((await reader.post("/api/drafts/copy", { url: telegraphUrl })).body).toEqual({ draftId, title: "Борщ" });

        const { id } = (await reader.post("/api/recipes", { title: "Борщ", draftId, ingredients: [], steps: [] })).body;
        expect(id).toBe(draftId);
        expect((await reader.post("/api/drafts/copy", { url: telegraphUrl })).body).toEqual({ recipeId: draftId, title: "Борщ" });
    });

    it("рецепт уже распознали по источнику этой страницы: открывается он. Общий источник у разных рецептов не мешает", async () => {
        const { telegraphUrl } = await shareRecipe(newUser());
        const other = await shareRecipe(newUser(), { title: "Солянка" });
        const reader = newUser();
        const { id } = (await reader.post("/api/recipes", { title: "Борщ", ingredients: [], steps: [], sourceUrl: "https://www.food.test/borsch/?utm_source=tg" })).body;

        expect((await reader.post("/api/drafts/copy", { url: telegraphUrl })).body).toEqual({ recipeId: id, title: "Борщ" });
        expect((await reader.post("/api/drafts/copy", { url: other.telegraphUrl })).body).toMatchObject({ draftId: expect.any(String) });
    });

    it("автору открывается его рецепт, а незнакомая страница не находится", async () => {
        const owner = newUser();
        const { recipe, telegraphUrl } = await shareRecipe(owner);
        expect((await owner.post("/api/drafts/copy", { url: telegraphUrl })).body).toEqual({ recipeId: recipe.id, title: "Борщ" });
        expect((await owner.post("/api/drafts/copy", { url: "https://telegra.ph/Other-1" })).status).toBe(404);
        expect((await owner.post("/api/drafts/copy", {})).status).toBe(404);
    });

    it("обычная ссылка открывает рецепт, сохранённый по ней, но только свой", async () => {
        const [owner, stranger] = [newUser(), newUser()];
        const open = (user: TestUser, url: string) => user.post("/api/drafts/copy", { url });
        const { id } = (await owner.post("/api/recipes", { title: "Суп", ingredients: [], steps: [], sourceUrl: "https://food.test/soup" })).body;

        expect((await open(owner, "https://food.test/soup?utm_medium=share#comments")).body).toEqual({ recipeId: id, title: "Суп" });
        expect((await open(owner, "https://food.test/salad")).status).toBe(404);
        expect((await open(stranger, "https://food.test/soup")).status).toBe(404);

        await owner.delete(`/api/recipes/${id}`);
        expect((await open(owner, "https://food.test/soup")).status).toBe(404);
    });

    it("одна страница по разным адресам", () => {
        expect(getSourceKey("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe(getSourceKey("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10"));
        expect(getSourceKey("http://m.food.test/a/?b=2&a=1")).toBe(getSourceKey("https://food.test/a?a=1&b=2"));
        expect(getSourceKey("https://food.test/?p=1")).not.toBe(getSourceKey("https://food.test/?p=2"));
        expect(getSourceKey("не ссылка")).toBeNull();
    });

    it("страница из прежней версии обновляется, когда ею делятся снова", async () => {
        const owner = newUser();
        const { recipe } = await shareRecipe(owner);
        const old = "https://telegra.ph/Old-1";
        await prisma.recipe.update({ where: { id: recipe.id }, data: { telegraphUrl: old } });
        vi.mocked(editPage).mockClear();

        expect((await owner.post(`/api/recipes/${recipe.id}/share`)).body.telegraphUrl).toBe(old);
        await vi.waitFor(() => expect(editPage).toHaveBeenCalledTimes(1));
        expect(lastPage()).toContain(encodeURIComponent(old));

        await owner.post(`/api/recipes/${recipe.id}/share`);
        expect(editPage).toHaveBeenCalledTimes(1);
    });
});
