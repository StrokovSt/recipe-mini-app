import { useTranslation } from "react-i18next";

import Add from "@/shared/assets/icons/icon-add.svg?react";

import { BrushLines } from "./BrushLines";

import styles from "./Blank.module.scss";

interface BlankSectionProps {
    section: "ingredients" | "steps";
    // Очень широкий экран: раздел в колонке в рост страницы
    isTall: boolean;
    onOpen: () => void;
}

// Предпросмотр: в разделе ещё ничего нет
export function BlankSection({ section, isTall, onOpen }: BlankSectionProps) {
    const { t } = useTranslation("recipeForm");

    return (
        <div className={styles.blank} data-blank>
            <BrushLines kind={section === "steps" ? "steps" : "products"} isTall={isTall} />
            <div className={styles.call}>
                <h3>{t(`blank.${section}`)}</h3>
                <p>{t(`blank.${section}Hint`)}</p>
                <button type="button" className={styles.add} onClick={onOpen}><Add aria-hidden />{t(`editor.${section}Hint`)}</button>
            </div>
        </div>
    );
}
