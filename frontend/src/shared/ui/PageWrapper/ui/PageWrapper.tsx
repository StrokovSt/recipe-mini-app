import clsx from "clsx";
import { m, PresenceContext } from "motion/react";
import { type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { TRANSITION_PAGE } from "@/shared/config/animation";
import { focusPage, rememberLink } from "@/shared/lib/focus";
import { getSavedScroll, saveScroll } from "@/shared/lib/scroll";
import { useAfterCat } from "@/shared/ui/Cat";
import { finishHandedOffLoading, useIsLoaderShown } from "@/shared/ui/GlobalLoader";

import { markFirstPageShown } from "../model/firstPageShown";
import { PageCoveredContext, PageShownContext } from "../model/pageShown";

import styles from "./PageWrapper.module.scss";

interface PageWrapperProps {
    children: ReactNode;
    // Название вкладки браузера, его же читает экранный диктор. Без него вкладка называется просто Kokoro
    title?: string;
    header?: ReactNode;
    book?: boolean;
    className?: string;
    // Компьютер: ширина колонки контента. wide — формы и сетки, overview — рецепт, профиль, настройки и о приложении.
    // Без неё контент на всю ширину (главная с лентой рецептов)
    width?: "wide" | "overview";
    // Компьютер: страница ровно по высоте экрана и не прокручивается, прокрутка внутри её блоков
    fill?: boolean;
}

const APP_NAME = "Kokoro";

// transform строкой, а не y: так motion отдаёт анимацию браузеру (WAAPI) и она идёт мимо основного потока
const HIDDEN = { opacity: 0, transform: "translateY(8px)" };
const VISIBLE = { opacity: 1, transform: "translateY(0px)", transitionEnd: { transform: "none" } };
// Прежняя страница уходит быстро и на месте, новая появляется спокойно: иначе между ними экран успевал побыть пустым
const LEAVING = { opacity: 0, transition: { duration: 0.09, ease: "easeIn" as const } };

// Анимируется только контент: шапка при переходах стоит на месте, как footer.
// Пока идёт загрузка, контент ждёт скрытым. Открывает его волна от хлопка книжки: от неё же рассыпается котик
export function PageWrapper(props: PageWrapperProps) {
    const { children, title, header, className, width } = props;
    const pageRef = useRef<HTMLElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    // На телефоне обложка рецепта шире контента, до краёв экрана: волна открывает всю страницу, иначе края показались бы раньше
    const revealRef = props.book ? contentRef : pageRef;
    const isHidden = useAfterCat(useIsLoaderShown(), revealRef);
    const { key } = useLocation();
    // initial: false — страница показана сразу, без анимации, и о её конце motion не сообщит
    const presence = useContext(PresenceContext);
    const [isShown, setIsShown] = useState(presence?.initial === false && !isHidden);

    // Один раз при появлении страницы: вернулись «Назад» — встаём туда, где ушли.
    // Функция в useState, чтобы ref не перезапускался при каждой отрисовке
    const [restoreScroll] = useState(() => (node: HTMLElement | null) => {
        pageRef.current = node;
        if (node) node.scrollTop = getSavedScroll(key);
    });

    useEffect(() => {
        document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
        return () => {
            document.title = APP_NAME;
        };
    }, [title]);

    useEffect(() => {
        if (pageRef.current) focusPage(pageRef.current, key);
    }, [key]);

    // Страница отрисовалась: котик, переданный с прошлой страницы (например, после распознавания), уходит
    useEffect(() => {
        finishHandedOffLoading();
    }, []);

    // Котик ушёл и картинки контента загрузились: даём знать, что можно грузить второстепенное
    useEffect(() => {
        if (isHidden || !contentRef.current) return;
        // На главной достаточно первой приоритетной обложки. Медленное фото ниже не держит заставку.
        const priority = contentRef.current.querySelector<HTMLImageElement>('img[fetchpriority="high"]');
        const images = priority ? [priority] : [...contentRef.current.querySelectorAll("img")].filter((image) => image.loading !== "lazy");
        Promise.all(images.map((image) => image.decode().catch(() => undefined))).then(markFirstPageShown);
    }, [isHidden]);

    return (
        <main
            ref={restoreScroll}
            aria-label={title}
            tabIndex={-1}
            className={clsx(styles.wrapper, isHidden && styles.covered, props.book && styles.book, props.fill && styles.fill, className)}
            onScroll={(event) => saveScroll(key, event.currentTarget.scrollTop)}
            onClick={(event) => rememberLink(key, event)}
        >
            <PageShownContext value={isShown}>
                {header}
                <m.div
                    ref={contentRef}
                    className={clsx(styles.content, width && styles[width])}
                    initial={HIDDEN}
                    animate={isHidden ? HIDDEN : VISIBLE}
                    exit={LEAVING}
                    transition={TRANSITION_PAGE}
                    onAnimationComplete={(target) => {
                        if (target !== VISIBLE) return;
                        // Контент ещё открывает волна от котика: ждём и её
                        const waves = revealRef.current?.getAnimations() ?? [];
                        Promise.allSettled(waves.map(({ finished }) => finished)).then(() => setIsShown(true));
                    }}
                >
                    <PageCoveredContext value={isShown && isHidden}>{children}</PageCoveredContext>
                </m.div>
            </PageShownContext>
        </main>
    );
}
