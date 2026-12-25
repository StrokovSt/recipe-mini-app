import { describe, expect, it } from "vitest";

import { LANGUAGES } from "@recipe/common";

import { BASE_CATEGORY_NAMES, BASE_TAG_NAMES } from "../config/defaults";
import prisma from "../lib/prisma";
import { getRecipeLanguage } from "../services/user";
import { newUser, request, type TestUser } from "../test/client";

interface Section {
    id: string;
    name: string;
    iconName?: string;
}

const list = async (user: TestUser, kind: "categories" | "tags"): Promise<Section[]> => (await user.get(`/api/${kind}`)).body;
const names = async (user: TestUser, kind: "categories" | "tags") => (await list(user, kind)).map(({ name }) => name).sort();
const values = (table: object) => Object.values(table).sort();
const idOf = async (user: TestUser): Promise<string> => (await user.get("/api/me")).body.id;

const newUserIn = async (language: string) => {
    const user = newUser();
    await user.patch("/api/me", { language });
    return user;
};

describe("Названия базовых разделов и тегов", () => {
    // Иначе при смене языка базовый раздел упрётся в другой базовый и останется со старым названием
    it.each([["разделы", BASE_CATEGORY_NAMES], ["теги", BASE_TAG_NAMES]])("%s: одно название — один ключ на всех языках", (_, table) => {
        const keys = new Map<string, string>();
        for (const { code } of LANGUAGES) {
            const lowered = Object.values(table[code]).map((name) => name.toLowerCase());
            expect(new Set(lowered).size, code).toBe(lowered.length);
            for (const [key, name] of Object.entries(table[code])) {
                expect(keys.get(name.toLowerCase()) ?? key, `${code}: ${name}`).toBe(key);
                keys.set(name.toLowerCase(), key);
            }
        }
    });
});

describe("Язык рецептов", () => {
    it("новый человек получает разделы и теги на языке приложения", async () => {
        const user = newUser();
        const headers = { "x-bot-secret": "test-bot-secret", "x-user-id": user.telegramId, "accept-language": "de" };
        await request("GET", "/api/categories", headers);

        expect(await names(user, "categories")).toEqual(values(BASE_CATEGORY_NAMES.de));
        expect(await names(user, "tags")).toEqual(values(BASE_TAG_NAMES.de));
        // Профиль без выбранного языка ничего не переименовывает
        await user.get("/api/me");
        expect(await names(user, "tags")).toEqual(values(BASE_TAG_NAMES.de));
    });

    it("по умолчанию как в интерфейсе, выбранный отдельно важнее", async () => {
        const user = await newUserIn("ru");
        const id = await idOf(user);
        expect((await user.get("/api/me")).body.recipeLanguage).toBeNull();
        expect(await getRecipeLanguage(id)).toBe("ru");
        await user.get("/api/categories");

        expect((await user.patch("/api/me", { recipeLanguage: "en" })).body).toMatchObject({ language: "ru", recipeLanguage: "en" });
        expect(await getRecipeLanguage(id)).toBe("en");
        expect(await names(user, "categories")).toEqual(values(BASE_CATEGORY_NAMES.en));
        expect(await names(user, "tags")).toEqual(values(BASE_TAG_NAMES.en));

        // Язык интерфейса больше не влияет, пока не вернут «Как в интерфейсе»
        await user.patch("/api/me", { language: "fr" });
        expect(await names(user, "categories")).toEqual(values(BASE_CATEGORY_NAMES.en));
        await user.patch("/api/me", { recipeLanguage: null });
        expect(await names(user, "categories")).toEqual(values(BASE_CATEGORY_NAMES.fr));

        expect((await user.patch("/api/me", { recipeLanguage: "xx" })).status).toBe(400);
    });

    it("созданное и переименованное человеком не меняется, смена одной иконки не мешает", async () => {
        const user = await newUserIn("ru");
        const categories = await list(user, "categories");
        const tags = await list(user, "tags");
        const find = (items: Section[], name: string) => items.find((item) => item.name === name)!.id;

        await user.patch(`/api/categories/${find(categories, "Супы")}`, { name: "Супчики" });
        await user.patch(`/api/categories/${find(categories, "Рыба")}`, { name: "Рыба", iconName: "Meat" });
        await user.patch(`/api/tags/${find(tags, "быстро")}`, { name: "за 15 минут" });
        await user.post("/api/categories", { name: "Бабушкино", iconName: "Misc" });
        await user.post("/api/tags", { name: "дача" });
        await user.patch("/api/me", { recipeLanguage: "en" });

        const { Soups: _soups, ...restCategories } = BASE_CATEGORY_NAMES.en;
        const { quick: _quick, ...restTags } = BASE_TAG_NAMES.en;
        expect(await names(user, "categories")).toEqual([...values(restCategories), "Супчики", "Бабушкино"].sort());
        expect(await names(user, "tags")).toEqual([...values(restTags), "за 15 минут", "дача"].sort());
        expect((await list(user, "categories")).find(({ name }) => name === "Fish")?.iconName).toBe("Meat");
    });

    it("название занято своим разделом: базовый остаётся со старым, ничего не сливается", async () => {
        const user = await newUserIn("ru");
        await user.get("/api/categories");
        await user.post("/api/categories", { name: "soups", iconName: "Misc" });
        await user.patch("/api/me", { recipeLanguage: "en" });

        const result = await names(user, "categories");
        expect(result).toContain("soups");
        expect(result).toContain("Супы");
        expect(result).toContain("Salads");
        expect(result).toHaveLength(18);
    });

    it("язык выбрали до обновления: названия догоняют его при открытии профиля", async () => {
        const user = await newUserIn("ru");
        await user.get("/api/categories");
        const id = await idOf(user);
        await prisma.user.update({ where: { id }, data: { language: "it", baseLanguage: null } });
        await user.get("/api/me");
        expect(await names(user, "categories")).toEqual(values(BASE_CATEGORY_NAMES.it));
    });
});
