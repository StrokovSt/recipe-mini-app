import { flushSync } from "react-dom";

import { getAnimations } from "./setAnimations";

// Плавная смена экрана внутри страницы: прежний вид растворяется в новом. То, что есть на обоих
// (обложка, шапка, меню), при этом не мигает. Браузер без View Transitions меняет экран сразу
export const animateScreenChange = (change: () => void) => {
    if (!("startViewTransition" in document) || !getAnimations()) return change();

    const root = document.documentElement;
    root.setAttribute("data-screen-change", "");
    document.startViewTransition(() => flushSync(change)).finished
        .finally(() => root.removeAttribute("data-screen-change"));
};
