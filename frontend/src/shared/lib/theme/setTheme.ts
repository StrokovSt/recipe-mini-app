import { getAnimations } from "@/shared/lib/animations";
import { storage } from "@/shared/lib/storage";
import { getTelegram } from "@/shared/lib/telegram";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

export function getTheme(): Theme {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

// Выбор, сохранённый на устройстве, null — тема берётся из Telegram
export function getSavedTheme(): Theme | null {
    const saved = storage.get(THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : null;
}

// Шапка Telegram, фон под приложением и нижняя панель. Старые версии не принимают свои цвета, и SDK бросает исключение
function syncTelegramColors(color: string) {
    const telegram = getTelegram();
    if (telegram?.isVersionAtLeast("6.9")) {
        telegram.setHeaderColor(color as `#${string}`);
        telegram.setBackgroundColor(color as `#${string}`);
    }
    if (telegram?.isVersionAtLeast("7.10")) telegram.setBottomBarColor(color as `#${string}`);
}

// Системные панели вокруг приложения под фон текущей темы: строка состояния на сайте и в PWA, панели Telegram.
// Нижняя панель PWA берёт цвет из манифеста, его выбирает скрипт в index.html
export function syncThemeColor() {
    const favicon = getTheme() === "dark" ? "/favicon-dark.ico" : "/favicon.ico?v=2";
    document.querySelector('link[rel="icon"]')?.setAttribute("href", favicon);
    const color = getComputedStyle(document.documentElement).getPropertyValue("--color-app-bg").trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
    syncTelegramColors(color);
}

export function setTheme(theme: Theme) {
    const apply = () => {
        const root = document.documentElement;

        // Тема меняется целиком: новый вид страницы проявляется поверх старого. Без этого кнопки и поля
        // со своими переходами цвета остались бы в прежней теме и перекрашивались отдельно от страницы.
        // Переходы не запустятся, если новые цвета посчитаны до того, как их снова включили
        root.setAttribute("data-theme-switching", "");
        root.setAttribute("data-theme", theme);
        void document.body.offsetHeight;
        root.removeAttribute("data-theme-switching");
        syncThemeColor();
    };

    storage.set(THEME_STORAGE_KEY, theme);

    if ("startViewTransition" in document && getAnimations()) {
        document.startViewTransition(apply);
    } else {
        apply();
    }
}
