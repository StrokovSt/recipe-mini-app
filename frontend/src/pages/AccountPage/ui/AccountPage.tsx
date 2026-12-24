import { useTranslation } from "react-i18next";

import { useMe } from "@/entities/user";
import { AnimationsSwitch, ThemePicker } from "@/features/app-settings";
import { LanguageList } from "@/features/select-language";
import { getTelegram } from "@/shared/lib/telegram";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SectionCard } from "@/shared/ui/SectionCard";
import { AccountSection, UserCard } from "@/widgets/Account";
import { BookPage } from "@/widgets/BookPage";

import styles from "./AccountPage.module.scss";

// Компьютер: профиль и настройки на одной странице. По отдельности на широком экране они полупустые.
// На телефоне и планшете у каждого адреса своя страница
const AccountPage = () => {
    const { t } = useTranslation(["settings", "menu"]);
    const { data: me } = useMe();
    const isTelegram = Boolean(getTelegram()?.initDataUnsafe?.user);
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
                    description={t("language.description")}
                >
                    <LanguageList compact />
                </SectionCard>
            </div>
        </BookPage>
    );
};

export default AccountPage;
