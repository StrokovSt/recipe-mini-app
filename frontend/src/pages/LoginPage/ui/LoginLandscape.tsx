import { useId } from "react";

import styles from "./LoginPage.module.scss";

// Fixed contours keep the ink edges stable when resizing or switching themes.
function ridge(heights: number[], layer: number) {
    const points = Array.from({ length: 561 }, (_, x) => {
        const step = Math.min(Math.floor(x / 40), heights.length - 2);
        const y = heights[step] + (heights[step + 1] - heights[step]) * (x / 40 - step);
        const grain = Math.sin(x * 0.16 + layer) + 0.45 * Math.sin(x * 0.53 + layer) + 0.35 * Math.sin(x * x + layer);
        return x + "," + (y + grain).toFixed(1);
    });
    return "M0 100L" + points.join(" ") + "V100Z";
}

const mountains = [
    [46, 40, 49, 43, 28, 33, 18, 7, 22, 30, 39, 41, 34, 24, 29],
    [39, 48, 50, 58, 41, 32, 35, 48, 46, 39, 43, 50, 44, 48, 38],
    [58, 61, 64, 59, 56, 60, 55, 47, 51, 56, 54, 62, 58, 48, 50],
    [53, 64, 68, 76, 75, 69, 74, 78, 70, 68, 59, 65, 72, 69, 61],
].map(ridge);

export function LoginLandscape() {
    const id = useId();

    return (
        <div className={styles.landscape} aria-hidden>
            <svg className={styles.wash} viewBox="0 0 400 140" preserveAspectRatio="none">
                <path fill="var(--wash)" opacity=".38" d="M0 0H400Q260 31 245 42T170 63L129 79Q55 88 0 132Z" />
                <path d="M0 104Q86 100 369 -3M0 110Q93 93 343 -2" stroke="currentColor" opacity=".55" fill="none" />
            </svg>
            <div className={styles.horizon}>
                <div className={styles.sun} />
                <svg className={styles.ridges} viewBox="0 0 560 100" preserveAspectRatio="none">
                    {mountains.map((d, i) => {
                        const name = id + "-ridge-" + i;
                        return (
                            <g key={name}>
                                <linearGradient id={name} x2="0" y2="1">
                                    <stop stopColor={`var(--ridge-${i})`} stopOpacity=".82" />
                                    <stop stopColor={`var(--ridge-${i})`} offset="1" stopOpacity=".1" />
                                </linearGradient>
                                <path fill={`url(#${name})`} d={d} />
                            </g>
                        );
                    })}
                    <path d="M0 62C157 68 246 110 560 68" stroke="currentColor" vectorEffect="non-scaling-stroke" fill="none" opacity=".55" />
                </svg>
            </div>
        </div>
    );
}
