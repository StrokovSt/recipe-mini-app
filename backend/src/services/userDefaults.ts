import { type Language, toLanguage } from "@recipe/common";

import { BASE_CATEGORY_KEYS, BASE_CATEGORY_NAMES, BASE_TAG_KEYS, BASE_TAG_NAMES, FALLBACK_CATEGORY_KEY } from "../config/defaults";
import { retryOnConflict } from "../lib/dbError";
import prisma from "../lib/prisma";
import { getRecipeLanguage } from "./user";

// Базовые категории и теги получает только новый человек, на языке его рецептов. «Разное» удалить нельзя, поэтому нет
// ни одной категории — значит, он здесь впервые. Теги создаются вместе с категориями: если человек потом удалит их все, они не вернутся
export async function ensureDefaults(userId: string, acceptLanguage?: string) {
    const count = await prisma.category.count({ where: { userId } });
    if (count > 0) return;

    const language = toLanguage(await getRecipeLanguage(userId, acceptLanguage));

    // Два первых запроса одновременно не должны падать на уникальности имени
    await prisma.$transaction([
        prisma.category.createMany({
            data: BASE_CATEGORY_KEYS.map((key) => ({
                userId, name: BASE_CATEGORY_NAMES[language][key], iconName: key, baseKey: key, isDefault: key === FALLBACK_CATEGORY_KEY,
            })),
            skipDuplicates: true,
        }),
        prisma.tag.createMany({
            data: BASE_TAG_KEYS.map((key) => ({ userId, name: BASE_TAG_NAMES[language][key], baseKey: key })),
            skipDuplicates: true,
        }),
        prisma.user.update({ where: { id: userId }, data: { baseLanguage: language } }),
    ]);
}

// Резервная категория «Разное». Ищем по флагу, а не по имени: её можно переименовать
export async function getFallbackCategory(userId: string, acceptLanguage?: string) {
    const find = () => prisma.category.findFirst({ where: { userId, isDefault: true } });

    const existing = await find();
    if (existing) return existing;

    await ensureDefaults(userId, acceptLanguage);
    const created = await find();
    if (created) return created;

    // У старых пользователей «Разного» могло не быть. upsert — на случай своей категории с таким именем
    const name = BASE_CATEGORY_NAMES[toLanguage(await getRecipeLanguage(userId, acceptLanguage))][FALLBACK_CATEGORY_KEY];
    return prisma.category.upsert({
        where: { userId_name: { userId, name } },
        update: { isDefault: true },
        create: { userId, name, iconName: FALLBACK_CATEGORY_KEY, baseKey: FALLBACK_CATEGORY_KEY, isDefault: true },
    });
}

// Язык рецептов сменили: базовые категории и теги называются на нём. Созданные и переименованные человеком (без baseKey)
// не трогаем, а если нужное имя уже занято, базовая остаётся со старым
export async function renameDefaults(userId: string, language: Language) {
    const categoryNames = BASE_CATEGORY_NAMES[language];
    const tagNames = BASE_TAG_NAMES[language];

    // Одним запросом на таблицу: база далеко, по запросу на строку ждали бы секунды
    await retryOnConflict(() => prisma.$transaction([
        prisma.$executeRaw`
            UPDATE "Category" AS item SET "name" = base.name
            FROM unnest(${Object.keys(categoryNames)}::text[], ${Object.values(categoryNames)}::text[]) AS base(key, name)
            WHERE item."userId" = ${userId} AND item."baseKey" = base.key AND item."name" <> base.name
                AND NOT EXISTS (SELECT 1 FROM "Category" AS other
                    WHERE other."userId" = ${userId} AND other.id <> item.id AND lower(other."name") = lower(base.name))`,
        prisma.$executeRaw`
            UPDATE "Tag" AS item SET "name" = base.name
            FROM unnest(${Object.keys(tagNames)}::text[], ${Object.values(tagNames)}::text[]) AS base(key, name)
            WHERE item."userId" = ${userId} AND item."baseKey" = base.key AND item."name" <> base.name
                AND NOT EXISTS (SELECT 1 FROM "Tag" AS other
                    WHERE other."userId" = ${userId} AND other.id <> item.id AND lower(other."name") = lower(base.name))`,
        prisma.user.update({ where: { id: userId }, data: { baseLanguage: language } }),
    ]));
}
