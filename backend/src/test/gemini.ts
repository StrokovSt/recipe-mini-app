import http from "node:http";
import type { AddressInfo } from "node:net";

// Поддельный Gemini: настоящий SDK ходит на локальный адрес, поэтому проверяются и повторы, и разбор ответов.
// Ответ выбирает тест, по умолчанию приходит готовый рецепт
export const SOUP = {
    title: "Луковый суп",
    description: "Простой суп",
    category: "Супы",
    tags: ["быстро"],
    servings: 2,
    prepTime: 10,
    cookTime: 20,
    calories: 120,
    protein: 4,
    fat: 5,
    carbs: 12,
    ingredients: [{ title: null, items: [{ name: "вода", amount: 1, unit: "l" }, { name: "лук", amount: 3, unit: "pcs" }] }],
    steps: ["Нарезать лук.", "Варить 20 минут."],
};

export interface GeminiRequest {
    model: string;
    body: string;
}

type Handler = (request: GeminiRequest) => unknown | Promise<unknown>;

export class GeminiFailure {
    constructor(readonly status: number, readonly message: string) {}
}

const state: { handler: Handler; requests: GeminiRequest[] } = { handler: () => SOUP, requests: [] };

export const gemini = {
    // Все запросы с последнего reset
    get requests() {
        return state.requests;
    },
    // Объект — рецепт в ответе ИИ, GeminiFailure — ошибка Google
    reply: (handler: Handler) => {
        state.handler = handler;
    },
    reset: () => {
        state.handler = () => SOUP;
        state.requests = [];
    },
};

export async function startGemini(): Promise<string> {
    const server = http.createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);

        const request = { model: req.url?.match(/models\/([^:]+)/)?.[1] ?? "", body: Buffer.concat(chunks).toString("utf-8") };
        state.requests.push(request);
        const answer = await state.handler(request);

        res.setHeader("Content-Type", "application/json");
        if (answer instanceof GeminiFailure) {
            res.statusCode = answer.status;
            res.end(JSON.stringify({ error: { code: answer.status, message: answer.message } }));
            return;
        }
        res.end(JSON.stringify({
            candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(answer) }] }, finishReason: "STOP" }],
            usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 },
        }));
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    server.unref();
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
