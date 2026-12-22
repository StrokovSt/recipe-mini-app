import clsx from "clsx";
import type { ReactNode } from "react";

import { SectionCardHeader, type SectionCardHeaderProps } from "./SectionCardHeader";

import styles from "./SectionCard.module.scss";

interface SectionCardProps extends Omit<SectionCardHeaderProps, "title"> {
    // Без него шапки нет: она стоит отдельно, над прокруткой
    title?: string;
    children: ReactNode;
}

// Карточка-секция, как в настройках Figma: печать с номером, заголовок, подпись и содержимое
export const SectionCard = ({ title, description, mark, action, children, className }: SectionCardProps) => (
    <section className={clsx(styles.card, className)}>
        {title && <SectionCardHeader title={title} description={description} mark={mark} action={action} />}

        {children}
    </section>
);
