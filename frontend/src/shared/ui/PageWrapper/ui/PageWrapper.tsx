import clsx from "clsx";
import { m } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { TRANSITION_PAGE } from "@/shared/config/animation";
import { getSavedScroll, saveScroll } from "@/shared/lib/scroll";
import { finishHandedOffLoading, useIsLoaderShown } from "@/shared/ui/GlobalLoader";

import { markFirstPageShown } from "../model/firstPageShown";

import styles from "./PageWrapper.module.scss";

interface PageWrapperProps {
    children: ReactNode;
    header?: ReactNode;
    book?: boolean;
    className?: string;
    // Компьютер: ширина колонки контента. narrow — формы, настройки, сообщения; wide — сетки и рецепт.
    // Без неё контент на всю ширину (главная с лентой рецептов)
    width?: "narrow" | "wide";
}

// transform строкой, а не y: так motion отдаёт анимацию браузеру (WAAPI) и она идёт мимо основного потока
const HIDDEN = { opacity: 0, transform: "translateY(8px)" };
const VISIBLE = { opacity: 1, transform: "translateY(0px)", transitionEnd: { transform: "none" } };

// Анимируется только контент: шапка при переходах стоит на месте, как footer.
// Пока котик на экране или гаснет, контент ждёт скрытым и всплывает после него
export function PageWrapper(props: PageWrapperProps) {
    const { children, header, className, width } = props;
    const isLoaderShown = useIsLoaderShown();
    const contentRef = useRef<HTMLDivElement>(null);
    const { key } = useLocation();

    // Один раз при появлении страницы: вернулись «Назад» — встаём туда, где ушли.
    // Функция в useState, чтобы ref не перезапускался при каждой отрисовке
    const [restoreScroll] = useState(() => (node: HTMLElement | null) => {
        if (node) node.scrollTop = getSavedScroll(key);
    });

    // Страница отрисовалась: котик, переданный с прошлой страницы (например, после распознавания), уходит
    useEffect(() => {
        finishHandedOffLoading();
    }, []);

    // Котик ушёл и картинки контента загрузились: даём знать, что можно грузить второстепенное
    useEffect(() => {
        if (isLoaderShown || !contentRef.current) return;
        // На главной достаточно первой приоритетной обложки. Медленное фото ниже не держит заставку.
        const priority = contentRef.current.querySelector<HTMLImageElement>('img[fetchpriority="high"]');
        const images = priority ? [priority] : [...contentRef.current.querySelectorAll("img")].filter((image) => image.loading !== "lazy");
        Promise.all(images.map((image) => image.decode().catch(() => undefined))).then(markFirstPageShown);
    }, [isLoaderShown]);

    return (
        <main
            ref={restoreScroll}
            className={clsx(styles.wrapper, props.book && styles.book, className)}
            onScroll={(event) => saveScroll(key, event.currentTarget.scrollTop)}
        >
            {header}
            {props.book && (
                <div className={styles.margin} aria-hidden="true" lang="ja">
                    家庭料理の記録<span>心</span>
                </div>
            )}
            <m.div
                ref={contentRef}
                className={clsx(styles.content, width && styles[width])}
                initial={HIDDEN}
                animate={isLoaderShown ? HIDDEN : VISIBLE}
                exit={HIDDEN}
                transition={TRANSITION_PAGE}
            >
                {children}
            </m.div>
        </main>
    );
}
