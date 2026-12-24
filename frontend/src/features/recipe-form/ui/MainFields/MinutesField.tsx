import clsx from "clsx";
import { useController, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FieldError } from "@/shared/ui/Input";

import type { RecipeFormValues } from "../../model/schema";

import styles from "./MainFields.module.scss";

interface MinutesFieldProps {
    name: "prepTime" | "cookTime";
}

// Время в минутах: вводятся только цифры, пустое поле — время неизвестно
const MinutesField = ({ name }: MinutesFieldProps) => {
    const { t } = useTranslation("recipeForm");
    const { control } = useFormContext<RecipeFormValues>();
    const { field, fieldState: { error } } = useController({ control, name });

    return (
        <label className={styles.field} data-field={name === "prepTime" ? "time" : undefined}>
            {t(`recipe.${name}`)}
            <span className={clsx(styles.control, styles.time)}>
                <input {...field} inputMode="numeric" value={field.value ?? ""} placeholder="—" aria-invalid={!!error}
                    onChange={event => {
                        const digits = event.target.value.replace(/\D/g, "");
                        field.onChange(digits ? Number(digits) : null);
                    }} />
                <span className={styles.suffix}>{t("recipe.timeSuffix")}</span>
                <FieldError message={error?.message} />
            </span>
        </label>
    );
};

export default MinutesField;
