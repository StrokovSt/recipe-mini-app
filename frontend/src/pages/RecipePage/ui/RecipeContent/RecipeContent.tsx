import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import type { IngredientGroup, RecipeStep } from "@recipe/common";

import { scaleAmount, useFormatQuantity } from "@/entities/recipe";
import { animateContentChange, getAnimations } from "@/shared/lib/animations";
import { getImageUrl } from "@/shared/lib/image";
import { useLayoutMode } from "@/shared/lib/layout";
import { scrollNextOnWheel } from "@/shared/lib/scroll";
import { Checkbox } from "@/shared/ui/Checkbox";
import { RollingValue } from "@/shared/ui/RollingValue";
import { SectionCardHeader } from "@/shared/ui/SectionCard";
import { SegmentedControl, type SegmentedOption } from "@/shared/ui/SegmentedControl";
import { Stepper } from "@/shared/ui/Stepper";

import { getCookingProgress, saveCookingProgress } from "../../model/cookingProgress";
import { useTabPlaces } from "../../model/useTabPlaces";

import styles from "./RecipeContent.module.scss";

// Ширина миниатюры фото шага с запасом на плотные экраны
const STEP_PHOTO_WIDTH = 400;

interface RecipeContentProps {
    recipeId: string;
    continuous?: boolean;
    // Очень широкий экран: своя колонка рядом со сведениями. null, пока она не появилась на странице
    container?: HTMLElement | null;
    ingredients: IngredientGroup[];
    steps: RecipeStep[];
    // Порции, на которые написан рецепт
    servings: number;
    // thumbs — блок с миниатюрами этих фото
    onPhotoClick: (images: string[], index: number, thumbs: HTMLElement | null) => void;
}

type Tab = "ingredients" | "steps";

// Переключает элемент в наборе отмеченных (вычеркнутых)
const toggle = <T,>(set: Set<T>, item: T) => {
    const next = new Set(set);
    if (next.has(item)) next.delete(item);
    else next.add(item);
    return next;
};

// Место вместе с текстом: если рецепт изменили, отметка не перейдёт на чужую строку
const getKey = (text: string, ...place: number[]) => `${place.join("-")} ${text}`;

// Ингредиенты и шаги на вкладках. Тап вычёркивает ингредиент («положил») или шаг («сделал»).
// Отметки и порции помним сутки: из рецепта выходят в другое приложение или в соседний рецепт и возвращаются
export function RecipeContent(props: RecipeContentProps) {
    const { recipeId, ingredients, steps, servings: baseServings, onPhotoClick, container } = props;
    const isColumn = container !== undefined;
    const isPhone = useLayoutMode() === "phone";
    const { t } = useTranslation("recipe");
    const formatQuantity = useFormatQuantity();
    const [tab, setTab] = useState<Tab>("ingredients");
    const contentRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const leaveTab = useTabPlaces({ tab, contentRef, panelRef, isColumn });
    const [saved] = useState(() => getCookingProgress(recipeId));
    const [checkedIngredients, setCheckedIngredients] = useState(() => new Set(saved?.ingredients));
    const [doneSteps, setDoneSteps] = useState(() => new Set(saved?.steps));
    const [servings, setServings] = useState(saved?.servings ?? baseServings);
    const ratio = servings / baseServings;

    useEffect(() => {
        saveCookingProgress(recipeId, {
            ingredients: [...checkedIngredients],
            steps: [...doneSteps],
            servings: servings === baseServings ? null : servings,
        });
    }, [recipeId, checkedIngredients, doneSteps, servings, baseServings]);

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
    const hasApprox = ingredients.some(({ items }) => items.some(({ amount, approx }) => approx && amount !== null));
    const showSteps = steps.length > 0 && (!showTabs || tab === "steps");

    const stepList = showSteps && (
        <>
            {!showTabs && !isColumn && <h2>{t("tabs.steps")}</h2>}
            <ol className={styles.list}>
                {steps.map((step, index) => {
                    const key = getKey(step.text, index);
                    const isDone = doneSteps.has(key);
                    return (
                        <li key={index} className={clsx(styles.step, isDone && styles.crossed)}>
                            <button
                                type="button"
                                className={styles.stepText}
                                aria-pressed={isDone}
                                onClick={() => setDoneSteps((prev) => toggle(prev, key))}
                            >
                                <span className={styles.number}>{index + 1}</span>
                                <span className={styles.name}>{step.text}</span>
                            </button>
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
                        <Stepper value={servings} onChange={setServings} />
                    </div>
                )}

                {showIngredients && (
                    ingredients.map((group, groupIndex) => (
                        <div key={groupIndex} className={styles.group}>
                            {group.title && <h3 className={styles.groupTitle}>{group.title}</h3>}
                            <ul className={styles.list}>
                                {group.items.map((ingredient, index) => {
                                    const key = getKey(ingredient.name, groupIndex, index);
                                    const isChecked = checkedIngredients.has(key);
                                    const quantity = formatQuantity(scaleAmount(ingredient, ratio));

                                    return (
                                        <li key={key}>
                                            <Checkbox
                                                className={styles.ingredient}
                                                label={ingredient.name}
                                                aside={quantity && <RollingValue text={quantity} by={servings} />}
                                                checked={isChecked}
                                                onChange={() => setCheckedIngredients((prev) => toggle(prev, key))}
                                            />
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))
                )}

                {showIngredients && hasApprox && <p className={styles.approxNote}>{t("approxNote")}</p>}

                {stepList}
            </div>
        </div>
    );

    // Порталом, а не другим местом в разметке: вкладка, отметки и порции остаются, когда окно меняют
    if (!isColumn) return content;
    return container && createPortal(content, container);
}
