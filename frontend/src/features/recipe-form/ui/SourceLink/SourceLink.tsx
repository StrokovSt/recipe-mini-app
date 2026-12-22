import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { getYoutubeId } from "@/entities/recipe";
import Forward from "@/shared/assets/icons/icon-forward.svg?react";
import Image from "@/shared/assets/icons/icon-image.svg?react";
import Link from "@/shared/assets/icons/icon-link.svg?react";
import { MediaLightbox } from "@/shared/ui/MediaLightbox";

import styles from "./SourceLink.module.scss";

interface SourceLinkProps {
    url?: string;
    // Фото, с которого распознали рецепт: файл с этого устройства или ссылка из черновика
    image?: File | string | null;
}

function getHostname(url?: string) {
    if (!url) return;
    try {
        const { protocol, hostname } = new URL(url);
        return /^https?:$/.test(protocol) ? hostname : undefined;
    }
    catch {
        return undefined;
    }
}

// Откуда рецепт: ссылка открывается в новой вкладке, фото — на весь экран
export function SourceLink({ url, image }: SourceLinkProps) {
    const { t } = useTranslation(["recipeForm", "recipe"]);
    const [isOpen, setIsOpen] = useState(false);
    const [fileUrl, setFileUrl] = useState<string>();
    const hostname = getHostname(url);
    const photo = typeof image === "string" ? image : fileUrl;

    useEffect(() => {
        if (!(image instanceof File)) return;
        const objectUrl = URL.createObjectURL(image);
        setFileUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [image]);

    return (
        <>
            {hostname && (
                <a className={styles.source} href={url} target="_blank" rel="noopener noreferrer">
                    <Link aria-hidden />
                    <span className={styles.text}>
                        <small>{getYoutubeId(url) ? "YouTube" : hostname}</small>
                        <strong>{t("recipe:source")}</strong>
                    </span>
                    <Forward className={styles.external} aria-hidden />
                </a>
            )}
            {image && photo && (
                <>
                    <button type="button" className={styles.source} onClick={() => setIsOpen(true)}>
                        <Image aria-hidden />
                        <span className={styles.text}>
                            <small>{t("import.photoSource")}</small>
                            <strong>{t("recipe:source")}</strong>
                        </span>
                    </button>
                    <MediaLightbox isOpen={isOpen} media={[{ type: "image", url: photo }]} index={0}
                        onClose={() => setIsOpen(false)} onChange={() => undefined} />
                </>
            )}
        </>
    );
}
