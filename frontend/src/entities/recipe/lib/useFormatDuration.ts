import { useTranslation } from "react-i18next";

// Время рецепта на текущем языке: «40 мин», «2 ч», «2 ч 20 мин»
export const useFormatDuration = () => {
    const { t } = useTranslation("common");

    return (total: number) => {
        const hours = Math.floor(total / 60);
        const minutes = total % 60;

        return [
            hours > 0 && t("hours", { count: hours }),
            (minutes > 0 || hours === 0) && t("minutes", { count: minutes }),
        ].filter(Boolean).join(" ");
    };
};
