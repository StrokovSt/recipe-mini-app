import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import { formatTelegramId, useMe } from "@/entities/user";
import { LANGUAGES } from "@/shared/config/i18n";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { getTelegram } from "@/shared/lib/telegram";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { AccountSection, UserCard } from "@/widgets/Account";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import styles from "./ProfilePage.module.scss";

const ProfilePage = () => {
    const goBack = useGoBack(AppRoute.Home);
    const { t, i18n } = useTranslation(["profile", "common"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const { data: me } = useMe();
    const user = getTelegram()?.initDataUnsafe?.user;
    const language = LANGUAGES.find(({ code }) => code === i18n.language) ?? LANGUAGES[0];

    return (
        <BookPage
            title={t("title")}
            width="overview"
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
            {isDesktop && <PageTitle title={t("title")} />}
            <div className={styles.layout}>
                <UserCard />

                <div className={styles.info}>
                    {mode === "wide" && <h2>{t("info.title")}</h2>}
                    <dl>
                        {user && (
                            <div className={styles.row}>
                                <dt>{t("info.telegramId")}</dt>
                                <dd>{formatTelegramId(user.id)}</dd>
                            </div>
                        )}
                        <div className={styles.row}>
                            <dt>{t("info.language")}</dt>
                            <dd>{language.nativeName}</dd>
                        </div>
                    </dl>
                </div>

                {me && <AccountSection user={me} isTelegram={Boolean(user)} />}
            </div>

            {user && <p className={styles.synced}>{t("synced")}</p>}
        </BookPage>
    );
};

export default ProfilePage;
