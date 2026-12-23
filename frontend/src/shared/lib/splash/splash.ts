import { getAnimations } from "@/shared/lib/animations";
import { getTelegram } from "@/shared/lib/telegram";

// Заставка с печатью из index.html. Висит, пока первая страница не показана целиком
// (словари, шрифты, данные, картинки), и не дольше MAX_SPLASH_MS, если что-то зависло
const MAX_SPLASH_MS = 15000;

const getSplash = () => document.getElementById("splash");

let resolveSplashHidden: () => void = () => {};

// Заставка ушла: дальше загрузки показывает котик (GlobalLoader)
export const splashHidden = new Promise<void>((resolve) => {
    resolveSplashHidden = resolve;
});

export const isSplashShown = () => getSplash() !== null;

const removeSplash = (splash: HTMLElement) => {
    splash.remove();
    resolveSplashHidden();
};

// Начало волны совпадает с ударом печати. В браузере вибрация доступна после первого касания.
function onStamp(event: AnimationEvent) {
    if (event.animationName !== "splash-ink" || !getAnimations()) return;
    const telegram = getTelegram();
    if (telegram?.initData && telegram.isVersionAtLeast("6.1")) {
        telegram.HapticFeedback.impactOccurred("light");
    } else if (navigator.userActivation?.hasBeenActive) {
        navigator.vibrate?.(8);
    }
}

// Двигаем только элементы первого экрана под расходящейся тушью.
function revealPage() {
    const appear = (element: Element | null, y: number, delay: number) => {
        element?.animate(
            [{ opacity: 0, translate: `0 ${y}px` }, { opacity: 1, translate: "0 0" }],
            { duration: 420, delay, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" }
        );
    };

    document.querySelectorAll("[data-splash-card]").forEach((card, index) => {
        appear(card, 22, 205 + index * 42);
    });
    appear(document.querySelector("#root > header"), -14, 395);
    appear(document.querySelector("#root > footer"), 24, 450);
}

async function hideSplash() {
    const splash = getSplash();
    if (!splash) {
        resolveSplashHidden();
        return;
    }

    // Если таймер ещё не сработал или картинка не пришла, открываем страницу без анимации.
    if (!splash.classList.contains("in") || !getAnimations()) {
        removeSplash(splash);
        return;
    }

    // Если печать уже появилась, доигрываем оттиск и раскрытие страницы.
    const seal = splash.querySelector("img");
    await Promise.allSettled((seal?.getAnimations() ?? []).map((animation) => animation.finished));
    if (!getAnimations()) return removeSplash(splash);
    splash.classList.add("out");
    revealPage();
    const opening = splash.getAnimations().find((animation) =>
        animation instanceof CSSAnimation && animation.animationName === "splash-open");
    await opening?.finished.catch(() => undefined);
    removeSplash(splash);
}

export function hideSplashWhen(ready: Promise<unknown>) {
    const splash = getSplash();
    if (splash && getComputedStyle(splash).display === "none") {
        removeSplash(splash);
        // Индикатор запуска на компьютере виден, пока #root пуст. После первой страницы он не нужен:
        // #root на миг пустеет и при выходе из аккаунта, и слово «Kokoro» мелькало бы между экранами
        void ready.then(() => document.getElementById("desktop-start")?.setAttribute("hidden", ""));
        return;
    }

    splash?.addEventListener("animationstart", onStamp);
    const timeout = new Promise((resolve) => setTimeout(resolve, MAX_SPLASH_MS));
    Promise.race([ready, timeout]).then(hideSplash, hideSplash);
}
