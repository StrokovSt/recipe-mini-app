import { m } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { LOADER_DELAY, TRANSITION_BASE } from "@/shared/config/animation";
import { type CatScene, isCatReplaced, isCatShown } from "@/shared/ui/Cat";
import { Message } from "@/shared/ui/Message";

import styles from "./Spinner.module.scss";

interface SpinnerProps {
    // Чем занят котик. По умолчанию читает
    scene?: CatScene;
    // Подпись под котиком, например «Распознаём рецепт…»
    label?: string;
    description?: string;
    // Через сколько мс показать котика. Быстрая загрузка проходит без него, иначе он мелькает на долю секунды.
    // 0 — сразу, например когда пользователь сам запустил долгое действие
    delay?: number;
    // На месте содержимого (по центру родителя с заданной высотой), а не по центру экрана поверх всего
    inline?: boolean;
    // Внутри карточки, как распознавание рецепта: котик без своей открытки
    isInCard?: boolean;
}

const HIDDEN = { opacity: 0, transform: "translateY(5px)" };
const VISIBLE = { opacity: 1, transform: "translateY(0)" };
// Быстро: место загрузки сразу займёт страница или новый текст
const LEAVING = { opacity: 0, transition: { duration: 0.09, ease: "easeIn" as const } };

export function Spinner({ scene = "read", label, description, delay = LOADER_DELAY, inline = false, isInCard }: SpinnerProps) {
    const { t } = useTranslation();
    // Котик уже на экране, например с ошибкой, и нажали «Повторить»: он берётся за книжку сразу
    const [isVisible, setIsVisible] = useState(() => delay === 0 || isCatShown());

    const [isInstant] = useState(isCatReplaced);

    useEffect(() => {
        if (isVisible) return;
        const timer = setTimeout(() => setIsVisible(true), delay);
        return () => clearTimeout(timer);
    }, [delay, isVisible]);

    if (!isVisible) return null;

    const content = (
        <m.div
            className={inline ? styles.inline : styles.overlay}
            initial={isInstant ? false : HIDDEN}
            animate={VISIBLE}
            exit={LEAVING}
            transition={TRANSITION_BASE}
        >
            <Message illustration={scene} title={label ?? t("loading")} text={description} isOverlay={!inline} isInCard={isInCard} />
        </m.div>
    );

    if (inline) return content;

    // По центру экрана: портал в body, чтобы fixed не зависел от transform/filter анимаций страницы
    return createPortal(content, document.body);
}
