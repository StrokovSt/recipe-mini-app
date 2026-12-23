import { Description, Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import clsx from "clsx";
import { m, useMotionValue } from "motion/react";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useCloseOnBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";

import { usePullToClose } from "../lib/usePullToClose";

import styles from "./BottomSheet.module.scss";

interface BottomSheetProps {
    isOpen: boolean;
    onClose: () => void;
    children: ReactNode;
    title?: string;
    // Курсивная подпись под заголовком
    subtitle?: string;
    // Своё содержимое шапки вместо заголовка и подписи
    header?: ReactNode;
    footer?: ReactNode;
    // Системная «Назад» закрывает шторку. Выключается, где «Назад» уже занята (шторка подтверждения ухода)
    closeOnBack?: boolean;
    className?: string;
}

// Шторка снизу. Закрывается крестиком, по клику мимо неё, системной «Назад», а ещё её можно утянуть вниз
export const BottomSheet = (props: BottomSheetProps) => {
    const { isOpen, onClose, children, title, subtitle, header, footer, closeOnBack = true, className } = props;
    const { t } = useTranslation();
    const close = useCloseOnBack(isOpen && closeOnBack, onClose);

    const y = useMotionValue(0);
    const mode = useLayoutMode();
    const { contentRef, pullHandlers } = usePullToClose({ y, isEnabled: mode === "phone" || mode === "tablet", onClose: close });

    useEffect(() => {
        if (isOpen) y.set(0);
    }, [isOpen, y]);

    return (
        <Dialog open={isOpen} onClose={close} className={styles.root}>
            <DialogBackdrop transition className={styles.backdrop} />

            <m.div className={styles.container} style={{ y }}>
                <DialogPanel transition className={clsx(styles.panel, className)}>
                    <div className={styles.handle} aria-hidden {...pullHandlers} />

                    <IconButton
                        icon="close"
                        round
                        className={styles.close}
                        onClick={close}
                        aria-label={t("close")}
                    />

                    {(header || title) && (
                        <header className={styles.header} {...pullHandlers}>
                            {header ?? (
                                <>
                                    <DialogTitle className={styles.title}>{title}</DialogTitle>
                                    {subtitle && <Description className={styles.subtitle}>{subtitle}</Description>}
                                </>
                            )}
                        </header>
                    )}

                    <div ref={contentRef} className={styles.content}>{children}</div>

                    {footer && <footer className={styles.footer}>{footer}</footer>}
                </DialogPanel>
            </m.div>
        </Dialog>
    );
};
