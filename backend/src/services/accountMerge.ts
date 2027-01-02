import { Prisma } from "@prisma/client";

import { type AccountMergeOffer, toLanguage } from "@recipe/common";

import prisma from "../lib/prisma";
import { isSameSection } from "../utils/section";
import { findMergeOffer, toMergeIdentifier } from "./mergeOffer";
import { hasPlus, refreshPlan } from "./subscription";
import { forgetMergedUser, getUser } from "./user";
import { getFallbackCategory, renameDefaults } from "./userDefaults";

// Рецептов бывает много, а база далеко: пяти секунд по умолчанию может не хватить
const TRANSACTION_TIMEOUT_MS = 30_000;

// Что перенесётся, если человек согласится
export async function getMergeOffer(userId: string): Promise<AccountMergeOffer | null> {
    const fromId = await findMergeOffer(userId);
    if (!fromId) return null;

    const [recipes, drafts] = await Promise.all([
        prisma.recipe.count({ where: { userId: fromId } }),
        prisma.draft.count({ where: { userId: fromId } }),
    ]);
    return { recipes, drafts };
}

// Переносит всё из аккаунта Telegram в текущий и удаляет старый. Либо переносится всё, либо ничего.
// false — предложения нет: устарело или его уже приняли
export async function mergeTelegramAccount(userId: string): Promise<boolean> {
    const fromId = await findMergeOffer(userId);
    if (!fromId) return false;

    // У нового аккаунта ещё может не быть «Разного», а рецептам оттуда нужно куда-то попасть
    const fallback = await getFallbackCategory(userId);

    const merged = await prisma.$transaction(async (tx) => {
        // Предложение забирает один запрос: два нажатия подряд не начнут перенос дважды
        const { count } = await tx.verification.deleteMany({ where: { value: fromId, identifier: toMergeIdentifier(userId) } });
        const from = await tx.user.findUnique({ where: { id: fromId } });
        if (count === 0 || !from) return false;

        // Старый id раздела или тега → новый. Ссылки на них лежат ещё и внутри черновиков и распознанных рецептов
        const replacedIds = new Map<string, string>();

        const [fromCategories, categories] = await Promise.all([fromId, userId].map((id) => tx.category.findMany({ where: { userId: id } })));
        for (const category of fromCategories) {
            const same = category.isDefault ? fallback : categories.find((own) => isSameSection(own, category));
            if (!same) {
                await tx.category.update({ where: { id: category.id }, data: { userId } });
                continue;
            }
            replacedIds.set(category.id, same.id);
            await tx.recipe.updateMany({ where: { categoryId: category.id }, data: { categoryId: same.id } });
        }

        const [fromTags, tags] = await Promise.all([fromId, userId].map((id) => tx.tag.findMany({ where: { userId: id } })));
        for (const tag of fromTags) {
            const same = tags.find((own) => isSameSection(own, tag));
            if (!same) {
                await tx.tag.update({ where: { id: tag.id }, data: { userId } });
                continue;
            }
            replacedIds.set(tag.id, same.id);
            const links = await tx.recipeTag.findMany({ where: { tagId: tag.id }, select: { recipeId: true } });
            await tx.recipeTag.createMany({ data: links.map(({ recipeId }) => ({ recipeId, tagId: same.id })), skipDuplicates: true });
        }

        const replaceIds = (data: Prisma.JsonValue) => {
            let text = JSON.stringify(data);
            replacedIds.forEach((newId, oldId) => (text = text.split(oldId).join(newId)));
            return JSON.parse(text) as Prisma.InputJsonValue;
        };

        for (const { id, data, updatedAt } of await tx.draft.findMany({ where: { userId: fromId } })) {
            // updatedAt прежний: в списке черновики стоят по времени правки
            await tx.draft.update({ where: { id }, data: { userId, data: replaceIds(data), updatedAt } });
        }
        for (const { id, result } of await tx.recipeImport.findMany({ where: { userId: fromId }, select: { id: true, result: true } })) {
            await tx.recipeImport.update({ where: { id }, data: { userId, ...(result !== null && { result: replaceIds(result) }) } });
        }

        await tx.recipe.updateMany({ where: { userId: fromId }, data: { userId } });
        await tx.account.updateMany({ where: { userId: fromId }, data: { userId } });

        // Оплаченный тариф не теряется, запрет на ИИ не снимается
        const { planExpiry } = from;
        const to = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        // Плюс есть у обоих: остаётся тот, что дольше
        const isLonger = hasPlus(from) && (!hasPlus(to) || !planExpiry || (to.planExpiry !== null && planExpiry > to.planExpiry));
        await tx.user.update({
            where: { id: userId },
            data: { ...(isLonger && { plan: from.plan, planExpiry }), ...(!from.aiEnabled && { aiEnabled: false }) },
        });

        await tx.subscription.updateMany({ where: { userId: fromId }, data: { userId } });
        await refreshPlan(tx, userId);

        await tx.category.deleteMany({ where: { userId: fromId } });
        await tx.tag.deleteMany({ where: { userId: fromId } });
        await tx.user.delete({ where: { id: fromId } });
        return true;
    }, { timeout: TRANSACTION_TIMEOUT_MS });

    if (!merged) return false;
    forgetMergedUser(fromId, userId);

    // Базовые разделы и теги старого аккаунта могли быть на другом языке
    const { recipeLanguage, language, baseLanguage } = await getUser(userId);
    await renameDefaults(userId, toLanguage(recipeLanguage ?? language ?? baseLanguage ?? "ru"));
    return true;
}
