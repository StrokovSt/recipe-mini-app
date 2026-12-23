import clsx from "clsx";
import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { RecipeImportSummary } from "@recipe/common";

import { getHost } from "@/entities/recipe";
import FormIcon from "@/shared/assets/icons/icon-form.svg?react";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { EASING_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";
import { getErrorMessage } from "@/shared/lib/errors";

import styles from "./ImportingItem.module.scss";

const RESIZE_MS = 300;
const ICONS = { url: LinkIcon, image: ImageIcon, text: FormIcon };

interface ImportingItemProps {
    item: RecipeImportSummary;
    // Только для ошибки: распознать ту же ссылку ещё раз (фото и текст на сервере не хранятся, для них повтора нет)
    onRetry?: (url: string) => void;
    // Повтор недоступен, пока идёт другое распознавание или исчерпан лимит
    retryDisabled?: boolean;
    onDismiss?: (id: string) => void;
}

// Рецепт, который распознаётся на сервере: строка как у черновика. Видна и после перезагрузки страницы.
// Когда распознавание закончится, на её месте появится сам черновик. Ошибка остаётся, пока её не закроют
export const ImportingItem = (props: ImportingItemProps) => {
    const { item, onRetry, retryDisabled, onDismiss } = props;
    const { t } = useTranslation(["recipeForm", "common"]);
    const isFailed = item.status === "failed";
    const Icon = ICONS[item.kind];
    // Откуда рецепт: сайт из ссылки (у поста из Telegram — ссылка на пост, если есть), иначе фото или текст
    const fallback = item.kind === "text" ? t("import.textSource") : t("import.photoSource");
    const from = item.sourceUrl ? getHost(item.sourceUrl) ?? item.sourceUrl : fallback;

    // «Распознаём» сменилось ошибкой с кнопками: строка вырастает до них плавно, а не подталкивает черновики рывком
    const itemRef = useRef<HTMLElement>(null);
    const shownRef = useRef({ isFailed, height: 0 });
    useLayoutEffect(() => {
        const node = itemRef.current;
        if (!node) return;
        const previous = shownRef.current;
        const height = node.offsetHeight;
        shownRef.current = { isFailed, height };
        if (previous.isFailed === isFailed || !getAnimations()) return;

        const options = { duration: RESIZE_MS, easing: EASING_BASE };
        node.animate({ height: [`${previous.height}px`, `${height}px`], overflow: ["hidden", "hidden"] }, options);
        node.querySelectorAll(":scope > :not(svg)").forEach(text => text.animate({ opacity: [0, 1] }, options));
    });

    return (
        <article ref={itemRef} className={clsx(styles.item, isFailed && styles.failed)} aria-busy={!isFailed}>
            <Icon className={styles.icon} aria-hidden />
            <p className={styles.title}>{isFailed ? getErrorMessage(item.errorCode ?? undefined) : t("import.loading")}</p>
            <p className={styles.subtitle}>{from}</p>

            {isFailed && (
                <div className={styles.actions}>
                    {item.kind === "url" && onRetry && (
                        <button type="button" className={styles.action} disabled={retryDisabled} onClick={() => onRetry(item.sourceUrl)}>
                            {t("import.retry")}
                        </button>
                    )}
                    {onDismiss && (
                        <button type="button" className={styles.action} onClick={() => onDismiss(item.id)}>
                            {t("import.dismiss")}
                        </button>
                    )}
                </div>
            )}
        </article>
    );
};
