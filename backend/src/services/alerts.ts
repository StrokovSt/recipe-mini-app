import { callBotApi } from "./botApi";

// Уведомления об ошибках хозяину Kokoro, в чат с ботом. Без ADMIN_TELEGRAM_ID выключены (локально и в тестах)

// Об одной и той же ошибке пишем раз в час: при сбое базы их сотни в минуту
const REPEAT_MS = 60 * 60 * 1000;
const MAX_DETAILS = 300;

const alerts = new Map<string, { sentAt: number; skipped: number }>();

// Prisma кладёт в начало сообщения весь запрос, а в нём данные людей. Причина — в последней строке
function getDetails(error: unknown) {
    const lines = (error instanceof Error ? error.message : String(error)).split("\n").map((line) => line.trim()).filter(Boolean);
    return (lines[lines.length - 1] ?? "").slice(0, MAX_DETAILS);
}

// Ждать можно, а падать нельзя: сбой Telegram не должен добавить к одной ошибке вторую
export async function sendAlert(text: string, error?: unknown) {
    const chatId = process.env.ADMIN_TELEGRAM_ID;
    if (!chatId) return;

    const details = error === undefined ? "" : getDetails(error);
    await callBotApi("sendMessage", { chat_id: chatId, text: `⚠️ ${text}${details ? `\n\n${details}` : ""}` }).catch((failure) => {
        console.warn("Не удалось отправить уведомление:", failure instanceof Error ? failure.message : failure);
    });
}

// key — вид ошибки: повторы за час (или за repeatMs) не присылаем, а их число добавляем к следующему уведомлению
export function alertAdmin(key: string, text: string, error?: unknown, repeatMs = REPEAT_MS) {
    const last = alerts.get(key);
    if (last && Date.now() - last.sentAt < repeatMs) {
        last.skipped += 1;
        return;
    }

    alerts.set(key, { sentAt: Date.now(), skipped: 0 });
    void sendAlert(last?.skipped ? `${text}\nПосле прошлого уведомления повторилось раз: ${last.skipped}` : text, error);
}
