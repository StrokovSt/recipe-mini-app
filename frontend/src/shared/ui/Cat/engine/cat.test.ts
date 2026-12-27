import { expect, test } from "vitest";

import type { CatScene, Stage } from "./index";
import { createCat, createLoops } from "./index";

const FRAME_S = 1 / 60;
// С запасом: любой переход и ветер к этому времени закончились
const CALM_S = 5;

interface Pose {
    poof: number;
    haze: number;
    // Сколько строк записано на странице
    note: number;
}

const createFilm = async (first: CatScene | "away") => {
    let pose: Pose = { poof: 0, haze: 0, note: 0 };
    // Холста в тестах нет: вместо рисования запоминаем позу
    const stage = { render: (next: Pose) => { pose = next; } } as unknown as Stage;
    const cat = createCat(stage, await createLoops(() => Promise.resolve()), first);
    const play = (seconds: number) => {
        const film: Pose[] = [];
        for (let time = 0; time < seconds; time += FRAME_S) {
            cat.update(FRAME_S);
            cat.draw();
            film.push(pose);
        }
        return film;
    };
    return { cat, play };
};

const isGrowing = (values: number[]) => values.every((value, i) => !i || value >= values[i - 1] - 0.001);

test.each([0.2, 0.35, 0.5, 0.7])("Загрузка кончилась через %s с после появления котика: туман тает до конца", async (delay) => {
    const { cat, play } = await createFilm("away");
    cat.set("read");
    const before = play(delay);
    cat.set("drafts");
    const poofs = [...before, ...play(CALM_S)].map(({ poof }) => poof);

    expect(isGrowing(poofs)).toBe(true);
    expect(poofs[poofs.length - 1]).toBe(1);
});

test("Котика позвали обратно и сменили состояние: прежний ветер тоже стихает", async () => {
    const { cat, play } = await createFilm("read");
    cat.set("away");
    play(1);
    cat.set("read");
    while (!play(FRAME_S).some(({ haze }) => haze > 0.004));
    play(0.2);
    cat.set("drafts");
    const film = play(CALM_S);

    expect(film[0].haze).toBeLessThan(1);
    expect(isGrowing(film.map(({ haze }) => haze))).toBe(true);
    expect(film[film.length - 1].haze).toBe(1);
});

test("Котик мечтает над новым рецептом и берётся за разбор без тумана и ветра", async () => {
    const { cat, play } = await createFilm("empty");
    play(CALM_S);
    cat.set("parse");
    const film = play(CALM_S);

    expect(cat.state).toBe("parse");
    expect(cat.closing).toBe(false);
    expect(film.every(({ poof, haze }) => poof === film[0].poof && haze === film[0].haze)).toBe(true);
});

test("Разбор прервала ошибка: записи улетают вместе со страницей, и новый разбор начинается с чистой", async () => {
    const { cat, play } = await createFilm("parse");
    // К этому времени он записал две строки
    const written = play(8).pop()?.note;
    cat.set("error");
    const [flying] = play(0.5).slice(-1);
    const landed = play(CALM_S).pop()?.note;
    cat.set("parse");
    const again = play(2).map(({ note }) => note);

    expect(written).toBeCloseTo(2);
    expect(flying.note).toBeCloseTo(2);
    expect(landed).toBe(0);
    expect(again.every((note) => note === 0)).toBe(true);
});
