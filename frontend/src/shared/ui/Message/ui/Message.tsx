import clsx from "clsx";
import { type ReactNode } from "react";

import { RecipeCat } from "@/shared/ui/RecipeCat";

import type { MessageIllustration } from "../config/illustrations";

import styles from "./Message.module.scss";

interface MessageProps {
    title: string;
    text?: string;
    // Картинка над заголовком
    illustration?: MessageIllustration;
    // Кнопка под текстом, например «Повторить»
    action?: ReactNode;
}

// Сообщение по центру страницы: рецепт не найден, неверная ссылка и т.п.
// Телефон: картинка ровно посередине, там же, где до неё был котик загрузки, текст под ней.
// Компьютер: всё на карточке по центру свободного места, чтобы не терялось на большом экране
export function Message(props: MessageProps) {
    const { title, text, illustration, action } = props;

    return (
        <div className={clsx(styles.message, illustration && styles.illustrated)}>
            <div className={styles.panel}>
                {illustration && <RecipeCat className={styles.image} scene={illustration} />}
                <div className={styles.body}>
                    <h2 className={styles.title}>{title}</h2>
                    {text && <p className={styles.text}>{text}</p>}
                    {action && <div className={styles.action}>{action}</div>}
                </div>
            </div>
        </div>
    );
}
