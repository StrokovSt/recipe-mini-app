import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router";
import FormIcon from "@/shared/assets/icons/icon-form.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import { MessageButton } from "@/shared/ui/Message";

// Пустая коллекция: два способа добавить первый рецепт прямо отсюда, те же, что на странице «Новый рецепт»
export const EmptyActions = () => {
    const { t } = useTranslation("home");
    const navigate = useNavigate();

    return (
        <>
            {/* Импорт — на странице «Новый рецепт». Если распознавание выключено, там это объяснено */}
            <MessageButton
                icon={<LinkIcon aria-hidden />}
                label={t("empty.import")}
                onClick={() => navigate(AppRoute.AddRecipe)}
            />
            <MessageButton
                icon={<FormIcon aria-hidden />}
                secondary
                label={t("empty.manual")}
                onClick={() => navigate(AppRoute.CreateRecipe)}
            />
        </>
    );
};
