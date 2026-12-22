import clsx from "clsx";
import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { RegularButton } from "@/shared/ui/Buttons";

import type { RecipeFormValues } from "../../model/schema";
import type { DraftStatus } from "../../model/useDraftAutosave";

import styles from "./SaveBar.module.scss";

interface SaveBarProps {
    // Кнопка стоит вне формы: в шапке страницы или в нижней плашке
    formId: string;
    status: DraftStatus;
    pending: boolean;
    submitLabel: string;
    // Плашка у нижнего края телефона. Иначе строка рядом с заголовком страницы
    floating?: boolean;
}

// Сохранение рецепта и состояние черновика. Всегда на виду, до кнопки не нужно прокручивать форму
export const SaveBar = ({ formId, status, pending, submitLabel, floating }: SaveBarProps) => {
    const { t } = useTranslation("recipeForm");
    const { control } = useFormContext<RecipeFormValues>();
    const hasTitle = !!useWatch({ control, name: "title" }).trim();

    // Сбой важнее подсказки: правки есть, но они не сохранены
    const isStatusShown = status === "error" || (hasTitle && status !== "idle");
    const text = isStatusShown ? t(`draftStatus.${status}`) : hasTitle ? "" : t("editor.enterTitle");

    return (
        <div className={clsx(styles.bar, floating && styles.floating)}>
            <span role="status" className={clsx(status === "error" && styles.error, status === "saved" && hasTitle && styles.saved)}>
                {text}
            </span>
            <RegularButton type="submit" form={formId} label={submitLabel} disabled={!hasTitle || pending} />
        </div>
    );
};
