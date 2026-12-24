import { memo, type ReactNode, useId, useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { getCategoryIcon, getCategoryIconName, useCategories } from "@/entities/category";
import { useTags } from "@/entities/tag";
import ChevronIcon from "@/shared/assets/icons/icon-chevron.svg?react";
import { CategoryComponent } from "@/shared/ui/CategoryComponent";
import { FieldError } from "@/shared/ui/Input";
import { TagComponent } from "@/shared/ui/Tag";

import { NUTRITION_FIELDS } from "../../model/constants";
import type { RecipeFormValues } from "../../model/schema";
import type { FormFieldId } from "../../model/types";
import CategorySelect from "../CategorySelect/CategorySelect";
import NutritionFields from "../NutritionFields/NutritionFields";
import ServingsField from "../ServingsField/ServingsField";
import TagsSelect from "../TagsSelect/TagsSelect";
import MinutesField from "./MinutesField";

import styles from "./MainFields.module.scss";

interface DisclosureProps {
    label: string;
    field?: FormFieldId;
    value?: ReactNode;
    defaultOpen: boolean;
    hasError?: boolean;
    children: ReactNode;
}

function Disclosure({ label, field, value, defaultOpen, hasError, children }: DisclosureProps) {
    const id = useId();
    const [open, setOpen] = useState(defaultOpen);
    const expanded = open || !!hasError;

    return (
        <div className={styles.picker} data-field={field}>
            <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={id}
                onClick={() => setOpen(!expanded)}>
                {label}
                {value && (
                    <span className={styles.preview} inert={expanded}>
                        <span><span className={styles.value}>{value}</span></span>
                    </span>
                )}
                <ChevronIcon className={styles.chevron} aria-hidden />
            </button>
            <div className={styles.panel} id={id} inert={!expanded}>
                <div><div className={styles.content}>{children}</div></div>
            </div>
        </div>
    );
}

interface MainFieldsProps {
    // Новый рецепт: категории и теги сразу открыты. При правке они обычно уже выбраны
    isNew: boolean;
}

const MainFields = ({ isNew }: MainFieldsProps) => {
    const { t } = useTranslation("recipeForm");
    const { control, register, getValues, formState: { errors } } = useFormContext<RecipeFormValues>();
    const { data: categories } = useCategories();
    const { data: tags } = useTags();
    const [categoryId, tagIds] = useWatch({ control, name: ["categoryId", "tagIds"] });
    const category = categories?.find(c => c.id === categoryId);
    const CategoryIcon = category && getCategoryIcon(category.iconName);
    const selected = tags?.filter(tag => tagIds.includes(tag.id));
    const [hasNutrition] = useState(() => NUTRITION_FIELDS.some(name => getValues(name) != null));

    return (
        <>
            <label className={styles.field} data-field="title">
                {t("recipe.title")}
                <span className={styles.control}>
                    <input {...register("title")} placeholder={t("editor.example")} aria-invalid={!!errors.title} />
                    <FieldError message={errors.title?.message} />
                </span>
            </label>
            <label className={styles.field} data-field="description">
                {t("recipe.description")}
                <span className={styles.control}>
                    <textarea {...register("description")} rows={3} aria-invalid={!!errors.description} />
                    <FieldError message={errors.description?.message} />
                </span>
            </label>

            <div className={styles.numbers}>
                <Controller
                    control={control}
                    name="servings"
                    render={({ field }) => <ServingsField value={field.value ?? 1} onChange={field.onChange} />}
                />
                <MinutesField name="prepTime" />
                <MinutesField name="cookTime" />
            </div>

            <Disclosure
                label={t("recipe.category")}
                defaultOpen={isNew}
                value={category && CategoryIcon ? (
                    <CategoryComponent
                        label={category.name}
                        icon={<CategoryIcon />}
                        colorKey={getCategoryIconName(category.iconName).toLowerCase()}
                    />
                ) : t("editor.choose")}
            >
                <Controller
                    control={control}
                    name="categoryId"
                    render={({ field }) => <CategorySelect value={field.value ?? null} onChange={field.onChange} />}
                />
            </Disclosure>
            <Disclosure
                label={t("tags")}
                field="tags"
                defaultOpen={isNew}
                value={selected?.length ? selected.map(tag => <TagComponent key={tag.id} tag={tag} />) : t("editor.choose")}
            >
                <Controller
                    control={control}
                    name="tagIds"
                    render={({ field }) => <TagsSelect value={field.value} onChange={field.onChange} />}
                />
            </Disclosure>
            {errors.tagIds && <p className={styles.error} role="alert">{errors.tagIds.message}</p>}

            <Disclosure
                label={t("recipe.nutrition")}
                field="nutrition"
                defaultOpen={hasNutrition}
                hasError={NUTRITION_FIELDS.some(name => errors[name])}
            >
                <NutritionFields />
            </Disclosure>
        </>
    );
};

// memo: статус черновика и вкладки формы меняются часто, поля от них не зависят
export default memo(MainFields);
