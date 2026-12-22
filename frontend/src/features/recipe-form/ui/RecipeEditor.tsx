import clsx from "clsx";
import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCategories } from "@/entities/category";
import { getYoutubeId, resolveVideo } from "@/entities/recipe";
import mushrooms from "@/shared/assets/icons/category/mushrooms.svg";
import ramen from "@/shared/assets/icons/category/ramen.svg";
import stew from "@/shared/assets/icons/category/stew.svg";
import Chevron from "@/shared/assets/icons/icon-chevron.svg?react";
import Edit from "@/shared/assets/icons/icon-edit.svg?react";
import Image from "@/shared/assets/icons/icon-image.svg?react";
import Link from "@/shared/assets/icons/icon-link.svg?react";
import Play from "@/shared/assets/icons/icon-play.svg?react";
import Manual from "@/shared/assets/icons/manual.svg?react";
import { RegularButton } from "@/shared/ui/Buttons";
import { PageFooter } from "@/shared/ui/PageFooter";

import { dropEmptyRows, type RecipeFormValues } from "../model/schema";
import type { FormSectionId } from "../model/types";
import type { DraftStatus } from "../model/useDraftAutosave";
import FormSection from "./FormSection/FormSection";
import IngredientsField from "./IngredientsField/IngredientsField";
import MainFields from "./MainFields/MainFields";
import { MediaEditor } from "./Media/MediaEditor";
import { MediaPreview } from "./Media/MediaPreview";
import { RecipeReview } from "./RecipeReview";
import StepsField from "./StepsField/StepsField";

import styles from "./RecipeForm.module.scss";

export type EditorView = "edit" | "preview" | "verify";

interface Props {
    formId: string;
    phone: boolean;
    section: FormSectionId | null;
    setSection: (section: FormSectionId | null) => void;
    view: EditorView;
    setView: (view: EditorView) => void;
    sourceUrl?: string;
    sourceImage?: File | string | null;
    status: DraftStatus;
    pending: boolean;
    submitLabel: string;
}

const sections = [
    { id: "main", mark: "一", icon: ramen },
    { id: "ingredients", mark: "二", icon: mushrooms },
    { id: "steps", mark: "三", icon: stew },
] as const;

function originalLink(url?: string) {
    if (!url) return;
    try {
        const original = new URL(url);
        if (/^https?:$/.test(original.protocol)) return original;
    }
    catch {
        return undefined;
    }
}

