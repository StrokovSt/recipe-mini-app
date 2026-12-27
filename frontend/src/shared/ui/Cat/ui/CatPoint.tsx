import { useLayoutEffect, useRef } from "react";

import { addCatLayer } from "../model/catStore";

import styles from "./Cat.module.scss";

// Здесь живёт котик. Слой один, в корне приложения, поэтому при смене экранов котик не прерывается
export function CatLayer() {
    const layerRef = useRef<HTMLDivElement>(null);
    const paperRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => layerRef.current ? addCatLayer(layerRef.current, paperRef.current) : undefined, []);

    return (
        <>
            <div ref={paperRef} className={styles.paper} aria-hidden />
            <div ref={layerRef} className={styles.layer} aria-hidden>
                <span className={styles.point} />
            </div>
        </>
    );
}
