import "dotenv/config";

import { createHash } from "node:crypto";
import express from "express";
import { Bot, webhookCallback } from "grammy";

import { registerCommands, setCommandsMenu } from "./commands";
import { handleRecipeMessage } from "./handlers/recipe";
import { config } from "./lib/config";
import { syncProfile } from "./lib/profile";
import { skipRepeats } from "./lib/repeats";

const bot = new Bot(config.token, { client: { apiRoot: config.telegramApiRoot } });

bot.use(skipRepeats);
registerCommands(bot);
bot.on("message", handleRecipeMessage);

bot.catch(({ error, ctx }) => {
    console.error(`Ошибка в обновлении ${ctx.update.update_id}:`, error instanceof Error ? error.message : error);
});

const ALLOWED_UPDATES = ["message", "callback_query"] as const;
const WEBHOOK_PATH = "/telegram";
// Telegram присылает его в заголовке каждого обновления: чужие запросы на адрес вебхука отбрасываются.
// Выводим из токена, чтобы не заводить ещё одну переменную
const webhookSecret = createHash("sha256").update(`webhook:${config.token}`).digest("hex");

const app = express();
app.get("/health", (_req, res) => {
    res.json({ ok: true });
});

if (config.publicUrl) {
    // Прод: Telegram сам присылает обновления, и бесплатный Render будит сервис на каждое сообщение.
    // Распознавание идёт в фоне, поэтому ответ Telegram уходит быстро
    app.use(express.json());
    app.post(WEBHOOK_PATH, webhookCallback(bot, "express", { secretToken: webhookSecret, onTimeout: "return" }));
}

app.listen(config.port, async () => {
    console.log(`Бот слушает порт ${config.port}`);

    try {
        await bot.init();
        if (config.publicUrl) {
            await bot.api.setWebhook(`${config.publicUrl}${WEBHOOK_PATH}`, { secret_token: webhookSecret, allowed_updates: ALLOWED_UPDATES });
            console.log(`Бот @${bot.botInfo.username} получает обновления вебхуком`);
        }
        else {
            // Локально: сами опрашиваем Telegram. start снимает вебхук, если он был
            void bot.start({ allowed_updates: ALLOWED_UPDATES });
            console.log(`Бот @${bot.botInfo.username} запущен локально`);
        }

        // Меню — четырнадцать запросов и для работы не нужно, поэтому последним
        await setCommandsMenu(bot).catch((error: unknown) => {
            console.error("Меню команд не обновилось:", error instanceof Error ? error.message : error);
        });
        await syncProfile(bot).catch((error: unknown) => {
            console.error("Профиль не обновился:", error instanceof Error ? error.message : error);
        });
    }
    catch (error) {
        console.error("Бот не запустился:", error instanceof Error ? error.message : error);
        process.exit(1);
    }
});
