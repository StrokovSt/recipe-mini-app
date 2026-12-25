import http from "node:http";
import type { AddressInfo } from "node:net";

// Поддельный Bot API: знает файл good, правки сообщений складывает в edits
interface BotRequest {
    method: string;
    params: Record<string, unknown>;
}

export const botApi = {
    requests: [] as BotRequest[],
    get edits() {
        return this.requests.filter(({ method }) => method === "editMessageText").map(({ params }) => params);
    },
    reset() {
        this.requests = [];
    },
};

// Адрес сервера читается при каждом запросе, поэтому достаточно задать переменную до теста
export async function startBotApi() {
    const server = http.createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const method = req.url?.split("/").pop() ?? "";

        if (req.url?.startsWith("/file/")) {
            botApi.requests.push({ method: "file", params: {} });
            return void res.end("ролик");
        }

        const params = JSON.parse(Buffer.concat(chunks).toString() || "{}") as Record<string, unknown>;
        botApi.requests.push({ method, params });
        const isBad = method === "getFile" && params.file_id !== "good";
        res.statusCode = isBad ? 400 : 200;
        res.end(JSON.stringify(isBad ? { ok: false, description: "wrong file_id" } : { ok: true, result: { file_path: "videos/1.mp4" } }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    server.unref();
    process.env.TELEGRAM_API_ROOT = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
