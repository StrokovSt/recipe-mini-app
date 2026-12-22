import { AnimatePresence, m } from "motion/react";
import { memo, useId, useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { getCategoryIcon, useCategories } from "@/entities/category";
import { useTags } from "@/entities/tag";
import ChevronIcon from "@/shared/assets/icons/icon-chevron.svg?react";
import { TRANSITION_BASE } from "@/shared/config/animation";

import { NUTRITION_FIELDS } from "../../model/constants";
import type { RecipeFormValues } from "../../model/schema";
import CategorySelect from "../CategorySelect/CategorySelect";
import NutritionFields from "../NutritionFields/NutritionFields";
import ServingsField from "../ServingsField/ServingsField";
import TagsSelect from "../TagsSelect/TagsSelect";

import styles from "./MainFields.module.scss";

const COLLAPSED = { height: 0, opacity: 0 };
const EXPANDED = { height: "auto", opacity: 1 };

const MainFields = () => {
    const { t } = useTranslation("recipeForm");
    const { control, register, getValues, formState: { errors } } = useFormContext<RecipeFormValues>();
    const { data: categories } = useCategories();
    const { data: tags } = useTags();
    const [categoryId, tagIds] = useWatch({ control, name: ["categoryId", "tagIds"] });
    const category = categories?.find(c => c.id === categoryId);
    const CategoryIcon = category && getCategoryIcon(category.iconName);
    const selected = tags?.filter(tag => tagIds.includes(tag.id)).map(tag => "#" + tag.name).join(" ");
    const nutritionId = useId();

    // КБЖУ вручную вводят редко: строка свёрнута, пока чисел нет (у импортированного рецепта они обычно есть).
    // Поле с ошибкой не прячем
    const [isNutritionOpen, setIsNutritionOpen] = useState(() =>
        NUTRITION_FIELDS.some((name) => getValues(name) != null)
    );
    const isNutritionShown = isNutritionOpen || NUTRITION_FIELDS.some((name) => errors[name]);

    return (
        <>
            <label className={styles.field}>
                {t("recipe.title")}
                <input {...register("title")} placeholder={t("editor.example")} aria-invalid={!!errors.title} />
                {errors.title && <span role="alert">{errors.title.message}</span>}
            </label>
            <label className={styles.field}>
                {t("recipe.description")}
                <textarea {...register("description")} rows={3} aria-invalid={!!errors.description} />
                {errors.description && <span role="alert">{errors.description.message}</span>}
            </label>

            <div className={styles.numbers}>
                <Controller
                    control={control}
                    name="servings"
                    render={({ field }) => <ServingsField value={field.value ?? 1} onChange={field.onChange} />}
                />
                <Controller
                    control={control}
                    name="cookTime"
                    render={({ field }) => (
                        <label className={styles.field}>
                            {t("recipe.cookTime")}
                            <span className={styles.time}>
                                <input {...field} inputMode="numeric" value={field.value ?? ""} placeholder="—"
                                    onChange={event => {
                                        const digits = event.target.value.replace(/\D/g, "");
                                        field.onChange(digits ? Number(digits) : null);
                                    }} />
                                <span>{t("recipe.timeSuffix")}</span>
                            </span>
                            {errors.cookTime && <span role="alert">{errors.cookTime.message}</span>}
                        </label>
                    )}
                />
            </div>

            <details className={styles.picker}>
                <summary>{t("recipe.category")}<span>{CategoryIcon && <CategoryIcon />}{category?.name ?? t("editor.choose")}</span><ChevronIcon /></summary>
                <Controller
                    control={control}
                    name="categoryId"
                    render={({ field }) => <CategorySelect value={field.value ?? null} onChange={field.onChange} />}
                />
            </details>
            <details className={styles.picker}>
                <summary>{t("tags")}<span>{selected || t("editor.choose")}</span><ChevronIcon /></summary>
                <Controller
                    control={control}
                    name="tagIds"
                    render={({ field }) => <TagsSelect value={field.value} onChange={field.onChange} />}
                />
            </details>
            {errors.tagIds && <p className={styles.error} role="alert">{errors.tagIds.message}</p>}

            <div className={styles.nutrition}>
                <button
                    type="button"
                    className={styles.toggle}
                    aria-expanded={isNutritionShown}
                    aria-controls={isNutritionShown ? nutritionId : undefined}
                    onClick={() => setIsNutritionOpen(!isNutritionShown)}
                >
                    {t("recipe.nutrition")}
                    <ChevronIcon aria-hidden />
                </button>

                <AnimatePresence initial={false}>
                    {isNutritionShown && (
                        <m.div
                            className={styles.collapse}
                            initial={COLLAPSED}
                            animate={EXPANDED}
                            exit={COLLAPSED}
                            transition={TRANSITION_BASE}
                        >
                            <NutritionFields id={nutritionId} />
                        </m.div>
                    )}
                </AnimatePresence>
            </div>
        </>
    );
};

// memo: статус черновика и вкладки формы меняются часто, поля от них не зависят
export default memo(MainFields);
