import clsx from "clsx";
import type { ReactNode } from "react";

import { SectionCard } from "@/shared/ui/SectionCard";

import styles from "./FormSection.module.scss";

interface FormSectionProps {
    // Без него шапки нет совсем: она стоит над прокруткой колонки
    title?: string;
    // Подпись под заголовком, например «необязательно»
    description?: string;
    // Номер секции в печати, как в карточках настроек: «一», «二»…
    mark: string;
    action?: ReactNode;
    // Без шапки, если название раздела уже видно рядом
    hasHeader?: boolean;
    children: ReactNode;
}

// Секция формы рецепта: карточка, как в настройках, чтобы заголовки читались на фоне картинки
const FormSection = (props: FormSectionProps) => {
    const { title, description, mark, action, hasHeader = true, children } = props;

    return (
        <SectionCard title={title} description={description} mark={mark} action={hasHeader ? action : undefined} className={clsx(styles.section, !hasHeader && styles.noHeader)}>
            {children}
        </SectionCard>
    );
};

export default FormSection;
