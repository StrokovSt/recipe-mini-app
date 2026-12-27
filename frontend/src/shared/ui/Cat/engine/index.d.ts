export type CatScene = "read" | "error" | "lost" | "warning" | "search" | "empty" | "drafts" | "idea" | "parse";

export interface Stage {
    canvas: HTMLCanvasElement;
    // Запас холста вокруг котика в долях его поля: сверху для прыжка, справа для частиц на ветру
    room: { top: number; right: number };
    // Ширина поля котика в точках холста
    resize: (fieldWidth: number) => void;
}

// Движения по кругу, посчитанные заранее
export interface Loops {
    read: { length: number };
    parse: { length: number };
}

export interface Cat {
    readonly state: CatScene | "away";
    // Уходит, но книжку ещё не захлопнул
    readonly closing: boolean;
    // Книжка ещё не проступила из тумана
    readonly faint: boolean;
    // Ход ветра от хлопка, от 0 до 1. 0 — ветра нет
    readonly wind: number;
    // Ушёл совсем
    readonly gone: boolean;
    // Плавно перейти в другое состояние из любого момента
    set: (state: CatScene | "away") => void;
    // Встать в позу сразу, без перехода
    show: (state: CatScene | "away") => void;
    update: (seconds: number) => void;
    draw: () => void;
    // Переходы вхолостую: после них первый настоящий начинается без заминки
    rehearsal: (() => void)[];
}

type Box = [x: number, y: number, width: number, height: number];

// Рассыпает рисунок на те же частицы, что и котика. Все места в единицах его поля: оно 960 на 960
export interface Dust {
    canvas: HTMLCanvasElement;
    // Где рисунок и холст, откуда волна, сколько точек холста в единице. false — видеокарта забрала холст
    load: (picture: HTMLCanvasElement, place: { area: Box; view: Box; clap: [x: number, y: number]; scale: number }) => boolean;
    blow: (wind: number) => void;
    clear: () => void;
}

// null, если браузер не умеет WebGL2
export function createStage(atlasUrl: string, fieldWidth: number): Promise<Stage | null>;
export function createLoops(rest: () => Promise<void>): Promise<Loops>;
export function createCat(stage: Stage, loops: Loops, first?: CatScene | "away"): Cat;
export function createDust(): Dust | null;
