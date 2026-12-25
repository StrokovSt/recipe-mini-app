import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import { AnimationsSwitch, ThemeSwitch } from "@/features/app-settings";
import { LanguageSelect, RecipeLanguageSelect } from "@/features/select-language";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { SectionCard } from "@/shared/ui/SectionCard";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import styles from "./SettingsPage.module.scss";

// Телефон и планшет. На компьютере по этому адресу открывается AccountPage
const SettingsPage = () => {
    const { t } = useTranslation(["settings", "common"]);
    const mode = useLayoutMode();
    const goBack = useGoBack(AppRoute.Home);

    return (
        <BookPage
            title={t("title")}
            className={styles.page}
            header={
                <PageHeader className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{t("title")}</h1>
                        <p className={styles.subtitle}>{t("subtitle")}</p>
                    </div>
                    {/* Телефон: страница из меню, вместо «Назад» тот же бургер. Внизу остаётся навигация */}
                    {mode === "phone" ? (
                        <AppMenuButton className={styles.back} />
                    ) : (
                        <IconButton
                            icon="back"
                            round
                            className={styles.back}
                            type="button"
                            aria-label={t("common:back")}
                            onClick={goBack}
                        />
                    )}
                </PageHeader>
            }
        >
            <SectionCard mark="一" title={t("appearance.title")} description={t("appearance.description")}>
                <ThemeSwitch />
            </SectionCard>
            <SectionCard mark="二" title={t("language.title")} description={t("language.description")}>
                <LanguageSelect />
            </SectionCard>
            <SectionCard mark="三" title={t("recipeLanguage.title")} description={t("recipeLanguage.description")}>
                <RecipeLanguageSelect />
            </SectionCard>
            <SectionCard mark="四" title={t("motion.title")} description={t("motion.description")}>
                <AnimationsSwitch />
            </SectionCard>
        </BookPage>
    );
};

export default SettingsPage;
