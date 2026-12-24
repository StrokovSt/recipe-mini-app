import styles from "./Blank.module.scss";

// Длина следов кисти в процентах: строки неровные, как настоящий текст
const PRODUCTS = [46, 33, 58, 40, 52, 29, 44, 61, 36, 49, 31, 55, 42];
const AMOUNTS = [32, 49, 38, 55, 44, 33, 50];
const STEPS = [[96, 88, 47], [92, 64], [98, 90, 72], [87, 41], [95, 83, 58]];
const PARAGRAPHS = [[97, 91, 95, 62], [94, 98, 88, 41], [96, 90, 93, 57], [92, 97, 74], [95, 89, 96, 48]];

// Сколько строк нарисовать. Очень широкий экран: с запасом на всю высоту колонки, лишнее обрезано
const COUNT = { products: [5, 34], steps: [3, 14], text: [0, 9] };

const repeat = <T, >(items: T[], count: number) => Array.from({ length: count }, (_, i) => items[i % items.length]);

const Line = ({ width, index }: { width: string; index: number }) => (
    <i className={styles.line} data-brush={index % 4} style={{ width }} />
);

interface BrushLinesProps {
    kind: keyof typeof COUNT;
    // Место в рост страницы
    isTall: boolean;
}

// Следы кисти на месте будущего текста: список продуктов, шаги с номерами или описание
export function BrushLines({ kind, isTall }: BrushLinesProps) {
    const count = COUNT[kind][isTall ? 1 : 0];

    return (
        <div className={styles.lines} aria-hidden>
            {kind === "products" && repeat(PRODUCTS, count).map((width, i) => (
                <div key={i} className={styles.product}>
                    <Line width={`${width}%`} index={i} />
                    <Line width={`${AMOUNTS[i % AMOUNTS.length]}px`} index={i + 2} />
                </div>
            ))}
            {kind !== "products" && repeat(kind === "steps" ? STEPS : PARAGRAPHS, count).map((widths, i) => (
                <div key={i} className={styles.paragraph}>
                    {kind === "steps" && <b>{i + 1}</b>}
                    <div>{widths.map((width, j) => <Line key={j} width={`${width}%`} index={i + j} />)}</div>
                </div>
            ))}
        </div>
    );
}
