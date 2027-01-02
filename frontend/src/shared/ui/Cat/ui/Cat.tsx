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
}

// Место для котика. Он сидит прямо в нём и появляется, двигается и исчезает вместе со своей карточкой.
// Живой котик один на всё приложение: когда он занят в другом месте или его нет (анимации выключены, нет WebGL2,
// модель ещё качается), здесь его картинка
export function Cat({ scene, isMain = false, hasCard = false }: CatProps) {
    const placeRef = useRef<HTMLSpanElement>(null);
    // Карточка уже гаснет: котик остаётся в ней до конца, но нового места не займёт
    const isPresent = useIsPresent();
    const [isStill, setIsStill] = useState(() => !isCatLive());

    useLayoutEffect(() => {
        if (!placeRef.current) return;
        return requestCat({ place: placeRef.current, scene, isMain, isClosing: !isPresent, onStill: setIsStill });
    }, [isPresent, scene, isMain]);

    return (
        <>
            {hasCard && <span className={styles.card} data-card-paper aria-hidden />}
            <span ref={placeRef} className={styles.place} data-cat={scene}>
                {!hasCard && <span className={styles.wind} aria-hidden />}
                {isStill && <img alt="" src={STILLS[scene]} />}
            </span>
        </>
    );
}
