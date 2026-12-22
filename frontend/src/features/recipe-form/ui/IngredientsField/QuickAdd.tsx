import { type KeyboardEvent, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { type Ingredient, UNIT_CODES, type UnitCode } from "@recipe/common";

import { useFormatQuantity } from "@/entities/recipe";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";

import { parseIngredientList, type UnitLabels } from "../../model/parseIngredientList";
import { usePendingInput } from "../../model/pendingInput";
import AmountInput from "../AmountInput/AmountInput";
import UnitSelect from "../UnitSelect/UnitSelect";

import styles from "./IngredientsField.module.scss";

interface QuickAddProps {
    onAdd: (items: Ingredient[]) => void;
    // Подсказка нужна один раз, а не под каждой группой
    hasHint: boolean;
}

// Новый ингредиент: название, количество и единица. Можно и одной строкой: из «мука 300 г»
// количество и единица сами встают в свои поля. Вставленный список добавляем целиком
export function QuickAdd({ onAdd, hasHint }: QuickAddProps) {
    const { t } = useTranslation(["recipeForm", "units"]);
    const format = useFormatQuantity();
    const pending = usePendingInput();
    const [text, setText] = useState("");
    const [amount, setAmount] = useState<number | null>(null);
    const [unit, setUnit] = useState<UnitCode | null>(null);
    const nameRef = useRef<HTMLTextAreaElement>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const addRef = useRef<HTMLButtonElement>(null);

    const parsed = useMemo(() => {
        const labels = Object.fromEntries(UNIT_CODES.map(code => [code, t(`units:label.${code}`)])) as UnitLabels;
        return parseIngredientList(text, labels);
    }, [text, t]);
    const isList = parsed.length > 1;

    // Количество или единицу уже указали в полях: числа в названии его часть, например «Сливки 33»
    const isTyped = amount !== null || unit !== null;
    const name = text.trim();
    const items = isList || !isTyped ? parsed : name ? [{ name, amount, unit }] : [];
    const hasItems = items.length > 0;
    const shown = isTyped || isList ? { amount, unit } : { amount: parsed[0]?.amount ?? null, unit: parsed[0]?.unit ?? null };
    const canAdd = hasItems && (shown.amount === null || shown.amount > 0);

    const add = () => {
        if (!hasItems) return;
        onAdd(items);
        setText("");
        setAmount(null);
        setUnit(null);
    };

    const addAndContinue = () => {
        if (!canAdd) return;
        add();
        nameRef.current?.focus();
    };

    // Перешли от названия к полям: найденное в тексте остаётся в них, а в названии только название
    const splitText = () => {
        if (isTyped || parsed.length !== 1) return;
        setText(parsed[0].name);
        setAmount(parsed[0].amount);
        setUnit(parsed[0].unit);
    };

    // Набрали и не нажали галочку: форма заберёт строку сама при сохранении, смене раздела или выходе
    const addPending = useEffectEvent(add);
    useEffect(() => {
        if (!hasItems) return;
        const flush = () => addPending();
        pending.add(flush);
        return () => void pending.delete(flush);
    }, [hasItems, pending]);

    // Enter ведёт от названия к количеству, а когда оно уже есть, добавляет
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        // В японском и китайском Enter сначала подтверждает набранное слово
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.defaultPrevented) return;
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();

        const hasQuantity = isList || shown.amount !== null || shown.unit !== null;
        if (event.target === nameRef.current && !hasQuantity) rowRef.current?.querySelector("input")?.focus();
        else addAndContinue();
    };

    return (
        <div className={styles.quick}>
            <div ref={rowRef} className={styles.addRow} onKeyDown={handleKeyDown}>
                <textarea
                    ref={nameRef}
                    rows={1}
                    value={text}
                    className={styles.addName}
                    enterKeyHint="next"
                    placeholder={t("ingredients.name")}
                    aria-label={t("ingredients.name")}
                    onChange={event => setText(event.target.value)}
                    onBlur={splitText}
                />
                {!isList && (
                    <>
                        <AmountInput value={shown.amount} onChange={setAmount} label={t("ingredients.amount")} className={styles.amount} />
                        <UnitSelect value={shown.unit} onChange={setUnit} onNext={() => addRef.current?.focus()} className={styles.unit} />
                        {/* Фокус остаётся в поле: клавиатура не прячется, можно вводить следующий */}
                        <button ref={addRef} type="button" className={styles.done} aria-label={t("ingredients.pasteSubmit", { count: 1 })}
                            disabled={!canAdd} onPointerDown={event => event.preventDefault()} onClick={addAndContinue}>
                            <CheckIcon />
                        </button>
                    </>
                )}
            </div>
            {isList && (
                <>
                    <ul className={styles.found}>
                        {items.map((item, index) => <li key={index}><strong>{item.name}</strong><span>{format(item)}</span></li>)}
                    </ul>
                    <button type="button" className={styles.addList} onClick={addAndContinue}>
                        {t("ingredients.pasteSubmit", { count: items.length })}
                    </button>
                </>
            )}
            {hasHint && !isList && <p>{t("ingredients.quickHint", { example: t("ingredients.quickExample") })}</p>}
        </div>
    );
}
