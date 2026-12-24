import clsx from "clsx";

import styles from "./FieldError.module.scss";

interface FieldErrorProps {
    message?: string;
    className?: string;
}

// Плашка ошибки внутри поля, как у Input, для полей со своей разметкой. Стоит внутри position: relative
export const FieldError = ({ message, className }: FieldErrorProps) =>
    message ? <span role="alert" className={clsx(styles.error, className)}>{message}</span> : null;
