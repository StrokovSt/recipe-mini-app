import { useTranslation } from "react-i18next";

import type { Ingredient } from "@recipe/common";

// Количество ингредиента на текущем языке: «200 г», «2 зубчика», «по вкусу», «~200 г» — оценил ИИ.
// Без количества и единицы — пустая строка
export const useFormatQuantity = () => {
    const { t, i18n } = useTranslation("units");

    return ({ amount, unit, approx }: Pick<Ingredient, "amount" | "unit" | "approx">) => {
        if (amount === null) return unit === null ? "" : t(`label.${unit}`);
        const quantity = unit === null ? new Intl.NumberFormat(i18n.language).format(amount) : t(`quantity.${unit}`, { count: amount });
        return approx ? `~${quantity}` : quantity;
    };
};
