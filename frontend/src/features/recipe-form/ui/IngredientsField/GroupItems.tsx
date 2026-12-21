import { Reorder } from "motion/react";
import { useRef, useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import type { Ingredient } from "@recipe/common";

import FormIcon from "@/shared/assets/icons/icon-form.svg?react";
import { collapseAndRemove, insertAndExpand } from "@/shared/lib/animations";
import { AddButton } from "@/shared/ui/Buttons";

import { EMPTY_INGREDIENT, isEmptyIngredient, type RecipeFormValues } from "../../model/schema";
import { useReorderList } from "../../model/useReorderList";
import { useUndoToast } from "../../model/useUndoToast";
import PasteSheet from "../PasteSheet/PasteSheet";
import IngredientRow from "./IngredientRow";

import styles from "./IngredientsField.module.scss";

interface GroupItemsProps {
    groupIndex: number;
    onGroup: () => void;
}

// Строки ингредиентов группы с «+ Ингредиент» и «Вставить списком» под ними
const GroupItems = ({ groupIndex, onGroup }: GroupItemsProps) => {
    const { t } = useTranslation("recipeForm");
    const { control, getValues } = useFormContext<RecipeFormValues>();
    const { fields, move, append, insert, update, remove, replace } = useFieldArray({
        control,
        name: `ingredients.${groupIndex}.items`,
    });
    const showUndo = useUndoToast();
    const [isPasteOpen, setIsPasteOpen] = useState(false);
    const listRef = useRef<HTMLUListElement>(null);
    const { groupProps, getItem } = useReorderList(fields, move, listRef);

    // Строка плавно схлопывается и удаляется, непустую можно вернуть из уведомления.
    // Единственная строка группы не пропадает, а очищается
    const removeRow = (row: HTMLElement) => {
        const removeFromForm = () => {
            // Пока строка схлопывалась, выше могли удалить другую: её место берём по порядку в списке
            const index = Array.from(listRef.current?.children ?? []).indexOf(row);
            if (index === -1) return;

            const item = getValues(`ingredients.${groupIndex}.items.${index}`);
            const isLast = getValues(`ingredients.${groupIndex}.items`).length === 1;

            if (isLast) update(index, EMPTY_INGREDIENT);
            else remove(index);
            if (isEmptyIngredient(item)) return;

            showUndo(t("ingredients.removed"), () => {
                if (isLast) update(index, item);
                else insertAndExpand(() => insert(index, item), () => listRef.current?.children[index]);
            });
        };

        if (fields.length === 1) removeFromForm();
        else void collapseAndRemove(row, removeFromForm);
    };

    // Вставленный список встаёт в конец группы, пустые строки группы он заменяет
    const addPasted = (items: Ingredient[]) => {
        const rows = getValues(`ingredients.${groupIndex}.items`);
        replace([...rows.filter((row) => !isEmptyIngredient(row)), ...items, EMPTY_INGREDIENT]);
    };

    const hasBlank = fields.some(isEmptyIngredient);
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
                        onDone={() => {
                            if (index === fields.length - 1) append(EMPTY_INGREDIENT);
                        }}
                    />
                ))}
            </Reorder.Group>
            <div className={styles.actions}>
                <AddButton label={t("ingredients.addGroup")} onClick={onGroup} />
                {!hasBlank && <AddButton label={t("ingredients.add")} onClick={() => append(EMPTY_INGREDIENT)} />}
                <button type="button" className={styles.paste} onClick={() => setIsPasteOpen(true)}>
                    <FormIcon aria-hidden />
                    {t("ingredients.paste")}
                </button>
            </div>

            <PasteSheet isOpen={isPasteOpen} onClose={() => setIsPasteOpen(false)} onAdd={addPasted} />
        </>
    );
};

export default GroupItems;
