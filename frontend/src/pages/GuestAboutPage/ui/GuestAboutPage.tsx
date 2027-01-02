import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { PLUS_PRICES } from "@recipe/common";

import { AppRoute } from "@/app/router";
import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import logo from "@/shared/assets/images/logo.webp";
import logoDark from "@/shared/assets/images/logo-dark.webp";
import { CatStill } from "@/shared/ui/Cat";
import { PageWrapper } from "@/shared/ui/PageWrapper";

import styles from "./GuestAboutPage.module.scss";

const STEPS = [
    { name: "send", scene: "search" },
    { name: "sort", scene: "parse" },
    { name: "cook", scene: "read" },
] as const;
const FREE = ["imports", "book", "manual"] as const;
const PLUS = ["imports", "all"] as const;
const SAVING_PERCENT = Math.round((1 - PLUS_PRICES.year / 12 / PLUS_PRICES.month) * 100);
const MAIL = "hello@kokorolist.com";

// «О приложении» для тех, кто ещё не вошёл: как работает Kokoro, сколько стоит и документы
const GuestAboutPage = () => {
    const { t, i18n } = useTranslation(["about", "auth", "subscription", "common"]);
    // Документы есть на русском и английском
    const documents = i18n.language === "ru" ? "" : "/en";
    const formatPrice = (value: number) => new Intl.NumberFormat(i18n.language, {
        style: "currency",
        currency: "USD",
        currencyDisplay: "narrowSymbol",
        minimumFractionDigits: value ? 2 : 0,
    }).format(value);

    return (
        <PageWrapper title={t("title")} className={styles.page}>
            <div className={styles.top}>
                <Link to={AppRoute.Home}>
                    <img className={styles.logo} src={logo} alt={t("common:appName")} loading="lazy" />
                    <img className={styles.logoDark} src={logoDark} alt={t("common:appName")} loading="lazy" />
                </Link>
                <Link className={styles.enter} to={AppRoute.Home}>{t("guest.enter")}</Link>
            </div>

            <h1 className={styles.title}>{t("subtitle")}</h1>

            <section>
                <h2>{t("guest.how")}</h2>
                <ol className={styles.steps}>
                    {STEPS.map(({ name, scene }) => (
                        <li key={name}>
                            <div className={styles.cat}><CatStill scene={scene} /></div>
                            <div>
                                <h3>{t(`guest.steps.${name}.title`)}</h3>
                                <p>{t(`guest.steps.${name}.text`)}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            </section>

            <section>
                <h2>{t("guest.prices")}</h2>
                <div className={styles.plans}>
                    <article>
                        <h3>{t("guest.free.title")}</h3>
                        <p className={styles.price}><strong>{formatPrice(0)}</strong></p>
                        <p className={styles.note}>{t("guest.free.note")}</p>
                        <ul>
                            {FREE.map((item) => <li key={item}><CheckIcon aria-hidden />{t(`guest.free.${item}`)}</li>)}
                        </ul>
                    </article>
                    <article>
                        <h3>{t("subscription:plus")}</h3>
                        <p className={styles.price}><strong>{formatPrice(PLUS_PRICES.month)}</strong>{t("guest.plus.month")}</p>
                        <p className={styles.note}>
                            {t("guest.plus.year", { price: formatPrice(PLUS_PRICES.year) })}
                            <b className={styles.discount}>−{SAVING_PERCENT}%</b>
                        </p>
                        <ul>
                            {PLUS.map((item) => <li key={item}><CheckIcon aria-hidden />{t(`guest.plus.${item}`)}</li>)}
                        </ul>
                    </article>
                </div>
                <Link className={styles.start} to={AppRoute.Home}>{t("guest.start")}</Link>
            </section>

            <footer>
                <nav>
                    <a href={`${documents}/terms.html`} target="_blank" rel="noreferrer">{t("guest.terms")}</a>
                    <a href={`${documents}/refund.html`} target="_blank" rel="noreferrer">{t("guest.refund")}</a>
                    <a href={`${documents}/privacy.html`}>{t("auth:privacy")}</a>
                    <a href={`mailto:${MAIL}`}>{MAIL}</a>
                </nav>
                <p>© 2027 Kokoro, Roman Bondarev</p>
            </footer>
        </PageWrapper>
    );
};

export default GuestAboutPage;
