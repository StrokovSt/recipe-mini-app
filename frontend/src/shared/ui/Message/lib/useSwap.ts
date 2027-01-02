import { type RefObject, useLayoutEffect } from "react";

import { EASING_BASE, TRANSITION_PAGE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";

const SAME_FRAME_MS = 50;
const DURATION = Number(TRANSITION_PAGE.duration) * 1000;

// Карточка, которую только что убрали: её высота и время
let removed = { height: 0, time: -Infinity };

// Сообщение сразу сменилось другим, например на соседней пустой странице. Карточка с котиком остаётся на месте
// (его точка общая, useCatPoint): проявляются только новые слова, а высота плавно подстраивается под них
export function useSwap(panelRef: RefObject<HTMLElement | null>) {
    useLayoutEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;

        const shownAt = performance.now();
        const animations: Animation[] = [];
        if (shownAt - removed.time < SAME_FRAME_MS && getAnimations()) {
            const options = { duration: DURATION, easing: EASING_BASE };
            animations.push(panel.animate({ height: [`${removed.height}px`, `${panel.offsetHeight}px`] }, options));
            for (const child of panel.children) {
                if (!child.matches("[data-cat], [data-card-paper]")) animations.push(child.animate({ opacity: [0, 1] }, options));
            }
        }

        return () => {
            // StrictMode запускает эффект дважды подряд: второй раз начинаем с той же прежней карточки
            if (performance.now() - shownAt < SAME_FRAME_MS) return animations.forEach((animation) => animation.cancel());

            removed = { height: panel.offsetHeight, time: performance.now() };
        };
    }, [panelRef]);
}
