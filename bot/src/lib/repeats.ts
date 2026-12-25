import type { Context, NextFunction } from "grammy";
import type { Message } from "grammy/types";

// Пока бесплатный Render просыпается, бот молчит, и человек отправляет команду ещё раз. Потом Telegram присылает всё сразу.
// Повтор — то же самое, отправленное раньше, чем мы ответили: человек ответа ещё не видел. После ответа повторять можно.
// Заодно не срабатывает дважды и обновление, которое Telegram прислал повторно
const KEEP_MS = 10 * 60_000;
// Время нажатия на кнопку Telegram не сообщает, поэтому повтором считаем нажатие сразу после ответа.
// Только для статей: они приходят новым сообщением. Остальные кнопки меняют своё, и листать туда-обратно можно быстро
const TAP_REPEAT_MS = 5000;

// Когда ответили. Infinity — ещё отвечаем
const answered = new Map<string, number>();

const getFileId = ({ photo, video, animation, document, video_note, voice, audio, sticker }: Message) =>
    (photo?.at(-1) ?? video ?? animation ?? document ?? video_note ?? voice ?? audio ?? sticker)?.file_unique_id ?? "";

function getKey({ chat, message, callbackQuery }: Context): string | undefined {
    if (callbackQuery) return `tap:${callbackQuery.from.id}:${callbackQuery.message?.message_id}:${callbackQuery.data}`;
    if (chat && message) return `message:${chat.id}:${getFileId(message)}:${message.text ?? message.caption ?? ""}`;
    return undefined;
}

function isRepeat(ctx: Context, answeredAt: number | undefined, now: number) {
    if (answeredAt === undefined) return false;
    if (ctx.message) return ctx.message.date * 1000 <= answeredAt;
    return answeredAt === Infinity || (ctx.callbackQuery?.data?.startsWith("read:") && now - answeredAt < TAP_REPEAT_MS);
}

export async function skipRepeats(ctx: Context, next: NextFunction) {
    const key = getKey(ctx);
    if (!key) return next();

    const now = Date.now();
    for (const [old, time] of answered) if (now - time > KEEP_MS) answered.delete(old);

    if (isRepeat(ctx, answered.get(key), now)) {
        // Без ответа на кнопке крутился бы индикатор загрузки
        if (ctx.callbackQuery) await ctx.answerCallbackQuery().catch(() => {});
        return;
    }

    answered.set(key, Infinity);
    try {
        await next();
        answered.set(key, Date.now());
    }
    catch (error) {
        answered.delete(key);
        throw error;
    }
}
