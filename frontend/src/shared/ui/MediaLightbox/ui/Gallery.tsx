import clsx from "clsx";
import { type MouseEvent, type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { getAnimations } from "@/shared/lib/animations";
import { IconButton } from "@/shared/ui/Buttons";

import { flyPhoto } from "../lib/flyPhoto";
import { usePullToClose } from "../lib/usePullToClose";
import { Photo } from "./Photo";

import styles from "./MediaLightbox.module.scss";

export interface MediaItem {
    url: string;
    type: "image" | "video";
}

interface GalleryProps {
    isOpen: boolean;
    media: MediaItem[];
    index: number;
    thumbs?: RefObject<HTMLElement | null>;
    backdropRef: RefObject<HTMLDivElement | null>;
    onClose: () => void;
    onChange: (index: number) => void;
}

// Содержимое окна. Есть на странице, пока окно открыто или закрывается, поэтому каждый раз начинает заново
export function Gallery(props: GalleryProps) {
    const { isOpen, media, index, thumbs, backdropRef, onClose, onChange } = props;
    const { t } = useTranslation();
    const trackRef = useRef<HTMLDivElement>(null);
    const openedIndexRef = useRef(index);
    // Куда едет лента после кнопки: второе быстрое нажатие считает от этого фото, а не от того, что ещё на экране
    const targetRef = useRef<number | null>(null);

    const getThumb = (item: number) => thumbs?.current?.querySelectorAll("img")[item];
    const getPhoto = () => trackRef.current?.children[index]?.querySelector<HTMLElement>("[data-photo], video");
    const { isZoomed, handlers } = usePullToClose({ getPhoto, backdropRef, onClose });

    useLayoutEffect(() => {
        if (isOpen) {
            // Окно попадает на страницу чуть позже своего содержимого, до отрисовки на экране
            queueMicrotask(() => {
                const track = trackRef.current;
                if (!track) return;
                track.scrollLeft = index * track.clientWidth;
                const photo = getPhoto();
                if (photo) flyPhoto(photo, getThumb(index), "open");
            });
            return;
        }

        backdropRef.current?.removeAttribute("style");
        const photo = getPhoto();
        const thumb = getThumb(index);
        // Долистали до другого фото: его миниатюра могла остаться за краем ленты
        if (index !== openedIndexRef.current) thumb?.scrollIntoView({ block: "nearest", inline: "nearest" });
        if (photo) flyPhoto(photo, thumb, "close");
        // Только открытие и закрытие: номер фото берём какой есть в этот момент
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const showItem = (item: number) => {
        const track = trackRef.current;
        if (!track || item < 0 || item >= media.length) return;
        targetRef.current = item;
        track.scrollTo({ left: item * track.clientWidth, behavior: getAnimations() ? "smooth" : "auto" });
    };
    const shift = (step: number) => showItem((targetRef.current ?? index) + step);

    const scrollHandler = () => {
        const track = trackRef.current;
        if (!track || !isOpen) return;
        const shown = Math.round(track.scrollLeft / track.clientWidth);
        if (shown === targetRef.current) targetRef.current = null;
        if (shown !== index && media[shown]) onChange(shown);
    };

    // Фокус после открытия бывает на самом окне, а не на его содержимом, поэтому слушаем всю страницу
    useEffect(() => {
        const keyDownHandler = (event: KeyboardEvent) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            shift(event.key === "ArrowLeft" ? -1 : 1);
        };
        window.addEventListener("keydown", keyDownHandler);
        return () => window.removeEventListener("keydown", keyDownHandler);
    });

    // Закрываем только по пустому месту: клики по картинке, видео и кнопкам сюда не считаются
    const clickHandler = (event: MouseEvent<HTMLDivElement>) => {
        if (event.target instanceof Element && !event.target.closest("[data-photo], video, button")) onClose();
    };

    return (
        <div
            className={styles.gallery}
            data-closing={!isOpen || undefined}
            onClick={clickHandler}
        >
            <div
                ref={trackRef}
                // Без этого браузер ставит на прокручиваемую ленту фокус по Tab
                tabIndex={-1}
                className={clsx(styles.track, isZoomed && styles.zoomed)}
                onScroll={scrollHandler}
                onTouchStart={() => { targetRef.current = null; }}
                {...handlers}
            >
                {media.map((item, itemIndex) => (
                    <div key={`${itemIndex}:${item.url}`} className={styles.slide} aria-hidden={itemIndex !== index || undefined}>
                        {item.type === "video" ? (
                            <video src={item.url} className={styles.video} controls autoPlay playsInline />
                        ) : (
                            <Photo url={item.url} thumb={getThumb(itemIndex)} isNear={Math.abs(itemIndex - index) <= 1} />
                        )}
                    </div>
                ))}
            </div>

            <IconButton
                icon="close"
                round
                type="button"
                className={styles.close}
                aria-label={t("close")}
                onClick={onClose}
            />

            {index > 0 && (
                <IconButton
                    icon="back"
                    round
                    type="button"
                    className={clsx(styles.nav, styles.prev)}
                    aria-label={t("prev")}
                    onClick={() => shift(-1)}
                />
            )}

            {index < media.length - 1 && (
                <IconButton
                    icon="forward"
                    round
                    type="button"
                    className={clsx(styles.nav, styles.next)}
                    aria-label={t("next")}
                    onClick={() => shift(1)}
                />
            )}

            {media.length > 1 && (
                <div className={styles.dots}>
                    {media.map((item, itemIndex) => (
                        <button
                            key={`${itemIndex}:${item.url}`}
                            type="button"
                            className={clsx(styles.dot, itemIndex === index && styles.dotActive)}
                            aria-label={String(itemIndex + 1)}
                            aria-current={itemIndex === index || undefined}
                            onClick={() => showItem(itemIndex)}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
