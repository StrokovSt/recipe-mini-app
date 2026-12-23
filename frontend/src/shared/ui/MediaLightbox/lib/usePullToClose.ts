import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";

import { EASING_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";

// С этого сдвига палец тянет фото, а не просто нажимает (px)
const START_DISTANCE = 8;
// Фото закрывается, если его утянули дальше этого расстояния (px) или смахнули быстрее этой скорости (px/мс)
const CLOSE_DISTANCE = 100;
const CLOSE_VELOCITY = 0.5;
// Палец замер и только потом отпустил: это уже не смахивание (мс)
const FLICK_PAUSE_MS = 100;
// На таком расстоянии фон светлеет наполовину (px)
const FADE_DISTANCE = 400;
const RETURN_MS = 240;

interface Pull {
    id: number;
    x: number;
    y: number;
    isPulling: boolean;
    // Последнее движение: по нему скорость, с которой отпустили
    lastY: number;
    lastTime: number;
    velocity: number;
}

interface PullToCloseProps {
    getPhoto: () => HTMLElement | null | undefined;
    backdropRef: RefObject<HTMLElement | null>;
    onClose: () => void;
}

// Фото тянут пальцем вверх или вниз: оно едет за ним, фон светлеет. Отпустили далеко или смахнули — закрывается,
// иначе возвращается на место. Вбок фото листает сам браузер (touch-action: pan-x)
export function usePullToClose({ getPhoto, backdropRef, onClose }: PullToCloseProps) {
    const pullRef = useRef<Pull | null>(null);
    // Фото увеличили двумя пальцами: теперь палец двигает увеличенное, а не закрывает
    const [isZoomed, setIsZoomed] = useState(false);

    useEffect(() => {
        const viewport = window.visualViewport;
        if (!viewport) return;
        const zoomHandler = () => setIsZoomed(viewport.scale > 1.01);
        viewport.addEventListener("resize", zoomHandler);
        return () => viewport.removeEventListener("resize", zoomHandler);
    }, []);

    const move = (y: number) => {
        const photo = getPhoto();
        const backdrop = backdropRef.current;
        if (photo) photo.style.transform = `translateY(${y}px) scale(${1 - Math.min(Math.abs(y) / 2000, 0.15)})`;
        if (!backdrop) return;
        backdrop.style.transition = "none";
        backdrop.style.opacity = String(1 - Math.min(Math.abs(y) / FADE_DISTANCE, 1) / 2);
    };

    const putBack = () => {
        backdropRef.current?.removeAttribute("style");
        const photo = getPhoto();
        if (!photo) return;
        const from = photo.style.transform;
        photo.style.transform = "";
        if (getAnimations()) photo.animate({ transform: [from, "none"] }, { duration: RETURN_MS, easing: EASING_BASE });
    };

    const onPointerDown = (event: PointerEvent<HTMLElement>) => {
        // Второй палец: это увеличение, а не смахивание
        if (pullRef.current) {
            if (pullRef.current.isPulling) putBack();
            pullRef.current = null;
            return;
        }
        if (event.pointerType === "mouse" || isZoomed || !event.isPrimary || event.target instanceof HTMLVideoElement) return;
        pullRef.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            isPulling: false,
            lastY: event.clientY,
            lastTime: event.timeStamp,
            velocity: 0,
        };
    };

    const onPointerMove = (event: PointerEvent<HTMLElement>) => {
        const pull = pullRef.current;
        if (pull?.id !== event.pointerId) return;

        const dx = event.clientX - pull.x;
        const dy = event.clientY - pull.y;
        if (!pull.isPulling) {
            if (Math.abs(dy) < START_DISTANCE || Math.abs(dy) < Math.abs(dx)) return;
            pull.isPulling = true;
            event.currentTarget.setPointerCapture(event.pointerId);
        }

        const elapsed = event.timeStamp - pull.lastTime;
        if (elapsed > 0) pull.velocity = (event.clientY - pull.lastY) / elapsed;
        pull.lastY = event.clientY;
        pull.lastTime = event.timeStamp;
        move(dy);
    };

    const onPointerUp = (event: PointerEvent<HTMLElement>) => {
        const pull = pullRef.current;
        if (pull?.id !== event.pointerId) return;
        pullRef.current = null;
        if (!pull.isPulling) return;

        const dy = pull.lastY - pull.y;
        const isFlick = event.timeStamp - pull.lastTime < FLICK_PAUSE_MS
            && pull.velocity * Math.sign(dy) > CLOSE_VELOCITY;
        // Браузер забрал движение себе (pointercancel): человек ничего не отпускал
        if (event.type === "pointerup" && (Math.abs(dy) > CLOSE_DISTANCE || isFlick)) onClose();
        else putBack();
    };

    return { isZoomed, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
}
