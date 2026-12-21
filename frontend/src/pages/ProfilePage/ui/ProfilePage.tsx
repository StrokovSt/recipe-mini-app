import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import { useCategories } from "@/entities/category";
import { useMe } from "@/entities/user";
import { LANGUAGES } from "@/shared/config/i18n";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { getTelegram } from "@/shared/lib/telegram";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import { formatTelegramId } from "../lib/formatTelegramId";
import { AccountSection } from "./AccountSection/AccountSection";

import styles from "./ProfilePage.module.scss";

const ProfilePage = () => {
    const goBack = useGoBack(AppRoute.Home);
    const { t, i18n } = useTranslation(["profile", "common", "menu"]);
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
        <BookPage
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
                <div className={styles.identity}>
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
                </div>

                <div className={styles.info}>
                    {mode === "wide" && <h2>{t("info.title")}</h2>}
                    <dl>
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
                </div>

                {me && <AccountSection user={me} isTelegram={Boolean(user)} />}
            </div>

            {user && <p className={styles.synced}>{t("synced")}</p>}
        </BookPage>
    );
};

export default ProfilePage;
