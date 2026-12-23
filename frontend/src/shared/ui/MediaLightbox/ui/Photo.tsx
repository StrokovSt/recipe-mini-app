import clsx from "clsx";
import { type CSSProperties, useState } from "react";
import { useTranslation } from "react-i18next";

import SpinnerIcon from "@/shared/assets/spinner.svg?react";
import { FULL_IMAGE_WIDTH, getImageUrl } from "@/shared/lib/image";

import styles from "./MediaLightbox.module.scss";

interface PhotoProps {
    url: string;
    // Миниатюра с этой же картинкой: она уже загружена, по ней известны пропорции, и её видно, пока качается большая
    thumb?: HTMLImageElement | null;
    isNear: boolean;
}

// Фото на весь экран. Пока большая копия качается, видна миниатюра и кружок загрузки
export function Photo({ url, thumb, isNear }: PhotoProps) {
    const { t } = useTranslation();
    const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");
    const [preview] = useState(() => (thumb?.naturalWidth ? { src: thumb.currentSrc, ratio: thumb.naturalWidth / thumb.naturalHeight } : null));
    const [ratio, setRatio] = useState(preview?.ratio);

    return (
        <div
            className={clsx(styles.photo, !ratio && styles.unknown)}
            data-photo
            // Миниатюра остаётся и под загруженным фото: оно проявляется поверх неё, а не поверх пустоты
            style={{ "--ratio": ratio, backgroundImage: preview ? `url("${preview.src}")` : undefined } as CSSProperties}
        >
            <img
                src={getImageUrl(url, FULL_IMAGE_WIDTH)}
                alt=""
                draggable={false}
                loading={isNear ? "eager" : "lazy"}
                className={styles.image}
                data-loaded={state === "loaded" || undefined}
                onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
                    if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight);
                    setState("loaded");
                }}
                onError={() => setState("failed")}
            />
            {state === "loading" && <span className={styles.loading} role="status" aria-label={t("loading")}><SpinnerIcon aria-hidden /></span>}
            {state === "failed" && <p className={styles.failed} role="alert">{t("loadError.title")}</p>}
        </div>
    );
}
