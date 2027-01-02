import clsx from "clsx";
import { type KeyboardEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { PLUS_PRICES, type SubscriptionPeriod } from "@recipe/common";

import CheckIcon from "@/shared/assets/icons/icon-check.svg?react";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { RegularButton } from "@/shared/ui/Buttons";
import { CatStill } from "@/shared/ui/Cat";

import { loadPaddle } from "../../lib/paddle";
import { useCheckout } from "../../model/useCheckout";

import styles from "./PlusSheet.module.scss";

const GIFTS = ["imports", "book"] as const;
const PERIODS: SubscriptionPeriod[] = ["year", "month"];

const YEAR_BY_MONTH = PLUS_PRICES.year / 12;
const SAVING_PERCENT = Math.round((1 - YEAR_BY_MONTH / PLUS_PRICES.month) * 100);

interface Props {
    isOpen: boolean;
    onClose: () => void;
}

// Что даёт Kokoro Плюс, выбор срока и переход к оплате
export const PlusSheet = ({ isOpen, onClose }: Props) => {
    const { t, i18n } = useTranslation("subscription");
    const [period, setPeriod] = useState<SubscriptionPeriod>("year");
    const checkout = useCheckout();

    useEffect(() => {
        if (isOpen) loadPaddle().catch(() => {});
    }, [isOpen]);

    const formatPrice = (value: number) =>
        new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" }).format(value);
    const price = formatPrice(PLUS_PRICES[period]);
    // Документы есть на русском и английском
    const documents = i18n.language === "ru" ? "" : "/en";

    // Вариантов два: любая стрелка выбирает другой, как у обычных радиокнопок
    const keyDownHandler = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (!event.key.startsWith("Arrow")) return;
        event.preventDefault();
        const next = event.currentTarget.nextElementSibling ?? event.currentTarget.previousElementSibling;
        (next as HTMLElement | null)?.focus();
        setPeriod(period === "year" ? "month" : "year");
    };

    return (
        <BottomSheet
            isOpen={isOpen}
            onClose={onClose}
            title={t("plus")}
            subtitle={t("sheet.subtitle")}
            footer={
                <div className={styles.footer}>
                    <RegularButton
                        className={styles.buy}
                        type="button"
                        label={t(period === "year" ? "sheet.buyYear" : "sheet.buyMonth", { price })}
                        onClick={() => {
                            // Открытая шторка не пускала бы в окно Paddle ни клики, ни клавиатуру
                            onClose();
                            void checkout(period);
                        }}
                    />
                    <p>{t("sheet.note")}</p>
                    <p className={styles.links}>
                        <a href={`${documents}/terms.html`} target="_blank" rel="noreferrer">{t("sheet.terms")}</a>
                        <a href={`${documents}/refund.html`} target="_blank" rel="noreferrer">{t("sheet.refund")}</a>
                    </p>
                </div>
            }
        >
            <div className={styles.sheet}>
                <div className={styles.cat}><CatStill scene="read" /></div>

                <ul className={styles.gifts}>
                    {GIFTS.map((gift) => (
                        <li key={gift}>
                            <CheckIcon aria-hidden />
                            <span><strong>{t(`sheet.gifts.${gift}.title`)}</strong>{t(`sheet.gifts.${gift}.text`)}</span>
                        </li>
                    ))}
                </ul>

                <div className={styles.prices} role="radiogroup" aria-label={t("plan.period")}>
                    {PERIODS.map((item) => (
                        <button
                            key={item}
                            type="button"
                            role="radio"
                            aria-checked={item === period}
                            tabIndex={item === period ? 0 : -1}
                            className={clsx(styles.price, item === period && styles.selected)}
                            onClick={() => setPeriod(item)}
                            onKeyDown={keyDownHandler}
                        >
                            <span>{t(`plan.${item}`)}</span>
                            <strong>{formatPrice(PLUS_PRICES[item])}</strong>
                            <small>
                                {item === "year"
                                    ? t("sheet.saving", { price: formatPrice(YEAR_BY_MONTH), percent: SAVING_PERCENT })
                                    : t("sheet.monthly")}
                            </small>
                        </button>
                    ))}
                </div>
            </div>
        </BottomSheet>
    );
};
