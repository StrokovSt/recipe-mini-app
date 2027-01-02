import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useMe } from "@/entities/user";
import { AnimationsSwitch, ThemePicker } from "@/features/app-settings";
import { LanguageList, RecipeLanguageList } from "@/features/select-language";
import { PlanCard } from "@/features/subscription";
import { getTelegram } from "@/shared/lib/telegram";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SectionCard } from "@/shared/ui/SectionCard";
import { SegmentedControl } from "@/shared/ui/SegmentedControl";
import { AccountSection, UserCard } from "@/widgets/Account";
import { BookPage } from "@/widgets/BookPage";

import styles from "./AccountPage.module.scss";

// Компьютер: профиль и настройки на одной странице. По отдельности на широком экране они полупустые.
// На телефоне и планшете у каждого адреса своя страница
const AccountPage = () => {
    const { t } = useTranslation(["settings", "menu"]);
    const { data: me } = useMe();
    const isTelegram = Boolean(getTelegram()?.initDataUnsafe?.user);
    // Два языка делят один список: ещё одна карточка сломала бы три колонки
    const [languageTab, setLanguageTab] = useState<"interface" | "recipes">("interface");
    const title = t("menu:account");

    return (
        <BookPage noSearch title={title} width="overview">
            <PageTitle title={title} />

            <div className={styles.layout}>
                <div className={styles.column}>
                    <UserCard detailed />
                    {me && <AccountSection user={me} isTelegram={isTelegram} />}
                </div>

                <div className={styles.column}>
                    {me && <PlanCard user={me} />}
                    <SectionCard
                        className={styles.appearance}
                        title={t("appearance.title")}
                        description={t("appearance.description")}
                    >
                        <ThemePicker />
                    </SectionCard>
                    <AnimationsSwitch className={styles.motion} />
                </div>

                <SectionCard
                    className={styles.language}
                    title={t("language.title")}
                    description={t(languageTab === "interface" ? "language.description" : "recipeLanguage.description")}
                >
                    <SegmentedControl
                        label={t("language.title")}
                        options={[
                            { id: "interface", label: t("recipeLanguage.interfaceTab") },
                            { id: "recipes", label: t("recipeLanguage.recipesTab") },
                        ]}
                        value={languageTab}
                        onChange={setLanguageTab}
                    />
                    {languageTab === "interface" ? <LanguageList compact /> : <RecipeLanguageList compact />}
                </SectionCard>
            </div>
        </BookPage>
    );
};

export default AccountPage;
