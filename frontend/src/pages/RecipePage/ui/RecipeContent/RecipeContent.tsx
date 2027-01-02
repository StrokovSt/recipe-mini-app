import clsx from "clsx";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import type { IngredientGroup, RecipeStep } from "@recipe/common";

import { animateContentChange, getAnimations } from "@/shared/lib/animations";
import { getImageUrl } from "@/shared/lib/image";
import { useLayoutMode } from "@/shared/lib/layout";
import { scrollNextOnWheel } from "@/shared/lib/scroll";
import { SectionCardHeader } from "@/shared/ui/SectionCard";
import { SegmentedControl, type SegmentedOption } from "@/shared/ui/SegmentedControl";
import { Stepper } from "@/shared/ui/Stepper";

import type { RecipeProgress } from "../../model/useCookingProgress";
import { useTabPlaces } from "../../model/useTabPlaces";
import { IngredientList } from "../IngredientList/IngredientList";
import { StepText } from "../StepText/StepText";

import styles from "./RecipeContent.module.scss";

// Ширина миниатюры фото шага с запасом на плотные экраны
const STEP_PHOTO_WIDTH = 400;

interface RecipeContentProps {
    continuous?: boolean;
    // Очень широкий экран: своя колонка рядом со сведениями. null, пока она не появилась на странице
    container?: HTMLElement | null;
    ingredients: IngredientGroup[];
    steps: RecipeStep[];
    // Отметки и порции
    progress: RecipeProgress;
    // thumbs — блок с миниатюрами этих фото
    onPhotoClick: (images: string[], index: number, thumbs: HTMLElement | null) => void;
}

type Tab = "ingredients" | "steps";

// Ингредиенты и шаги на вкладках. Тап вычёркивает ингредиент («положил») или шаг («сделал»)
export function RecipeContent(props: RecipeContentProps) {
    const { ingredients, steps, progress, onPhotoClick, container } = props;
    const isColumn = container !== undefined;
    const isPhone = useLayoutMode() === "phone";
    const { t } = useTranslation("recipe");
    const [tab, setTab] = useState<Tab>("ingredients");
    const contentRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const leaveTab = useTabPlaces({ tab, contentRef, panelRef, isColumn });

    const totalIngredients = ingredients.reduce((acc, group) => acc + group.items.length, 0);

    // Рецепт «только видео»: ни ингредиентов, ни шагов
    if (totalIngredients === 0 && steps.length === 0) {
        return <p className={clsx(styles.content, styles.empty)}>{t("noContent")}</p>;
    }

    const tabs: SegmentedOption<Tab>[] = [
        { id: "ingredients", label: t("tabs.ingredients") },
        { id: "steps", label: t("tabs.steps") },
    ];

    // Вкладки разной высоты: карточка плавно меняет высоту, а не прыгает.
    // Вкладка открывается там, где её оставили, впервые — с начала
    const switchTab = (next: Tab) => {
        if (next === tab) return;
        if (!contentRef.current || !panelRef.current) return setTab(next);
        const { scroller, start, place } = leaveTab(next);

        // На телефоне вкладки остаются наверху, поэтому к своему месту страница едет, а не прыгает
        if (isPhone && scroller && place !== undefined) {
            animateContentChange(contentRef.current, panelRef.current, () => setTab(next), { keepHeight: true });
            scroller.scrollTo({ top: place, behavior: getAnimations() ? "smooth" : "auto" });
            return;
        }
        animateContentChange(contentRef.current, panelRef.current, () => {
            setTab(next);
            if (scroller) scroller.scrollTop = place ?? Math.min(scroller.scrollTop, start);
        });
    };

    const showTabs = !props.continuous && totalIngredients > 0 && steps.length > 0;
    const showIngredients = totalIngredients > 0 && (!showTabs || tab === "ingredients");
    const showSteps = steps.length > 0 && (!showTabs || tab === "steps");

    const stepList = showSteps && (
        <>
            {!showTabs && !isColumn && <h2>{t("tabs.steps")}</h2>}
            <ol className={styles.list}>
                {steps.map((step, index) => {
                    const { isDone, onToggle } = progress.getStep(step.text, index);
                    return (
                        <li key={index} className={clsx(styles.step, isDone && styles.crossed)}>
                            <StepText index={index} text={step.text} isDone={isDone} onToggle={onToggle} />
                            {step.images.length > 0 && (
                                <div className={styles.photos}>
                                    {step.images.map((url, photoIndex) => (
                                        <button
                                            key={url}
                                            type="button"
                                            className={styles.photo}
                                            aria-label={t("openPhoto")}
                                            onClick={(event) => onPhotoClick(step.images, photoIndex, event.currentTarget.parentElement)}
                                        >
                                            <img src={getImageUrl(url, STEP_PHOTO_WIDTH)} alt="" loading="lazy" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ol>
        </>
    );

    const content = (
        <div ref={contentRef} className={clsx(styles.content, isColumn && styles.column)}>
            {(showTabs || isColumn) && (
                <div className={isColumn ? styles.header : styles.tabs} onWheel={isColumn ? scrollNextOnWheel : undefined}>
                    {showTabs
                        ? <SegmentedControl options={tabs} value={tab} onChange={switchTab} />
                        : <SectionCardHeader title={t(showSteps ? "tabs.steps" : "tabs.ingredients")} />}
                </div>
            )}

            <div ref={panelRef} className={styles.panel}>
                {showTabs && <h2 className={styles.tabTitle}>{t(`tabs.${tab}`)}</h2>}
                {!showTabs && !isColumn && showIngredients && <h2>{t("tabs.ingredients")}</h2>}
                {showIngredients && (
                    <div className={styles.servings}>
                        <span className={styles.servingsLabel}>{t("servings")}</span>
                        <Stepper value={progress.servings} onChange={progress.setServings} />
                    </div>
                )}

                {showIngredients && <IngredientList groups={ingredients} progress={progress} />}

                {stepList}
            </div>
        </div>
    );

    // Порталом, а не другим местом в разметке: вкладка, отметки и порции остаются, когда окно меняют
    if (!isColumn) return content;
    return container && createPortal(content, container);
}
