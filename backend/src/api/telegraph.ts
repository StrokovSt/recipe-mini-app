const TELEGRAPH_API = "https://api.telegra.ph";

interface TelegraphAccount {
    access_token: string;
    short_name: string;
    author_name: string;
}

interface TelegraphPage {
    path: string;
    url: string;
    title: string;
}

interface TelegraphNode {
    tag: string;
    attrs?: Record<string, string>;
    children?: (string | TelegraphNode)[];
}

export type TelegraphContent = (string | TelegraphNode)[];

// Подпись автора под заголовком страницы: имя и ссылка с него
export interface TelegraphAuthor {
    author_name?: string;
    author_url?: string;
}

export async function createAccount(shortName: string): Promise<TelegraphAccount> {
    const res = await fetch(`${TELEGRAPH_API}/createAccount?short_name=${shortName}&author_name=${shortName}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
    });
    const data = await res.json() as { ok: boolean; result: TelegraphAccount };
    if (!data.ok) throw new Error("Ошибка создания Telegraph аккаунта");
    return data.result;
}

// Без предела зависший Telegraph держал бы кнопку «Поделиться» в ожидании несколько минут
const REQUEST_TIMEOUT = 15_000;

async function savePage(method: "createPage" | "editPage", params: Record<string, unknown>, content: TelegraphContent): Promise<TelegraphPage> {
    const res = await fetch(`${TELEGRAPH_API}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...params, content: JSON.stringify(content), return_content: false }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    });
    // При сбое вместо JSON может прийти страница ошибки
    const data = await res.json().catch(() => null) as { ok: boolean; result: TelegraphPage; error?: string } | null;
    if (!data?.ok) throw new Error(`Telegraph ${method}: ${data?.error ?? `ответ ${res.status}`}`);
    return data.result;
}

export const createPage = (accessToken: string, title: string, content: TelegraphContent, author: TelegraphAuthor = {}) =>
    savePage("createPage", { access_token: accessToken, title, ...author }, content);

// Перезаписывает страницу по её path («Pasta-10-13»): ссылка остаётся прежней
export const editPage = (accessToken: string, path: string, title: string, content: TelegraphContent, author: TelegraphAuthor = {}) =>
    savePage("editPage", { access_token: accessToken, path, title, ...author }, content);

export async function uploadToTelegraph(buffer: ArrayBuffer, mimeType: string): Promise<string> {
    try {
        const formData = new FormData();
        
        const extension = mimeType.split("/")[1] || "jpg";
        const blob = new Blob([buffer], { type: mimeType });
        
        formData.append("file", blob, `media.${extension}`);

        const res = await fetch("https://telegra.ph/upload", {
            method: "POST",
            body: formData,
        });

        if (!res.ok) {
            throw new Error(`Telegraph upload failed with status ${res.status}`);
        }

        const data = await res.json();

        if (Array.isArray(data) && data[0]?.src) {
            return `https://telegra.ph${data[0].src}`;
        }

        const errorDetail = data && typeof data === 'object' ? JSON.stringify(data) : 'Unknown error';
        throw new Error(`Telegraph API Error: ${errorDetail}`);
    }
    catch (error) {
        console.error("Upload to Telegraph failed:", error);
        throw error; 
    }
}