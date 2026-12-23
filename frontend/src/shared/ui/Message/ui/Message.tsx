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
                        <svg viewBox="-20 -20 40 40" fill="currentColor">
                            <path fillRule="evenodd" d={[
                                "M0 -20a20 20 0 1 0 0 40a20 20 0 1 0 0 -40",
                                "M0 -2Q-10 -12 -3 -16L0 -13L3 -16Q10 -12 0 -2",
                                "M2 -1Q9 -14 14 -8L12 -5L16 -3Q15 5 2 -1",
                                "M1 2Q15 4 12 11L8 11L7 15Q-1 16 1 2",
                                "M-1 2Q-15 4 -12 11L-8 11L-7 15Q1 16 -1 2",
                                "M-2 -1Q-9 -14 -14 -8L-12 -5L-16 -3Q-15 5 -2 -1",
                            ].join(" ")} />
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
