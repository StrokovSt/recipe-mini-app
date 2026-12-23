import { useTranslation } from "react-i18next";

import { useThemeSetting } from "../../model/useThemeSetting";

import styles from "./ThemePicker.module.scss";

// На компьютере показываем фон и логотип каждой темы.
export const ThemePicker = () => {
    const { t } = useTranslation("settings");
    const { options, value, onChange } = useThemeSetting();

    return (
        <div className={styles.picker} role="radiogroup" aria-label={t("appearance.title")}>
            {options.map((option) => (
                <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={value === option.id}
                    // Не disabled: иначе с карточки после выбора слетал бы фокус клавиатуры
                    aria-disabled={value === option.id}
                    className={styles.option}
                    onClick={() => onChange(option.id)}
                >
                    <span className={styles.preview} data-theme={option.id} aria-hidden />
                    <span className={styles.label}>
                        {option.icon}
                        {option.label}
                    </span>
                </button>
            ))}
        </div>
    );
};
