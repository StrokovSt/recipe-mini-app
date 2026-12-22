import { type ComponentType, type ReactNode, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";

import { useRecipe } from "@/entities/recipe";
import { Onboarding } from "@/features/onboarding";
import { getSavedScroll, saveScroll } from "@/shared/lib/scroll";
import { PageWrapper } from "@/shared/ui/PageWrapper";

import styles from "./TabletPanes.module.scss";

const landscape = matchMedia("(orientation: landscape)");
const subscribe = (notify: () => void) => {
    landscape.addEventListener("change", notify);
    return () => landscape.removeEventListener("change", notify);
};

interface Props {
    title: string;
    reader: ComponentType<{ id: string }>;
    id?: string;
    firstId?: string;
    children: ReactNode;
}

export function TabletPanes({ title, reader: Reader, id, firstId, children }: Props) {
    const split = useSyncExternalStore(subscribe, () => landscape.matches);
    const { search, key } = useLocation();
    const list = useRef<HTMLDivElement>(null);
    const detail = useRef<HTMLDivElement>(null);
    const active = id ?? (split ? firstId : undefined);
    const reading = !split && !!id;
    const { data: opened } = useRecipe(id ?? "");
    const listKey = `tablet:${split ? "list" : "grid"}:${search}`;
    const detailKey = `reader:${key}:${active}`;

    // Сетка и список имеют разную высоту. Запоминаем их независимо от выбранного блюда.
    useLayoutEffect(() => {
        const node = list.current;
        if (!node || reading) return;
        node.scrollTop = getSavedScroll(listKey);
        if (split && id) {
            const selected = node.querySelector('[aria-current="true"]');
            selected?.scrollIntoView({ block: "nearest" });
        }
    }, [listKey, reading, split, id]);

    useLayoutEffect(() => {
        if (detail.current) detail.current.scrollTop = getSavedScroll(detailKey);
    }, [detailKey]);

    return (
        <PageWrapper title={id ? opened?.title : title} className={styles.page}>
            <div className={styles.panes}>
                <div className={styles.library} ref={list} hidden={reading}
                    onScroll={event => saveScroll(listKey, event.currentTarget.scrollTop)}>
                    {children}
                </div>
                {active && (
                    <div className={styles.detail} ref={detail}
                        onScroll={event => saveScroll(detailKey, event.currentTarget.scrollTop)}>
                        <Reader key={active} id={active} />
                    </div>
                )}
            </div>
            {!reading && <Onboarding />}
        </PageWrapper>
    );
}
