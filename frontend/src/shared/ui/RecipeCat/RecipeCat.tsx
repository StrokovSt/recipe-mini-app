import clsx from "clsx";
import type { ReactNode } from "react";

import first from "@/shared/assets/images/messages/cat-first.webp";
import lost from "@/shared/assets/images/messages/cat-lost.webp";
import missing from "@/shared/assets/images/messages/cat-missing.webp";
import network from "@/shared/assets/images/messages/cat-network.webp";
import search from "@/shared/assets/images/messages/cat-search.webp";
import thinking from "@/shared/assets/images/messages/cat-thinking.webp";
import welcome from "@/shared/assets/images/messages/cat-welcome.webp";

import styles from "./RecipeCat.module.scss";

const illustrations = {
    empty: first,
    drafts: thinking,
    search,
    lost,
    warning: missing,
    error: network,
    idea: welcome,
};

export type CatScene = keyof typeof illustrations;

interface CatProps {
    scene: CatScene;
    className?: string;
}

interface FrameProps {
    scene: CatScene | "read" | "inspect";
    className?: string;
    children: ReactNode;
}

// И у рисунка, и у видео одна палитра. Отдельные отблески не двигают саму иллюстрацию.
export function CatFrame({ scene, className, children }: FrameProps) {
    return (
        <span className={clsx(styles.frame, className)} data-cat={scene}>
            <svg className={styles.wash} viewBox="0 0 240 240" fill="none" aria-hidden="true">
                <path className={styles.arc} pathLength="1" d="M24 143C5 58 89 -10 171 30Q229 58 218 131" />
                <path strokeWidth=".65" d="M32 65Q65 7 143 17M195 45Q235 84 222 135" />
                <path className={styles.glint} d="M36 30Q36 39 43 40Q36 41 36 50Q35 41 28 40Q35 39 36 30" />
                <path className={styles.dust} d="M20 70l3 -2 2 3 -3 2ZM215 51l4 -1 1 5 -4 1ZM205 37l2 -2 2 2 -1 2Z" />
            </svg>
            {children}
        </span>
    );
}

export function RecipeCat({ scene, className }: CatProps) {
    return (
        <CatFrame scene={scene} className={className}>
            <img alt="" src={illustrations[scene]} />
        </CatFrame>
    );
}
