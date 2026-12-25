import clsx from "clsx";
import { m, PresenceContext } from "motion/react";
import { type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { TRANSITION_PAGE } from "@/shared/config/animation";
import { focusPage, rememberLink } from "@/shared/lib/focus";
import { getSavedScroll, saveScroll } from "@/shared/lib/scroll";
import { useAfterCat } from "@/shared/ui/Cat";
import { finishHandedOffLoading, useIsLoaderShown } from "@/shared/ui/GlobalLoader";

import { markFirstPageShown } from "../model/firstPageShown";
import { type PageDirection, PageDirectionContext } from "../model/pageDirection";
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

// Страница приезжает с той стороны, где в меню её кнопка, а прежняя уступает ей место
const ENTER_SHIFT = 44;
const LEAVE_SHIFT = -26;
const getShifted = ({ axis, sign }: PageDirection, shift: number) => ({ opacity: 0, transform: `translate${axis}(${shift * sign}px)` });
const getArrived = ({ axis }: PageDirection) => ({ ...VISIBLE, transform: `translate${axis}(0px)` });
const TRANSITION_ARRIVE = {
    opacity: { duration: 0.22, ease: "easeOut" as const },
    transform: { duration: 0.34, ease: [0.22, 0.8, 0.3, 1] as const },
};

// Прежняя страница уходит быстро, новая появляется спокойно: иначе между ними экран успевал побыть пустым.
// Функция, а не значение: сторону уходящая страница узнаёт только при уходе, через custom у AnimatePresence
const VARIANTS = {
    leaving: (direction: PageDirection | null) => ({
        ...(direction ? getShifted(direction, LEAVE_SHIFT) : { opacity: 0 }),
        transition: { duration: 0.09, ease: "easeIn" as const },
    }),
};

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

    // Под котиком страница не едет: её откроет волна от хлопка
    const direction = useContext(PageDirectionContext);
    const [arrival] = useState(isHidden || isShown ? null : direction);
    const [visible] = useState(arrival ? getArrived(arrival) : VISIBLE);
    // Короткая страница, пока едет снизу, вылезала бы за край, и на миг появлялась бы полоса прокрутки
    const [isShort, setIsShort] = useState(false);
    useLayoutEffect(() => {
        const page = pageRef.current;
        if (page && arrival?.axis === "Y") setIsShort(page.scrollHeight - page.clientHeight <= ENTER_SHIFT);
    }, [arrival]);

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
            className={clsx(styles.wrapper, isHidden && styles.covered, isShort && !isShown && styles.arriving, props.book && styles.book, props.fill && styles.fill, className)}
            onScroll={(event) => saveScroll(key, event.currentTarget.scrollTop)}
            onClick={(event) => rememberLink(key, event)}
        >
            <PageShownContext value={isShown}>
                {header}
                <m.div
                    ref={contentRef}
                    className={clsx(styles.content, width && styles[width])}
                    variants={VARIANTS}
                    initial={arrival ? getShifted(arrival, ENTER_SHIFT) : HIDDEN}
                    animate={isHidden ? HIDDEN : visible}
                    exit="leaving"
                    transition={arrival && !isShown ? TRANSITION_ARRIVE : TRANSITION_PAGE}
                    onAnimationComplete={(target) => {
                        if (target !== visible) return;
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
