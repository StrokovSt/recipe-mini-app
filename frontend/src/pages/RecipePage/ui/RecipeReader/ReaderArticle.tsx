import { DialogTitle } from "@headlessui/react";
import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { Recipe } from "@recipe/common";

import { type RecipeSourceInfo, useFormatDuration } from "@/entities/recipe";
import ClockIcon from "@/shared/assets/icons/icon-clock.svg?react";
import ForwardIcon from "@/shared/assets/icons/icon-forward.svg?react";
import { useIsHiddenBehind } from "@/shared/lib/hooks";
import { FULL_IMAGE_WIDTH, getImageUrl } from "@/shared/lib/image";
import { useLayoutMode } from "@/shared/lib/layout";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { IconButton, RegularButton } from "@/shared/ui/Buttons";
import { IconLabel } from "@/shared/ui/IconLabel";
import { Stepper } from "@/shared/ui/Stepper";

import type { TextSize } from "../../model/textSize";
import type { RecipeProgress } from "../../model/useCookingProgress";
import { useNutritionFacts } from "../../model/useNutritionFacts";
import { IngredientList } from "../IngredientList/IngredientList";
import { RecipeHero, type RecipeHeroProps } from "../RecipeHero/RecipeHero";
import { StepText } from "../StepText/StepText";
import { useRecipeLightbox } from "../useRecipeLightbox";
import { TextSizeButton } from "./TextSizeButton";

import styles from "./RecipeReader.module.scss";

// От ингредиентов осталась видна пара строк: пора предложить их кнопкой
const INGREDIENTS_REST = 120;

export interface ReaderArticleProps {
    recipe: Recipe;
    // Общее время в минутах
    time: number;
    source: RecipeSourceInfo | null;
    // Обложка или видео, те же, что на странице рецепта
    hero: Omit<RecipeHeroProps, "onImageClick">;
    // Фото рецепта, первое — обложка
    photos: string[];
    progress: RecipeProgress;
    textSize: TextSize;
    onTextSizeChange: (size: TextSize) => void;
    onClose: () => void;
}

// Статья целиком, как страница рецепта в Telegraph, и то, чего там нет: порции, отметки, размер текста.
// Ингредиенты всегда под рукой: на компьютере слева от текста, на телефоне и планшете в шторке
export function ReaderArticle(props: ReaderArticleProps) {
    const { recipe, time, source, hero, photos, progress, textSize, onTextSizeChange, onClose } = props;
    const { t } = useTranslation(["recipe", "common"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const formatDuration = useFormatDuration();
    const facts = useNutritionFacts(recipe);
    const { openLightbox, lightbox } = useRecipeLightbox();
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    const [bar, setBar] = useState<HTMLElement | null>(null);
    const [title, setTitle] = useState<HTMLElement | null>(null);
    const [ingredients, setIngredients] = useState<HTMLElement | null>(null);
    const isTitleHidden = useIsHiddenBehind(title, bar);
    const areIngredientsHidden = useIsHiddenBehind(ingredients, bar, INGREDIENTS_REST);

    const groups = recipe.ingredients.filter(({ items }) => items.length > 0);
    const hasAside = isDesktop && groups.length > 0;
    const hasPill = !isDesktop && groups.length > 0;
    const formatServings = (count: number) => t("servingsCount", { count });

    const stepper = <Stepper className={styles.stepper} value={progress.servings} format={formatServings} onChange={progress.setServings} />;
    const ingredientList = <IngredientList groups={recipe.ingredients} progress={progress} isInline />;
    const ingredientSection = groups.length > 0 && (
        <section ref={setIngredients} className={styles.ingredients}>
            <div className={styles.sectionHeader}>
                <h2>{t("tabs.ingredients")}</h2>
                {stepper}
            </div>
            {ingredientList}
        </section>
    );

    return (
        <>
            <header ref={setBar} className={styles.bar}>
                {/* Название статьи уехало под шапку — показываем его здесь */}
                <p className={clsx(styles.barTitle, isTitleHidden && styles.shown)} aria-hidden>
                    <span>{recipe.title}</span>
                </p>
                <TextSizeButton value={textSize} onChange={onTextSizeChange} />
                <IconButton icon="back" round type="button" className={styles.back} aria-label={t("common:back")} onClick={onClose} />
            </header>

            {/* Фокус сразу в тексте: его листают пробелом и стрелками */}
            <div className={clsx(styles.scroll, hasPill && styles.withPill)} tabIndex={0} data-autofocus>
                <div className={clsx(styles.layout, hasAside && styles.withAside)}>
                    {hasAside && <aside className={styles.aside}>{ingredientSection}</aside>}

                    <article className={styles.article}>
                        <DialogTitle as="h1" ref={setTitle} className={styles.title}>{recipe.title}</DialogTitle>
                        {time > 0 && <IconLabel icon={<ClockIcon />} className={styles.time}>{formatDuration(time)}</IconLabel>}

                        <RecipeHero {...hero} isInline onImageClick={(button) => openLightbox(photos, 0, button)} />

                        {recipe.description && <p className={styles.description}>{recipe.description}</p>}
                        {facts.length > 0 && (
                            <p className={styles.nutrition}>
                                {t("nutrition.title")}: {facts.map(({ key, label, value }) => (key === "calories" ? `${value} ${label}` : `${label} ${value}`)).join(", ")}
                            </p>
                        )}

                        {!hasAside && ingredientSection}

                        {recipe.steps.length > 0 && (
                            <section>
                                <h2>{t("tabs.steps")}</h2>
                                <ol className={styles.steps}>
                                    {recipe.steps.map((step, index) => {
                                        const { isDone, onToggle } = progress.getStep(step.text, index);
                                        return (
                                            <li key={index} className={clsx(styles.step, isDone && styles.done)}>
                                                <StepText className={styles.stepText} index={index} text={step.text} isDone={isDone} onToggle={onToggle} />
                                                {step.images.length > 0 && (
                                                    <div className={styles.photos}>
                                                        {step.images.map((url, photoIndex) => (
                                                            <button
                                                                key={url}
                                                                type="button"
                                                                className={styles.photo}
                                                                aria-label={t("openPhoto")}
                                                                onClick={(event) => openLightbox(step.images, photoIndex, event.currentTarget.parentElement)}
                                                            >
                                                                <img src={getImageUrl(url, FULL_IMAGE_WIDTH)} alt="" loading="lazy" />
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ol>
                            </section>
                        )}

                        {source?.url && (
                            <a href={source.url} target="_blank" rel="noreferrer" className={styles.source}>
                                {t("source")}: {source.label}
                                <ForwardIcon />
                            </a>
                        )}
                    </article>
                </div>
            </div>

            {hasPill && (
                <>
                    <div className={clsx(styles.pill, areIngredientsHidden && styles.shown)} inert={!areIngredientsHidden}>
                        <RegularButton type="button" icon="list" label={t("tabs.ingredients")} onClick={() => setIsSheetOpen(true)} />
                    </div>
                    <BottomSheet isOpen={isSheetOpen} onClose={() => setIsSheetOpen(false)} title={t("tabs.ingredients")}>
                        <div className={clsx(styles.sheet, styles[textSize])}>
                            {stepper}
                            {ingredientList}
                        </div>
                    </BottomSheet>
                </>
            )}

            {lightbox}
        </>
    );
}
