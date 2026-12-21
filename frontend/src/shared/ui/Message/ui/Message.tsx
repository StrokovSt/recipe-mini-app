import clsx from "clsx";
import type { ReactElement, ReactNode } from "react";

import { RecipeCat } from "@/shared/ui/RecipeCat";

import type { MessageIllustration } from "../config/illustrations";

import styles from "./Message.module.scss";

interface MessageProps {
    title: string;
    text?: string;
    illustration: MessageIllustration | ReactElement;
    action?: ReactNode;
}

export function Message({ title, text, illustration, action }: MessageProps) {
    return (
        <div className={styles.message} role="status">
            <div className={styles.panel}>
                {typeof illustration === "string" ? <RecipeCat scene={illustration} /> : illustration}
                <h2 className={styles.title}>{title}</h2>
                {text && <p className={styles.text}>{text}</p>}
                {action ? <div className={styles.action}>{action}</div> : (
                    <span className={styles.end} aria-hidden>
                        <svg viewBox="-16 -16 32 32" fill="currentColor">
                            {[0, 72, 144, 216, 288].map(angle => (
                                <path key={angle} transform={`rotate(${angle})`} d="M0 0Q-10 -11 -3 -15L0 -12L3 -15Q10 -11 0 0" />
                            ))}
                            <circle r="2" fill="#ffc473" />
                        </svg>
                    </span>
                )}
            </div>
        </div>
    );
}

interface MessageButtonProps {
    label: string;
    icon?: ReactNode;
    secondary?: boolean;
    onClick: () => void;
}

export function MessageButton({ label, icon, secondary, onClick }: MessageButtonProps) {
    return (
        <button className={clsx(styles.button, secondary && styles.secondary)} type="button" onClick={onClick}>
            {icon}
            {label}
        </button>
    );
}
