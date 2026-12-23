import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import { AnimationsSwitch, ThemePicker, ThemeSwitch } from "@/features/app-settings";
import { LanguageSelect } from "@/features/select-language";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SectionCard } from "@/shared/ui/SectionCard";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import styles from "./SettingsPage.module.scss";

const SettingsPage = () => {
    const { t } = useTranslation(["settings", "common"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const goBack = useGoBack(AppRoute.Home);

    const languageCard = (
        <SectionCard mark="二" title={t("language.title")} description={t("language.description")}>
            <LanguageSelect />
        </SectionCard>
    );

    const motionCard = (
        <SectionCard mark="三" title={t("motion.title")} description={t("motion.description")}>
            <AnimationsSwitch />
        </SectionCard>
    );

    return (
        <BookPage
            title={t("title")}
            width="overview"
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
            {isDesktop && <PageTitle title={t("title")} />}

            {isDesktop ? (
                <div className={styles.cards}>
                    <SectionCard
                        mark="一"
                        title={t("appearance.title")}
                        description={t("appearance.description")}
                        className={styles.appearance}
                    >
                        <ThemePicker />
                    </SectionCard>
                    {languageCard}
                    {motionCard}
                </div>
            ) : (
                <>
                    <SectionCard mark="一" title={t("appearance.title")} description={t("appearance.description")}>
                        <ThemeSwitch />
                    </SectionCard>
                    {languageCard}
                    {motionCard}
                </>
            )}
        </BookPage>
    );
};

export default SettingsPage;
