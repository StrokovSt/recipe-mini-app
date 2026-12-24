export type CatScene = "read" | "error" | "lost" | "warning" | "search" | "empty" | "drafts" | "idea";

export interface Stage {
    canvas: HTMLCanvasElement;
    // Запас холста вокруг котика в долях его поля: сверху для прыжка, справа для частиц на ветру
    room: { top: number; right: number };
    // Ширина поля котика в точках холста
    resize: (fieldWidth: number) => void;
}

export interface Reading {
    length: number;
}

export interface Cat {
    readonly state: CatScene | "away";
    // Уходит, но книжку ещё не захлопнул
    readonly closing: boolean;
    // Книжка ещё не проступила из тумана
    readonly faint: boolean;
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

// null, если браузер не умеет WebGL2
export function createStage(atlasUrl: string, fieldWidth: number): Promise<Stage | null>;
export function createReading(rest: () => Promise<void>): Promise<Reading>;
export function createCat(stage: Stage, reading: Reading, first?: CatScene | "away"): Cat;
