import clsx from "clsx";

import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import { type Language, LANGUAGES } from "@/shared/config/i18n";

import styles from "./LanguageOptions.module.scss";

interface LanguageOptionsProps<T extends Language | null> {
    label: string;
    value: T;
    // Первая строка «Как в интерфейсе»: name — её название, language — язык интерфейса
    auto?: { name: string; language: string };
    // Строки в одну линию: список открыт прямо в карточке страницы, а не в шторке
    compact?: boolean;
    onSelect: (language: T) => void;
}

// Все языки списком, выбранный отмечен
export const LanguageOptions = <T extends Language | null>(props: LanguageOptionsProps<T>) => {
    const { label, value, auto, compact, onSelect } = props;
    const current = LANGUAGES.find(({ code }) => code === auto?.language);
    const options = [
        ...(auto ? [{ id: null, code: auto.language, name: auto.name, hint: current?.nativeName, lang: undefined, hintLang: current?.code }] : []),
        ...LANGUAGES.map(({ code, nativeName, englishName }) => ({ id: code, code, name: nativeName, hint: englishName, lang: code, hintLang: "en" })),
    ];

    return (
        <div className={clsx(styles.list, compact && styles.compact)} role="radiogroup" aria-label={label}>
            {options.map(({ id, code, name, hint, lang, hintLang }) => {
                const isActive = id === value;

                return (
                    <button
                        key={id ?? "auto"}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        lang={lang}
                        className={clsx(styles.option, isActive && styles.optionActive)}
                        onClick={() => onSelect(id as T)}
                    >
                        <span className={styles.code}>{code}</span>
                        <span className={styles.name}>{name}</span>
                        {/* В одной линии «English English» выглядит ошибкой */}
                        {!(compact && hint === name) && (
                            <span className={styles.english} lang={hintLang}>
                                {hint}
                            </span>
                        )}
                        {isActive && <CheckIcon className={styles.mark} />}
                    </button>
                );
            })}
        </div>
    );
};
