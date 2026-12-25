import { type RefObject, useLayoutEffect, useRef, useState } from "react";

import { playWave } from "../lib/playWave";
import { getClapPoint, isCatCrumbling, isCatLeaving, subscribeCat } from "./catStore";

// За столько после хлопка книжки котик рассыпается: раньше содержимое проступало бы сквозь него
const CRUMBLE_MS = 240;

// Скрыто ли содержимое на том месте, откуда уходит котик. Оно ждёт, пока котик захлопнет книжку и рассыплется:
// волна от хлопка идёт дальше по экрану и открывает содержимое (contentRef). isBusy — ещё идёт загрузка.
// Дальше содержимое больше не прячется, даже если котик придёт и уйдёт снова
export function useAfterCat(isBusy: boolean, contentRef: RefObject<HTMLElement | null>) {
    const [isWaiting, setIsWaiting] = useState(() => isBusy || isCatLeaving() || isCatCrumbling());
    const isHidden = isBusy || isWaiting;
    const wasHiddenRef = useRef(isHidden);

    useLayoutEffect(() => {
        if (isBusy) return setIsWaiting(true);

        // К этому моменту новое содержимое уже попросило котика остаться, если он ему нужен
        setIsWaiting(isCatLeaving() || isCatCrumbling());
        let timer: ReturnType<typeof setTimeout> | undefined;
        // Страница открылась сразу после хлопка (sayGoodbye)
        if (isCatCrumbling()) timer = setTimeout(() => setIsWaiting(false), CRUMBLE_MS);
        const unsubscribe = subscribeCat(() => {
            if (!isCatLeaving()) timer = setTimeout(() => setIsWaiting(false), getClapPoint() ? CRUMBLE_MS : 0);
        });
        return () => {
            clearTimeout(timer);
            unsubscribe();
        };
    }, [isBusy]);

    useLayoutEffect(() => {
        const point = wasHiddenRef.current && !isHidden ? getClapPoint() : null;
        wasHiddenRef.current = isHidden;
        if (point && contentRef.current) playWave(contentRef.current, point);
    }, [isHidden, contentRef]);

    return isHidden;
}
