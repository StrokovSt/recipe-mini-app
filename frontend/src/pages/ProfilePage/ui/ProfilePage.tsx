import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import { useCategories } from "@/entities/category";
import { useMe } from "@/entities/user";
import { LANGUAGES } from "@/shared/config/i18n";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { getTelegram } from "@/shared/lib/telegram";
import { Breadcrumbs } from "@/shared/ui/Breadcrumbs";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { PageWrapper } from "@/shared/ui/PageWrapper";

import { formatTelegramId } from "../lib/formatTelegramId";
import { AccountSection } from "./AccountSection/AccountSection";

import styles from "./ProfilePage.module.scss";

const ProfilePage = () => {
    const goBack = useGoBack(AppRoute.Home);
    const { t, i18n } = useTranslation(["profile", "common", "menu", "footer"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";
    const { data: categories = [] } = useCategories();

    const { data: me } = useMe();
    // Число рецептов приходит с профилем: ради него весь список рецептов не грузим
    const recipeCount = me?.recipeCount ?? 0;

    // В Телеграме имя и фото из Телеграма, на сайте — из аккаунта (Google). Нет имени — гость «Шеф»
    const user = getTelegram()?.initDataUnsafe?.user;
    const name = user?.first_name ?? (me?.name || t("menu:guest"));
    const photo = user?.photo_url ?? me?.image;
    const language = LANGUAGES.find(({ code }) => code === i18n.language) ?? LANGUAGES[0];

    return (
        <PageWrapper
            width="narrow"
            className={styles.page}
            header={
                // Компьютер: путь к странице в шапке, заголовок в контенте. Телефон и планшет: заголовок в шапке
                isDesktop ? (
                    <PageHeader>
                        <Breadcrumbs label={t("common:breadcrumbs")} items={[{ label: t("footer:collection"), to: AppRoute.Home }, { label: t("title") }]} />
                    </PageHeader>
                ) : (
                <PageHeader className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{t("title")}</h1>
                        <p className={styles.subtitle}>{t("subtitle")}</p>
                    </div>
                    <IconButton
                        icon="back"
                        round
                        className={styles.back}
                        type="button"
                        aria-label={t("common:back")}
                        onClick={goBack}
                    />
                </PageHeader>
                )
            }
        >
            {isDesktop && <PageTitle title={t("title")} hint={t("subtitle")} />}
            <section className={styles.user}>
                {photo ? (
                    <img className={styles.avatar} src={photo} alt="" referrerPolicy="no-referrer" />
                ) : (
                    <span className={styles.avatar} aria-hidden>{name[0]}</span>
                )}
                <h2 className={styles.name}>{name}</h2>
                {user?.username && <p className={styles.username}>@{user.username}</p>}
            </section>

            <div className={styles.stats}>
                <p className={styles.stat}>
                    <span className={styles.value}>{recipeCount}</span>
                    {t("stats.recipes", { count: recipeCount })}
                </p>
                <p className={styles.stat}>
                    <span className={styles.value}>{categories.length}</span>
                    {t("stats.categories", { count: categories.length })}
                </p>
            </div>

            <dl className={styles.info}>
                <div className={styles.row}>
                    <dt>{t("info.name")}</dt>
                    <dd>{name}</dd>
                </div>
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

            {me && <AccountSection user={me} isTelegram={Boolean(user)} />}

            {user && <p className={styles.synced}>{t("synced")}</p>}
        </PageWrapper>
    );
};

export default ProfilePage;
