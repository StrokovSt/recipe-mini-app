import { registerSW } from "virtual:pwa-register";

let isRegistered = false;

// Ставит service worker один раз. Если он уже стоит, сразу ищет новую версию приложения. Сам браузер ищет её
// через секунду после загрузки и откладывает поиск при каждой перезагрузке: версия менялась только с третьего-пятого раза
export const registerServiceWorker = () => {
    if (import.meta.env.MODE === "android" || isRegistered) return;
    isRegistered = true;

    const isInstalled = Boolean(navigator.serviceWorker?.controller);
    registerSW({
        immediate: true,
        // Страницу перезагружаем сами, в initAppUpdate
        onNeedReload: () => {},
        // Без сети проверка не пройдёт, повторится при следующем запуске
        onRegisteredSW: (_url, registration) => {
            if (isInstalled) registration?.update().catch(() => undefined);
        },
    });
};
