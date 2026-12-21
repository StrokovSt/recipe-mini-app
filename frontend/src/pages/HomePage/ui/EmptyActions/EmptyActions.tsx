import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { useMe } from "@/entities/user";
import FormIcon from "@/shared/assets/icons/icon-form.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { MessageButton } from "@/shared/ui/Message";
import { preloadLoader } from "@/shared/ui/Spinner";

// Пустая коллекция: два способа добавить первый рецепт прямо отсюда, те же, что на странице «Новый рецепт»
export const EmptyActions = () => {
    const { t } = useTranslation("home");
    const navigate = useNavigate();
    const { data: user } = useMe();

    const handleImport = () => {
        // Распознавание выключено: на странице «Новый рецепт» это объяснено
        if (user?.aiEnabled === false) {
            navigate(AppRoute.AddRecipe);
            return;
        }

        preloadLoader("catMagnifier");
        navigate(AppRoute.ImportRecipe);
    };

    return (
        <>
            <MessageButton icon={<LinkIcon aria-hidden />} label={t("empty.import")} onClick={handleImport} />
            <MessageButton
                icon={<FormIcon aria-hidden />}
                secondary
                label={t("empty.manual")}
                onClick={() => navigate(AppRoute.CreateRecipe)}
            />
        </>
    );
};
