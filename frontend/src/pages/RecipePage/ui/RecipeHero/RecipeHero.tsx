import clsx from "clsx";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";

import type { RecipeSourceInfo } from "@/entities/recipe";
import { RecipeVideo } from "@/entities/recipe/ui/RecipeVideo/RecipeVideo";
import { FULL_IMAGE_WIDTH, getImageUrl } from "@/shared/lib/image";

import { SourceBadge } from "../SourceBadge/SourceBadge";

import styles from "./RecipeHero.module.scss";

export interface RecipeHeroProps {
    ref?: Ref<HTMLDivElement>;
    title: string;
    // Обложка с карточки, из которой открыли рецепт: она уже загружена и видна, пока качается большая
    placeholder?: string;
    imageUrl?: string;
    videoUrl?: string;
    onVideoError?: () => void;
    // Ролик YouTube, вместо видеофайла
    youtubeId?: string;
    shorts?: boolean;
    source?: RecipeSourceInfo | null;
    // Картинка внутри статьи (режим чтения), а не обложка страницы
    isInline?: boolean;
    // Сама кнопка с фото: из неё фото вырастает на весь экран
    onImageClick: (button: HTMLElement) => void;
}

// Обложка во всю ширину экрана от самого верха, полупрозрачная шапка лежит поверх неё.
// Есть видео или ролик YouTube — превью с кнопкой ▶ (фото служит заставкой), иначе фото, которое по тапу
// открывается на весь экран. Внизу слева плашка источника со ссылкой на оригинал
export function RecipeHero(props: RecipeHeroProps) {
    const { ref, title, placeholder, imageUrl, videoUrl, youtubeId, source, isInline, onImageClick } = props;
    const { t } = useTranslation("recipe");

    if (!imageUrl && !videoUrl && !youtubeId) return null;

    const cover = imageUrl && getImageUrl(imageUrl, FULL_IMAGE_WIDTH);

    return (
        <div
            ref={ref}
            className={clsx(styles.hero, isInline && styles.inline)}
            // Обложка с карточки прилетает только в страницу
            data-recipe-cover={!isInline || undefined}
            style={placeholder ? { backgroundImage: `url("${placeholder}")` } : undefined}
        >
            {videoUrl || youtubeId ? (
                <RecipeVideo
                    url={videoUrl}
                    youtubeId={youtubeId}
                    shorts={props.shorts}
                    poster={cover}
                    className={styles.media}
                    onError={props.onVideoError}
                />
            ) : (
                <button type="button" className={styles.media} aria-label={t("openPhoto")} onClick={(event) => onImageClick(event.currentTarget)}>
                    <img src={cover} alt={title} className={styles.image} />
                </button>
            )}

            {source && <SourceBadge source={source} className={styles.badge} />}
        </div>
    );
}
