import { useLayoutEffect, useRef } from "react";

import { setCatPoint } from "../model/catStore";

import styles from "./Cat.module.scss";

// Невидимая метка в корне приложения: по ней загрузка и сообщения разных страниц ставят котика на одну высоту
export function CatPoint() {
    const pointRef = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => setCatPoint(pointRef.current), []);

    return <span ref={pointRef} className={styles.point} aria-hidden />;
}
