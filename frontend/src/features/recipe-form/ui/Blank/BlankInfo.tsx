import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import Add from "@/shared/assets/icons/icon-add.svg?react";

import { NUTRITION_FIELDS } from "../../model/constants";
import type { RecipeFormValues } from "../../model/schema";
import type { FormFieldId } from "../../model/types";
import { BrushLines } from "./BrushLines";

import styles from "./Blank.module.scss";

interface BlankInfoProps {
    values: RecipeFormValues;
    // Очень широкий экран: у сведений своя колонка в рост страницы
    isTall: boolean;
    // Правка того, что уже заполнено
    action?: ReactNode;
    onOpen: (field: FormFieldId) => void;
}

// Предпросмотр: чего не хватает в сведениях о рецепте. Каждая кнопка ведёт к своему полю формы
export function BlankInfo({ values, isTall, action, onOpen }: BlankInfoProps) {
    const { t } = useTranslation("recipeForm");
    const { title, description, prepTime, cookTime, tagIds } = values;
    const details = [
        { id: "description", label: t("recipe.description"), isBlank: !description?.trim() },
        { id: "time", label: t("blank.time"), isBlank: !prepTime && !cookTime },
        { id: "tags", label: t("tags"), isBlank: !tagIds.length },
        { id: "nutrition", label: t("blank.nutrition"), isBlank: NUTRITION_FIELDS.every(key => values[key] == null) },
    ] as const;
    const blank = [
        { id: "title", label: t("recipe.title"), isBlank: !title.trim() } as const,
        ...details,
    ].filter(({ isBlank }) => isBlank);
    const hasDetails = details.some(({ isBlank }) => !isBlank);
    // Описание уже есть — рисовать под ним следы текста ни к чему
    const hasLines = isTall && !description?.trim();

    if (!blank.length) return action;

    const buttons = (
        <div className={styles.chips}>
            {blank.map(({ id, label }) => (
                <button key={id} type="button" className={styles.chip} onClick={() => onOpen(id)}><Add aria-hidden />{label}</button>
            ))}
            {hasDetails && action}
        </div>
    );
    if (!hasLines) return buttons;

    return (
        <div className={styles.blank} data-blank>
            <BrushLines kind="text" isTall />
            <div className={styles.call}>
                <h3>{t("blank.info")}</h3>
                {buttons}
            </div>
        </div>
    );
}
