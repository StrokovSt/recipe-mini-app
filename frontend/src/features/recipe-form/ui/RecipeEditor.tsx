import clsx from "clsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCategories } from "@/entities/category";
import { getYoutubeId, isTelegramPost, resolveVideo, useFormatDuration, useTelegramVideo } from "@/entities/recipe";
import mushrooms from "@/shared/assets/icons/category/mushrooms.svg";
import ramen from "@/shared/assets/icons/category/ramen.svg";
import stew from "@/shared/assets/icons/category/stew.svg";
import Back from "@/shared/assets/icons/icon-back.svg?react";
import Chevron from "@/shared/assets/icons/icon-chevron.svg?react";
import Edit from "@/shared/assets/icons/icon-edit.svg?react";
import Forward from "@/shared/assets/icons/icon-forward.svg?react";
import Image from "@/shared/assets/icons/icon-image.svg?react";
import Play from "@/shared/assets/icons/icon-play.svg?react";
import Manual from "@/shared/assets/icons/manual.svg?react";
import { animateContentChange } from "@/shared/lib/animations";
import type { LayoutMode } from "@/shared/lib/layout";
import { SectionCardHeader } from "@/shared/ui/SectionCard";
import { SegmentedControl } from "@/shared/ui/SegmentedControl";

import { openField } from "../model/openField";
import type { RecipeFormValues } from "../model/schema";
import type { EditorScreen, EditorView, FormFieldId, FormSectionId } from "../model/types";
import { useSections } from "../model/useSections";
import { Columns } from "./Columns/Columns";
import FormSection from "./FormSection/FormSection";
import IngredientsField from "./IngredientsField/IngredientsField";
import MainFields from "./MainFields/MainFields";
import { MediaEditor } from "./Media/MediaEditor";
import { MediaPreview } from "./Media/MediaPreview";
import { RecipeReview } from "./RecipeReview";
import { SourceLink } from "./SourceLink/SourceLink";
import StepsField from "./StepsField/StepsField";

import styles from "./RecipeForm.module.scss";

interface Props {
    isNew: boolean;
    mode: LayoutMode;
    section: FormSectionId;
    view: EditorView;
    open: (screen: EditorScreen) => void;
    onBack: () => void;
    sourceUrl?: string;
    sourceImage?: File | string | null;
}

const sections = [
    { id: "main", mark: "一", icon: ramen },
    { id: "ingredients", mark: "二", icon: mushrooms },
    { id: "steps", mark: "三", icon: stew },
] as const;

