import { useTranslation } from "react-i18next";

import { LANGUAGES } from "@/shared/config/i18n";

import { useRecipeLanguage } from "../model/useRecipeLanguage";
import { LanguageRow } from "./LanguageRow";
import { RecipeLanguageList } from "./RecipeLanguageList";

// Язык рецептов. По умолчанию — как в интерфейсе
export const RecipeLanguageSelect = () => {
    const { t, i18n } = useTranslation("settings");
    const { value } = useRecipeLanguage();
    const current = LANGUAGES.find(({ code }) => code === (value ?? i18n.language)) ?? LANGUAGES[0];

    return (
        <LanguageRow
            code={current.code}
            name={value ? current.nativeName : t("recipeLanguage.asInterface")}
            hint={value ? current.englishName : current.nativeName}
            sheetTitle={t("recipeLanguage.title")}
            sheetSubtitle={t("recipeLanguage.description")}
        >
            {(close) => <RecipeLanguageList onSelect={close} />}
        </LanguageRow>
    );
};