export function RecipeEditor(props: Props) {
    const { phone, section, setSection, view, setView, sourceUrl, sourceImage, status, pending, submitLabel } = props;
    const { t } = useTranslation(["recipeForm", "common"]);
    const { setValue, getValues, control, formState: { errors } } = useFormContext<RecipeFormValues>();
    const [media, setMedia] = useState<"cover" | "video" | null>(null);
    const { data: categories } = useCategories();
    const [title, cover, explicitVideo, hidden, categoryId, servings, cookTime, prepTime] = useWatch({
        control, name: ["title", "cover", "video", "hideSourceVideo", "categoryId", "servings", "cookTime", "prepTime"],
    });
    const [groups, rows] = useWatch({ control, name: ["ingredients", "steps"] });
    const { ingredients, steps } = dropEmptyRows({ ingredients: groups, steps: rows });
    const products = ingredients.reduce((n, group) => n + group.items.length, 0);
    const photos = steps.reduce((n, item) => n + item.images.length, 0);
    const captions = {
        main: t("editor.mainHint"),
        ingredients: products ? t("editor.products", { count: products }) : t("editor.ingredientsHint"),
        steps: steps.length ? [t("editor.stepCount", { count: steps.length }), photos ? t("editor.photos", { count: photos }) : ""].filter(Boolean).join(" · ") : t("editor.stepsHint"),
    };
    const active = section ?? "main";
    const index = sections.findIndex(item => item.id === active);
    const prev = sections[index - 1]?.id;
    const next = sections[index + 1]?.id;
    const overview = phone && !section;
    const compact = phone && !!section;
    const original = originalLink(sourceUrl);
    const video = resolveVideo(explicitVideo, sourceUrl, hidden);
    const duration = (prepTime ?? 0) + (cookTime ?? 0);
    const details = [
        categories?.find(c => c.id === categoryId)?.name,
        duration ? t("common:minutes", { count: duration }) : "",
        servings ? t("common:servingsShort", { count: servings }) : "",
    ].filter(Boolean).join(" · ");
    const hasTitle = !!title.trim();
    // В «Основном» все поля, кроме ингредиентов и шагов: название, время, порции, КБЖУ
    const hasError = (id: FormSectionId) => id === "main"
        ? Object.keys(errors).some(key => key !== "ingredients" && key !== "steps")
        : !!errors[id];
    const edit = (id: FormSectionId) => {
        setView("edit");
        setSection(id);
    };
    const saveBar = (
        <div className={styles.save}>
            <span role="status" className={clsx(status === "error" && styles.error, status === "saved" && hasTitle && styles.saved)}>
                {status === "error" || (hasTitle && status !== "idle") ? t(`draftStatus.${status}`) :
                    !hasTitle ? t("editor.enterTitle") : ""}
            </span>
            <RegularButton type="submit" form={props.formId} label={submitLabel} disabled={!hasTitle || pending} />
        </div>
    );

    const floating = phone && (!overview || view !== "edit");
    const save = floating ? null : saveBar;

    return (
        <>
            {floating && <PageFooter>{saveBar}</PageFooter>}
            <div className={styles.layout} hidden={view !== "edit"}>
                <aside className={clsx(styles.aside, compact && styles.compact)}>
                    {!compact && (
                        <>
                            <div className={styles.mediaCard}>
                                <MediaPreview cover={cover} video={video} />
                                <div className={clsx(styles.identity, !cover && !video && styles.landscape)}>
                                    {!cover && !video && <Manual aria-hidden />}
                                    {phone && (!cover && !video) ? (
                                        <label>
                                            {t("recipe.title")}
                                            <input value={title} placeholder={t("editor.example")}
                                                onChange={event => setValue("title", event.target.value, { shouldDirty: true })} />
                                        </label>
                                    ) : (
                                        <div>
                                            <h3>{title || t("editor.media")}</h3>
                                            <small>{hasTitle ? details : t("editor.later")}</small>
                                        </div>
                                    )}
                                    {phone && (cover || video) && (
                                        <button type="button" aria-label={t("common:edit")} onClick={() => edit("main")}><Edit /></button>
                                    )}
                                </div>
                                <div className={styles.mediaActions}>
                                    <button type="button" onClick={() => setMedia("cover")}><Image />{t("sections.cover")}</button>
                                    <button type="button" onClick={() => setMedia("video")}>
                                        {video ? <Edit /> : <Play />}{t(video ? "editor.video" : "editor.addVideo")}
                                    </button>
                                </div>
                            </div>
                            {(original || sourceImage) && (
                                <button className={styles.source} type="button" onClick={() => setView("verify")}>
                                    <Link />
                                    <span>{getYoutubeId(sourceUrl) ? "YouTube" : original?.hostname ?? t("import.photoSource")}</span>
                                    <strong>{t("editor.verify")}</strong>
                                </button>
                            )}
                        </>
                    )}
                    <nav className={clsx(styles.sections, compact && styles.tabs)} aria-label={t("form.editTitle")}>
                        {sections.map(({ id, icon }) => (
                            <button type="button" key={id} aria-current={!overview && active === id ? "step" : undefined}
                                aria-label={t(`sections.${id}`)} onClick={() => edit(id)}>
                                <img alt="" src={icon} />
                                <span>
                                    <strong>{t(`sections.${id}`)}</strong>
                                    {!compact && <small>{captions[id]}</small>}
                                </span>
                                {hasError(id) && <b className={styles.error}>!</b>}
                                {!compact && <Chevron aria-hidden />}
                            </button>
                        ))}
                    </nav>
                </aside>
                <div className={styles.body}>
                    <div hidden={overview}>
                        <FormSection mark={sections[index].mark} title={t(`sections.${active}`)}
                            action={compact && video ? <MediaPreview shortcut video={video} /> :
                                active !== "steps" ? <button className={styles.textAction} type="button" onClick={() => setView("preview")}>{t("editor.preview")}</button> :
                                active === "steps" && !phone ? <small>{t("editor.photoLimit")}</small> : null}>
                            {/* Сохраняем поля, состояние списков и текущие загрузки при смене раздела. */}
                            <div hidden={active !== "main"} className={styles.fields}><MainFields /></div>
                            <div hidden={active !== "ingredients"} className={styles.fields}><IngredientsField /></div>
                            <div hidden={active !== "steps"} className={styles.fields}><StepsField /></div>
                            <div className={styles.navigation}>
                                {prev ? <button type="button" onClick={() => edit(prev)}>← {t(`sections.${prev}`)}</button> :
                                    phone ? <button type="button" onClick={() => setSection(null)}>← {t("common:back")}</button> :
                                        <small>{t("editor.order")}</small>}
                                <button type="button" onClick={() => next ? edit(next) : setView("preview")}>
                                    {next ? t(`sections.${next}`) : t("editor.preview")} →
                                </button>
                            </div>
                        </FormSection>
                    </div>
                    {save}
                </div>
            </div>
            {view !== "edit" && (
                <RecipeReview values={getValues()} video={video} details={details}
                    original={view === "verify" ? original : undefined}
                    image={view === "verify" ? sourceImage : undefined}
                    onBack={() => setView("edit")} onEdit={edit}>{save}</RecipeReview>
            )}
            {media && (
                <MediaEditor kind={media} current={media === "cover" ? cover : video} onClose={() => setMedia(null)}
                    onApply={url => {
                        setValue(media, url, { shouldDirty: true });
                        if (media === "video" && getYoutubeId(sourceUrl)) {
                            setValue("hideSourceVideo", !url, { shouldDirty: true });
                        }
                        setMedia(null);
                    }} />
            )}
        </>
    );
}
