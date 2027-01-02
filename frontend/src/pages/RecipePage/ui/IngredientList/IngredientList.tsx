import clsx from "clsx";
import { useTranslation } from "react-i18next";

import type { IngredientGroup } from "@recipe/common";

import { scaleAmount, useFormatQuantity } from "@/entities/recipe";
import { Checkbox } from "@/shared/ui/Checkbox";
import { RollingValue } from "@/shared/ui/RollingValue";

import type { RecipeProgress } from "../../model/useCookingProgress";

import styles from "./IngredientList.module.scss";

interface IngredientListProps {
    groups: IngredientGroup[];
    progress: RecipeProgress;
    // Строками, как в статье: «Мука — 300 г». Иначе количество в своей колонке справа
    isInline?: boolean;
}

// Ингредиенты по группам с количеством на выбранное число порций. Тап вычёркивает ингредиент: «положил»
export function IngredientList({ groups, progress, isInline }: IngredientListProps) {
    const { t } = useTranslation("recipe");
    const formatQuantity = useFormatQuantity();
    const hasApprox = groups.some(({ items }) => items.some(({ amount, approx }) => approx && amount !== null));

    return (
        <>
            {groups.map((group, groupIndex) => (
                <div key={groupIndex} className={clsx(styles.group, isInline && styles.inline)}>
                    {group.title && <h3 className={styles.title}>{group.title}</h3>}
                    <ul className={styles.list}>
                        {group.items.map((ingredient, index) => {
                            const { name } = ingredient;
                            const quantity = formatQuantity(scaleAmount(ingredient, progress.ratio));
                            const value = quantity && <RollingValue text={quantity} by={progress.servings} />;

                            return (
                                <li key={`${index} ${name}`}>
                                    <Checkbox
                                        {...progress.getIngredient(name, groupIndex, index)}
                                        className={styles.item}
                                        variant={isInline ? "bullet" : "box"}
                                        label={isInline && value ? <>{name}{"\u00A0"}— <b>{value}</b></> : name}
                                        aside={isInline ? undefined : value}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}

            {hasApprox && <p className={styles.approxNote}>{t("approxNote")}</p>}
        </>
    );
}
