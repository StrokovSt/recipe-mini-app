import { flushSync } from "react-dom";

import { EASING_BASE } from "@/shared/config/animation";

import { getAnimations } from "./setAnimations";

const DURATION_MS = 240;

let lastTransition: ViewTransition | undefined;

// То, что есть на обоих экранах и отличается только высотой (обложка), помечено data-screen-shared
const findShared = () => Array.from(document.querySelectorAll<HTMLElement>("[data-screen-shared]")).find((el) => el.checkVisibility());

// Плавная смена экрана внутри страницы: прежний вид растворяется в новом, одинаковое на обоих не меняется.
// Обложка не двоится: сразу видна новая, и её высота плавно идёт от прежней. Стили — [data-screen-change] в index.scss.
// Браузер без View Transitions меняет экран сразу
export const animateScreenChange = (change: () => void) => {
    if (!("startViewTransition" in document) || !getAnimations()) return change();

    const root = document.documentElement;
    const from = findShared()?.offsetHeight;
    let resize: Animation | undefined;

    root.setAttribute("data-screen-change", "");
    const transition = document.startViewTransition(() => {
        flushSync(change);
        const shared = findShared();
        if (!shared || from === undefined) return;
        const basis = [`${from}px`, `${shared.offsetHeight}px`];
        resize = shared.animate(
            { flexGrow: ["0", "0"], flexShrink: ["0", "0"], flexBasis: basis },
            { duration: DURATION_MS, easing: EASING_BASE },
        );
        resize.pause();
    });
    lastTransition = transition;
    // Экран оживает не сразу после смены, высота трогается вместе с ним
    transition.ready.catch(() => undefined).finally(() => resize?.play());
    transition.finished.finally(() => {
        // Экран сменили ещё раз, не дождавшись: стили нужны уже новому переходу
        if (lastTransition === transition) root.removeAttribute("data-screen-change");
    });
};
