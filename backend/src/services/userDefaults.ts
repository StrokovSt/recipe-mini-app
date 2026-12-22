import { DEFAULT_CATEGORIES, DEFAULT_TAGS, FALLBACK_CATEGORY } from "../config/defaults";
import prisma from "../lib/prisma";

// Стандартные категории и теги получает только новый человек. «Разное» удалить нельзя, поэтому нет ни одной категории —
// значит, он здесь впервые. Теги создаются вместе с категориями: если человек потом удалит их все, они не вернутся
export async function ensureDefaults(userId: string) {
    const count = await prisma.category.count({ where: { userId } });
    if (count > 0) return;

    // Два первых запроса одновременно не должны падать на уникальности имени
    await prisma.$transaction([
        prisma.category.createMany({
            data: [
                ...DEFAULT_CATEGORIES.map((category) => ({ userId, ...category })),
                { userId, ...FALLBACK_CATEGORY, isDefault: true },
            ],
            skipDuplicates: true,
        }),
        prisma.tag.createMany({ data: DEFAULT_TAGS.map((name) => ({ userId, name })), skipDuplicates: true }),
    ]);
}

// Резервная категория «Разное». Ищем по флагу, а не по имени: её можно переименовать
export async function getFallbackCategory(userId: string) {
    const find = () => prisma.category.findFirst({ where: { userId, isDefault: true } });

    const existing = await find();
    if (existing) return existing;

    await ensureDefaults(userId);
    const created = await find();
    if (created) return created;

    // У старых пользователей «Разного» могло не быть. upsert — на случай своей категории с таким именем
    return prisma.category.upsert({
        where: { userId_name: { userId, name: FALLBACK_CATEGORY.name } },
        update: { isDefault: true },
        create: { userId, ...FALLBACK_CATEGORY, isDefault: true },
    });
}
