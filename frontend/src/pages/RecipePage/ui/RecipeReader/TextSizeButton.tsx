import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/shared/ui/Buttons";
import { SegmentedControl } from "@/shared/ui/SegmentedControl";

import { TEXT_SIZES, type TextSize } from "../../model/textSize";

import styles from "./TextSizeButton.module.scss";

interface TextSizeButtonProps {
    value: TextSize;
    onChange: (size: TextSize) => void;
}

// «Aa» в шапке режима чтения: под кнопкой переключатель размера. Окошко не закрывается, чтобы сравнить размеры на самом тексте
export function TextSizeButton({ value, onChange }: TextSizeButtonProps) {
    const { t } = useTranslation("recipe");

    const options = TEXT_SIZES.map((size) => ({
        id: size,
        label: (
            <>
                <span className={styles[size]} aria-hidden>A</span>
                <span className={styles.name}>{t(`textSize.${size}`)}</span>
            </>
        ),
    }));

    return (
        <Popover>
            <PopoverButton as={Fragment}>
                <IconButton round type="button" className={styles.trigger} aria-label={t("textSize.title")}>
                    <span aria-hidden>Aa</span>
                </IconButton>
            </PopoverButton>

            <PopoverPanel transition anchor="bottom end" className={styles.panel}>
                <SegmentedControl options={options} value={value} onChange={onChange} label={t("textSize.title")} />
            </PopoverPanel>
        </Popover>
    );
}
