import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";

import { type AuthProvider, isLanguage, type Theme, toLanguage, type User } from "@recipe/common";

import prisma from "../lib/prisma";
import { getMergeOffer, mergeTelegramAccount } from "../services/accountMerge";
import { getMonthlyImports, getSubscription, hasPlus } from "../services/subscription";
import { deleteUserData, getRecipeLanguage, getUser, unlinkProvider } from "../services/user";
import { renameDefaults } from "../services/userDefaults";

const router = Router();

const updateSettingsSchema = z.object({
    language: z.string().regex(/^[a-z]{2,3}$/).nullable().optional(),
    recipeLanguage: z.string().refine(isLanguage).nullable().optional(),
    theme: z.enum(["light", "dark"]).nullable().optional(),
    animations: z.boolean().nullable().optional(),
});

async function buildUser(userId: string): Promise<User> {
    const [user, recipeCount, accounts, subscription] = await Promise.all([
        getUser(userId),
        prisma.recipe.count({ where: { userId } }),
        prisma.account.findMany({ where: { userId }, select: { providerId: true } }),
        getSubscription(userId),
    ]);

    // Язык выбрали в боте или до того, как базовые категории научились его менять. Только явный выбор:
    // язык браузера на разных устройствах разный, и названия менялись бы туда-обратно
    const language = user.recipeLanguage ?? user.language;
    if (language && toLanguage(language) !== (user.baseLanguage ?? "ru")) await renameDefaults(userId, toLanguage(language));

    return {
        id: user.id,
        name: user.name,
        image: user.image,
        providers: [...new Set(accounts.map(({ providerId }) => providerId as AuthProvider))],
        plan: hasPlus(user) ? "PRO" : "FREE",
        subscription,
        monthlyImports: await getMonthlyImports(user),
        recipeCount,
        aiEnabled: user.aiEnabled,
        language: user.language,
        recipeLanguage: user.recipeLanguage,
        theme: user.theme as Theme | null,
        animations: user.animations,
    };
}

// GET /api/me
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        res.json(await buildUser(req.userId as string));
    }
    catch (error) {
        next(error);
    }
});

// PATCH /api/me { language?, recipeLanguage?, theme?, animations? } — тариф и флаг ИИ отсюда не меняются
router.patch("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const parsed = updateSettingsSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: "Некорректные данные",
                details: parsed.error.flatten().fieldErrors,
            });
            return;
        }

        const userId = req.userId as string;

        await prisma.user.update({ where: { id: userId }, data: parsed.data });

        const { language, recipeLanguage } = parsed.data;
        if (language !== undefined || recipeLanguage !== undefined) {
            await renameDefaults(userId, toLanguage(await getRecipeLanguage(userId, req.get("accept-language"))));
        }

        res.json(await buildUser(userId));
    }
    catch (error) {
        next(error);
    }
});

// DELETE /api/me/providers/:provider — отвязать Google или Телеграм. Работает и в мини-аппе, где нет сессии Better Auth
router.delete("/providers/:provider", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const provider = z.enum(["telegram", "google"]).safeParse(req.params.provider);
        const userId = req.userId as string;

        if (!provider.success || !(await unlinkProvider(userId, provider.data))) {
            res.status(400).json({ error: "Этот способ входа нельзя отвязать" });
            return;
        }

        res.json(await buildUser(userId));
    }
    catch (error) {
        next(error);
    }
});

// GET /api/me/telegram-merge — у привязываемого Telegram уже есть аккаунт: что из него перенесётся. null — предложения нет
router.get("/telegram-merge", async (req: Request, res: Response, next: NextFunction) => {
    try {
        res.json(await getMergeOffer(req.userId as string));
    }
    catch (error) {
        next(error);
    }
});

// POST /api/me/telegram-merge — перенести всё из аккаунта Telegram в этот и привязать Telegram
router.post("/telegram-merge", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId as string;
        if (!(await mergeTelegramAccount(userId))) {
            res.status(404).json({ error: "Предложение устарело, привяжите Telegram ещё раз" });
            return;
        }

        res.json(await buildUser(userId));
    }
    catch (error) {
        next(error);
    }
});

// DELETE /api/me — удалить аккаунт со всеми рецептами и их фото
router.delete("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        await deleteUserData(req.userId as string, req.get("accept-language"));
        res.status(204).end();
    }
    catch (error) {
        next(error);
    }
});

export default router;
