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
}

interface FrameProps {
    scene: CatScene | "read" | "inspect";
    children: ReactNode;
}

export function CatFrame({ scene, children }: FrameProps) {
    return (
        <span className={styles.frame} data-cat={scene}>
            {/* Круг за котом пока скрыт. Вернуть: раскомментировать здесь и .orbit в стилях, уменьшить --size-cat */}
            {/* <span className={styles.orbit} aria-hidden /> */}
            <span className={styles.wind} aria-hidden />
            {children}
        </span>
    );
}

export function RecipeCat({ scene }: CatProps) {
    return (
        <CatFrame scene={scene}>
            <img alt="" src={illustrations[scene]} />
        </CatFrame>
    );
}
