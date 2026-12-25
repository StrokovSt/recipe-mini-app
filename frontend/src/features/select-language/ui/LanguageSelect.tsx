import { useTranslation } from "react-i18next";

import { LANGUAGES } from "@/shared/config/i18n";

import { LanguageList } from "./LanguageList";
import { LanguageRow } from "./LanguageRow";

// Язык интерфейса
export const LanguageSelect = () => {
    const { t, i18n } = useTranslation("settings");
    const current = LANGUAGES.find((language) => language.code === i18n.language) ?? LANGUAGES[0];

    return (
        <LanguageRow
            code={current.code}
            name={current.nativeName}
            hint={current.englishName}
            sheetTitle={t("language.sheetTitle")}
            sheetSubtitle={t("language.available", { count: LANGUAGES.length })}
        >
            {(close) => <LanguageList onSelect={close} />}
        </LanguageRow>
    );
};
