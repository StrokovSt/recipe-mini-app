import { api } from "@/shared/api";
import { storage } from "@/shared/lib/storage";

// Что прошлый аккаунт оставил на устройстве: ответы и фото, сохранённые для работы без сети (кэши service worker
// из vite.config.ts), история поиска (ключ из features/search-history) и отметки в рецептах (pages/RecipePage)
const OFFLINE_CACHES = ["api", "photos"];
const STORAGE_KEYS = ["searchHistory", "cookingProgress"];

// Следующему аккаунту на этом устройстве данные прошлого достаться не должны
const forgetAccount = async () => {
    STORAGE_KEYS.forEach((key) => storage.remove(key));
    // Кэши бывают недоступны (запрещены данные сайтов): выйти это не мешает
    if ("caches" in window) await Promise.all(OFFLINE_CACHES.map((name) => caches.delete(name))).catch(() => undefined);
};

let pendingSignOut: Promise<void> | null = null;

// Экран входа виден раньше, чем сервер закроет сессию. Вход ждёт этого: иначе запоздавший выход закрыл бы и новую
export const waitForSignOut = async () => pendingSignOut;

// Выйти на сайте: Better Auth удаляет сессию и куки. Запрос дойдёт, даже если вкладку сразу закроют
export function signOut() {
    pendingSignOut = api.post("/api/auth/sign-out", {}, { keepalive: true })
        .then(forgetAccount)
        .finally(() => {
            pendingSignOut = null;
        });
    return pendingSignOut;
}

// Удалить аккаунт со всеми рецептами. В мини-аппе после перезагрузки появится новый пустой аккаунт
export async function deleteAccount() {
    await api.delete("/api/me");
    // Сессии удалены вместе с аккаунтом, а выход ещё и стирает куки на сайте. В мини-аппе сессии нет, ошибку не ждём
    await api.post("/api/auth/sign-out", {}).catch(() => undefined);
    await forgetAccount();
    // Перезагрузка сбрасывает и память приложения: дальше страница входа или новый аккаунт
    location.assign("/");
}
