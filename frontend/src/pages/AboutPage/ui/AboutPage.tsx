import type { ComponentType, SVGProps } from "react";
import { useTranslation } from "react-i18next";

import { AppRoute } from "@/app/router";
import ImageIcon from "@/shared/assets/icons/icon-image.svg?react";
import InfoIcon from "@/shared/assets/icons/icon-info.svg?react";
import LinkIcon from "@/shared/assets/icons/icon-link.svg?react";
import SearchIcon from "@/shared/assets/icons/icon-search.svg?react";
import seal from "@/shared/assets/images/seal.webp";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { SectionCard } from "@/shared/ui/SectionCard";
import { AppMenuButton } from "@/widgets/AppMenu";
import { BookPage } from "@/widgets/BookPage";

import { version } from "../../../../package.json";

import styles from "./AboutPage.module.scss";

const FEATURES = ["import", "sources", "nutrition", "search"] as const;

// Размер и decoding: печать встаёт на место вместе с текстом, а не сдвигает его, когда догрузится
const SEAL = { src: seal, width: 384, height: 388, decoding: "sync" } as const;
new Image().src = seal;

// Иконки возможностей на компьютере
const FEATURE_ICONS: Record<(typeof FEATURES)[number], ComponentType<SVGProps<SVGSVGElement>>> = {
    import: ImageIcon,
    sources: LinkIcon,
    nutrition: InfoIcon,
    search: SearchIcon,
};

// Коротко о приложении: печать с названием, описание, версия и что умеет
const AboutPage = () => {
    const goBack = useGoBack(AppRoute.Home);
    const { t } = useTranslation(["about", "common"]);
    const mode = useLayoutMode();
    const isDesktop = mode === "desktop" || mode === "wide";

    return (
        <BookPage
            noSearch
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

            {/* Компьютер: карточка, возможности плитками, фраза. Телефон и планшет: всё в колонку */}
            {isDesktop ? (
                <div className={styles.layout}>
                    <section className={styles.intro}>
                        <img {...SEAL} className={styles.stamp} alt="" />
                        <div className={styles.introText}>
                            <h2 className={styles.appName}>{t("common:appName")}</h2>
                            <p className={styles.description}>{t("description")}</p>
                            <span className={styles.version}>{t("version", { version })}</span>
                        </div>
                    </section>

                    <section className={styles.featuresBlock}>
                        <h2 className={styles.featuresTitle}>{t("features.title")}</h2>
                        <ul className={styles.featureTiles}>
                            {FEATURES.map((feature) => {
                                const Icon = FEATURE_ICONS[feature];

                                return (
                                    <li key={feature} className={styles.featureTile}>
                                        <span className={styles.featureIcon}>
                                            <Icon aria-hidden />
                                        </span>
                                        {t(`features.${feature}`)}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>

                    <p className={styles.quote}>
                        <img {...SEAL} className={styles.quoteSeal} alt="" />
                        {t("madeWith")}
                    </p>
                </div>
            ) : (
                <>
                    <section className={styles.hero}>
                        {/* Название уже на печати, отдельной подписью не дублируем */}
                        <img {...SEAL} className={styles.stamp} alt={t("common:appName")} />
                        <p className={styles.description}>{t("description")}</p>
                        <span className={styles.version}>{t("version", { version })}</span>
                    </section>

                    <SectionCard mark="一" title={t("features.title")} description={t("features.description")}>
                        <ul className={styles.features}>
                            {FEATURES.map((feature) => (
                                <li key={feature}>{t(`features.${feature}`)}</li>
                            ))}
                        </ul>
                    </SectionCard>

                    <p className={styles.madeWith}>{t("madeWith")}</p>
                </>
            )}
        </BookPage>
    );
};

export default AboutPage;
