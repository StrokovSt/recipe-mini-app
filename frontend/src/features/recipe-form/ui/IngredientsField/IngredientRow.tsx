import { Reorder, useDragControls } from "motion/react";
import { type KeyboardEvent, useRef, useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useFormatQuantity } from "@/entities/recipe";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import DeleteIcon from "@/shared/assets/icons/icon-delete.svg?react";
import EditIcon from "@/shared/assets/icons/icon-edit.svg?react";
import GripIcon from "@/shared/assets/icons/icon-grip.svg?react";
import { Input } from "@/shared/ui/Input";

import { getArrowMove } from "../../model/reorder";
import type { RecipeFormValues } from "../../model/schema";
import type { ReorderItem } from "../../model/useReorderList";
import AmountInput from "../AmountInput/AmountInput";
import UnitSelect from "../UnitSelect/UnitSelect";

import styles from "./IngredientsField.module.scss";

interface IngredientRowProps {
    groupIndex: number;
    index: number;
    onRemove: (row: HTMLElement) => void;
    count: number;
    reorder: ReorderItem;
}

const IngredientRow = (props: IngredientRowProps) => {
    const { groupIndex, index, onRemove, count, reorder } = props;
    const { t } = useTranslation(["recipeForm", "common"]);
    const { control, register, setFocus, setValue, formState: { errors } } = useFormContext<RecipeFormValues>();
    const rowRef = useRef<HTMLLIElement>(null);
    const name = `ingredients.${groupIndex}.items.${index}` as const;

    const item = useWatch({ control, name });
    const format = useFormatQuantity();
    const drag = useDragControls();
    const [editing, setEditing] = useState(() => !item.name.trim());
    const invalid = errors.ingredients?.[groupIndex]?.items?.[index];
    // Количество поправил человек: это больше не оценка ИИ
    const confirmAmount = () => {
        if (item.approx) setValue(`${name}.approx`, false);
    };
    const done = () => {
        if (!item.name.trim() || (item.amount !== null && item.amount <= 0)) return;
        setEditing(false);
    };
    const onKeyDown = (event: KeyboardEvent<HTMLLIElement>) => {
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement) || event.defaultPrevented) return;
        event.preventDefault();
        const [first, amount] = event.currentTarget.querySelectorAll("input");
        if (event.target === first) amount.focus();
        else done();
    };

    return (
        <Reorder.Item ref={rowRef} as="li" {...reorder.props} dragControls={drag} onKeyDown={onKeyDown}>
            {!editing && !invalid && item.name.trim() ? (
                <div className={styles.summary}>
                    <button type="button" className={styles.handle} aria-label={item.name} aria-keyshortcuts="ArrowUp ArrowDown"
                        onPointerDown={event => drag.start(event)}
                        onKeyDown={event => {
                            const to = getArrowMove(event.key, index, count);
                            if (to === undefined) return;
                            event.preventDefault();
                            const handle = event.currentTarget;
                            reorder.move(to);
                            requestAnimationFrame(() => handle.focus());
                        }}>
                        <GripIcon />
                    </button>
                    <button type="button" className={styles.edit} aria-label={t("common:edit") + " " + item.name}
                        onClick={() => {
                            setEditing(true);
                            requestAnimationFrame(() => setFocus(`${name}.name`));
                        }}>
                        <strong>{item.name}</strong><span>{format(item)}</span><EditIcon />
                    </button>
                </div>
            ) : (
                <div className={styles.row}>
                    <Input
                        variant="line"
                        hideLabel
                        register={register(`${name}.name`)}
                        label={t("ingredients.name")}
                        error={errors.ingredients?.[groupIndex]?.items?.[index]?.name?.message}
                        className={styles.name}
                    />
                    <Controller
                        control={control}
                        name={`${name}.amount`}
                        render={({ field: amount, fieldState }) => (
                            <AmountInput
                                value={amount.value}
                                onChange={(value) => {
                                    amount.onChange(value);
                                    confirmAmount();
                                }}
                                onBlur={amount.onBlur}
                                label={t("ingredients.amount")}
                                className={styles.amount}
                                error={fieldState.error?.message}
                            />
                        )}
                    />
                    <Controller
                        control={control}
                        name={`${name}.unit`}
                        render={({ field: unit }) => (
                            <UnitSelect
                                value={unit.value}
                                onChange={(value) => {
                                    unit.onChange(value);
                                    confirmAmount();
                                }}
                                className={styles.unit}
                            />
                        )}
                    />
                    <button type="button" className={styles.done} disabled={!item.name.trim() || (item.amount !== null && item.amount <= 0)}
                        aria-label={t("ingredients.name") + " · " + t("common:save")} onClick={done}><CheckIcon /></button>
                    <button type="button" className={styles.trash} aria-label={t("ingredients.remove")}
                        onClick={() => rowRef.current && onRemove(rowRef.current)}><DeleteIcon /></button>
                </div>
            )}
        </Reorder.Item>
    );
};

export default IngredientRow;
