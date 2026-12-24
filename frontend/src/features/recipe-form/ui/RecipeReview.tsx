import type { ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";

import { useFormatQuantity } from "@/entities/recipe";
import { useTags } from "@/entities/tag";
import Back from "@/shared/assets/icons/icon-back.svg?react";
import type { LayoutMode } from "@/shared/lib/layout";
import { SectionCardHeader } from "@/shared/ui/SectionCard";

import { NUTRITION_FIELDS } from "../model/constants";
import { dropEmptyRows, type RecipeFormValues } from "../model/schema";
import type { FormFieldId, FormSectionId } from "../model/types";
import { BlankCover } from "./Blank/BlankCover";
import { BlankInfo } from "./Blank/BlankInfo";
import { BlankSection } from "./Blank/BlankSection";
import { Columns } from "./Columns/Columns";
import FormSection from "./FormSection/FormSection";
import { MediaPreview } from "./Media/MediaPreview";

import styles from "./RecipeForm.module.scss";

interface Props {
    mode: LayoutMode;
    // Очень широкий экран: сведения видны всегда, рядом вкладки, как на странице рецепта
    side: "ingredients" | "steps";
    tabs?: ReactNode;
    sideRef?: Ref<HTMLDivElement>;
    values: RecipeFormValues;
    details: string;
    video?: string | null;
    onBack: () => void;
    // Правка раздела, а с пустого места — сразу нужного поля
    onEdit: (section: FormSectionId, field?: FormFieldId) => void;
    onMedia: (kind: "cover" | "video") => void;
}

export function RecipeReview({ mode, side, tabs, sideRef, values, details, video, onBack, onEdit, onMedia }: Props) {
    const { t } = useTranslation(["recipeForm", "common"]);
    const format = useFormatQuantity();
    const { data: tags } = useTags();
    const { title, description, ingredients, steps, tagIds, cover } = dropEmptyRows(values);
    const isWide = mode === "wide";
    const isDesktop = mode === "desktop" || isWide;
    const heading = title || t("drafts.untitled");
    const change = (id: FormSectionId) => (
        <button type="button" className={styles.textAction} onClick={() => onEdit(id)}>{t("common:edit")}</button>
    );
    const info = (
        <div className={styles.info}>
            {!isWide && <h2>{heading}</h2>}
            <small>{details}</small>
            {description && <p>{description}</p>}
            <small>{tags?.filter(tag => tagIds.includes(tag.id)).map(tag => "#" + tag.name).join(" ")}</small>
            {NUTRITION_FIELDS.some(key => values[key] != null) && (
                <p>{NUTRITION_FIELDS.filter(key => values[key] != null).map(key =>
                    t(`recipe.${key}`) + " " + values[key] + " " + t(key === "calories" ? "recipe.caloriesSuffix" : "recipe.gramsSuffix")
                ).join(" · ")}</p>
            )}
            <BlankInfo values={values} isTall={isWide} action={!isWide && change("main")} onOpen={field => onEdit("main", field)} />
        </div>
    );
    // На вкладках название раздела уже есть, а к правке ведёт кнопка вверху
    const ingredientList = (
        <FormSection hasHeader={!isWide} mark="二" title={t("sections.ingredients")} action={ingredients.length > 0 && change("ingredients")}>
            {!ingredients.length && <BlankSection section="ingredients" isTall={isWide} onOpen={() => onEdit("ingredients", "ingredients")} />}
            {ingredients.map(({ title: name, items }, i) => (
                <div key={i}>
                    {name && <h3>{name}</h3>}
                    {items.map((item, j) => (
                        <div className={styles.product} key={j}><span>{item.name}</span><strong>{format(item)}</strong></div>
                    ))}
                </div>
            ))}
        </FormSection>
    );
    const stepList = (
        <FormSection hasHeader={!isWide} mark="三" title={t("sections.steps")} action={steps.length > 0 && change("steps")}>
            {!steps.length && <BlankSection section="steps" isTall={isWide} onOpen={() => onEdit("steps", "steps")} />}
            {steps.map((step, i) => (
                <div key={i} className={styles.step}>
                    <b>{i + 1}</b><p>{step.text}</p>
                    {step.images.length > 0 && (
                        <div>{step.images.map((src, j) => <MediaPreview key={j} cover={src} compact />)}</div>
                    )}
                </div>
            ))}
            {/* На компьютере вернуться к форме можно кнопкой вверху */}
            {!isDesktop && (
                <div className={styles.navigation}>
                    <button type="button" onClick={onBack}><Back aria-hidden />{t("common:back")}</button>
                </div>
            )}
        </FormSection>
    );
    const hasMedia = !!cover || !!video;

    return (
        <div className={styles.layout}>
            {/* Компьютер: слева только фото или видео, как на странице рецепта. Уже — вместе со сведениями */}
            <div className={styles.aside}>
                <div className={styles.mediaCard}>
                    {hasMedia ? <MediaPreview cover={cover} video={video} large={isDesktop} /> : <BlankCover onOpen={onMedia} />}
                    {!isDesktop && info}
                </div>
            </div>
            <Columns
                columns={isWide
                    ? [
                        { id: "main", header: <SectionCardHeader title={heading} />, content: info },
                        { id: "side", header: tabs, scrollRef: sideRef, content: side === "steps" ? stepList : ingredientList },
                    ]
                    : [
                        ...(isDesktop ? [{ id: "main", content: info }] : []),
                        { id: "ingredients", content: ingredientList },
                        { id: "steps", content: stepList },
                    ]}
            />
        </div>
    );
}
