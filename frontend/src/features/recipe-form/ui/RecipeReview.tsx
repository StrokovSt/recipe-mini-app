import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { getYoutubeId, useFormatQuantity } from "@/entities/recipe";
import { useTags } from "@/entities/tag";
import Back from "@/shared/assets/icons/icon-back.svg?react";
import Forward from "@/shared/assets/icons/icon-forward.svg?react";

import { NUTRITION_FIELDS } from "../model/constants";
import { dropEmptyRows, type RecipeFormValues } from "../model/schema";
import type { FormSectionId } from "../model/types";
import FormSection from "./FormSection/FormSection";
import { MediaPreview } from "./Media/MediaPreview";

import styles from "./RecipeForm.module.scss";

interface Props {
    values: RecipeFormValues;
    details: string;
    video?: string | null;
    original?: URL;
    image?: File | string | null;
    onBack: () => void;
    onEdit: (section: FormSectionId) => void;
}

function OriginalPhoto({ file }: { file: File }) {
    const [src, setSrc] = useState<string>();
    useEffect(() => {
        const url = URL.createObjectURL(file);
        setSrc(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);
    return <MediaPreview cover={src} />;
}

export function RecipeReview({ values, details, video, original, image, onBack, onEdit }: Props) {
    const { t } = useTranslation(["recipeForm", "common", "recipe"]);
    const format = useFormatQuantity();
    const { data: tags } = useTags();
    const { title, description, ingredients, steps, tagIds, cover } = dropEmptyRows(values);
    const change = (id: FormSectionId) => (
        <button type="button" className={styles.textAction} onClick={() => onEdit(id)}>{t("common:edit")}</button>
    );
    const info = (
        <div className={styles.info}>
            <h2>{title || t("drafts.untitled")}</h2>
            <small>{details}</small>
            {description && <p>{description}</p>}
            <small>{tags?.filter(tag => tagIds.includes(tag.id)).map(tag => "#" + tag.name).join(" ")}</small>
            {NUTRITION_FIELDS.some(key => values[key] != null) && (
                <p>{NUTRITION_FIELDS.filter(key => values[key] != null).map(key =>
                    t(`recipe.${key}`) + " " + values[key] + " " + t(key === "calories" ? "recipe.caloriesSuffix" : "recipe.gramsSuffix")
                ).join(" · ")}</p>
            )}
            {change("main")}
        </div>
    );
    return (
        <div className={styles.layout}>
            <div className={styles.aside}>
                <div className={styles.mediaCard}>
                    {original || image ? (
                        <>
                            {image && (typeof image === "string" ? <MediaPreview cover={image} /> : <OriginalPhoto file={image} />)}
                            {original && (
                                <>
                                    {getYoutubeId(original.href) && <MediaPreview video={original.href} />}
                                    <a className={styles.source} href={original.href} target="_blank" rel="noopener noreferrer">
                                        <span>{original.hostname}</span><strong>{t("recipe:source")}</strong><Forward className={styles.external} aria-hidden />
                                    </a>
                                </>
                            )}
                        </>
                    ) : <MediaPreview cover={cover} video={video} />}
                    {info}
                </div>
            </div>
            <div className={styles.body}>
                <FormSection mark="二" title={t("sections.ingredients")} action={change("ingredients")}>
                    {!ingredients.length && <small>{t("editor.ingredientsHint")}</small>}
                    {ingredients.map(({ title: name, items }, i) => (
                        <div key={i}>
                            {name && <h3>{name}</h3>}
                            {items.map((item, j) => (
                                <div className={styles.product} key={j}><span>{item.name}</span><strong>{format(item)}</strong></div>
                            ))}
                        </div>
                    ))}
                </FormSection>
                <FormSection mark="三" title={t("sections.steps")} action={change("steps")}>
                    {!steps.length && <small>{t("editor.stepsHint")}</small>}
                    {steps.map((step, i) => (
                        <div key={i} className={styles.step}>
                            <b>{i + 1}</b><p>{step.text}</p>
                            {step.images.length > 0 && (
                                <div>{step.images.map((src, j) => <MediaPreview key={j} cover={src} compact />)}</div>
                            )}
                        </div>
                    ))}
                    <div className={styles.navigation}>
                        <button type="button" onClick={onBack}><Back aria-hidden />{t("common:back")}</button>
                    </div>
                </FormSection>
            </div>
        </div>
    );
}
