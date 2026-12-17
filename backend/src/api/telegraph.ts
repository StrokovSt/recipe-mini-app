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

export async function createPage(accessToken: string, title: string, content: TelegraphContent, author: TelegraphAuthor = {}): Promise<TelegraphPage> {
    const res = await fetch(`${TELEGRAPH_API}/createPage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            access_token: accessToken,
            title,
            ...author,
            content: JSON.stringify(content),
            return_content: false,
        }),
    });
    const data = await res.json() as { ok: boolean; result: TelegraphPage };
    if (!data.ok) throw new Error("Ошибка создания Telegraph страницы");
    return data.result;
}

// Перезаписывает страницу по её path («Pasta-10-13»): ссылка остаётся прежней
export async function editPage(accessToken: string, path: string, title: string, content: TelegraphContent, author: TelegraphAuthor = {}): Promise<TelegraphPage> {
    const res = await fetch(`${TELEGRAPH_API}/editPage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            access_token: accessToken,
            path,
            title,
            ...author,
            content: JSON.stringify(content),
            return_content: false,
        }),
    });
    const data = await res.json() as { ok: boolean; result: TelegraphPage };
    if (!data.ok) throw new Error("Ошибка обновления Telegraph страницы");
    return data.result;
}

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