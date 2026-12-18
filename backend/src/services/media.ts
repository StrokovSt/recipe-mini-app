import cloudinary, { UPLOAD_FOLDER } from "../api/cloudinary";
import prisma from "../lib/prisma";

// Уборка файлов в Cloudinary. Фото и видео рецепта лежат там по ссылкам: обложка и видео — в Media,
// фото шагов — в steps, в черновиках и неразобранных импортах — внутри JSON. Когда рецепт, черновик или аккаунт
// удаляют (или в рецепте меняют фото), ставшие ненужными файлы удаляем.
// Файл удаляется, только если на него больше нет ссылок нигде в базе: одна ссылка может быть
// и в рецепте, и в черновике, а ссылку на чужой файл можно вставить в свой рецепт

type ResourceType = "image" | "video";

interface StoredFile {
    publicId: string;
    resourceType: ResourceType;
}

// https://res.cloudinary.com/<облако>/<image|video>/upload/v<версия>/<public_id>.<расширение>
const FILE_URL = /^https:\/\/res\.cloudinary\.com\/([^/]+)\/(image|video)\/upload\/(?:v\d+\/)?([^?#]+)\.\w+$/;
// Только файлы из папки приложения. Ссылки с параметрами уменьшения (в них запятые) не трогаем
const PUBLIC_ID = new RegExp(`^${UPLOAD_FOLDER}/[\\w/-]+$`);
// Cloudinary удаляет не больше 100 файлов за запрос
const DELETE_BATCH = 100;

// Файл нашего облака по ссылке. Чужие ссылки и ссылки с параметрами — null
export function toStoredFile(url: string): StoredFile | null {
    const match = url.match(FILE_URL);
    if (!match || match[1] !== cloudinary.config().cloud_name || !PUBLIC_ID.test(match[3])) return null;

    return { publicId: match[3], resourceType: match[2] as ResourceType };
}

// Все ссылки на наши файлы в любых данных: Media, шаги, данные черновика, результат импорта
export function collectFileUrls(value: unknown, urls: string[] = []): string[] {
    if (typeof value === "string") {
        if (toStoredFile(value)) urls.push(value);
    } else if (Array.isArray(value)) {
        value.forEach((item) => collectFileUrls(item, urls));
    } else if (value && typeof value === "object") {
        Object.values(value).forEach((item) => collectFileUrls(item, urls));
    }

    return urls;
}

// Ссылки на файлы пользователя: рецепты, черновики и импорты. Собираем до удаления аккаунта
export async function findUserFileUrls(userId: string) {
    const [recipes, drafts, imports] = await Promise.all([
        prisma.recipe.findMany({ where: { userId }, select: { steps: true, media: { select: { url: true } } } }),
        prisma.draft.findMany({ where: { userId }, select: { data: true } }),
        prisma.recipeImport.findMany({ where: { userId }, select: { result: true } }),
    ]);

    return collectFileUrls([recipes, drafts, imports]);
}

// Каких файлов ещё касаются ссылки в базе. Ищем «/<public_id>.» в тексте: так «recipes/abc» не совпадёт с «recipes/abcd».
// Разобранные импорты не считаем: их результат уже в черновике или рецепте
async function findUsedPublicIds(publicIds: string[]): Promise<Set<string>> {
    const needles = publicIds.map((publicId) => `/${publicId}.`);

    const rows = await prisma.$queryRaw<{ needle: string }[]>`
        SELECT needle FROM unnest(${needles}::text[]) AS t(needle)
        WHERE EXISTS (SELECT 1 FROM "Media" WHERE strpos("url", needle) > 0)
            OR EXISTS (SELECT 1 FROM "Recipe" WHERE strpos("steps"::text, needle) > 0)
            OR EXISTS (SELECT 1 FROM "Draft" WHERE strpos("data"::text, needle) > 0)
            OR EXISTS (SELECT 1 FROM "RecipeImport" WHERE "claimedAt" IS NULL AND strpos("result"::text, needle) > 0)
    `;

    return new Set(rows.map(({ needle }) => needle.slice(1, -1)));
}

async function deleteFiles(publicIds: string[], resourceType: ResourceType) {
    for (let start = 0; start < publicIds.length; start += DELETE_BATCH) {
        const batch = publicIds.slice(start, start + DELETE_BATCH);
        await cloudinary.api.delete_resources(batch, { resource_type: resourceType, invalidate: true });
    }
}

// Удалить из Cloudinary файлы по ссылкам, если на них больше ничего не ссылается. Вызывать после удаления записей из базы
async function deleteUnusedFiles(urls: string[]) {
    const files = new Map<string, StoredFile>();
    urls.forEach((url) => {
        const file = toStoredFile(url);
        if (file) files.set(file.publicId, file);
    });
    if (files.size === 0) return;

    const used = await findUsedPublicIds([...files.keys()]);
    const unused = [...files.values()].filter((file) => !used.has(file.publicId));

    for (const resourceType of ["image", "video"] as const) {
        const publicIds = unused.filter((file) => file.resourceType === resourceType).map((file) => file.publicId);
        if (publicIds.length) await deleteFiles(publicIds, resourceType);
    }

    if (unused.length) console.log(`Cloudinary: удалено файлов — ${unused.length}`);
}

// То же в фоне, чтобы не задерживать ответ. Ошибка уборки не ломает удаление: файл просто останется
export function cleanUpFiles(urls: string[]) {
    deleteUnusedFiles(urls).catch((error) => {
        console.error("Не удалось удалить файлы из Cloudinary:", error instanceof Error ? error.message : error);
    });
}
