import { useTranslation } from "react-i18next";

import ReadIcon from "@/shared/assets/icons/icon-read.svg?react";
import { OutlineButton } from "@/shared/ui/Buttons";

import styles from "./ReadButton.module.scss";

// «Читать»: открывает рецепт одной статьёй (RecipeReader)
export function ReadButton({ onClick }: { onClick: () => void }) {
    const { t } = useTranslation("recipe");

    return (
        <OutlineButton type="button" label={t("read")} className={styles.button} onClick={onClick}>
            <ReadIcon />
            {t("read")}
        </OutlineButton>
    );
}