export function RecipeEditor(props: Props) {
    const { isNew, mode, section, view, open, onBack, sourceUrl, sourceImage } = props;
    const phone = mode === "phone";
    const isWide = mode === "wide";
    const isDesktop = mode === "desktop" || isWide;
    const { t } = useTranslation(["recipeForm", "common"]);
    const { setValue, getValues, control } = useFormContext<RecipeFormValues>();
    // Окно обложки или видео. id растёт с каждым открытием: окно начинает с чистых полей
    const [media, setMedia] = useState<{ kind: "cover" | "video"; id: number } | null>(null);
    const openMedia = (kind: "cover" | "video") => setMedia(prev => ({ kind, id: (prev?.id ?? 0) + 1 }));
    const { data: categories } = useCategories();
    const formatDuration = useFormatDuration();
    const [title, cover, explicitVideo, hidden, categoryId, servings, cookTime, prepTime] = useWatch({
        control, name: ["title", "cover", "video", "hideSourceVideo", "categoryId", "servings", "cookTime", "prepTime"],
    });
    const { products, steps, photos, hasError } = useSections();
    const captions = {
        main: t("editor.mainHint"),
        ingredients: products ? t("editor.products", { count: products }) : t("editor.ingredientsHint"),
        steps: steps ? [t("editor.stepCount", { count: steps }), photos ? t("editor.photos", { count: photos }) : ""].filter(Boolean).join(" · ") : t("editor.stepsHint"),
    };
    const ownVideo = resolveVideo(explicitVideo, sourceUrl, hidden);
    // Ролик из поста Telegram только показываем: его адрес временный, в форму он не попадает
    const { url: telegramVideo } = useTelegramVideo(sourceUrl, !ownVideo && !hidden);
    const video = ownVideo ?? telegramVideo ?? null;
    const duration = (prepTime ?? 0) + (cookTime ?? 0);
    const details = [
        categories?.find(c => c.id === categoryId)?.name,
        duration ? formatDuration(duration) : "",
        servings ? t("common:servingsShort", { count: servings }) : "",
    ].filter(Boolean).join(" · ");
    const hasTitle = !!title.trim();
    const edit = (id: FormSectionId) => open({ section: id, view: "edit" });
    const show = (next: EditorView) => open({ section, view: next });

    // Очень широкий экран: «Основное» видно всегда, рядом переключаются ингредиенты и приготовление
    const side = section === "steps" ? "steps" : "ingredients";
    const isShown = (id: FormSectionId) => section === id || (isWide && (id === "main" || id === side));

    // Компьютер: новая вкладка открывается с начала. Прокручивается вся карточка или только колонка с вкладками
    const cardRef = useRef<HTMLDivElement>(null);
    const sideRef = useRef<HTMLDivElement>(null);
    const previewRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        for (const ref of [cardRef, sideRef, previewRef]) ref.current?.scrollTo({ top: 0 });
    }, [section]);

    // С пустого места в предпросмотре форма открывается на нужном поле. Ждём, пока она станет видна
    const fieldRef = useRef<FormFieldId | null>(null);
    useEffect(() => {
        if (view !== "edit" || !fieldRef.current) return;
        openField(fieldRef.current);
        fieldRef.current = null;
    }, [view]);
    const editField = (id: FormSectionId, field?: FormFieldId) => {
        fieldRef.current = field ?? null;
        edit(id);
    };

    // Вкладки разной высоты: карточка плавно меняет высоту, а не прыгает, как на странице рецепта
    const switchTab = (id: FormSectionId) => {
        const content = (view === "preview" ? previewRef : isWide ? sideRef : cardRef).current;
        const change = () => open({ section: id, view });
        if (content?.parentElement) animateContentChange(content.parentElement, content, change);
        else change();
    };

    const renderTabs = (value: FormSectionId, ids: FormSectionId[]) => (
        <SegmentedControl
            label={t("form.editTitle")}
            value={value}
            onChange={switchTab}
            options={ids.map(id => ({
                id,
                label: <span>{t(`sections.${id}`)}{hasError(id) && <b className={styles.error}> !</b>}</span>,
            }))}
        />
    );

    // Скрытые разделы не убираем со страницы: в них остаются поля, раскрытые списки и текущие загрузки
    const renderSection = (id: FormSectionId) => {
        const index = sections.findIndex(item => item.id === id);
        const prev = sections[index - 1]?.id;
        const next = sections[index + 1]?.id;
        const nextLabel = next ? t(`sections.${next}`) : t("editor.preview");
        // На телефоне и компьютере название раздела уже видно на вкладке. «Основное» на очень широком экране
        // вкладки не имеет, его название в шапке колонки
        const hasHeader = mode === "tablet";
        const title = isWide && id === "main" ? undefined : t(`sections.${id}`);

        return (
            <div key={id} hidden={!isShown(id)}>
                <FormSection hasHeader={hasHeader} mark={sections[index].mark} title={title}
                    action={id === "steps"
                        ? <small>{t("editor.photoLimit")}</small>
                        : !isDesktop && <button className={styles.textAction} type="button" onClick={() => show("preview")}>{t("editor.preview")}</button>}>
                    <div className={styles.fields} data-field={id === "main" ? undefined : id}>
                        {id === "main" && <MainFields isNew={isNew} />}
                        {id === "ingredients" && <IngredientsField />}
                        {id === "steps" && <StepsField />}
                    </div>
                    {/* На телефоне назад ведут вкладки, а предпросмотр всегда внизу экрана. На компьютере всё рядом */}
                    {(mode === "tablet" || (phone && next)) && (
                        <div className={styles.navigation}>
                            {!phone && (prev
                                ? <button type="button" aria-label={`${t("common:back")} · ${t(`sections.${prev}`)}`} onClick={() => edit(prev)}>
                                    <Back aria-hidden />{t(`sections.${prev}`)}
                                </button>
                                : <small>{t("editor.order")}</small>)}
                            <button type="button" className={styles.next} aria-label={`${t("common:next")} · ${nextLabel}`}
                                onClick={() => next ? edit(next) : show("preview")}>
                                {nextLabel} <Forward aria-hidden />
                            </button>
                        </div>
                    )}
                </FormSection>
            </div>
        );
    };

    return (
        <>
            <div className={styles.layout} hidden={view !== "edit"}>
                {/* На телефоне разделы стоят вкладками в шапке, а обложка и источник относятся к «Основному» */}
                <aside className={styles.aside} hidden={phone && section !== "main"}>
                    <div className={styles.mediaCard}>
                        <MediaPreview cover={cover} video={video} large={isDesktop} />
                        {/* На компьютере название и время рядом, в полях */}
                        {(mode === "tablet" || (isDesktop && !cover && !video)) && (
                            <div className={clsx(styles.identity, !cover && !video && styles.landscape)}>
                                {!cover && !video && <Manual aria-hidden />}
                                <div>
                                    <h3>{title || t("editor.media")}</h3>
                                    <small>{hasTitle ? details : t("editor.later")}</small>
                                </div>
                            </div>
                        )}
                        <div className={styles.mediaActions}>
                            <button type="button" onClick={() => openMedia("cover")}><Image />{t("sections.cover")}</button>
                            <button type="button" onClick={() => openMedia("video")}>
                                {video ? <Edit /> : <Play />}{t(video ? "editor.video" : "editor.addVideo")}
                            </button>
                        </div>
                    </div>
                    <SourceLink url={sourceUrl} image={sourceImage} />
                    {mode === "tablet" && (
                        <nav className={styles.sections} aria-label={t("form.editTitle")}>
                            {sections.map(({ id, icon }) => (
                                <button type="button" key={id} aria-current={section === id ? "step" : undefined}
                                    aria-label={t(`sections.${id}`)} onClick={() => edit(id)}>
                                    <img alt="" src={icon} />
                                    <span>
                                        <strong>{t(`sections.${id}`)}</strong>
                                        <small>{captions[id]}</small>
                                    </span>
                                    {hasError(id) && <b className={styles.error}>!</b>}
                                    <Chevron aria-hidden />
                                </button>
                            ))}
                        </nav>
                    )}
                </aside>
                <Columns
                    scrollRef={cardRef}
                    header={mode === "desktop" && renderTabs(section, ["main", "ingredients", "steps"])}
                    columns={[
                        {
                            id: "main",
                            isHidden: !isShown("main"),
                            header: isWide && <SectionCardHeader className={styles.columnTitle} mark={sections[0].mark} title={t("sections.main")} />,
                            content: renderSection("main"),
                        },
                        {
                            id: "side",
                            isHidden: !isShown(side),
                            scrollRef: sideRef,
                            header: isWide && renderTabs(side, ["ingredients", "steps"]),
                            content: [renderSection("ingredients"), renderSection("steps")],
                        },
                    ]}
                />
            </div>
            {view !== "edit" && (
                <RecipeReview mode={mode} side={side}
                    tabs={isWide && renderTabs(side, ["ingredients", "steps"])}
                    sideRef={previewRef}
                    values={getValues()} video={video} details={details}
                    onBack={onBack} onEdit={editField} onMedia={openMedia} />
            )}
            {media && (
                <MediaEditor key={media.id} kind={media.kind} current={media.kind === "cover" ? cover : video}
                    onApply={url => {
                        setValue(media.kind, url, { shouldDirty: true });
                        if (media.kind === "video" && (getYoutubeId(sourceUrl) || isTelegramPost(sourceUrl))) {
                            setValue("hideSourceVideo", !url, { shouldDirty: true });
                        }
                    }} />
            )}
        </>
    );
}
