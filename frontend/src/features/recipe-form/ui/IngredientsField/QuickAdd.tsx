import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { type Ingredient, UNIT_CODES } from "@recipe/common";

import { useFormatQuantity } from "@/entities/recipe";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";

import { parseIngredientList, type UnitLabels } from "../../model/parseIngredientList";
import { usePendingInput } from "../../model/pendingInput";

import styles from "./IngredientsField.module.scss";

interface QuickAddProps {
    onAdd: (items: Ingredient[]) => void;
    // Подсказка нужна один раз, а не под каждой группой
    hasHint: boolean;
}

// Одно поле для новых ингредиентов: в «мука 300 г» количество и единицу находим сами.
// Вставленный список добавляем целиком, под полем сразу видно, что получится
export function QuickAdd({ onAdd, hasHint }: QuickAddProps) {
    const { t } = useTranslation(["recipeForm", "units"]);
    const format = useFormatQuantity();
    const pending = usePendingInput();
    const [text, setText] = useState("");

    const items = useMemo(() => {
        const labels = Object.fromEntries(UNIT_CODES.map(unit => [unit, t(`units:label.${unit}`)])) as UnitLabels;
        return parseIngredientList(text, labels);
    }, [text, t]);
    const hasItems = items.length > 0;
    const isList = items.length > 1;

    const add = () => {
        if (!hasItems) return;
        onAdd(items);
        setText("");
    };

    // Набрали и не нажали галочку: форма заберёт строку сама при сохранении, смене раздела или выходе
    const addPending = useEffectEvent(add);
    useEffect(() => {
        if (!hasItems) return;
        const flush = () => addPending();
        pending.add(flush);
        return () => void pending.delete(flush);
    }, [hasItems, pending]);

    return (
        <div className={styles.quick}>
            <div className={styles.quickField}>
                <textarea
                    rows={1}
                    value={text}
                    enterKeyHint="done"
                    placeholder={t("ingredients.quickPlaceholder")}
                    aria-label={t("ingredients.name")}
                    onChange={event => setText(event.target.value)}
                    onKeyDown={event => {
                        // В японском и китайском Enter сначала подтверждает набранное слово
                        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                        event.preventDefault();
                        add();
                    }}
                />
                {!isList && (
                    // Фокус остаётся в поле: клавиатура не прячется, можно вводить следующий
                    <button type="button" aria-label={t("ingredients.pasteSubmit", { count: 1 })} disabled={!hasItems}
                        onPointerDown={event => event.preventDefault()} onClick={add}>
                        <CheckIcon />
                    </button>
                )}
            </div>
            {hasItems ? (
                <ul className={styles.found}>
                    {items.map((item, index) => <li key={index}><strong>{item.name}</strong><span>{format(item)}</span></li>)}
                </ul>
            ) : hasHint && <p>{t("ingredients.quickHint")}</p>}
            {isList && (
                <button type="button" className={styles.addList} onClick={add}>
                    {t("ingredients.pasteSubmit", { count: items.length })}
                </button>
            )}
        </div>
    );
}
