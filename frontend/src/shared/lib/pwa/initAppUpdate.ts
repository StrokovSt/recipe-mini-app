import { onFirstAction } from "@/shared/lib/first-action";

const RELOADED_KEY = "app-updated";

// Эту загрузку вызвала смена версии? Две такие подряд не делаем: если сервер во время выкладки отдаёт
// то старую версию, то новую, страница перезагружалась бы по кругу
const isJustReloaded = () => {
    try {
        const isReloaded = sessionStorage.getItem(RELOADED_KEY) !== null;
        sessionStorage.removeItem(RELOADED_KEY);
        return isReloaded;
    } catch {
        return true;
    }
};

// Приложение открывается из памяти устройства, поэтому сначала видна прошлая версия. Когда новая скачалась
// и взяла управление, показываем её сразу, если человек ещё ничего не сделал на странице.
// Если уже начал, не мешаем: новая версия откроется при следующем запуске
export const initAppUpdate = () => {
    // Первый визит: приложение и так свежее
    if (!navigator.serviceWorker?.controller || isJustReloaded()) return;

    let isPageInUse = false;
    onFirstAction(() => {
        isPageInUse = true;
    });
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (isPageInUse) return;
        sessionStorage.setItem(RELOADED_KEY, "1");
        window.location.reload();
    });
};
