import { m } from "motion/react";
import { type SyntheticEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { TRANSITION_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";
import { Message } from "@/shared/ui/Message";
import { CatFrame } from "@/shared/ui/RecipeCat";

import { DEFAULT_LOADER, type LoaderName } from "../config/loaders";
import { getLoaderPoster, getLoaderSrc } from "../lib/getLoaderSrc";

import styles from "./Spinner.module.scss";

interface SpinnerProps {
    // Подпись под котиком, например «Распознаём рецепт…»
    label?: string;
    description?: string;
    // Через сколько мс показать котика. Быстрая загрузка проходит без него, иначе он мелькает на долю секунды.
    // 0 — сразу, например когда пользователь сам запустил долгое действие
    delay?: number;
    // Какой котик: обычный или, например, с лупой при распознавании рецепта
    loader?: LoaderName;
    // На месте содержимого (по центру родителя с заданной высотой), а не по центру экрана поверх всего
    inline?: boolean;
}

const DEFAULT_DELAY = 300;

const HIDDEN = { opacity: 0, transform: "translateY(5px)" };
const VISIBLE = { opacity: 1, transform: "translateY(0)" };

// В обоих форматах кот подносит лупу к глазу на 1,2 секунды. Привязываем блик
// к кадрам ролика, чтобы он не сработал на постере или при задержке загрузки.
function syncLens({ currentTarget }: SyntheticEvent<HTMLVideoElement>) {
    const time = currentTarget.currentTime;
    currentTarget.toggleAttribute("data-lens-up", time >= 1.2 && time < 2.9);
}

export function Spinner(props: SpinnerProps) {
    const { label, description, delay = DEFAULT_DELAY, loader = DEFAULT_LOADER, inline = false } = props;
    const { t } = useTranslation();
    const [isVisible, setIsVisible] = useState(delay === 0);

    useEffect(() => {
        if (delay === 0) return;
        const timer = setTimeout(() => setIsVisible(true), delay);
        return () => clearTimeout(timer);
    }, [delay]);

    if (!isVisible) return null;

    const illustration = (
        <CatFrame key={loader} scene={loader === "cat" ? "read" : "inspect"}>
            {getAnimations() ? (
                <video
                    src={getLoaderSrc(loader)}
                    poster={getLoaderPoster(loader)}
                    autoPlay
                    loop
                    muted
                    playsInline
                    onTimeUpdate={loader === "catMagnifier" ? syncLens : undefined}
                    aria-hidden
                />
            ) : (
                <img src={getLoaderPoster(loader)} alt="" />
            )}
            {loader === "catMagnifier" && <span aria-hidden className={styles.shine} />}
        </CatFrame>
    );

    const content = (
        <m.div
            className={inline ? styles.inline : styles.overlay}
            initial={HIDDEN}
            animate={VISIBLE}
            exit={HIDDEN}
            transition={TRANSITION_BASE}
        >
            <Message illustration={illustration} title={label ?? t("loading")} text={description} />
        </m.div>
    );

    if (inline) return content;

    // По центру экрана: портал в body, чтобы fixed не зависел от transform/filter анимаций страницы
    return createPortal(content, document.body);
}
