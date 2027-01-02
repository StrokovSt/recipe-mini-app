import clsx from "clsx";
import { useTranslation } from "react-i18next";

import { useHoldRepeat } from "@/shared/lib/hooks";
import { IconButton } from "@/shared/ui/Buttons";
import { RollingValue } from "@/shared/ui/RollingValue";

import styles from "./Stepper.module.scss";

interface StepperProps {
    value: number;
    onChange: (value: number) => void;
    min?: number;
    max?: number;
    // Подпись вместо голого числа, например «4 порции»
    format?: (value: number) => string;
    className?: string;
}

// Число с круглыми кнопками «−» и «+», как счётчик порций в прототипе. Кнопку можно держать
export const Stepper = (props: StepperProps) => {
    const { value, onChange, min = 1, max = 99, format, className } = props;
    const { t } = useTranslation();
    const decrease = useHoldRepeat(() => onChange(Math.max(min, value - 1)), value <= min);
    const increase = useHoldRepeat(() => onChange(Math.min(max, value + 1)), value >= max);

    return (
        <div className={clsx(styles.stepper, className)}>
            <IconButton
                icon="minus"
                round
                type="button"
                aria-label={t("decrease")}
                disabled={value <= min}
                {...decrease}
            />
            <output className={styles.value} aria-live="polite"><RollingValue text={format ? format(value) : value} by={value} /></output>
            <IconButton
                icon="add"
                round
                type="button"
                aria-label={t("increase")}
                disabled={value >= max}
                {...increase}
            />
        </div>
    );
};
