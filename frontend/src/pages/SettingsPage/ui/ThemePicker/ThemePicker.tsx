import type { Theme } from "@/shared/lib/theme";
import type { SegmentedOption } from "@/shared/ui/SegmentedControl";

import styles from "./ThemePicker.module.scss";

interface ThemePickerProps {
    options: SegmentedOption<Theme>[];
    value: Theme;
    onChange: (theme: Theme) => void;
    label: string;
}

// На компьютере показываем фон и логотип каждой темы.
export const ThemePicker = (props: ThemePickerProps) => {
    const { options, value, onChange, label } = props;

    return (
        <div className={styles.picker} role="radiogroup" aria-label={label}>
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
