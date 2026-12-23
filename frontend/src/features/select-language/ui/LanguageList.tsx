import clsx from "clsx";
import { useTranslation } from "react-i18next";

import { useUpdateSettings } from "@/entities/user";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import { type Language, LANGUAGES } from "@/shared/config/i18n";
import { setLanguage } from "@/shared/lib/i18n";

import styles from "./LanguageList.module.scss";

interface LanguageListProps {
    // Строки в одну линию: список открыт прямо в карточке страницы, а не в шторке
    compact?: boolean;
    onSelect?: () => void;
}

// Все языки списком, выбранный отмечен
export const LanguageList = ({ compact, onSelect }: LanguageListProps) => {
    const { t, i18n } = useTranslation("settings");
    const { mutate: updateSettings } = useUpdateSettings();

    const handleSelect = (language: Language) => {
        onSelect?.();
        if (language === i18n.language) return;

        void setLanguage(language);
        updateSettings({ language });
    };

    return (
        <div
            className={clsx(styles.list, compact && styles.compact)}
            role="radiogroup"
            aria-label={t("language.title")}
        >
            {LANGUAGES.map(({ code, nativeName, englishName }) => {
                const isActive = code === i18n.language;

                return (
                    <button
                        key={code}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        lang={code}
                        className={clsx(styles.option, isActive && styles.optionActive)}
                        onClick={() => handleSelect(code)}
                    >
                        <span className={styles.code}>{code}</span>
                        <span className={styles.name}>{nativeName}</span>
                        {/* В одной линии «English English» выглядит ошибкой */}
                        {!(compact && englishName === nativeName) && (
                            <span className={styles.english} lang="en">
                                {englishName}
                            </span>
                        )}
                        {isActive && <CheckIcon className={styles.mark} />}
                    </button>
                );
            })}
        </div>
    );
};
