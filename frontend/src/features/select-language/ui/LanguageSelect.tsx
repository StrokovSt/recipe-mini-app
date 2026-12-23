import { useState } from "react";
import { useTranslation } from "react-i18next";

import ChevronIcon from "@/shared/assets/icons/icon-chevron-right.svg?react";
import { LANGUAGES } from "@/shared/config/i18n";
import { BottomSheet } from "@/shared/ui/BottomSheet";

import { LanguageList } from "./LanguageList";

import styles from "./LanguageSelect.module.scss";

// Строка с текущим языком; по нажатию открывает шторку со списком языков
export const LanguageSelect = () => {
    const { t, i18n } = useTranslation("settings");
    const [isOpen, setIsOpen] = useState(false);

    const current = LANGUAGES.find((language) => language.code === i18n.language) ?? LANGUAGES[0];

    return (
        <>
            <button type="button" className={styles.current} onClick={() => setIsOpen(true)}>
                <span className={styles.code}>{current.code}</span>
                <span className={styles.name}>{current.nativeName}</span>
                <span className={styles.english}>{current.englishName}</span>
                <ChevronIcon className={styles.mark} />
            </button>

            <BottomSheet
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                title={t("language.sheetTitle")}
                subtitle={t("language.available", { count: LANGUAGES.length })}
            >
                <LanguageList onSelect={() => setIsOpen(false)} />
            </BottomSheet>
        </>
    );
};
