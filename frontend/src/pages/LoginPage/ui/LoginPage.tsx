import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { signIn } from "@/features/auth";
import GoogleIcon from "@/shared/assets/icons/icon-google.svg?react";
import TelegramIcon from "@/shared/assets/icons/source/icon-telegram.svg?react";
import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { PageWrapper } from "@/shared/ui/PageWrapper";

import { LoginLandscape } from "./LoginLandscape";

import styles from "./LoginPage.module.scss";

const LoginPage = () => {
    const { t } = useTranslation(["auth", "common", "profile"]);
    // isPending держится до ухода на страницу Google: кнопку не нажать дважды, на ней — «Открываем Google…»
    const { mutate, isPending, isError } = useMutation({ mutationFn: signIn });
    // Google вернул с ошибкой: ?error=<код> в адресе
    const [searchParams] = useSearchParams();
    const hasError = isError || searchParams.has("error");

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
                            {isPending ? t("opening", { provider: "Google" }) : t("google")}
                        </button>

                        <p className={styles.or}>{t("or")}</p>

                        {/* Вход через Телеграм на сайте появится после деплоя: кнопке Телеграма нужен настоящий https-адрес.
                            Неактивная кнопка без подписи выглядит сломанной: говорим, что вход появится позже */}
                        <button type="button" className={styles.telegram} disabled>
                            <TelegramIcon className={styles.telegramIcon} aria-hidden />
                            {t("telegram")}
                            <span className={styles.soon}>{t("profile:accounts.soon")}</span>
                        </button>

                        {hasError ? (
                            <p className={styles.error} role="alert">{t("error")}</p>
                        ) : (
                            <p className={styles.note}>{t("newAccount")}</p>
                        )}
                        {/* Обычная ссылка, не роутер: политика лежит отдельной статической страницей в public */}
                        <a className={styles.privacy} href="/privacy.html">{t("privacy")}</a>
                    </section>
                </div>
                <LoginLandscape />
            </div>
        </PageWrapper>
    );
};

export default LoginPage;
