import clsx from "clsx";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Recipe, Tag } from "@recipe/common";

import { useFormatDuration, useFormatQuantity } from "@/entities/recipe";
import ClockIcon from "@/shared/assets/icons/icon-clock.svg?react";
import { IconLabel } from "@/shared/ui/IconLabel";
import { TagComponent } from "@/shared/ui/Tag";

import styles from "./RecipeInfo.module.scss";

interface RecipeInfoProps {
    title?: string;
    // Нет, если категория стоит в шапке карточки
    category?: ReactNode;
    description: string | null;
    // Общее время в минутах
    time: number;
    tags: Tag[];
    nutrition: Pick<Recipe, Nutrient>;
    // Кнопки рецепта внизу карточки
    actions?: ReactNode;
    // Телефон: «⋯» с действиями в правом верхнем углу карточки, в строке категории
    menu?: ReactNode;
}

type Nutrient = "calories" | "protein" | "fat" | "carbs";

const NUTRIENTS: Nutrient[] = ["calories", "protein", "fat", "carbs"];

// Под обложкой: категория, название, описание, время, КБЖУ на порцию, теги и кнопки рецепта.
// Длинное описание свёрнуто до трёх строк, чтобы не отодвигать ингредиенты
export function RecipeInfo(props: RecipeInfoProps) {
    const { title, category, description, time, tags, nutrition, actions, menu } = props;
    const { t } = useTranslation(["recipe", "common"]);
    const descriptionRef = useRef<HTMLParagraphElement>(null);
    const [isExpanded, setIsExpanded] = useState(false);
    const [isClamped, setIsClamped] = useState(false);
    const formatQuantity = useFormatQuantity();
    const formatDuration = useFormatDuration();

    // Показываем только известные значения, без них блока нет
    const nutrients = NUTRIENTS.filter((key) => nutrition[key] !== null);

    // Кнопка нужна, только если текст правда обрезан
    useLayoutEffect(() => {
        const element = descriptionRef.current;
        if (!element) return;

        const measure = () => setIsClamped(element.scrollHeight > 3 * parseFloat(getComputedStyle(element).lineHeight) + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [description]);

    return (
        <div className={styles.info}>
            {(category || menu) && (
                <div className={styles.top}>
                    {category}
                    {menu}
                </div>
            )}
            {title && <h1 className={styles.title}>{title}</h1>}

            {description && (
                <div className={styles.descriptionWrap}>
                    <div className={clsx(styles.description, isClamped && styles.long, !isExpanded && styles.clamped)}>
                        <p ref={descriptionRef}>{description}</p>
                    </div>
                    {isClamped && (
                        <button type="button" className={styles.more} aria-expanded={isExpanded} onClick={() => setIsExpanded(!isExpanded)}>
                            {isExpanded ? t("common:collapse") : t("more")}
                        </button>
                    )}
                </div>
            )}

            {time > 0 && (
                <div className={styles.chips}>
                    <IconLabel icon={<ClockIcon />} className={styles.chip}>
                        {formatDuration(time)}
                    </IconLabel>
                </div>
            )}

            {nutrients.length > 0 && (
                <div className={styles.nutrition}>
                    <span className={styles.nutritionTitle}>{t("nutrition.title")}</span>
                    <dl className={styles.facts}>
                        {nutrients.map((key) => (
                            <div key={key} className={styles.fact}>
                                <dt>{t(`nutrition.${key}`)}</dt>
                                <dd>{key === "calories" ? nutrition[key] : formatQuantity({ amount: nutrition[key], unit: "g" })}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}

            {tags.length > 0 && (
                <div className={styles.tags}>
                    {tags.map((tag) => (
                        <TagComponent key={tag.id} tag={tag} />
                    ))}
                </div>
            )}

            {actions}
        </div>
    );
}
