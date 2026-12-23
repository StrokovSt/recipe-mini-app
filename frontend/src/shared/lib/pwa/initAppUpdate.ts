import { onFirstAction } from "@/shared/lib/first-action";

const RELOADED_KEY = "app-updated";
// Окно, которое не закрывают неделями, ищет новую версию раз в час
const CHECK_INTERVAL_MS = 60 * 60 * 1000;
// Приложение свернули надолго: после возвращения это новый запуск, и новую версию можно показать сразу
const LONG_AWAY_MS = 5 * 60 * 1000;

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

// Перезагрузка стёрла бы начатое: форму рецепта, текст для импорта, открытое окно, ролик
const isBusy = () =>
    /^\/(add|edit)(\/|$)/.test(window.location.pathname)
    || document.querySelector('[role="dialog"]') !== null
    || [...document.querySelectorAll("video")].some((video) => !video.paused && !video.muted);

const checkForUpdate = () => {
    navigator.serviceWorker.getRegistration()
        .then((registration) => registration?.update())
        // Без сети проверка не пройдёт, повторится при следующем возвращении
        .catch(() => undefined);
};

// Приложение открывается из памяти устройства, поэтому сначала видна прошлая версия. Когда новая скачалась
// и взяла управление, показываем её сразу, если человек ещё ничего не сделал на странице.
// Если уже начал, не мешаем: страница обновится, когда приложение свернут.
// Установленное приложение почти не запускают заново, его сворачивают и разворачивают,
// поэтому новую версию ищем при каждом возвращении, а не только при запуске
export const initAppUpdate = () => {
    if (!navigator.serviceWorker) return;

    // Первый визит: приложение и так свежее, первый service worker — не обновление
    let isInstalled = Boolean(navigator.serviceWorker.controller);
    let isPageInUse = isJustReloaded();
    let isUpdated = false;
    let hiddenAt = 0;

    const watchUse = () => onFirstAction(() => {
        isPageInUse = true;
    });
    const showUpdate = () => {
        if (!isUpdated || isBusy()) return;
        try {
            sessionStorage.setItem(RELOADED_KEY, "1");
        } catch {
            return;
        }
        window.location.reload();
    };

    watchUse();
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!isInstalled) {
            isInstalled = true;
            return;
        }
        isUpdated = true;
        if (!isPageInUse || document.hidden) showUpdate();
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            hiddenAt = Date.now();
            showUpdate();
            return;
        }
        if (Date.now() - hiddenAt > LONG_AWAY_MS) {
            isPageInUse = false;
            watchUse();
        }
        checkForUpdate();
    });
    setInterval(checkForUpdate, CHECK_INTERVAL_MS);
};
