import { STILLS } from "../config/stills";
import type { CatScene } from "../engine";

import styles from "./Cat.module.scss";

// Просто картинка котика: в окнах поверх приложения он не оживает и не рассыпается
export function CatStill({ scene }: { scene: CatScene }) {
    return (
        <span className={styles.place} data-cat={scene}>
            <span className={styles.wind} aria-hidden />
            <img alt="" src={STILLS[scene]} />
        </span>
    );
}
