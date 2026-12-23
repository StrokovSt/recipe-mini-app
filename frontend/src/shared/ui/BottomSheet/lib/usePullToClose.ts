import { animate, type MotionValue } from "motion/react";
import { type PointerEvent, useCallback, useEffect, useRef } from "react";

import { TRANSITION_BASE } from "@/shared/config/animation";

// Шторка закрывается, если её утянули ниже этого расстояния (px) или смахнули быстрее этой скорости (px/с)
const CLOSE_DISTANCE = 100;
const CLOSE_VELOCITY = 500;

// С этого места палец тянет шторку: выше содержимого уже ничего нет. Поле ввода и то, что само двигают пальцем, не трогаем
const canPullFrom = (target: EventTarget | null, content: HTMLElement) => {
    if (!(target instanceof Element) || target.closest("input, textarea, select")) return false;
    for (let node: Element | null = target; node && node !== content.parentElement; node = node.parentElement) {
        if (node.scrollTop > 0 || getComputedStyle(node).touchAction === "none") return false;
    }
    return true;
};

interface PullToCloseProps {
    // Сдвиг шторки вниз
    y: MotionValue<number>;
    // На компьютере вместо шторки окно по центру, его не тянут
    isEnabled: boolean;
    onClose: () => void;
}

// Шторку тянут вниз за шапку, а содержимое — ещё и когда оно прокручено до начала
export function usePullToClose({ y, isEnabled, onClose }: PullToCloseProps) {
    const startYRef = useRef<number | null>(null);
    // Через ref: новая функция при каждой отрисовке не должна обрывать движение
    const closeRef = useRef(onClose);
    useEffect(() => {
        closeRef.current = onClose;
    }, [onClose]);

    const release = useCallback(() => {
        if (startYRef.current === null) return;
        startYRef.current = null;

        // При закрытии оставляем шторку где отпустили: дальше вниз её уводит переход закрытия
        if (y.get() > CLOSE_DISTANCE || y.getVelocity() > CLOSE_VELOCITY) closeRef.current();
        else animate(y, 0, TRANSITION_BASE);
    }, [y]);

    const onPointerDown = (event: PointerEvent<HTMLElement>) => {
        if (!isEnabled || (event.target instanceof Element && event.target.closest("button, a, input"))) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        y.stop();
        startYRef.current = event.clientY - y.get();
    };

    const onPointerMove = (event: PointerEvent<HTMLElement>) => {
        if (startYRef.current !== null) y.set(Math.max(0, event.clientY - startYRef.current));
    };

    // Ref для содержимого. События касания, а не указателя: только их можно отнять у прокрутки, когда уже ясно, куда ведут
    // палец. Слушаем сами: React вешает touchmove так, что прокрутку не отменить
    const contentRef = useCallback((content: HTMLElement | null) => {
        if (!content || !isEnabled) return;
        let start: { x: number; y: number } | null = null;

        const touchStartHandler = ({ touches, target }: TouchEvent) => {
            // Второй палец: шторку больше не тянут
            release();
            start = touches.length === 1 && canPullFrom(target, content) ? { x: touches[0].clientX, y: touches[0].clientY } : null;
        };

        const touchMoveHandler = (event: TouchEvent) => {
            if (!start) return;
            const { clientX, clientY } = event.touches[0];
            const down = clientY - start.y;

            if (startYRef.current === null) {
                // Решаем по первому же движению, потом браузер прокрутку не отдаст. Вверх и вбок листает он сам
                if (down <= Math.abs(clientX - start.x)) {
                    start = null;
                    return;
                }
                y.stop();
                startYRef.current = start.y - y.get();
            }
            event.preventDefault();
            y.set(Math.max(0, clientY - startYRef.current));
        };

        content.addEventListener("touchstart", touchStartHandler, { passive: true });
        content.addEventListener("touchmove", touchMoveHandler, { passive: false });
        content.addEventListener("touchend", release);
        content.addEventListener("touchcancel", release);
        return () => {
            content.removeEventListener("touchstart", touchStartHandler);
            content.removeEventListener("touchmove", touchMoveHandler);
            content.removeEventListener("touchend", release);
            content.removeEventListener("touchcancel", release);
        };
    }, [y, isEnabled, release]);

    return { contentRef, pullHandlers: { onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release } };
}
