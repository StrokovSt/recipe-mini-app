import { useIsPresent } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";

import { STILLS } from "../config/stills";
import type { CatScene } from "../engine";
import { isCatLive, requestCat } from "../model/catStore";

import styles from "./Cat.module.scss";

interface CatProps {
    scene: CatScene;
    // Загрузка поверх страницы: важнее сообщения, которое лежит под ней
    isMain?: boolean;
    // Родитель — открытка: картинка за котиком и бумага под текстом. Без неё за котиком облака
    hasCard?: boolean;
    // Сидит на странице просто так, ничего не загружая: с неё уходят — тает вместе с ней, и следующая его не ждёт
    isQuiet?: boolean;
}

// Место для котика. Сам он один на всё приложение и приходит сюда, пока место на экране.
// Когда живого котика нет (анимации выключены, нет WebGL2, модель ещё качается), здесь его картинка
export function Cat({ scene, isMain = false, hasCard = false, isQuiet = false }: CatProps) {
    const placeRef = useRef<HTMLSpanElement>(null);
    // Страница или сообщение уже гаснет: котик здесь больше не нужен
    const isPresent = useIsPresent();
    const [isStill, setIsStill] = useState(() => !isCatLive());

    useLayoutEffect(() => {
        if (!isPresent || !placeRef.current) return;
        return requestCat({ place: placeRef.current, scene, isMain, hasCard, isQuiet, onStill: setIsStill });
    }, [isPresent, scene, isMain, hasCard, isQuiet]);

    return (
        <>
            {hasCard && isStill && <span data-card-paper />}
            <span ref={placeRef} className={styles.place} data-cat={scene}>
                {!hasCard && <span className={styles.wind} aria-hidden />}
                {isStill && <img alt="" src={STILLS[scene]} />}
            </span>
        </>
    );
}
