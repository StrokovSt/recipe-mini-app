import { describe, expect, it } from "vitest";

import { newUser, type TestUser } from "../test/client";
import { gemini, SOUP } from "../test/gemini";

const PIE = {
    ...SOUP,
    title: "Шарлотка",
    category: "Вегетарианское",
    tags: ["веганское", "без сахара", "без выпечки", "просто"],
    servings: 8,
    ingredients: [{ title: null, items: [{ name: "мука", amount: 200, unit: "g" }, { name: "яйца", amount: 4, unit: "pcs" }, { name: "сахар", amount: 200, unit: "g" }] }],
    contains: [] as string[],
    oven: true,
    nutritionPer: "estimate",
    calories: 999,
};
const WEIGHTS = { items: [
    { index: 1, food: "flour", grams: 200, edible: 1 }, { index: 2, food: "egg", grams: 200, edible: 1 }, { index: 3, food: "sugar", grams: 200, edible: 1 },
] };

const isWeights = (body: string) => body.includes("identify the product and its weight");
const reply = (recipe: object, weights: object = WEIGHTS) => gemini.reply(({ body }) => (isWeights(body) ? weights : recipe));

const recognize = async (user: TestUser, input: object = { text: "Шарлотка: мука 200 г, яйца 4 шт, сахар 200 г. Смешать и печь 40 минут." }) => {
    const { id } = (await user.post("/api/imports", input)).body;
    const { result } = (await user.get(`/api/imports/${id}?wait=20`)).body;
    const [categories, tags] = await Promise.all(["categories", "tags"].map(async (kind) => (await user.get(`/api/${kind}`)).body as { id: string; name: string }[]));
    return {
        ...result,
        category: categories.find(({ id }) => id === result.categoryId)?.name,
        tags: result.tags.map((tag: string) => tags.find(({ id }) => id === tag)?.name),
    };
};

describe("проверка ответа ИИ", () => {
    it("теги, которые противоречат составу, снимаются, даже если ИИ не заметил яйца", async () => {
        reply(PIE);
        const recipe = await recognize(newUser());
        expect(recipe.tags).toEqual(["просто"]);
        // Яйца в вегетарианском можно
        expect(recipe.category).toBe("Вегетарианское");
        // Служебные поля наружу не уходят
        expect(recipe).not.toHaveProperty("contains");
    });

    it("взвесили не всё: теги сверяются с тем, что ИИ узнал", async () => {
        reply(PIE, { items: [WEIGHTS.items[1]] });
        expect(await recognize(newUser())).toMatchObject({ tags: expect.not.arrayContaining(["веганское"]), calories: 999 });
    });

    it("мясо в «Вегетарианском» — рецепт уходит в «Разное»", async () => {
        reply({ ...PIE, contains: ["meat"] });
        expect((await recognize(newUser())).category).toBe("Разное");
    });

    it("веганское без нарушений остаётся", async () => {
        reply({ ...PIE, tags: ["веганское"] }, { items: [
            { index: 1, food: "flour", grams: 200, edible: 1 }, { index: 2, food: "tofu", grams: 200, edible: 1 }, { index: 3, food: "sugar", grams: 200, edible: 1 },
        ] });
        expect((await recognize(newUser())).tags).toEqual(["веганское"]);
    });

    it.each([[20, 1], [21, 0]])("«быстро» — не дольше получаса: готовить %i мин", async (cookTime, count) => {
        reply({ ...PIE, tags: ["быстро"], prepTime: 10, cookTime });
        expect((await recognize(newUser())).tags).toHaveLength(count);
    });

    it("тег, который человек переименовал, не трогаем", async () => {
        reply({ ...PIE, tags: ["веганское-преганское"] });
        const user = newUser();
        const tags = (await user.get("/api/tags")).body as { id: string; name: string }[];
        await user.patch(`/api/tags/${tags.find(({ name }) => name === "веганское")!.id}`, { name: "веганское-преганское" });
        expect((await recognize(user)).tags).toEqual(["веганское-преганское"]);
    });
});

describe("КБЖУ на порцию", () => {
    it("считает сервер, а не ИИ", async () => {
        reply(PIE);
        // (364 × 2 + 143 × 2 + 387 × 2) / 8
        expect((await recognize(newUser())).calories).toBe(224);
    });

    it("взвесить не вышло: остаётся оценка ИИ", async () => {
        reply(PIE, {});
        expect((await recognize(newUser())).calories).toBe(999);
    });

    it("про один ингредиент ИИ не ответил: спрашиваем о нём ещё раз", async () => {
        gemini.reply(({ body }) => {
            if (!isWeights(body)) return PIE;
            return { items: body.includes("these ingredient numbers: 2") ? [WEIGHTS.items[1]] : [WEIGHTS.items[0], WEIGHTS.items[2]] };
        });
        expect((await recognize(newUser())).calories).toBe(224);
        expect(gemini.requests).toHaveLength(3);
    });

    it.each([["serving", 300, 300], ["dish", 1600, 200], ["100g", 200, 150]])("указано в источнике (%s)", async (nutritionPer, calories, expected) => {
        reply({ ...PIE, nutritionPer, calories });
        expect((await recognize(newUser())).calories).toBe(expected);
    });

    it("указано на 100 г, а веса блюда нет: за порцию не выдаём", async () => {
        reply({ ...PIE, nutritionPer: "100g" }, {});
        expect((await recognize(newUser())).calories).toBeNull();
    });
});

describe("фото", () => {
    const photo = { base64: Buffer.from("фото").toString("base64"), mimeType: "image/jpeg" };
    const models = () => gemini.requests.filter(({ body }) => !isWeights(body)).map(({ model }) => model);

    it("полный рецепт читает быстрая модель", async () => {
        reply(PIE);
        await recognize(newUser(), photo);
        expect(models()).toEqual(["test-lite"]);
    });

    it("быстрая не нашла шаги: пробуем сильную", async () => {
        gemini.reply(({ model, body }) => (isWeights(body) ? WEIGHTS : model === "test-lite" ? { ...PIE, steps: [] } : PIE));
        expect((await recognize(newUser(), photo)).steps).toHaveLength(2);
        expect(models()).toEqual(["test-lite", "test-strong"]);
    });

    it("рецепта на фото нет: понятная ошибка", async () => {
        gemini.reply(() => ({ title: "", ingredients: [], steps: [] }));
        const user = newUser();
        const { id } = (await user.post("/api/imports", photo)).body;
        expect((await user.get(`/api/imports/${id}?wait=20`)).body.errorCode).toBe("PARSE_FAILED");
    });
});
