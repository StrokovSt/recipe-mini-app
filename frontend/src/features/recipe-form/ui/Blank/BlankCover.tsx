import { useTranslation } from "react-i18next";

import Image from "@/shared/assets/icons/icon-image.svg?react";
import Play from "@/shared/assets/icons/icon-play.svg?react";
import Manual from "@/shared/assets/icons/manual.svg?react";

import styles from "./Blank.module.scss";

interface BlankCoverProps {
    onOpen: (kind: "cover" | "video") => void;
}

// Предпросмотр: ни фото, ни видео ещё нет
export function BlankCover({ onOpen }: BlankCoverProps) {
    const { t } = useTranslation("recipeForm");

    return (
        <div className={styles.cover} data-blank>
            <Manual aria-hidden />
            <h3>{t("blank.cover")}</h3>
            <p>{t("blank.coverHint")}</p>
            <div>
                <button type="button" onClick={() => onOpen("cover")}><Image aria-hidden />{t("sections.cover")}</button>
                <button type="button" onClick={() => onOpen("video")}><Play aria-hidden />{t("editor.video")}</button>
            </div>
        </div>
    );
}
