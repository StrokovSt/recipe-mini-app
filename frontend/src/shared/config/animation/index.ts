import type { Transition } from "motion/react";

export const TRANSITION_BASE: Transition = {
    duration: 0.3,
    ease: [0.22, 0.61, 0.36, 1],
};

// Кривая TRANSITION_BASE в виде для Web Animations API (element.animate)
export const EASING_BASE = "cubic-bezier(0.22, 0.61, 0.36, 1)";

export const TRANSITION_PAGE: Transition = {
    duration: 0.24,
    ease: [0.22, 0.61, 0.36, 1],
};

// Через сколько мс показывать загрузку. То, что пришло быстрее, проходит без неё
export const LOADER_DELAY = 400;

// Страница успевает проявиться под карточкой загрузки: чуть дольше TRANSITION_PAGE
export const SWAP_DELAY = 300;

// Смена вкладки как переход между страницами: старая гаснет, новая проявляется
export const TAB_HIDDEN = { opacity: 0, transform: "translateY(8px)" };
export const TAB_VISIBLE = { opacity: 1, transform: "translateY(0px)", transitionEnd: { transform: "none" } };
