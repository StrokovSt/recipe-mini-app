// Запросы к Telegram от имени бота. В адресах токен: ни в лог, ни в другие сервисы они попасть не должны
const getUrl = (path: string) => {
    const token = process.env.TELEGRAM_TOKEN;
    if (!token) throw new Error("TELEGRAM_TOKEN не задан");
    return `${process.env.TELEGRAM_API_ROOT ?? "https://api.telegram.org"}${path.replace("<token>", token)}`;
};

export async function callBotApi<T>(method: string, params: object): Promise<T> {
    const response = await fetch(getUrl(`/bot<token>/${method}`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(15_000),
    });
    const { ok, result, description } = (await response.json()) as { ok: boolean; result?: T; description?: string };
    if (!ok) throw new Error(`Telegram ${method}: ${description ?? response.status}`);
    return result as T;
}

// Файл, который прислали боту, по его file_id. Bot API отдаёт файлы только до 20 МБ
export async function downloadBotFile(fileId: string): Promise<Buffer> {
    const { file_path: path } = await callBotApi<{ file_path?: string }>("getFile", { file_id: fileId });
    if (!path) throw new Error("Telegram не отдал путь к файлу");

    const file = await fetch(getUrl(`/file/bot<token>/${path}`), { signal: AbortSignal.timeout(60_000) });
    if (!file.ok) throw new Error(`Telegram не отдал файл: ${file.status}`);
    return Buffer.from(await file.arrayBuffer());
}
