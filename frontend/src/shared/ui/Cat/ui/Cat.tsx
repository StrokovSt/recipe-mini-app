import clsx from "clsx";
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
    // За котиком арка в тон странице, как в сообщениях, а не облака
    hasArch?: boolean;
}

// Место для котика. Сам он один на всё приложение и приходит сюда, пока место на экране.
// Когда живого котика нет (анимации выключены, нет WebGL2, модель ещё качается), здесь его картинка
export function Cat({ scene, isMain = false, hasArch = false }: CatProps) {
    const placeRef = useRef<HTMLSpanElement>(null);
    // Страница или сообщение уже гаснет: котик здесь больше не нужен
    const isPresent = useIsPresent();
    const [isStill, setIsStill] = useState(() => !isCatLive());

    useLayoutEffect(() => {
        if (!isPresent || !placeRef.current) return;
        return requestCat({ place: placeRef.current, scene, isMain, hasArch, onStill: setIsStill });
    }, [isPresent, scene, isMain, hasArch]);

    return (
        <span ref={placeRef} className={clsx(styles.place, hasArch && styles.withArch)} data-cat={scene}>
            {hasArch ? isStill && <span data-arch /> : <span className={styles.wind} aria-hidden />}
            {isStill && <img alt="" src={STILLS[scene]} />}
        </span>
    );
}
