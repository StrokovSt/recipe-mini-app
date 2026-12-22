import { Reorder } from "motion/react";
import { useRef } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import type { Ingredient } from "@recipe/common";

import { collapseAndRemove, insertAndExpand } from "@/shared/lib/animations";
import { AddButton } from "@/shared/ui/Buttons";

import { isEmptyIngredient, type RecipeFormValues } from "../../model/schema";
import { useReorderList } from "../../model/useReorderList";
import { useUndoToast } from "../../model/useUndoToast";
import IngredientRow from "./IngredientRow";
import { QuickAdd } from "./QuickAdd";

import styles from "./IngredientsField.module.scss";

interface GroupItemsProps {
    groupIndex: number;
    onGroup: () => void;
    isLast: boolean;
}

// Строки ингредиентов группы и поле для новых под ними. «+ Группа» одна, под последней группой
const GroupItems = ({ groupIndex, onGroup, isLast }: GroupItemsProps) => {
    const { t } = useTranslation("recipeForm");
    const { control, getValues } = useFormContext<RecipeFormValues>();
    const { fields, move, append, insert, remove } = useFieldArray({
        control,
        name: `ingredients.${groupIndex}.items`,
    });
    const showUndo = useUndoToast();
    const listRef = useRef<HTMLUListElement>(null);
    const { groupProps, getItem } = useReorderList(fields, move, listRef);

    // Строка плавно схлопывается и удаляется, непустую можно вернуть из уведомления
    const removeRow = (row: HTMLElement) =>
        void collapseAndRemove(row, () => {
            // Пока строка схлопывалась, выше могли удалить другую: её место берём по порядку в списке
            const index = Array.from(listRef.current?.children ?? []).indexOf(row);
            if (index === -1) return;

            const item = getValues(`ingredients.${groupIndex}.items.${index}`);
            remove(index);
            if (isEmptyIngredient(item)) return;

            showUndo(t("ingredients.removed"), () =>
                insertAndExpand(() => insert(index, item), () => [listRef.current?.children[index]]));
        });

    // Новые строки раздвигают список. Вставленный список раскрывается целиком
    const addItems = (items: Ingredient[]) =>
        insertAndExpand(
            () => append(items, { shouldFocus: false }),
            () => Array.from(listRef.current?.children ?? []).slice(-items.length),
        );

    return (
        <>
            <Reorder.Group as="ul" {...groupProps} ref={listRef}>
                {fields.map((field, index) => (
                    <IngredientRow
                        key={field.id}
                        groupIndex={groupIndex}
                        index={index}
                        onRemove={removeRow}
                        reorder={getItem(field, index)}
                        count={fields.length}
                    />
                ))}
            </Reorder.Group>
            <QuickAdd hasHint={isLast} onAdd={addItems} />
            {isLast && <AddButton label={t("ingredients.addGroup")} className={styles.addGroup} onPointerDown={event => event.preventDefault()} onClick={onGroup} />}
        </>
    );
};

export default GroupItems;
