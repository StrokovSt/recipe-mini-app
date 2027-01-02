import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { useTelegramLogin } from "@/entities/user";
import { signIn } from "@/features/auth";
import GoogleIcon from "@/shared/assets/icons/icon-google.svg?react";
import TelegramIcon from "@/shared/assets/icons/source/icon-telegram.svg?react";
import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { PageWrapper } from "@/shared/ui/PageWrapper";

import styles from "./LoginPage.module.scss";

const LoginPage = () => {
    const { t, i18n } = useTranslation(["auth", "common", "profile"]);
    // isPending держится до ухода на страницу Google: кнопку не нажать дважды, на ней — «Открываем Google…»
    const { mutate, isPending, isError, variables } = useMutation({ mutationFn: signIn });
    const canUseTelegram = useTelegramLogin();
    // Google вернул с ошибкой: ?error=<код> в адресе
    const [searchParams] = useSearchParams();
    const hasError = isError || searchParams.has("error");

    // Политика есть на русском и английском: остальным языкам показываем английскую
    const privacyUrl = i18n.language === "ru" ? "/privacy.html" : "/en/privacy.html";

    return (
        <PageWrapper title={t("signIn")} className={styles.page}>
            <div className={styles.scene}>
                <div className={styles.layout}>
                    <section className={styles.intro}>
                        {/* lazy: логотип другой темы спрятан в CSS, такой браузер не качает */}
                        <img className={styles.logo} src={logo} alt={t("common:appName")} loading="lazy" />
                        <img className={styles.logoDark} src={logoDark} alt={t("common:appName")} loading="lazy" />
                        <h1 className={styles.title}>{t("title")}</h1>
                        <p className={styles.description}>{t("description")}</p>
                    </section>

                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>{t("signIn")}</h2>

                        <button type="button" className={styles.google} disabled={isPending} onClick={() => mutate("google")}>
                            <span className={styles.googleMark}>
                                <GoogleIcon aria-hidden />
                            </span>
                            {/* Названия сервисов не переводятся */}
                            {isPending && variables === "google" ? t("opening", { provider: "Google" }) : t("google")}
                        </button>

                        <p className={styles.or}>{t("or")}</p>

                        {/* Вход через Телеграм включают на сервере. Пока его нет, неактивная кнопка без подписи
                            выглядит сломанной: говорим, что вход появится позже */}
                        <button
                            type="button"
                            className={styles.telegram}
                            disabled={!canUseTelegram || isPending}
                            onClick={() => mutate("telegram")}
                        >
                            <TelegramIcon className={styles.telegramIcon} aria-hidden />
                            {isPending && variables === "telegram" ? t("opening", { provider: "Telegram" }) : t("telegram")}
                            {!canUseTelegram && <span className={styles.soon}>{t("profile:accounts.soon")}</span>}
                        </button>

                        {hasError ? (
                            <p className={styles.error} role="alert">{t("error")}</p>
                        ) : (
                            <p className={styles.note}>{t("newAccount")}</p>
                        )}
                        <Link className={styles.about} to={AppRoute.About}>{t("about")}</Link>
                        {/* Обычная ссылка, не роутер: политика лежит отдельной статической страницей в public */}
                        <a className={styles.privacy} href={privacyUrl}>{t("privacy")}</a>
                    </section>
                </div>
            </div>
        </PageWrapper>
    );
};

export default LoginPage;
