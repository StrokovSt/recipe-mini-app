import clsx from "clsx";
import { useTranslation } from "react-i18next";

import type { RecipeImportSummary } from "@recipe/common";

import { getHost } from "@/entities/recipe";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import { getErrorMessage } from "@/shared/lib/errors";

import styles from "./ImportingItem.module.scss";

interface ImportingItemProps {
    item: RecipeImportSummary;
    // Только для ошибки: распознать ту же ссылку ещё раз (для фото не бывает — фото на сервере не хранится)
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
    // Откуда рецепт: сайт из ссылки (у поста из Telegram — ссылка на пост, если есть), иначе фото или текст
    const fallback = item.kind === "text" ? t("import.textSource") : t("import.photoSource");
    const from = item.sourceUrl ? getHost(item.sourceUrl) ?? item.sourceUrl : fallback;

    return (
        <article className={clsx(styles.item, isFailed && styles.failed)} aria-busy={!isFailed}>
            <ImageIcon className={styles.icon} aria-hidden />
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
